import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { PersonalityService } from '../personality/personality.service';
import { FeatureStoreService } from '../feature-store/feature-store.service';
import { RevenueScorerService } from './scoring/revenue-scorer.service';
import { SuggestionService } from './suggestion.service';

const USER_A = 101;
const USER_B = 102;
const CITY = 'qa-test-city';
const EPOCH = '2026-12-15T10:00:00.000Z';

const AXES = [
  'openness',
  'conscientiousness',
  'extraversion',
  'agreeableness',
  'neuroticism',
] as const;

const validation = {
  tier: 'C',
  status: 'validated',
  validationId: 'qa-tier-c-validation-101-102',
  sourceVersion: 'qa-tier-c-fixture-v1',
  validatedDimensions: [...AXES],
  dimensionEvidence: Object.fromEntries(
    AXES.map((axis) => [
      axis,
      {
        reliabilityReportId: `qa-${axis}-reliability`,
        benchmarkAgreementReportId: `qa-${axis}-benchmark`,
        calibrationReportId: `qa-${axis}-calibration`,
        fairnessReviewId: `qa-${axis}-fairness`,
        independentEvaluationId: `qa-${axis}-independent`,
        matchingImpactReportId: `qa-${axis}-matching-impact`,
      },
    ]),
  ),
};

function makeUser(id: number, gender: 'women' | 'men') {
  return {
    id,
    status: 'active',
    isCompleted: true,
    gender,
    city: CITY,
    nickname: `QA User ${id}`,
    birth_year: 1370,
    birth_month: 1,
    birth_day: 1,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    trustScore: 80,
    canSendMessage: true,
    restrictedUntil: null,
    userImages: [],
    devices: [],
    metadata: {
      personalityMatchingQuestionnaireConsent: {
        enabled: true,
        source: 'validated_questionnaire',
        validationId: validation.validationId,
        policyVersion: 'personality-matching-v1',
        grantedAt: EPOCH,
      },
      personalityQuestionnaireConsent: {
        enabled: true,
        grantedAt: EPOCH,
      },
      personalityQuestionnaire: {
        latestAssessment: {
          source: 'validated_questionnaire',
          status: 'validated',
          consentGrantedAt: EPOCH,
          validation,
          scores: {
            openness: 0.80,
            conscientiousness: 0.70,
            extraversion: 0.60,
            agreeableness: 0.50,
            neuroticism: 0.40,
          },
        },
      },
    },
  };
}

function makePersonalityRow(userId: number) {
  return {
    userId,
    openness: 0.80,
    conscientiousness: 0.70,
    extraversion: 0.60,
    agreeableness: 0.50,
    neuroticism: 0.40,
  };
}

function makeSnapshot(userId: number) {
  const personalityVector =
    userId === USER_A
      ? [0.80, 0.70, 0.60, 0.50, 0.40]
      : [0.82, 0.72, 0.62, 0.52, 0.42];

  return {
    userId,
    profileVector: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    positivePreferenceVector: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    positivePreferenceCount: 3,
    behaviorVector: [1, 0, 0, 0, 0],
    personalityVector,
    geoVector: userId === USER_A ? [0.10, 0.10] : [0.11, 0.10],
    phase: 'warm',
    phaseScore: 0.7,
    trustScore: 80,
    avgLTV: 0,
    purchaseProbability: 0,
    responseProbability: 0,
    matchProbability: 0,
    retentionDays: 10,
    boostStrength: 0,
  };
}

function createHarness() {
  const userA = makeUser(USER_A, 'women');
  const userB = makeUser(USER_B, 'men');
  const users = [userA, userB];

  const userById = new Map(users.map((user) => [user.id, user]));
  const personalityRows = [
    makePersonalityRow(USER_A),
    makePersonalityRow(USER_B),
  ];
  const snapshots = [
    makeSnapshot(USER_A),
    makeSnapshot(USER_B),
  ];

  // Actual PersonalityService eligibility logic.
  const personalityService = Object.create(
    PersonalityService.prototype,
  ) as PersonalityService;

  (personalityService as any).userRepo = {
    find: jest.fn(async () => users),
  };
  (personalityService as any).repo = {
    find: jest.fn(async () => personalityRows),
  };

  // Actual FeatureStoreService consent gate and batch mapping.
  const featureStore = new FeatureStoreService(
    {
      find: jest.fn(async () => snapshots),
    } as any,
    {} as any,
    {
      get: jest.fn(async () => null),
      set: jest.fn(async () => 'OK'),
      del: jest.fn(async () => 1),
    } as any,
    personalityService,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );

  // Actual RevenueScorerService and its 0.15 personality weight.
  const scorer = new RevenueScorerService(
    featureStore,
    {
      get: jest.fn(async () => null),
      set: jest.fn(async () => 'OK'),
    } as any,
  );

  const relationsFor = (ids: number[]) =>
    new Map(
      ids.map((id) => [
        id,
        {
          isBlocked: false,
          isMatched: false,
          status: 'none',
        },
      ]),
    );

  // Suggestion orchestration is real; only external dependencies are mocked.
  const suggestionService = new SuggestionService(
    {
      findById: jest.fn(async (id: number) => userById.get(id) ?? null),
      findByIds: jest.fn(async (ids: number[]) =>
        ids.map((id) => userById.get(id)).filter(Boolean),
      ),
    } as any,
    {
      getUserInteractions: jest.fn(async () => []),
    } as any,
    {
      log: jest.fn(() => Promise.resolve()),
    } as any,
    {
      findCandidates: jest.fn(async (userId: number) =>
        userId === USER_A ? [USER_B] : [USER_A],
      ),
    } as any,
    scorer,
    {
      getAdaptiveEpsilon: jest.fn(() => 0),
      optimizeWithMMR: jest.fn(async (items: any[]) => items),
    } as any,
    {
      getEffectiveRelationsBatch: jest.fn(
        async (_userId: number, ids: number[]) => relationsFor(ids),
      ),
    } as any,
    {
      isPublicApprovedImage: jest.fn(() => false),
    } as any,
  );

  return {
    personalityService,
    featureStore,
    scorer,
    suggestionService,
  };
}

describe('QA-05 — two-way Tier-C personality matching', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('keeps both users eligible, scores personality at 0.15, and returns each in the other feed', async () => {
    const h = createHarness();

    // Stage 1: actual Tier-C and independent-consent eligibility.
    const eligibility =
      await h.personalityService.getBatchMatchingEligibility([
        USER_A,
        USER_B,
      ]);

    expect(eligibility.get(USER_A)).toBe(true);
    expect(eligibility.get(USER_B)).toBe(true);

    // Stage 2: actual FeatureStore must preserve both personality vectors.
    const features = await h.featureStore.getBatchFeatures([
      USER_A,
      USER_B,
    ]);

    for (const id of [USER_A, USER_B]) {
      expect(features.get(id)?.personalityMatchingEligible).toBe(true);
      expect(features.get(id)?.personalityVector).toHaveLength(5);
      expect(features.get(id)?.personalityVector?.some((v) => v !== 0)).toBe(
        true,
      );
    }

    // Stage 3: actual scorer must use personality evidence for the pair.
    const forwardScore = await h.scorer.scoreBatch(USER_A, [USER_B]);
    const reverseScore = await h.scorer.scoreBatch(USER_B, [USER_A]);

    expect(forwardScore).toHaveLength(1);
    expect(reverseScore).toHaveLength(1);

    for (const score of [forwardScore[0], reverseScore[0]]) {
      expect(score.components.personalityFit).not.toBeNull();
      expect(score.components.personalityFit).toBeCloseTo(0.98, 5);

      const components = score.components;
      const expected =
        (
          components.mutualPreferenceFit! * 0.35 +
          components.profileFit! * 0.15 +
          components.personalityFit! * 0.15 +
          components.behaviorFit! * 0.10 +
          components.geoFit! * 0.10
        ) / 0.85;

      expect(score.compatibilityScore).toBeCloseTo(expected, 8);
    }

    // Stage 4: actual SuggestionService final feed output in both directions.
    const feedA = await h.suggestionService.getSuggestionsForUser(USER_A, {
      limit: 10,
    });
    const feedB = await h.suggestionService.getSuggestionsForUser(USER_B, {
      limit: 10,
    });

    expect(feedA.map((item) => item.id)).toContain(USER_B);
    expect(feedB.map((item) => item.id)).toContain(USER_A);

    const resultA = feedA.find((item) => item.id === USER_B)!;
    const resultB = feedB.find((item) => item.id === USER_A)!;

    expect(resultA.scoreComponents.personalityFit).toBeCloseTo(0.98, 5);
    expect(resultB.scoreComponents.personalityFit).toBeCloseTo(0.98, 5);
    expect(resultA.intelligenceScore).toBeGreaterThan(0);
    expect(resultB.intelligenceScore).toBeGreaterThan(0);
  });
});
