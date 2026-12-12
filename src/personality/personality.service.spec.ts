import { describe, expect, it, jest } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';
import { PersonalityService } from './personality.service';

const AXES = [
  'openness',
  'conscientiousness',
  'extraversion',
  'agreeableness',
  'neuroticism',
] as const;

const tierCValidation = {
  tier: 'C',
  status: 'validated',
  validationId: 'independent-study-2026-001',
  sourceVersion: 'source-version-2026-01',
  validatedDimensions: [...AXES],
  dimensionEvidence: Object.fromEntries(
    AXES.map((axis) => [
      axis,
      {
        reliabilityReportId: `${axis}-reliability-report`,
        benchmarkAgreementReportId: `${axis}-benchmark-report`,
        calibrationReportId: `${axis}-calibration-report`,
        fairnessReviewId: `${axis}-fairness-review`,
        independentEvaluationId: `${axis}-independent-evaluation`,
        matchingImpactReportId: `${axis}-matching-impact`,
      },
    ]),
  ),
};

const createService = () => {
  const personalityRepo = {
    find: jest.fn<(...args: any[]) => Promise<any[]>>().mockResolvedValue([]),
    findOne: jest.fn<(...args: any[]) => Promise<any>>(),
  };
  const userRepo: any = {
    findOne: jest.fn<(...args: any[]) => Promise<any>>(),
    find: jest.fn<(...args: any[]) => Promise<any[]>>(),
    save: jest.fn<(user: any) => Promise<any>>(async (user: any) => user),
  };
  const transactionManager = {
    getRepository: jest.fn(() => userRepo),
  };
  userRepo.manager = {
    transaction: jest.fn(async (operation: (manager: any) => Promise<any>) =>
      operation(transactionManager),
    ),
  };
  const messageQuery: any = {
    where: jest.fn(() => messageQuery),
    andWhere: jest.fn(() => messageQuery),
    orderBy: jest.fn(() => messageQuery),
    take: jest.fn(() => messageQuery),
    getMany: jest.fn(async () => []),
  };
  const messageRepo = {
    createQueryBuilder: jest.fn(() => messageQuery),
  };
  const llm = { ask: jest.fn<(...args: any[]) => Promise<string>>() };
  const eventEmitter = {
    emitAsync: jest.fn<(...args: any[]) => Promise<any[]>>().mockResolvedValue([]),
  };
  const service = new PersonalityService(
    personalityRepo as any,
    userRepo as any,
    messageRepo as any,
    {} as any,
    {} as any,
    {} as any,
    llm as any,
    eventEmitter as any,
  );
  return {
    service,
    personalityRepo,
    userRepo,
    messageRepo,
    messageQuery,
    llm,
    eventEmitter,
  };
};

describe('PersonalityService consent and OCEAN safeguards', () => {
  it('does not expose diagnostic personality similarity when either user is ineligible', async () => {
    const { service, userRepo, personalityRepo } = createService();
    userRepo.find.mockResolvedValue([
      { id: 31, metadata: {} },
      { id: 32, metadata: {} },
    ]);
    personalityRepo.find.mockResolvedValue([
      { userId: 31, openness: 0.2 },
      { userId: 32, openness: 0.8 },
    ]);

    const result = await service.debugMatch(31, 32);

    expect(result.eligible).toBe(false);
    expect(result.similarityScore).toBeNull();
    expect(personalityRepo.findOne).not.toHaveBeenCalled();
  });

  it('requires independent consent and tier-C validation for all five dimensions', async () => {
    const { service, userRepo, personalityRepo } = createService();
    const textScores = Object.fromEntries(AXES.map((axis) => [axis, { score: 0.6 }]));
    userRepo.find.mockResolvedValue([
      {
        id: 1,
        metadata: {
          personalityAssessment: {
            source: 'validated_questionnaire',
            status: 'validated',
            validation: tierCValidation,
          },
          personalityMatchingConsent: {
            enabled: true,
            source: 'validated_questionnaire',
            validationId: tierCValidation.validationId,
          },
        },
      },
      {
        id: 2,
        metadata: {
          personalityTextAnalysisConsent: { enabled: true },
          personalityTextAnalysis: {
            latestAssessment: {
              source: 'self_authored_profile_and_messages',
              status: 'text_estimate_uncalibrated',
              validation: tierCValidation,
              scores: textScores,
            },
          },
          personalityMatchingConsent: {
            enabled: true,
            source: 'self_authored_profile_and_messages',
            validationId: tierCValidation.validationId,
          },
        },
      },
      {
        id: 3,
        metadata: {
          personalityAssessment: {
            source: 'validated_questionnaire',
            status: 'validated',
            validation: tierCValidation,
            consentForMatching: true,
          },
        },
      },
      {
        id: 4,
        metadata: {
          personalityTextAnalysis: {
            latestAssessment: {
              source: 'self_authored_profile_and_messages',
              status: 'text_estimate_uncalibrated',
              matchingEligible: true,
              calibrated: true,
              scores: textScores,
            },
          },
          personalityMatchingConsent: {
            enabled: true,
            source: 'self_authored_profile_and_messages',
            validationId: tierCValidation.validationId,
          },
        },
      },
      {
        id: 5,
        metadata: {
          personalityAssessment: {
            source: 'validated_questionnaire',
            status: 'validated',
            validation: {
              ...tierCValidation,
              dimensionEvidence: {
                ...tierCValidation.dimensionEvidence,
                neuroticism: undefined,
              },
            },
          },
          personalityMatchingConsent: {
            enabled: true,
            source: 'validated_questionnaire',
            validationId: tierCValidation.validationId,
          },
        },
      },
    ]);
    personalityRepo.find.mockResolvedValue([
      {
        userId: 1,
        openness: 0.6,
        conscientiousness: 0.6,
        extraversion: 0.6,
        agreeableness: 0.6,
        neuroticism: 0.6,
      },
      {
        userId: 5,
        openness: 0.6,
        conscientiousness: 0.6,
        extraversion: 0.6,
        agreeableness: 0.6,
        neuroticism: 0.6,
      },
    ]);

    const result = await service.getBatchMatchingEligibility([1, 2, 3, 4, 5]);

    expect(result.get(1)).toBe(true);
    expect(result.get(2)).toBe(true);
    expect(result.get(3)).toBe(false);
    expect(result.get(4)).toBe(false);
    expect(result.get(5)).toBe(false);
    expect(result.has(6)).toBe(false);
  });

  it('invalidates an old Matching consent when the validation record version changes', async () => {
    const { service, userRepo, personalityRepo } = createService();
    const user = {
      id: 22,
      metadata: {
        personalityAssessment: {
          source: 'validated_questionnaire',
          status: 'validated',
          validation: {
            ...tierCValidation,
            validationId: 'independent-study-2026-002',
          },
        },
        personalityMatchingConsent: {
          enabled: true,
          source: 'validated_questionnaire',
          validationId: 'independent-study-2026-001',
        },
      },
    };
    userRepo.find.mockResolvedValue([user]);
    userRepo.findOne.mockResolvedValue(user);
    personalityRepo.find.mockResolvedValue([
      {
        userId: 22,
        openness: 0.6,
        conscientiousness: 0.6,
        extraversion: 0.6,
        agreeableness: 0.6,
        neuroticism: 0.6,
      },
    ]);
    personalityRepo.findOne.mockResolvedValue({
      userId: 22,
      openness: 0.6,
      conscientiousness: 0.6,
      extraversion: 0.6,
      agreeableness: 0.6,
      neuroticism: 0.6,
    });

    const eligibility = await service.getBatchMatchingEligibility([22]);
    const consent = await service.getPersonalityMatchingConsent(22);

    expect(eligibility.get(22)).toBe(false);
    expect(consent.enabled).toBe(false);
    expect(consent.eligibleSources).toContain('validated_questionnaire');
  });

  it('does not permit a text estimate into Matching without tier-C validation', async () => {
    const { service, userRepo, eventEmitter } = createService();
    userRepo.findOne.mockResolvedValue({
      id: 20,
      metadata: {
        personalityTextAnalysis: {
          latestAssessment: {
            source: 'self_authored_profile_and_messages',
            status: 'text_estimate_uncalibrated',
            matchingEligible: false,
            calibrated: false,
          },
        },
      },
    });

    await expect(
      service.setPersonalityMatchingConsent(
        20,
        true,
        'self_authored_profile_and_messages',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(userRepo.save).not.toHaveBeenCalled();
    expect(eventEmitter.emitAsync).not.toHaveBeenCalled();
  });

  it('stores independent Matching consent and emits a feature-refresh event', async () => {
    const { service, userRepo, personalityRepo, eventEmitter } = createService();
    userRepo.findOne.mockResolvedValue({
      id: 21,
      metadata: {
        personalityAssessment: {
          source: 'validated_questionnaire',
          status: 'validated',
          validation: tierCValidation,
        },
      },
    });

    personalityRepo.findOne.mockResolvedValue({
      userId: 21,
      openness: 0.6,
      conscientiousness: 0.6,
      extraversion: 0.6,
      agreeableness: 0.6,
      neuroticism: 0.6,
    });

    const result = await service.setPersonalityMatchingConsent(
      21,
      true,
      'validated_questionnaire',
    );

    expect(userRepo.save).toHaveBeenCalled();
    expect(result.enabled).toBe(true);
    expect(result.source).toBe('validated_questionnaire');
    expect(eventEmitter.emitAsync).toHaveBeenCalledWith(
      'personality.matching-consent.changed',
      { userId: 21 },
    );
  });

  it('revokes text-analysis consent and deletes the stored text estimate without deleting unrelated metadata', async () => {
    const { service, userRepo } = createService();
    const user = {
      id: 9,
      metadata: {
        onboardingComplete: true,
        personalityTextAnalysis: {
          latestAssessment: { status: 'text_estimate_uncalibrated' },
        },
        personalityTextAnalysisConsent: {
          enabled: true,
          policyVersion: 'ocean-text-v1',
          grantedAt: '2026-11-01T00:00:00.000Z',
        },
        personalityMatchingConsent: {
          enabled: true,
          source: 'self_authored_profile_and_messages',
        },
      },
    };
    userRepo.findOne.mockResolvedValue(user);

    const result = await service.setTextAnalysisConsent(9, false);

    expect(result.enabled).toBe(false);
    expect(result.revokedAt).toBeTruthy();
    expect(user.metadata.onboardingComplete).toBe(true);
    expect(user.metadata.personalityTextAnalysis).toBeUndefined();
    expect(user.metadata.personalityTextAnalysisConsent.enabled).toBe(false);
    expect(user.metadata.personalityMatchingConsent.enabled).toBe(false);
    expect(userRepo.save).toHaveBeenCalledWith(user);
  });

  it('revokes text-source Matching consent when a new text assessment replaces the validated record', async () => {
    const { service, userRepo, eventEmitter } = createService();
    const user = {
      id: 25,
      metadata: {
        personalityTextAnalysisConsent: { enabled: true },
        personalityMatchingConsent: {
          enabled: true,
          source: 'self_authored_profile_and_messages',
          validationId: 'independent-study-2026-001',
        },
      },
    };
    userRepo.findOne.mockResolvedValue(user);

    await (service as any).saveTextAssessment(25, {
      status: 'text_estimate_uncalibrated',
      source: 'self_authored_profile_and_messages',
    });

    expect(user.metadata.personalityMatchingConsent.enabled).toBe(false);
    expect(user.metadata.personalityMatchingConsent.source).toBeNull();
    expect(eventEmitter.emitAsync).toHaveBeenCalledWith(
      'personality.matching-consent.changed',
      { userId: 25 },
    );
  });

  it('does not persist a text assessment if consent was revoked while analysis was in flight', async () => {
    const { service, userRepo } = createService();
    userRepo.findOne.mockResolvedValue({
      id: 26,
      metadata: {
        personalityTextAnalysisConsent: { enabled: false },
      },
    });

    await expect(
      (service as any).saveTextAssessment(26, {
        status: 'text_estimate_uncalibrated',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(userRepo.save).not.toHaveBeenCalled();
  });

  it('does not call the language model when explicit text consent is absent', async () => {
    const { service, userRepo, messageRepo, llm } = createService();
    userRepo.findOne.mockResolvedValue({
      id: 10,
      aboutme: 'متن معرفی کاربر',
      metadata: {
        personalityTextAnalysisConsent: {
          enabled: false,
          policyVersion: 'ocean-text-v1',
        },
      },
    });

    await expect(service.analyzeTextPersonality(10)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(messageRepo.createQueryBuilder).not.toHaveBeenCalled();
    expect(llm.ask).not.toHaveBeenCalled();
  });

  it('returns a stored text estimate only while text consent remains enabled', async () => {
    const { service, userRepo } = createService();
    const assessment = {
      status: 'text_estimate_uncalibrated',
      matchingEligible: false,
      scores: { openness: { score: 0.6, confidence: 0.3, evidence: ['شاهد واقعی'] } },
    };

    userRepo.findOne.mockResolvedValueOnce({
      id: 12,
      metadata: {
        personalityTextAnalysisConsent: { enabled: true },
        personalityTextAnalysis: { latestAssessment: assessment },
      },
    });
    await expect(service.getTextPersonalityEstimate(12)).resolves.toEqual({
      enabled: true,
      assessment,
    });

    userRepo.findOne.mockResolvedValueOnce({
      id: 12,
      metadata: {
        personalityTextAnalysisConsent: { enabled: false },
        personalityTextAnalysis: { latestAssessment: assessment },
      },
    });
    await expect(service.getTextPersonalityEstimate(12)).resolves.toEqual({
      enabled: false,
      assessment: null,
    });
  });

  it('rejects invented evidence quotes and never marks a new text estimate matching-eligible', async () => {
    const { service, userRepo, llm } = createService();
    const quote = 'این یک شاهد واقعی برای آزمایش است';
    const user = {
      id: 11,
      aboutme: `${quote} ${'متن معرفی تکمیلی برای رسیدن به حداقل طول لازم. '.repeat(7)}`,
      hobbies_self: [],
      values_self: [],
      metadata: {
        personalityTextAnalysisConsent: {
          enabled: true,
          policyVersion: 'ocean-text-v1',
        },
      },
    };
    userRepo.findOne.mockResolvedValue(user);
    llm.ask.mockResolvedValue(
      JSON.stringify({
        scores: {
          openness: { score: 0.8, confidence: 0.9, evidence: [quote] },
          conscientiousness: {
            score: 0.7,
            confidence: 0.9,
            evidence: ['این نقل قول ساختگی است و در ورودی وجود ندارد'],
          },
        },
        limitations: [],
      }),
    );

    const result = await service.analyzeTextPersonality(11);

    expect(result.matchingEligible).toBe(false);
    expect(result.calibrated).toBe(false);
    expect((result.scores as Record<string, any>).openness).not.toBeNull();
    expect((result.scores as Record<string, any>).openness.confidence).toBeLessThanOrEqual(0.5);
    expect((result.scores as Record<string, any>).conscientiousness).toBeNull();
  });
});
