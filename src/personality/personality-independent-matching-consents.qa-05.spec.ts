import { describe, expect, it, jest } from '@jest/globals';
import { PersonalityService } from './personality.service';

const AXES = [
  'openness',
  'conscientiousness',
  'extraversion',
  'agreeableness',
  'neuroticism',
] as const;

const EPOCH = '2026-12-23T10:00:00.000Z';
const MATCHING_POLICY = 'personality-matching-v1';
const TEXT_POLICY = 'ocean-text-v2-assistant-user-prompts';

const validation = {
  tier: 'C',
  status: 'validated',
  validationId: 'independent-consent-qa-001',
  sourceVersion: 'qa-tier-c-v1',
  validatedDimensions: [...AXES],
  dimensionEvidence: Object.fromEntries(
    AXES.map((axis) => [
      axis,
      {
        reliabilityReportId: `${axis}-reliability`,
        benchmarkAgreementReportId: `${axis}-benchmark`,
        calibrationReportId: `${axis}-calibration`,
        fairnessReviewId: `${axis}-fairness`,
        independentEvaluationId: `${axis}-independent`,
        matchingImpactReportId: `${axis}-matching`,
      },
    ]),
  ),
};

const questionnaireScores = Object.fromEntries(
  AXES.map((axis) => [axis, 0.6]),
);

const textScores = Object.fromEntries(
  AXES.map((axis) => [
    axis,
    {
      score: 0.6,
      confidence: 0.4,
      confidenceCalibration: 'uncalibrated',
      evidenceRecords: [{ sourceId: `qa:${axis}`, quote: 'self-authored evidence' }],
    },
  ]),
);

function makeUser(
  id: number,
  options: {
    questionnaire?: boolean;
    text?: boolean;
    questionnaireMatching?: boolean;
    textMatching?: boolean;
  } = {},
) {
  const questionnaire = options.questionnaire === true;
  const text = options.text === true;

  const metadata: any = {};

  if (questionnaire) {
    metadata.personalityQuestionnaireConsent = {
      enabled: true,
      grantedAt: EPOCH,
    };
    metadata.personalityQuestionnaire = {
      latestAssessment: {
        source: 'validated_questionnaire',
        status: 'validated',
        consentGrantedAt: EPOCH,
        validation,
        scores: questionnaireScores,
      },
    };
  }

  if (text) {
    metadata.personalityTextAnalysisConsent = {
      enabled: true,
      policyVersion: TEXT_POLICY,
      sources: ['profile', 'messages'],
      grantedAt: EPOCH,
    };
    metadata.personalityTextAnalysis = {
      latestAssessment: {
        source: 'self_authored_profile_messages_and_assistant_prompts',
        sourceVersion: 'text-evidence-v2',
        policyVersion: TEXT_POLICY,
        status: 'text_estimate_uncalibrated',
        matchingEligible: false,
        calibrated: false,
        consentGrantedAt: EPOCH,
        scores: textScores,
      },
    };
  }

  if (options.questionnaireMatching) {
    metadata.personalityMatchingQuestionnaireConsent = {
      enabled: true,
      policyVersion: MATCHING_POLICY,
      grantedAt: EPOCH,
      validationId: validation.validationId,
    };
  }

  if (options.textMatching) {
    metadata.personalityMatchingTextConsent = {
      enabled: true,
      policyVersion: MATCHING_POLICY,
      grantedAt: EPOCH,
      textConsentGrantedAt: EPOCH,
    };
  }

  return {
    id,
    status: 'active',
    isCompleted: true,
    metadata,
  };
}

function createService(users: any[]) {
  const userById = new Map(users.map((user) => [user.id, user]));
  const personalityRows = users
    .filter((user) => user.metadata.personalityQuestionnaire)
    .map((user) => ({
      userId: user.id,
      openness: 0.6,
      conscientiousness: 0.6,
      extraversion: 0.6,
      agreeableness: 0.6,
      neuroticism: 0.6,
    }));

  const personalityRepo = {
    find: jest.fn(async () => personalityRows),
    findOne: jest.fn(async ({ where }: any) =>
      personalityRows.find((row) => row.userId === where.userId) ?? null,
    ),
  };

  const userRepo = {
    find: jest.fn(async () => users),
    findOne: jest.fn(async ({ where }: any) => userById.get(where.id) ?? null),
  };

  const service = new PersonalityService(
    personalityRepo as any,
    userRepo as any,
    { createQueryBuilder: jest.fn() } as any,
    {} as any,
    { getWeight: jest.fn(async () => 1) } as any,
    {} as any,
    {} as any,
  );

  return { service, users, personalityRows };
}

describe('AI-004 — independent Matching consents QA', () => {
  it('allows questionnaire Matching only with questionnaire consent, Tier-C and five stored axes', async () => {
    const eligible = makeUser(1, {
      questionnaire: true,
      questionnaireMatching: true,
    });
    const noUpstreamConsent = makeUser(2, {
      questionnaireMatching: true,
    });
    const { service } = createService([eligible, noUpstreamConsent]);

    const result = await service.getBatchMatchingEligibility([1, 2]);

    expect(result.get(1)).toBe(true);
    expect(result.get(2)).toBe(false);
  });

  it('allows text Matching only through its separate uncalibrated signal gate', async () => {
    const eligible = makeUser(11, {
      text: true,
      textMatching: true,
    });
    const noMatchingConsent = makeUser(12, {
      text: true,
    });
    const { service } = createService([eligible, noMatchingConsent]);

    const result = await service.getBatchTextMatchingSignals([11, 12]);

    expect(result.has(11)).toBe(true);
    expect(result.get(11)?.consentEpoch).toBe(EPOCH);
    expect(Object.keys(result.get(11)!.scores).length).toBeGreaterThanOrEqual(3);
    expect(result.has(12)).toBe(false);
  });

  it('keeps questionnaire and text Matching consents independently active', async () => {
    const user = makeUser(21, {
      questionnaire: true,
      text: true,
      questionnaireMatching: true,
      textMatching: true,
    });
    const { service } = createService([user]);

    const [questionnaire, text] = await Promise.all([
      service.getBatchMatchingEligibility([21]),
      service.getBatchTextMatchingSignals([21]),
    ]);

    expect(questionnaire.get(21)).toBe(true);
    expect(text.has(21)).toBe(true);
  });

  it('preserves text Matching when questionnaire Matching consent is revoked', async () => {
    const user = makeUser(31, {
      questionnaire: true,
      text: true,
      questionnaireMatching: true,
      textMatching: true,
    });

    user.metadata.personalityMatchingQuestionnaireConsent.enabled = false;
    user.metadata.personalityMatchingQuestionnaireConsent.revokedAt = EPOCH;

    const { service } = createService([user]);

    const [questionnaire, text] = await Promise.all([
      service.getBatchMatchingEligibility([31]),
      service.getBatchTextMatchingSignals([31]),
    ]);

    expect(questionnaire.get(31)).toBe(false);
    expect(text.has(31)).toBe(true);
    expect(user.metadata.personalityMatchingTextConsent.enabled).toBe(true);
  });

  it('preserves questionnaire Matching when text Matching consent is revoked', async () => {
    const user = makeUser(41, {
      questionnaire: true,
      text: true,
      questionnaireMatching: true,
      textMatching: true,
    });

    user.metadata.personalityMatchingTextConsent.enabled = false;
    user.metadata.personalityMatchingTextConsent.revokedAt = EPOCH;

    const { service } = createService([user]);

    const [questionnaire, text] = await Promise.all([
      service.getBatchMatchingEligibility([41]),
      service.getBatchTextMatchingSignals([41]),
    ]);

    expect(questionnaire.get(41)).toBe(true);
    expect(text.has(41)).toBe(false);
    expect(user.metadata.personalityMatchingQuestionnaireConsent.enabled).toBe(true);
  });

  it('does not expose either Matching signal when neither independent consent is enabled', async () => {
    const user = makeUser(51, {
      questionnaire: true,
      text: true,
    });
    const { service } = createService([user]);

    const [questionnaire, text] = await Promise.all([
      service.getBatchMatchingEligibility([51]),
      service.getBatchTextMatchingSignals([51]),
    ]);

    expect(questionnaire.get(51)).toBe(false);
    expect(text.has(51)).toBe(false);
  });

  it('rejects text evidence from an old upstream consent epoch', async () => {
    const user = makeUser(61, {
      text: true,
      textMatching: true,
    });

    user.metadata.personalityTextAnalysis.latestAssessment.consentGrantedAt =
      '2026-12-22T10:00:00.000Z';

    const { service } = createService([user]);
    const result = await service.getBatchTextMatchingSignals([61]);

    expect(result.has(61)).toBe(false);
  });

  it('rejects questionnaire Matching when one stored OCEAN axis is missing', async () => {
    const user = makeUser(71, {
      questionnaire: true,
      questionnaireMatching: true,
    });
    const { service, personalityRows } = createService([user]);

    delete (personalityRows[0] as any).neuroticism;

    const result = await service.getBatchMatchingEligibility([71]);

    expect(result.get(71)).toBe(false);
  });
});
