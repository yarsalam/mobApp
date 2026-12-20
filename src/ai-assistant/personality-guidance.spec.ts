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
  it('includes only the questionnaire when only its independent consent is current', () => {
    const result = buildPersonalityGuidance({
      personalityQuestionnaireConsent: {
        enabled: true,
        grantedAt: '2026-12-20T10:00:00.000Z',
      },
      personalityQuestionnaire: {
        latestAssessment: {
          consentGrantedAt: '2026-12-20T10:00:00.000Z',
          status: 'auxiliary_only_unvalidated',
          scores: bfiScores,
        },
      },
      personalityTextAnalysisConsent: { enabled: false },
      personalityTextAnalysis: { latestAssessment: { scores: textScores } },
    });

    expect(result.enabled).toBe(true);
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0]).toMatchObject({
      source: 'bfi-29-fa',
      assessed: true,
      calibrated: false,
      scale: { minimum: 1, maximum: 5 },
    });
  });

  it('includes only text analysis when only its independent consent is current', () => {
    const result = buildPersonalityGuidance({
      personalityQuestionnaireConsent: { enabled: false },
      personalityQuestionnaire: {
        latestAssessment: { scores: bfiScores },
      },
      personalityTextAnalysisConsent: {
        enabled: true,
        grantedAt: 'text-only-epoch',
        sources: ['messages'],
      },
      personalityTextAnalysis: {
        latestAssessment: {
          consentGrantedAt: 'text-only-epoch',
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

  it('does not enable text guidance when no text source was selected', () => {
    const result = buildPersonalityGuidance({
      personalityTextAnalysisConsent: {
        enabled: true,
        grantedAt: 'empty-sources-epoch',
        sources: [],
      },
      personalityTextAnalysis: {
        latestAssessment: {
          consentGrantedAt: 'empty-sources-epoch',
          scores: textScores,
        },
      },
    });

    expect(result).toEqual({ enabled: false, sources: [], note: null });
  });

  it('includes both sources when both separate consent epochs are current', () => {
    const result = buildPersonalityGuidance({
      personalityQuestionnaireConsent: {
        enabled: true,
        grantedAt: 'q-epoch',
      },
      personalityQuestionnaire: {
        latestAssessment: { consentGrantedAt: 'q-epoch', scores: bfiScores },
      },
      personalityTextAnalysisConsent: {
        enabled: true,
        grantedAt: 'text-epoch',
      },
      personalityTextAnalysis: {
        latestAssessment: {
          consentGrantedAt: 'text-epoch',
          status: 'text_estimate_uncalibrated',
          scores: textScores,
        },
      },
    });

    expect(result.sources.map((source) => source.source)).toEqual([
      'bfi-29-fa',
      'text-ocean',
    ]);
    expect(result.note).toContain('اجازه استفاده در Matching');
  });

  it('keeps an active source visible before its first assessment without exposing stale scores', () => {
    const result = buildPersonalityGuidance({
      personalityQuestionnaireConsent: {
        enabled: true,
        grantedAt: 'new-q-epoch',
      },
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

  it('does not expose revoked or stale assessments', () => {
    const result = buildPersonalityGuidance({
      personalityQuestionnaireConsent: {
        enabled: false,
        grantedAt: 'q-epoch',
      },
      personalityQuestionnaire: {
        latestAssessment: { consentGrantedAt: 'q-epoch', scores: bfiScores },
      },
      personalityTextAnalysisConsent: {
        enabled: true,
        grantedAt: 'new-text-epoch',
      },
      personalityTextAnalysis: {
        latestAssessment: {
          consentGrantedAt: 'old-text-epoch',
          scores: textScores,
        },
      },
    });

    expect(result.enabled).toBe(true);
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0]).toMatchObject({
      source: 'text-ocean',
      assessed: false,
      scores: null,
    });
  });

  it('does not treat static questionnaire item wording as authored evidence', () => {
    const result = buildPersonalityGuidance({
      personalityQuestionnaireConsent: {
        enabled: true,
        grantedAt: 'q-epoch',
      },
      personalityQuestionnaire: {
        latestAssessment: {
          consentGrantedAt: 'q-epoch',
          answers: { 1: 5, 2: 2 },
          scores: {},
        },
      },
    });

    expect(result.sources[0].assessed).toBe(false);
    expect(result.sources[0].scores).toBeNull();
  });
});
