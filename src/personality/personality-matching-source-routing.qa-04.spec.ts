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
  | 'combined_validated_sources';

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

const EPOCH = '2026-12-15T10:00:00.000Z';
const scores = (base: number) =>
  Object.fromEntries(AXES.map((axis, index) => [axis, base + index / 100]));
const textScores = (base: number) =>
  Object.fromEntries(
    AXES.map((axis, index) => [axis, { score: base + index / 100 }]),
  );

function makeUser(id: number, source: Source, options: {
  matchingConsent?: boolean;
  sourceConsent?: boolean;
  missingAxis?: boolean;
} = {}) {
  const questionnaire = {
    source: 'validated_questionnaire',
    status: 'validated',
    consentGrantedAt: EPOCH,
    validation: tierCValidation,
    scores: scores(0.31),
  };
  const text = {
    source: 'self_authored_profile_and_messages',
    status: 'validated',
    consentGrantedAt: EPOCH,
    validation: tierCValidation,
    scores: textScores(0.61),
  };
  const combined = {
    source: 'combined_validated_sources',
    status: 'validated',
    consentGrantedAt: EPOCH,
    validation: tierCValidation,
    scores: textScores(0.81),
  };

  if (options.missingAxis) {
    delete (text.scores as any).neuroticism;
    delete (combined.scores as any).neuroticism;
  }

  const metadata: any = {
    personalityMatchingConsent: {
      enabled: options.matchingConsent !== false,
      source,
      validationId: tierCValidation.validationId,
      grantedAt: EPOCH,
    },
  };

  if (source === 'validated_questionnaire' || source === 'combined_validated_sources') {
    metadata.personalityQuestionnaireConsent = {
      enabled: options.sourceConsent !== false,
      grantedAt: EPOCH,
    };
    metadata.personalityQuestionnaire = { latestAssessment: questionnaire };
  }

  if (source === 'self_authored_profile_and_messages' || source === 'combined_validated_sources') {
    metadata.personalityTextAnalysisConsent = {
      enabled: options.sourceConsent !== false,
      grantedAt: EPOCH,
    };
    metadata.personalityTextAnalysis = { latestAssessment: text };
  }

  if (source === 'combined_validated_sources') {
    metadata.personalityCombinedAssessment = { latestAssessment: combined };
  }

  return { id, status: 'active', isCompleted: true, metadata };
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
    findOne: jest.fn(async ({ where }: any) => personalityById.get(where.userId) ?? null),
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

describe('AI-004 Group 4 — Matching source routing', () => {
  it.each([
    ['text-only', 'self_authored_profile_and_messages', 0.61],
    ['questionnaire-only', 'validated_questionnaire', 0.31],
    ['two-source combined', 'combined_validated_sources', 0.81],
  ] as Array<[string, Source, number]>)(
    '%s: both users pass eligibility and analyzePersonality consumes the selected source scores',
    async (_label, source, expectedBase) => {
      const users = [makeUser(101, source), makeUser(102, source)];
      const { service } = createHarness(users);

      const eligibility = await service.getBatchMatchingEligibility([101, 102]);
      expect(eligibility.get(101)).toBe(true);
      expect(eligibility.get(102)).toBe(true);

      const result = await service.analyzePersonality(101);
      expect(result.matchingEligible).toBe(true);
      expect(result.calibrated).toBe(true);
      expect(result.oceanSource).toBe(source);
      expect(result.oceanStatus).toBe('matching_validated_tier_c');
      for (let index = 0; index < AXES.length; index += 1) {
        expect(result.ocean[AXES[index]]).toBeCloseTo(expectedBase + index / 100);
      }
    },
  );

  it.each([
    ['text-only', 'self_authored_profile_and_messages'],
    ['questionnaire-only', 'validated_questionnaire'],
    ['two-source combined', 'combined_validated_sources'],
  ] as Array<[string, Source]>)(
    '%s: source consent from an old/revoked epoch blocks Matching eligibility',
    async (_label, source) => {
      const user = makeUser(201, source);
      if (source !== 'validated_questionnaire') {
        user.metadata.personalityTextAnalysisConsent.grantedAt = '2026-12-14T10:00:00.000Z';
      } else {
        user.metadata.personalityQuestionnaireConsent.grantedAt = '2026-12-14T10:00:00.000Z';
      }
      const { service } = createHarness([user]);
      const result = await service.getBatchMatchingEligibility([201]);
      expect(result.get(201)).toBe(false);
    },
  );

  it.each([
    ['text-only', 'self_authored_profile_and_messages'],
    ['questionnaire-only', 'validated_questionnaire'],
    ['two-source combined', 'combined_validated_sources'],
  ] as Array<[string, Source]>)(
    '%s: independent Matching consent is mandatory',
    async (_label, source) => {
      const user = makeUser(301, source, { matchingConsent: false });
      const { service } = createHarness([user]);
      const result = await service.getBatchMatchingEligibility([301]);
      expect(result.get(301)).toBe(false);
    },
  );

  it('combined mode fails closed when one of the source assessments is absent', async () => {
    const user = makeUser(401, 'combined_validated_sources');
    delete user.metadata.personalityTextAnalysis;
    const { service } = createHarness([user]);
    const result = await service.getBatchMatchingEligibility([401]);
    expect(result.get(401)).toBe(false);
  });

  it('combined mode fails closed when the combined assessment is absent', async () => {
    const user = makeUser(402, 'combined_validated_sources');
    delete user.metadata.personalityCombinedAssessment;
    const { service } = createHarness([user]);
    const result = await service.getBatchMatchingEligibility([402]);
    expect(result.get(402)).toBe(false);
  });

  it('rejects a selected source with a missing OCEAN dimension', async () => {
    const user = makeUser(501, 'self_authored_profile_and_messages', { missingAxis: true });
    const { service } = createHarness([user]);
    const result = await service.getBatchMatchingEligibility([501]);
    expect(result.get(501)).toBe(false);
  });

  it('rejects the pair when only one member has valid source and Matching consent', async () => {
    const eligible = makeUser(601, 'self_authored_profile_and_messages');
    const ineligible = makeUser(602, 'self_authored_profile_and_messages', {
      matchingConsent: false,
    });
    const { service } = createHarness([eligible, ineligible]);
    const result = await service.getBatchMatchingEligibility([601, 602]);
    expect(result.get(601)).toBe(true);
    expect(result.get(602)).toBe(false);
  });

  it('does not treat the auxiliary comparison report as a combined Matching assessment', async () => {
    const user = makeUser(701, 'combined_validated_sources');
    delete user.metadata.personalityCombinedAssessment;
    user.metadata.personalityAuxiliaryComparison = {
      latestAssessment: {
        source: 'auxiliary_source_comparison',
        status: 'auxiliary_source_comparison',
        matchingEligible: false,
        calibrated: false,
      },
    };
    const { service } = createHarness([user]);
    const result = await service.getBatchMatchingEligibility([701]);
    expect(result.get(701)).toBe(false);
  });
});
