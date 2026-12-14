import { describe, expect, it, jest } from '@jest/globals';
import { RevenueScorerService } from './revenue-scorer.service';

const validSnapshot = (overrides: Record<string, unknown> = {}) =>
  ({
    profileVector: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    preferenceVector: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    positivePreferenceVector: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    negativePreferenceVector: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    behaviorVector: [1, 0, 0, 0, 0],
    personalityVector: [0.8, 0.7, 0.6, 0.5, 0.4],
    geoVector: [0, 0],
    responseProbability: 0.8,
    matchProbability: 0.7,
    purchaseProbability: 0.1,
    avgLTV: 0,
    phase: 'cold',
    trustScore: 80,
    ...overrides,
  }) as any;

function createService(features: Map<number, any>) {
  const featureStore: any = {
    getBatchFeatures: jest.fn(async () => features),
  };
  const redis: any = {
    get: jest.fn(async () => null),
    set: jest.fn(async () => 'OK'),
  };

  return {
    service: new RevenueScorerService(featureStore, redis),
    featureStore,
  };
}

describe('RevenueScorerService — snapshot validation', () => {
  it('returns no scores when the primary user snapshot is missing', async () => {
    const { service } = createService(
      new Map([[2, validSnapshot()]]),
    );

    await expect(service.scoreBatch(1, [2])).resolves.toEqual([]);
  });

  it('excludes candidates whose feature snapshot is missing', async () => {
    const { service } = createService(
      new Map([[1, validSnapshot()]]),
    );

    await expect(service.scoreBatch(1, [2])).resolves.toEqual([]);
  });

  it('excludes candidates with an invalid profile vector dimension', async () => {
    const { service } = createService(
      new Map([
        [1, validSnapshot()],
        [
          2,
          validSnapshot({
            profileVector: [1, 0, 0, 0, 0, 0, 0, 0, 0],
          }),
        ],
      ]),
    );

    await expect(service.scoreBatch(1, [2])).resolves.toEqual([]);
  });

  it('does not count malformed optional vectors as confidence evidence', async () => {
    const { service } = createService(
      new Map([
        [1, validSnapshot()],
        [
          2,
          validSnapshot({
            preferenceVector: [1, 0, 0],
            behaviorVector: [1, 0, 0, 0, 0, 0],
            personalityVector: [0.8, 0.7, 0.6, 0.5],
            geoVector: [0, Number.NaN],
          }),
        ],
      ]),
    );

    const scores = await service.scoreBatch(1, [2]);

    expect(scores).toHaveLength(1);
    expect(Number.isFinite(scores[0].compatibilityScore)).toBe(true);
    expect(Number.isFinite(scores[0].confidence)).toBe(true);
    expect(scores[0].confidence).toBeCloseTo(0.4);
  });
});

describe('RevenueScorerService — consent-filtered personality features', () => {
  it('does not use personality when FeatureStore has fail-closed the vectors', async () => {
    const features = new Map<number, any>([
      [1, validSnapshot({ personalityVector: [0.8, 0.7, 0.6, 0.5, 0.4] })],
      // FeatureStore has zeroed the candidate vector because one side is not eligible.
      [2, validSnapshot({ personalityVector: [0, 0, 0, 0, 0] })],
    ]);
    const { service } = createService(features);
    const score = (await service.scoreBatch(1, [2]))[0];

    expect(score.components.personalityFit).toBe(0);

    const changedPersonality = new Map<number, any>([
      [1, validSnapshot({ personalityVector: [0.1, 0.9, 0.2, 0.8, 0.3] })],
      [2, validSnapshot({ personalityVector: [0, 0, 0, 0, 0] })],
    ]);
    const { service: changedService } = createService(changedPersonality);
    const changedScore = (await changedService.scoreBatch(1, [2]))[0];

    expect(changedScore.compatibilityScore).toBeCloseTo(score.compatibilityScore);
    expect(changedScore.decisionScore).toBeCloseTo(score.decisionScore);
  });
});

describe('RevenueScorerService — revenue separation', () => {
  it('does not let LTV or purchase propensity change candidate match ranking', async () => {
    const common = validSnapshot();

    const features = new Map<number, any>([
      [1, validSnapshot()],
      [2, { ...common, avgLTV: 0 }],
      [3, { ...common, avgLTV: 10_000_000 }],
    ]);

    const { service } = createService(features);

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
});
