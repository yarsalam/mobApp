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
  components: {
    mutualPreferenceFit: number;
    profileFit: number;
    personalityFit: number;
    behaviorFit: number;
    geoFit: number;
    trustFit: number;
    matchProbability: number;
    responseProbability: number;
    purchaseProbability: number;
    phaseMultiplier: number;
    businessSignal: number;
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

    // FeatureStoreService is the single consent gate: it zeroes personality
    // vectors unless both current consent and a complete validated assessment
    // are present. Keeping eligibility lookup there avoids duplicate reads and
    // inconsistent consent snapshots within one scoring batch.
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
      eligibleCandidateIds.map(async (candidateId): Promise<RevenueScore> => {
        const candidate = this.prepareSnapshot(featuresMap.get(candidateId))!;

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

        const personalityEligible =
          this.hasPersonalityEvidence(userFeatures.personalityVector) &&
          this.hasPersonalityEvidence(candidate.personalityVector);
        const personalityFit = personalityEligible
          ? this.vectorAgreement(
              userFeatures.personalityVector ?? [],
              candidate.personalityVector ?? [],
            )
          : 0;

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

        const activeWeightTotal = personalityEligible ? 1 : 0.85;
        const compatibilityScore = this.clamp(
          (mutualPreferenceFit * 0.35 +
            profileFit * 0.15 +
            (personalityEligible ? personalityFit * 0.15 : 0) +
            behaviorFit * 0.1 +
            geoFit * 0.1 +
            trustFit * 0.05 +
            probabilityFit * 0.07 +
            phaseFit * 0.03) / activeWeightTotal,
          0,
          1,
        );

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

        const confidence = this.calculateConfidence(userFeatures, candidate, personalityEligible);

        return {
          userId: safeUserId,
          candidateId,
          compatibilityScore,
          decisionScore,
          expectedRevenue,
          components: {
            mutualPreferenceFit,
            profileFit,
            personalityFit,
            behaviorFit,
            geoFit,
            trustFit,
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

  private isValidVector(value: unknown, dimension: number): value is number[] {
    return (
      Array.isArray(value) &&
      value.length === dimension &&
      value.every(
        (item) => typeof item === 'number' && Number.isFinite(item),
      )
    );
  }

  private prepareSnapshot(
    snapshot?: UserFeatureSnapshot,
  ): UserFeatureSnapshot | null {
    if (!snapshot || !this.isValidVector(snapshot.profileVector, VECTOR_DIMS.profile)) {
      return null;
    }

    return {
      ...snapshot,
      preferenceVector: this.isValidVector(
        snapshot.preferenceVector,
        VECTOR_DIMS.preference,
      )
        ? snapshot.preferenceVector
        : undefined,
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

  private hasPersonalityEvidence(vector?: number[]): boolean {
    return (
      this.isValidVector(vector, VECTOR_DIMS.personality) &&
      vector.some((value) => value !== 0)
    );
  }

  private vectorAgreement(a: number[], b: number[]): number {
    if (!a.length || !b.length) return 0.5;

    // All-zero personality segment means no validated questionnaire evidence.
    // Treat the missing comparison neutrally instead of rewarding two unknowns.
    const hasUsableValues = (vector: number[]) =>
      vector.some((value) => Number.isFinite(value) && value !== 0);
    if (!hasUsableValues(a) || !hasUsableValues(b)) return 0.5;

    const length = Math.min(a.length, b.length);

    if (length === 0) return 0.5;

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
    const parsed = Number(value);

    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
      return fallback;
    }

    return parsed;
  }

  private calculateConfidence(
    user: UserFeatureSnapshot,
    candidate: UserFeatureSnapshot,
    personalityEligible: boolean,
  ): number {
    const personalityHasEvidence = (vector?: number[]) =>
      this.isValidVector(vector, VECTOR_DIMS.personality) &&
      vector.some((value) => value !== 0);

    const checks = [
      this.isValidVector(user.profileVector, VECTOR_DIMS.profile) &&
        this.isValidVector(candidate.profileVector, VECTOR_DIMS.profile),
      this.isValidVector(user.preferenceVector, VECTOR_DIMS.preference) &&
        this.isValidVector(candidate.preferenceVector, VECTOR_DIMS.preference),
      personalityEligible &&
        personalityHasEvidence(user.personalityVector) &&
        personalityHasEvidence(candidate.personalityVector),
      this.isValidVector(user.behaviorVector, VECTOR_DIMS.behavior) &&
        this.isValidVector(candidate.behaviorVector, VECTOR_DIMS.behavior),
      this.isValidVector(user.geoVector, VECTOR_DIMS.geo) &&
        this.isValidVector(candidate.geoVector, VECTOR_DIMS.geo),
    ];

    const available = checks.filter(Boolean).length;

    return this.clamp(0.25 + (available / checks.length) * 0.75, 0, 1);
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
