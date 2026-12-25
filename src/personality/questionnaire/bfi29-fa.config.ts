export type Bfi29Factor =
  | 'openness'
  | 'conscientiousness'
  | 'extraversion'
  | 'agreeableness'
  | 'neuroticism';

export interface Bfi29Item {
  id: number;
  text: string;
  factor: Bfi29Factor;
  reverse: boolean;
}

export const BFI29_FA_INSTRUMENT = {
  instrumentId: 'bfi-29-fa',
  version: 'bfi29-fa-minaei-hassani-1401-v1',
  language: 'fa',
  responseScale: {
    minimum: 1,
    maximum: 5,
    labels: {
      1: 'کاملاً مخالفم',
      2: 'مخالفم',
      3: 'نه موافقم نه مخالف',
      4: 'موافقم',
      5: 'کاملاً موافقم',
    },
  },
  source: {
    authors: 'مینائی و حسنی',
    year: 1401,
    reportedSample: 390,
    reportedCronbachAlphaRange: [0.70, 0.79],
    limitation: 'شواهد گزارش‌شده مربوط به نمونه دانشجویی تهران است و به‌تنهایی نماینده کل جمعیت فارسی‌زبان نیست.',
  },
  itemSetStatus: 'source_matched_item_set',
  itemSetNote:
    'فهرست ۲۹ گویه و کلید نمره‌گذاری مطابق نسخه فارسی مورد استفاده در مطالعه مینائی و حسنی (۱۴۰۱) تثبیت شده است. بر اساس تصمیم محصول‌مالک، شش معیار پذیرش محصول برای استفاده از امتیازها به‌عنوان سیگنال تقریبی سازگاری شخصیتی در Matching پذیرفته شده‌اند؛ این تصمیم به معنی ابزار تشخیص بالینی یا روان‌درمانی نیست.',
  excludedOriginalItemIds: [1, 4, 6, 8, 10, 12, 18, 22, 23, 27, 29, 31, 33, 35, 43],
  scoring: {
    method: 'factor_mean',
    reverseFormula: '6 - response',
    allItemsRequired: true,
    matchingEligible: true,
    matchingEligibilityBasis: 'owner_accepted_bfi29_fa_product_criteria_v1',
  },
} as const;

export const BFI29_FA_ITEMS: readonly Bfi29Item[] = [
  { id: 2, text: 'تمایل دارد دیگران را خطاکار بداند', factor: 'agreeableness', reverse: true },
  { id: 3, text: 'کار را به طور کامل انجام می‌دهد', factor: 'conscientiousness', reverse: false },
  { id: 5, text: 'خلاق است و عقاید جدیدی مطرح می‌کند', factor: 'openness', reverse: false },
  { id: 7, text: 'نسبت به دیگران به دردبخور است و خودخواه نیست', factor: 'agreeableness', reverse: false },
  { id: 9, text: 'آرام است و استرس را به خوبی کنترل می‌کند', factor: 'neuroticism', reverse: true },
  { id: 11, text: 'سرشار از انرژی است', factor: 'extraversion', reverse: false },
  { id: 13, text: 'در کار قابل اعتماد است', factor: 'conscientiousness', reverse: false },
  { id: 14, text: 'دچار تنش هم می‌شود', factor: 'neuroticism', reverse: false },
  { id: 15, text: 'باهوش است و عمیق فکر می‌کند', factor: 'openness', reverse: false },
  { id: 16, text: 'شور و اشتیاق زیادی در دیگران ایجاد می‌کند', factor: 'extraversion', reverse: false },
  { id: 17, text: 'آدم باگذشتی است', factor: 'agreeableness', reverse: false },
  { id: 19, text: 'زیاد نگران است', factor: 'neuroticism', reverse: false },
  { id: 20, text: 'تخیل فعال دارد', factor: 'openness', reverse: false },
  { id: 21, text: 'دوست دارد ساکت باشد', factor: 'extraversion', reverse: true },
  { id: 24, text: 'از لحاظ هیجانی ثبات دارد و به آسانی آشفته نمی‌شود', factor: 'neuroticism', reverse: true },
  { id: 25, text: 'مبتکر است', factor: 'openness', reverse: false },
  { id: 26, text: 'قادر به اظهارنظر و بیان دیدگاه‌های خود در جمع است', factor: 'extraversion', reverse: false },
  { id: 28, text: 'تا پایان کار استقامت می‌کند', factor: 'conscientiousness', reverse: false },
  { id: 30, text: 'به تجربه‌های هنری و زیباشناختی ارزش قائل است', factor: 'openness', reverse: false },
  { id: 32, text: 'تقریباً نسبت به هر کسی مهربان و باملاحظه است', factor: 'agreeableness', reverse: false },
  { id: 34, text: 'در شرایط حساس و پراسترس خونسردی خود را حفظ می‌کند', factor: 'neuroticism', reverse: true },
  { id: 36, text: 'معاشرتی و اجتماعی است', factor: 'extraversion', reverse: false },
  { id: 37, text: 'بعضی اوقات نسبت به دیگران بی‌ادب است', factor: 'agreeableness', reverse: true },
  { id: 38, text: 'برنامه‌ریزی می‌کند و آن‌ها را تا پایان دنبال می‌کند', factor: 'conscientiousness', reverse: false },
  { id: 39, text: 'به راحتی عصبی می‌شود', factor: 'neuroticism', reverse: false },
  { id: 40, text: 'دوست دارد درباره ایده‌ها و افکارش بیندیشد', factor: 'openness', reverse: false },
  { id: 41, text: 'علائق هنری کمی دارد', factor: 'openness', reverse: true },
  { id: 42, text: 'دوست دارد با دیگران همکاری کند', factor: 'agreeableness', reverse: false },
  { id: 44, text: 'حداقل در یکی از حوزه‌های هنر، ادبیات یا موسیقی تبحر دارد', factor: 'openness', reverse: false },
] as const;

export const BFI29_FA_FACTOR_LABELS: Record<Bfi29Factor, string> = {
  openness: 'گشودگی به تجربه',
  conscientiousness: 'وظیفه‌شناسی',
  extraversion: 'برون‌گرایی',
  agreeableness: 'توافق‌پذیری',
  neuroticism: 'روان‌رنجورخویی',
};

export function scoreBfi29Fa(answers: Record<number, number>) {
  const expectedIds = BFI29_FA_ITEMS.map((item) => item.id);
  const suppliedIds = Object.keys(answers).map(Number);
  if (
    suppliedIds.length !== expectedIds.length ||
    expectedIds.some((id) => !Object.prototype.hasOwnProperty.call(answers, id)) ||
    suppliedIds.some((id) => !expectedIds.includes(id))
  ) {
    throw new Error('تمام ۲۹ گویه باید دقیقاً یک‌بار پاسخ داده شوند.');
  }

  for (const id of expectedIds) {
    const value = answers[id];
    if (!Number.isInteger(value) || value < 1 || value > 5) {
      throw new Error(`پاسخ گویه ${id} باید عدد صحیحی بین ۱ تا ۵ باشد.`);
    }
  }

  const factors = Object.fromEntries(
    Object.keys(BFI29_FA_FACTOR_LABELS).map((factor) => [factor, [] as number[]]),
  ) as Record<Bfi29Factor, number[]>;

  for (const item of BFI29_FA_ITEMS) {
    const raw = answers[item.id];
    factors[item.factor].push(item.reverse ? 6 - raw : raw);
  }

  return Object.fromEntries(
    Object.entries(factors).map(([factor, values]) => [
      factor,
      Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100,
    ]),
  ) as Record<Bfi29Factor, number>;
}
