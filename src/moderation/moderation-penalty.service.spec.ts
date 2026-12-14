import { describe, expect, it, jest } from '@jest/globals';
import { ModerationPenaltyService } from './moderation-penalty.service';

describe('ModerationPenaltyService', () => {
  const makeHarness = (initialState: any, existingPenaltyEvent: any = null) => {
    const state = initialState ? { ...initialState } : null;

    const stateRepo = {
      findOne: jest.fn<(...args: any[]) => Promise<any>>()
        .mockImplementation(async () => state),
      save: jest.fn<(...args: any[]) => Promise<any>>()
        .mockImplementation(async (value: any) => Object.assign(state ?? {}, value)),
    };

    const eventRepo = {
      findOne: jest.fn<(...args: any[]) => Promise<any>>()
        .mockResolvedValue(existingPenaltyEvent),
      find: jest.fn<(...args: any[]) => Promise<any[]>>()
        .mockResolvedValue([]),
      insert: jest.fn<(...args: any[]) => Promise<any>>()
        .mockResolvedValue({ identifiers: [] }),
    };

    const queryBuilder = {
      insert: jest.fn().mockReturnThis(),
      into: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      orIgnore: jest.fn().mockReturnThis(),
      execute: jest.fn<() => Promise<any>>().mockResolvedValue({}),
    };

    const manager = {
      getRepository: jest.fn((entity: any) => {
        return entity.name === 'ModerationPenaltyState' ? stateRepo : eventRepo;
      }),
      query: jest.fn<(...args: any[]) => Promise<any>>()
        .mockResolvedValue([]),
      createQueryBuilder: jest.fn(() => queryBuilder),
    };

    const dataSource = {
      transaction: jest.fn(async (callback: any) => callback(manager)),
    };

    return {
      service: new ModerationPenaltyService(dataSource as any),
      state,
      stateRepo,
      eventRepo,
    };
  };

  it('applies the first penalty and records its durable event', async () => {
    const h = makeHarness({
      userId: 7,
      activePenalty: '0',
      cyclePenaltyBaseline: '0',
      cycleNumber: 0,
      cycleStartedAt: null,
      lastViolationAt: null,
      recoveryNotificationSentAt: null,
    });

    const result = await h.service.applyViolation({
      userId: 7,
      severity: 'medium',
      eventKey: 'message:7:first',
      source: 'message_moderation',
      occurredAt: new Date('2026-01-01T00:00:00Z'),
    });

    expect(result.applied).toBe(true);
    expect(result.duplicate).toBe(false);
    expect(result.activePenalty).toBe(5);
    expect(h.eventRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        eventKey: 'message:7:first',
        eventType: 'penalty_added',
        penaltyAmount: '5.000000',
      }),
    );
  });

  it('does not apply the same event twice', async () => {
    const h = makeHarness(
      {
        userId: 7,
        activePenalty: '5.000000',
        cyclePenaltyBaseline: '5.000000',
        cycleNumber: 1,
        cycleStartedAt: new Date('2026-01-01T00:00:00Z'),
      },
      { eventKey: 'message:7:duplicate' },
    );

    const result = await h.service.applyViolation({
      userId: 7,
      severity: 'medium',
      eventKey: 'message:7:duplicate',
      source: 'message_moderation',
    });

    expect(result.duplicate).toBe(true);
    expect(result.applied).toBe(false);
    expect(h.eventRepo.insert).not.toHaveBeenCalled();
    expect(h.stateRepo.save).not.toHaveBeenCalled();
  });

  it('records prior recovery days before starting a new violation cycle', async () => {
    const h = makeHarness({
      userId: 7,
      activePenalty: '30.000000',
      cyclePenaltyBaseline: '30.000000',
      cycleNumber: 1,
      cycleStartedAt: new Date('2026-01-01T00:00:00Z'),
      lastViolationAt: new Date('2026-01-01T00:00:00Z'),
      recoveryNotificationSentAt: null,
    });

    const result = await h.service.applyViolation({
      userId: 7,
      severity: 'medium',
      eventKey: 'message:7:second',
      source: 'message_moderation',
      occurredAt: new Date('2026-01-11T00:00:00Z'),
    });

    const inserted = h.eventRepo.insert.mock.calls.map((call: any) => call[0]);
    const recoveryEvents = inserted.filter(
      (event: any) => event.eventType === 'recovery_applied',
    );

    expect(recoveryEvents).toHaveLength(10);
    expect(recoveryEvents[0].eventKey).toBe('recovery:7:1:1');
    expect(recoveryEvents[9].eventKey).toBe('recovery:7:1:10');
    expect(result.activePenalty).toBe(25);
    expect(result.cycleNumber).toBe(2);
    expect(h.state?.cyclePenaltyBaseline).toBe('25.000000');
  });

  it('continues daily recovery when one user fails', async () => {
    const h = makeHarness(null);

    const scanQueryBuilder = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getRawMany: jest.fn<() => Promise<any[]>>()
        .mockResolvedValueOnce([{ userId: 7 }, { userId: 8 }])
        .mockResolvedValueOnce([]),
    };

    (h.service as any).dataSource.getRepository = jest
      .fn()
      .mockReturnValue({ createQueryBuilder: () => scanQueryBuilder });

    const recoverSpy = jest
      .spyOn(h.service, 'recoverUser')
      .mockRejectedValueOnce(new Error('synthetic failure'))
      .mockResolvedValueOnce({
        processed: true,
        completed: false,
        activePenalty: 5,
        recoveredAmount: 0,
        recoveryEventsCreated: 0,
      } as any);

    await h.service.recoverActivePenaltiesDaily();

    expect(recoverSpy).toHaveBeenNthCalledWith(1, 7);
    expect(recoverSpy).toHaveBeenNthCalledWith(2, 8);
    expect(recoverSpy).toHaveBeenCalledTimes(2);
  });

  it('prevents overlapping daily recovery runs in the same instance', async () => {
    const h = makeHarness(null);

    let releaseScan!: (rows: any[]) => void;
    const pendingScan = new Promise<any[]>((resolve) => {
      releaseScan = resolve;
    });

    const scanQueryBuilder = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getRawMany: jest.fn(() => pendingScan),
    };

    (h.service as any).dataSource.getRepository = jest
      .fn()
      .mockReturnValue({ createQueryBuilder: () => scanQueryBuilder });

    const firstRun = h.service.recoverActivePenaltiesDaily();

    await Promise.resolve();

    await h.service.recoverActivePenaltiesDaily();

    expect(scanQueryBuilder.getRawMany).toHaveBeenCalledTimes(1);

    releaseScan([]);
    await firstRun;

    expect(scanQueryBuilder.getRawMany).toHaveBeenCalledTimes(1);
  });

  it('records exactly 30 recovery days and completes at zero', async () => {
    const h = makeHarness({
      userId: 7,
      activePenalty: '30.000000',
      cyclePenaltyBaseline: '30.000000',
      cycleNumber: 1,
      cycleStartedAt: new Date('2026-01-01T00:00:00Z'),
    });

    const result = await h.service.recoverUser(
      7,
      new Date('2026-01-31T00:00:00Z'),
    );

    const inserted = h.eventRepo.insert.mock.calls.map((call: any) => call[0]);

    expect(result.completed).toBe(true);
    expect(result.activePenalty).toBe(0);
    expect(result.recoveryEventsCreated).toBe(30);
    expect(inserted).toHaveLength(30);
    expect(inserted[29].eventType).toBe('recovery_completed');
    expect(h.state?.activePenalty).toBe('0.000000');
    expect(h.state?.cycleStartedAt).toBeNull();
  });
});
