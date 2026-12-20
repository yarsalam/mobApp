import { describe, expect, it, jest } from '@jest/globals';
import { RevenueScorerService } from './revenue-scorer.service';

describe('RevenueScorerService — revenue separation', () => {
  it('does not let LTV or purchase propensity change candidate match ranking', async () => {
    const common = {
      profileVector: [1, 0, 0],
      preferenceVector: [1, 0, 0],
      behaviorVector: [1, 0],
      personalityVector: [0, 0, 0, 0, 0],
      geoVector: [0, 0],
      responseProbability: 0.8,
      matchProbability: 0.7,
      purchaseProbability: 0.1,
      phase: 'cold',
      trustScore: 80,
    };
    const features = new Map<number, any>([
      [1, { ...common, avgLTV: 0 }],
      [2, { ...common, avgLTV: 0 }],
      [3, { ...common, avgLTV: 10_000_000 }],
    ]);

    const featureStore: any = {
      getBatchFeatures: jest.fn(async () => features),
    };
    const redis: any = {
      get: jest.fn(async () => null),
      set: jest.fn(async () => 'OK'),
    };
    const service = new RevenueScorerService(featureStore, redis);

    const scores = await service.scoreBatch(1, [2, 3]);
    const withoutLtv = scores.find((score) => score.candidateId === 2)!;
    const withLtv = scores.find((score) => score.candidateId === 3)!;

    expect(withLtv.compatibilityScore).toBe(withoutLtv.compatibilityScore);
    expect(withLtv.decisionScore).toBe(withoutLtv.decisionScore);
    expect(withLtv.expectedRevenue).toBeGreaterThan(withoutLtv.expectedRevenue);
    expect(withLtv.components.businessSignal).toBeGreaterThan(
      withoutLtv.components.businessSignal,
    );
  });

  it('omits personality unless both users are eligible and renormalizes the remaining weights', async () => {
    const common = {
      profileVector: new Array(10).fill(0.2),
      preferenceVector: new Array(10).fill(0.3),
      behaviorVector: new Array(5).fill(0.4),
      geoVector: [0.1, 0.2],
      responseProbability: 0.8,
      matchProbability: 0.7,
      purchaseProbability: 0.1,
      phase: 'cold',
      trustScore: 80,
    };
    const features = new Map<number, any>([
      [1, { ...common, personalityMatchingEligible: true, personalityVector: [0, 0, 0, 0, 0] }],
      [2, { ...common, personalityMatchingEligible: false, personalityVector: [1, 1, 1, 1, 1] }],
      [3, { ...common, personalityMatchingEligible: true, personalityVector: [1, 1, 1, 1, 1] }],
    ]);
    const featureStore: any = {
      getBatchFeatures: jest.fn(async () => features),
    };
    const redis: any = {
      get: jest.fn(async () => null),
      set: jest.fn(async () => 'OK'),
    };
    const service = new RevenueScorerService(featureStore, redis);

    const scores = await service.scoreBatch(1, [2, 3]);
    const withoutPairConsent = scores.find((score) => score.candidateId === 2)!;
    const withPairConsent = scores.find((score) => score.candidateId === 3)!;

    expect(withoutPairConsent.components.personalityFit).toBe(0);
    expect(withoutPairConsent.components.personalityIncluded).toBe(false);
    expect(withoutPairConsent.components.mutualPreferenceIncluded).toBe(true);
    expect(withoutPairConsent.components.profileIncluded).toBe(true);
    expect(withoutPairConsent.compatibilityScore).toBeGreaterThan(0.9);

    expect(withPairConsent.components.personalityFit).toBe(0);
    expect(withPairConsent.components.personalityIncluded).toBe(true);
    expect(withPairConsent.compatibilityScore).toBeLessThan(
      withoutPairConsent.compatibilityScore,
    );

    // Eligibility is pairwise: the same pair must omit personality when the
    // requesting user is ineligible, even if the candidate is eligible.
    const reversePair = await service.scoreBatch(2, [3]);
    expect(reversePair[0].components.personalityIncluded).toBe(false);
    expect(reversePair[0].components.personalityFit).toBe(0);
  });

});
