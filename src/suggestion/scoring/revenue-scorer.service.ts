import { Injectable, Logger, Inject } from '@nestjs/common';
import { FeatureStoreService } from '../../feature-store/feature-store.service';
import { UserFeatureSnapshot } from 'src/feature-store/entities/user-feature.entity';
import { Redis } from 'ioredis';
import { REDIS_CLIENT } from 'src/redis/redis.constants';
import { VECTOR_DIMS } from 'src/feature-store/feature-store.constan';

export interface RevenueScore {
  userId: number;
  candidateId: number;
  compatibilityScore: number;
  decisionScore: number;
  expectedRevenue: number;
  revenueEvidenceAvailable: boolean;
  components: {
    mutualPreferenceFit: number | null;
    profileFit: number | null;
    personalityFit: number | null;
    personalitySignalType: 'tier_c' | 'text_estimate_uncalibrated' | 'combined' | null;
    personalitySignalSources?: Array<'questionnaire' | 'text'>;
    behaviorFit: number | null;
    geoFit: number | null;
    trustFit: number | null;
    matchProbability: number | null;
    responseProbability: number | null;
    purchaseProbability: number | null;
    phaseMultiplier: number | null;
    businessSignal: number | null;
  };
  confidence: number;
}

@Injectable()
export class RevenueScorerService {
  private readonly logger = new Logger(RevenueScorerService.name);

  private readonly DEFAULT_PHASE_MULTIPLIERS: Record<string, number> = {
    cold_cold: 0.9,
    cold_warm: 0.95,
    cold_hot: 1,
    warm_cold: 0.9,
    warm_warm: 1,
    warm_hot: 1.05,
    hot_cold: 0.9,
    hot_warm: 1,
    hot_hot: 1.05,
  };

  constructor(
    private readonly featureStore: FeatureStoreService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async scoreBatch(
    userId: number,
    candidateIds: number[],
    _semanticScores: Map<number, number> = new Map(),
  ): Promise<RevenueScore[]> {
    const safeUserId = Number(userId);

    if (!Number.isSafeInteger(safeUserId) || safeUserId <= 0) {
      return [];
    }

    const uniqueCandidateIds = [
      ...new Set(
        (candidateIds ?? [])
          .map(Number)
          .filter(
            (id) => Number.isSafeInteger(id) && id > 0 && id !== safeUserId,
          ),
      ),
    ];

    if (uniqueCandidateIds.length === 0) return [];

    // FeatureStoreService is the single consent/provenance gate. It exposes
    // Tier-C signals or current, independently consented text estimates and
    // zeroes everything else before pairwise scoring.
    const allFeatures = await this.featureStore.getBatchFeatures([
      safeUserId,
      ...uniqueCandidateIds,
    ]);

    const featuresMap = new Map<number, UserFeatureSnapshot>();

    for (const [key, value] of allFeatures.entries()) {
      const id = Number(key);

      if (Number.isSafeInteger(id)) {
        featuresMap.set(id, value);
      }
    }

    const userFeatures = this.prepareSnapshot(featuresMap.get(safeUserId));

    if (!userFeatures) {
      this.logger.warn(
        `Missing or invalid feature snapshot for user ${safeUserId}; skipping scoring`,
      );
      return [];
    }

    const eligibleCandidateIds = uniqueCandidateIds.filter((candidateId) =>
      this.prepareSnapshot(featuresMap.get(candidateId)),

    );

    if (eligibleCandidateIds.length === 0) return [];

    const scores = await Promise.all(
      eligibleCandidateIds.map(
        async (candidateId): Promise<RevenueScore | null> => {
          const candidate = this.prepareSnapshot(featuresMap.get(candidateId))!;

          // Missing evidence is represented by null, never by a neutral 0.5.
          // Text estimates are compared only with text estimates and carry 0.05 weight.
          const mutualPreferenceFit = this.calculateMutualPreferenceFit(
            userFeatures,
            candidate,
          );

          const profileFit = this.cosine01(
            userFeatures.profileVector,
            candidate.profileVector,
          );

          const allAxes = [
            'openness',
            'conscientiousness',
            'extraversion',
            'agreeableness',
            'neuroticism',
          ];
          const userQuestionnaireEligible =
            userFeatures.personalityQuestionnaireSignalEligible ??
            (userFeatures.personalityMatchingEligible === true ||
              (userFeatures.personalitySignalEligible === true &&
                userFeatures.personalitySignalType === 'tier_c'));
          const candidateQuestionnaireEligible =
            candidate.personalityQuestionnaireSignalEligible ??
            (candidate.personalityMatchingEligible === true ||
              (candidate.personalitySignalEligible === true &&
                candidate.personalitySignalType === 'tier_c'));
          const userQuestionnaireVector =
            userFeatures.personalityQuestionnaireVector ??
            (userQuestionnaireEligible ? userFeatures.personalityVector : undefined);
          const candidateQuestionnaireVector =
            candidate.personalityQuestionnaireVector ??
            (candidateQuestionnaireEligible ? candidate.personalityVector : undefined);
          const userQuestionnaireDimensions =
            userFeatures.personalityQuestionnaireDimensions ??
            (userQuestionnaireEligible ? allAxes : []);
          const candidateQuestionnaireDimensions =
            candidate.personalityQuestionnaireDimensions ??
            (candidateQuestionnaireEligible ? allAxes : []);
          const questionnaireDimensions = userQuestionnaireDimensions.filter(
            (axis) => candidateQuestionnaireDimensions.includes(axis),
          );
          const questionnaireFit =
            userQuestionnaireEligible &&
            candidateQuestionnaireEligible &&
            questionnaireDimensions.length >= 3 &&
            this.hasPersonalityEvidence(userQuestionnaireVector) &&
            this.hasPersonalityEvidence(candidateQuestionnaireVector)
              ? this.vectorAgreement(
                  userQuestionnaireVector!,
                  candidateQuestionnaireVector!,
                  questionnaireDimensions,
                )
              : null;

          const userTextEligible =
            userFeatures.personalityTextSignalEligible ??
            (userFeatures.personalitySignalEligible === true &&
              userFeatures.personalitySignalType === 'text_estimate_uncalibrated');
          const candidateTextEligible =
            candidate.personalityTextSignalEligible ??
            (candidate.personalitySignalEligible === true &&
              candidate.personalitySignalType === 'text_estimate_uncalibrated');
          const userTextVector =
            userFeatures.personalityTextVector ??
            (userTextEligible ? userFeatures.personalityVector : undefined);
          const candidateTextVector =
            candidate.personalityTextVector ??
            (candidateTextEligible ? candidate.personalityVector : undefined);
          const userTextDimensions =
            userFeatures.personalityTextDimensions ??
            (userTextEligible ? userFeatures.personalitySignalDimensions ?? [] : []);
          const candidateTextDimensions =
            candidate.personalityTextDimensions ??
            (candidateTextEligible ? candidate.personalitySignalDimensions ?? [] : []);
          const textDimensions = userTextDimensions.filter((axis) =>
            candidateTextDimensions.includes(axis),
          );
          const textFit =
            userTextEligible &&
            candidateTextEligible &&
            textDimensions.length >= 3 &&
            this.hasPersonalityEvidence(userTextVector) &&
            this.hasPersonalityEvidence(candidateTextVector)
              ? this.vectorAgreement(
                  userTextVector!,
                  candidateTextVector!,
                  textDimensions,
                )
              : null;

          // Each source is compared only with the same source from the other
          // user. If both pairs qualify, both contribute with their existing
          // source-specific weights; neither source masks the other.
          const personalitySignalSources: Array<'questionnaire' | 'text'> = [
            ...(questionnaireFit === null ? [] : ['questionnaire' as const]),
            ...(textFit === null ? [] : ['text' as const]),
          ];
          const personalitySignalType =
            personalitySignalSources.length === 2
              ? 'combined'
              : questionnaireFit !== null
                ? 'tier_c'
                : textFit !== null
                  ? 'text_estimate_uncalibrated'
                  : null;
          const personalityWeight =
            (questionnaireFit === null ? 0 : 0.15) +
            (textFit === null ? 0 : 0.05);
          const personalityFit =
            personalityWeight > 0
              ? ((questionnaireFit ?? 0) * (questionnaireFit === null ? 0 : 0.15) +
                  (textFit ?? 0) * (textFit === null ? 0 : 0.05)) /
                personalityWeight
              : null;

          const behaviorFit = this.cosine01(
            userFeatures.behaviorVector,
            candidate.behaviorVector,
          );

          const geoFit = this.calculateGeoFit(
            userFeatures.geoVector,
            candidate.geoVector,
          );

          // Only observed relationship evidence participates in compatibility.
          // Trust defaults, phase priors and commercial probabilities are excluded.
          const weightedFeatures = [
            { value: mutualPreferenceFit, weight: 0.35 },
            { value: profileFit, weight: 0.15 },
            { value: personalityFit, weight: personalityWeight },
            { value: behaviorFit, weight: 0.1 },
            { value: geoFit, weight: 0.1 },
          ];

          // Confidence measures coverage of the feature weights applicable
          // to this pair. Text estimates use their own limited weight (0.05);
          // they must not inherit the unavailable Tier-C weight (0.15).
          const totalFeatureWeight =
            0.35 + 0.15 + 0.1 + 0.1 + personalityWeight;
          const availableWeight = weightedFeatures.reduce(
            (total, feature) =>
              feature.value === null ? total : total + feature.weight,
            0,
          );

          // A candidate with no comparable evidence must not receive a synthetic score.
          if (availableWeight === 0) {
            return null;
          }

          const weightedTotal = weightedFeatures.reduce(
            (total, feature) =>
              feature.value === null
                ? total
                : total + feature.value * feature.weight,
            0,
          );

          const compatibilityScore = this.clamp(
            weightedTotal / availableWeight,
            0,
            1,
          );

          // Snapshot currently has no provenance/counter fields proving that
          // commercial rates are observed rather than default zero values.
          // Keep revenue outputs unavailable until that provenance is persisted.
          const matchProbability: number | null = null;
          const responseProbability: number | null = null;
          const purchaseProbability: number | null = null;
          const revenueEvidenceAvailable = false;
          const expectedRevenue = 0;
          const businessSignal: number | null = null;

          // Monetization, trust and phase do not alter relationship compatibility.
          const decisionScore = compatibilityScore;

          const confidence = this.calculateConfidence(
            availableWeight,
            totalFeatureWeight,
          );

          return {
            userId: safeUserId,
            candidateId,
            compatibilityScore,
            decisionScore,
            expectedRevenue,
            revenueEvidenceAvailable,
            components: {
              mutualPreferenceFit,
              profileFit,
              personalityFit,
              personalitySignalType:
                personalityFit === null ? null : personalitySignalType,
              personalitySignalSources,
              behaviorFit,
              geoFit,
              trustFit: null,
              matchProbability,
              responseProbability,
              purchaseProbability,
              phaseMultiplier: null,
              businessSignal,
            },
            confidence,
          };
        },
      ),
    );

    const validScores = scores
      .filter((score): score is RevenueScore => score !== null)
      .sort((a, b) => b.decisionScore - a.decisionScore);

    this.logger.log(
      `LIVE_TRACE scoring user=${safeUserId} candidates=${uniqueCandidateIds.length} scored=${validScores.length}`,
    );

    return validScores;
  }

  private isValidVector(value: unknown, dimension: number): value is number[] {
    return (
      Array.isArray(value) &&
      value.length === dimension &&
      value.every((item) => typeof item === 'number' && Number.isFinite(item))
    );
  }

  private prepareSnapshot(
    snapshot?: UserFeatureSnapshot,
  ): UserFeatureSnapshot | null {
    if (
      !snapshot ||
      !this.isValidVector(snapshot.profileVector, VECTOR_DIMS.profile)
    ) {
      return null;
    }

    return {
      ...snapshot,
      // Legacy combined preferenceVector is not positive-preference evidence.
      preferenceVector: this.isValidVector(
        snapshot.preferenceVector,
        VECTOR_DIMS.preference,
      )
        ? snapshot.preferenceVector
        : undefined,
      positivePreferenceVector: this.isValidVector(
        snapshot.positivePreferenceVector,
        VECTOR_DIMS.preference,
      )
        ? snapshot.positivePreferenceVector
        : undefined,
      positivePreferenceCount:
        Number.isSafeInteger(snapshot.positivePreferenceCount) &&
        snapshot.positivePreferenceCount > 0
          ? snapshot.positivePreferenceCount
          : 0,
      personalityVector: this.isValidVector(
        snapshot.personalityVector,
        VECTOR_DIMS.personality,
      )
        ? snapshot.personalityVector
        : undefined,
      behaviorVector: this.isValidVector(
        snapshot.behaviorVector,
        VECTOR_DIMS.behavior,
      )
        ? snapshot.behaviorVector
        : undefined,
      geoVector: this.isValidVector(snapshot.geoVector, VECTOR_DIMS.geo)
        ? snapshot.geoVector
        : undefined,
    };
  }

  private hasUsableVector(vector: number[], expectedLength: number): boolean {
    return (
      Array.isArray(vector) &&
      vector.length === expectedLength &&
      vector.every(Number.isFinite) &&
      vector.some((value) => value !== 0)
    );
  }

  private isProbability(value: unknown): value is number {
    return (
      typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 1
    );
  }

  private calculateMutualPreferenceFit(
    user: UserFeatureSnapshot,
    candidate: UserFeatureSnapshot,
  ): number | null {
    // Only explicit, counted positive-preference evidence is eligible.
    // Legacy combined vectors and negative preferences are never substituted.
    if (
      (user.positivePreferenceCount ?? 0) <= 0 ||
      (candidate.positivePreferenceCount ?? 0) <= 0 ||
      !this.isValidVector(
        user.positivePreferenceVector,
        VECTOR_DIMS.preference,
      ) ||
      !this.isValidVector(
        candidate.positivePreferenceVector,
        VECTOR_DIMS.preference,
      )
    ) {
      return null;
    }

    const userLikesCandidate = this.cosine01(
      user.positivePreferenceVector,
      candidate.profileVector,
    );

    const candidateLikesUser = this.cosine01(
      candidate.positivePreferenceVector,
      user.profileVector,
    );

    if (userLikesCandidate === null || candidateLikesUser === null) {
      return null;
    }

    return Math.sqrt(
      Math.max(0, userLikesCandidate) * Math.max(0, candidateLikesUser),
    );
  }

  private calculateGeoFit(a?: number[], b?: number[]): number | null {
    // [0, 0] is the current FeatureStore sentinel for unavailable coordinates.
    if (
      !this.isValidVector(a, VECTOR_DIMS.geo) ||
      !this.isValidVector(b, VECTOR_DIMS.geo) ||
      a.every((value) => value === 0) ||
      b.every((value) => value === 0)
    ) {
      return null;
    }

    const latA = this.clamp(a[0], -1, 1);
    const lngA = this.clamp(a[1], -1, 1);
    const latB = this.clamp(b[0], -1, 1);
    const lngB = this.clamp(b[1], -1, 1);

    const distance = Math.sqrt((latA - latB) ** 2 + (lngA - lngB) ** 2);

    return this.clamp(Math.exp(-distance * 1.5), 0, 1);
  }

  private hasPersonalityEvidence(vector?: number[]): boolean {
    return (
      this.isValidVector(vector, VECTOR_DIMS.personality) &&
      vector.some((value) => value !== 0)
    );
  }

  private vectorAgreement(
    a: number[],
    b: number[],
    dimensions: string[],
  ): number {
    const axes = [
      'openness',
      'conscientiousness',
      'extraversion',
      'agreeableness',
      'neuroticism',
    ];
    if (
      a.length !== axes.length ||
      b.length !== axes.length ||
      !a.every(Number.isFinite) ||
      !b.every(Number.isFinite) ||
      dimensions.length < 3
    ) {
      return 0;
    }

    const indices = dimensions
      .map((axis) => axes.indexOf(axis))
      .filter((index) => index >= 0);
    if (indices.length < 3) return 0;

    const totalDifference = indices.reduce(
      (total, index) =>
        total +
        Math.abs(this.clamp(a[index], 0, 1) - this.clamp(b[index], 0, 1)),
      0,
    );

    return this.clamp(1 - totalDifference / indices.length, 0, 1);
  }

  private cosine01(a?: number[], b?: number[]): number | null {
    if (
      !Array.isArray(a) ||
      !Array.isArray(b) ||
      a.length === 0 ||
      a.length !== b.length ||
      !a.every(Number.isFinite) ||
      !b.every(Number.isFinite)
    ) {
      return null;
    }

    let dot = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    const denominator = Math.sqrt(normA) * Math.sqrt(normB);

    // A zero vector carries no directional similarity evidence.
    if (denominator === 0) return null;

    return this.clamp((dot / denominator + 1) / 2, 0, 1);
  }


  private calculateConfidence(
    availableWeight: number,
    totalWeight: number,
  ): number {
    if (
      !Number.isFinite(availableWeight) ||
      !Number.isFinite(totalWeight) ||
      totalWeight <= 0
    ) {
      return 0;
    }

    // Confidence is weighted coverage of the evidence actually available.
    return this.clamp(availableWeight / totalWeight, 0, 1);

  }

  private async getPhaseMultiplier(
    userPhase: string,
    candidatePhase: string,
  ): Promise<number> {
    const key = `${userPhase}_${candidatePhase}`;
    const redisKey = `revenue:phase:${key}`;

    try {
      const stored = await this.redis.get(redisKey);

      if (stored !== null) {
        const parsed = Number(stored);

        if (Number.isFinite(parsed)) {
          return this.clamp(parsed, 0.1, 2);
        }
      }

      const fallback = this.DEFAULT_PHASE_MULTIPLIERS[key] ?? 1;

      await this.redis.set(redisKey, String(fallback), 'EX', 86400);

      return fallback;
    } catch (error) {
      this.logger.warn(
        `Phase multiplier lookup failed for ${key}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );

      return this.DEFAULT_PHASE_MULTIPLIERS[key] ?? 1;
    }
  }

  async adjustPhaseMultiplier(
    userPhase: string,
    candidatePhase: string,
    reward: number,
  ): Promise<void> {
    const key = `${userPhase}_${candidatePhase}`;
    const current = await this.getPhaseMultiplier(userPhase, candidatePhase);

    const safeReward = this.clamp(Number(reward) || 0, -1, 1);

    const newValue = this.clamp(current + 0.005 * safeReward, 0.1, 2);

    await this.redis.set(`revenue:phase:${key}`, String(newValue), 'EX', 86400);

    this.logger.log(
      `Phase multiplier ${key}: ${current.toFixed(3)} -> ${newValue.toFixed(3)}`,
    );
  }


  private clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;

    return Math.max(min, Math.min(max, value));
  }
}
