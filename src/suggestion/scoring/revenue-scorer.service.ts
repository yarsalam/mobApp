import { Injectable, Logger, Inject } from '@nestjs/common';
import { FeatureStoreService } from '../../feature-store/feature-store.service';
import { UserFeatureSnapshot } from 'src/feature-store/entities/user-feature.entity';
import { Redis } from 'ioredis';
import { REDIS_CLIENT } from 'src/redis/redis.constants';

export interface RevenueScore {
  userId: number;
  candidateId: number;
  compatibilityScore: number;
  decisionScore: number;
  expectedRevenue: number;
  components: {
    mutualPreferenceFit: number;
    mutualPreferenceIncluded: boolean;
    profileFit: number;
    profileIncluded: boolean;
    personalityFit: number;
    personalityIncluded: boolean;
    semanticFit: number;
    semanticIncluded: boolean;
    behaviorFit: number;
    behaviorIncluded: boolean;
    geoFit: number;
    geoIncluded: boolean;
    trustFit: number;
    trustIncluded: boolean;
    probabilityIncluded: boolean;
    phaseIncluded: boolean;
    matchProbability: number;
    responseProbability: number;
    purchaseProbability: number;
    phaseMultiplier: number;
    businessSignal: number;
  };
  confidence: number;
}

const FALLBACK_SNAPSHOT: Partial<UserFeatureSnapshot> = {
  profileVector: [],
  preferenceVector: [],
  positivePreferenceVector: [],
  negativePreferenceVector: [],
  behaviorVector: [],
  personalityVector: [],
  geoVector: [],
  responseProbability: 0.3,
  purchaseProbability: 0.1,
  matchProbability: 0.2,
  avgLTV: 0,
  phase: 'cold',
  trustScore: 50,
};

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
    semanticScores: Map<number, number> = new Map(),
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

    const userFeatures =
      featuresMap.get(safeUserId) ?? (FALLBACK_SNAPSHOT as UserFeatureSnapshot);

    if (!featuresMap.has(safeUserId)) {
      this.logger.warn(
        `Missing feature snapshot for user ${safeUserId}; using fallback features`,
      );
    }

    /*
     * Cache محلی برای همین batch:
     * چند کاندید با ترکیب فاز یکسان فقط یک بار ضریب فاز را می‌خوانند.
     */
    const phaseCache = new Map<string, Promise<number>>();

    const getCachedPhaseMultiplier = (
      userPhase: string,
      candidatePhase: string,
    ): Promise<number> => {
      const key = `${userPhase}_${candidatePhase}`;

      let pending = phaseCache.get(key);

      if (!pending) {
        pending = this.getPhaseMultiplier(userPhase, candidatePhase);

        phaseCache.set(key, pending);
      }

      return pending;
    };

    const scores = await Promise.all(
      uniqueCandidateIds.map(async (candidateId): Promise<RevenueScore> => {
        const candidate =
          featuresMap.get(candidateId) ??
          (FALLBACK_SNAPSHOT as UserFeatureSnapshot);

        const userPhase = userFeatures.phase ?? 'cold';
        const candidatePhase = candidate.phase ?? 'cold';

        const [mutualPreferenceFit, phaseMultiplier] = await Promise.all([
          Promise.resolve(
            this.calculateMutualPreferenceFit(userFeatures, candidate),
          ),
          getCachedPhaseMultiplier(userPhase, candidatePhase),
        ]);

        const profileFit = this.cosine01(
          userFeatures.profileVector ?? [],
          candidate.profileVector ?? [],
        );

        const userPersonality = userFeatures.personalityVector ?? [];
        const candidatePersonality = candidate.personalityVector ?? [];
        const personalityIncluded =
          userFeatures.personalityMatchingEligible === true &&
          candidate.personalityMatchingEligible === true &&
          userPersonality.length === 5 &&
          candidatePersonality.length === 5 &&
          userPersonality.every(Number.isFinite) &&
          candidatePersonality.every(Number.isFinite);
        const personalityFit = personalityIncluded
          ? this.vectorAgreement(userPersonality, candidatePersonality)
          : 0;
        const semanticScore = semanticScores.get(candidateId);
        const semanticIncluded = this.isProbability(semanticScore);
        const semanticFit = semanticIncluded ? (semanticScore as number) : 0;

        const behaviorFit = this.cosine01(
          userFeatures.behaviorVector ?? [],
          candidate.behaviorVector ?? [],
        );

        const geoFit = this.calculateGeoFit(
          userFeatures.geoVector ?? [],
          candidate.geoVector ?? [],
        );

        const trustFit = this.clamp(
          this.safeNumber(candidate.trustScore, 50) / 100,
          0,
          1,
        );

        const matchProbability = this.probability(
          candidate.matchProbability,
          0.2,
        );

        const responseProbability = this.probability(
          candidate.responseProbability,
          0.3,
        );

        const purchaseProbability = this.probability(
          candidate.purchaseProbability,
          0.1,
        );

        const probabilityFit =
          matchProbability * 0.5 + responseProbability * 0.5;

        const phaseFit = this.clamp(phaseMultiplier / 1.05, 0, 1);

        // One shared scorer is used for every pair. Personality contributes
        // only when BOTH users have current tier-C validation and independent
        // Matching consent; otherwise its 0.15 weight is removed and the
        // remaining weights are normalized back to 1.0.
        const userPreference = userFeatures.preferenceVector?.length
          ? userFeatures.preferenceVector
          : (userFeatures.profileVector ?? []);
        const candidatePreference = candidate.preferenceVector?.length
          ? candidate.preferenceVector
          : (candidate.profileVector ?? []);
        const mutualPreferenceAvailable =
          this.hasUsableVector(userPreference, 10) &&
          this.hasUsableVector(candidatePreference, 10) &&
          this.hasUsableVector(userFeatures.profileVector ?? [], 10) &&
          this.hasUsableVector(candidate.profileVector ?? [], 10);
        const profileAvailable =
          this.hasUsableVector(userFeatures.profileVector ?? [], 10) &&
          this.hasUsableVector(candidate.profileVector ?? [], 10);
        const behaviorAvailable =
          this.hasUsableVector(userFeatures.behaviorVector ?? [], 5) &&
          this.hasUsableVector(candidate.behaviorVector ?? [], 5);
        const geoAvailable =
          this.hasUsableVector(userFeatures.geoVector ?? [], 2) &&
          this.hasUsableVector(candidate.geoVector ?? [], 2);
        const trustAvailable =
          featuresMap.has(candidateId) &&
          typeof candidate.trustScore === 'number' &&
          Number.isFinite(candidate.trustScore) &&
          candidate.trustScore >= 0 &&
          candidate.trustScore <= 100;
        const probabilityAvailable =
          featuresMap.has(candidateId) &&
          this.isProbability(candidate.matchProbability) &&
          this.isProbability(candidate.responseProbability);
        const phaseAvailable =
          featuresMap.has(safeUserId) &&
          featuresMap.has(candidateId) &&
          ['cold', 'warm', 'hot'].includes(userPhase) &&
          ['cold', 'warm', 'hot'].includes(candidatePhase);

        // Only evidence-backed components participate. When personality is
        // unavailable for either side, it is omitted and all remaining
        // available components are renormalized over their actual total weight.
        const activeWeights = {
          ...(mutualPreferenceAvailable ? { mutualPreferenceFit: 0.3 } : {}),
          ...(profileAvailable ? { profileFit: 0.1 } : {}),
          ...(semanticIncluded ? { semanticFit: 0.15 } : {}),
          ...(personalityIncluded ? { personalityFit: 0.15 } : {}),
          ...(behaviorAvailable ? { behaviorFit: 0.1 } : {}),
          ...(geoAvailable ? { geoFit: 0.1 } : {}),
          ...(trustAvailable ? { trustFit: 0.05 } : {}),
          ...(probabilityAvailable ? { probabilityFit: 0.02 } : {}),
          ...(phaseAvailable ? { phaseFit: 0.03 } : {}),
        };
        const activeWeightTotal = Object.values(activeWeights).reduce(
          (sum, weight) => sum + weight,
          0,
        );
        const weightedScore =
          (mutualPreferenceAvailable
            ? mutualPreferenceFit * (activeWeights.mutualPreferenceFit ?? 0)
            : 0) +
          (profileAvailable ? profileFit * (activeWeights.profileFit ?? 0) : 0) +
          (semanticIncluded ? semanticFit * (activeWeights.semanticFit ?? 0) : 0) +
          (personalityIncluded
            ? personalityFit * (activeWeights.personalityFit ?? 0)
            : 0) +
          (behaviorAvailable
            ? behaviorFit * (activeWeights.behaviorFit ?? 0)
            : 0) +
          (geoAvailable ? geoFit * (activeWeights.geoFit ?? 0) : 0) +
          (trustAvailable ? trustFit * (activeWeights.trustFit ?? 0) : 0) +
          (probabilityAvailable
            ? probabilityFit * (activeWeights.probabilityFit ?? 0)
            : 0) +
          (phaseAvailable ? phaseFit * (activeWeights.phaseFit ?? 0) : 0);
        const compatibilityScore =
          activeWeightTotal > 0
            ? this.clamp(weightedScore / activeWeightTotal, 0, 1)
            : 0;

        const ltv = Math.max(0, this.safeNumber(candidate.avgLTV, 0));

        // اگر LTV معتبر نداریم، درآمد موردانتظار را صفر نگه می‌داریم.
        // مقدار جایگزین 1 باعث ساختن سیگنال درآمد مصنوعی می‌شد.
        const expectedRevenue =
          ltv > 0
            ? matchProbability * responseProbability * purchaseProbability * ltv
            : 0;

        // Monetization is retained as a separate business-intelligence signal.
        // It must never improve or reduce a person's match ranking.
        const businessSignal =
          ltv > 0 ? this.clamp(Math.log1p(expectedRevenue) / 10, 0, 1) : 0;

        // Candidate ordering is exclusively relationship compatibility.
        // Revenue, LTV and purchase probability are intentionally excluded.
        const decisionScore = compatibilityScore;

        const confidence = this.calculateConfidence(userFeatures, candidate, semanticIncluded);

        return {
          userId: safeUserId,
          candidateId,
          compatibilityScore,
          decisionScore,
          expectedRevenue,
          components: {
            mutualPreferenceFit,
            mutualPreferenceIncluded: mutualPreferenceAvailable,
            profileFit,
            profileIncluded: profileAvailable,
            personalityFit,
            personalityIncluded,
            semanticFit,
            semanticIncluded,
            behaviorFit,
            behaviorIncluded: behaviorAvailable,
            geoFit,
            geoIncluded: geoAvailable,
            trustFit,
            trustIncluded: trustAvailable,
            probabilityIncluded: probabilityAvailable,
            phaseIncluded: phaseAvailable,
            matchProbability,
            responseProbability,
            purchaseProbability,
            phaseMultiplier,
            businessSignal,
          },
          confidence,
        };
      }),
    );

    return scores.sort((a, b) => b.decisionScore - a.decisionScore);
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
  ): number {
    const userPreference = user.preferenceVector?.length
      ? user.preferenceVector
      : (user.profileVector ?? []);

    const candidatePreference = candidate.preferenceVector?.length
      ? candidate.preferenceVector
      : (candidate.profileVector ?? []);

    const userLikesCandidate = this.cosine01(
      userPreference,
      candidate.profileVector ?? [],
    );

    const candidateLikesUser = this.cosine01(
      candidatePreference,
      user.profileVector ?? [],
    );

    return Math.sqrt(
      Math.max(0, userLikesCandidate) * Math.max(0, candidateLikesUser),
    );
  }

  private calculateGeoFit(a: number[], b: number[]): number {
    if (a.length < 2 || b.length < 2) return 0.5;

    const latA = this.clamp(a[0], -1, 1);
    const lngA = this.clamp(a[1], -1, 1);
    const latB = this.clamp(b[0], -1, 1);
    const lngB = this.clamp(b[1], -1, 1);

    const distance = Math.sqrt((latA - latB) ** 2 + (lngA - lngB) ** 2);

    return this.clamp(Math.exp(-distance * 1.5), 0, 1);
  }

  private vectorAgreement(a: number[], b: number[]): number {
    if (
      a.length !== 5 ||
      b.length !== 5 ||
      !a.every(Number.isFinite) ||
      !b.every(Number.isFinite)
    ) {
      return 0;
    }

    const length = 5;

    let totalDifference = 0;

    for (let i = 0; i < length; i++) {
      totalDifference += Math.abs(
        this.clamp(a[i], 0, 1) - this.clamp(b[i], 0, 1),
      );
    }

    return this.clamp(1 - totalDifference / length, 0, 1);
  }

  private cosine01(a: number[], b: number[]): number {
    if (!a.length || !b.length) return 0.5;

    const length = Math.min(a.length, b.length);

    let dot = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < length; i++) {
      const av = this.safeNumber(a[i], 0);
      const bv = this.safeNumber(b[i], 0);

      dot += av * bv;
      normA += av * av;
      normB += bv * bv;
    }

    const denominator = Math.sqrt(normA) * Math.sqrt(normB);

    if (!denominator) return 0.5;

    return this.clamp((dot / denominator + 1) / 2, 0, 1);
  }

  private probability(value: unknown, fallback: number): number {
    return this.isProbability(value) ? value : fallback;
  }

  private calculateConfidence(
    user: UserFeatureSnapshot,
    candidate: UserFeatureSnapshot,
    semanticAvailable = false,
  ): number {
    const available = [
      this.hasUsableVector(user.profileVector ?? [], 10) &&
        this.hasUsableVector(candidate.profileVector ?? [], 10),
      this.hasUsableVector(
        user.preferenceVector?.length ? user.preferenceVector : user.profileVector ?? [],
        10,
      ) &&
        this.hasUsableVector(
          candidate.preferenceVector?.length
            ? candidate.preferenceVector
            : candidate.profileVector ?? [],
          10,
        ),
      user.personalityMatchingEligible === true &&
        candidate.personalityMatchingEligible === true &&
        user.personalityVector?.length === 5 &&
        candidate.personalityVector?.length === 5 &&
        user.personalityVector.every(Number.isFinite) &&
        candidate.personalityVector.every(Number.isFinite),
      this.hasUsableVector(user.behaviorVector ?? [], 5) &&
        this.hasUsableVector(candidate.behaviorVector ?? [], 5),
      this.hasUsableVector(user.geoVector ?? [], 2) &&
        this.hasUsableVector(candidate.geoVector ?? [], 2),
      semanticAvailable,
    ].filter(Boolean).length;

    return this.clamp(available / 6, 0, 1);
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

  private safeNumber(value: unknown, fallback: number): number {
    const parsed = Number(value);

    return Number.isFinite(parsed) ? parsed : fallback;
  }

  private clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;

    return Math.max(min, Math.min(max, value));
  }
}
