const OCEAN_AXES = [
  'openness',
  'conscientiousness',
  'extraversion',
  'agreeableness',
  'neuroticism',
] as const;

type OceanAxis = (typeof OCEAN_AXES)[number];

export interface PersonalityGuidanceSource {
  source: 'bfi-29-fa' | 'text-ocean';
  assessed: boolean;
  status: string | null;
  scale: { minimum: number; maximum: number };
  scores: Partial<Record<OceanAxis, number>> | null;
  calibrated: false;
}

export interface PersonalityGuidanceContext {
  enabled: boolean;
  sources: PersonalityGuidanceSource[];
  note: string | null;
}

function hasCurrentConsent(consent: any, assessment: any): boolean {
  return (
    consent?.enabled === true &&
    typeof consent.grantedAt === 'string' &&
    consent.grantedAt.trim().length > 0 &&
    assessment?.consentGrantedAt === consent.grantedAt
  );
}

function finiteScores(
  value: any,
  minimum: number,
  maximum: number,
  nested = false,
): Partial<Record<OceanAxis, number>> {
  const scores: Partial<Record<OceanAxis, number>> = {};
  for (const axis of OCEAN_AXES) {
    const raw = nested ? value?.[axis]?.score : value?.[axis];
    if (
      typeof raw === 'number' &&
      Number.isFinite(raw) &&
      raw >= minimum &&
      raw <= maximum
    ) {
      scores[axis] = raw;
    }
  }
  return scores;
}

/**
 * Builds a private self-guidance view from assessments whose own consent
 * epoch is still current. It never grants Matching eligibility.
 */
export function buildPersonalityGuidance(metadata: any): PersonalityGuidanceContext {
  const sources: PersonalityGuidanceSource[] = [];

  const questionnaireConsent = metadata?.personalityQuestionnaireConsent;
  const questionnaire =
    metadata?.personalityQuestionnaire?.latestAssessment ?? null;
  if (hasCurrentConsent(questionnaireConsent, questionnaire)) {
    const scores = finiteScores(questionnaire.scores, 1, 5);
    sources.push({
      source: 'bfi-29-fa',
      assessed: OCEAN_AXES.every((axis) => typeof scores[axis] === 'number'),
      status: typeof questionnaire.status === 'string' ? questionnaire.status : null,
      scale: { minimum: 1, maximum: 5 },
      scores: Object.keys(scores).length ? scores : null,
      calibrated: false,
    });
  }

  const textConsent = metadata?.personalityTextAnalysisConsent;
  const textAssessment =
    metadata?.personalityTextAnalysis?.latestAssessment ?? null;
  if (hasCurrentConsent(textConsent, textAssessment)) {
    const scores = finiteScores(textAssessment.scores, 0, 1, true);
    sources.push({
      source: 'text-ocean',
      assessed: Object.keys(scores).length > 0,
      status: typeof textAssessment.status === 'string' ? textAssessment.status : null,
      scale: { minimum: 0, maximum: 1 },
      scores: Object.keys(scores).length ? scores : null,
      calibrated: false,
    });
  }

  return {
    enabled: sources.length > 0,
    sources,
    note: sources.length
      ? 'این داده‌ها فقط برای راهنمایی شخصی خود کاربر نمایش داده می‌شوند. BFI-29 کمکی و اعتبارسنجی‌نشده است و برآورد متنی کالیبره نشده؛ این رضایت‌ها به‌تنهایی اجازه استفاده در Matching نمی‌دهند.'
      : null,
  };
}
