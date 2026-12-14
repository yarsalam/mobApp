import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, EntityManager, In } from 'typeorm';
import { ModerationPenaltyState } from './entities/moderation-penalty-state.entity';
import { ModerationPenaltyEvent } from './entities/moderation-penalty-event.entity';
import {
  calculatePenaltyRecovery,
  startNewPenaltyCycle,
} from './moderation-penalty.policy';

const PENALTY_BY_SEVERITY = {
  medium: 5,
  high: 10,
  critical: 30,
} as const;

type ViolationSeverity = keyof typeof PENALTY_BY_SEVERITY;

export interface ApplyModerationPenaltyInput {
  userId: number;
  severity: ViolationSeverity;
  eventKey: string;
  source: string;
  referenceId?: string;
  occurredAt?: Date;
}

export interface ApplyModerationPenaltyResult {
  applied: boolean;
  duplicate: boolean;
  activePenalty: number;
  cycleNumber: number;
}

export interface RecoverModerationPenaltyResult {
  processed: boolean;
  activePenalty: number;
  elapsedCleanDays: number;
  completed: boolean;
  cycleNumber: number;
  recoveryEventsCreated: number;
}

@Injectable()
export class ModerationPenaltyService {
  private readonly logger = new Logger(ModerationPenaltyService.name);
  private recoveryJobRunning = false;

  constructor(private readonly dataSource: DataSource) {}

  /**
   * Daily recovery of active moderation penalties.
   * Processes users in ascending ID batches and isolates per-user failures.
   */
  @Cron('30 2 * * *')
  async recoverActivePenaltiesDaily(): Promise<void> {
    if (this.recoveryJobRunning) {
      this.logger.warn('Daily moderation penalty recovery is already running');
      return;
    }

    this.recoveryJobRunning = true;
    let lastUserId = 0;
    let processed = 0;
    let failed = 0;

    try {
      const stateRepo = this.dataSource.getRepository(ModerationPenaltyState);

      while (true) {
        const rows = await stateRepo
          .createQueryBuilder('state')
          .select('state.userId', 'userId')
          .where('state.activePenalty > 0')
          .andWhere('state.cycleStartedAt IS NOT NULL')
          .andWhere('state.userId > :lastUserId', { lastUserId })
          .orderBy('state.userId', 'ASC')
          .take(100)
          .getRawMany<{ userId: number }>();

        if (rows.length === 0) break;

        for (const row of rows) {
          const userId = Number(row.userId);
          lastUserId = userId;

          try {
            await this.recoverUser(userId);
            processed++;
          } catch (error) {
            failed++;
            this.logger.error(
              `Penalty recovery failed for user ${userId}: ${
                error instanceof Error ? error.message : String(error)
              }`,
            );
          }
        }
      }

      this.logger.log(
        `Daily moderation penalty recovery finished: processed=${processed}, failed=${failed}`,
      );
    } catch (error) {
      this.logger.error(
        `Daily moderation penalty recovery job failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    } finally {
      this.recoveryJobRunning = false;
    }
  }

  /**
   * Applies one durable penalty event.
   * The caller must provide the same eventKey when retrying the same violation.
   * User.trustScore is deliberately never modified here.
   */
  async applyViolation(
    input: ApplyModerationPenaltyInput,
  ): Promise<ApplyModerationPenaltyResult> {
    return this.dataSource.transaction((manager) =>
      this.applyViolationWithManager(manager, input),
    );
  }

  /**
   * Same semantics as applyViolation, but runs inside a caller-provided
   * transaction. Use this when the penalty must be recorded atomically
   * together with other durable writes (for example, an orchestrator step).
   */
  async applyViolationWithManager(
    manager: EntityManager,
    input: ApplyModerationPenaltyInput,
  ): Promise<ApplyModerationPenaltyResult> {
    this.validateUserId(input.userId);
    this.validateEventKey(input.eventKey);

    if (!input.source || input.source.length > 64) {
      throw new Error('A source of at most 64 characters is required');
    }

    const occurredAt = input.occurredAt ?? new Date();
    if (!(occurredAt instanceof Date) || Number.isNaN(occurredAt.getTime())) {
      throw new Error('A valid violation timestamp is required');
    }

    const penaltyAmount = PENALTY_BY_SEVERITY[input.severity];
    if (!penaltyAmount) {
      throw new Error('Unsupported moderation violation severity');
    }

    const stateRepo = manager.getRepository(ModerationPenaltyState);
    const eventRepo = manager.getRepository(ModerationPenaltyEvent);

    // Create the per-user lock row if this is the first penalty.
    // MySQL INSERT IGNORE makes concurrent first-use safe.
    await manager.query(
      'INSERT IGNORE INTO `moderation_penalty_states` (`userId`) VALUES (?)',
      [input.userId],
    );

    const state = await stateRepo.findOne({
      where: { userId: input.userId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!state) {
      throw new Error('Could not lock moderation penalty state');
    }

    const existingEvent = await eventRepo.findOne({
      where: { eventKey: input.eventKey },
    });

    if (existingEvent) {
      return {
        applied: false,
        duplicate: true,
        activePenalty: Number(state.activePenalty),
        cycleNumber: state.cycleNumber,
      };
    }

    let remainingPenalty = Number(state.activePenalty);

    if (state.cycleStartedAt) {
      const recovery = calculatePenaltyRecovery(
        Number(state.cyclePenaltyBaseline),
        state.cycleStartedAt,
        occurredAt,
      );
      remainingPenalty = recovery.activePenalty;

      // Persist every completed clean day before the new violation
      // resets the cycle. This preserves the complete recovery ledger.
      if (recovery.elapsedCleanDays > 0) {
        const existingRecoveryEvents = await eventRepo.find({
          where: {
            userId: input.userId,
            cycleNumber: state.cycleNumber,
            eventType: In(['recovery_applied', 'recovery_completed']),
          },
        });

        const existingKeys = new Set(
          existingRecoveryEvents.map((event) => event.eventKey),
        );
        const baseline = Number(state.cyclePenaltyBaseline);

        for (let day = 1; day <= recovery.elapsedCleanDays; day++) {
          const eventKey = `recovery:${input.userId}:${state.cycleNumber}:${day}`;
          if (existingKeys.has(eventKey)) continue;

          const activeAfter =
            day === 30
              ? 0
              : Math.max(
                  0,
                  Math.round((baseline * (30 - day) / 30) * 1_000_000) /
                    1_000_000,
                );

          const previousActive =
            day === 1
              ? baseline
              : Math.max(
                  0,
                  Math.round((baseline * (31 - day) / 30) * 1_000_000) /
                    1_000_000,
                );

          const recoveredAmount =
            Math.round((previousActive - activeAfter) * 1_000_000) /
            1_000_000;

          await eventRepo.insert({
            eventKey,
            userId: input.userId,
            eventType:
              day === 30 ? 'recovery_completed' : 'recovery_applied',
            severity: null,
            penaltyAmount: '0',
            recoveredAmount: recoveredAmount.toFixed(6),
            activePenaltyAfter: activeAfter.toFixed(6),
            cycleNumber: state.cycleNumber,
            source: 'scheduled_recovery',
            referenceId: `day:${day}`,
            occurredAt: new Date(
              state.cycleStartedAt.getTime() +
                day * 24 * 60 * 60 * 1000,
            ),
          });
        }
      }
    }

    const next = startNewPenaltyCycle(
      remainingPenalty,
      penaltyAmount,
      occurredAt,
      state.cycleNumber,
    );

    state.activePenalty = next.activePenalty.toFixed(6);
    state.cyclePenaltyBaseline = next.cyclePenaltyBaseline.toFixed(6);
    state.cycleStartedAt = next.cycleStartedAt;
    state.cycleNumber = next.cycleNumber;
    state.lastViolationAt = occurredAt;
    state.recoveryNotificationSentAt = null;

    await stateRepo.save(state);

    await eventRepo.insert({
      eventKey: input.eventKey,
      userId: input.userId,
      eventType: 'penalty_added',
      severity: input.severity,
      penaltyAmount: penaltyAmount.toFixed(6),
      recoveredAmount: '0',
      activePenaltyAfter: next.activePenalty.toFixed(6),
      cycleNumber: next.cycleNumber,
      source: input.source,
      referenceId: input.referenceId ?? null,
      occurredAt,
    });

    return {
      applied: true,
      duplicate: false,
      activePenalty: next.activePenalty,
      cycleNumber: next.cycleNumber,
    };
  }

  /**
   * Applies all missing completed-day recovery ledger entries up to evaluatedAt.
   * Safe to retry: each user/cycle/day has a stable unique event key.
   * Notification delivery is intentionally handled by a separate durable step.
   */
  async recoverUser(
    userId: number,
    evaluatedAt = new Date(),
  ): Promise<RecoverModerationPenaltyResult> {
    this.validateUserId(userId);

    if (!(evaluatedAt instanceof Date) || Number.isNaN(evaluatedAt.getTime())) {
      throw new Error('A valid recovery evaluation timestamp is required');
    }

    return this.dataSource.transaction(async (manager) => {
      const stateRepo = manager.getRepository(ModerationPenaltyState);
      const eventRepo = manager.getRepository(ModerationPenaltyEvent);

      const state = await stateRepo.findOne({
        where: { userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!state || !state.cycleStartedAt || Number(state.activePenalty) <= 0) {
        return {
          processed: false,
          activePenalty: state ? Number(state.activePenalty) : 0,
          elapsedCleanDays: 0,
          completed: false,
          cycleNumber: state?.cycleNumber ?? 0,
          recoveryEventsCreated: 0,
        };
      }

      const recovery = calculatePenaltyRecovery(
        Number(state.cyclePenaltyBaseline),
        state.cycleStartedAt,
        evaluatedAt,
      );

      if (recovery.elapsedCleanDays === 0) {
        return {
          processed: true,
          activePenalty: Number(state.activePenalty),
          elapsedCleanDays: 0,
          completed: false,
          cycleNumber: state.cycleNumber,
          recoveryEventsCreated: 0,
        };
      }

      const existingRecoveryEvents = await eventRepo.find({
        where: {
          userId,
          cycleNumber: state.cycleNumber,
          eventType: In(['recovery_applied', 'recovery_completed']),
        },
      });

      const existingKeys = new Set(
        existingRecoveryEvents.map((event) => event.eventKey),
      );

      let created = 0;
      const baseline = Number(state.cyclePenaltyBaseline);

      for (let day = 1; day <= recovery.elapsedCleanDays; day++) {
        const eventKey = `recovery:${userId}:${state.cycleNumber}:${day}`;

        if (existingKeys.has(eventKey)) {
          continue;
        }

        const activeAfter =
          day === 30
            ? 0
            : Math.max(
                0,
                Math.round((baseline * (30 - day) / 30) * 1_000_000) /
                  1_000_000,
              );

        const previousActive =
          day === 1
            ? baseline
            : Math.max(
                0,
                Math.round((baseline * (31 - day) / 30) * 1_000_000) /
                  1_000_000,
              );

        const recoveredAmount =
          Math.round((previousActive - activeAfter) * 1_000_000) /
          1_000_000;

        await eventRepo.insert({
          eventKey,
          userId,
          eventType: day === 30 ? 'recovery_completed' : 'recovery_applied',
          severity: null,
          penaltyAmount: '0',
          recoveredAmount: recoveredAmount.toFixed(6),
          activePenaltyAfter: activeAfter.toFixed(6),
          cycleNumber: state.cycleNumber,
          source: 'scheduled_recovery',
          referenceId: `day:${day}`,
          occurredAt: new Date(
            state.cycleStartedAt.getTime() + day * 24 * 60 * 60 * 1000,
          ),
        });

        created++;
      }

      state.activePenalty = recovery.activePenalty.toFixed(6);

      if (recovery.isRecovered) {
        state.activePenalty = '0.000000';
        state.cyclePenaltyBaseline = '0.000000';
        state.cycleStartedAt = null;
      }

      await stateRepo.save(state);

      return {
        processed: true,
        activePenalty: recovery.activePenalty,
        elapsedCleanDays: recovery.elapsedCleanDays,
        completed: recovery.isRecovered,
        cycleNumber: state.cycleNumber,
        recoveryEventsCreated: created,
      };
    });
  }

  private validateUserId(userId: number): void {
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new Error('A valid positive userId is required');
    }
  }

  private validateEventKey(eventKey: string): void {
    if (
      typeof eventKey !== 'string' ||
      eventKey.trim().length === 0 ||
      eventKey.length > 191
    ) {
      throw new Error('eventKey must contain 1 to 191 characters');
    }
  }
}
