import { describe, expect, it, jest } from '@jest/globals';
import { PersonalityCombinationService } from './services/personality-combination.service';

const EPOCH_Q = '2026-12-01T10:00:00.000Z';
const EPOCH_T = '2026-12-02T10:00:00.000Z';

function makeUser(mode: 'questionnaire' | 'text') {
  const metadata: any = {};
  if (mode === 'questionnaire') {
    metadata.personalityQuestionnaireConsent = { enabled: true, grantedAt: EPOCH_Q };
    metadata.personalityQuestionnaire = {
      latestAssessment: {
        source: 'bfi-29-fa',
        instrumentId: 'bfi-29-fa',
        instrumentVersion: 'bfi29-fa-minaei-hassani-1401-v1',
        itemSetStatus: 'source_matched_item_set',
        status: 'auxiliary_only_unvalidated',
        consentGrantedAt: EPOCH_Q,
        assessedAt: '2026-12-03T10:00:00.000Z',
        scores: {
          openness: 4,
          conscientiousness: 3,
          extraversion: 4,
          agreeableness: 3,
          neuroticism: 2,
        },
      },
    };
  } else {
    metadata.personalityTextAnalysisConsent = {
      enabled: true,
      grantedAt: EPOCH_T,
      sources: ['profile', 'messages'],
    };
    metadata.personalityTextAnalysis = {
      latestAssessment: {
        source: 'self_authored_profile_and_messages',
        consentGrantedAt: EPOCH_T,
        assessedAt: '2026-12-04T10:00:00.000Z',
        scores: {
          openness: { score: 0.7 },
          conscientiousness: { score: 0.6 },
          extraversion: { score: 0.8 },
          agreeableness: { score: 0.5 },
          neuroticism: { score: 0.4 },
        },
      },
    };
  }
  return { id: 77, status: 'active', isCompleted: true, metadata };
}

function createService(user: any) {
  const lockedUserRepo = {
    findOne: jest.fn(async () => user),
    save: jest.fn(async (value: any) => value),
  };
  const manager = { getRepository: jest.fn(() => lockedUserRepo) };
  const userRepo: any = {
    findOne: jest.fn(async () => user),
    manager: {
      transaction: jest.fn(async (callback: (manager: any) => Promise<any>) =>
        callback(manager),
      ),
    },
  };
  return {
    service: new PersonalityCombinationService(userRepo),
    lockedUserRepo,
  };
}

describe('AI-004 Group 4 — auxiliary combination single-source cases', () => {
  it('builds a questionnaire-only report without inventing a text observation or composite', async () => {
    const user = makeUser('questionnaire');
    const { service } = createService(user);

    const result = await service.buildAndPersist(77);

    expect(result.sourceAssessments.questionnaire).toBeDefined();
    expect(result.sourceAssessments.text).toBeUndefined();
    expect(result.dimensions.openness.observations).toEqual([
      expect.objectContaining({
        source: 'bfi-29-fa',
        score: 4,
        scale: { minimum: 1, maximum: 5 },
      }),
    ]);
    expect(result.matchingEligible).toBe(false);
    expect(result.compositeScores).toBeNull();
  });

  it('builds a text-only report without inventing a questionnaire observation or composite', async () => {
    const user = makeUser('text');
    const { service } = createService(user);

    const result = await service.buildAndPersist(77);

    expect(result.sourceAssessments.questionnaire).toBeUndefined();
    expect(result.sourceAssessments.text).toBeDefined();
    expect(result.dimensions.openness.observations).toEqual([
      expect.objectContaining({
        source: 'self_authored_profile_and_messages',
        score: 0.7,
        scale: { minimum: 0, maximum: 1 },
      }),
    ]);
    expect(result.matchingEligible).toBe(false);
    expect(result.compositeScores).toBeNull();
  });

  it('does not turn an out-of-range or non-finite observation into a score', async () => {
    const user = makeUser('text');
    user.metadata.personalityTextAnalysis.latestAssessment.scores.openness.score = 1.4;
    user.metadata.personalityTextAnalysis.latestAssessment.scores.neuroticism.score = Number.NaN;
    const { service } = createService(user);

    const result = await service.buildAndPersist(77);

    expect(result.dimensions.openness.observations).toHaveLength(0);
    expect(result.dimensions.neuroticism.observations).toHaveLength(0);
    expect(result.matchingEligible).toBe(false);
    expect(result.compositeScores).toBeNull();
  });
});
