/**
 * PaywallPolicyEngine
 *
 * یک ارزیاب قانون خالص (pure rule evaluator) — هیچ dependency inject
 * شده‌ای ندارد و کاملاً قابل unit-test است بدون نیاز به mock.
 *
 * تمام داده‌ها از PaywallDecisionService (که orchestrator است) جمع‌آوری
 * می‌شوند و به صورت PaywallContext به این کلاس داده می‌شوند. منطق تصمیم
 * فقط اینجاست — نه در PaywallDecisionService، نه در MessageService.
 *
 * قوانین به ترتیب اولویت:
 *   1. ریسک دستگاه بالا → همیشه ممنوع (فریب‌کار بالقوه)
 *   2. VIP → همیشه مجاز
 *   3. فاز Cold + سابقه گفت‌وگوی دوطرفه + سهمیه فعال (حداکثر ۳ پیام) → رایگان
 *   4. اعتبار کافی → مصرف اعتبار
 *   5. در غیر این صورت → Paywall
 */

export interface PaywallContext {
  /** فاز engagement کاربر: cold | warm | hot */
  phase: string;
  /** ۰–۱۰۰: اعتماد کاربر (هویت، رفتار، گزارش) */
  trustScore: number;
  /** ۰–۱۰۰: ریسک دستگاه (چند حساب / چند دستگاه) */
  deviceRisk: number;
  /** موجودی اعتبار */
  credits: number;
  /** آیا اشتراک VIP فعال دارد؟ */
  vip: boolean;
  /** آیا کاربر پروفایل کامل و سابقه گفت‌وگوی دوطرفه واجد شرایط دارد؟ */
  coldFreeEligible?: boolean;
  /** پیام رایگان باقی‌مانده در چرخه بازگشت به Cold */
  coldFreeMessagesRemaining?: number;
}

export type DenyReason = 'high_device_risk' | 'credits_required';

export type AllowReason = 'vip' | 'cold_phase_trusted' | 'credits_available';

export interface PolicyResult {
  allowed: boolean;
  reason?: AllowReason;
  denyReason?: DenyReason;
  /** آیا باید اعتبار مصرف شود؟ (فقط وقتی allowed=true و reason='credits_available') */
  consumeCredits: boolean;
}

// ─── آستانه‌های قابل‌تنظیم ─────────────────────────────────────────────────

/**
 * حداقل trust برای استفاده از سهمیه محدود بازگشت به Cold.
 */
const COLD_FREE_MIN_TRUST = 50;

/**
 * حداکثر deviceRisk برای استفاده از سهمیه محدود بازگشت به Cold.
 */
const COLD_FREE_MAX_DEVICE_RISK = 40;

/**
 * آستانه‌ی ریسک دستگاه برای رد کامل (deny).
 * بالای این مقدار = احتمال جدی فریب/multi-account → Paywall همیشگی.
 */
const HIGH_RISK_THRESHOLD = 80;

// ─── Policy evaluator ────────────────────────────────────────────────────────

/** حضور تثبیت‌شده: ۷ روز فعال از ۱۰ روز یا ۲۰ روز فعال از ۳۰ روز. */
export function hasEstablishedPresence(
  activeDays10d: number,
  activeDays30d: number,
): boolean {
  return activeDays10d >= 7 || activeDays30d >= 20;
}

export function evaluatePaywallPolicy(ctx: PaywallContext): PolicyResult {
  // ۱. امنیت اول: ریسک دستگاه بالا → رد کامل (حتی VIPها)
  if (ctx.deviceRisk > HIGH_RISK_THRESHOLD) {
    return {
      allowed: false,
      denyReason: 'high_device_risk',
      consumeCredits: false,
    };
  }

  // ۲. VIP: همیشه مجاز، هرگز اعتبار مصرف نمی‌شود.
  if (ctx.vip) {
    return { allowed: true, reason: 'vip', consumeCredits: false };
  }

  // ۳. فاز Cold با Trust کافی و Device Risk پایین: رایگان.
  if (
    ctx.phase === 'cold' &&
    ctx.trustScore >= COLD_FREE_MIN_TRUST &&
    ctx.deviceRisk <= COLD_FREE_MAX_DEVICE_RISK &&
    ctx.coldFreeEligible === true &&
    (ctx.coldFreeMessagesRemaining ?? 0) > 0
  ) {
    return {
      allowed: true,
      reason: 'cold_phase_trusted',
      consumeCredits: false,
    };
  }

  // ۴. اعتبار کافی: مصرف اعتبار.
  if (ctx.credits > 0) {
    return { allowed: true, reason: 'credits_available', consumeCredits: true };
  }

  // ۵. هیچ‌کدام: Paywall.
  return {
    allowed: false,
    denyReason: 'credits_required',
    consumeCredits: false,
  };
}
