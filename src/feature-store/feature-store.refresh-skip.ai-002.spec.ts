import { describe, expect, it, jest } from '@jest/globals';
import { FeatureStoreService } from './feature-store.service';

describe('FeatureStoreService AI-002 refresh safety', () => {
  it('preserves the existing snapshot and skips all vector writes when metrics are unavailable', async () => {
    const existingSnapshot = {
      userId: 123456,
      profileVector: Array.from({ length: 10 }, (_, i) => 0.1 + i * 0.01),
      preferenceVector: Array.from({ length: 10 }, (_, i) => 0.3 + i * 0.01),
      behaviorVector: Array(5).fill(0.4),
      geoVector: [0.1, 0.2],
      personalityVector: Array(5).fill(0.8),
    };

    const featureRepo = {
      findOne: jest.fn(async () => existingSnapshot),
      create: jest.fn((value: any) => value),
      save: jest.fn(async (value: any) => value),
    };

    const userRepo = {
      findOne: jest.fn(async () => ({
        id: 123456,
        gender: 'male',
        city: 'Synthetic City',
      })),
    };

    const redis = {
      set: jest.fn(async () => 'OK'),
      del: jest.fn(async () => 1),
      eval: jest.fn(async (..._args: any[]) => 1),
    };

    const personalityService = {
      analyzePersonality: jest.fn(async () => ({
        ocean: {},
        sentiment: 'neutral',
        emotion: 'neutral',
      })),
      getBatchMatchingEligibility: jest.fn(async () => new Map([[123456, false]])),
    };

    const userMetricsService = {
      getUserIntelligenceMetrics: jest.fn(async () => null),
    };

    const qdrant = {
      upsert: jest.fn(async () => ({ status: 'completed' })),
    };

    const semanticEmbedding = {
      embedTextWithMetadata: jest.fn(async () => ({
        embedding: Array(384).fill(0.01),
        modelName: 'minilm-local',
        modelVersion: 'minilm-local-v1',
        dimension: 384,
      })),
    };

    const service = new FeatureStoreService(
      featureRepo as any,
      userRepo as any,
      redis as any,
      personalityService as any,
      userMetricsService as any,
      {
        getRepository: jest.fn(() => ({
          findOne: jest.fn(async () => null),
          insert: jest.fn(async () => ({ identifiers: [] })),
        })),
      } as any,
      qdrant as any,
      semanticEmbedding as any,
    );

    await expect(service.refreshSingle(123456)).resolves.toBe(false);

    expect(userRepo.findOne).toHaveBeenCalledWith({
      where: { id: 123456 },
      relations: ['boost'],
    });
    expect(userMetricsService.getUserIntelligenceMetrics)
      .toHaveBeenCalledWith(123456);

    expect(featureRepo.findOne).toHaveBeenCalledWith({
      where: { userId: 123456 },
    });
    expect(featureRepo.save).toHaveBeenCalledTimes(1);
    expect(featureRepo.save.mock.calls[0][0].personalityVector)
      .toEqual(Array(5).fill(0));

    expect(qdrant.upsert).toHaveBeenCalledTimes(1);
    expect(semanticEmbedding.embedTextWithMetadata).not.toHaveBeenCalled();

    expect(existingSnapshot.profileVector)
      .toEqual(Array.from({ length: 10 }, (_, i) => 0.1 + i * 0.01));
    expect(existingSnapshot.preferenceVector)
      .toEqual(Array.from({ length: 10 }, (_, i) => 0.3 + i * 0.01));
  });
});


describe('FeatureStoreService AI-001 preference refresh integrity', () => {
  async function runRefresh(
    existingSnapshot: any,
    expectedResult = true,
  ) {
    const featureRepo = {
      findOne: jest.fn(async () => existingSnapshot),
      create: jest.fn((value: any) => value),
      save: jest.fn(async (value: any) => value),
    };

    const userRepo = {
      findOne: jest.fn(async () => ({
        id: 123456,
        gender: 'male',
        city: 'Synthetic City',
        phase: 'cold',
        trustScore: 50,
      })),
    };

    const redis = { del: jest.fn(async () => 1) };

    const personalityService = {
      analyzePersonality: jest.fn(async () => ({
        ocean: {},
        sentiment: 'neutral',
        emotion: 'neutral',
      })),
      getBatchMatchingEligibility: jest.fn(async () =>
        new Map([[123456, true]]),
      ),
    };

    const metrics = {
      totalEvents: 1,
      activeDays: 1,
      matchRate: 0,
      purchaseRate: 0,
      responseRate: 0,
      retentionDays: 0,
    };

    const userMetricsService = {
      getUserIntelligenceMetrics: jest.fn(async () => metrics),
    };

    const qdrant = {
      upsert: jest.fn(async () => ({ status: 'completed' })),
    };

    const semanticEmbedding = {
      embedTextWithMetadata: jest.fn(async () => ({
        embedding: Array(384).fill(0.01),
        modelName: 'minilm-local',
        modelVersion: 'minilm-local-v1',
        dimension: 384,
      })),
    };

    const service = new FeatureStoreService(
      featureRepo as any,
      userRepo as any,
      redis as any,
      personalityService as any,
      userMetricsService as any,
      {} as any,
      qdrant as any,
      semanticEmbedding as any,
    );

    jest.spyOn(service as any, 'encodeProfile')
      .mockResolvedValue(Array(10).fill(0.2));
    jest.spyOn(service as any, 'encodeBehavior')
      .mockResolvedValue(Array(10).fill(0.1));
    jest.spyOn(service as any, 'encodePersonality')
      .mockResolvedValue([0.1, 0.2, 0.3, 0.4, 0.5]);
    jest.spyOn(service as any, 'encodeGeo')
      .mockReturnValue([0.1, 0.2]);

    jest.spyOn(service as any, 'withPersonalityConsentLock')
      .mockImplementation(async (_id: number, callback: any) =>
        callback(async () => undefined),
      );

    jest.spyOn(service as any, 'upsertToQdrant')
      .mockResolvedValue(undefined);
    jest.spyOn(service as any, 'upsertSemanticVector')
      .mockResolvedValue(undefined);

    await expect(service.refreshSingle(123456))
      .resolves.toBe(expectedResult);

    if (expectedResult) {
      expect(featureRepo.save).toHaveBeenCalledTimes(1);
      return featureRepo.save.mock.calls[0][0] as any;
    }

    expect(featureRepo.save).not.toHaveBeenCalled();
    expect(qdrant.upsert).not.toHaveBeenCalled();
    expect(semanticEmbedding.embedTextWithMetadata).not.toHaveBeenCalled();
    return undefined;
  }

  it('preserves a legacy combined preference vector without splitting it', async () => {
    const legacy = Array(10).fill(0.37);

    const saved = await runRefresh({
      userId: 123456,
      preferenceVector: legacy,
      positivePreferenceVector: null,
      negativePreferenceVector: null,
      positivePreferenceCount: 2,
      negativePreferenceCount: 1,
      avgLTV: 0,
    });

    expect(saved.preferenceVector).toEqual(legacy);
    expect(saved.positivePreferenceVector).toBeUndefined();
    expect(saved.negativePreferenceVector).toBeUndefined();
    expect(saved.positivePreferenceCount).toBe(2);
    expect(saved.negativePreferenceCount).toBe(1);
  });

  it.each([
    ['positivePreferenceCount', -1],
    ['positivePreferenceCount', 1.5],
    ['positivePreferenceCount', '2'],
    ['positivePreferenceCount', Number.NaN],
    ['negativePreferenceCount', -1],
    ['negativePreferenceCount', 1.5],
    ['negativePreferenceCount', '2'],
    ['negativePreferenceCount', Number.NaN],
  ])(
    'skips refresh for invalid %s',
    async (field, invalidCount) => {
      const snapshot: any = {
        userId: 123456,
        preferenceVector: Array(10).fill(0.37),
        positivePreferenceVector: null,
        negativePreferenceVector: null,
        positivePreferenceCount: 0,
        negativePreferenceCount: 0,
        avgLTV: 0,
      };
      snapshot[field] = invalidCount;

      const saved = await runRefresh(snapshot, false);
      expect(saved).toBeUndefined();
    },
  );

  it.each([
    {
      label: 'positive',
      snapshot: {
        userId: 123456,
        preferenceVector: null,
        positivePreferenceVector: null,
        negativePreferenceVector: Array(10).fill(0),
        positivePreferenceCount: 2,
        negativePreferenceCount: 0,
        avgLTV: 0,
      },
    },
    {
      label: 'negative',
      snapshot: {
        userId: 123456,
        preferenceVector: null,
        positivePreferenceVector: Array(10).fill(0),
        negativePreferenceVector: null,
        positivePreferenceCount: 0,
        negativePreferenceCount: 2,
        avgLTV: 0,
      },
    },
    {
      label: 'partially split legacy',
      snapshot: {
        userId: 123456,
        preferenceVector: Array(10).fill(0.37),
        positivePreferenceVector: Array(10).fill(0.2),
        negativePreferenceVector: null,
        positivePreferenceCount: 2,
        negativePreferenceCount: 1,
        avgLTV: 0,
      },
    },
  ])(
    'skips refresh when $label counted evidence has no valid component',
    async ({ snapshot }) => {
      const saved = await runRefresh(snapshot, false);
      expect(saved).toBeUndefined();
    },
  );

  it('does not seed preference vectors from profile when history is absent', async () => {
    const saved = await runRefresh({
      userId: 123456,
      profileVector: Array(10).fill(0.8),
      preferenceVector: null,
      positivePreferenceVector: null,
      negativePreferenceVector: null,
      positivePreferenceCount: 0,
      negativePreferenceCount: 0,
      avgLTV: 0,
    });

    expect(saved.preferenceVector).toEqual(Array(10).fill(0));
    expect(saved.positivePreferenceVector).toEqual(Array(10).fill(0));
    expect(saved.negativePreferenceVector).toEqual(Array(10).fill(0));
    expect(saved.profileVector).toEqual(Array(10).fill(0.2));
  });
});
