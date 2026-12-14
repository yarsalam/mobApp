import { describe, expect, it, jest } from '@jest/globals';
import { EventIngestionProcessor } from './event-ingestion.processor';
import { EventType } from '../type/event-type.enum';

const USER_ID = 770101;
const TARGET_ID = 770102;
const VECTOR = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];

function makeContext(
  type: EventType,
  overrides: Record<string, unknown> = {},
) {
  const event = {
    id: 880001,
    userId: USER_ID,
    targetUserId: TARGET_ID,
    type,
    createdAt: new Date(),
    ...overrides,
  };

  const eventRepo = {
    findOne: jest.fn<(...args: any[]) => Promise<any>>()
      .mockResolvedValue(event),
  };

  const metrics = {
    getUserIntelligenceMetrics:
      jest.fn<(...args: any[]) => Promise<any>>()
        .mockResolvedValue({}),
  };

  const featureStore = {
    getProfileVector:
      jest.fn<(...args: any[]) => Promise<number[]>>()
        .mockResolvedValue(VECTOR),
    updatePreferenceVector:
      jest.fn<(...args: any[]) => Promise<void>>()
        .mockResolvedValue(undefined),
    learnFeatureWeights:
      jest.fn<(...args: any[]) => Promise<void>>()
        .mockResolvedValue(undefined),
  };

  const redis = {
    exists: jest.fn<(...args: any[]) => Promise<number>>()
      .mockResolvedValue(0),
    set: jest.fn<(...args: any[]) => Promise<string>>()
      .mockResolvedValue('OK'),
    eval: jest.fn<(...args: any[]) => Promise<number>>()
      .mockResolvedValue(1),
  };

  const processor = new EventIngestionProcessor(
    eventRepo as any,
    metrics as any,
    featureStore as any,
    redis as any,
  );

  return { processor, eventRepo, metrics, featureStore, redis, event };
}

describe('AI-001 preference event dispatch contract', () => {
  it.each([
    {
      type: EventType.LIKE,
      expectedWeight: 0.35,
      featureWeight: 'match',
    },
    {
      type: EventType.SUPERLIKE,
      expectedWeight: 0.81,
      featureWeight: 'match',
    },
    {
      type: EventType.MATCH,
      expectedWeight: 1,
      featureWeight: 'match',
    },
    {
      type: EventType.SKIP,
      expectedWeight: -0.1925,
      featureWeight: null,
    },
    {
      type: EventType.USER_BLOCKED,
      expectedWeight: -1,
      featureWeight: 'block',
    },
  ])(
    'dispatches $type with the expected direction and effective weight',
    async ({ type, expectedWeight, featureWeight }) => {
      const ctx = makeContext(type);

      await ctx.processor.process({
        id: `job-${ctx.event.id}`,
        data: {
          eventId: ctx.event.id,
          userId: USER_ID,
          type,
        },
      } as any);

      expect(ctx.featureStore.getProfileVector)
        .toHaveBeenCalledWith(TARGET_ID);

      expect(ctx.featureStore.updatePreferenceVector)
        .toHaveBeenCalledTimes(1);

      const updateArgs =
        ctx.featureStore.updatePreferenceVector.mock.calls[0];

      expect(updateArgs[0]).toBe(USER_ID);
      expect(updateArgs[1]).toEqual(VECTOR);
      expect(updateArgs[2]).toBeCloseTo(expectedWeight, 8);
      expect(updateArgs[3]).toBe(ctx.event.id);

      if (featureWeight) {
        expect(ctx.featureStore.learnFeatureWeights)
          .toHaveBeenCalledWith(USER_ID, featureWeight, ctx.event.id);
      } else {
        expect(ctx.featureStore.learnFeatureWeights)
          .not.toHaveBeenCalled();
      }

      expect(ctx.redis.set).toHaveBeenCalledWith(
        `event-ingestion:completed:${ctx.event.id}`,
        '1',
        'EX',
        90 * 24 * 60 * 60,
      );
    },
  );

  it('applies the 30-day half-life to an older LIKE event', async () => {
    const createdAt = new Date(
      Date.now() - 30 * 24 * 60 * 60 * 1000,
    );
    const ctx = makeContext(EventType.LIKE, { createdAt });

    await ctx.processor.process({
      id: 'job-880002',
      data: {
        eventId: ctx.event.id,
        userId: USER_ID,
        type: EventType.LIKE,
      },
    } as any);

    const weight =
      ctx.featureStore.updatePreferenceVector.mock.calls[0][2];

    expect(weight).toBeCloseTo(0.175, 3);
  });

  it.each([
    ['missing target', undefined],
    ['zero target', 0],
    ['negative target', -1],
    ['unsafe target', Number.MAX_SAFE_INTEGER + 1],
    ['self target', USER_ID],
  ])(
    'rejects %s without completing the event',
    async (_label, targetUserId) => {
      const ctx = makeContext(EventType.LIKE, { targetUserId });

      await expect(
        ctx.processor.process({
          id: `job-invalid-${ctx.event.id}`,
          data: {
            eventId: ctx.event.id,
            userId: USER_ID,
            type: EventType.LIKE,
          },
        } as any),
      ).rejects.toThrow('Invalid targetUserId');

      expect(ctx.featureStore.getProfileVector).not.toHaveBeenCalled();
      expect(ctx.featureStore.updatePreferenceVector).not.toHaveBeenCalled();

      expect(ctx.redis.set).not.toHaveBeenCalledWith(
        `event-ingestion:completed:${ctx.event.id}`,
        '1',
        'EX',
        90 * 24 * 60 * 60,
      );
    },
  );

  it('does not complete the event when target vector retrieval fails', async () => {
    const ctx = makeContext(EventType.LIKE);

    ctx.featureStore.getProfileVector.mockRejectedValue(
      new Error('target profile vector unavailable'),
    );

    await expect(
      ctx.processor.process({
        id: 'job-vector-error',
        data: {
          eventId: ctx.event.id,
          userId: USER_ID,
          type: EventType.LIKE,
        },
      } as any),
    ).rejects.toThrow('target profile vector unavailable');

    expect(ctx.featureStore.updatePreferenceVector).not.toHaveBeenCalled();

    expect(ctx.redis.set).not.toHaveBeenCalledWith(
      `event-ingestion:completed:${ctx.event.id}`,
      '1',
      'EX',
      90 * 24 * 60 * 60,
    );
  });
});

describe('AI-001 processor replay idempotency', () => {
  it('does not learn the same event again after it is marked completed', async () => {
    const ctx = makeContext(EventType.LIKE);

    // اجرای اول: قبل و بعد از گرفتن قفل، رویداد تکمیل‌شده نیست.
    // اجرای دوم: کلید completed از قبل وجود دارد.
    ctx.redis.exists
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(1);

    const job = {
      id: `job-${ctx.event.id}`,
      data: {
        eventId: ctx.event.id,
        userId: USER_ID,
        type: EventType.LIKE,
      },
    } as any;

    await ctx.processor.process(job);
    await ctx.processor.process(job);

    expect(ctx.eventRepo.findOne).toHaveBeenCalledTimes(1);
    expect(ctx.featureStore.getProfileVector).toHaveBeenCalledTimes(1);
    expect(ctx.featureStore.updatePreferenceVector).toHaveBeenCalledTimes(1);

    expect(ctx.redis.set).toHaveBeenCalledTimes(2);
    expect(ctx.redis.set).toHaveBeenCalledWith(
      `event-ingestion:completed:${ctx.event.id}`,
      '1',
      'EX',
      90 * 24 * 60 * 60,
    );
    expect(ctx.redis.eval).toHaveBeenCalledTimes(1);
  });
});
