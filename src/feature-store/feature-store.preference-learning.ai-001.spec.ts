import { describe, expect, it, jest } from '@jest/globals';
import { FeatureStoreService } from './feature-store.service';
import { UserFeatureSnapshot } from './entities/user-feature.entity';
import { FeatureLearningReceipt } from './entities/feature-learning-receipt.entity';

const DIM = 10;
const USER_ID = 770101;
const EVENT_ID = 770201;

function makeSnapshot() {
  return {
    userId: USER_ID,
    profileVector: Array(DIM).fill(0.2),
    preferenceVector: Array(DIM).fill(0.1),
    positivePreferenceVector: Array(DIM).fill(0.1),
    negativePreferenceVector: Array(DIM).fill(0),
    positivePreferenceCount: 2,
    negativePreferenceCount: 0,
    behaviorVector: Array(5).fill(0.1),
    personalityVector: Array(5).fill(0.1),
    geoVector: [0.1, 0.2],
    phase: 'warm',
    phaseScore: 0.5,
    trustScore: 50,
  };
}

function harness(options?: {
  receiptExists?: boolean;
  snapshot?: any;
  qdrantFailure?: Error;
}) {
  const snapshot = options?.snapshot ?? makeSnapshot();

  const featureSave = jest.fn(async (value: any) => value);
  const receiptSave = jest.fn(async (value: any) => value);
  const receiptCreate = jest.fn((value: any) => value);

  const transactionFeatureRepo = {
    findOne: jest.fn(async () => snapshot),
    save: featureSave,
  };

  const transactionReceiptRepo = {
    findOne: jest.fn(async () =>
      options?.receiptExists
        ? { eventId: EVENT_ID, effectType: 'preference:positive', userId: USER_ID }
        : null,
    ),
    create: receiptCreate,
    save: receiptSave,
  };

  const dataSource = {
    transaction: jest.fn(async (callback: any) =>
      callback({
        getRepository: (entity: any) => {
          if (entity === UserFeatureSnapshot) return transactionFeatureRepo;
          if (entity === FeatureLearningReceipt) return transactionReceiptRepo;
          throw new Error('Unexpected repository');
        },
      }),
    ),
  };

  const featureRepo = {
    findOne: jest.fn(async () => snapshot),
  };

  const redis = {
    del: jest.fn(async () => 1),
  };

  const qdrant = {
    upsert: jest.fn(async () => {
      if (options?.qdrantFailure) throw options.qdrantFailure;
      return { status: 'completed' };
    }),
  };

  const service = new FeatureStoreService(
    featureRepo as any,
    {} as any,
    redis as any,
    {} as any,
    {} as any,
    dataSource as any,
    qdrant as any,
    {} as any,
  );

  return {
    service,
    snapshot,
    featureRepo,
    redis,
    qdrant,
    dataSource,
    transactionFeatureRepo,
    transactionReceiptRepo,
    featureSave,
    receiptSave,
    receiptCreate,
  };
}

describe('FeatureStoreService AI-001 preference learning integrity', () => {
  it.each([9, 11])(
    'rejects target vectors with %i dimensions before opening a transaction',
    async (length) => {
      const h = harness();

      await expect(
        h.service.learnPositivePreference(
          USER_ID,
          Array(length).fill(0.2),
          0.5,
          EVENT_ID,
        ),
      ).rejects.toThrow('Invalid preference learning input');

      expect(h.dataSource.transaction).not.toHaveBeenCalled();
      expect(h.qdrant.upsert).not.toHaveBeenCalled();
    },
  );

  it('rejects non-finite target vector values', async () => {
    const h = harness();
    const target = Array(DIM).fill(0.2);
    target[4] = Number.NaN;

    await expect(
      h.service.learnPositivePreference(USER_ID, target, 0.5, EVENT_ID),
    ).rejects.toThrow('Invalid preference learning input');

    expect(h.dataSource.transaction).not.toHaveBeenCalled();
  });

  it('rejects a malformed persisted preference vector without saving', async () => {
    const snapshot = makeSnapshot();
    snapshot.positivePreferenceVector = Array(9).fill(0.1);
    const h = harness({ snapshot });

    await expect(
      h.service.learnPositivePreference(
        USER_ID,
        Array(DIM).fill(0.2),
        0.5,
        EVENT_ID,
      ),
    ).rejects.toThrow('Invalid positive preference vector');

    expect(h.featureSave).not.toHaveBeenCalled();
    expect(h.receiptSave).not.toHaveBeenCalled();
    expect(h.redis.del).not.toHaveBeenCalled();
    expect(h.qdrant.upsert).not.toHaveBeenCalled();
  });

  it('does not apply a duplicate receipt twice but still retries Qdrant', async () => {
    const h = harness({ receiptExists: true });
    const positiveCountBefore = h.snapshot.positivePreferenceCount;

    await h.service.learnPositivePreference(
      USER_ID,
      Array(DIM).fill(0.3),
      0.5,
      EVENT_ID,
    );

    expect(h.featureSave).not.toHaveBeenCalled();
    expect(h.receiptSave).not.toHaveBeenCalled();
    expect(h.receiptCreate).not.toHaveBeenCalled();
    expect(h.snapshot.positivePreferenceCount).toBe(positiveCountBefore);
    expect(h.redis.del).toHaveBeenCalledTimes(1);
    expect(h.qdrant.upsert).toHaveBeenCalledTimes(1);
  });

  it('propagates Qdrant failure after the SQL receipt is committed', async () => {
    const failure = new Error('synthetic Qdrant outage');
    const h = harness({ qdrantFailure: failure });

    await expect(
      h.service.learnPositivePreference(
        USER_ID,
        Array(DIM).fill(0.3),
        0.5,
        EVENT_ID,
      ),
    ).rejects.toThrow('synthetic Qdrant outage');

    expect(h.featureSave).toHaveBeenCalledTimes(1);
    expect(h.receiptCreate).toHaveBeenCalledTimes(1);
    expect(h.receiptSave).toHaveBeenCalledTimes(1);
    expect(h.redis.del).toHaveBeenCalledTimes(1);
    expect(h.qdrant.upsert).toHaveBeenCalledTimes(1);
  });
});
