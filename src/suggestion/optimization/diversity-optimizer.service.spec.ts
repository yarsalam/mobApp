import { describe, expect, it, jest } from '@jest/globals';
import { DiversityOptimizerService } from './diversity-optimizer.service';

function makeSnapshot(personalityVector?: number[]) {
  return {
    profileVector: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    preferenceVector: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    behaviorVector: [1, 0, 0, 0, 0],
    geoVector: [1, 0],
    personalityVector,
  };
}

describe('DiversityOptimizerService — pairwise personality eligibility', () => {
  it('does not let candidate personality data affect MMR when the selected user has no personality data', async () => {
    const items = [
      { id: 1, score: 0.9 },
      { id: 2, score: 0.8 },
      { id: 3, score: 0.8 },
    ];

    const snapshots = new Map<number, any>([
      [1, makeSnapshot([0, 0, 0, 0, 0])],
      [2, makeSnapshot([1, 1, 1, 1, 1])],
      [3, makeSnapshot([0.1, 0.1, 0.1, 0.1, 0.1])],
    ]);

    const featureStore = {
      getBatchFeatures: jest.fn(async () => snapshots),
    };

    const service = new DiversityOptimizerService(featureStore as any);

    const firstResult = await service.optimizeWithMMR(items, 2, 0.72);

    // Change only the personality values of the two candidates.
    snapshots.set(2, makeSnapshot([0.05, 0.05, 0.05, 0.05, 0.05]));
    snapshots.set(3, makeSnapshot([1, 1, 1, 1, 1]));

    const secondResult = await service.optimizeWithMMR(items, 2, 0.72);

    expect(firstResult.map((item) => item.id)).toEqual([1, 2]);
    expect(secondResult.map((item) => item.id)).toEqual([1, 2]);
  });

  it('uses personality similarity when both users have valid personality data', async () => {
    const snapshots = new Map<number, any>([
      [1, makeSnapshot([1, 0, 0, 0, 0])],
      [2, makeSnapshot([1, 0, 0, 0, 0])],
      [3, makeSnapshot([0, 1, 0, 0, 0])],
    ]);

    const featureStore = {
      getBatchFeatures: jest.fn(async () => snapshots),
    };

    const service = new DiversityOptimizerService(featureStore as any);

    const result = await service.optimizeWithMMR(
      [
        { id: 1, score: 0.9 },
        { id: 2, score: 0.8 },
        { id: 3, score: 0.8 },
      ],
      2,
      0.72,
    );

    // Candidate 2 resembles the selected user in personality.
    // Candidate 3 differs in personality, while base features are identical.
    expect(result.map((item) => item.id)).toEqual([1, 3]);
  });

  it('keeps the ordinary feature representation available when personality is absent', async () => {
    const snapshots = new Map<number, any>([
      [1, makeSnapshot(undefined)],
      [2, makeSnapshot(undefined)],
    ]);

    const featureStore = {
      getBatchFeatures: jest.fn(async () => snapshots),
    };

    const service = new DiversityOptimizerService(featureStore as any);

    const result = await service.optimizeWithMMR(
      [
        { id: 1, score: 0.9 },
        { id: 2, score: 0.8 },
      ],
      2,
    );

    expect(result.map((item) => item.id)).toEqual([1, 2]);
  });
});
