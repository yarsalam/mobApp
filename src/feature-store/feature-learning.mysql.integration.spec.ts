import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { DataSource, In } from 'typeorm';
import { UserFeatureSnapshot } from './entities/user-feature.entity';
import { FeatureLearningReceipt } from './entities/feature-learning-receipt.entity';
import { FeatureWeightState } from './entities/feature-weight-state.entity';
import { FeatureStoreService } from './feature-store.service';

const mysqlUrl = process.env.MYSQL_INTEGRATION_URL;
const mysqlDescribe = mysqlUrl ? describe : describe.skip;

const TEST_USER_PREFERENCE = 987650101;
const TEST_USER_ROLLBACK = 987650102;
const TEST_USER_WEIGHT = 987650103;

const EVENT_PREFERENCE = 987650201;
const EVENT_ROLLBACK = 987650202;
const EVENT_WEIGHT = 987650203;
const EVENT_WEIGHT_CONCURRENT = Array.from(
  { length: 8 },
  (_, index) => 987650210 + index,
);
const EVENT_PROFILE_WEIGHT_CONCURRENT = Array.from(
  { length: 8 },
  (_, index) => 987650220 + index,
);

const TEST_WEIGHT_KEYS = [
  'feature:weights:behavior',
  'feature:weights:profile',
];

mysqlDescribe('FeatureStore learning MySQL integration', () => {
  let dataSource: DataSource;
  let service: FeatureStoreService;
  let fixturesOwned = false;

  const redis = {
    del: async () => 1,
    set: async () => 'OK',
  };

  beforeAll(async () => {
    if (!mysqlUrl) throw new Error('MYSQL_INTEGRATION_URL is required');

    const target = new URL(mysqlUrl);
    if (
      target.pathname.replace(/^\//, '') !== 'yarsalam_ai001_test' ||
      target.hostname !== '127.0.0.1' ||
      target.port !== '3307'
    ) {
      throw new Error(
        'Refusing integration test: URL must target 127.0.0.1:3307/yarsalam_ai001_test',
      );
    }

    dataSource = new DataSource({
      type: 'mysql',
      url: mysqlUrl,
      entities: [
        UserFeatureSnapshot,
        FeatureLearningReceipt,
        FeatureWeightState,
      ],
      synchronize: false,
      dropSchema: false,
      logging: false,
    });

    await dataSource.initialize();

    const featureRepo = dataSource.getRepository(UserFeatureSnapshot);
    const receiptRepo = dataSource.getRepository(FeatureLearningReceipt);
    const weightRepo = dataSource.getRepository(FeatureWeightState);

    const existingSnapshots = await featureRepo.count({
      where: {
        userId: In([
          TEST_USER_PREFERENCE,
          TEST_USER_ROLLBACK,
          TEST_USER_WEIGHT,
        ]),
      },
    });

    const existingReceipts = await receiptRepo.count({
      where: {
        eventId: In([
          EVENT_PREFERENCE,
          EVENT_ROLLBACK,
          EVENT_WEIGHT,
          ...EVENT_WEIGHT_CONCURRENT,
          ...EVENT_PROFILE_WEIGHT_CONCURRENT,
        ]),
      },
    });

    const existingWeights = await weightRepo.count({
      where: { key: In(TEST_WEIGHT_KEYS) },
    });

    if (existingSnapshots || existingReceipts || existingWeights) {
      throw new Error(
        'Synthetic test identifiers already exist; refusing to modify existing rows',
      );
    }

    fixturesOwned = true;

    service = new FeatureStoreService(
      featureRepo,
      {} as any,
      redis as any,
      {} as any,
      {} as any,
      dataSource,
      {} as any,
      {} as any,
    );

    // This integration test isolates MySQL persistence from external Qdrant.
    (service as any).upsertPreferenceToQdrant = async () => undefined;
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      try {
        if (fixturesOwned) {
          await dataSource.getRepository(FeatureLearningReceipt).delete({
            eventId: In([
              EVENT_PREFERENCE,
              EVENT_ROLLBACK,
              EVENT_WEIGHT,
              ...EVENT_WEIGHT_CONCURRENT,
              ...EVENT_PROFILE_WEIGHT_CONCURRENT,
            ]),
          });

          await dataSource.getRepository(UserFeatureSnapshot).delete({
            userId: In([
              TEST_USER_PREFERENCE,
              TEST_USER_ROLLBACK,
              TEST_USER_WEIGHT,
            ]),
          });

          await dataSource.getRepository(FeatureWeightState).delete({
            key: In(TEST_WEIGHT_KEYS),
          });
        }
      } finally {
        await dataSource.destroy();
      }
    }
  });

  it('persists preference and receipt atomically and does not learn twice on replay', async () => {
    const featureRepo = dataSource.getRepository(UserFeatureSnapshot);
    const receiptRepo = dataSource.getRepository(FeatureLearningReceipt);

    await featureRepo.save(
      featureRepo.create({
        userId: TEST_USER_PREFERENCE,
        profileVector: new Array(10).fill(0),
        positivePreferenceVector: new Array(10).fill(0),
        negativePreferenceVector: new Array(10).fill(0),
        positivePreferenceCount: 0,
        negativePreferenceCount: 0,
      }),
    );

    const target = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0];

    await service.learnPositivePreference(
      TEST_USER_PREFERENCE,
      target,
      0.5,
      EVENT_PREFERENCE,
    );

    const first = await featureRepo.findOneByOrFail({
      userId: TEST_USER_PREFERENCE,
    });

    expect(first.positivePreferenceCount).toBe(1);
    expect(first.positivePreferenceVector![0]).toBeGreaterThan(0);

    const firstValue = first.positivePreferenceVector![0];

    expect(
      await receiptRepo.count({
        where: {
          eventId: EVENT_PREFERENCE,
          effectType: 'preference:positive',
        },
      }),
    ).toBe(1);

    await service.learnPositivePreference(
      TEST_USER_PREFERENCE,
      target,
      0.5,
      EVENT_PREFERENCE,
    );

    const replayed = await featureRepo.findOneByOrFail({
      userId: TEST_USER_PREFERENCE,
    });

    expect(replayed.positivePreferenceCount).toBe(1);
    expect(replayed.positivePreferenceVector![0]).toBeCloseTo(firstValue, 12);
    expect(
      await receiptRepo.count({
        where: {
          eventId: EVENT_PREFERENCE,
          effectType: 'preference:positive',
        },
      }),
    ).toBe(1);
  });

  it('rolls back the snapshot when the receipt write fails inside the MySQL transaction', async () => {
    const featureRepo = dataSource.getRepository(UserFeatureSnapshot);

    await featureRepo.save(
      featureRepo.create({
        userId: TEST_USER_ROLLBACK,
        profileVector: new Array(10).fill(0),
        positivePreferenceVector: new Array(10).fill(0),
        negativePreferenceVector: new Array(10).fill(0),
        positivePreferenceCount: 0,
        negativePreferenceCount: 0,
      }),
    );

    const originalTransaction = dataSource.transaction.bind(dataSource);

    (dataSource as any).transaction = (callback: any) =>
      originalTransaction((manager) => {
        const wrappedManager = new Proxy(manager, {
          get(target, property) {
            if (property === 'getRepository') {
              return (entity: any) => {
                const repository = target.getRepository(entity);

                if (entity !== FeatureLearningReceipt) return repository;

                return new Proxy(repository, {
                  get(repoTarget, repoProperty) {
                    if (repoProperty === 'save') {
                      return async () => {
                        throw new Error('forced receipt write failure');
                      };
                    }

                    const value = Reflect.get(
                      repoTarget,
                      repoProperty,
                      repoTarget,
                    );

                    return typeof value === 'function'
                      ? value.bind(repoTarget)
                      : value;
                  },
                });
              };
            }

            const value = Reflect.get(target, property, target);

            return typeof value === 'function' ? value.bind(target) : value;
          },
        });

        return callback(wrappedManager);
      });

    try {
      await expect(
        service.learnPositivePreference(
          TEST_USER_ROLLBACK,
          [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
          0.5,
          EVENT_ROLLBACK,
        ),
      ).rejects.toThrow('forced receipt write failure');
    } finally {
      (dataSource as any).transaction = originalTransaction;
    }

    const afterFailure = await featureRepo.findOneByOrFail({
      userId: TEST_USER_ROLLBACK,
    });

    expect(afterFailure.positivePreferenceCount).toBe(0);
    expect(afterFailure.positivePreferenceVector).toEqual(
      new Array(10).fill(0),
    );

    expect(
      await dataSource.getRepository(FeatureLearningReceipt).count({
        where: { eventId: EVENT_ROLLBACK },
      }),
    ).toBe(0);
  });

  it('handles concurrent profile-weight reads without losing or corrupting the row', async () => {
    const weightRepo = dataSource.getRepository(FeatureWeightState);
    const defaults = new Array(10).fill(1);

    const results = await Promise.all(
      Array.from({ length: 12 }, () =>
        service.getWeightArray('feature:weights:profile', defaults),
      ),
    );

    for (const weights of results) {
      expect(weights).toHaveLength(10);
      expect(weights).toEqual(defaults);
    }

    const stored = await weightRepo.findOneByOrFail({
      key: 'feature:weights:profile',
    });

    expect(stored.weights).toEqual(defaults);
  });

  it('allows concurrent profile-weight reads while learning updates the same row', async () => {
    const weightRepo = dataSource.getRepository(FeatureWeightState);
    const receiptRepo = dataSource.getRepository(FeatureLearningReceipt);
    const defaults = new Array(10).fill(1);

    const before = await weightRepo.findOneByOrFail({
      key: 'feature:weights:profile',
    });
    expect(before.weights).toEqual(defaults);

    const reads = Array.from({ length: 12 }, () =>
      service.getWeightArray('feature:weights:profile', defaults),
    );
    const learnings = EVENT_PROFILE_WEIGHT_CONCURRENT.map((eventId) =>
      service.learnFeatureWeights(
        TEST_USER_WEIGHT,
        'profile_completed',
        eventId,
      ),
    );

    await Promise.all([...reads, ...learnings]);
    const results = await Promise.all(reads);

    for (const result of results) {
      expect(result).toHaveLength(10);
      expect(result.every(Number.isFinite)).toBe(true);
    }

    const after = await weightRepo.findOneByOrFail({
      key: 'feature:weights:profile',
    });

    expect(after.weights[5]).toBeCloseTo(before.weights[5] + 0.08, 8);
    expect(
      after.weights.filter((value, index) => index !== 5),
    ).toEqual(before.weights.filter((value, index) => index !== 5));

    expect(
      await receiptRepo.count({
        where: {
          eventId: In(EVENT_PROFILE_WEIGHT_CONCURRENT),
          effectType: 'weight:profile_completed',
        },
      }),
    ).toBe(8);
  });

  it('persists feature weights once and does not apply the same event twice', async () => {
    const weightRepo = dataSource.getRepository(FeatureWeightState);
    const receiptRepo = dataSource.getRepository(FeatureLearningReceipt);

    await service.learnFeatureWeights(
      TEST_USER_WEIGHT,
      'message',
      EVENT_WEIGHT,
    );

    const first = await weightRepo.findOneByOrFail({
      key: 'feature:weights:behavior',
    });

    expect(first.weights).toHaveLength(5);
    expect(first.weights[3]).toBeCloseTo(1.01, 8);

    expect(
      await receiptRepo.count({
        where: {
          eventId: EVENT_WEIGHT,
          effectType: 'weight:message',
        },
      }),
    ).toBe(1);

    await service.learnFeatureWeights(
      TEST_USER_WEIGHT,
      'message',
      EVENT_WEIGHT,
    );

    const replayed = await weightRepo.findOneByOrFail({
      key: 'feature:weights:behavior',
    });

    expect(replayed.weights).toEqual(first.weights);
    expect(
      await receiptRepo.count({
        where: {
          eventId: EVENT_WEIGHT,
          effectType: 'weight:message',
        },
      }),
    ).toBe(1);
  });

  it('serializes concurrent weight-learning events without losing increments', async () => {
    const weightRepo = dataSource.getRepository(FeatureWeightState);
    const receiptRepo = dataSource.getRepository(FeatureLearningReceipt);

    const before = await weightRepo.findOneByOrFail({
      key: 'feature:weights:behavior',
    });
    const previousWeight = before.weights[3];

    await Promise.all(
      EVENT_WEIGHT_CONCURRENT.map((eventId) =>
        service.learnFeatureWeights(TEST_USER_WEIGHT, 'message', eventId),
      ),
    );

    const after = await weightRepo.findOneByOrFail({
      key: 'feature:weights:behavior',
    });

    expect(after.weights[3]).toBeCloseTo(previousWeight + 0.08, 8);

    expect(
      await receiptRepo.count({
        where: {
          eventId: In(EVENT_WEIGHT_CONCURRENT),
          effectType: 'weight:message',
        },
      }),
    ).toBe(8);
  });
});
