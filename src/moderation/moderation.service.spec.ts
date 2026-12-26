import { describe, expect, it, jest } from '@jest/globals';
import { throwError } from 'rxjs';
import { ModerationService } from './moderation.service';
import { EventType } from 'src/user-event/type/event-type.enum';
import { User } from '../users/entities/user.entity';
import { ModerationLog } from './entities/moderation-log.entity';
import { ModerationPenaltyEvent } from './entities/moderation-penalty-event.entity';

function makeQueryBuilder(rows: any[] = []) {
  const builder: any = {
    select: jest.fn(() => builder),
    addSelect: jest.fn(() => builder),
    where: jest.fn(() => builder),
    andWhere: jest.fn(() => builder),
    setParameters: jest.fn(() => builder),
    groupBy: jest.fn(() => builder),
    orderBy: jest.fn(() => builder),
    addOrderBy: jest.fn(() => builder),
    take: jest.fn(() => builder),
    getRawMany: jest.fn(async () => rows),
    getMany: jest.fn(async () => rows),
  };
  return builder;
}

async function withModerationUrl<T>(run: () => Promise<T>): Promise<T> {
  const previousUrl = process.env.AI_MODERATION_URL;
  process.env.AI_MODERATION_URL = 'http://moderation.test';

  try {
    return await run();
  } finally {
    if (previousUrl === undefined) {
      delete process.env.AI_MODERATION_URL;
    } else {
      process.env.AI_MODERATION_URL = previousUrl;
    }
  }
}

function makeService(options: any = {}) {
  const userRepo: any = {
    findOne: jest.fn(async () => options.user ?? {
      id: 42,
      status: 'active',
      canSendMessage: false,
      restrictedUntil: new Date('2026-11-11T00:00:00.000Z'),
    }),
    save: jest.fn(async (user: any) => user),
    createQueryBuilder: jest.fn(() => options.userBuilder ?? makeQueryBuilder([])),
  };
  const logRepo: any = {
    count: jest.fn(async () => options.total ?? 0),
    find: jest.fn(async () => options.logs ?? []),
    createQueryBuilder: jest.fn(() => options.logBuilder ?? makeQueryBuilder([])),
    query: jest.fn(async () => [{ ok: 1 }]),
  };
  const userEventService: any = { log: jest.fn(async () => undefined) };

  const httpService: any = options.httpService ?? {
    post: jest.fn(),
  };

  const moderationQueue: any = options.moderationQueue ?? {
    add: jest.fn(async () => undefined),
  };

  const transactionLogRepository: any = {
    create: jest.fn((value: any) => value),
    save: jest.fn(async (value: any) => value),
  };

  const transactionPenaltyEventRepository: any = {
    count: jest.fn(async () => options.total ?? 0),
  };

  const transactionUserRepository: any = {
    findOne: jest.fn(async () => options.transactionUser ?? {
      id: 42,
      canSendMessage: true,
      restrictedUntil: null,
    }),
    save: jest.fn(async (user: any) => user),
  };

  const manager: any = {
    getRepository: jest.fn((entity: any) => {
      if (entity === ModerationLog) {
        return transactionLogRepository;
      }

      if (entity === ModerationPenaltyEvent) {
        return transactionPenaltyEventRepository;
      }

      if (entity === User) {
        return transactionUserRepository;
      }

      throw new Error(`Unexpected transaction repository: ${entity?.name}`);
    }),
  };

  const penaltyService: any = {
    applyViolation: jest.fn(),
    applyViolationWithManager: jest.fn(async () => ({
      applied: true,
      duplicate: false,
      activePenalty: 10,
      cycleNumber: 1,
    })),
  };

  const dataSource: any = {
    transaction: jest.fn(async (callback: any) => callback(manager)),
  };

  userEventService.logWithManager = jest.fn(async () => undefined);

  const service = new ModerationService(
    userRepo,
    {} as any,
    logRepo,
    userEventService,
    httpService,
    {} as any,
    moderationQueue,
    penaltyService,
    dataSource,
  );
  return {
    service,
    userRepo,
    logRepo,
    httpService,
    moderationQueue,
    userEventService,
    penaltyService,
    dataSource,
    transactionLogRepository,
    transactionPenaltyEventRepository,
    transactionUserRepository,
  };
}

describe('ModerationService operational safety contracts', () => {
  it('does not fabricate a zero-risk profile when no moderation evidence exists', async () => {
    const h = makeService({ total: 0, logs: [] });

    const result = await h.service.getUserRiskProfile(42);

    expect(result.status).toBe('insufficient_data');
    expect(result.risk).toBeNull();
    expect(result.level).toBe('unknown');
    expect(result.evidenceCount).toBe(0);
  });

  it('computes a transparent rule-based risk summary from recorded severities', async () => {
    const h = makeService({
      total: 3,
      logs: [
        { severity: 'medium', flags: ['external_contact'], createdAt: new Date('2026-11-09T10:00:00Z') },
        { severity: 'high', flags: ['scam'], createdAt: new Date('2026-11-09T11:00:00Z') },
        { severity: 'critical', flags: ['threat'], createdAt: new Date('2026-11-09T12:00:00Z') },
      ],
    });

    const result = await h.service.getUserRiskProfile(42);

    expect(result.risk).toBe(65);
    expect(result.level).toBe('critical');
    expect(result.method).toBe('rule_based_moderation_log_counts_v1');
    expect(result.topFlags[0]).toEqual({ flag: 'external_contact', count: 1 });
    expect(result.note).toContain('not a calibrated ML risk probability');
  });

  it('returns actual aggregated daily moderation rows and bounded date window', async () => {
    const builder = makeQueryBuilder([
      { date: '2026-11-09', total: '4', low: '1', medium: '1', high: '1', critical: '1' },
    ]);
    const h = makeService({ logBuilder: builder });

    const result = await h.service.getDailyStats(7);

    expect(builder.getRawMany).toHaveBeenCalledTimes(1);
    expect(result.periodDays).toBe(7);
    expect(result.totals).toEqual({ total: 4, low: 1, medium: 1, high: 1, critical: 1 });
    expect(result.byDay[0].date).toBe('2026-11-09');
  });

  it('enriches high-risk users only from matching log evidence and selected safe fields', async () => {
    const logBuilder = makeQueryBuilder([
      { userId: '42', violationCount: '3', riskPoints: '65', lastViolationAt: new Date('2026-11-09T12:00:00Z') },
    ]);
    const userBuilder = makeQueryBuilder([
      { id: 42, nickname: 'sample', status: 'active', canSendMessage: false, restrictedUntil: null },
    ]);
    const h = makeService({ logBuilder, userBuilder });

    const result = await h.service.getHighRiskUsers(20, 'high');

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ userId: 42, risk: 65, level: 'critical', violationCount: 3 });
    expect(userBuilder.select).toHaveBeenCalledWith([
      'user.id',
      'user.nickname',
      'user.status',
      'user.canSendMessage',
      'user.restrictedUntil',
    ]);
  });

  it('does not lift a separate account-level suspension through the moderation unblock endpoint', async () => {
    const user = { id: 42, status: 'admin_blocked', canSendMessage: false };
    const h = makeService({ transactionUser: user });

    const result = await h.service.unblockUser(42, 17, 'qa-unblock-operation-001');

    expect(result.unblocked).toBe(false);
    expect(result.reason).toBe('account_status_requires_separate_admin_review');
    expect(h.transactionUserRepository.save).not.toHaveBeenCalled();
    expect(h.userEventService.logWithManager).not.toHaveBeenCalled();
  });

  it('clears only a moderation messaging restriction and records an audit event', async () => {
    const user = {
      id: 42,
      status: 'active',
      canSendMessage: false,
      restrictedUntil: new Date('2026-11-11T00:00:00Z'),
    };
    const h = makeService({ transactionUser: user });

    const result = await h.service.unblockUser(42, 17, 'qa-unblock-operation-002');

    expect(result.unblocked).toBe(true);
    expect(user.canSendMessage).toBe(true);
    expect(user.restrictedUntil).toBeUndefined();
    expect(h.transactionUserRepository.save).toHaveBeenCalledWith(user);
    expect(h.dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(h.userEventService.logWithManager).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        userId: 42,
        type: EventType.USER_UNBLOCKED,
        idempotencyKey: expect.stringMatching(/^moderation-admin-unblock:/),
        metadata: {
          source: 'moderation_admin_action',
          actorId: 17,
          previousCanSendMessage: false,
          previousRestrictedUntil: new Date('2026-11-11T00:00:00Z'),
        },
      }),
    );
  });

  it('reports database health without claiming that the remote AI service was probed', async () => {
    const h = makeService();

    const result = await h.service.healthCheck();

    expect(h.logRepo.query).toHaveBeenCalledWith('SELECT 1');
    expect(result.database).toBe('ok');
    expect(result.aiModerationProbe).toBe('not_performed');
  });

  it('rejects moderation responses that omit model confidence instead of inventing certainty', () => {
    const h = makeService();
    expect(() =>
      (h.service as any).normalizeModerationResult({ allowed: true, severity: 'low' }),
    ).toThrow('Invalid moderation confidence');
  });

  it('rejects non-finite or out-of-range moderation confidence', () => {
    const h = makeService();
    for (const confidence of [Number.NaN, Number.POSITIVE_INFINITY, -0.1, 1.1]) {
      expect(() =>
        (h.service as any).normalizeModerationResult({
          allowed: true,
          severity: 'low',
          confidence,
        }),
      ).toThrow('Invalid moderation confidence');
    }
  });

  it('preserves the exact finite confidence supplied by the moderation model', () => {
    const h = makeService();
    const result = (h.service as any).normalizeModerationResult({
      allowed: true,
      severity: 'low',
      confidence: 0.42,
    });
    expect(result.confidence).toBe(0.42);
  });

  it('maps explicit Persian profanity and insults to blocking severity', () => {
    const h = makeService();

    for (const reason of ['persian_profanity', 'persian_insult']) {
      const result = (h.service as any).normalizeModerationResult({
        allowed: false,
        reason,
        confidence: 1,
      });

      expect(result.severity).toBe('high');
      expect(result.action).toBe('block');
    }
  });

  it('commits penalty, moderation log and violation event in one transaction', async () => {
    const h = makeService({ total: 1 });

    const result = await (h.service as any).commitModerationDecision(
      42,
      'medium test message',
      {
        isSafe: false,
        confidence: 0.9,
        severity: 'medium',
        flags: ['test'],
      },
      'operation-medium-001',
    );

    expect(h.dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(h.penaltyService.applyViolationWithManager).toHaveBeenCalledTimes(1);
    expect(h.transactionLogRepository.save).toHaveBeenCalledTimes(1);
    expect(h.transactionPenaltyEventRepository.count).toHaveBeenCalledTimes(1);
    expect(h.transactionUserRepository.save).not.toHaveBeenCalled();
    expect(h.userEventService.logWithManager).toHaveBeenCalledTimes(1);

    const managerPassedToPenalty =
      h.penaltyService.applyViolationWithManager.mock.calls[0][0];

    const managerPassedToEvent =
      h.userEventService.logWithManager.mock.calls[0][0];

    expect(managerPassedToEvent).toBe(managerPassedToPenalty);
    expect(result).toEqual({
      duplicate: false,
      totalViolations: 1,
    });
  });

  it('does not write another moderation log or event for a duplicate operation', async () => {
    const h = makeService();

    h.penaltyService.applyViolationWithManager.mockResolvedValue({
      applied: false,
      duplicate: true,
      activePenalty: 10,
      cycleNumber: 1,
    });

    const result = await (h.service as any).commitModerationDecision(
      42,
      'duplicate test message',
      {
        isSafe: false,
        confidence: 0.9,
        severity: 'high',
        flags: ['test'],
      },
      'operation-duplicate-001',
    );

    expect(result.duplicate).toBe(true);
    expect(h.transactionLogRepository.save).not.toHaveBeenCalled();
    expect(h.transactionPenaltyEventRepository.count).not.toHaveBeenCalled();
    expect(h.userEventService.logWithManager).not.toHaveBeenCalled();
  });

  it('propagates event persistence failures out of the transaction', async () => {
    const h = makeService();

    h.userEventService.logWithManager.mockRejectedValue(
      new Error('event persistence failed'),
    );

    await expect(
      (h.service as any).commitModerationDecision(
        42,
        'event failure test',
        {
          isSafe: false,
          confidence: 0.9,
          severity: 'medium',
          flags: ['test'],
        },
        'operation-event-failure-001',
      ),
    ).rejects.toThrow('event persistence failed');

    expect(h.dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(h.transactionLogRepository.save).toHaveBeenCalledTimes(1);
    expect(h.userEventService.logWithManager).toHaveBeenCalledTimes(1);
  });
  it.each([1, 2])(
    'does not restrict a user for a high violation when the 30-day count is %i',
    async (total) => {
      const h = makeService({ total });

      const result = await (h.service as any).commitModerationDecision(
        42,
        'high test message',
        {
          isSafe: false,
          confidence: 0.95,
          severity: 'high',
          flags: ['test'],
        },
        `high-under-threshold-${total}`,
      );

      expect(result.totalViolations).toBe(total);
      expect(h.transactionPenaltyEventRepository.count).toHaveBeenCalledTimes(1);
      expect(h.transactionUserRepository.findOne).not.toHaveBeenCalled();
      expect(h.transactionUserRepository.save).not.toHaveBeenCalled();
    },
  );

  it('restricts a user for 9 days on the third high violation', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-12T10:00:00.000Z'));

    try {
      const user = {
        id: 42,
        canSendMessage: true,
        restrictedUntil: null as Date | null,
      };
      const h = makeService({ total: 3, transactionUser: user });

      const result = await (h.service as any).commitModerationDecision(
        42,
        'third high test message',
        {
          isSafe: false,
          confidence: 0.95,
          severity: 'high',
          flags: ['test'],
        },
        'high-third-violation',
      );

      expect(result.totalViolations).toBe(3);
      expect(user.canSendMessage).toBe(false);
      expect(user.restrictedUntil).toEqual(
        new Date('2026-12-21T10:00:00.000Z'),
      );
      expect(h.transactionUserRepository.save).toHaveBeenCalledWith(user);
    } finally {
      jest.useRealTimers();
    }
  });

  it('applies a critical restriction immediately using the approved duration formula', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-12T10:00:00.000Z'));

    try {
      const user = {
        id: 42,
        canSendMessage: true,
        restrictedUntil: null as Date | null,
      };
      const h = makeService({ total: 2, transactionUser: user });

      const result = await (h.service as any).commitModerationDecision(
        42,
        'critical test message',
        {
          isSafe: false,
          confidence: 0.99,
          severity: 'critical',
          flags: ['test'],
        },
        'critical-immediate-restriction',
      );

      expect(result.totalViolations).toBe(2);
      expect(user.canSendMessage).toBe(false);
      // 7 + (2 × 2) = 11 days
      expect(user.restrictedUntil).toEqual(
        new Date('2026-12-23T10:00:00.000Z'),
      );
      expect(h.transactionUserRepository.save).toHaveBeenCalledWith(user);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('ModerationService queue retry contracts', () => {
  it('enqueues a commit-mode request when the circuit breaker is already open', async () => {
    const h = makeService();

    (h.service as any).circuitOpen = true;
    (h.service as any).circuitOpenUntil =
      new Date(Date.now() + 60_000);

    const result = await h.service.moderateMessage(
      'hello there',
      42,
      99,
      undefined,
      false,
      'circuit-commit-001',
      'commit',
    );

    expect(result.flags).toContain('moderation_unavailable');
    expect(h.moderationQueue.add).toHaveBeenCalledTimes(1);

    const [jobName, payload, options] =
      h.moderationQueue.add.mock.calls[0];

    expect(jobName).toBe('process-later');
    expect(payload).toMatchObject({
      message: 'hello there',
      senderId: 42,
      receiverId: 99,
      operationId: 'circuit-commit-001',
    });
    expect(options.jobId).toMatch(/^moderation-/);
    expect(options.attempts).toBe(3);
  });

  it('does not enqueue a preview request when the circuit breaker is open', async () => {
    const h = makeService();

    (h.service as any).circuitOpen = true;
    (h.service as any).circuitOpenUntil =
      new Date(Date.now() + 60_000);

    const result = await h.service.moderateMessage(
      'hello there',
      42,
      99,
      undefined,
      false,
      'circuit-preview-001',
      'preview',
    );

    expect(result.flags).toContain('moderation_unavailable');
    expect(h.moderationQueue.add).not.toHaveBeenCalled();
  });

  it('enqueues an AI failure using the original operationId', async () => {
    await withModerationUrl(async () => {
      const httpService = {
        post: jest.fn(() =>
          throwError(() => new Error('AI service unavailable')),
        ),
      };

      const h = makeService({ httpService });

      const result = await h.service.moderateMessage(
        'hello there',
        42,
        99,
        undefined,
        false,
        'ai-failure-operation-001',
        'commit',
      );

      expect(result.flags).toContain('moderation_unavailable');
      expect(httpService.post).toHaveBeenCalledTimes(1);
      expect(h.moderationQueue.add).toHaveBeenCalledTimes(1);

      const [, payload] = h.moderationQueue.add.mock.calls[0];

      expect(payload.operationId).toBe('ai-failure-operation-001');
      expect(payload.senderId).toBe(42);
      expect(payload.receiverId).toBe(99);
    });
  });

  it('returns fallback moderation when queue enqueue fails', async () => {
    await withModerationUrl(async () => {
      const moderationQueue = {
        add: jest.fn(async () => {
          throw new Error('Redis queue unavailable');
        }),
      };

      const httpService = {
        post: jest.fn(() =>
          throwError(() => new Error('AI service unavailable')),
        ),
      };

      const h = makeService({ httpService, moderationQueue });

      const result = await h.service.moderateMessage(
        'hello there',
        42,
        99,
        undefined,
        false,
        'queue-failure-operation-001',
        'commit',
      );

      expect(httpService.post).toHaveBeenCalledTimes(1);
      expect(moderationQueue.add).toHaveBeenCalledTimes(1);
      expect(result.flags).toContain('moderation_unavailable');
      expect(result.action).toBe('pending');
    });
  });
});
