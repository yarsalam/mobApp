import { describe, expect, it, jest } from '@jest/globals';
import { RevenueScorerService } from './revenue-scorer.service';

const validSnapshot = (overrides: Record<string, unknown> = {}) =>
  ({
    profileVector: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    preferenceVector: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    positivePreferenceVector: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    positivePreferenceCount: 1,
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
    const { service } = createService(new Map([[2, validSnapshot()]]));

    await expect(service.scoreBatch(1, [2])).resolves.toEqual([]);
  });

  it('excludes candidates whose feature snapshot is missing', async () => {
    const { service } = createService(new Map([[1, validSnapshot()]]));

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
            positivePreferenceVector: [1, 0, 0],
            positivePreferenceCount: 1,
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
    expect(scores[0].confidence).toBeCloseTo(0.15 / 0.70);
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

    expect(score.components.personalityFit).toBeNull();

    const changedPersonality = new Map<number, any>([
      [1, validSnapshot({ personalityVector: [0.1, 0.9, 0.2, 0.8, 0.3] })],
      [2, validSnapshot({ personalityVector: [0, 0, 0, 0, 0] })],
    ]);
    const { service: changedService } = createService(changedPersonality);
    const changedScore = (await changedService.scoreBatch(1, [2]))[0];

    expect(changedScore.compatibilityScore).toBeCloseTo(
      score.compatibilityScore,
    );
    expect(changedScore.decisionScore).toBeCloseTo(score.decisionScore);
  });
});


describe('RevenueScorerService — combined personality sources', () => {
  it('uses questionnaire and text signals together only when both users qualify for each source', async () => {
    const common = {
      ...validSnapshot(),
      personalityMatchingEligible: true,
      personalityQuestionnaireSignalEligible: true,
      personalityQuestionnaireDimensions: [
        'openness',
        'conscientiousness',
        'extraversion',
        'agreeableness',
        'neuroticism',
      ],
      personalityTextSignalEligible: true,
      personalityTextDimensions: ['openness', 'conscientiousness', 'extraversion'],
    };
    const features = new Map<number, any>([
      [1, {
        ...common,
        personalityQuestionnaireVector: [1, 1, 1, 1, 1],
        personalityTextVector: [0.8, 0.6, 0.4, 0, 0],
      }],
      [2, {
        ...common,
        personalityQuestionnaireVector: [0.8, 0.8, 0.8, 0.8, 0.8],
        personalityTextVector: [0.6, 0.6, 0.2, 0, 0],
      }],
    ]);
    const { service } = createService(features);
    const score = (await service.scoreBatch(1, [2]))[0];

    expect(score.components.personalitySignalType).toBe('combined');
    expect(score.components.personalitySignalSources).toEqual(['questionnaire', 'text']);
    expect(score.components.personalityFit).toBeCloseTo(
      (0.8 * 0.15 + (1 - (0.2 + 0 + 0.2) / 3) * 0.05) / 0.2,
      5,
    );
  });

  it('does not use a source unless that same source is eligible for both users', async () => {
    const features = new Map<number, any>([
      [1, {
        ...validSnapshot(),
        personalityMatchingEligible: true,
        personalityQuestionnaireSignalEligible: true,
        personalityQuestionnaireVector: [1, 1, 1, 1, 1],
        personalityQuestionnaireDimensions: ['openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism'],
        personalityTextSignalEligible: true,
        personalityTextVector: [0.8, 0.6, 0.4, 0, 0],
        personalityTextDimensions: ['openness', 'conscientiousness', 'extraversion'],
      }],
      [2, {
        ...validSnapshot(),
        personalityMatchingEligible: true,
        personalityQuestionnaireSignalEligible: true,
        personalityQuestionnaireVector: [0.8, 0.8, 0.8, 0.8, 0.8],
        personalityQuestionnaireDimensions: ['openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism'],
        personalityTextSignalEligible: false,
        personalityTextVector: [0, 0, 0, 0, 0],
        personalityTextDimensions: [],
      }],
    ]);
    const { service } = createService(features);
    const score = (await service.scoreBatch(1, [2]))[0];

    expect(score.components.personalitySignalType).toBe('tier_c');
    expect(score.components.personalitySignalSources).toEqual(['questionnaire']);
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
    expect(withLtv.expectedRevenue).toBe(0);
    expect(withoutLtv.expectedRevenue).toBe(0);
    expect(withLtv.revenueEvidenceAvailable).toBe(false);
    expect(withoutLtv.revenueEvidenceAvailable).toBe(false);
    expect(withLtv.components.businessSignal).toBeNull();
    expect(withoutLtv.components.businessSignal).toBeNull();
  });
});

describe('RevenueScorerService — evidence-aware scoring', () => {
  it('does not replace missing preference evidence with profile similarity', async () => {
    const features = new Map<number, any>([
      [1, validSnapshot()],
      [
        2,
        validSnapshot({
          preferenceVector: undefined,
          positivePreferenceVector: undefined,
          positivePreferenceCount: 0,
          personalityVector: [0, 0, 0, 0, 0],
          behaviorVector: undefined,
          geoVector: [0, 0],
        }),
      ],
    ]);

    const { service } = createService(features);
    const score = (await service.scoreBatch(1, [2]))[0];

    expect(score).toBeDefined();
    expect(score.components.mutualPreferenceFit).toBeNull();
    expect(score.components.personalityFit).toBeNull();
    expect(score.components.behaviorFit).toBeNull();
    expect(score.components.geoFit).toBeNull();
    expect(score.components.profileFit).toBe(1);
    expect(score.compatibilityScore).toBeCloseTo(1);
    expect(score.confidence).toBeCloseTo(0.15 / 0.70);
  });

  it('returns no score when every relationship comparison lacks evidence', async () => {
    const unavailable = validSnapshot({
      profileVector: new Array(10).fill(0),
      preferenceVector: undefined,
      personalityVector: [0, 0, 0, 0, 0],
      behaviorVector: undefined,
      geoVector: [0, 0],
    });

    const { service } = createService(
      new Map<number, any>([
        [1, unavailable],
        [2, unavailable],
      ]),
    );

    await expect(service.scoreBatch(1, [2])).resolves.toEqual([]);
  });

  it('does not treat default zero probabilities as observed revenue evidence', async () => {
    const features = new Map<number, any>([
      [1, validSnapshot()],
      [
        2,
        validSnapshot({
          matchProbability: 0,
          responseProbability: null,
          purchaseProbability: undefined,
          avgLTV: 100,
        }),
      ],
      [
        3,
        validSnapshot({
          matchProbability: 0,
          responseProbability: 0,
          purchaseProbability: 0,
          avgLTV: 100,
        }),
      ],
    ]);

    const { service } = createService(features);
    const scores = await service.scoreBatch(1, [2, 3]);
    const incomplete = scores.find((item) => item.candidateId === 2)!;
    const measuredZero = scores.find((item) => item.candidateId === 3)!;

    expect(incomplete.revenueEvidenceAvailable).toBe(false);
    expect(incomplete.expectedRevenue).toBe(0);
    expect(incomplete.components.matchProbability).toBeNull();
    expect(incomplete.components.responseProbability).toBeNull();
    expect(incomplete.components.purchaseProbability).toBeNull();
    expect(incomplete.components.businessSignal).toBeNull();

    // Numeric defaults, including zero, are not proof of observed evidence.
    expect(measuredZero.revenueEvidenceAvailable).toBe(false);
    expect(measuredZero.expectedRevenue).toBe(0);
    expect(measuredZero.components.matchProbability).toBeNull();
    expect(measuredZero.components.responseProbability).toBeNull();
    expect(measuredZero.components.purchaseProbability).toBeNull();
    expect(measuredZero.components.businessSignal).toBeNull();
  });

  it('does not allow trust defaults or purchase probability to alter compatibility', async () => {
    const features = new Map<number, any>([
      [1, validSnapshot()],
      [
        2,
        validSnapshot({
          trustScore: 0,
          purchaseProbability: 0,
          avgLTV: 100,
        }),
      ],
      [
        3,
        validSnapshot({
          trustScore: 100,
          purchaseProbability: 1,
          avgLTV: 100,
        }),
      ],
    ]);

    const { service } = createService(features);
    const scores = await service.scoreBatch(1, [2, 3]);
    const low = scores.find((item) => item.candidateId === 2)!;
    const high = scores.find((item) => item.candidateId === 3)!;

    expect(low.compatibilityScore).toBe(high.compatibilityScore);
    expect(low.decisionScore).toBe(high.decisionScore);
    expect(low.components.trustFit).toBeNull();
    expect(high.components.trustFit).toBeNull();
    expect(low.expectedRevenue).toBe(0);
    expect(high.expectedRevenue).toBe(0);
    expect(low.revenueEvidenceAvailable).toBe(false);
    expect(high.revenueEvidenceAvailable).toBe(false);
  });

  it('does not use an invalid probability outside the 0..1 range', async () => {
    const { service } = createService(
      new Map<number, any>([
        [1, validSnapshot()],
        [
          2,
          validSnapshot({
            matchProbability: 1.1,
            responseProbability: -0.1,
            purchaseProbability: Number.NaN,
            avgLTV: 100,
          }),
        ],
      ]),
    );

    const score = (await service.scoreBatch(1, [2]))[0];

    expect(score.revenueEvidenceAvailable).toBe(false);
    expect(score.components.matchProbability).toBeNull();
    expect(score.components.responseProbability).toBeNull();
    expect(score.components.purchaseProbability).toBeNull();
    expect(score.components.businessSignal).toBeNull();
  });
});


describe('RevenueScorerService — positive preference evidence', () => {
  it('does not use legacy combined vectors when positive evidence is absent', async () => {
    const legacy = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const { service } = createService(
      new Map([
        [1, validSnapshot({
          preferenceVector: legacy,
          positivePreferenceVector: undefined,
          positivePreferenceCount: 0,
        })],
        [2, validSnapshot({
          preferenceVector: legacy,
          positivePreferenceVector: undefined,
          positivePreferenceCount: 0,
        })],
      ]),
    );

    const scores = await service.scoreBatch(1, [2]);

    expect(scores).toHaveLength(1);
    expect(scores[0].components.mutualPreferenceFit).toBeNull();
  });

  it('requires a positive count even when positive vectors are present', async () => {
    const { service } = createService(
      new Map([
        [1, validSnapshot({ positivePreferenceCount: 0 })],
        [2, validSnapshot({ positivePreferenceCount: 0 })],
      ]),
    );

    const scores = await service.scoreBatch(1, [2]);

    expect(scores).toHaveLength(1);
    expect(scores[0].components.mutualPreferenceFit).toBeNull();
  });

  it('does not accept a missing positive count as evidence', async () => {
    const { service } = createService(
      new Map([
        [1, validSnapshot({ positivePreferenceCount: undefined })],
        [2, validSnapshot({ positivePreferenceCount: undefined })],
      ]),
    );

    const scores = await service.scoreBatch(1, [2]);

    expect(scores).toHaveLength(1);
    expect(scores[0].components.mutualPreferenceFit).toBeNull();
  });

  it('uses personality only when both users are eligible and have valid evidence', async () => {
    const common = {
      profileVector: new Array(10).fill(0.2),
      preferenceVector: undefined,
      positivePreferenceVector: undefined,
      positivePreferenceCount: 0,
      behaviorVector: new Array(5).fill(0.4),
      geoVector: [0.1, 0.2],
      phase: 'cold',
      trustScore: 80,
    };
    const features = new Map<number, any>([
      [
        1,
        {
          ...common,
          personalityMatchingEligible: true,
          personalitySignalEligible: true,
          personalitySignalType: 'tier_c',
          personalitySignalDimensions: ['openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism'],
          personalityVector: [1, 1, 1, 1, 1],
        },
      ],
      [
        2,
        {
          ...common,
          personalityMatchingEligible: false,
          personalitySignalEligible: false,
          personalitySignalType: null,
          personalityVector: [0.1, 0.1, 0.1, 0.1, 0.1],
        },
      ],
      [
        3,
        {
          ...common,
          personalityMatchingEligible: true,
          personalitySignalEligible: true,
          personalitySignalType: 'tier_c',
          personalitySignalDimensions: ['openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism'],
          personalityVector: [0.1, 0.1, 0.1, 0.1, 0.1],
        },
      ],
    ]);
    const { service } = createService(features);

    const scores = await service.scoreBatch(1, [2, 3]);
    const withoutPairConsent = scores.find((score) => score.candidateId === 2)!;
    const withPairConsent = scores.find((score) => score.candidateId === 3)!;

    expect(withoutPairConsent.components.personalityFit).toBeNull();
    expect(withoutPairConsent.compatibilityScore).toBeCloseTo(1);

    expect(withPairConsent.components.personalityFit).toBeCloseTo(0.1);
    expect(withPairConsent.compatibilityScore).toBeLessThan(
      withoutPairConsent.compatibilityScore,
    );
  });

});


describe('RevenueScorerService — uncalibrated text personality', () => {
  const axes = ['openness', 'conscientiousness', 'extraversion'];

  it('compares text estimates only with text estimates using shared evidenced axes and a limited weight', async () => {
    const common = {
      ...validSnapshot(),
      personalityMatchingEligible: false,
      personalitySignalEligible: true,
      personalitySignalType: 'text_estimate_uncalibrated',
      personalitySignalDimensions: axes,
    };
    const features = new Map<number, any>([
      [1, { ...common, personalityVector: [0.8, 0.6, 0.4, 0, 0] }],
      [2, { ...common, personalityVector: [0.6, 0.6, 0.2, 0, 0] }],
    ]);
    const { service } = createService(features);
    const score = (await service.scoreBatch(1, [2]))[0];

    expect(score.components.personalityFit).toBeCloseTo(0.8666667, 5);
    expect(score.components.personalitySignalType).toBe(
      'text_estimate_uncalibrated',
    );
    // Geo evidence is unavailable because the fixture uses [0, 0].
    // Available weight = mutual preference 0.35 + profile 0.15
    // + behavior 0.1 + text personality 0.05 = 0.65, out of 0.75.
    expect(score.confidence).toBeCloseTo(0.65 / 0.75);
  });

  it('does not compare text estimates with Tier-C questionnaire signals', async () => {
    const features = new Map<number, any>([
      [
        1,
        {
          ...validSnapshot(),
          personalityMatchingEligible: false,
          personalitySignalEligible: true,
          personalitySignalType: 'text_estimate_uncalibrated',
          personalitySignalDimensions: axes,
        },
      ],
      [
        2,
        {
          ...validSnapshot(),
          personalityMatchingEligible: true,
          personalitySignalEligible: true,
          personalitySignalType: 'tier_c',
          personalitySignalDimensions: [
            'openness',
            'conscientiousness',
            'extraversion',
            'agreeableness',
            'neuroticism',
          ],
        },
      ],
    ]);
    const { service } = createService(features);
    const score = (await service.scoreBatch(1, [2]))[0];

    expect(score.components.personalityFit).toBeNull();
    expect(score.components.personalitySignalType).toBeNull();
  });
});
