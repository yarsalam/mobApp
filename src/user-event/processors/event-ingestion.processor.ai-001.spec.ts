import { describe, expect, it, jest } from '@jest/globals';
import { EventIngestionProcessor } from './event-ingestion.processor';
import { EventType } from '../type/event-type.enum';

describe('EventIngestionProcessor AI-001 refresh retry contract', () => {
  function makeProcessor(eventId: number, refreshResult: boolean) {
    const event = {
      id: eventId,
      userId: 42001,
      type: EventType.PROFILE_UPDATE,
    };

    const eventRepo = {
      findOne: jest.fn<(...args: any[]) => Promise<any>>()
        .mockResolvedValue(event),
    };

    const userMetricsService = {
      getUserIntelligenceMetrics:
        jest.fn<(...args: any[]) => Promise<any>>()
          .mockResolvedValue({}),
    };

    const featureStore = {
      learnFeatureWeights:
        jest.fn<(...args: any[]) => Promise<void>>()
          .mockResolvedValue(undefined),
      refreshSingle:
        jest.fn<(...args: any[]) => Promise<boolean>>()
          .mockResolvedValue(refreshResult),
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
      userMetricsService as any,
      featureStore as any,
      redis as any,
    );

    return {
      processor,
      eventRepo,
      userMetricsService,
      featureStore,
      redis,
    };
  }

  it('does not mark the event completed when feature refresh returns false', async () => {
    const ctx = makeProcessor(77001, false);

    await expect(
      ctx.processor.process({
        id: 'job-77001',
        data: { eventId: 77001, userId: 42001, type: EventType.PROFILE_UPDATE },
      } as any),
    ).rejects.toThrow(
      'Feature refresh did not produce a valid snapshot for user 42001',
    );

    expect(ctx.featureStore.learnFeatureWeights).toHaveBeenCalledWith(
      42001,
      'profile_completed',
      77001,
    );
    expect(ctx.featureStore.refreshSingle).toHaveBeenCalledWith(42001);

    expect(ctx.redis.set).toHaveBeenCalledTimes(1);
    expect(ctx.redis.set).toHaveBeenCalledWith(
      'event-ingestion:lock:77001',
      expect.any(String),
      'EX',
      300,
      'NX',
    );
    expect(ctx.redis.set).not.toHaveBeenCalledWith(
      'event-ingestion:completed:77001',
      '1',
      'EX',
      90 * 24 * 60 * 60,
    );

    expect(ctx.redis.eval).toHaveBeenCalledTimes(1);
  });

  it('marks the event completed only after feature refresh succeeds', async () => {
    const ctx = makeProcessor(77002, true);

    await expect(
      ctx.processor.process({
        id: 'job-77002',
        data: { eventId: 77002, userId: 42001, type: EventType.PROFILE_UPDATE },
      } as any),
    ).resolves.toBeUndefined();

    expect(ctx.redis.set).toHaveBeenCalledWith(
      'event-ingestion:completed:77002',
      '1',
      'EX',
      90 * 24 * 60 * 60,
    );
    expect(ctx.redis.eval).toHaveBeenCalledTimes(1);
  });
});
