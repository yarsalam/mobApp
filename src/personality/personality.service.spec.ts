import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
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
    upsert: jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({}),
  };
  const userRepo: any = {
    findOne: jest.fn<(...args: any[]) => Promise<any>>(),
    find: jest.fn<(...args: any[]) => Promise<any[]>>(),
    save: jest.fn<(user: any) => Promise<any>>(async (user: any) => user),
  };
  const transactionManager = {
    getRepository: jest.fn((entity: any) =>
      entity?.name === 'Personality' ? personalityRepo : userRepo,
    ),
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
  const llm = { askStrict: jest.fn<(...args: any[]) => Promise<string>>() };
  const aiClient = {
    analyzeSentiment: jest
      .fn<(...args: any[]) => Promise<any>>()
      .mockResolvedValue([{ label: 'positive' }]),
    analyzeEmotion: jest
      .fn<(...args: any[]) => Promise<any>>()
      .mockResolvedValue([{ label: 'joy' }]),
  };
  const eventEmitter = {
    emitAsync: jest.fn<(...args: any[]) => Promise<any[]>>().mockResolvedValue([]),
  };
  const evidenceService = {
    collect: jest.fn<(...args: any[]) => Promise<any[]>>().mockResolvedValue([]),
  };
  const service = new PersonalityService(
    personalityRepo as any,
    userRepo as any,
    messageRepo as any,
    aiClient as any,
    {} as any,
    {} as any,
    llm as any,
    eventEmitter as any,
    evidenceService as any,
  );
  return {
    service,
    personalityRepo,
    userRepo,
    messageRepo,
    messageQuery,
    aiClient,
    llm,
    eventEmitter,
    evidenceService,
  };
};

describe('PersonalityService consent and OCEAN safeguards', () => {
  it('shows the questionnaire Matching checkbox for a complete current BFI-29 FA assessment without auto-granting consent', async () => {
    const { service, userRepo, personalityRepo } = createService();
    const grantedAt = '2026-12-25T10:00:00.000Z';
    const user: any = {
      id: 73,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityQuestionnaireConsent: {
          enabled: true,
          grantedAt,
        },
        personalityQuestionnaire: {
          latestAssessment: {
            instrumentId: 'bfi-29-fa',
            instrumentVersion: 'bfi29-fa-minaei-hassani-1401-v1',
            itemSetStatus: 'source_matched_item_set',
            source: 'bfi-29-fa',
            status: 'auxiliary_only_unvalidated',
            consentGrantedAt: grantedAt,
            assessedAt: '2026-12-25T10:05:00.000Z',
            scores: Object.fromEntries(AXES.map((axis) => [axis, 3])),
            matchingEligible: false,
            calibrated: false,
          },
        },
      },
    };
    userRepo.findOne.mockResolvedValue(user);
    userRepo.find.mockResolvedValue([user]);
    personalityRepo.find.mockResolvedValue([]);

    const beforeOptIn = await service.getPersonalityMatchingConsent(73);
    expect(beforeOptIn.visible).toBe(true);
    expect(beforeOptIn.questionnaire).toMatchObject({
      eligible: true,
      enabled: false,
    });

    const afterOptIn = await service.setPersonalityMatchingConsent(
      73,
      true,
      'validated_questionnaire',
    );
    expect(afterOptIn.questionnaire).toMatchObject({
      eligible: true,
      enabled: true,
    });
    expect(
      user.metadata.personalityMatchingQuestionnaireConsent.assessmentRef,
    ).toContain('bfi29-fa:');
    expect(
      user.metadata.personalityMatchingQuestionnaireConsent.validationId,
    ).toBeUndefined();

    const eligibility = await service.getBatchMatchingEligibility([73]);
    expect(eligibility.get(73)).toBe(true);
  });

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
        status: 'active',
        isCompleted: true,
        metadata: {
          personalityAssessment: {
            source: 'validated_questionnaire',
            status: 'validated',
            consentGrantedAt: '2026-12-01T00:00:00.000Z',
            validation: tierCValidation,
          },
          personalityQuestionnaireConsent: {
            enabled: true,
            grantedAt: '2026-12-01T00:00:00.000Z',
          },
          personalityMatchingQuestionnaireConsent:{
            enabled: true,
            policyVersion: 'personality-matching-v1',
						grantedAt: '2026-12-01T00:00:00.000Z',
            validationId: tierCValidation.validationId,
          },
        },
      },
      {
        id: 2,
        status: 'active',
        isCompleted: true,
        metadata: {
          personalityTextAnalysisConsent: {
            enabled: true,
            policyVersion: 'ocean-text-v2-assistant-user-prompts',
            sources: ['profile', 'messages'],
            grantedAt: '2026-12-01T00:00:00.000Z',
          },
          personalityTextAnalysis: {
            latestAssessment: {
              source: 'self_authored_profile_messages_and_assistant_prompts',
              sourceVersion: 'text-evidence-v2',
              status: 'validated',
              consentGrantedAt: '2026-12-01T00:00:00.000Z',
              validation: tierCValidation,
              scores: textScores,
            },
          },
          personalityMatchingTextConsent:{
            enabled: true,
            policyVersion: 'personality-matching-v1',
            textConsentGrantedAt: '2026-12-01T00:00:00.000Z',
          },
        },
      },
      {
        id: 3,
        status: 'active',
        isCompleted: true,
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
        status: 'active',
        isCompleted: true,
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
          personalityMatchingTextConsent:{
            enabled: true,
          },
        },
      },
      {
        id: 5,
        status: 'active',
        isCompleted: true,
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
          personalityMatchingQuestionnaireConsent:{
            enabled: true,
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
    expect(result.get(2)).toBe(false);
    expect(result.get(3)).toBe(false);
    expect(result.get(4)).toBe(false);
    expect(result.get(5)).toBe(false);
    expect(result.has(6)).toBe(false);
  });

  it('exposes an uncalibrated text signal only when both consent epochs match', async () => {
    const { service, userRepo } = createService();
    const evidence = [{ quote: 'explicit self-authored evidence' }];
    const user = {
      id: 61,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityMatchingTextConsent:{
          enabled: true,
          policyVersion: 'personality-matching-v1',
          grantedAt: '2026-12-23T10:01:00.000Z',
          textConsentGrantedAt: '2026-12-23T10:00:00.000Z',
        },
        personalityTextAnalysisConsent: {
          enabled: true,
          policyVersion: 'ocean-text-v2-assistant-user-prompts',
          sources: ['profile', 'messages'],
          grantedAt: '2026-12-23T10:00:00.000Z',
        },
        personalityTextAnalysis: {
          latestAssessment: {
            status: 'text_estimate_uncalibrated',
            source: 'self_authored_profile_messages_and_assistant_prompts',
            sourceVersion: 'text-evidence-v2',
            policyVersion: 'ocean-text-v2-assistant-user-prompts',
            matchingEligible: false,
            calibrated: false,
            consentGrantedAt: '2026-12-23T10:00:00.000Z',
            scores: {
              openness: {
                score: 0.7,
                evidenceRecords: evidence,
                confidenceCalibration: 'uncalibrated',
              },
              conscientiousness: {
                score: 0.6,
                evidenceRecords: evidence,
                confidenceCalibration: 'uncalibrated',
              },
              extraversion: {
                score: 0.5,
                evidenceRecords: evidence,
                confidenceCalibration: 'uncalibrated',
              },
              agreeableness: null,
              neuroticism: null,
            },
          },
        },
      },
    };
    userRepo.find.mockResolvedValue([user]);

    const eligible = await service.getBatchTextMatchingSignals([61]);
    expect(eligible.get(61)).toEqual({
      scores: {
        openness: 0.7,
        conscientiousness: 0.6,
        extraversion: 0.5,
      },
      consentEpoch: '2026-12-23T10:00:00.000Z',
    });

    user.metadata.personalityTextAnalysisConsent.grantedAt =
      '2026-12-23T10:02:00.000Z';
    expect(await service.getBatchTextMatchingSignals([61])).toEqual(new Map());
  });

  it('allows independent Matching consent for a current uncalibrated text estimate without granting Tier-C eligibility', async () => {
    const { service, userRepo, eventEmitter } = createService();
    const evidenceRecords = [{ quote: 'explicit self-authored evidence' }];
    const user = {
      id: 62,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityMatchingTextConsent: undefined as
          | {
              enabled: boolean;
              policyVersion: string;
              grantedAt: string;
              textConsentGrantedAt: string;
            }
          | undefined,
        personalityTextAnalysisConsent: {
          enabled: true,
          policyVersion: 'ocean-text-v2-assistant-user-prompts',
          sources: ['profile', 'messages'],
          grantedAt: '2026-12-23T10:00:00.000Z',
        },
        personalityTextAnalysis: {
          latestAssessment: {
            status: 'text_estimate_uncalibrated',
            source: 'self_authored_profile_messages_and_assistant_prompts',
            sourceVersion: 'text-evidence-v2',
            policyVersion: 'ocean-text-v2-assistant-user-prompts',
            matchingEligible: false,
            calibrated: false,
            consentGrantedAt: '2026-12-23T10:00:00.000Z',
            scores: {
              openness: { score: 0.7, evidenceRecords, confidenceCalibration: 'uncalibrated' },
              conscientiousness: { score: 0.6, evidenceRecords, confidenceCalibration: 'uncalibrated' },
              extraversion: { score: 0.5, evidenceRecords, confidenceCalibration: 'uncalibrated' },
            },
          },
        },
      },
    };
    userRepo.findOne.mockResolvedValue(user);
    userRepo.find.mockResolvedValue([user]);

    const result = await service.setPersonalityMatchingConsent(
      62,
      true,
      'self_authored_profile_and_messages',
    );

    expect(result.text.enabled).toBe(true);
    expect(result.text.eligible).toBe(true);
    expect(user.metadata.personalityMatchingTextConsent!.textConsentGrantedAt).toBe(
      '2026-12-23T10:00:00.000Z',
    );
    expect(eventEmitter.emitAsync).toHaveBeenCalledWith(
      'personality.matching-consent.changed',
      { userId: 62 },
    );
    expect((await service.getBatchMatchingEligibility([62])).get(62)).toBe(false);
  });

  it('invalidates an old Matching consent when the validation record version changes', async () => {
    const { service, userRepo, personalityRepo } = createService();
    const user = {
      id: 22,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityAssessment: {
          source: 'validated_questionnaire',
          status: 'validated',
          consentGrantedAt: '2026-12-01T00:00:00.000Z',
          validation: {
            ...tierCValidation,
            validationId: 'independent-study-2026-002',
          },
        },
        personalityQuestionnaireConsent: {
          enabled: true,
          grantedAt: '2026-12-01T00:00:00.000Z',
        },
        personalityMatchingQuestionnaireConsent:{
          enabled: true,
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
    expect(consent.questionnaire.enabled).toBe(false);
    expect(consent.questionnaire.eligible).toBe(true);
  });

  it('does not permit a text estimate into Matching without current independent text consent and sufficient evidence', async () => {
    const { service, userRepo, eventEmitter } = createService();
    userRepo.findOne.mockResolvedValue({
      id: 20,
      status: 'active',
      isCompleted: true,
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
        'self_authored_profile_and_messages' as any,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(userRepo.save).not.toHaveBeenCalled();
    expect(eventEmitter.emitAsync).not.toHaveBeenCalled();
  });

  it('stores independent Matching consent and emits a feature-refresh event', async () => {
    const { service, userRepo, personalityRepo, eventEmitter } = createService();
    userRepo.findOne.mockResolvedValue({
      id: 21,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityAssessment: {
          source: 'validated_questionnaire',
          status: 'validated',
          consentGrantedAt: '2026-12-01T00:00:00.000Z',
          validation: tierCValidation,
        },
        personalityQuestionnaireConsent: {
          enabled: true,
          grantedAt: '2026-12-01T00:00:00.000Z',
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
    expect(result.questionnaire.enabled).toBe(true);
    expect(result.questionnaire.eligible).toBe(true);
    expect(eventEmitter.emitAsync).toHaveBeenCalledWith(
      'personality.matching-consent.changed',
      { userId: 21 },
    );
  });

  it('revokes text-analysis consent while preserving the stored assessment and unrelated metadata', async () => {
    const { service, userRepo } = createService();
    const assessment = { latestAssessment: { status: 'text_estimate_uncalibrated' } };
    const user = {
      id: 9,
      status: 'active',
      isCompleted: true,
      metadata: {
        onboardingComplete: true,
        personalityQuestionnaireConsent: {
          enabled: true,
          grantedAt: '2026-10-15T00:00:00.000Z',
        },
        personalityTextAnalysis: assessment,
        personalityTextAnalysisConsent: {
          enabled: true,
          policyVersion: 'ocean-text-v1',
          sources: ['profile', 'messages'],
          grantedAt: '2026-11-01T00:00:00.000Z',
        },
        personalityMatchingTextConsent:{
          enabled: true,
        },
      },
    };
    userRepo.findOne.mockResolvedValue(user);

    const result = await service.setTextAnalysisConsent(9, false);

    expect(result.enabled).toBe(false);
    expect(result.revokedAt).toBeTruthy();
    expect(user.metadata.onboardingComplete).toBe(true);
    expect(user.metadata.personalityTextAnalysis).toEqual(assessment);
    expect(user.metadata.personalityTextAnalysisConsent).toMatchObject({
      enabled: false,
      sources: ['messages', 'profile'],
      grantedAt: '2026-11-01T00:00:00.000Z',
    });
    expect(user.metadata.personalityQuestionnaireConsent).toEqual({
      enabled: true,
      grantedAt: '2026-10-15T00:00:00.000Z',
    });
    expect(user.metadata.personalityMatchingTextConsent.enabled).toBe(false);
    expect(userRepo.save).toHaveBeenCalledWith(user);
  });

  it('stores and revokes Matching consent independently without changing text consent or assessment', async () => {
    const { service, userRepo, personalityRepo } = createService();
    const questionnaireEpoch = '2026-12-10T10:00:00.000Z';
    const user: {
      id: number;
      status: string;
      isCompleted: boolean;
      metadata: Record<string, any>;
    } = {
      id: 31,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityTextAnalysisConsent: {
          enabled: true,
          policyVersion: 'ocean-text-v1',
        },
        personalityQuestionnaireConsent: {
          enabled: true,
          grantedAt: questionnaireEpoch,
        },
        personalityAssessment: {
          source: 'validated_questionnaire',
          status: 'validated',
          consentGrantedAt: questionnaireEpoch,
          validation: tierCValidation,
        },
      },
    };
    userRepo.findOne.mockResolvedValue(user);
    userRepo.find.mockResolvedValue([{id: 31, metadata: user.metadata}]);
    personalityRepo.findOne.mockResolvedValue({
      userId: 31,
      openness: 0.6,
      conscientiousness: 0.6,
      extraversion: 0.6,
      agreeableness: 0.6,
      neuroticism: 0.6,
    });
    await service.setPersonalityMatchingConsent(
      31,
      true,
      'validated_questionnaire',
    );
    expect(user.metadata.personalityMatchingQuestionnaireConsent.enabled).toBe(true);
    expect(user.metadata.personalityTextAnalysisConsent.enabled).toBe(true);
    expect(user.metadata.personalityAssessment.status).toBe('validated');
    await service.setPersonalityMatchingConsent(
      31,
      false,
      'validated_questionnaire',
    );
    expect(user.metadata.personalityMatchingQuestionnaireConsent.enabled).toBe(false);
    expect(user.metadata.personalityMatchingQuestionnaireConsent.revokedAt).toBeTruthy();
    expect(user.metadata.personalityTextAnalysisConsent.enabled).toBe(true);
  });

  it('preserves independent text-source Matching consent when a new assessment is saved in the same consent epoch', async () => {
    const { service, userRepo, eventEmitter } = createService();
    const user = {
      id: 25,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityTextAnalysisConsent: {
          enabled: true,
          grantedAt: '2026-12-10T10:00:00.000Z',
        },
        personalityTextAnalysis: {
          latestAssessment: {
            status: 'previous_assessment',
            consentGrantedAt: '2026-12-01T10:00:00.000Z',
          },
          assessmentHistory: [],
        },
        personalityMatchingTextConsent:{
          enabled: true,
        },
      },
    };
    userRepo.findOne.mockResolvedValue(user);

    await (service as any).saveTextAssessment(
      25,
      {
        status: 'text_estimate_uncalibrated',
        source: 'self_authored_profile_and_messages',
      },
      '2026-12-10T10:00:00.000Z',
    );

    expect(user.metadata.personalityTextAnalysis.assessmentHistory).toEqual([
      {
        status: 'previous_assessment',
        consentGrantedAt: '2026-12-01T10:00:00.000Z',
      },
    ]);
    expect(
      user.metadata.personalityTextAnalysis.latestAssessment.consentGrantedAt,
    ).toBe('2026-12-10T10:00:00.000Z');
    expect(user.metadata.personalityMatchingTextConsent.enabled).toBe(true);
    expect(user.metadata.personalityMatchingTextConsent.enabled).toBe(true);
    expect(eventEmitter.emitAsync).not.toHaveBeenCalled();
  });

  it('does not persist a text assessment if consent was revoked while analysis was in flight', async () => {
    const { service, userRepo } = createService();
    userRepo.findOne.mockResolvedValue({
      id: 26,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityTextAnalysisConsent: { enabled: false },
      },
    });

    await expect(
      (service as any).saveTextAssessment(
        26,
        { status: 'text_estimate_uncalibrated' },
        '2026-12-10T10:00:00.000Z',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(userRepo.save).not.toHaveBeenCalled();
  });

  it('does not call the language model when explicit text consent is absent', async () => {
    const { service, userRepo, messageRepo, llm } = createService();
    userRepo.findOne.mockResolvedValue({
      id: 10,
      status: 'active',
      isCompleted: true,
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
    expect(llm.askStrict).not.toHaveBeenCalled();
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
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityTextAnalysisConsent: {
          enabled: true,
          sources: ['profile', 'messages'],
          policyVersion: 'ocean-text-v2-assistant-user-prompts',
          grantedAt: '2026-12-10T10:00:00.000Z',
        },
        personalityTextAnalysis: {
          latestAssessment: {
            ...assessment,
            consentGrantedAt: '2026-12-10T10:00:00.000Z',
          },
        },
      },
    });
    await expect(service.getTextPersonalityEstimate(12)).resolves.toEqual({
      enabled: true,
      assessment: {
        ...assessment,
        consentGrantedAt: '2026-12-10T10:00:00.000Z',
      },
    });

    userRepo.findOne.mockResolvedValueOnce({
      id: 12,
      status: 'active',
      isCompleted: true,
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

  it('hides an assessment from a previous consent epoch after re-grant', async () => {
    const { service, userRepo } = createService();
    const oldAssessment = {
      status: 'text_estimate_uncalibrated',
      consentGrantedAt: '2026-12-01T10:00:00.000Z',
      scores: { openness: { score: 0.8 } },
    };
    const user = {
      id: 44,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityTextAnalysisConsent: {
          enabled: true,
          policyVersion: 'ocean-text-v2-assistant-user-prompts',
          grantedAt: '2026-12-10T10:00:00.000Z',
          sources: ['profile', 'messages'],
        },
        personalityTextAnalysis: {
          latestAssessment: oldAssessment,
        },
      },
    };
    userRepo.findOne.mockResolvedValue(user);

    await expect(service.getTextPersonalityEstimate(44)).resolves.toEqual({
      enabled: true,
      assessment: null,
    });
  });

  it('rejects invented evidence quotes and never marks a new text estimate matching-eligible', async () => {
    const { service, userRepo, llm, evidenceService } = createService();
    const quote = 'این یک شاهد واقعی برای آزمایش است';
    const user = {
      id: 11,
      status: 'active',
      isCompleted: true,
      aboutme: `${quote} ${'متن معرفی تکمیلی برای رسیدن به حداقل طول لازم. '.repeat(7)}`,
      hobbies_self: [],
      values_self: [],
      metadata: {
        personalityTextAnalysisConsent: {
          enabled: true,
          sources: ['profile'],
          policyVersion: 'ocean-text-v2-assistant-user-prompts',
          grantedAt: '2026-12-10T10:00:00.000Z',
        },
      },
    };
    userRepo.findOne.mockResolvedValue(user);
    evidenceService.collect.mockResolvedValue([
      {
        sourceType: 'self_introduction',
        sourceId: 'user:11:aboutme',
        sourceCreatedAt: '2026-12-10T10:00:00.000Z',
        sourceTimeKind: 'updated_at',
        extractedAt: '2026-12-10T10:01:00.000Z',
        text: `${quote} ${'متن معرفی تکمیلی برای آزمون شواهد معتبر. '.repeat(10)}`,
      },
    ]);
    llm.askStrict.mockResolvedValue(
      JSON.stringify({
        scores: {
          openness: {
            score: 0.8,
            confidence: 0.9,
            evidence: [{ sourceIndex: 0, quote }],
          },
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

  it('rejects a text assessment when consent is revoked and re-granted during AI processing', async () => {
    const { service, userRepo, llm, messageQuery, evidenceService } = createService();
    const firstEpoch = '2026-12-10T10:00:00.000Z';
    const secondEpoch = '2026-12-10T10:02:00.000Z';
    const user = {
      id: 45,
      status: 'active',
      isCompleted: true,
      aboutme: 'متن خوداظهاری کافی برای اجرای آزمون دوره رضایت. '.repeat(12),
      hobbies_self: [],
      values_self: [],
      metadata: {
        personalityTextAnalysisConsent: {
          enabled: true,
          policyVersion: 'ocean-text-v2-assistant-user-prompts',
          grantedAt: firstEpoch,
          sources: ['profile', 'messages'],
        },
      },
    };
    userRepo.findOne.mockResolvedValue(user);
    evidenceService.collect.mockResolvedValue([
      {
        sourceType: 'self_introduction',
        sourceId: 'user:45:aboutme',
        sourceCreatedAt: '2026-12-10T10:00:00.000Z',
        sourceTimeKind: 'updated_at',
        extractedAt: '2026-12-10T10:01:00.000Z',
        text: 'متن خوداظهاری کافی برای اجرای آزمون دوره رضایت. '.repeat(12),
      },
    ]);
    messageQuery.getMany.mockResolvedValue([]);
    llm.askStrict.mockImplementation(async () => {
      // Simulate revoke followed by a fresh grant while the model is running.
      user.metadata.personalityTextAnalysisConsent = {
        enabled: true,
        policyVersion: 'ocean-text-v2-assistant-user-prompts',
        grantedAt: secondEpoch,
        sources: ['profile', 'messages'],
      };
      return JSON.stringify({ scores: {}, limitations: [] });
    });

    await expect(service.analyzeTextPersonality(45)).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    expect(userRepo.save).not.toHaveBeenCalled();
    expect(user.metadata.personalityTextAnalysisConsent.grantedAt).toBe(
      secondEpoch,
    );
  });

  it('starts a fresh consent epoch when text-analysis consent is granted again', async () => {
    const { service, userRepo } = createService();
    const oldGrantedAt = '2026-12-01T10:00:00.000Z';
    const user = {
      id: 40,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityTextAnalysis: {
          latestAssessment: { status: 'text_estimate_uncalibrated' },
        },
        personalityTextAnalysisConsent: {
          enabled: false,
          sources: ['profile', 'messages'],
          grantedAt: oldGrantedAt,
          revokedAt: '2026-12-02T10:00:00.000Z',
        },
      },
    };
    userRepo.findOne.mockResolvedValue(user);

    await service.setTextAnalysisConsent(40, true, ['profile', 'messages']);

    expect(user.metadata.personalityTextAnalysis).toBeDefined();
    expect(user.metadata.personalityTextAnalysisConsent.enabled).toBe(true);
    expect(user.metadata.personalityTextAnalysisConsent.grantedAt).not.toBe(oldGrantedAt);
  });

  it('does not read messages or call AI for automatic analysis without text consent', async () => {
    const { service, userRepo, messageRepo, aiClient, personalityRepo } = createService();
    userRepo.findOne.mockResolvedValue({
      id: 41,
      status: 'active',
      isCompleted: true,
      metadata: { personalityTextAnalysisConsent: { enabled: false } },
    });

    await service.updateFromMessages(41);

    expect(messageRepo.createQueryBuilder).not.toHaveBeenCalled();
    expect(aiClient.analyzeSentiment).not.toHaveBeenCalled();
    expect(aiClient.analyzeEmotion).not.toHaveBeenCalled();
    expect(personalityRepo.upsert).not.toHaveBeenCalled();
  });

  it('runs automatic analysis only on the owner’s non-deleted sent messages and persists in the same consent epoch', async () => {
    const { service, userRepo, messageQuery, aiClient, personalityRepo } = createService();
    const grantedAt = '2026-12-10T10:00:00.000Z';
    userRepo.findOne.mockResolvedValue({
      id: 42,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityTextAnalysisConsent: {
          enabled: true,
          sources: ['profile', 'messages'],
          policyVersion: 'ocean-text-v2-assistant-user-prompts',
          grantedAt,
        },
      },
    });
    messageQuery.getMany.mockResolvedValue([
      { content: 'متن پیام اول برای آزمون تحلیل احساسات' },
      { content: 'متن پیام دوم برای آزمون تحلیل احساسات' },
      { content: 'متن پیام سوم برای آزمون تحلیل احساسات' },
    ]);

    await service.updateFromMessages(42);

    expect(messageQuery.where).toHaveBeenCalledWith(
      'message.from_id = :userId',
      { userId: 42 },
    );
    expect(messageQuery.andWhere).toHaveBeenCalledWith(
      'message.deleted_from = false',
    );
    expect(aiClient.analyzeSentiment).toHaveBeenCalledWith(
      expect.any(Array),
      `42:${grantedAt}:messages,profile`,
    );
    expect(aiClient.analyzeEmotion).toHaveBeenCalledWith(
      expect.any(Array),
      `42:${grantedAt}:messages,profile`,
    );
    expect(personalityRepo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 42 }),
      ['userId'],
    );
  });

  it('discards automatic analysis results when consent is revoked while AI is in flight', async () => {
    const { service, userRepo, messageQuery, aiClient, personalityRepo } = createService();
    const grantedAt = '2026-12-10T10:00:00.000Z';
    userRepo.findOne
      .mockResolvedValueOnce({
        id: 43,
        status: 'active',
        isCompleted: true,
        metadata: {
          personalityTextAnalysisConsent: {
            enabled: true,
            sources: ['messages'],
            policyVersion: 'ocean-text-v2-assistant-user-prompts',
            grantedAt,
          },
        },
      })
      .mockResolvedValueOnce({
        id: 43,
        status: 'active',
        isCompleted: true,
        metadata: {
          personalityTextAnalysisConsent: {
            enabled: false,
            grantedAt,
            revokedAt: '2026-12-10T10:01:00.000Z',
          },
        },
      });
    messageQuery.getMany.mockResolvedValue([
      { content: 'متن پیام اول برای آزمون تحلیل احساسات' },
      { content: 'متن پیام دوم برای آزمون تحلیل احساسات' },
      { content: 'متن پیام سوم برای آزمون تحلیل احساسات' },
    ]);

    await service.updateFromMessages(43);

    expect(aiClient.analyzeSentiment).toHaveBeenCalled();
    expect(personalityRepo.upsert).not.toHaveBeenCalled();
  });

  it('exposes only privacy-safe personality governance status to admins', async () => {
    const {service, userRepo, personalityRepo} = createService();
    const user = {
      id: 91,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityQuestionnaireConsent: {
          enabled: true,
          grantedAt: '2026-12-10T10:00:00.000Z',
        },
        personalityQuestionnaire: {
          latestAssessment: {
            status: 'auxiliary_only_unvalidated',
            instrumentVersion: 'bfi29-fa-minaei-hassani-1401-v1',
            itemSetStatus: 'source_matched_item_set',
            assessedAt: '2026-12-10T10:05:00.000Z',
            consentGrantedAt: '2026-12-10T10:00:00.000Z',
            answers: {2: 5},
            scores: {openness: 4.2},
          },
        },
        personalityTextAnalysisConsent: {
          enabled: true,
          grantedAt: '2026-12-11T10:00:00.000Z',
        },
        personalityTextAnalysis: {
          latestAssessment: {
            source: 'self_authored_profile_and_messages',
            sourceVersion: 'text-evidence-v2',
            status: 'text_estimate_uncalibrated',
            assessedAt: '2026-12-11T10:05:00.000Z',
            consentGrantedAt: '2026-12-11T10:00:00.000Z',
            scores: {openness: {score: 0.7}},
          },
        },
        personalityAuxiliaryComparison: {
          latestAssessment: {
            source: 'auxiliary_source_comparison',
            status: 'auxiliary_source_comparison',
            assessedAt: '2026-12-11T10:10:00.000Z',
            sourceConsentEpochs: {
              questionnaire: '2026-12-10T10:00:00.000Z',
              text: '2026-12-11T10:00:00.000Z',
            },
            sourceAssessmentRefs: {
              questionnaire: {
                assessedAt: '2026-12-10T10:05:00.000Z',
                instrumentVersion: 'bfi29-fa-minaei-hassani-1401-v1',
              },
              text: {
                assessedAt: '2026-12-11T10:05:00.000Z',
                sourceVersion: 'text-evidence-v2',
              },
            },
            sourceAssessments: {questionnaire: {}, text: {}},
            dimensions: {
              openness: {
                observations: [
                  {score: 4.2, evidenceRecords: [{quote: 'محرمانه'}]},
                ],
              },
            },
          },
        },
      },
    };
    userRepo.findOne.mockResolvedValue(user);
    userRepo.find.mockResolvedValue([user]);
    personalityRepo.find.mockResolvedValue([]);

    const result = await service.getAdminPersonalityStatus(91);

    expect(result.questionnaire).toMatchObject({
      assessmentStatus: 'auxiliary_only_unvalidated',
      instrumentVersion: 'bfi29-fa-minaei-hassani-1401-v1',
      itemSetStatus: 'source_matched_item_set',
      matchingEligible: false,
    });
    expect(result.combined).toMatchObject({
      assessmentStatus: 'auxiliary_source_comparison',
      sourceTypes: ['questionnaire', 'text'],
      calibrated: false,
      matchingEligible: false,
    });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain('answers');
    expect(serialized).not.toContain('scores');
    expect(serialized).not.toContain('evidenceRecords');
    expect(serialized).not.toContain('محرمانه');
  });

  it('does not expose a stale auxiliary comparison after a source assessment changes', async () => {
    const {service, userRepo, personalityRepo} = createService();
    const user = {
      id: 92,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityQuestionnaireConsent: {
          enabled: true,
          grantedAt: '2026-12-10T10:00:00.000Z',
        },
        personalityQuestionnaire: {
          latestAssessment: {
            assessedAt: '2026-12-12T10:00:00.000Z',
            instrumentVersion: 'bfi29-fa-minaei-hassani-1401-v1',
            consentGrantedAt: '2026-12-10T10:00:00.000Z',
          },
        },
        personalityAuxiliaryComparison: {
          latestAssessment: {
            source: 'auxiliary_source_comparison',
            status: 'auxiliary_source_comparison',
            assessedAt: '2026-12-11T10:10:00.000Z',
            sourceConsentEpochs: {
              questionnaire: '2026-12-10T10:00:00.000Z',
            },
            sourceAssessmentRefs: {
              questionnaire: {
                assessedAt: '2026-12-11T10:00:00.000Z',
                instrumentVersion: 'bfi29-fa-minaei-hassani-1401-v1',
              },
            },
            sourceAssessments: {questionnaire: {}},
          },
        },
      },
    };
    userRepo.findOne.mockResolvedValue(user);
    userRepo.find.mockResolvedValue([user]);
    personalityRepo.find.mockResolvedValue([]);

    const result = await service.getAdminPersonalityStatus(92);

    expect(result.combined.assessmentStatus).toBeNull();
    expect(result.combined.sourceTypes).toEqual([]);
  });

  it('rejects a text estimate that still has an uncalibrated status even if stale validation metadata is attached', async () => {
    const {service, userRepo} = createService();
    const user = {
      id: 93,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityTextAnalysisConsent: {
          enabled: true,
          grantedAt: '2026-12-10T10:00:00.000Z',
        },
        personalityTextAnalysis: {
          latestAssessment: {
            source: 'self_authored_profile_and_messages',
            status: 'text_estimate_uncalibrated',
            matchingEligible: true,
            calibrated: true,
            consentGrantedAt: '2026-12-10T10:00:00.000Z',
            validation: tierCValidation,
            scores: {
              openness: {score: 0.6},
              conscientiousness: {score: 0.6},
              extraversion: {score: 0.6},
              agreeableness: {score: 0.6},
              neuroticism: {score: 0.6},
            },
          },
        },
        personalityMatchingTextConsent:{
          enabled: true,
        },
      },
    };
    userRepo.find.mockResolvedValue([user]);

    const result = await service.getBatchMatchingEligibility([93]);

    expect(result.get(93)).toBe(false);
  });

  it('refreshes Matching when questionnaire revocation also revokes questionnaire-based Matching consent', async () => {
    const { service, userRepo, eventEmitter } = createService();
    const user = {
      id: 41,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityQuestionnaireConsent: {
          enabled: true,
          grantedAt: '2026-12-01T00:00:00.000Z',
        },
        personalityMatchingQuestionnaireConsent:{
          enabled: true,
          grantedAt: '2026-12-01T00:00:00.000Z',
        },
        personalityMatchingTextConsent: {
          enabled: true,
          policyVersion: 'personality-matching-v1',
          grantedAt: '2026-12-01T00:00:00.000Z',
        },
      },
    };

    userRepo.findOne.mockResolvedValue(user);
    jest.spyOn(service as any, 'withLockedUser').mockImplementation(
      async (_userId: number, operation: any) => operation(user, userRepo),
    );

    await service.setQuestionnaireConsent(41, false);

    expect(user.metadata.personalityMatchingQuestionnaireConsent.enabled).toBe(false);
    expect(user.metadata.personalityMatchingTextConsent.enabled).toBe(true);
    expect(eventEmitter.emitAsync).toHaveBeenCalledTimes(1);
    expect(eventEmitter.emitAsync).toHaveBeenCalledWith(
      'personality.matching-consent.changed',
      { userId: 41 },
    );
  });

  it('refreshes Matching while preserving independent text Matching consent', async () => {
    const { service, userRepo, eventEmitter } = createService();
    const user = {
      id: 42,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityQuestionnaireConsent: {
          enabled: true,
          grantedAt: '2026-12-01T00:00:00.000Z',
        },
        personalityMatchingQuestionnaireConsent: {
          enabled: true,
          policyVersion: 'personality-matching-v1',
          grantedAt: '2026-12-01T00:00:00.000Z',
        },
        personalityMatchingTextConsent:{
          enabled: true,
          grantedAt: '2026-12-01T00:00:00.000Z',
        },
      },
    };

    userRepo.findOne.mockResolvedValue(user);
    jest.spyOn(service as any, 'withLockedUser').mockImplementation(
      async (_userId: number, operation: any) => operation(user, userRepo),
    );

    await service.setQuestionnaireConsent(42, false);

    expect(user.metadata.personalityMatchingTextConsent.enabled).toBe(true);
    expect(user.metadata.personalityMatchingQuestionnaireConsent.enabled).toBe(false);
    expect(eventEmitter.emitAsync).toHaveBeenCalledTimes(1);
    expect(eventEmitter.emitAsync).toHaveBeenCalledWith(
      'personality.matching-consent.changed',
      { userId: 42 },
    );
  });

  it('keeps questionnaire and Matching consent revoked when feature refresh fails', async () => {
    const { service, userRepo, eventEmitter } = createService();
    const user = {
      id: 43,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityQuestionnaireConsent: {
          enabled: true,
          grantedAt: '2026-12-01T00:00:00.000Z',
        },
        personalityMatchingQuestionnaireConsent:{
          enabled: true,
          grantedAt: '2026-12-01T00:00:00.000Z',
        },
      },
    };

    userRepo.findOne.mockResolvedValue(user);
    eventEmitter.emitAsync.mockRejectedValue(new Error('Feature refresh unavailable'));
    jest.spyOn(service as any, 'withLockedUser').mockImplementation(
      async (_userId: number, operation: any) => operation(user, userRepo),
    );

    const result = await service.setQuestionnaireConsent(43, false);

    expect(result.enabled).toBe(false);
    expect(user.metadata.personalityMatchingQuestionnaireConsent.enabled).toBe(false);
    expect(eventEmitter.emitAsync).toHaveBeenCalledTimes(1);
  });

});
