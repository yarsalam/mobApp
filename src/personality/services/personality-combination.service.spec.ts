import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { PersonalityCombinationService } from './personality-combination.service';

const createHarness = (initialUser: any) => {
  const lockedUserRepo = {
    findOne: jest.fn(async () => initialUser),
    save: jest.fn(async (user: any) => user),
  };
  const manager = {
    getRepository: jest.fn(() => lockedUserRepo),
  };
  const userRepo: any = {
    findOne: jest.fn(async () => initialUser),
    manager: {
      transaction: jest.fn(async (callback: (manager: any) => Promise<any>) =>
        callback(manager),
      ),
    },
  };
  return {
    service: new PersonalityCombinationService(userRepo),
    userRepo,
    lockedUserRepo,
  };
};

const makeUser = (overrides: Record<string, unknown> = {}): any => ({
  id: 7,
  status: 'active',
  isCompleted: true,
  metadata: {
    personalityQuestionnaireConsent: {
      enabled: true,
      grantedAt: '2026-12-01T10:00:00.000Z',
    },
    personalityQuestionnaire: {
      latestAssessment: {
        source: 'bfi-29-fa',
        instrumentId: 'bfi-29-fa',
        instrumentVersion: 'bfi29-fa-minaei-hassani-1401-v1',
        itemSetStatus: 'source_matched_item_set',
        status: 'auxiliary_only_unvalidated',
        assessedAt: '2026-12-02T10:00:00.000Z',
        consentGrantedAt: '2026-12-01T10:00:00.000Z',
        scores: {
          openness: 4,
          conscientiousness: 3,
          extraversion: 4,
          agreeableness: 3,
          neuroticism: 2,
        },
      },
    },
    personalityTextAnalysisConsent: {
      enabled: true,
      grantedAt: '2026-12-03T10:00:00.000Z',
      sources: ['profile', 'messages'],
    },
    personalityTextAnalysis: {
      latestAssessment: {
        source: 'self_authored_profile_and_messages',
        sourceVersion: 'text-evidence-v2',
        status: 'text_estimate_uncalibrated',
        assessedAt: '2026-12-04T10:00:00.000Z',
        consentGrantedAt: '2026-12-03T10:00:00.000Z',
        sourceTypes: ['self_introduction', 'chat_message'],
        input: { totalCharacters: 900 },
        scores: {
          openness: {
            score: 0.7,
            confidence: 0.4,
            confidenceCalibration: 'uncalibrated',
            evidenceRecords: [{ sourceId: 'user:7:aboutme', quote: 'شاهد واقعی' }],
          },
          conscientiousness: null,
        },
      },
    },
    ...overrides,
  },
});

describe('PersonalityCombinationService', () => {
  it('stores a provenance-preserving comparison without manufacturing composite scores', async () => {
    const user = makeUser();
    const { service, lockedUserRepo } = createHarness(user);

    const result = await service.buildAndPersist(7);

    expect(result.status).toBe('auxiliary_source_comparison');
    expect(result.matchingEligible).toBe(false);
    expect(result.calibrated).toBe(false);
    expect(result.compositeScores).toBeNull();
    expect(result.sourceAssessments.questionnaire?.instrumentVersion).toBe(
      'bfi29-fa-minaei-hassani-1401-v1',
    );
    expect(result.sourceAssessments.text?.sourceVersion).toBe('text-evidence-v2');
    expect(result.dimensions.openness.observations).toHaveLength(2);
    expect(result.dimensions.openness.observations[0]).toMatchObject({
      source: 'bfi-29-fa',
      score: 4,
      scale: { minimum: 1, maximum: 5 },
    });
    expect(result.dimensions.openness.observations[1]).toMatchObject({
      source: 'self_authored_profile_and_messages',
      score: 0.7,
      scale: { minimum: 0, maximum: 1 },
      confidenceCalibration: 'uncalibrated',
      evidenceRecords: [{ sourceId: 'user:7:aboutme' }],
    });
    expect(user.metadata.personalityAuxiliaryComparison.latestAssessment).toEqual(
      result,
    );
    expect(lockedUserRepo.save).toHaveBeenCalledWith(user);
  });


  it.each([
    ['wrong instrument version', (assessment: any) => { assessment.instrumentVersion = 'unknown-version'; }],
    ['wrong item-set status', (assessment: any) => { assessment.itemSetStatus = 'provisional_item_set'; }],
    ['wrong assessment status', (assessment: any) => { assessment.status = 'completed'; }],
    ['missing OCEAN axis', (assessment: any) => { delete assessment.scores.neuroticism; }],
    ['out-of-range OCEAN score', (assessment: any) => { assessment.scores.openness = 5.1; }],
  ])('excludes questionnaire auxiliary evidence with %s while retaining current text evidence', async (_label, mutate) => {
    const user = makeUser();
    mutate(user.metadata.personalityQuestionnaire.latestAssessment);
    const { service } = createHarness(user);

    const result = await service.buildAndPersist(7);

    expect(result.sourceAssessments.questionnaire).toBeUndefined();
    expect(result.sourceAssessments.text).toBeDefined();
    expect(result.dimensions.openness.observations).toHaveLength(1);
    expect(result.dimensions.openness.observations[0].source).toBe(
      'self_authored_profile_and_messages',
    );
  });

  it('accepts the source-matched BFI-29 auxiliary-only status without granting Matching eligibility', async () => {
    const user = makeUser();
    const { service } = createHarness(user);

    const result = await service.buildAndPersist(7);

    expect(result.sourceAssessments.questionnaire).toMatchObject({
      source: 'bfi-29-fa',
      instrumentId: 'bfi-29-fa',
      instrumentVersion: 'bfi29-fa-minaei-hassani-1401-v1',
      itemSetStatus: 'source_matched_item_set',
      status: 'auxiliary_only_unvalidated',
    });
    expect(result.matchingEligible).toBe(false);
    expect(result.calibrated).toBe(false);
    expect(result.compositeScores).toBeNull();
  });

  it('excludes a questionnaire assessment from an old consent epoch', async () => {
    const user = makeUser();
    user.metadata.personalityQuestionnaireConsent.grantedAt =
      '2026-12-05T10:00:00.000Z';
    const { service } = createHarness(user);

    const result = await service.buildAndPersist(7);

    expect(result.sourceAssessments.questionnaire).toBeUndefined();
    expect(result.sourceAssessments.text).toBeDefined();
    expect(result.dimensions.openness.observations).toHaveLength(1);
    expect(result.dimensions.openness.observations[0].source).toBe(
      'self_authored_profile_and_messages',
    );
  });

  it('rejects when neither source has a current assessment under active consent', async () => {
    const user = makeUser();
    user.metadata.personalityQuestionnaireConsent.enabled = false;
    user.metadata.personalityTextAnalysisConsent.enabled = false;
    const { service, lockedUserRepo } = createHarness(user);

    await expect(service.buildAndPersist(7)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(lockedUserRepo.save).not.toHaveBeenCalled();
  });

  it('returns a stored comparison when JSON object keys are reordered', async () => {
    const user = makeUser();
    const { service } = createHarness(user);

    await service.buildAndPersist(7);

    const stored = user.metadata.personalityAuxiliaryComparison.latestAssessment;
    const epochs = stored.sourceConsentEpochs;
    const refs = stored.sourceAssessmentRefs;

    stored.sourceConsentEpochs = {
      text: epochs.text,
      questionnaire: epochs.questionnaire,
    };
    stored.sourceAssessmentRefs = {
      text: refs.text,
      questionnaire: refs.questionnaire,
    };

    await expect(service.getCurrent(7)).resolves.toMatchObject({
      enabled: true,
      assessment: stored,
    });
  });

  it('hides a stored comparison after either source consent epoch changes', async () => {
    const user = makeUser();
    const { service } = createHarness(user);
    const stored = await service.buildAndPersist(7);
    user.metadata.personalityTextAnalysisConsent.grantedAt =
      '2026-12-06T10:00:00.000Z';

    await expect(service.getCurrent(7)).resolves.toEqual({
      enabled: true,
      assessment: null,
    });
    expect(stored.matchingEligible).toBe(false);
  });
  it('hides a stored comparison after a source assessment is replaced in the same consent epoch', async () => {
    const user = makeUser();
    const {service} = createHarness(user);
    await service.buildAndPersist(7);
    user.metadata.personalityQuestionnaire.latestAssessment.assessedAt =
      '2026-12-07T10:00:00.000Z';

    await expect(service.getCurrent(7)).resolves.toEqual({
      enabled: true,
      assessment: null,
    });
  });

});
