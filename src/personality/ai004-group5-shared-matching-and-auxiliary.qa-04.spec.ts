import { describe, expect, it, jest } from '@jest/globals';
import { RevenueScorerService } from '../suggestion/scoring/revenue-scorer.service';
import { PersonalityCombinationService } from './services/personality-combination.service';

const AXES = ['openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism'] as const;
const QUESTIONNAIRE_EPOCH = '2026-12-10T10:00:00.000Z';
const TEXT_EPOCH = '2026-12-11T10:00:00.000Z';

function makeFeature(userId: number, options: { personalityEligible?: boolean; personalityVector?: number[] } = {}) {
  return {
    userId,
    profileVector: new Array(10).fill(0.2),
    preferenceVector: new Array(10).fill(0.3),
    behaviorVector: new Array(5).fill(0.4),
    geoVector: [0.1, 0.2],
    personalityMatchingEligible: options.personalityEligible === true,
    personalitySignalEligible: options.personalityEligible === true,
    personalitySignalType: options.personalityEligible === true ? 'tier_c' : null,
    personalitySignalDimensions: options.personalityEligible === true ? [...AXES] : [],
    personalityVector: options.personalityVector ?? new Array(5).fill(0.8),
    responseProbability: 0.8,
    matchProbability: 0.7,
    purchaseProbability: 0.1,
    phase: 'cold',
    trustScore: 80,
    avgLTV: 0,
  };
}

function createScorer(features: Map<number, any>) {
  const featureStore = { getBatchFeatures: jest.fn(async () => features) };
  const redis = {
    get: jest.fn(async () => null),
    set: jest.fn(async () => 'OK'),
  };
  return new RevenueScorerService(featureStore as any, redis as any);
}

function makeAuxiliaryUser(mode: 'text' | 'questionnaire' | 'both') {
  const metadata: any = {};
  if (mode === 'questionnaire' || mode === 'both') {
    metadata.personalityQuestionnaireConsent = { enabled: true, grantedAt: QUESTIONNAIRE_EPOCH };
    metadata.personalityQuestionnaire = {
      latestAssessment: {
        source: 'bfi-29-fa',
        instrumentId: 'bfi-29-fa',
        instrumentVersion: 'bfi29-fa-minaei-hassani-1401-v1',
        itemSetStatus: 'source_matched_item_set',
        status: 'auxiliary_only_unvalidated',
        assessedAt: '2026-12-12T10:00:00.000Z',
        consentGrantedAt: QUESTIONNAIRE_EPOCH,
        scores: { openness: 4, conscientiousness: 3, extraversion: 4, agreeableness: 3, neuroticism: 2 },
      },
    };
  }
  if (mode === 'text' || mode === 'both') {
    metadata.personalityTextAnalysisConsent = {
      enabled: true, grantedAt: TEXT_EPOCH, sources: ['profile', 'messages'],
    };
    metadata.personalityTextAnalysis = {
      latestAssessment: {
        source: 'self_authored_profile_and_messages',
        sourceVersion: 'text-evidence-v2',
        status: 'text_estimate_uncalibrated',
        assessedAt: '2026-12-13T10:00:00.000Z',
        consentGrantedAt: TEXT_EPOCH,
        scores: {
          openness: { score: 0.7, confidence: 0.4 },
          conscientiousness: { score: 0.6, confidence: 0.3 },
          extraversion: { score: 0.8, confidence: 0.4 },
          agreeableness: { score: 0.5, confidence: 0.2 },
          neuroticism: { score: 0.4, confidence: 0.3 },
        },
      },
    };
  }
  return { id: 880, status: 'active', isCompleted: true, metadata };
}

function createCombinationService(user: any) {
  const lockedUserRepo = {
    findOne: jest.fn(async () => user),
    save: jest.fn(async (value: any) => value),
  };
  const manager = { getRepository: jest.fn(() => lockedUserRepo) };
  const userRepo: any = {
    findOne: jest.fn(async () => user),
    manager: { transaction: jest.fn(async (callback: (manager: any) => Promise<any>) => callback(manager)) },
  };
  return new PersonalityCombinationService(userRepo);
}

describe('AI-004 Group 5 — shared Matching scorer without and with personality', () => {
  it('keeps ordinary Matching operational when neither user has personality consent', async () => {
    const features = new Map<number, any>([
      [1, makeFeature(1, { personalityEligible: false, personalityVector: [1, 1, 1, 1, 1] })],
      [2, makeFeature(2, { personalityEligible: false, personalityVector: [0, 0, 0, 0, 0] })],
    ]);
    const [score] = await createScorer(features).scoreBatch(1, [2]);
    expect(score).toBeDefined();
    expect(score.compatibilityScore).toBeGreaterThan(0);
    expect(score.decisionScore).toBe(score.compatibilityScore);
    expect(score.components.personalityFit).toBeNull();
  });

  it('includes personality in the same shared scorer only when both users are eligible', async () => {
    const features = new Map<number, any>([
      [1, makeFeature(1, { personalityEligible: true, personalityVector: [1, 0, 0, 0, 0] })],
      [2, makeFeature(2, { personalityEligible: true, personalityVector: [0, 1, 0, 0, 0] })],
    ]);
    const [score] = await createScorer(features).scoreBatch(1, [2]);
    expect(score.components.personalityFit).toBeLessThan(1);
    expect(score.compatibilityScore).toBeGreaterThan(0);
  });

  it('ignores a stale non-zero personality vector if either member is ineligible', async () => {
    const features = new Map<number, any>([
      [1, makeFeature(1, { personalityEligible: true, personalityVector: [1, 0, 0, 0, 0] })],
      [2, makeFeature(2, { personalityEligible: false, personalityVector: [0, 1, 0, 0, 0] })],
    ]);
    const [score] = await createScorer(features).scoreBatch(1, [2]);
    expect(score.components.personalityFit).toBeNull();
    expect(score.compatibilityScore).toBeGreaterThan(0);
  });
});

describe('AI-004 Group 5 — auxiliary recognition from text and valid questionnaire', () => {
  it('keeps text and the source-matched 29-item questionnaire as separate observations', async () => {
    const user = makeAuxiliaryUser('both');
    const result = await createCombinationService(user).buildAndPersist(880);
    expect(result.sourceAssessments.questionnaire).toMatchObject({
      source: 'bfi-29-fa', instrumentId: 'bfi-29-fa',
      itemSetStatus: 'source_matched_item_set', consentGrantedAt: QUESTIONNAIRE_EPOCH,
    });
    expect(result.sourceAssessments.text).toMatchObject({
      source: 'self_authored_profile_and_messages',
      sourceVersion: 'text-evidence-v2', consentGrantedAt: TEXT_EPOCH,
    });
    for (const axis of AXES) {
      expect(result.dimensions[axis].observations).toHaveLength(2);
      expect(result.dimensions[axis].observations[0].source).toBe('bfi-29-fa');
      expect(result.dimensions[axis].observations[1].source).toBe('self_authored_profile_and_messages');
    }
    expect(result.matchingEligible).toBe(false);
    expect(result.calibrated).toBe(false);
    expect(result.compositeScores).toBeNull();
  });

  it.each([
    ['text only', 'text'],
    ['valid questionnaire only', 'questionnaire'],
  ] as Array<[string, 'text' | 'questionnaire']>)(
    'supports auxiliary recognition from %s without inventing the other source',
    async (_label, mode) => {
      const result = await createCombinationService(makeAuxiliaryUser(mode)).buildAndPersist(880);
      expect(Boolean(result.sourceAssessments.text)).toBe(mode === 'text');
      expect(Boolean(result.sourceAssessments.questionnaire)).toBe(mode === 'questionnaire');
      for (const axis of AXES) expect(result.dimensions[axis].observations).toHaveLength(1);
      expect(result.matchingEligible).toBe(false);
      expect(result.compositeScores).toBeNull();
    },
  );
});
