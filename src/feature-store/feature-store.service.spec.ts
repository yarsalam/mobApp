import { describe, expect, it, jest } from '@jest/globals';
import { FeatureStoreService } from './feature-store.service';
import { VECTOR_DIMS } from './feature-store.constan';

describe('FeatureStoreService personality isolation', () => {
  it('builds the same retrieval vector regardless of the personality input', () => {
    const service = Object.create(
      FeatureStoreService.prototype,
    ) as FeatureStoreService;
    const profile = new Array(VECTOR_DIMS.profile).fill(0.2);
    const preference = new Array(VECTOR_DIMS.preference).fill(0.3);
    const behavior = new Array(VECTOR_DIMS.behavior).fill(0.4);
    const geo = [0.1, 0.2];

    const withoutPersonality = service.buildMergedVector(
      profile,
      preference,
      behavior,
      [0, 0, 0, 0, 0],
      geo,
    );
    const withPersonality = service.buildMergedVector(
      profile,
      preference,
      behavior,
      [1, 0.8, 0.6, 0.4, 0.2],
      geo,
    );

    expect(withPersonality).toEqual(withoutPersonality);
    expect(withPersonality).toHaveLength(VECTOR_DIMS.total);
    expect(withPersonality.every(Number.isFinite)).toBe(true);
  });

  it('masks ineligible stored personality data and exposes eligibility for pairwise scoring', async () => {
    const service = Object.create(
      FeatureStoreService.prototype,
    ) as FeatureStoreService;

    (service as any).logger = {
      warn: jest.fn(),
    };
    const snapshots = [
      { userId: 1, personalityVector: [0.1, 0.2, 0.3, 0.4, 0.5] },
      { userId: 2, personalityVector: [0.5, 0.4, 0.3, 0.2, 0.1] },
    ];
    (service as any).featureRepo = {
      find: jest.fn(async () => snapshots),
    };
    (service as any).personalityService = {
      getBatchMatchingEligibility: jest.fn(
        async () =>
          new Map([
            [1, true],
            [2, false],
          ]),
      ),
      getBatchTextMatchingSignals: jest.fn(async () => new Map()),
    };
    // ← logger اینجا حذف شد (تکراری بود)

    const result = await service.getBatchFeatures([1, 2]);

    expect(result.get(1)?.personalityMatchingEligible).toBe(true);
    expect(result.get(1)?.personalityVector).toEqual(
      snapshots[0].personalityVector,
    );
    expect(result.get(2)?.personalityMatchingEligible).toBe(false);
    expect(result.get(2)?.personalityVector).toEqual([0, 0, 0, 0, 0]);
  });

  it('refreshes the feature snapshot when Matching consent changes', async () => {
    const service = Object.create(
      FeatureStoreService.prototype,
    ) as FeatureStoreService;
    (service as any).refreshSingle = jest.fn(async () => undefined);

    await service.handlePersonalityMatchingConsentChanged({ userId: 42 });
    await service.handlePersonalityMatchingConsentChanged({ userId: 0 });

    expect((service as any).refreshSingle).toHaveBeenCalledTimes(1);
    expect((service as any).refreshSingle).toHaveBeenCalledWith(42);
  });

  it('builds a runtime-only text personality signal when both consents are current', async () => {
    const service = Object.create(
      FeatureStoreService.prototype,
    ) as FeatureStoreService;
    (service as any).featureRepo = {
      find: jest.fn(async () => [
        { userId: 7, personalityVector: [0, 0, 0, 0, 0] },
      ]),
    };
    (service as any).personalityService = {
      getBatchMatchingEligibility: jest.fn(async () => new Map([[7, false]])),
      getBatchTextMatchingSignals: jest.fn(
        async () =>
          new Map([
            [
              7,
              {
                scores: {
                  openness: 0.7,
                  conscientiousness: 0.6,
                  extraversion: 0.5,
                },
                consentEpoch: '2026-12-23T10:00:00.000Z',
              },
            ],
          ]),
      ),
    };
    (service as any).getWeightArray = jest.fn(async () => [1, 1, 1, 1, 1]);

    const result = await service.getBatchFeatures([7]);
    const feature = result.get(7)!;

    expect(feature.personalityMatchingEligible).toBe(false);
    expect(feature.personalitySignalEligible).toBe(true);
    expect(feature.personalitySignalType).toBe('text_estimate_uncalibrated');
    expect(feature.personalitySignalConsentEpoch).toBe(
      '2026-12-23T10:00:00.000Z',
    );
    expect(feature.personalitySignalDimensions).toEqual([
      'openness',
      'conscientiousness',
      'extraversion',
    ]);
    expect(feature.personalityVector).toEqual([0.7, 0.6, 0.5, 0, 0]);
  });

  it('keeps independently eligible questionnaire and text signals together', async () => {
    const service = Object.create(
      FeatureStoreService.prototype,
    ) as FeatureStoreService;
    (service as any).featureRepo = {
      find: jest.fn(async () => [
        { userId: 7, personalityVector: [0.2, 0.3, 0.4, 0.5, 0.6] },
      ]),
    };
    (service as any).personalityService = {
      getBatchMatchingEligibility: jest.fn(async () => new Map([[7, true]])),
      getBatchTextMatchingSignals: jest.fn(async (ids: number[]) => {
        expect(ids).toEqual([7]);
        return new Map([
          [7, {
            scores: {
              openness: 0.7,
              conscientiousness: 0.6,
              extraversion: 0.5,
            },
            consentEpoch: '2026-12-23T10:00:00.000Z',
          }],
        ]);
      }),
    };
    (service as any).getWeightArray = jest.fn(async () => [1, 1, 1, 1, 1]);

    const feature = (await service.getBatchFeatures([7])).get(7)!;

    expect(feature.personalityMatchingEligible).toBe(true);
    expect(feature.personalityQuestionnaireSignalEligible).toBe(true);
    expect(feature.personalityQuestionnaireVector).toEqual([0.2, 0.3, 0.4, 0.5, 0.6]);
    expect(feature.personalityTextSignalEligible).toBe(true);
    expect(feature.personalityTextVector).toEqual([0.7, 0.6, 0.5, 0, 0]);
    expect(feature.personalitySignalType).toBe('combined');
    expect(feature.personalitySignalEligible).toBe(true);
  });

});

describe('FeatureStoreService semantic Qdrant v2 backfill', () => {
  const createBackfillHarness = (
    users: any[],
    complete: string | null = null,
    cursor: string | null = null,
  ) => {
    const redis = {
      get: jest.fn(async (key: string) =>
        key === 'semantic_profile_backfill_complete_v2'
          ? complete
          : key === 'semantic_profile_backfill_cursor_v2'
            ? cursor
            : null,
      ),
      set: jest.fn(async () => 'OK'),
      del: jest.fn(async () => 1),
    };
    const service = Object.create(
      FeatureStoreService.prototype,
    ) as FeatureStoreService;
    (service as any).redis = redis;
    (service as any).userRepo = {
      find: jest.fn(async () => users),
    };
    (service as any).logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    };
    (service as any).upsertSemanticVector = jest
      .fn<(...args: any[]) => Promise<void>>()
      .mockResolvedValue(undefined);
    return { service, redis };
  };

  it('creates semantic vectors for an active batch and marks the final batch complete', async () => {
    const users = [
      { id: 101, aboutme: 'متن پروفایل اول', gender: 'female' },
      { id: 102, aboutme: 'متن پروفایل دوم', gender: 'male' },
    ];
    const { service, redis } = createBackfillHarness(users);

    await service.backfillSemanticProfilesV2();

    expect((service as any).userRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({
        order: { id: 'ASC' },
        take: 250,
        where: expect.objectContaining({
          status: 'active',
          isCompleted: true,
          id: expect.any(Object),
        }),
      }),
    );
    expect((service as any).upsertSemanticVector).toHaveBeenCalledTimes(2);
    expect((service as any).upsertSemanticVector).toHaveBeenCalledWith(
      101,
      users[0],
    );
    expect(redis.set).toHaveBeenCalledWith(
      'semantic_profile_backfill_complete_v2',
      '2',
    );
    expect(redis.del).toHaveBeenCalledWith(
      'semantic_profile_backfill_cursor_v2',
    );
    expect(redis.del).toHaveBeenCalledWith('lock:semantic_profile_backfill_v2');
  });

  it('keeps the cursor on the same batch when any vector upsert fails', async () => {
    const users = [
      { id: 201, aboutme: 'متن پروفایل اول' },
      { id: 202, aboutme: 'متن پروفایل دوم' },
    ];
    const { service, redis } = createBackfillHarness(users, null, '250');
    (service as any).upsertSemanticVector = jest
      .fn<(...args: any[]) => Promise<void>>()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('embedding unavailable'));

    await service.backfillSemanticProfilesV2();

    expect(redis.set).toHaveBeenCalledWith(
      'semantic_profile_backfill_cursor_v2',
      '250',
      'EX',
      30 * 24 * 60 * 60,
    );
    expect(redis.set).not.toHaveBeenCalledWith(
      'semantic_profile_backfill_complete_v2',
      '2',
    );
    expect(redis.del).toHaveBeenCalledWith('lock:semantic_profile_backfill_v2');
  });

  it('does not rescan after the versioned backfill completion marker is present', async () => {
    const { service, redis } = createBackfillHarness([], '2');

    await service.backfillSemanticProfilesV2();

    expect((service as any).userRepo.find).not.toHaveBeenCalled();
    expect((service as any).upsertSemanticVector).not.toHaveBeenCalled();
    expect(redis.del).toHaveBeenCalledWith('lock:semantic_profile_backfill_v2');
  });

  it('does not run a concurrent backfill when the Redis lock is unavailable', async () => {
    const { service, redis } = createBackfillHarness([]);
    redis.set.mockResolvedValueOnce(null as any);

    await service.backfillSemanticProfilesV2();

    expect(redis.get).not.toHaveBeenCalled();
    expect((service as any).userRepo.find).not.toHaveBeenCalled();
  });

  describe('FeatureStoreService semantic collection initialization', () => {
    it('creates the versioned semantic collection and resets stale backfill markers', async () => {
      const service = Object.create(
        FeatureStoreService.prototype,
      ) as FeatureStoreService;
      const qdrant = {
        collectionExists: jest.fn(async () => ({ exists: false })),
        createCollection: jest.fn(async () => ({})),
        createPayloadIndex: jest.fn(async () => ({})),
      };
      const redis = { del: jest.fn(async () => 2) };
      (service as any).qdrant = qdrant;
      (service as any).redis = redis;
      (service as any).logger = {
        log: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
      };

      await (service as any).ensureSemanticCollection();

      expect(qdrant.createCollection).toHaveBeenCalledWith(
        'user_semantic_vectors_384_v2',
        { vectors: { size: 384, distance: 'Cosine' } },
      );
      expect(redis.del).toHaveBeenCalledWith(
        'semantic_profile_backfill_cursor_v2',
        'semantic_profile_backfill_complete_v2',
      );
      expect(qdrant.createPayloadIndex).toHaveBeenCalledTimes(3);
    });

    it('refuses to delete or replace an existing semantic collection with incompatible dimensions', async () => {
      const service = Object.create(
        FeatureStoreService.prototype,
      ) as FeatureStoreService;
      const qdrant = {
        collectionExists: jest.fn(async () => ({ exists: true })),
        getCollection: jest.fn(async () => ({
          config: { params: { vectors: { size: 128, distance: 'Cosine' } } },
        })),
        createCollection: jest.fn(async () => ({})),
        deleteCollection: jest.fn(async () => ({})),
        createPayloadIndex: jest.fn(async () => ({})),
      };
      const redis = { del: jest.fn(async () => 2) };
      const logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
      (service as any).qdrant = qdrant;
      (service as any).redis = redis;
      (service as any).logger = logger;

      await (service as any).ensureSemanticCollection();

      expect(qdrant.createCollection).not.toHaveBeenCalled();
      expect(qdrant.deleteCollection).not.toHaveBeenCalled();
      expect(redis.del).not.toHaveBeenCalled();
      expect(logger.error).toHaveBeenCalled();
    });
  });

  describe('FeatureStoreService semantic vector writes', () => {
    it('embeds permitted profile fields and upserts the versioned semantic point', async () => {
      const service = Object.create(
        FeatureStoreService.prototype,
      ) as FeatureStoreService;
      const qdrant = { upsert: jest.fn(async () => ({})), delete: jest.fn() };
      const vector = new Array(384).fill(0.125);
      const semanticEmbedding = {
        embedTextWithMetadata: jest.fn(async () => ({
          embedding: vector,
          modelName: 'minilm-local',
          modelVersion: 'minilm-local-v1',
          dimension: 384,
        })),
      };
      (service as any).qdrant = qdrant;
      (service as any).semanticEmbedding = semanticEmbedding;
      (service as any).logger = {
        debug: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
      };

      await (service as any).upsertSemanticVector(303, {
        aboutme: 'به یادگیری و همکاری گروهی علاقه دارم.',
        hobbies_self: ['مطالعه'],
        values_self: ['صداقت'],
        partner_about: 'به دنبال رابطه مبتنی بر احترام هستم.',
        city: 'تهران',
        education: 'دانشگاه',
        gender: 'female',
      });

      expect(semanticEmbedding.embedTextWithMetadata).toHaveBeenCalledWith(
        expect.stringContaining('به یادگیری و همکاری گروهی علاقه دارم.'),
      );
      expect(qdrant.upsert).toHaveBeenCalledWith(
        'user_semantic_vectors_384_v2',
        expect.objectContaining({
          wait: true,
          points: [
            expect.objectContaining({
              id: 303,
              vector,
              payload: expect.objectContaining({
                userId: 303,
                gender: 'female',
                semanticProfileVersion: 2,
              }),
            }),
          ],
        }),
      );
    });

    it('deletes a stale semantic vector instead of embedding an empty profile', async () => {
      const service = Object.create(
        FeatureStoreService.prototype,
      ) as FeatureStoreService;
      const qdrant = { upsert: jest.fn(), delete: jest.fn(async () => ({})) };
      const semanticEmbedding = { embedTextWithMetadata: jest.fn() };
      (service as any).qdrant = qdrant;
      (service as any).semanticEmbedding = semanticEmbedding;
      (service as any).logger = {
        debug: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
      };

      await (service as any).upsertSemanticVector(304, {});

      expect(qdrant.delete).toHaveBeenCalledWith(
        'user_semantic_vectors_384_v2',
        { wait: true, points: [304] },
      );
      expect(semanticEmbedding.embedTextWithMetadata).not.toHaveBeenCalled();
      expect(qdrant.upsert).not.toHaveBeenCalled();
    });
  });
});
