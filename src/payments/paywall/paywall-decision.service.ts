import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from 'src/users/entities/user.entity';
import { PhaseService } from '../../phase/phase.service';
import { CreditsService } from '../credits/credits.service';
import { VipService } from '../vip/vip.service';
import { TrustScoreService } from 'src/trust/trust-score.service';
import {
  evaluatePaywallPolicy,
  hasEstablishedPresence,
  PaywallContext,
} from './paywall-policy.engine';
import { PaywallException } from './paywall.exception';

export type PaywallAction = 'send_message' | 'wave';

export interface PaywallDecision {
  allowed: boolean;
  reason?: string;
  denyReason?: string;
  phase?: string;
  balance?: number;
  trustScore?: number;
  deviceRisk?: number;
}

@Injectable()
export class PaywallDecisionService {
  private readonly logger = new Logger(PaywallDecisionService.name);

  constructor(
    private readonly phaseService: PhaseService,
    private readonly creditsService: CreditsService,
    private readonly vipService: VipService,
    private readonly trustScoreService: TrustScoreService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async checkAndConsume(
    userId: number,
    amount: number,
    action: PaywallAction,
  ): Promise<PaywallDecision> {
    const ctx = await this.buildContext(userId, amount);
    const result = evaluatePaywallPolicy(ctx);

    this.logger.debug(
      `Paywall[${action}] user=${userId} phase=${ctx.phase} ` +
        `trust=${ctx.trustScore} deviceRisk=${ctx.deviceRisk} ` +
        `credits=${ctx.credits} vip=${ctx.vip} → ${result.allowed ? result.reason : result.denyReason}`,
    );

    if (!result.allowed) {
      throw new PaywallException({
        reason: result.denyReason,
        phase: ctx.phase,
        balance: ctx.credits,
      });
    }

    let reason = result.reason;
    if (result.reason === 'cold_phase_trusted') {
      // رزرو اتمیک در MySQL؛ چند درخواست هم‌زمان نمی‌توانند از سه پیام عبور کنند.
      const reserved = await this.reserveColdFreeMessage(userId);
      if (!reserved) {
        if (ctx.credits > 0) {
          await this.creditsService.consume(userId, amount, action);
          reason = 'credits_available';
        } else {
          throw new PaywallException({
            reason: 'credits_required',
            phase: ctx.phase,
            balance: ctx.credits,
          });
        }
      }
    } else if (result.consumeCredits) {
      await this.creditsService.consume(userId, amount, action);
    }

    return {
      allowed: true,
      reason,
      phase: ctx.phase,
      balance: ctx.credits,
      trustScore: ctx.trustScore,
      deviceRisk: ctx.deviceRisk,
    };
  }

  async canPerformAction(
    userId: number,
    amount: number,
  ): Promise<PaywallDecision> {
    const ctx = await this.buildContext(userId, amount);
    const result = evaluatePaywallPolicy(ctx);
    return {
      allowed: result.allowed,
      reason: result.reason,
      denyReason: result.denyReason,
      phase: ctx.phase,
      balance: ctx.credits,
      trustScore: ctx.trustScore,
      deviceRisk: ctx.deviceRisk,
    };
  }

  /**
   * Read-only decision path for diagnostics.
   * Does not recalculate phase, create/update phase records, arm quota,
   * reserve free messages, or consume credits.
   */
  async canPerformActionReadOnly(
    userId: number,
    amount: number,
  ): Promise<PaywallDecision> {
    const [phaseRecord, hasQualifiedConversation, credits, vip, trust, user, establishedPresence] =
      await Promise.all([
        this.phaseService.getExistingReadOnly(userId),
        this.phaseService.hasQualifiedConversation(userId),
        this.creditsService.getBalanceReadOnly(userId),
        this.vipService.hasVip(userId),
        this.trustScoreService.getTrustContext(userId),
        this.userRepo.findOne({
          where: { id: userId },
          select: ['id', 'isCompleted', 'metadata'],
        }),
        this.hasEstablishedPresence(userId),
      ]);

    const quota = user?.metadata?.paywallColdQuota;
    const expiresAt = quota?.expiresAt ? new Date(quota.expiresAt).getTime() : 0;
    const remaining =
      expiresAt > Date.now()
        ? Math.max(0, 3 - Number(quota?.used ?? 0))
        : 0;
    const phase = phaseRecord?.phase ?? 'unknown';
    const context: PaywallContext = {
      phase,
      credits: credits,
      vip,
      trustScore: trust.trustScore,
      deviceRisk: trust.deviceRisk,
      coldFreeEligible: Boolean(
        phase === 'cold' &&
        user?.isCompleted &&
        hasQualifiedConversation &&
        establishedPresence,
      ),
      coldFreeMessagesRemaining: remaining,
    };

    const result = evaluatePaywallPolicy(context);
    return {
      allowed: result.allowed,
      reason: result.reason,
      denyReason: result.denyReason,
      phase,
      balance: context.credits,
      trustScore: context.trustScore,
      deviceRisk: context.deviceRisk,
    };
  }

  /**
   * Phase قبل از تصمیم Paywall از داده جاری دوباره محاسبه می‌شود.
   * شکست هر منبع حیاتی باید به خطا منجر شود، نه fallback خوش‌بینانه
   * (مثلاً cold/trust=50) که دسترسی رایگان ناخواسته ایجاد کند.
   */
  private async buildContext(
    userId: number,
    _creditAmount: number,
  ): Promise<PaywallContext> {
    // Phase ابتدا refresh می‌شود؛ ممکن است همین محاسبه چرخه Cold جدید را
    // در metadata ثبت کند، پس خواندن سهمیه باید بعد از آن انجام شود.
    const phase = await this.phaseService.calculate(userId, undefined, true);
    const [credits, vip, trust, user, establishedPresence] = await Promise.all([
      this.creditsService.get(userId),
      this.vipService.hasVip(userId),
      this.trustScoreService.getTrustContext(userId),
      this.userRepo.findOne({
        where: { id: userId },
        select: ['id', 'isCompleted', 'metadata'],
      }),
      this.hasEstablishedPresence(userId),
    ]);

    const quota = user?.metadata?.paywallColdQuota;
    const expiresAt = quota?.expiresAt ? new Date(quota.expiresAt).getTime() : 0;
    const remaining =
      expiresAt > Date.now()
        ? Math.max(0, 3 - Number(quota?.used ?? 0))
        : 0;
    const hasQualifiedConversation =
      phase.phase === 'cold' &&
      user?.isCompleted === true &&
      phase.qualifiedConversationHistory === true;

    return {
      phase: phase.phase,
      credits: credits.balance,
      vip,
      trustScore: trust.trustScore,
      deviceRisk: trust.deviceRisk,
      coldFreeEligible: Boolean(
        user?.isCompleted && hasQualifiedConversation && establishedPresence,
      ),
      coldFreeMessagesRemaining: remaining,
    };
  }

  /**
   * حضور تثبیت‌شده بر اساس روزهای تقویمی دارای حداقل یک رویداد است؛
   * تعداد رویدادهای یک روز، روز فعال را بیشتر نمی‌کند.
   */
  private async hasEstablishedPresence(userId: number): Promise<boolean> {
    const rows = await this.userRepo.query(
      `SELECT
        COUNT(DISTINCT CASE
          WHEN createdAt >= NOW() - INTERVAL 10 DAY THEN DATE(createdAt)
        END) AS active_days_10d,
        COUNT(DISTINCT DATE(createdAt)) AS active_days_30d
      FROM user_events
      WHERE userId = ?
        AND createdAt >= NOW() - INTERVAL 30 DAY`,
      [userId],
    );

    const activeDays10d = Number(rows[0]?.active_days_10d ?? 0);
    const activeDays30d = Number(rows[0]?.active_days_30d ?? 0);
    return hasEstablishedPresence(activeDays10d, activeDays30d);
  }

  private async reserveColdFreeMessage(userId: number): Promise<boolean> {
    const now = Date.now();
    const result = await this.userRepo
      .createQueryBuilder()
      .update(User)
      .set({
        metadata: () =>
          `JSON_SET(
            COALESCE(metadata, JSON_OBJECT()),
            '$.paywallColdQuota.used',
            COALESCE(
              CAST(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.paywallColdQuota.used')) AS UNSIGNED),
              0
            ) + 1
          )`,
      })
      .where('id = :userId', { userId })
      .andWhere('phase = :phase', { phase: 'cold' })
      .andWhere('isCompleted = 1')
      .andWhere(
        `CAST(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.paywallColdQuota.expiresAt')) AS UNSIGNED) > :now`,
        { now },
      )
      .andWhere(
        `COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.paywallColdQuota.used')) AS UNSIGNED), 0) < 3`,
      )
      .execute();
    return (result.affected ?? 0) === 1;
  }

  async releaseColdFreeMessage(userId: number): Promise<void> {
    await this.userRepo
      .createQueryBuilder()
      .update(User)
      .set({
        metadata: () =>
          `JSON_SET(
            COALESCE(metadata, JSON_OBJECT()),
            '$.paywallColdQuota.used',
            GREATEST(
              COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.paywallColdQuota.used')) AS UNSIGNED), 0) - 1,
              0
            )
          )`,
      })
      .where('id = :userId', { userId })
      .andWhere(
        `COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.paywallColdQuota.used')) AS UNSIGNED), 0) > 0`,
      )
      .execute();
  }
}
