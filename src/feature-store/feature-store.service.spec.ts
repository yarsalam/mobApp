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
    const snapshots = [
      { userId: 1, personalityVector: [0.1, 0.2, 0.3, 0.4, 0.5] },
      { userId: 2, personalityVector: [0.5, 0.4, 0.3, 0.2, 0.1] },
    ];
    (service as any).featureRepo = {
      find: jest.fn(async () => snapshots),
    };
    (service as any).personalityService = {
      getBatchMatchingEligibility: jest.fn(async () =>
        new Map([
          [1, true],
          [2, false],
        ]),
      ),
    };

    const result = await service.getBatchFeatures([1, 2]);

    expect(result.get(1)?.personalityMatchingEligible).toBe(true);
    expect(result.get(1)?.personalityVector).toEqual(snapshots[0].personalityVector);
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
});
