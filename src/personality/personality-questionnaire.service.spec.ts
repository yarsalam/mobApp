import { describe, expect, it, jest } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';
import { PersonalityService } from './personality.service';
import { BFI29_FA_ITEMS } from './questionnaire/bfi29-fa.config';

const makeAnswers = () =>
  Object.fromEntries(BFI29_FA_ITEMS.map((item) => [item.id, 3])) as Record<string, number>;

const makeUser = (): any => ({
  id: 71,
  status: 'active',
  isCompleted: true,
  metadata: {
    preserved: 'metadata',
    personalityQuestionnaireConsent: {
      enabled: true,
      policyVersion: 'bfi29-fa-consent-v1',
      grantedAt: '2026-12-10T10:00:00.000Z',
    },
    personalityQuestionnaire: {
      assessmentHistory: [],
    },
  },
});

const createHarness = (readUser: any, lockedUser: any = readUser) => {
  const lockedUserRepo = {
    findOne: jest.fn(async () => lockedUser),
    save: jest.fn(async (user: any) => user),
  };
  const manager = {
    getRepository: jest.fn(() => lockedUserRepo),
  };
  const userRepo: any = {
    findOne: jest.fn(async () => readUser),
    find: jest.fn(async () => []),
    save: jest.fn(async (user: any) => user),
    manager: {
      transaction: jest.fn(async (callback: (manager: any) => Promise<any>) =>
        callback(manager),
      ),
    },
  };
  const personalityRepo = {
    find: jest.fn(async () => []),
    findOne: jest.fn(async () => null),
    upsert: jest.fn(async () => ({})),
  };
  const messageRepo = {createQueryBuilder: jest.fn()};
  const service = new PersonalityService(
    personalityRepo as any,
    userRepo,
    messageRepo as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );
  return {service, userRepo, lockedUserRepo};
};

describe('PersonalityService BFI-29 persistence and retrieval', () => {
  it('persists the exact answers, factor means, instrument version, and consent epoch', async () => {
    const user = makeUser();
    const {service, lockedUserRepo} = createHarness(user);

    const result = await service.submitBfi29Questionnaire(71, makeAnswers());

    expect(result.instrumentId).toBe('bfi-29-fa');
    expect(result.instrumentVersion).toBe('bfi29-fa-minaei-hassani-1401-v1');
    expect(result.itemSetStatus).toBe('source_matched_item_set');
    expect(result.consentGrantedAt).toBe(
      '2026-12-10T10:00:00.000Z',
    );
    expect(result.answers).toEqual(
      Object.fromEntries(BFI29_FA_ITEMS.map((item) => [item.id, 3])),
    );
    expect(result.scores).toEqual({
      openness: 3,
      conscientiousness: 3,
      extraversion: 3,
      agreeableness: 3,
      neuroticism: 3,
    });
    expect(result.matchingEligible).toBe(true);
    expect(result.calibrated).toBe(true);
    expect(result.matchingEligibilityBasis).toBe('owner_accepted_bfi29_fa_product_criteria_v1');
    expect(user.metadata.preserved).toBe('metadata');
    expect(user.metadata.personalityQuestionnaire.latestAssessment).toEqual(
      result,
    );
    expect(lockedUserRepo.save).toHaveBeenCalledWith(user);
  });

  it('keeps the previous assessment in bounded history when a new assessment is submitted', async () => {
    const user = makeUser();
    const previous = {assessedAt: '2026-12-01T10:00:00.000Z', scores: {openness: 2}};
    user.metadata.personalityQuestionnaire.latestAssessment = previous;
    const {service} = createHarness(user);

    await service.submitBfi29Questionnaire(71, makeAnswers());

    expect(user.metadata.personalityQuestionnaire.assessmentHistory).toEqual([
      previous,
    ]);
  });

  it('does not save answers when the questionnaire consent epoch changes before the locked write', async () => {
    const readUser = makeUser();
    const lockedUser = makeUser();
    lockedUser.metadata.personalityQuestionnaireConsent.grantedAt =
      '2026-12-11T10:00:00.000Z';
    const {service, lockedUserRepo} = createHarness(readUser, lockedUser);

    await expect(
      service.submitBfi29Questionnaire(71, makeAnswers()),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(lockedUserRepo.save).not.toHaveBeenCalled();
  });

  it('returns the saved assessment only for the current active consent epoch', async () => {
    const user = makeUser();
    user.metadata.personalityQuestionnaire.latestAssessment = {
      instrumentId: 'bfi-29-fa',
      instrumentVersion: 'bfi29-fa-minaei-hassani-1401-v1',
      consentGrantedAt: '2026-12-10T10:00:00.000Z',
      assessedAt: '2026-12-10T10:05:00.000Z',
      answers: makeAnswers(),
      scores: {openness: 3},
      matchingEligible: false,
      calibrated: false,
    };
    const {service} = createHarness(user);

    const result = await service.getBfi29Questionnaire(71);

    expect(result.enabled).toBe(true);
    expect(result.assessment).toEqual(
      user.metadata.personalityQuestionnaire.latestAssessment,
    );
    expect(result.instrument.items).toHaveLength(29);
  });

  it('hides an old assessment after consent is revoked or re-granted', async () => {
    const user = makeUser();
    user.metadata.personalityQuestionnaireConsent.grantedAt =
      '2026-12-12T10:00:00.000Z';
    user.metadata.personalityQuestionnaire.latestAssessment = {
      consentGrantedAt: '2026-12-10T10:00:00.000Z',
      answers: makeAnswers(),
    };
    const {service} = createHarness(user);

    const result = await service.getBfi29Questionnaire(71);

    expect(result.enabled).toBe(true);
    expect(result.assessment).toBeNull();
  });

  it('requires active questionnaire consent before accepting answers', async () => {
    const user = makeUser();
    user.metadata.personalityQuestionnaireConsent.enabled = false;
    const {service, lockedUserRepo} = createHarness(user);

    await expect(
      service.submitBfi29Questionnaire(71, makeAnswers()),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(lockedUserRepo.save).not.toHaveBeenCalled();
  });
});
