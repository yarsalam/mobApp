import { describe, expect, it, jest } from '@jest/globals';
import { UserContextService } from './user-context.service';

const textScores = {
  openness: { score: 0.7 },
  conscientiousness: { score: 0.6 },
  extraversion: { score: 0.4 },
  agreeableness: { score: 0.8 },
  neuroticism: { score: 0.3 },
};
const questionnaireScores = {
  openness: 3.8,
  conscientiousness: 3.4,
  extraversion: 2.9,
  agreeableness: 4.1,
  neuroticism: 2.2,
};

function harness(overrides: Record<string, any> = {}) {
  const phaseService = {
    getPhaseMetrics: jest.fn(async () => ({
      phase: 'warm', score: 12, nextPhaseThreshold: 15,
      percentile: 42, everPaid: false, suggestedActions: [],
    })),
  };
  const trustScoreService = {
    getTrustContext: jest.fn(async () => ({ trustScore: 75, deviceRisk: 5 })),
  };
  const metricsService = {
    get7dMetrics: jest.fn(async () => ({
      views7d: 10, likes7d: 3, matches7d: 1, messages7d: 4,
      boostUsed7d: 0, retentionDays: 2,
    })),
    getUserIntelligenceMetrics: jest.fn(async () => ({
      messagesSent: 10, replies: 4, likes: 5, matches: 1,
      purchases: 1, paymentAttempts: 2,
      responseRate: 0.4, matchRate: 0.2, purchaseRate: 0.5,
    })),
  };
  const userRepo = {
    findOne: jest.fn(async () => ({
      id: 7,
      status: 'active',
      isCompleted: true,
      metadata: {
        personalityQuestionnaireConsent: { enabled: true, grantedAt: 'q-epoch' },
        personalityQuestionnaire: {
          latestAssessment: {
            consentGrantedAt: 'q-epoch',
            status: 'auxiliary_only_unvalidated',
            scores: questionnaireScores,
          },
        },
        personalityTextAnalysisConsent: {
          enabled: true,
          grantedAt: 'text-epoch',
          policyVersion: 'ocean-text-v2-assistant-user-prompts',
          sources: ['profile', 'messages', 'assistant_prompts'],
        },
        personalityTextAnalysis: {
          latestAssessment: {
            consentGrantedAt: 'text-epoch',
            status: 'text_estimate_uncalibrated',
            scores: textScores,
          },
        },
      },
    })),
  };
  Object.assign(phaseService, overrides.phaseService ?? {});
  Object.assign(trustScoreService, overrides.trustScoreService ?? {});
  Object.assign(metricsService, overrides.metricsService ?? {});
  Object.assign(userRepo, overrides.userRepo ?? {});
  return {
    service: new UserContextService(
      phaseService as any,
      trustScoreService as any,
      metricsService as any,
      userRepo as any,
    ),
    phaseService, trustScoreService, metricsService, userRepo,
  };
}

describe('UserContextService AI grounding', () => {
  it('keeps failed sources unknown instead of inventing defaults', async () => {
    const h = harness({
      phaseService: { getPhaseMetrics: jest.fn(async () => { throw new Error('phase offline'); }) },
      trustScoreService: { getTrustContext: jest.fn(async () => { throw new Error('trust offline'); }) },
      metricsService: {
        get7dMetrics: jest.fn(async () => { throw new Error('metrics offline'); }),
        getUserIntelligenceMetrics: jest.fn(async () => { throw new Error('intelligence offline'); }),
      },
      userRepo: { findOne: jest.fn(async () => { throw new Error('user offline'); }) },
    });
    const context = await h.service.build(7);
    expect(context.phase).toBeNull();
    expect(context.trustScore).toBeNull();
    expect(context.metrics.views7d).toBeNull();
    expect(context.observedRates.response).toBeNull();
    expect(context.personalityGuidance.enabled).toBe(false);
    expect(h.service.toPromptString(context)).toContain('اطلاعات تأییدشده کافی');
  });

  it('passes current independently consented BFI-29 and text estimates into the real prompt context', async () => {
    const h = harness();
    const context = await h.service.build(7);
    expect(context.personalityGuidance.sources).toHaveLength(2);
    expect(context.personalityGuidance.sources).toEqual(expect.arrayContaining([
      expect.objectContaining({ source: 'bfi-29-fa', assessed: true, scores: questionnaireScores }),
      expect.objectContaining({ source: 'text-ocean', assessed: true, scores: {
        openness: 0.7, conscientiousness: 0.6, extraversion: 0.4,
        agreeableness: 0.8, neuroticism: 0.3,
      } }),
    ]));
    const prompt = h.service.toPromptString(context);
    expect(prompt).toContain('پرسش‌نامه BFI-29');
    expect(prompt).toContain('برآورد متنی OCEAN');
    expect(prompt).toContain('کالیبره‌نشده');
    expect(prompt).toContain('فقط برای راهنمایی شخصی');
  });

  it('does not expose personality when the account is inactive or incomplete', async () => {
    const h = harness({
      userRepo: { findOne: jest.fn(async () => ({
        id: 7, status: 'suspended', isCompleted: true,
        metadata: {
          personalityQuestionnaireConsent: { enabled: true, grantedAt: 'q-epoch' },
          personalityQuestionnaire: { latestAssessment: { consentGrantedAt: 'q-epoch', scores: questionnaireScores } },
        },
      })) },
    });
    const context = await h.service.build(7);
    expect(context.personalityGuidance).toEqual({ enabled: false, sources: [], note: null });
    expect(h.service.toPromptString(context)).not.toContain('پرسش‌نامه BFI-29');
  });

  it('does not expose stale, revoked, or incomplete assessments', async () => {
    const h = harness({
      userRepo: { findOne: jest.fn(async () => ({
        id: 7, status: 'active', isCompleted: true,
        metadata: {
          personalityQuestionnaireConsent: { enabled: false, grantedAt: 'q-epoch' },
          personalityQuestionnaire: { latestAssessment: { consentGrantedAt: 'q-epoch', scores: questionnaireScores } },
          personalityTextAnalysisConsent: {
            enabled: true, grantedAt: 'new-text-epoch', policyVersion: 'ocean-text-v2-assistant-user-prompts', sources: ['profile', 'assistant_prompts'],
          },
          personalityTextAnalysis: { latestAssessment: {
            consentGrantedAt: 'old-text-epoch',
            scores: { ...textScores, neuroticism: undefined },
          } },
        },
      })) },
    });
    const context = await h.service.build(7);
    expect(context.personalityGuidance.sources).toHaveLength(1);
    expect(context.personalityGuidance.sources[0]).toMatchObject({
      source: 'text-ocean', assessed: false, scores: null,
    });
    const prompt = h.service.toPromptString(context);
    expect(prompt).not.toContain('پرسش‌نامه BFI-29');
    expect(prompt).toContain('ارزیابی جاری و کامل در دسترس نیست');
  });

  it('fails closed when text consent has no explicit valid source selection', async () => {
    const h = harness({
      userRepo: { findOne: jest.fn(async () => ({
        id: 7, status: 'active', isCompleted: true,
        metadata: {
          personalityTextAnalysisConsent: {
            enabled: true, grantedAt: 'text-epoch', sources: ['profile', 'unknown'],
          },
          personalityTextAnalysis: { latestAssessment: {
            consentGrantedAt: 'text-epoch', scores: textScores,
          } },
        },
      })) },
    });
    const context = await h.service.build(7);
    expect(context.personalityGuidance).toEqual({ enabled: false, sources: [], note: null });
  });

  it('labels historical ratios with their actual denominators and ignores zero-sample rates', async () => {
    const h = harness();
    const context = await h.service.build(7);
    expect(context.observedRates.response).toBe(0.4);
    expect(context.rateSamples.responseMessagesSent).toBe(10);
    expect(context.observedRates.match).toBe(0.2);
    expect(context.rateSamples.matchLikes).toBe(5);
    expect(context.observedRates.purchase).toBe(0.5);
    expect(context.rateSamples.purchaseAttempts).toBe(2);
    expect(h.service.toPromptString(context)).toContain('این نسبت گذشته است، نه پیش‌بینی پاسخ آینده');

    const empty = harness({
      metricsService: { getUserIntelligenceMetrics: jest.fn(async () => ({
        messagesSent: 0, replies: 0, likes: 0, matches: 0,
        purchases: 0, paymentAttempts: 0,
        responseRate: 0, matchRate: 0, purchaseRate: 0,
      })) },
    });
    const emptyContext = await empty.service.build(7);
    expect(emptyContext.observedRates.response).toBeNull();
    expect(emptyContext.observedRates.match).toBeNull();
    expect(emptyContext.observedRates.purchase).toBeNull();
  });
});
