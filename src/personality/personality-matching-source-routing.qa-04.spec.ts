import { describe, expect, it, jest } from '@jest/globals';
import { PersonalityService } from './personality.service';

const AXES = [
  'openness',
  'conscientiousness',
  'extraversion',
  'agreeableness',
  'neuroticism',
] as const;

type Source =
  | 'validated_questionnaire'
  | 'self_authored_profile_and_messages'
  | 'both';

const QUESTIONNAIRE_SOURCE = 'validated_questionnaire';
const TEXT_SOURCE = 'self_authored_profile_and_messages';
const COMBINED_SOURCE = 'combined_validated_sources';

const MATCHING_POLICY = 'personality-matching-v1';
const TEXT_POLICY = 'ocean-text-v2-assistant-user-prompts';
const EPOCH = '2026-12-15T10:00:00.000Z';

const tierCValidation = {
  tier: 'C',
  status: 'validated',
  validationId: 'group4-fixture-validation',
  sourceVersion: 'group4-fixture-v1',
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
        matchingImpactReportId: `${axis}-matching-impact`,
      },
    ]),
  ),
};

const scores = (base: number) =>
  Object.fromEntries(AXES.map((axis, index) => [axis, base + index / 100]));

const textScores = (base: number) =>
  Object.fromEntries(
    AXES.map((axis, index) => [
      axis,
      {
        score: base + index / 100,
        confidence: 0.4,
        confidenceCalibration: 'uncalibrated',
        evidenceRecords: [
          { sourceId: `qa:${axis}`, quote: 'self-authored evidence' },
        ],
      },
    ]),
  );

function makeUser(
  id: number,
  source: Source,
  options: {
    questionnaireMatchingConsent?: boolean;
    textMatchingConsent?: boolean;
    sourceConsent?: boolean;
    missingTextAxes?: boolean;
  } = {},
) {
  const questionnaire = {
    source: QUESTIONNAIRE_SOURCE,
    status: 'validated',
    consentGrantedAt: EPOCH,
    validation: tierCValidation,
    scores: scores(0.31),
  };

  const text = {
    source: 'self_authored_profile_messages_and_assistant_prompts',
    sourceVersion: 'text-evidence-v2',
    policyVersion: TEXT_POLICY,
    status: 'text_estimate_uncalibrated',
    matchingEligible: false,
    calibrated: false,
    consentGrantedAt: EPOCH,
    scores: textScores(0.61),
  };

  const combined = {
    source: COMBINED_SOURCE,
    status: 'validated',
    consentGrantedAt: EPOCH,
    validation: tierCValidation,
    scores: textScores(0.81),
  };

  if (options.missingTextAxes) {
    delete (text.scores as any).openness;
    delete (text.scores as any).conscientiousness;
    delete (text.scores as any).extraversion;
  }

  const metadata: any = {};

  const hasQuestionnaire =
    source === QUESTIONNAIRE_SOURCE || source === 'both';
  const hasText = source === TEXT_SOURCE || source === 'both';

  if (hasQuestionnaire) {
    metadata.personalityQuestionnaireConsent = {
      enabled: options.sourceConsent !== false,
      grantedAt: EPOCH,
    };

    metadata.personalityQuestionnaire = {
      latestAssessment: questionnaire,
    };

    metadata.personalityMatchingQuestionnaireConsent = {
      enabled: options.questionnaireMatchingConsent !== false,
      policyVersion: MATCHING_POLICY,
      validationId: tierCValidation.validationId,
      grantedAt: EPOCH,
    };
  }

  if (hasText) {
    metadata.personalityTextAnalysisConsent = {
      enabled: options.sourceConsent !== false,
      policyVersion: TEXT_POLICY,
      sources: ['profile', 'messages', 'assistant_prompts'],
      grantedAt: EPOCH,
    };

    metadata.personalityTextAnalysis = {
      latestAssessment: text,
    };

    metadata.personalityMatchingTextConsent = {
      enabled: options.textMatchingConsent !== false,
      policyVersion: MATCHING_POLICY,
      textConsentGrantedAt: EPOCH,
      grantedAt: EPOCH,
    };
  }

  if (source === 'both') {
    metadata.personalityCombinedAssessment = {
      latestAssessment: combined,
    };
  }

  return {
    id,
    status: 'active',
    isCompleted: true,
    metadata,
  };
}

function createHarness(users: any[]) {
  const userById = new Map(users.map((user) => [user.id, user]));

  const personalityById = new Map(
    users.map((user) => [
      user.id,
      {
        userId: user.id,
        ...scores(0.31),
      },
    ]),
  );

  const personalityRepo = {
    find: jest.fn(async () => [...personalityById.values()]),
    findOne: jest.fn(
      async ({ where }: any) => personalityById.get(where.userId) ?? null,
    ),
  };

  const userRepo = {
    find: jest.fn(async () => users),
    findOne: jest.fn(async ({ where }: any) => userById.get(where.id) ?? null),
  };

  const messageRepo = { createQueryBuilder: jest.fn() };
  const aiClient = {};
  const llm = {};
  const weightService = { getWeight: jest.fn(async () => 1) };

  const service = new PersonalityService(
    personalityRepo as any,
    userRepo as any,
    messageRepo as any,
    aiClient as any,
    weightService as any,
    {} as any,
    llm as any,
  );

  return { service, personalityRepo, userRepo, personalityById };
}

describe('AI-004 Group 4 — Independent Matching source routing', () => {
  it('questionnaire-only: Tier-C questionnaire is eligible and selected', async () => {
    const users = [
      makeUser(101, QUESTIONNAIRE_SOURCE),
      makeUser(102, QUESTIONNAIRE_SOURCE),
    ];

    const { service } = createHarness(users);

    const eligibility = await service.getBatchMatchingEligibility([101, 102]);

    expect(eligibility.get(101)).toBe(true);
    expect(eligibility.get(102)).toBe(true);

    const result = await service.analyzePersonality(101);

    expect(result.matchingEligible).toBe(true);
    expect(result.calibrated).toBe(true);
    expect(result.oceanSource).toBe(QUESTIONNAIRE_SOURCE);
    expect(result.oceanStatus).toBe('matching_validated_tier_c');

    for (let index = 0; index < AXES.length; index += 1) {
      expect(result.ocean[AXES[index]]).toBeCloseTo(0.31 + index / 100);
    }
  });

  it('text-only: independent text Matching consent enables an uncalibrated signal', async () => {
    const users = [
      makeUser(111, TEXT_SOURCE),
      makeUser(112, TEXT_SOURCE),
    ];

    const { service } = createHarness(users);

    const questionnaireEligibility =
      await service.getBatchMatchingEligibility([111, 112]);

    expect(questionnaireEligibility.get(111)).toBe(false);
    expect(questionnaireEligibility.get(112)).toBe(false);

    const textSignals = await service.getBatchTextMatchingSignals([111, 112]);

    expect(textSignals.has(111)).toBe(true);
    expect(textSignals.has(112)).toBe(true);

    const result = await service.analyzePersonality(111);

    expect(result.matchingEligible).toBe(true);
    expect(result.calibrated).toBe(false);
    expect(result.oceanSource).toBe(TEXT_SOURCE);
    expect(result.oceanStatus).toBe('text_estimate_uncalibrated');

    for (let index = 0; index < AXES.length; index += 1) {
      expect(result.ocean[AXES[index]]).toBeCloseTo(0.61 + index / 100);
    }
  });

  it('both sources: questionnaire has priority while text remains independently eligible', async () => {
    const user = makeUser(121, 'both');
    const { service } = createHarness([user]);

    const questionnaireEligibility =
      await service.getBatchMatchingEligibility([121]);
    const textSignals = await service.getBatchTextMatchingSignals([121]);

    expect(questionnaireEligibility.get(121)).toBe(true);
    expect(textSignals.has(121)).toBe(true);

    const result = await service.analyzePersonality(121);

    expect(result.matchingEligible).toBe(true);
    expect(result.calibrated).toBe(true);
    expect(result.oceanSource).toBe(QUESTIONNAIRE_SOURCE);

    for (let index = 0; index < AXES.length; index += 1) {
      expect(result.ocean[AXES[index]]).toBeCloseTo(0.31 + index / 100);
    }
  });

  it('text evidence from an old upstream consent epoch is rejected without invalidating questionnaire', async () => {
    const user = makeUser(201, 'both');

    user.metadata.personalityTextAnalysisConsent.grantedAt =
      '2026-12-14T10:00:00.000Z';

    const { service } = createHarness([user]);

    const questionnaireEligibility =
      await service.getBatchMatchingEligibility([201]);
    const textSignals = await service.getBatchTextMatchingSignals([201]);

    expect(questionnaireEligibility.get(201)).toBe(true);
    expect(textSignals.has(201)).toBe(false);
  });

  it('questionnaire evidence from an old upstream consent epoch is rejected without invalidating text', async () => {
    const user = makeUser(202, 'both');

    user.metadata.personalityQuestionnaireConsent.grantedAt =
      '2026-12-14T10:00:00.000Z';

    const { service } = createHarness([user]);

    const questionnaireEligibility =
      await service.getBatchMatchingEligibility([202]);
    const textSignals = await service.getBatchTextMatchingSignals([202]);

    expect(questionnaireEligibility.get(202)).toBe(false);
    expect(textSignals.has(202)).toBe(true);
  });

  it('questionnaire Matching consent is independently mandatory', async () => {
    const user = makeUser(301, 'both', {
      questionnaireMatchingConsent: false,
    });

    const { service } = createHarness([user]);

    const questionnaireEligibility =
      await service.getBatchMatchingEligibility([301]);
    const textSignals = await service.getBatchTextMatchingSignals([301]);

    expect(questionnaireEligibility.get(301)).toBe(false);
    expect(textSignals.has(301)).toBe(true);

    const result = await service.analyzePersonality(301);

    expect(result.matchingEligible).toBe(true);
    expect(result.calibrated).toBe(false);
    expect(result.oceanSource).toBe(TEXT_SOURCE);
  });

  it('text Matching consent is independently mandatory', async () => {
    const user = makeUser(302, 'both', {
      textMatchingConsent: false,
    });

    const { service } = createHarness([user]);

    const questionnaireEligibility =
      await service.getBatchMatchingEligibility([302]);
    const textSignals = await service.getBatchTextMatchingSignals([302]);

    expect(questionnaireEligibility.get(302)).toBe(true);
    expect(textSignals.has(302)).toBe(false);

    const result = await service.analyzePersonality(302);

    expect(result.matchingEligible).toBe(true);
    expect(result.calibrated).toBe(true);
    expect(result.oceanSource).toBe(QUESTIONNAIRE_SOURCE);
  });

  it('neither Matching consent enabled means neither source is eligible', async () => {
    const user = makeUser(303, 'both', {
      questionnaireMatchingConsent: false,
      textMatchingConsent: false,
    });

    const { service } = createHarness([user]);

    const questionnaireEligibility =
      await service.getBatchMatchingEligibility([303]);
    const textSignals = await service.getBatchTextMatchingSignals([303]);

    expect(questionnaireEligibility.get(303)).toBe(false);
    expect(textSignals.has(303)).toBe(false);

    const result = await service.analyzePersonality(303);

    expect(result.matchingEligible).toBe(false);
    expect(result.calibrated).toBe(false);
  });

  it('missing text assessment does not invalidate independently eligible questionnaire', async () => {
    const user = makeUser(401, 'both');
    delete user.metadata.personalityTextAnalysis;

    const { service } = createHarness([user]);

    const questionnaireEligibility =
      await service.getBatchMatchingEligibility([401]);
    const textSignals = await service.getBatchTextMatchingSignals([401]);

    expect(questionnaireEligibility.get(401)).toBe(true);
    expect(textSignals.has(401)).toBe(false);
  });

  it('missing internal combined assessment does not invalidate either independent source', async () => {
    const user = makeUser(402, 'both');
    delete user.metadata.personalityCombinedAssessment;

    const { service } = createHarness([user]);

    const questionnaireEligibility =
      await service.getBatchMatchingEligibility([402]);
    const textSignals = await service.getBatchTextMatchingSignals([402]);

    expect(questionnaireEligibility.get(402)).toBe(true);
    expect(textSignals.has(402)).toBe(true);

    const result = await service.analyzePersonality(402);

    expect(result.matchingEligible).toBe(true);
    expect(result.calibrated).toBe(true);
    expect(result.oceanSource).toBe(QUESTIONNAIRE_SOURCE);
  });

  it('rejects text Matching when fewer than three dimensions have evidence', async () => {
    const user = makeUser(501, TEXT_SOURCE, {
      missingTextAxes: true,
    });

    const { service } = createHarness([user]);

    const textSignals = await service.getBatchTextMatchingSignals([501]);

    expect(textSignals.has(501)).toBe(false);

    const result = await service.analyzePersonality(501);

    expect(result.matchingEligible).toBe(false);
    expect(result.calibrated).toBe(false);
  });

  it('rejects the pair member whose questionnaire Matching consent is disabled', async () => {
    const eligible = makeUser(601, QUESTIONNAIRE_SOURCE);
    const ineligible = makeUser(602, QUESTIONNAIRE_SOURCE, {
      questionnaireMatchingConsent: false,
    });

    const { service } = createHarness([eligible, ineligible]);

    const result = await service.getBatchMatchingEligibility([601, 602]);

    expect(result.get(601)).toBe(true);
    expect(result.get(602)).toBe(false);
  });

  it('auxiliary comparison report does not create questionnaire Matching eligibility', async () => {
    const user = makeUser(701, TEXT_SOURCE);

    user.metadata.personalityAuxiliaryComparison = {
      latestAssessment: {
        source: 'auxiliary_source_comparison',
        status: 'auxiliary_source_comparison',
        matchingEligible: false,
        calibrated: false,
      },
    };

    const { service } = createHarness([user]);

    const questionnaireEligibility =
      await service.getBatchMatchingEligibility([701]);
    const textSignals = await service.getBatchTextMatchingSignals([701]);

    expect(questionnaireEligibility.get(701)).toBe(false);
    expect(textSignals.has(701)).toBe(true);
  });
});
