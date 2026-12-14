import { describe, expect, it, jest } from '@jest/globals';
import { FeatureStoreService } from './feature-store.service';

describe('FeatureStoreService AI-002 refresh safety', () => {
  it('preserves the existing snapshot and skips all vector writes when metrics are unavailable', async () => {
    const existingSnapshot = {
      userId: 123456,
      profileVector: [0.1, 0.2],
      preferenceVector: [0.3, 0.4],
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
      del: jest.fn(async () => 1),
    };

    const personalityService = {
      analyzePersonality: jest.fn(async () => ({
        ocean: {},
        sentiment: 'neutral',
        emotion: 'neutral',
      })),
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
      {} as any,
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
    expect(featureRepo.save).not.toHaveBeenCalled();

    expect(qdrant.upsert).not.toHaveBeenCalled();
    expect(semanticEmbedding.embedTextWithMetadata).not.toHaveBeenCalled();

    expect(existingSnapshot.profileVector).toEqual([0.1, 0.2]);
    expect(existingSnapshot.preferenceVector).toEqual([0.3, 0.4]);
  });
});
