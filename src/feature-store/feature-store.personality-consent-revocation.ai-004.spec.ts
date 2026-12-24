import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { FeatureStoreService } from './feature-store.service';
import { QDRANT_COLLECTION, VECTOR_DIMS } from './feature-store.constan';

const USER_ID = 880102;
const LOCK_KEY = `feature-store:personality-consent:lock:${USER_ID}`;

function makeSnapshot() {
  return {
    userId: USER_ID,
    profileVector: Array(10).fill(0.2),
    preferenceVector: Array(10).fill(0.1),
    positivePreferenceVector: Array(10).fill(0.1),
    negativePreferenceVector: Array(10).fill(0),
    behaviorVector: Array(5).fill(0.1),
    personalityVector: [0.8, 0.7, 0.6, 0.5, 0.4],
    geoVector: [0.1, 0.2],
    phase: 'warm',
    trustScore: 70,
  };
}

function createHarness() {
  const snapshot = makeSnapshot();

  const featureRepo = {
    findOne: jest.fn(async () => snapshot),
    save: jest.fn(async (value: any) => value),
    create: jest.fn((value: any) => value),
  };

  const redis = {
    set: jest.fn(async () => 'OK'),
    del: jest.fn(async () => 1),
    eval: jest.fn(async (..._args: any[]) => 1),
  };

  const userRepo = {
    findOne: jest.fn(async () => null),
  };

  const personalityService = {
    getBatchMatchingEligibility: jest.fn(async () => new Map([[USER_ID, false]])),
  };

  const qdrant = {
    retrieve: jest.fn(async () => [
      {
        id: USER_ID,
        vector: Array.from({ length: VECTOR_DIMS.total }, (_, index) => index + 1),
        payload: { userId: USER_ID, preserved: true },
      },
    ]),
    upsert: jest.fn(async () => ({})),
  };

  const service = new FeatureStoreService(
    featureRepo as any,
    userRepo as any,
    redis as any,
    personalityService as any,
    {} as any,
    {} as any,
    qdrant as any,
    {} as any,
  );

  return {
    service,
    snapshot,
    featureRepo,
    userRepo,
    redis,
    personalityService,
    qdrant,
  };
}

describe('AI-004 personality consent lock heartbeat', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('renews the lock every 60 seconds using the ownership token', async () => {
    jest.useFakeTimers();

    const h = createHarness();
    let finishOperation!: (value: string) => void;

    const pendingOperation = new Promise<string>((resolve) => {
      finishOperation = resolve;
    });

    const result = (h.service as any).withPersonalityConsentLock(
      USER_ID,
      () => pendingOperation,
    );

    await Promise.resolve();

    await jest.advanceTimersByTimeAsync(60_000);

    expect(h.redis.eval).toHaveBeenCalledTimes(1);

    const renewalCall = h.redis.eval.mock.calls[0] as any[];
    expect(renewalCall[1]).toBe(1);
    expect(renewalCall[2]).toBe(LOCK_KEY);
    expect(typeof renewalCall[3]).toBe('string');
    expect(renewalCall[4]).toBe('300');
    expect(renewalCall[0]).toContain('EXPIRE');

    finishOperation('completed');

    await expect(result).resolves.toBe('completed');
    expect(h.redis.eval).toHaveBeenCalledTimes(2);
  });

  it('blocks the next write when ownership verification fails', async () => {
    const h = createHarness();
    h.redis.eval.mockResolvedValueOnce(0);

    let writes = 0;

    await expect(
      (h.service as any).withPersonalityConsentLock(
        USER_ID,
        async (assertLockOwned: () => Promise<void>) => {
          await assertLockOwned();
          writes += 1;
        },
      ),
    ).rejects.toThrow('Personality consent lock ownership lost');

    expect(writes).toBe(0);
  });

  it('reports lost ownership when another process owns the lock', async () => {
    jest.useFakeTimers();

    const h = createHarness();
    h.redis.eval.mockResolvedValueOnce(0);

    let finishOperation!: () => void;
    const pendingOperation = new Promise<void>((resolve) => {
      finishOperation = resolve;
    });

    const result = (h.service as any).withPersonalityConsentLock(
      USER_ID,
      () => pendingOperation,
    );

    await Promise.resolve();
    await jest.advanceTimersByTimeAsync(60_000);

    finishOperation();

    await expect(result).rejects.toThrow(
      'Personality consent lock ownership lost',
    );

    // The final release still uses compare-and-delete and cannot
    // delete a lock owned by another process.
    expect(h.redis.eval).toHaveBeenCalledTimes(2);
    const releaseCall = h.redis.eval.mock.calls[1] as any[];
    expect(releaseCall[2]).toBe(LOCK_KEY);
    expect(releaseCall[3]).toBe(h.redis.eval.mock.calls[0][3]);
  });
});

describe('AI-004 matching-consent revocation', () => {
  it('zeros only the five personality dimensions and preserves the Qdrant point', async () => {
    const h = createHarness();

    await h.service.handlePersonalityMatchingConsentChanged({
      userId: USER_ID,
      enabled: false,
    });

    expect(h.featureRepo.save).toHaveBeenCalledTimes(1);
    expect(h.snapshot.personalityVector).toEqual([0, 0, 0, 0, 0]);
    expect(h.redis.del).toHaveBeenCalledTimes(1);

    expect(h.qdrant.retrieve).toHaveBeenCalledWith(QDRANT_COLLECTION, {
      ids: [USER_ID],
      with_payload: true,
      with_vector: true,
    });

    const write = (h.qdrant.upsert.mock.calls[0] as any[])[1];
    const point = write.points[0];
    const start =
      VECTOR_DIMS.profile +
      VECTOR_DIMS.preference +
      VECTOR_DIMS.behavior;
    const end = start + VECTOR_DIMS.personality;
    const original = Array.from(
      { length: VECTOR_DIMS.total },
      (_, index) => index + 1,
    );

    expect(point.id).toBe(USER_ID);
    expect(point.payload).toEqual({ userId: USER_ID, preserved: true });
    expect(point.vector.slice(0, start)).toEqual(original.slice(0, start));
    expect(point.vector.slice(start, end)).toEqual([0, 0, 0, 0, 0]);
    expect(point.vector.slice(end)).toEqual(original.slice(end));
    expect(h.qdrant.upsert).toHaveBeenCalledTimes(1);
    expect(h.qdrant.upsert).toHaveBeenCalledWith(
      QDRANT_COLLECTION,
      expect.objectContaining({ wait: true }),
    );
    expect(h.redis.eval).toHaveBeenCalledWith(
      expect.any(String),
      1,
      LOCK_KEY,
      expect.any(String),
    );
  });

  it('preserves the Qdrant point when all 32 vector dimensions become zero', async () => {
    const h = createHarness();

    h.qdrant.retrieve.mockResolvedValueOnce([
      {
        id: USER_ID,
        vector: new Array(VECTOR_DIMS.total).fill(0),
        payload: { userId: USER_ID, preserved: true },
      },
    ] as any);

    await expect(
      h.service.handlePersonalityMatchingConsentChanged({
        userId: USER_ID,
        enabled: false,
      }),
    ).resolves.toBeUndefined();

    const write = (h.qdrant.upsert.mock.calls[0] as any[])[1];
    const point = write.points[0];

    expect(point.id).toBe(USER_ID);
    expect(point.vector).toEqual(new Array(VECTOR_DIMS.total).fill(0));
    expect(point.payload).toEqual({
      userId: USER_ID,
      preserved: true,
    });
    expect(h.qdrant.upsert).toHaveBeenCalledTimes(1);
    expect(h.redis.del).toHaveBeenCalledTimes(1);
    expect(h.redis.eval).toHaveBeenCalledTimes(4);
  });

  it('refuses to mutate a malformed Qdrant vector and releases the lock', async () => {
    const h = createHarness();
    h.qdrant.retrieve.mockResolvedValueOnce([
      {
        id: USER_ID,
        vector: [1, 2, 3],
        payload: { userId: USER_ID },
      },
    ] as any);

    await expect(
      h.service.handlePersonalityMatchingConsentChanged({
        userId: USER_ID,
        enabled: false,
      }),
    ).rejects.toThrow('Invalid stored Qdrant vector');

    expect(h.qdrant.upsert).not.toHaveBeenCalled();
    expect(h.redis.eval).toHaveBeenCalledTimes(3);
  });

  it('does nothing for consent enablement or an invalid user ID', async () => {
    const h = createHarness();

    await h.service.handlePersonalityMatchingConsentChanged({
      userId: USER_ID,
      enabled: true,
    });

    await h.service.handlePersonalityMatchingConsentChanged({
      userId: 0,
      enabled: false,
    });

    expect(h.featureRepo.findOne).not.toHaveBeenCalled();
    expect(h.qdrant.retrieve).not.toHaveBeenCalled();
    expect(h.redis.set).not.toHaveBeenCalled();
  });
});

describe('AI-004 preference Qdrant update consent gate', () => {
  it('writes a zero personality vector when eligibility lookup fails', async () => {
    const h = createHarness();
    h.personalityService.getBatchMatchingEligibility.mockRejectedValueOnce(
      new Error('synthetic eligibility outage'),
    );

    const upsertSpy = jest
      .spyOn(h.service as any, 'upsertToQdrant')
      .mockResolvedValue(undefined);

    await (h.service as any).upsertPreferenceToQdrant(
      USER_ID,
      Array(10).fill(0.3),
    );

    const call = upsertSpy.mock.calls[0] as any[];
    expect(call[0]).toBe(USER_ID);
    expect(call[1].personality).toEqual([0, 0, 0, 0, 0]);
    expect(call[1].preference).toEqual(Array(10).fill(0.3));
    expect(h.redis.set).toHaveBeenCalledWith(
      LOCK_KEY,
      expect.any(String),
      'EX',
      300,
      'NX',
    );
    expect(h.redis.eval).toHaveBeenCalledTimes(2);
  });

  it('preserves personality evidence only when matching eligibility is true', async () => {
    const h = createHarness();
    h.personalityService.getBatchMatchingEligibility.mockResolvedValueOnce(
      new Map([[USER_ID, true]]) as any,
    );

    const upsertSpy = jest
      .spyOn(h.service as any, 'upsertToQdrant')
      .mockResolvedValue(undefined);

    await (h.service as any).upsertPreferenceToQdrant(
      USER_ID,
      Array(10).fill(0.4),
    );

    expect((upsertSpy.mock.calls[0] as any[])[1].personality).toEqual(
      h.snapshot.personalityVector,
    );
  });
});
