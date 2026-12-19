import { describe, expect, it, jest } from '@jest/globals';
import { DiversityOptimizerService } from './diversity-optimizer.service';

function makeSnapshot(personalityVector: number[]) {
  return {
    profileVector: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    preferenceVector: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    behaviorVector: [1, 0, 0, 0, 0],
    geoVector: [1, 0],
    personalityVector,
  };
}

describe('DiversityOptimizerService — personality isolation', () => {
  it('does not let personality values change MMR ordering', async () => {
    const items = [
      { id: 1, score: 0.9 },
      { id: 2, score: 0.8 },
      { id: 3, score: 0.8 },
    ];

    const snapshots = new Map([
      [1, makeSnapshot([1, 0, 0, 0, 0])],
      [2, makeSnapshot([1, 0, 0, 0, 0])],
      [3, makeSnapshot([0, 1, 0, 0, 0])],
    ]);

    const featureStore = {
      getBatchFeatures: jest.fn(async () => snapshots),
    };

    const service = new DiversityOptimizerService(featureStore as any);

    const first = await service.optimizeWithMMR(items, 2, 0.72);

    snapshots.set(2, makeSnapshot([0, 1, 0, 0, 0]));
    snapshots.set(3, makeSnapshot([1, 0, 0, 0, 0]));

    const second = await service.optimizeWithMMR(items, 2, 0.72);

    expect(first.map((item) => item.id)).toEqual([1, 2]);
    expect(second.map((item) => item.id)).toEqual([1, 2]);
  });

  it('preserves relevance ordering when feature snapshots are missing', async () => {
    const featureStore = {
      getBatchFeatures: jest.fn(async () => new Map()),
    };

    const service = new DiversityOptimizerService(featureStore as any);

    const result = await service.optimizeWithMMR(
      [
        { id: 1, score: 0.9 },
        { id: 2, score: 0.8 },
        { id: 3, score: 0.7 },
      ],
      3,
    );

    expect(result.map((item) => item.id)).toEqual([1, 2, 3]);
  });
});
