import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, MoreThan, Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom, timeout } from 'rxjs';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { createHash, randomUUID } from 'crypto';
import { User } from '../users/entities/user.entity';
import { Message } from '../message/entities/message.entity';
import { UserEventService } from '../user-event/user-event.service';
import { ModerationLog } from './entities/moderation-log.entity';
import { ModerationPenaltyEvent } from './entities/moderation-penalty-event.entity';
import { EventType } from 'src/user-event/type/event-type.enum';
import { NotificationService } from '../notification/notification.service';
import { NotificationType } from '../notification/entities/notification.entity';
import { ModerationPenaltyService } from './moderation-penalty.service';

export interface ModerationResult {
  isSafe: boolean;
  confidence: number;
  flags: string[];
  warning?: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  action: 'allow' | 'block' | 'flag_for_admin' | 'pending';
}

@Injectable()
export class ModerationService {
  private readonly logger = new Logger(ModerationService.name);

  // Circuit Breaker state
  private circuitOpen = false;
  private circuitOpenUntil: Date = new Date();
  private failureCount = 0;
  private readonly FAILURE_THRESHOLD = 5;
  private readonly CIRCUIT_TIMEOUT = 60_000;

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Message)
    private readonly messageRepo: Repository<Message>,
    @InjectRepository(ModerationLog)
    private readonly logRepo: Repository<ModerationLog>,
    private readonly userEventService: UserEventService,
    private readonly httpService: HttpService,
    private readonly notificationService: NotificationService,
    @InjectQueue('moderation') private moderationQueue: Queue,
    private readonly penaltyService: ModerationPenaltyService,
    private readonly dataSource: DataSource,
  ) {}

  async moderateMessage(
    message: string,
    senderId: number,
    receiverId: number,
    context?: { ip?: string; userAgent?: string },
    acknowledged = false,
    operationId?: string,
    executionMode: 'preview' | 'commit' = 'commit',
  ): Promise<ModerationResult> {
    if (this.isCircuitOpen()) {
      this.logger.warn('Circuit is open, using fallback');

      if (executionMode !== 'preview') {
        await this.enqueueModerationRetry(
          message,
          senderId,
          receiverId,
          operationId,
        );
      }

      return this.fallbackModeration(message, senderId);
    }

    const moderationBaseUrl = process.env.AI_MODERATION_URL?.trim().replace(/\/+$/, '');
    if (!moderationBaseUrl) {
      this.logger.error(
        `Moderation AI is not configured (mode=${executionMode}, operationId=${operationId ?? 'none'}); AI_MODERATION_URL is empty`,
      );
      if (executionMode !== 'preview') {
        await this.enqueueModerationRetry(message, senderId, receiverId, operationId);
      }
      return this.fallbackModeration(message, senderId);
    }

    let response: { data: unknown };

    // فقط خطای ارتباط با سرویس AI وارد circuit breaker و صف retry می‌شود.
    try {
      response = await firstValueFrom(
        this.httpService
          .post(`${moderationBaseUrl}/moderate`, {
            text: message,
            sender_id: senderId,
            receiver_id: receiverId,
          })
          .pipe(timeout(3000)),
      );

      this.failureCount = 0;
    } catch (error: unknown) {
      this.failureCount++;

      if (this.failureCount >= this.FAILURE_THRESHOLD) {
        this.openCircuit();
      }

      const value = (error ?? {}) as {
        message?: unknown;
        code?: unknown;
        response?: { status?: unknown };
      };
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Moderation AI request failed (mode=${executionMode}, operationId=${operationId ?? 'none'}, httpStatus=${value.response?.status ?? 'none'}, code=${value.code ?? 'none'}): ${errorMessage}`,
      );

      if (executionMode !== 'preview') {
        await this.enqueueModerationRetry(
          message,
          senderId,
          receiverId,
          operationId,
        );
      }

      return this.fallbackModeration(message, senderId);
    }

    let result: ModerationResult;
    try {
      result = this.normalizeModerationResult(response.data);
    } catch (error: unknown) {
      this.failureCount++;
      if (this.failureCount >= this.FAILURE_THRESHOLD) {
        this.openCircuit();
      }
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Moderation AI returned an invalid response (mode=${executionMode}, operationId=${operationId ?? 'none'}): ${errorMessage}`,
      );
      if (executionMode !== 'preview') {
        await this.enqueueModerationRetry(message, senderId, receiverId, operationId);
      }
      return this.fallbackModeration(message, senderId);
    }

    // پیام medium تا قبل از تأیید، ثبت و جریمه نمی‌شود.
    const awaitingConfirmation =
      result.severity === 'medium' && !acknowledged;

    if (executionMode !== 'preview' && !awaitingConfirmation) {
      const committed = await this.commitModerationDecision(
        senderId,
        message,
        result,
        operationId ?? randomUUID(),
      );

      // اعلان خارج از تراکنش است؛ شکست اعلان نباید ثبت تخلف را برگرداند.
      if (result.severity === 'critical' && !committed.duplicate) {
        try {
          await this.alertAdmin({
            userId: senderId,
            severity: result.severity,
            totalViolations: committed.totalViolations,
            periodDays: 30,
            flags: result.flags ?? [],
            occurredAt: new Date().toISOString(),
          });
        } catch (error: unknown) {
          this.logger.error(
            'Critical moderation alert failed: ' +
              (error instanceof Error ? error.message : String(error)),
          );
        }
      }
    }

    return {
      ...result,
      action: result.action === 'pending' ? 'pending' : this.determineAction(result),
      warning:
        result.severity === 'medium'
          ? 'هشدار: پیام شما محتوای نامناسب دارد. تکرار این رفتار می‌تواند باعث کاهش نمایش پروفایل و پیشنهادهای کمتر شود؛ حتی Boost نیز این محدودیت‌ها را خنثی نمی‌کند.'
          : result.severity === 'high'
            ? 'پیام به دلیل محتوای نامناسب مسدود شد. تکرار تخلف ممکن است محدودیت بیشتری ایجاد کند.'
            : result.severity === 'critical'
              ? 'تخلف جدی تشخیص داده شد. ممکن است محدودیت امنیتی روی حساب شما اعمال شود.'
              : undefined,
    };
  }

  /**
   * Reprocesses a message after the initial AI moderation request failed.
   * Only high/critical decisions are committed here. Medium requires an
   * explicit user acknowledgement, which is unavailable in a background job.
   * Errors intentionally propagate so BullMQ can retry the job.
   */
  private async enqueueModerationRetry(
    message: string,
    senderId: number,
    receiverId: number,
    operationId?: string,
  ): Promise<void> {
    const queuedOperationId = operationId ?? randomUUID();
    const operationHash = createHash('sha256')
      .update(`${senderId}:${queuedOperationId}`)
      .digest('hex');

    try {
      await this.moderationQueue.add(
        'process-later',
        {
          message,
          senderId,
          receiverId,
          timestamp: new Date(),
          operationId: queuedOperationId,
        },
        {
          jobId: `moderation-${operationHash}`,
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: 1000,
          removeOnFail: 5000,
        },
      );
    } catch (queueError: unknown) {
      const queueErrorMessage =
        queueError instanceof Error
          ? queueError.message
          : String(queueError);

      this.logger.error(
        'Failed to enqueue moderation retry: ' + queueErrorMessage,
      );
    }
  }

  async processQueuedModeration(data: {
    message: string;
    senderId: number;
    receiverId: number;
    operationId: string;
  }): Promise<{ status: string; severity?: ModerationResult['severity'] }> {
    if (
      !data ||
      typeof data.operationId !== 'string' ||
      data.operationId.trim().length === 0
    ) {
      throw new Error('Queued moderation requires a stable operationId');
    }

    const response = await firstValueFrom(
      this.httpService
        .post(`${process.env.AI_MODERATION_URL}/moderate`, {
          text: data.message,
          sender_id: data.senderId,
          receiver_id: data.receiverId,
        })
        .pipe(timeout(3000)),
    );

    const result = this.normalizeModerationResult(response.data);

    // Low is safe/no-violation; medium cannot be penalized without
    // explicit acknowledgement from the user.
    if (result.severity === 'low') {
      return { status: 'completed_without_violation', severity: 'low' };
    }

    if (result.severity === 'medium') {
      return { status: 'confirmation_required', severity: 'medium' };
    }

    const committed = await this.commitModerationDecision(
      data.senderId,
      data.message,
      result,
      data.operationId,
    );

    if (result.severity === 'critical' && !committed.duplicate) {
      try {
        await this.alertAdmin({
          userId: data.senderId,
          severity: result.severity,
          totalViolations: committed.totalViolations,
          periodDays: 30,
          flags: result.flags ?? [],
          occurredAt: new Date().toISOString(),
        });
      } catch (error: unknown) {
        this.logger.error(
          'Critical moderation alert failed: ' +
            (error instanceof Error ? error.message : String(error)),
        );
      }
    }

    return {
      status: committed.duplicate ? 'already_processed' : 'committed',
      severity: result.severity,
    };
  }

  async moderateMessageAsync(
    message: string,
    senderId: number,
    receiverId: number,
    messageId?: number,
  ): Promise<void> {
    await this.moderationQueue.add(
      'moderate-async',
      { message, senderId, receiverId, messageId },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    );
  }

  private fallbackModeration(
    message: string,
    _senderId: number,
  ): ModerationResult {
    const suspiciousPatterns = [
      /شماره\s*کارت/i,
      /کارت\s*به\s*کارت/i,
      /بیا\s*تلگرام/i,
    ];

    const suspicious = suspiciousPatterns.some((pattern) =>
      pattern.test(message),
    );

    if (suspicious) {
      return {
        isSafe: false,
        confidence: 0.7,
        flags: ['suspected_scam_fallback'],
        severity: 'high',
        action: 'block',
        warning: 'پیام تا بررسی امنیتی مسدود شد.',
      };
    }

    return {
      isSafe: false,
      confidence: 0,
      flags: ['moderation_unavailable'],
      severity: 'low',
      action: 'pending',
      warning:
        'بررسی امنیتی موقتاً در دسترس نیست؛ پیام تا تکمیل بررسی ارسال نمی‌شود.',
    };
  }

  private isCircuitOpen(): boolean {
    if (!this.circuitOpen) return false;
    if (new Date() > this.circuitOpenUntil) {
      this.circuitOpen = false;
      this.failureCount = 0;
      this.logger.log('Circuit closed again');
    }
    return this.circuitOpen;
  }

  private openCircuit(): void {
    this.circuitOpen = true;
    this.circuitOpenUntil = new Date(Date.now() + this.CIRCUIT_TIMEOUT);
    this.logger.warn(`Circuit opened until ${this.circuitOpenUntil}`);
  }

  /**
   * Commits the moderation log, penalty ledger, restriction and user event
   * atomically. The penalty event key is the retry deduplication boundary.
   */
  private async commitModerationDecision(
    userId: number,
    message: string,
    result: ModerationResult,
    operationId: string,
  ): Promise<{ duplicate: boolean; totalViolations: number }> {
    return this.dataSource.transaction(async (manager) => {
      if (result.severity !== 'low') {
        const penalty = await this.penaltyService.applyViolationWithManager(
          manager,
          {
            userId,
            severity: result.severity,
            eventKey: `message-moderation:${operationId}`,
            source: 'message_moderation',
            occurredAt: new Date(),
          },
        );

        // A previously committed penalty means this operation was already handled.
        if (penalty.duplicate) {
          return { duplicate: true, totalViolations: 0 };
        }
      }

      await this.saveModerationLog(manager, userId, message, result);

      if (result.severity === 'low') {
        return { duplicate: false, totalViolations: 0 };
      }

      const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const penaltyEventRepository = manager.getRepository(
        ModerationPenaltyEvent,
      );

      // Medium logs are written only after explicit acknowledgement.
      const totalViolations = await penaltyEventRepository.count({
        where: {
          userId,
          eventType: 'penalty_added',
          severity: In(['medium', 'high', 'critical']),
          occurredAt: MoreThan(cutoff),
        },
      });

      if (
        result.severity === 'critical' ||
        (result.severity === 'high' && totalViolations >= 3)
      ) {
        await this.applyRestrictionsWithManager(
          manager,
          userId,
          result.severity,
          totalViolations,
        );
      }

      const operationHash = createHash('sha256')
        .update(operationId)
        .digest('hex');

      await this.userEventService.logWithManager(manager, {
        userId,
        type: EventType.USER_VIOLATION,
        idempotencyKey: `moderation-violation:${operationHash}`,
        metadata: {
          severity: result.severity,
          flags: result.flags ?? [],
          totalViolations,
          periodDays: 30,
        },
      });

      return { duplicate: false, totalViolations };
    });
  }

  private async applyRestrictionsWithManager(
    manager: EntityManager,
    userId: number,
    severity: 'high' | 'critical',
    violationCount: number,
  ): Promise<void> {
    const userRepository = manager.getRepository(User);
    const user = await userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new Error(`Cannot apply moderation restriction: user ${userId} not found`);
    }

    const restrictionDays =
      severity === 'critical'
        ? 7 + violationCount * 2
        : violationCount * 3;

    const proposedUntil = new Date(
      Date.now() + restrictionDays * 24 * 60 * 60 * 1000,
    );

    user.canSendMessage = false;

    // Never shorten an already longer restriction.
    if (
      !user.restrictedUntil ||
      user.restrictedUntil.getTime() < proposedUntil.getTime()
    ) {
      user.restrictedUntil = proposedUntil;
    }

    await userRepository.save(user);
    this.logger.log(
      `User ${userId} restricted; proposed duration ${restrictionDays} days`,
    );
  }

  private determineAction(result: any): 'allow' | 'block' | 'flag_for_admin' {
    switch (result.severity) {
      case 'low':
        return 'allow';
      case 'medium':
        return 'allow';
      case 'high':
        return 'block';
      case 'critical':
        return 'block';
      default:
        return 'allow';
    }
  }

  private async saveModerationLog(
    manager: EntityManager,
    userId: number,
    message: string,
    result: ModerationResult,
  ): Promise<void> {
    const repository = manager.getRepository(ModerationLog);
    const messageHash = createHash('sha256').update(message).digest('hex');
    const messagePreview = message
      .substring(0, 20)
      .replace(/\d{4,}/g, '****');

    const log = repository.create({
      userId,
      messageHash,
      messagePreview,
      isSafe: result.isSafe,
      confidence: result.confidence,
      severity: result.severity,
      flags: result.flags || [],
      processingTimeMs: (result as any).processing_time_ms,
      ipAddress: (result as any).ip,
      userAgent: (result as any).user_agent,
    });

    await repository.save(log);
  }

  private async alertAdmin(alert: {
    userId: number;
    severity: string;
    totalViolations: number;
    periodDays: number;
    flags: string[];
    occurredAt: string;
  }): Promise<void> {
    const adminIds = (process.env.ADMIN_USER_IDS ?? '')
      .split(',')
      .map((id) => Number(id.trim()))
      .filter((id) => Number.isSafeInteger(id) && id > 0);

    const message =
      `🚨 تخلف محتوایی بحرانی\n` +
      `شناسه کاربر: ${alert.userId}\n` +
      `تعداد تخلفات محتوایی در ${alert.periodDays} روز اخیر: ${alert.totalViolations}\n` +
      `شدت: ${alert.severity}\n` +
      `پرچم‌ها: ${alert.flags.join(', ') || 'نامشخص'}\n` +
      `زمان: ${alert.occurredAt}`;

    if (adminIds.length === 0) {
      this.logger.error(`ADMIN_USER_IDS is not configured. Alert: ${message}`);
      return;
    }

    const results = await Promise.allSettled(
      adminIds.map((user_id) =>
        this.notificationService.createNotification({
          user_id,
          type: NotificationType.SECURITY,
          message,
        }),
      ),
    );

    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        this.logger.error(
          `Failed to notify admin ${adminIds[index]} about critical moderation violation`,
        );
      }
    });
  }

  private normalizeModerationResult(value: unknown): ModerationResult {
    if (!value || typeof value !== 'object') {
      throw new Error('Invalid moderation response');
    }

    const raw = value as Record<string, unknown>;

    const reason = typeof raw.reason === 'string' ? raw.reason : undefined;
    const unavailable =
      reason === 'moderation_unavailable' ||
      raw.layer === 'semantic_unavailable';

    const rawAllowed =
      typeof raw.allowed === 'boolean'
        ? raw.allowed
        : typeof raw.isSafe === 'boolean'
          ? raw.isSafe
          : typeof raw.is_safe === 'boolean'
            ? raw.is_safe
            : undefined;

    if (rawAllowed === undefined) {
      throw new Error('Invalid moderation safety flag');
    }

    const severity: ModerationResult['severity'] = this.isValidSeverity(raw.severity)
      ? raw.severity
      : unavailable
        ? 'low'
        : rawAllowed
          ? 'low'
          : ['violence_keyword', 'persian_profanity', 'persian_insult'].includes(reason ?? '')
            ? 'high'
            : 'medium';

    // Confidence is evidence supplied by the moderation model.
    // Never manufacture certainty from a boolean allow/deny flag.
    if (
      typeof raw.confidence !== 'number' ||
      !Number.isFinite(raw.confidence) ||
      raw.confidence < 0 ||
      raw.confidence > 1
    ) {
      throw new Error('Invalid moderation confidence');
    }
    const confidence = raw.confidence;

    const flags = Array.isArray(raw.flags)
      ? raw.flags.filter(
          (flag): flag is string =>
            typeof flag === 'string' && flag.length <= 100,
        )
      : reason
        ? [reason]
        : [];

    if (raw.flags !== undefined && !Array.isArray(raw.flags)) {
      throw new Error('Invalid moderation flags');
    }

    if (typeof raw.matched === 'string' && raw.matched.length <= 100) {
      flags.push(`matched:${raw.matched}`);
    }

    return {
      isSafe: rawAllowed,
      confidence,
      flags,
      severity,
      action: unavailable ? 'pending' : this.determineAction({ severity }),
    };
  }

  private isValidSeverity(
    value: unknown,
  ): value is ModerationResult['severity'] {
    return (
      typeof value === 'string' &&
      ['low', 'medium', 'high', 'critical'].includes(value)
    );
  }

  async getUserRiskProfile(userId: number) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: {
        id: true,
        status: true,
        canSendMessage: true,
        restrictedUntil: true,
      },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} was not found`);
    }

    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [total, logs] = await Promise.all([
      this.logRepo.count({ where: { userId, createdAt: MoreThan(since) } }),
      this.logRepo.find({
        where: { userId, createdAt: MoreThan(since) },
        order: { createdAt: 'DESC' },
        take: 500,
      }),
    ]);

    const severityCounts: Record<string, number> = {
      low: 0,
      medium: 0,
      high: 0,
      critical: 0,
    };
    const weights: Record<string, number> = {
      low: 0,
      medium: 5,
      high: 20,
      critical: 40,
    };
    let riskPoints = 0;
    const flagCounts = new Map<string, number>();

    for (const log of logs) {
      if (Object.prototype.hasOwnProperty.call(severityCounts, log.severity)) {
        severityCounts[log.severity]++;
      }
      riskPoints += weights[log.severity] ?? 0;
      for (const flag of Array.isArray(log.flags) ? log.flags : []) {
        if (typeof flag === 'string') {
          flagCounts.set(flag, (flagCounts.get(flag) ?? 0) + 1);
        }
      }
    }

    const hasEvidence = total > 0;
    const riskScore = hasEvidence ? Math.min(100, riskPoints) : null;
    const level =
      riskScore === null
        ? 'unknown'
        : riskScore >= 60
          ? 'critical'
          : riskScore >= 35
            ? 'high'
            : riskScore >= 10
              ? 'medium'
              : 'low';

    return {
      userId,
      status: hasEvidence ? 'computed' : 'insufficient_data',
      risk: riskScore,
      level,
      method: 'rule_based_moderation_log_counts_v1',
      periodDays: 30,
      evidenceCount: total,
      analyzedEvidenceCount: logs.length,
      severityCounts,
      topFlags: [...flagCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([flag, count]) => ({ flag, count })),
      lastViolationAt: logs[0]?.createdAt ?? null,
      account: {
        status: user.status ?? null,
        canSendMessage: user.canSendMessage,
        restrictedUntil: user.restrictedUntil ?? null,
      },
      limitations:
        total > logs.length
          ? ['Only the latest 500 moderation records were used in the breakdown.']
          : [],
      note: 'This is a transparent rule-based summary of recorded moderation outcomes, not a calibrated ML risk probability.',
    };
  }

  async getDailyStats(days: number = 7) {
    const requestedDays = Number(days);
    const periodDays =
      Number.isFinite(requestedDays) && Number.isInteger(requestedDays)
        ? Math.min(90, Math.max(1, requestedDays))
        : 7;
    const from = new Date(Date.now() - (periodDays - 1) * 24 * 60 * 60 * 1000);
    from.setHours(0, 0, 0, 0);
    const parameters = {
      low: 'low',
      medium: 'medium',
      high: 'high',
      critical: 'critical',
    };

    const rows = await this.logRepo
      .createQueryBuilder('log')
      .select('DATE(log.createdAt)', 'date')
      .addSelect('COUNT(*)', 'total')
      .addSelect('SUM(CASE WHEN log.severity = :low THEN 1 ELSE 0 END)', 'low')
      .addSelect('SUM(CASE WHEN log.severity = :medium THEN 1 ELSE 0 END)', 'medium')
      .addSelect('SUM(CASE WHEN log.severity = :high THEN 1 ELSE 0 END)', 'high')
      .addSelect('SUM(CASE WHEN log.severity = :critical THEN 1 ELSE 0 END)', 'critical')
      .where('log.createdAt >= :from', { from })
      .setParameters(parameters)
      .groupBy('DATE(log.createdAt)')
      .orderBy('date', 'ASC')
      .getRawMany();

    const byDay = rows.map((row) => ({
      date: String(row.date),
      total: Number(row.total ?? 0),
      low: Number(row.low ?? 0),
      medium: Number(row.medium ?? 0),
      high: Number(row.high ?? 0),
      critical: Number(row.critical ?? 0),
    }));
    const totals = byDay.reduce(
      (acc, row) => ({
        total: acc.total + row.total,
        low: acc.low + row.low,
        medium: acc.medium + row.medium,
        high: acc.high + row.high,
        critical: acc.critical + row.critical,
      }),
      { total: 0, low: 0, medium: 0, high: 0, critical: 0 },
    );

    return {
      periodDays,
      from: from.toISOString(),
      to: new Date().toISOString(),
      totals,
      byDay,
    };
  }

  async getHighRiskUsers(limit: number, minSeverity: string) {
    const severityOrder = ['low', 'medium', 'high', 'critical'];
    const thresholdIndex = severityOrder.indexOf(minSeverity);
    if (thresholdIndex < 0) {
      throw new BadRequestException('minSeverity must be one of low, medium, high, critical');
    }
    const allowedSeverities = severityOrder.slice(thresholdIndex);
    const parsedLimit = Number(limit);
    const safeLimit =
      Number.isFinite(parsedLimit) && Number.isInteger(parsedLimit)
        ? Math.min(100, Math.max(1, parsedLimit))
        : 20;
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const rows = await this.logRepo
      .createQueryBuilder('log')
      .select('log.userId', 'userId')
      .addSelect('COUNT(*)', 'violationCount')
      .addSelect('MAX(log.createdAt)', 'lastViolationAt')
      .addSelect(
        'SUM(CASE WHEN log.severity = :medium THEN 5 WHEN log.severity = :high THEN 20 WHEN log.severity = :critical THEN 40 ELSE 0 END)',
        'riskPoints',
      )
      .where('log.createdAt >= :since', { since })
      .andWhere('log.severity IN (:...severities)', {
        severities: allowedSeverities,
      })
      .setParameters({ medium: 'medium', high: 'high', critical: 'critical' })
      .groupBy('log.userId')
      .orderBy('riskPoints', 'DESC')
      .addOrderBy('lastViolationAt', 'DESC')
      .take(safeLimit)
      .getRawMany();

    if (rows.length === 0) return [];

    const ids = rows
      .map((row) => Number(row.userId))
      .filter((id) => Number.isSafeInteger(id) && id > 0);
    if (ids.length === 0) return [];

    const users = await this.userRepo
      .createQueryBuilder('user')
      .select([
        'user.id',
        'user.nickname',
        'user.status',
        'user.canSendMessage',
        'user.restrictedUntil',
      ])
      .where('user.id IN (:...ids)', { ids })
      .getMany();
    const userById = new Map(users.map((user) => [user.id, user]));

    return rows.flatMap((row) => {
      const userId = Number(row.userId);
      const user = userById.get(userId);
      if (!user) return [];
      const risk = Math.min(100, Math.max(0, Number(row.riskPoints ?? 0)));
      return [{
        userId,
        nickname: user.nickname ?? null,
        risk,
        level: risk >= 60 ? 'critical' : risk >= 35 ? 'high' : risk >= 10 ? 'medium' : 'low',
        violationCount: Number(row.violationCount ?? 0),
        lastViolationAt: row.lastViolationAt ?? null,
        status: user.status ?? null,
        canSendMessage: user.canSendMessage,
        restrictedUntil: user.restrictedUntil ?? null,
        method: 'rule_based_moderation_log_counts_v1',
      }];
    });
  }

  async unblockUser(
    userId: number,
    actorId: number,
    operationId: string,
  ) {
    if (!Number.isSafeInteger(actorId) || actorId <= 0) {
      throw new BadRequestException('A valid admin actor ID is required');
    }

    if (
      typeof operationId !== 'string' ||
      operationId.trim().length === 0 ||
      operationId.trim().length > 128
    ) {
      throw new BadRequestException('A valid operationId is required');
    }

    const normalizedOperationId = operationId.trim();
    const idempotencyHash = createHash('sha256')
      .update(`${userId}:${actorId}:${normalizedOperationId}`)
      .digest('hex');

    return this.dataSource.transaction(async (manager) => {
      const userRepository = manager.getRepository(User);
      const user = await userRepository.findOne({
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!user) {
        throw new Error(`User ${userId} was not found`);
      }

      if (
        user.status === 'admin_blocked' ||
        user.status === 'suspended' ||
        user.blockedAt ||
        user.blockReason
      ) {
        return {
          userId,
          unblocked: false,
          reason: 'account_status_requires_separate_admin_review',
          status: user.status ?? null,
        };
      }

      const previousCanSendMessage = user.canSendMessage;
      const previousRestrictedUntil = user.restrictedUntil ?? null;

      user.canSendMessage = true;
      user.restrictedUntil = undefined;
      await userRepository.save(user);

      await this.userEventService.logWithManager(manager, {
        userId,
        type: EventType.USER_UNBLOCKED,
        idempotencyKey: `moderation-admin-unblock:${idempotencyHash}`,
        metadata: {
          source: 'moderation_admin_action',
          actorId,
          previousCanSendMessage,
          previousRestrictedUntil,
        },
      });

      return {
        userId,
        unblocked: true,
        canSendMessage: user.canSendMessage,
        restrictedUntil: user.restrictedUntil ?? null,
      };
    });
  }

  async exportReportsToCsv(start: Date, end: Date) {
    const startDate = new Date(start);
    const endDate = new Date(end);
    if (
      !Number.isFinite(startDate.getTime()) ||
      !Number.isFinite(endDate.getTime()) ||
      startDate > endDate
    ) {
      throw new BadRequestException('A valid start and end date range is required');
    }

    const rows = await this.logRepo
      .createQueryBuilder('log')
      .where('log.createdAt BETWEEN :start AND :end', {
        start: startDate,
        end: endDate,
      })
      .orderBy('log.createdAt', 'ASC')
      .take(10000)
      .getMany();

    const csvCell = (value: unknown): string => {
      const raw =
        value === null || value === undefined
          ? ''
          : typeof value === 'string'
            ? value
            : typeof value === 'object'
              ? JSON.stringify(value)
              : String(value);
      const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const headers = [
      'id',
      'userId',
      'severity',
      'isSafe',
      'confidence',
      'flags',
      'messageHash',
      'createdAt',
    ];
    const records = rows.map((row) =>
      [
        row.id,
        row.userId,
        row.severity,
        row.isSafe,
        row.confidence,
        row.flags,
        row.messageHash,
        row.createdAt?.toISOString?.() ?? row.createdAt,
      ]
        .map(csvCell)
        .join(','),
    );
    return [headers.join(','), ...records].join('\r\n');
  }

  async healthCheck() {
    let database: 'ok' | 'unavailable' = 'ok';
    try {
      await this.logRepo.query('SELECT 1');
    } catch {
      database = 'unavailable';
    }
    const status =
      database === 'ok' && !this.circuitOpen ? 'ok' : 'degraded';
    return {
      status,
      database,
      moderationCircuit: this.circuitOpen ? 'open' : 'closed',
      circuitOpenUntil: this.circuitOpenUntil.toISOString(),
      aiModerationConfigured: Boolean(process.env.AI_MODERATION_URL),
      aiModerationProbe: 'not_performed',
      checkedAt: new Date().toISOString(),
    };
  }
}
