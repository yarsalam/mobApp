const OCEAN_AXES = [
  'openness',
  'conscientiousness',
  'extraversion',
  'agreeableness',
  'neuroticism',
] as const;

type OceanAxis = (typeof OCEAN_AXES)[number];
const TEXT_SOURCES = new Set(['profile', 'messages', 'assistant_prompts']);

export interface PersonalityGuidanceSource {
  source: 'bfi-29-fa' | 'text-ocean';
  assessed: boolean;
  status: string | null;
  scale: { minimum: number; maximum: number };
  scores: Record<OceanAxis, number> | null;
  calibrated: false;
}

export interface PersonalityGuidanceContext {
  enabled: boolean;
  sources: PersonalityGuidanceSource[];
  note: string | null;
}

function hasActiveConsent(consent: any): boolean {
  return (
    consent?.enabled === true &&
    typeof consent.grantedAt === 'string' &&
    consent.grantedAt.trim().length > 0
  );
}

function isCurrentAssessment(consent: any, assessment: any): boolean {
  return (
    hasActiveConsent(consent) &&
    typeof assessment?.consentGrantedAt === 'string' &&
    assessment.consentGrantedAt === consent.grantedAt
  );
}

function completeScores(
  value: any,
  minimum: number,
  maximum: number,
  nested = false,
): Record<OceanAxis, number> | null {
  const scores = {} as Record<OceanAxis, number>;
  for (const axis of OCEAN_AXES) {
    const raw = nested ? value?.[axis]?.score : value?.[axis];
    if (
      typeof raw !== 'number' ||
      !Number.isFinite(raw) ||
      raw < minimum ||
      raw > maximum
    ) {
      return null;
    }
    scores[axis] = raw;
  }
  return scores;
}

function buildSource(
  source: PersonalityGuidanceSource['source'],
  consent: any,
  assessment: any,
  minimum: number,
  maximum: number,
  nested = false,
): PersonalityGuidanceSource {
  const expectedStatus =
    source === 'bfi-29-fa'
      ? 'auxiliary_only_unvalidated'
      : 'text_estimate_uncalibrated';
  const scores =
    isCurrentAssessment(consent, assessment) && assessment?.status === expectedStatus
      ? completeScores(assessment?.scores, minimum, maximum, nested)
      : null;
  return {
    source,
    assessed: scores !== null,
    status:
      scores && typeof assessment?.status === 'string'
        ? assessment.status
        : null,
    scale: { minimum, maximum },
    scores,
    calibrated: false,
  };
}

/**
 * Exposes only self-guidance data whose independent consent epoch is current.
 * It never grants Matching eligibility or feeds personality into Matching.
 */
export function buildPersonalityGuidance(
  metadata: any,
): PersonalityGuidanceContext {
  const sources: PersonalityGuidanceSource[] = [];

  const questionnaireConsent = metadata?.personalityQuestionnaireConsent;
  if (hasActiveConsent(questionnaireConsent)) {
    sources.push(
      buildSource(
        'bfi-29-fa',
        questionnaireConsent,
        metadata?.personalityQuestionnaire?.latestAssessment,
        1,
        5,
      ),
    );
  }

  const textConsent = metadata?.personalityTextAnalysisConsent;
  const selectedTextSources = textConsent?.sources;
  const hasExplicitTextSources =
    Array.isArray(selectedTextSources) &&
    selectedTextSources.length > 0 &&
    selectedTextSources.every(
      (source: unknown) =>
        typeof source === 'string' && TEXT_SOURCES.has(source),
    );

  if (
    hasActiveConsent(textConsent) &&
    textConsent?.policyVersion === 'ocean-text-v2-assistant-user-prompts' &&
    hasExplicitTextSources
  ) {
    sources.push(
      buildSource(
        'text-ocean',
        textConsent,
        metadata?.personalityTextAnalysis?.latestAssessment,
        0,
        1,
        true,
      ),
    );
  }

  return {
    enabled: sources.length > 0,
    sources,
    note: sources.length
      ? 'این داده‌ها فقط برای راهنمایی شخصی خود کاربر نمایش داده می‌شوند. BFI-29 کمکی و اعتبارسنجی‌نشده است و برآورد متنی کالیبره نشده؛ این رضایت‌ها به‌تنهایی اجازه استفاده در Matching نمی‌دهند.'
      : null,
  };
}
