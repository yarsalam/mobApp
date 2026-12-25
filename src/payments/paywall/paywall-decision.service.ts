import { Injectable, Logger } from '@nestjs/common';
import { PhaseService } from '../../phase/phase.service';
import { CreditsService } from '../credits/credits.service';
import { VipService } from '../vip/vip.service';
import { TrustScoreService } from 'src/trust/trust-score.service';
import {
  evaluatePaywallPolicy,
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
    if (result.consumeCredits) {
      await this.creditsService.consume(userId, amount, action);
    }

    return {
      allowed: true,
      reason: result.reason,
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
   * Phase قبل از تصمیم Paywall از داده جاری دوباره محاسبه می‌شود.
   * شکست هر منبع حیاتی باید به خطا منجر شود، نه fallback خوش‌بینانه
   * (مثلاً cold/trust=50) که دسترسی رایگان ناخواسته ایجاد کند.
   */
  private async buildContext(
    userId: number,
    _creditAmount: number,
  ): Promise<PaywallContext> {
    const [phase, credits, vip, trust] = await Promise.all([
      this.phaseService.calculate(userId),
      this.creditsService.get(userId),
      this.vipService.hasVip(userId),
      this.trustScoreService.getTrustContext(userId),
    ]);

    return {
      phase: phase.phase,
      credits: credits.balance,
      vip,
      trustScore: trust.trustScore,
      deviceRisk: trust.deviceRisk,
    };
  }
}
