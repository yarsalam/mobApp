import { describe, expect, it } from '@jest/globals';
import { buildPersonalityGuidance } from './personality-guidance';

const bfiScores = {
  openness: 3.8,
  conscientiousness: 3.4,
  extraversion: 2.9,
  agreeableness: 4.1,
  neuroticism: 2.2,
};
const textScores = {
  openness: { score: 0.7 },
  conscientiousness: { score: 0.6 },
  extraversion: { score: 0.4 },
  agreeableness: { score: 0.8 },
  neuroticism: { score: 0.3 },
};

describe('buildPersonalityGuidance', () => {
  it('exposes questionnaire scores only with its current independent consent epoch', () => {
    const result = buildPersonalityGuidance({
      personalityQuestionnaireConsent: { enabled: true, grantedAt: 'q-epoch' },
      personalityQuestionnaire: {
        latestAssessment: {
          consentGrantedAt: 'q-epoch',
          status: 'auxiliary_only_unvalidated',
          scores: bfiScores,
        },
      },
      personalityTextAnalysisConsent: { enabled: false },
    });

    expect(result.sources).toHaveLength(1);
    expect(result.sources[0]).toMatchObject({
      source: 'bfi-29-fa',
      assessed: true,
      calibrated: false,
      scale: { minimum: 1, maximum: 5 },
      scores: bfiScores,
    });
  });

  it('exposes text scores only when the explicit source selection and consent epoch are current', () => {
    const result = buildPersonalityGuidance({
      personalityTextAnalysisConsent: {
        enabled: true,
        grantedAt: 'text-epoch',
        policyVersion: 'ocean-text-v2-assistant-user-prompts',
        sources: ['profile', 'messages'],
      },
      personalityTextAnalysis: {
        latestAssessment: {
          consentGrantedAt: 'text-epoch',
          status: 'text_estimate_uncalibrated',
          scores: textScores,
        },
      },
    });

    expect(result.sources).toHaveLength(1);
    expect(result.sources[0]).toMatchObject({
      source: 'text-ocean',
      assessed: true,
      calibrated: false,
      scale: { minimum: 0, maximum: 1 },
    });
  });

  it.each([
    ['missing sources', undefined],
    ['empty sources', []],
    ['unknown source', ['all_messages']],
    ['mixed known and unknown sources', ['profile', 'all_messages']],
  ])('fails closed for %s', (_label, selectedSources) => {
    const result = buildPersonalityGuidance({
      personalityTextAnalysisConsent: {
        enabled: true,
        grantedAt: 'text-epoch',
        policyVersion: 'ocean-text-v2-assistant-user-prompts',
        ...(selectedSources === undefined ? {} : { sources: selectedSources }),
      },
      personalityTextAnalysis: {
        latestAssessment: {
          consentGrantedAt: 'text-epoch',
          scores: textScores,
        },
      },
    });

    expect(result).toEqual({ enabled: false, sources: [], note: null });
  });

  it('accepts assistant prompts only under the current text analysis policy', () => {
    const result = buildPersonalityGuidance({
      personalityTextAnalysisConsent: {
        enabled: true, grantedAt: 'text-epoch',
        policyVersion: 'ocean-text-v2-assistant-user-prompts',
        sources: ['assistant_prompts'],
      },
      personalityTextAnalysis: { latestAssessment: { consentGrantedAt: 'text-epoch', status: 'text_estimate_uncalibrated', scores: textScores } },
    });
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0]).toMatchObject({ source: 'text-ocean', assessed: true, calibrated: false });
  });

  it('fails closed for an obsolete text analysis policy version', () => {
    const result = buildPersonalityGuidance({
      personalityTextAnalysisConsent: {
        enabled: true, grantedAt: 'text-epoch', policyVersion: 'ocean-text-v1',
        sources: ['profile', 'messages'],
      },
      personalityTextAnalysis: { latestAssessment: { consentGrantedAt: 'text-epoch', scores: textScores } },
    });
    expect(result).toEqual({ enabled: false, sources: [], note: null });
  });
  it('does not expose revoked or stale assessments', () => {
    const result = buildPersonalityGuidance({
      personalityQuestionnaireConsent: { enabled: false, grantedAt: 'q-epoch' },
      personalityQuestionnaire: {
        latestAssessment: { consentGrantedAt: 'q-epoch', scores: bfiScores },
      },
      personalityTextAnalysisConsent: {
        enabled: true,
        grantedAt: 'new-text-epoch',
        policyVersion: 'ocean-text-v2-assistant-user-prompts',
        sources: ['messages'],
      },
      personalityTextAnalysis: {
        latestAssessment: {
          consentGrantedAt: 'old-text-epoch',
          scores: textScores,
        },
      },
    });

    expect(result.sources).toHaveLength(1);
    expect(result.sources[0]).toMatchObject({
      source: 'text-ocean',
      assessed: false,
      status: null,
      scores: null,
    });
  });

  it('does not expose partial or out-of-range axis scores', () => {
    const result = buildPersonalityGuidance({
      personalityQuestionnaireConsent: { enabled: true, grantedAt: 'q-epoch' },
      personalityQuestionnaire: {
        latestAssessment: {
          consentGrantedAt: 'q-epoch',
          scores: { ...bfiScores, neuroticism: 6 },
        },
      },
    });

    expect(result.sources[0]).toMatchObject({
      assessed: false,
      scores: null,
    });
  });

  it('keeps an active source visible before its first assessment', () => {
    const result = buildPersonalityGuidance({
      personalityQuestionnaireConsent: { enabled: true, grantedAt: 'new-q-epoch' },
      personalityQuestionnaire: {
        latestAssessment: { consentGrantedAt: 'old-q-epoch', scores: bfiScores },
      },
    });

    expect(result.enabled).toBe(true);
    expect(result.sources[0]).toMatchObject({
      source: 'bfi-29-fa',
      assessed: false,
      scores: null,
    });
  });

  it('never treats BFI item answers or wording as authored text evidence', () => {
    const result = buildPersonalityGuidance({
      personalityQuestionnaireConsent: { enabled: true, grantedAt: 'q-epoch' },
      personalityQuestionnaire: {
        latestAssessment: {
          consentGrantedAt: 'q-epoch',
          answers: { 1: 5, 2: 2 },
          scores: {},
        },
      },
    });

    expect(result.sources[0]).toMatchObject({
      assessed: false,
      scores: null,
    });
  });

  it('does not grant Matching eligibility', () => {
    const result = buildPersonalityGuidance({
      personalityQuestionnaireConsent: { enabled: true, grantedAt: 'q-epoch' },
      personalityQuestionnaire: {
        latestAssessment: { consentGrantedAt: 'q-epoch', scores: bfiScores },
      },
    });

    expect(result.sources[0].calibrated).toBe(false);
    expect(result.note).toContain('اجازه استفاده در Matching');
    expect(result).not.toHaveProperty('matchingEligible');
  });
});
