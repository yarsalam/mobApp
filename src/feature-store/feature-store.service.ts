import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { QdrantClient } from '@qdrant/js-client-rest';
import { QDRANT_CLIENT } from '../qdrant/qdrant.provider';
import { UserFeatureSnapshot } from './entities/user-feature.entity';
import { User } from '../users/entities/user.entity';
import { PersonalityService } from '../personality/personality.service';
import { UserMetricsService } from '../user-metrics/user-metrics.service';
import Redis from 'ioredis';
import { REDIS_CLIENT } from 'src/redis/redis.constants';
import { DataSource } from 'typeorm';
import { FeatureLearningReceipt } from './entities/feature-learning-receipt.entity';
import { FeatureWeightState } from './entities/feature-weight-state.entity';
import { QDRANT_SEMANTIC_COLLECTION } from './feature-store.constan';
import {
  buildSemanticProfileText,
  SemanticEmbeddingService,
} from './semantic-embedding.service';
import { SEMANTIC_VECTOR_DIMS } from './feature-store.constan';

import {
  CACHE_KEY_PREFIX,
  CRON_LOCK_TTL,
  DEFAULT_BEHAVIOR_WEIGHTS,
  DEFAULT_PERSONALITY_WEIGHTS,
  DEFAULT_PROFILE_WEIGHTS,
  FEATURE_CACHE_TTL,
  GEO_LAT,
  GEO_LNG,
  MAX_PREFERENCE_SIGNAL,
  PREFERENCE_DECAY,
  PREFERENCE_LEARNING_RATE,
  QDRANT_COLLECTION,
  REFRESH_CONCURRENCY,
  SEGMENT_WEIGHTS,
  VECTOR_DIMS,
} from './feature-store.constan';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface QdrantPayload {
  [key: string]: unknown;
  userId: number;
  updatedAt: string;
  phase: string;
  phaseScore: number;
  gender: string;
  city: string | null;
  trustScore: number;
  responseProbability: number;
  matchProbability: number;
  purchaseProbability: number;
  boostStrength: number;
  boostActive: boolean;
  retentionDays: number;
}

const PERSONALITY_AXES = [
  'openness',
  'conscientiousness',
  'extraversion',
  'agreeableness',
  'neuroticism',
] as const;

// ─── Service ──────────────────────────────────────────────────────────────────

@Injectable()
export class FeatureStoreService implements OnModuleInit {
  private readonly logger = new Logger(FeatureStoreService.name);

  constructor(
    @InjectRepository(UserFeatureSnapshot)
    private readonly featureRepo: Repository<UserFeatureSnapshot>,

    @InjectRepository(User)
    private readonly userRepo: Repository<User>,

    @Inject(REDIS_CLIENT)
    private readonly redis: Redis,

    private readonly personalityService: PersonalityService,
    private readonly userMetricsService: UserMetricsService,
    private readonly dataSource: DataSource,

    @Inject(QDRANT_CLIENT)
    private readonly qdrant: QdrantClient,

    private readonly semanticEmbedding: SemanticEmbeddingService,
  ) {}

  // ─── Startup ─────────────────────────────────────────────────────────────

  async onModuleInit(): Promise<void> {
    await this.ensureQdrantCollection();
    await this.ensureSemanticCollection();
  }

  private async ensureQdrantCollection(): Promise<void> {
    try {
      const result = await this.qdrant.collectionExists(QDRANT_COLLECTION);
      const exists = Boolean(result.exists);

      if (!exists) {
        await this.qdrant.createCollection(QDRANT_COLLECTION, {
          vectors: {
            size: VECTOR_DIMS.total,
            distance: 'Cosine',
          },
          optimizers_config: {
            memmap_threshold: 20_000,
          },
          hnsw_config: {
            m: 16,
            ef_construct: 200,
          },
        });

        this.logger.log(
          `Qdrant collection "${QDRANT_COLLECTION}" created (${VECTOR_DIMS.total} dims)`,
        );
      } else {
        // Collection موجود نیز باید ایندکس‌های لازم را داشته باشد.
        const info = await this.qdrant.getCollection(QDRANT_COLLECTION);
        const vectorConfig = info.config.params.vectors;

        if (
          !vectorConfig ||
          Array.isArray(vectorConfig) ||
          !('size' in vectorConfig) ||
          vectorConfig.size !== VECTOR_DIMS.total
        ) {
          this.logger.error(
            `Qdrant collection "${QDRANT_COLLECTION}" has an incompatible vector configuration. ` +
              `Expected ${VECTOR_DIMS.total} dimensions. Do not delete production data automatically.`,
          );
          return;
        }

        this.logger.log(`Qdrant collection "${QDRANT_COLLECTION}" is ready`);
      }

      await this.createPayloadIndexes();
    } catch (error) {
      this.logger.error(
        'Failed to initialize Qdrant collection/indexes',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private async createPayloadIndexes(): Promise<void> {
    const fields = [
      { name: 'userId', schema_type: 'integer' as const },
      { name: 'gender', schema_type: 'keyword' as const },
      { name: 'phase', schema_type: 'keyword' as const },
      { name: 'city', schema_type: 'keyword' as const },
      { name: 'boostActive', schema_type: 'bool' as const },
      { name: 'trustScore', schema_type: 'float' as const },
    ];

    for (const field of fields) {
      try {
        await this.qdrant.createPayloadIndex(QDRANT_COLLECTION, {
          field_name: field.name,
          field_schema: field.schema_type,
          wait: true,
        });
      } catch (error) {
        this.logger.warn(
          `Could not create/verify Qdrant payload index "${field.name}": ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
  }

  // ─── Cache Helpers ────────────────────────────────────────────────────────

  private cacheKey(userId: number): string {
    return `${CACHE_KEY_PREFIX}:${userId}`;
  }

  private async withPersonalityConsentLock<T>(
    userId: number,
    operation: (assertLockOwned: () => Promise<void>) => Promise<T>,
  ): Promise<T> {
    const lockKey = `feature-store:personality-consent:lock:${userId}`;
    const lockToken = `${Date.now()}:${Math.random()}`;
    const lockTtlSeconds = 300;
    const renewalIntervalMs = 60_000;
    const deadline = Date.now() + 30_000;

    let acquired = false;
    while (Date.now() < deadline) {
      const result = await this.redis.set(
        lockKey,
        lockToken,
        'EX',
        lockTtlSeconds,
        'NX',
      );

      if (result === 'OK') {
        acquired = true;
        break;
      }

      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    if (!acquired) {
      throw new Error(
        `Could not acquire personality consent lock for user ${userId}`,
      );
    }

    const renewalState: { error: Error | null } = { error: null };
    let renewalInFlight: Promise<void> | undefined;

    const assertLockOwned = async (): Promise<void> => {
      if (renewalState.error) {
        throw renewalState.error;
      }

      let owned: number;
      try {
        owned = Number(
          await this.redis.eval(
            `
            if redis.call("GET", KEYS[1]) == ARGV[1] then
              return 1
            end
            return 0
            `,
            1,
            lockKey,
            lockToken,
          ),
        );
      } catch (error) {
        renewalState.error = new Error(
          `Personality consent lock ownership check failed for user ${userId}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
        throw renewalState.error;
      }

      if (owned !== 1) {
        renewalState.error = new Error(
          `Personality consent lock ownership lost for user ${userId}`,
        );
        throw renewalState.error;
      }
    };

    const renewalTimer = setInterval(() => {
      if (renewalInFlight || renewalState.error) return;

      renewalInFlight = (async () => {
        try {
          const renewed = await this.redis.eval(
            `
            if redis.call("GET", KEYS[1]) == ARGV[1] then
              return redis.call("EXPIRE", KEYS[1], ARGV[2])
            end
            return 0
            `,
            1,
            lockKey,
            lockToken,
            String(lockTtlSeconds),
          );

          if (Number(renewed) !== 1) {
            renewalState.error = new Error(
              `Personality consent lock ownership lost for user ${userId}`,
            );
          }
        } catch (error) {
          renewalState.error = new Error(
            `Personality consent lock renewal failed for user ${userId}: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }
      })().finally(() => {
        renewalInFlight = undefined;
      });
    }, renewalIntervalMs);

    try {
      const result = await operation(assertLockOwned);

      if (renewalInFlight) {
        await renewalInFlight;
      }

      if (renewalState.error) {
        throw renewalState.error;
      }

      return result;
    } finally {
      clearInterval(renewalTimer);

      if (renewalInFlight) {
        await renewalInFlight;
      }

      const released = await this.redis.eval(
        `
        if redis.call("GET", KEYS[1]) == ARGV[1] then
          return redis.call("DEL", KEYS[1])
        end
        return 0
        `,
        1,
        lockKey,
        lockToken,
      );

      if (renewalState.error) {
        this.logger.error(renewalState.error.message);
      }

      if (Number(released) !== 1 && !renewalState.error) {
        this.logger.warn(
          `Personality consent lock was no longer owned during release for user ${userId}`,
        );
      }
    }
  }

  @OnEvent('personality.matching-consent.changed', { async: true })
  async handlePersonalityMatchingConsentChanged(event: {
    userId: number;
  }): Promise<void> {
    if (!Number.isSafeInteger(event?.userId) || event.userId <= 0) {
      return;
    }

    // Recompute both independent sources. Revoking one source must not
    // erase a still-consented and eligible signal from the other source.
    await this.refreshSingle(event.userId);
  }

  @Cron('*/5 * * * *')
  async getWeightArray(
    redisKey: string,
    defaults: number[],
  ): Promise<number[]> {
    const safeDefaults = defaults.map((value) =>
      Number.isFinite(value) && value >= 0.1 && value <= 10 ? value : 1,
    );

    const repo = this.dataSource.getRepository(FeatureWeightState);

    let stored = await repo.findOne({
      where: { key: redisKey },
    });

    // Existing weight rows are read-only here. Do not acquire a write lock
    // merely because a profile refresh needs to read the shared weights.
    if (!stored) {
      try {
        await repo.insert({
          key: redisKey,
          weights: [...safeDefaults],
        });
      } catch (error: unknown) {
        const duplicate = error as {
          code?: string;
          errno?: number;
          driverError?: { code?: string; errno?: number };
        };
        const driverError = duplicate.driverError ?? duplicate;

        if (driverError.code !== 'ER_DUP_ENTRY' && driverError.errno !== 1062) {
          throw error;
        }
        // Another concurrent caller created the initial row.
      }

      stored = await repo.findOne({
        where: { key: redisKey },
      });
    }

    if (!stored) {
      throw new Error(`Could not initialize feature weights: ${redisKey}`);
    }

    if (
      stored.weights.length !== safeDefaults.length ||
      !stored.weights.every(
        (value) => Number.isFinite(value) && value >= 0.1 && value <= 10,
      )
    ) {
      throw new Error(`Invalid persisted feature weights: ${redisKey}`);
    }

    // شکست Redis نباید مقدار پایدار دیتابیس را خراب کند.
    // اما خطا را پنهان نمی‌کنیم تا مشکل زیرساختی قابل مشاهده باشد.
    await this.redis.set(
      redisKey,
      JSON.stringify(stored.weights),
      'EX',
      FEATURE_CACHE_TTL,
    );

    return [...stored.weights];
  }

  // ─── Public Read API ──────────────────────────────────────────────────────

  /**
   * Personality is optional in matching. If consent/assessment eligibility
   * cannot be read, fail closed for that component without taking the entire
   * feature snapshot (and therefore ordinary recommendations) offline.
   */
  private async getSafeBatchMatchingEligibility(
    userIds: number[],
  ): Promise<Map<number, boolean>> {
    try {
      return await this.personalityService.getBatchMatchingEligibility(userIds);
    } catch (error: unknown) {
      const reason =
        error instanceof Error ? error.name : 'UnknownEligibilityError';
      this.logger.warn(
        `Personality matching eligibility unavailable; excluding personality features: ${reason}`,
      );
      return new Map<number, boolean>();
    }
  }

  private async getSafeBatchTextMatchingSignals(
    userIds: number[],
  ): Promise<
    Map<number, { scores: Record<string, number>; consentEpoch: string }>
  > {
    try {
      return await this.personalityService.getBatchTextMatchingSignals(userIds);
    } catch (error) {
      this.logger.warn(
        `Text personality signals unavailable; excluding text signals: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return new Map();
    }
  }

  private async enrichPersonalitySignals(
    features: UserFeatureSnapshot[],
    eligibility: Map<number, boolean>,
  ): Promise<Map<number, UserFeatureSnapshot>> {
    const result = new Map<number, UserFeatureSnapshot>();
    // Resolve text independently for every user. Questionnaire eligibility must
    // never suppress an independently consented text estimate.
    const textSignals = features.length
      ? await this.getSafeBatchTextMatchingSignals(
          features.map((feature) => feature.userId),
        )
      : new Map<
          number,
          { scores: Record<string, number>; consentEpoch: string }
        >();

    const weights = textSignals.size
      ? await this.getWeightArray(
          'feature:weights:personality',
          DEFAULT_PERSONALITY_WEIGHTS,
        )
      : DEFAULT_PERSONALITY_WEIGHTS;

    for (const feature of features) {
      const storedVector = feature.personalityVector;
      const validStoredVector =
        Array.isArray(storedVector) &&
        storedVector.length === VECTOR_DIMS.personality &&
        storedVector.every(
          (value) => typeof value === 'number' && Number.isFinite(value),
        );
      const questionnaireEligible =
        eligibility.get(feature.userId) === true && validStoredVector;

      const textSignal = textSignals.get(feature.userId);
      const textDimensions = textSignal
        ? PERSONALITY_AXES.filter((axis) => {
            const value = textSignal.scores[axis];
            return typeof value === 'number' && Number.isFinite(value);
          })
        : [];
      const textEligible = !!textSignal && textDimensions.length >= 3;
      const textVector = PERSONALITY_AXES.map((axis, index) => {
        const value = textEligible && textDimensions.includes(axis)
          ? textSignal!.scores[axis]
          : 0;
        return value * weights[index];
      });

      const questionnaireVector = questionnaireEligible
        ? [...storedVector!]
        : new Array(VECTOR_DIMS.personality).fill(0);
      const safeTextVector = textEligible
        ? textVector
        : new Array(VECTOR_DIMS.personality).fill(0);
      const signalSources = [
        ...(questionnaireEligible ? ['questionnaire'] : []),
        ...(textEligible ? ['text'] : []),
      ];

      result.set(feature.userId, {
        ...feature,
        // Keep legacy fields stable for consumers not yet using source-specific
        // vectors, while exposing both independently gated sources to scoring.
        personalityMatchingEligible: questionnaireEligible,
        personalityQuestionnaireSignalEligible: questionnaireEligible,
        personalityQuestionnaireVector: questionnaireVector,
        personalityQuestionnaireDimensions: questionnaireEligible
          ? [...PERSONALITY_AXES]
          : [],
        personalityTextSignalEligible: textEligible,
        personalityTextVector: safeTextVector,
        personalityTextDimensions: textEligible ? [...textDimensions] : [],
        personalityTextSignalConsentEpoch: textEligible
          ? textSignal!.consentEpoch
          : null,
        personalitySignalEligible: signalSources.length > 0,
        personalitySignalType:
          signalSources.length === 2
            ? 'combined'
            : questionnaireEligible
              ? 'tier_c'
              : textEligible
                ? 'text_estimate_uncalibrated'
                : null,
        personalitySignalConsentEpoch: textEligible
          ? textSignal!.consentEpoch
          : null,
        personalitySignalDimensions: [
          ...new Set([
            ...(questionnaireEligible ? PERSONALITY_AXES : []),
            ...(textEligible ? textDimensions : []),
          ]),
        ],
        personalityVector: questionnaireEligible
          ? questionnaireVector
          : safeTextVector,
      });
    }

    return result;
  }

  async getUserFeatures(userId: number): Promise<UserFeatureSnapshot> {
    const key = this.cacheKey(userId);
    const cached = await this.redis.get(key);

    if (cached) {
      try {
        const parsed: unknown = JSON.parse(cached);

        if (
          parsed !== null &&
          typeof parsed === 'object' &&
          'userId' in parsed &&
          (parsed as { userId: unknown }).userId === userId
        ) {
          const candidate = parsed as UserFeatureSnapshot;

          const validVector = (
            value: unknown,
            expectedLength: number,
          ): boolean =>
            value == null ||
            (Array.isArray(value) &&
              value.length === expectedLength &&
              value.every(
                (item) => typeof item === 'number' && Number.isFinite(item),
              ));

          const valid =
            validVector(candidate.profileVector, VECTOR_DIMS.profile) &&
            validVector(candidate.preferenceVector, VECTOR_DIMS.preference) &&
            validVector(
              candidate.positivePreferenceVector,
              VECTOR_DIMS.preference,
            ) &&
            validVector(
              candidate.negativePreferenceVector,
              VECTOR_DIMS.preference,
            ) &&
            validVector(candidate.behaviorVector, VECTOR_DIMS.behavior) &&
            validVector(candidate.personalityVector, VECTOR_DIMS.personality) &&
            validVector(candidate.geoVector, VECTOR_DIMS.geo);

          if (valid) {
            const eligibility = await this.getSafeBatchMatchingEligibility([
              userId,
            ]);
            const personalityMatchingEligible =
              eligibility.get(userId) === true;
            return {
              ...candidate,
              personalityMatchingEligible,
              ...(personalityMatchingEligible
                ? {}
                : {
                    personalityVector: new Array(VECTOR_DIMS.personality).fill(
                      0,
                    ),
                  }),
            };
          }
        }

        this.logger.warn(
          `Invalid cached feature snapshot for user ${userId}; reloading from database`,
        );
      } catch {
        this.logger.warn(
          `Malformed cached feature snapshot for user ${userId}; reloading from database`,
        );
      }

      await this.redis.del(key);
    }

    const features = await this.featureRepo.findOne({
      where: { userId },
    });

    if (!features) {
      throw new Error(`Feature snapshot not found for user ${userId}`);
    }

    await this.redis.set(
      key,
      JSON.stringify(features),
      'EX',
      FEATURE_CACHE_TTL,
    );

    const eligibility = await this.getSafeBatchMatchingEligibility([userId]);
    const personalityMatchingEligible = eligibility.get(userId) === true;
    return {
      ...features,
      personalityMatchingEligible,
      ...(personalityMatchingEligible
        ? {}
        : { personalityVector: new Array(VECTOR_DIMS.personality).fill(0) }),
    };
  }

  async getBatchFeatures(
    userIds: number[],
  ): Promise<Map<number, UserFeatureSnapshot>> {
    const features = await this.featureRepo.find({
      where: { userId: In(userIds) },
    });

    const eligibility = await this.getSafeBatchMatchingEligibility(userIds);

    return this.enrichPersonalitySignals(features, eligibility);
  }

  async getProfileVector(userId: number): Promise<number[]> {
    const features = await this.getUserFeatures(userId);
    const vector: unknown = features?.profileVector;

    if (
      !Array.isArray(vector) ||
      vector.length !== VECTOR_DIMS.profile ||
      !vector.every(
        (value) => typeof value === 'number' && Number.isFinite(value),
      )
    ) {
      throw new Error(
        `Invalid profile vector for user ${userId}; expected ${VECTOR_DIMS.profile} finite dimensions`,
      );
    }

    return vector;
  }

  async getPreferenceVector(userId: number): Promise<number[] | null> {
    const features = await this.getUserFeatures(userId);
    return features?.preferenceVector ?? null;
  }

  // ─── Vector Building ──────────────────────────────────────────────────────

  /**
   * ساخت بردار ترکیبی 32 بُعدی برای Qdrant.
   *
   * ترتیب 32D حفظ می‌شود؛ segment شخصیت در Retrieval همیشه صفر است و فقط
   * در scorer زوجی، پس از احراز رضایت و Tier-C هر دو طرف، استفاده می‌شود.
   *
   * مهم: preferenceVector اینجا وارد Retrieval می‌شود.
   * بدون این، یادگیری از رفتار کاربر در جستجو اثری ندارد.
   */

  buildMergedVector(
    profileVector: number[],
    preferenceVector: number[],
    behaviorVector: number[],
    personalityVector: number[],
    geoVector: number[],
  ): number[] {
    const normalizeSegment = (
      vector: number[] | null | undefined,
      expectedLength: number,
      segmentName: string,
    ): number[] => {
      if (!Array.isArray(vector) || vector.length !== expectedLength) {
        throw new Error(
          `Invalid ${segmentName} vector: expected ${expectedLength} dimensions, ` +
            `received ${Array.isArray(vector) ? vector.length : 'non-array'}`,
        );
      }

      return vector.map((value) => (Number.isFinite(value) ? value : 0));
    };

    const profile = normalizeSegment(
      profileVector,
      VECTOR_DIMS.profile,
      'profile',
    );
    const preference = normalizeSegment(
      preferenceVector,
      VECTOR_DIMS.preference,
      'preference',
    );
    const behavior = normalizeSegment(
      behaviorVector,
      VECTOR_DIMS.behavior,
      'behavior',
    );
    const geo = normalizeSegment(geoVector, VECTOR_DIMS.geo, 'geo');

    // Personality is deliberately excluded from candidate retrieval.
    // It is evaluated only in the pairwise scorer after both users pass the
    // current consent + tier-C eligibility check. A versioned Qdrant collection
    // prevents legacy indexed personality values from affecting retrieval.
    const retrievalPersonality = new Array(VECTOR_DIMS.personality).fill(0);
    void personalityVector;

    const merged = [
      ...profile.map((value) => value * SEGMENT_WEIGHTS.profile),
      ...preference.map((value) => value * SEGMENT_WEIGHTS.preference),
      ...behavior.map((value) => value * SEGMENT_WEIGHTS.behavior),
      ...retrievalPersonality,
      ...geo.map((value) => value * SEGMENT_WEIGHTS.geo),
    ];

    if (merged.length !== VECTOR_DIMS.total) {
      throw new Error(
        `Invalid merged vector size: expected ${VECTOR_DIMS.total}, got ${merged.length}`,
      );
    }

    const norm = Math.sqrt(
      merged.reduce((sum, value) => sum + value * value, 0),
    );

    if (!Number.isFinite(norm)) {
      throw new Error('Merged vector has an invalid norm');
    }

    const normalized = merged.map((value) => value / (norm || 1));

    if (!normalized.every(Number.isFinite)) {
      throw new Error('Merged vector contains non-finite values');
    }

    return normalized;
  }

  // ─── Qdrant Write ─────────────────────────────────────────────────────────

  async upsertToQdrant(
    userId: number,
    vectors: {
      profile: number[];
      preference: number[];
      behavior: number[];
      personality: number[];
      geo: number[];
    },
    snapshot: Partial<UserFeatureSnapshot>,
    user: Partial<User>,
  ): Promise<void> {
    const mergedVector = this.buildMergedVector(
      vectors.profile,
      vectors.preference,
      vectors.behavior,
      vectors.personality,
      vectors.geo,
    );

    if (
      mergedVector.length !== VECTOR_DIMS.total ||
      !mergedVector.every(Number.isFinite)
    ) {
      throw new Error(`Refusing to upsert invalid vector for user ${userId}`);
    }

    const boostActive =
      !!user.boost?.expiresAt && new Date(user.boost.expiresAt) > new Date();

    const payload: QdrantPayload = {
      userId,
      updatedAt: new Date().toISOString(),
      phase: user.phase ?? 'cold',
      phaseScore: (snapshot.phaseScore as number) ?? 0,
      gender: user.gender ?? '',
      city: user.city ?? null,
      trustScore: snapshot.trustScore ?? user.trustScore ?? 50,
      responseProbability: snapshot.responseProbability ?? 0,
      matchProbability: snapshot.matchProbability ?? 0,
      purchaseProbability: snapshot.purchaseProbability ?? 0,
      boostStrength: user.boost?.strength ?? 0,
      boostActive,
      retentionDays: snapshot.retentionDays ?? 0,
    };

    await this.qdrant.upsert(QDRANT_COLLECTION, {
      wait: true,
      points: [{ id: userId, vector: mergedVector, payload }],
    });

    this.logger.debug(`Qdrant upserted for user ${userId}`);
  }

  // ─── Cron: Batch Refresh ──────────────────────────────────────────────────

  /**
   * هر 35 دقیقه یک‌بار، کاربران فعال را refresh می‌کند.
   * برای مقیاس بزرگ‌تر باید به BullMQ event-driven تبدیل شود.
   *
   * TODO: وقتی کاربران > 10K شدند، Cron را حذف کن
   *       و به جای آن از refreshSingle (event-driven) استفاده کن.
   */
  @Cron('*/5 * * * *')
  async backfillSemanticProfilesV2(): Promise<void> {
    const lockKey = 'lock:semantic_profile_backfill_v2';
    const cursorKey = 'semantic_profile_backfill_cursor_v2';
    const completeKey = 'semantic_profile_backfill_complete_v2';
    const batchSize = 250;
    const locked = await this.redis.set(lockKey, '1', 'EX', 600, 'NX');
    if (!locked) return;

    try {
      if ((await this.redis.get(completeKey)) === '2') return;
      const cursorValue = await this.redis.get(cursorKey);
      let lastId = Number(cursorValue ?? 0);
      if (!Number.isSafeInteger(lastId) || lastId < 0) lastId = 0;

      const users = await this.userRepo.find({
        where: { status: 'active', isCompleted: true, id: MoreThan(lastId) },
        select: [
          'id',
          'gender',
          'aboutme',
          'hobbies_self',
          'values_self',
          'partner_about',
          'hobbies_partner',
          'values_partner',
          'city',
          'education',
        ],
        order: { id: 'ASC' },
        take: batchSize,
      });

      if (users.length === 0) {
        await this.redis.del(cursorKey);
        await this.redis.set(completeKey, '2');
        this.logger.log('Semantic profile v2 backfill completed; cursor reset');
        return;
      }

      let failures = 0;
      for (
        let offset = 0;
        offset < users.length;
        offset += REFRESH_CONCURRENCY
      ) {
        const batch = users.slice(offset, offset + REFRESH_CONCURRENCY);
        const results = await Promise.allSettled(
          batch.map((user) => this.upsertSemanticVector(user.id, user)),
        );
        failures += results.filter(
          (result) => result.status === 'rejected',
        ).length;
      }

      if (failures > 0) {
        // Keep the cursor on this batch; idempotent Qdrant upserts retry it next run.
        this.logger.warn(
          `Semantic profile v2 backfill batch after user ${lastId} has ${failures} failures; batch will retry`,
        );
        await this.redis.set(
          cursorKey,
          String(lastId),
          'EX',
          30 * 24 * 60 * 60,
        );
        return;
      }

      const nextLastId = users[users.length - 1].id;
      if (users.length < batchSize) {
        await this.redis.del(cursorKey);
        await this.redis.set(completeKey, '2');
        this.logger.log(
          `Semantic profile v2 backfill completed through user ${nextLastId}`,
        );
      } else {
        await this.redis.set(
          cursorKey,
          String(nextLastId),
          'EX',
          30 * 24 * 60 * 60,
        );
        this.logger.log(
          `Semantic profile v2 backfill progress through user ${nextLastId}`,
        );
      }
    } catch (error) {
      this.logger.error(
        'Semantic profile v2 backfill failed',
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      await this.redis.del(lockKey);
    }
  }

  @Cron('*/35 * * * *')
  async refreshAllFeatures(): Promise<void> {
    const lockKey = `lock:${process.env.NODE_ENV ?? 'default'}:refresh_features`;
    const cursorKey = 'feature_refresh_cursor_v2';

    const locked = await this.redis.set(
      lockKey,
      '1',
      'EX',
      CRON_LOCK_TTL,
      'NX',
    );
    if (!locked) {
      this.logger.warn('Refresh already running, skipping this cycle');
      return;
    }

    try {
      const cursorValue = await this.redis.get(cursorKey);
      let skip = Number(cursorValue ?? 0);
      if (!Number.isSafeInteger(skip) || skip < 0) skip = 0;

      const activeUserRecords = await this.userRepo.find({
        where: {
          status: 'active',
          lastActive: MoreThan(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)),
        },
        select: ['id'],
        order: { updatedAt: 'ASC', id: 'ASC' },
        take: 1000,
        skip,
      });

      if (activeUserRecords.length === 0) {
        await this.redis.del(cursorKey);
        this.logger.log('Feature index backfill completed; cursor reset');
        return;
      }

      const activeUsers = activeUserRecords.map((u) => u.id);
      let successCount = 0;
      let failCount = 0;

      for (let i = 0; i < activeUsers.length; i += REFRESH_CONCURRENCY) {
        const batch = activeUsers.slice(i, i + REFRESH_CONCURRENCY);
        const results = await Promise.allSettled(
          batch.map((id) => this.refreshSingle(id)),
        );

        results.forEach((result, index) => {
          const userId = batch[index];
          if (result.status === 'fulfilled' && result.value === true) {
            successCount++;
            return;
          }

          failCount++;
          const reason =
            result.status === 'rejected'
              ? result.reason instanceof Error
                ? (result.reason.stack ?? result.reason.message)
                : String(result.reason)
              : 'refreshSingle returned false';

          this.logger.error(
            `Feature refresh failed for user ${userId}: ${reason}`,
          );
        });

        await new Promise((resolve) => setTimeout(resolve, 200));
      }

      const nextSkip = skip + activeUserRecords.length;

      // Retry the same batch on the next run if any user failed.
      if (failCount > 0) {
        await this.redis.set(cursorKey, String(skip), 'EX', 30 * 24 * 60 * 60);
      } else if (activeUserRecords.length < 1000) {
        await this.redis.del(cursorKey);
      } else {
        await this.redis.set(
          cursorKey,
          String(nextSkip),
          'EX',
          30 * 24 * 60 * 60,
        );
      }

      this.logger.log(
        `Feature refresh batch: ${successCount} ok, ${failCount} failed; ` +
          `next offset=${failCount > 0 ? skip : activeUserRecords.length < 1000 ? 0 : nextSkip}`,
      );
    } finally {
      await this.redis.del(lockKey);
    }
  }

  /**
   * Refresh یک کاربر مشخص.
   * این متد از Cron و از Event-driven handler هر دو صدا زده می‌شود.
   */

  async refreshSingle(userId: number): Promise<boolean> {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['boost'],
    });

    if (!user) {
      this.logger.warn(`User ${userId} not found, skipping refresh`);
      return false;
    }

    const [personality, metrics, existing] = await Promise.all([
      this.personalityService.analyzePersonality(userId).catch((error) => {
        this.logger.warn(
          `Personality analysis failed for user ${userId}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );

        return {
          ocean: {},
          sentiment: 'neutral',
          emotion: 'neutral',
        };
      }),

      this.userMetricsService
        .getUserIntelligenceMetrics(userId)
        .catch((error) => {
          this.logger.warn(
            `Metrics lookup failed for user ${userId}: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );

          return null;
        }),

      this.featureRepo.findOne({ where: { userId } }),
    ]);

    // A failed metrics read is not an observed all-zero user. Preserve the
    // previous snapshot and vector state rather than overwriting them with
    // fabricated inactivity or conversion data.
    if (!metrics) {
      this.logger.warn(
        `Canonical intelligence metrics unavailable for user ${userId}; refreshing only the consent-controlled personality segment`,
      );
      // A consent change must not leave a previously stored personality vector
      // active merely because behavior metrics are temporarily unavailable.
      if (existing) {
        const profileVector =
          existing.profileVector?.length === VECTOR_DIMS.profile
            ? [...existing.profileVector]
            : await this.encodeProfile(user);
        const preferenceVector =
          existing.preferenceVector?.length === VECTOR_DIMS.preference
            ? [...existing.preferenceVector]
            : [...profileVector];
        const behaviorVector =
          existing.behaviorVector?.length === VECTOR_DIMS.behavior
            ? [...existing.behaviorVector]
            : new Array(VECTOR_DIMS.behavior).fill(0);
        const geoVector =
          existing.geoVector?.length === VECTOR_DIMS.geo
            ? [...existing.geoVector]
            : this.encodeGeo(user);

        await this.withPersonalityConsentLock(
          userId,
          async (assertLockOwned) => {
            let matchingEligible = false;
            try {
              const eligibility =
                await this.personalityService.getBatchMatchingEligibility([
                  userId,
                ]);
              matchingEligible = eligibility.get(userId) === true;
            } catch (error) {
              this.logger.warn(
                `Matching eligibility unavailable for ${userId}; zeroing personality vector: ${
                  error instanceof Error ? error.message : String(error)
                }`,
              );
            }

            const safePersonalityVector = matchingEligible
              ? await this.encodePersonality(personality)
              : new Array(VECTOR_DIMS.personality).fill(0);

            const snapshot: Partial<UserFeatureSnapshot> = {
              ...existing,
              userId,
              personalityVector: safePersonalityVector,
            };

            await assertLockOwned();
            await this.featureRepo.save(this.featureRepo.create(snapshot));
            await assertLockOwned();
            await this.redis.del(this.cacheKey(userId));
            await assertLockOwned();
            await this.upsertToQdrant(
              userId,
              {
                profile: profileVector,
                preference: preferenceVector,
                behavior: behaviorVector,
                personality: safePersonalityVector,
                geo: geoVector,
              },
              snapshot,
              user,
            );
          },
        );
      }
      return false;
    }

    const profileVector = await this.encodeProfile(user);
    const behaviorVector = await this.encodeBehavior(metrics);
    const personalityVector = await this.encodePersonality(personality);
    const geoVector = this.encodeGeo(user);

    // Invalid historical counts must not be silently normalized to zero:
    // doing so could overwrite preference evidence or a legacy combined vector.
    const readPreferenceCount = (value: unknown, field: string): number => {
      if (value == null) return 0;

      if (
        typeof value !== 'number' ||
        !Number.isSafeInteger(value) ||
        value < 0
      ) {
        throw new Error(`Invalid ${field} for user ${userId}`);
      }

      return value;
    };

    let positivePreferenceCount: number;
    let negativePreferenceCount: number;

    try {
      positivePreferenceCount = readPreferenceCount(
        existing?.positivePreferenceCount,
        'positivePreferenceCount',
      );
      negativePreferenceCount = readPreferenceCount(
        existing?.negativePreferenceCount,
        'negativePreferenceCount',
      );
    } catch (error) {
      this.logger.warn(
        `Feature refresh skipped for user ${userId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return false;
    }

    // Preference vectors must come from preference evidence, never profile fallback.
    const hasValidPositive =
      Array.isArray(existing?.positivePreferenceVector) &&
      existing.positivePreferenceVector.length === VECTOR_DIMS.preference &&
      existing.positivePreferenceVector.every(Number.isFinite);
    const hasValidNegative =
      Array.isArray(existing?.negativePreferenceVector) &&
      existing.negativePreferenceVector.length === VECTOR_DIMS.preference &&
      existing.negativePreferenceVector.every(Number.isFinite);
    const hasLegacyCombined =
      Array.isArray(existing?.preferenceVector) &&
      existing.preferenceVector.length === VECTOR_DIMS.preference &&
      existing.preferenceVector.every(Number.isFinite);

    // A legacy combined vector with recorded history is retained for retrieval,
    // but is never reinterpreted as a positive-preference vector.
    const preserveLegacyCombined =
      !hasValidPositive &&
      !hasValidNegative &&
      hasLegacyCombined &&
      positivePreferenceCount + negativePreferenceCount > 0;

    const hasMissingCountedComponent =
      (positivePreferenceCount > 0 && !hasValidPositive) ||
      (negativePreferenceCount > 0 && !hasValidNegative);

    // Fully legacy-only rows remain readable, but partially split or damaged
    // counted evidence must not be silently replaced with zero vectors.
    if (hasMissingCountedComponent && !preserveLegacyCombined) {
      this.logger.warn(
        `Feature refresh skipped for user ${userId}: counted preference evidence has no valid component vector`,
      );
      return false;
    }

    const positivePreferenceVector =
      hasValidPositive && positivePreferenceCount > 0
        ? [...existing!.positivePreferenceVector!]
        : new Array(VECTOR_DIMS.preference).fill(0);
    const negativePreferenceVector =
      hasValidNegative && negativePreferenceCount > 0
        ? [...existing!.negativePreferenceVector!]
        : new Array(VECTOR_DIMS.preference).fill(0);

    const preferenceVector = preserveLegacyCombined
      ? [...existing!.preferenceVector!]
      : this.buildPreferenceVector(
          positivePreferenceVector,
          negativePreferenceVector,
        );

    const snapshot: Partial<UserFeatureSnapshot> = {
      userId,
      profileVector,
      preferenceVector,
      // Keep legacy-only rows distinguishable; do not manufacture component vectors.
      positivePreferenceVector: preserveLegacyCombined
        ? undefined
        : positivePreferenceVector,
      negativePreferenceVector: preserveLegacyCombined
        ? undefined
        : negativePreferenceVector,

      positivePreferenceCount,
      negativePreferenceCount,

      behaviorVector,
      personalityVector,
      geoVector,

      // revenueScore معادل LTV پولی نیست؛ avgLTV قبلی را حفظ می‌کنیم.
      avgLTV: existing?.avgLTV ?? 0,

      purchaseProbability: metrics.purchaseRate,
      responseProbability: metrics.responseRate,
      matchProbability: metrics.matchRate,

      phase: user.phase ?? 'cold',
      phaseScore: existing?.phaseScore ?? 0,

      boostStrength: user.boost?.strength ?? 0,
      boostExpiresAt: user.boost?.expiresAt,

      trustScore: user.trustScore ?? 50,
      retentionDays: metrics.retentionDays,

      lastSeenAt: (user as any).lastSeenAt ?? null,
    };

    // تحلیل خارج از قفل انجام می‌شود؛ صلاحیت درست پیش از persistence
    // و داخل همان قفل مورد استفاده در لغو رضایت دوباره بررسی می‌شود.
    await this.withPersonalityConsentLock(userId, async (assertLockOwned) => {
      let matchingEligible = false;

      try {
        const eligibility =
          await this.personalityService.getBatchMatchingEligibility([userId]);
        matchingEligible = eligibility.get(userId) === true;
      } catch (error) {
        this.logger.warn(
          `Matching eligibility recheck failed for user ${userId}; ` +
            `personality vector will be zeroed: ${
              error instanceof Error ? error.message : String(error)
            }`,
        );
      }

      const safePersonalityVector = matchingEligible
        ? personalityVector
        : [0, 0, 0, 0, 0];

      snapshot.personalityVector = safePersonalityVector;

      await assertLockOwned();
      await this.featureRepo.save(this.featureRepo.create(snapshot));

      await assertLockOwned();
      await this.redis.del(this.cacheKey(userId));

      await assertLockOwned();
      await this.upsertToQdrant(
        userId,
        {
          profile: profileVector,
          preference: preferenceVector,
          behavior: behaviorVector,
          personality: safePersonalityVector,
          geo: geoVector,
        },
        snapshot,
        user,
      );
    });

    try {
      await this.upsertSemanticVector(userId, user);
    } catch (error) {
      // خطای embedding نباید snapshot و بردار ساختاریافته را از بین ببرد.
      this.logger.warn(
        `Semantic vector update failed for user ${userId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    this.logger.debug(
      `Feature snapshot refreshed for user ${userId}; ` +
        `events=${metrics.totalEvents}, ` +
        `activeDays=${metrics.activeDays}, ` +
        `matchRate=${metrics.matchRate.toFixed(3)}`,
    );

    return true;
  }

  // ─── Preference Learning ──────────────────────────────────────────────────

  /**
   * Confidence بر اساس تعداد سیگنال‌های قبلی.
   *
   * ایده:
   * - یک رفتار منفرد نباید بیش از حد تعیین‌کننده باشد.
   * - با تکرار رفتار، اعتماد مدل افزایش پیدا می‌کند.
   * - اشباع تدریجی داریم تا بعد از تعداد زیادی event، وزن بی‌نهایت نشود.
   */
  private calculatePreferenceConfidence(signalCount: number): number {
    const safeCount = Math.max(0, signalCount);

    // saturation:
    // calculatePreferenceConfidence includes a 0.55 baseline:
    // count=0  => 0.550
    // count=1  => 0.632
    // count=5  => 0.834
    // count=10 => 0.939
    // count=20 => 0.992
    const saturation = 1 - Math.exp(-safeCount / 5);

    // اجازه نمی‌دهیم اولین سیگنال بیش از حد ضعیف شود.
    return 0.55 + 0.45 * saturation;
  }

  /**
   * Confidence خام را برای APIهای تحلیلی برمی‌گرداند.
   */
  private calculateSignalConfidence(signalCount: number): number {
    const safeCount = Math.max(0, signalCount);

    return Math.min(1, Math.max(0, 1 - Math.exp(-safeCount / 5)));
  }

  /**
   * بردار preference نهایی.
   *
   * positive = چیزهایی که کاربر دوست دارد
   * negative = چیزهایی که کاربر نمی‌خواهد
   *
   * نتیجه:
   *
   * preference =
   *     positive
   *     -
   *     negative * negativeStrength
   */
  private buildPreferenceVector(
    positive: number[],
    negative: number[],
  ): number[] {
    const dims = Math.max(positive.length, negative.length);

    const result: number[] = [];

    for (let i = 0; i < dims; i++) {
      const p = positive[i] ?? 0;
      const n = negative[i] ?? 0;

      /**
       * negative signal نباید بلافاصله
       * positive preference را نابود کند.
       *
       * بنابراین مقدار آن به صورت کنترل‌شده
       * از preference کم می‌شود.
       */
      const value = p - n * 0.75;

      result.push(Math.max(0, Math.min(1, value)));
    }

    return result;
  }

  /**
   * دریافت positive preference.
   */
  async getPositivePreferenceVector(userId: number): Promise<number[]> {
    const features = await this.getUserFeatures(userId);

    if (
      (features?.positivePreferenceCount ?? 0) > 0 &&
      features?.positivePreferenceVector &&
      features.positivePreferenceVector.length === VECTOR_DIMS.preference &&
      features.positivePreferenceVector.every(Number.isFinite)
    ) {
      return features.positivePreferenceVector;
    }

    return new Array(VECTOR_DIMS.preference).fill(0);
  }

  /**
   * دریافت negative preference.
   */
  async getNegativePreferenceVector(userId: number): Promise<number[]> {
    const features = await this.getUserFeatures(userId);

    if (
      features?.negativePreferenceVector &&
      features.negativePreferenceVector.length === VECTOR_DIMS.preference
    ) {
      return features.negativePreferenceVector;
    }

    return new Array(VECTOR_DIMS.preference).fill(0);
  }

  async learnPositivePreference(
    userId: number,
    targetProfileVector: number[],
    weight = 0.5,
    eventId?: number,
  ): Promise<void> {
    await this.learnPreferenceSignal(
      userId,
      targetProfileVector,
      Math.abs(weight),
      'positive',
      eventId,
    );
  }

  async learnNegativePreference(
    userId: number,
    targetProfileVector: number[],
    weight = 0.35,
    eventId?: number,
  ): Promise<void> {
    await this.learnPreferenceSignal(
      userId,
      targetProfileVector,
      Math.abs(weight),
      'negative',
      eventId,
    );
  }

  private async learnPreferenceSignal(
    userId: number,
    targetProfileVector: number[],
    weight: number,
    direction: 'positive' | 'negative',
    eventId?: number,
  ): Promise<void> {
    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      !Array.isArray(targetProfileVector) ||
      targetProfileVector.length !== VECTOR_DIMS.preference ||
      !targetProfileVector.every(
        (value) => typeof value === 'number' && Number.isFinite(value),
      ) ||
      !Number.isFinite(weight) ||
      weight < 0
    ) {
      throw new Error('Invalid preference learning input');
    }

    // برای یادگیری از event، شناسهٔ پایدار الزامی است.
    if (!Number.isSafeInteger(eventId) || (eventId ?? 0) <= 0) {
      throw new Error('eventId is required for idempotent preference learning');
    }

    const dimension = VECTOR_DIMS.preference;
    const target = [...targetProfileVector];

    const result = await this.dataSource.transaction(async (manager) => {
      const featureRepo = manager.getRepository(UserFeatureSnapshot);
      const receiptRepo = manager.getRepository(FeatureLearningReceipt);

      // قفل ردیف کاربر برای جلوگیری از lost update.
      const features = await featureRepo.findOne({
        where: { userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!features) {
        throw new Error(`Feature snapshot not found for user ${userId}`);
      }

      const effectType = `preference:${direction}`;

      const previousReceipt = await receiptRepo.findOne({
        where: { eventId: eventId!, effectType },
      });

      if (previousReceipt) {
        return {
          changed: false,
          features,
        };
      }

      const validateExistingVector = (
        value: unknown,
        field: string,
      ): number[] => {
        if (value == null) {
          return new Array(dimension).fill(0);
        }

        if (
          !Array.isArray(value) ||
          value.length !== dimension ||
          !value.every(
            (item) => typeof item === 'number' && Number.isFinite(item),
          )
        ) {
          throw new Error(
            `Invalid ${field} for preference learning user ${userId}`,
          );
        }

        return [...value];
      };

      const readPreferenceCount = (value: unknown, field: string): number => {
        if (value == null) return 0;

        if (
          typeof value !== 'number' ||
          !Number.isSafeInteger(value) ||
          value < 0
        ) {
          throw new Error(
            `Invalid ${field} for preference learning user ${userId}`,
          );
        }

        return value;
      };

      const positiveCount = readPreferenceCount(
        features.positivePreferenceCount,
        'positivePreferenceCount',
      );
      const negativeCount = readPreferenceCount(
        features.negativePreferenceCount,
        'negativePreferenceCount',
      );
      const hasPositiveComponent = features.positivePreferenceVector != null;
      const hasNegativeComponent = features.negativePreferenceVector != null;
      const hasLegacyCombined =
        Array.isArray(features.preferenceVector) &&
        features.preferenceVector.length === dimension &&
        features.preferenceVector.every(Number.isFinite);

      // The old combined vector cannot be split into positive/negative evidence.
      // Preserve it for retrieval and stop learning rather than silently overwrite it.
      if (
        !hasPositiveComponent &&
        !hasNegativeComponent &&
        hasLegacyCombined &&
        positiveCount + negativeCount > 0
      ) {
        throw new Error(
          `Ambiguous legacy preference vector for user ${userId}; manual migration is required before further preference learning`,
        );
      }

      if (positiveCount > 0 && features.positivePreferenceVector == null) {
        throw new Error(
          `Missing positive preference vector for counted history of user ${userId}`,
        );
      }

      if (negativeCount > 0 && features.negativePreferenceVector == null) {
        throw new Error(
          `Missing negative preference vector for counted history of user ${userId}`,
        );
      }

      const storedPositive = validateExistingVector(
        features.positivePreferenceVector,
        'positive preference vector',
      );
      const storedNegative = validateExistingVector(
        features.negativePreferenceVector,
        'negative preference vector',
      );

      // A component with a zero event count may be an old profile-derived fallback.
      const positive =
        positiveCount > 0 ? storedPositive : new Array(dimension).fill(0);
      const negative =
        negativeCount > 0 ? storedNegative : new Array(dimension).fill(0);

      const isPositive = direction === 'positive';
      const previousCount = isPositive ? positiveCount : negativeCount;

      const historyMultiplier =
        this.calculatePreferenceConfidence(previousCount);

      const effectiveWeight = Math.abs(weight) * historyMultiplier;

      const learningRate = Math.min(
        PREFERENCE_LEARNING_RATE * effectiveWeight,
        MAX_PREFERENCE_SIGNAL,
      );

      const decay = Math.max(0, Math.min(1, PREFERENCE_DECAY));

      const current = isPositive ? positive : negative;

      const updated = current.map((value, index) =>
        Math.max(
          0,
          Math.min(1, value * decay + (target[index] ?? 0) * learningRate),
        ),
      );

      const updatedPositive = isPositive ? updated : positive;
      const updatedNegative = isPositive ? negative : updated;

      features.positivePreferenceVector = updatedPositive;
      features.negativePreferenceVector = updatedNegative;
      features.preferenceVector = this.buildPreferenceVector(
        updatedPositive,
        updatedNegative,
      );

      if (isPositive) {
        features.positivePreferenceCount = previousCount + 1;
      } else {
        features.negativePreferenceCount = previousCount + 1;
      }

      // ثبت تغییر و receipt در یک تراکنش دیتابیس.
      await featureRepo.save(features);
      await receiptRepo.save(
        receiptRepo.create({
          eventId: eventId!,
          effectType,
          userId,
        }),
      );

      return {
        changed: true,
        features,
      };
    });

    // Cache و Qdrant خارج از تراکنش SQL هستند؛
    // تکرار همان event هم باید فرصت repair داشته باشد.
    await this.redis.del(this.cacheKey(userId));

    const features = result.features;
    const preferenceVector =
      features.preferenceVector ??
      this.buildPreferenceVector(
        features.positivePreferenceVector ?? [],
        features.negativePreferenceVector ?? [],
      );

    await this.upsertPreferenceToQdrant(userId, preferenceVector);

    this.logger.debug(
      `Preference ${direction} event=${eventId} user=${userId} ` +
        `changed=${result.changed}`,
    );
  }

  async updatePreferenceVector(
    userId: number,
    targetProfileVector: number[],
    weight: number,
    eventId: number,
  ): Promise<void> {
    if (!Number.isSafeInteger(eventId) || eventId <= 0) {
      throw new Error('eventId is required');
    }

    if (weight >= 0) {
      await this.learnPositivePreference(
        userId,
        targetProfileVector,
        weight,
        eventId,
      );
    } else {
      await this.learnNegativePreference(
        userId,
        targetProfileVector,
        Math.abs(weight),
        eventId,
      );
    }
  }

  /**
   * آپدیت Qdrant بعد از تغییر preference.
   */
  private async upsertPreferenceToQdrant(
    userId: number,
    newPreference: number[],
  ): Promise<void> {
    try {
      await this.withPersonalityConsentLock(userId, async (assertLockOwned) => {
        const existing = await this.featureRepo.findOne({
          where: { userId },
        });

        if (!existing) return;

        const profile =
          existing.profileVector ?? new Array(VECTOR_DIMS.profile).fill(0);

        const behavior =
          existing.behaviorVector ?? new Array(VECTOR_DIMS.behavior).fill(0);

        const geo = existing.geoVector ?? [0, 0];

        // Eligibility is rechecked under the same lock used by revocation
        // and refresh. Any lookup failure must fail closed.
        let matchingEligible = false;
        try {
          const eligibility =
            await this.personalityService.getBatchMatchingEligibility([userId]);
          matchingEligible = eligibility.get(userId) === true;
        } catch (error) {
          this.logger.warn(
            `Personality eligibility unavailable during preference Qdrant update for ${userId}; using zero personality vector`,
          );
        }

        const personality = matchingEligible
          ? (existing.personalityVector ??
            new Array(VECTOR_DIMS.personality).fill(0))
          : new Array(VECTOR_DIMS.personality).fill(0);

        await assertLockOwned();
        await this.upsertToQdrant(
          userId,
          {
            profile,
            preference: newPreference,
            behavior,
            personality,
            geo,
          },
          existing,
          {
            phase: existing.phase as 'cold' | 'warm' | 'hot',
            trustScore: existing.trustScore,
          },
        );
      });
    } catch (error) {
      this.logger.error(
        `Failed to update preference in Qdrant for ${userId}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  // ─── Feature Weight Learning ──────────────────────────────────────────────

  /**
   * تنظیم وزن ویژگی‌ها بر اساس رویداد.
   *
   * تفاوت با نسخه قبلی:
   * - دیگر refreshSingle صدا نمی‌زند (حلقه بی‌پایان جلوگیری می‌شود)
   * - فقط وزن‌ها در Redis آپدیت می‌شوند
   * - refresh باید توسط Cron یا Event handler بعداً انجام شود
   */

  async learnFeatureWeights(
    userId: number,
    event: 'purchase' | 'match' | 'message' | 'profile_completed' | 'block',
    eventId: number,
  ): Promise<void> {
    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      !Number.isSafeInteger(eventId) ||
      eventId <= 0
    ) {
      throw new Error('Valid userId and eventId are required');
    }

    const config: Record<
      string,
      { key: string; index: number; delta: number; defaults: number[] }
    > = {
      purchase: {
        key: 'feature:weights:behavior',
        index: 2,
        delta: 0.01,
        defaults: DEFAULT_BEHAVIOR_WEIGHTS,
      },
      match: {
        key: 'feature:weights:behavior',
        index: 4,
        delta: 0.01,
        defaults: DEFAULT_BEHAVIOR_WEIGHTS,
      },
      message: {
        key: 'feature:weights:behavior',
        index: 3,
        delta: 0.01,
        defaults: DEFAULT_BEHAVIOR_WEIGHTS,
      },
      profile_completed: {
        key: 'feature:weights:profile',
        index: 5,
        delta: 0.01,
        defaults: DEFAULT_PROFILE_WEIGHTS,
      },
      block: {
        key: 'feature:weights:behavior',
        index: 3,
        delta: -0.01,
        defaults: DEFAULT_BEHAVIOR_WEIGHTS,
      },
    };

    const item = config[event];
    if (!item) return;

    await this.dataSource.transaction(async (manager) => {
      const stateRepo = manager.getRepository(FeatureWeightState);
      const receiptRepo = manager.getRepository(FeatureLearningReceipt);

      const effectType = `weight:${event}`;

      // ایجاد امن ردیف اولیه؛ برای MySQL/MariaDB.
      await manager
        .createQueryBuilder()
        .insert()
        .into(FeatureWeightState)
        .values({
          key: item.key,
          weights: [...item.defaults],
        })
        .orUpdate(['key'], ['key'])
        .execute();

      // سریال‌سازی تغییرات هم‌زمان روی یک مجموعه وزن.
      const state = await stateRepo.findOne({
        where: { key: item.key },
        lock: { mode: 'pessimistic_write' },
      });

      if (!state) {
        throw new Error(`Feature weight state ${item.key} not found`);
      }

      // بررسی receipt باید پس از گرفتن قفل وزن انجام شود.
      const previousReceipt = await receiptRepo.findOne({
        where: { eventId, effectType },
      });

      if (previousReceipt) return;

      const weights = [...state.weights];

      if (
        weights.length !== item.defaults.length ||
        !weights.every(
          (value) => Number.isFinite(value) && value >= 0.1 && value <= 10,
        )
      ) {
        throw new Error(`Invalid persisted weights for ${item.key}`);
      }

      weights[item.index] = Math.max(
        0.1,
        Math.min(10, weights[item.index] + item.delta),
      );

      state.weights = weights;

      await stateRepo.save(state);

      await receiptRepo.save(
        receiptRepo.create({
          eventId,
          effectType,
          userId,
        }),
      );
    });

    // Redis فقط cache است؛ دیتابیس مرجع پایدار است.
    const state = await this.featureRepo.manager
      .getRepository(FeatureWeightState)
      .findOne({ where: { key: item.key } });

    if (state) {
      await this.redis.set(item.key, JSON.stringify(state.weights));
    }
  }

  // ─── Phase Score Sync ─────────────────────────────────────────────────────

  /**
   * آپدیت phaseScore در FeatureStore بعد از اینکه PhaseService محاسبه کرد.
   * PhaseService باید این متد را صدا بزند، نه اینکه FeatureStore مستقل محاسبه کند.
   */
  async syncPhaseScore(
    userId: number,
    phase: string,
    phaseScore: number,
  ): Promise<void> {
    await this.featureRepo.update({ userId }, { phase, phaseScore });
    await this.redis.del(this.cacheKey(userId));

    // ✅ Qdrant Payload Sync
    try {
      await this.qdrant.setPayload(QDRANT_COLLECTION, {
        payload: { phase, phaseScore },
        points: [userId],
      });
    } catch (err) {
      this.logger.error(`Failed to sync phase in Qdrant for ${userId}`, err);
    }
  }

  // ─── Encode Helpers ───────────────────────────────────────────────────────

  private async encodeProfile(user: User): Promise<number[]> {
    const weights = await this.getWeightArray(
      'feature:weights:profile',
      DEFAULT_PROFILE_WEIGHTS,
    );

    const age = this.calculateAge(user.birth_year);

    const raw = [
      user.city ? 1 : 0, // [0] city
      age / 100, // [1] age (normalize)
      Math.min((user.aboutme?.length ?? 0) / 500, 1), // [2] bio length
      Math.min((user.hobbies_self?.length ?? 0) / 10, 1), // [3] hobbies count
      Math.min((user.values_self?.length ?? 0) / 5, 1), // [4] values count
      user.isFaceVerified ? 1 : 0, // [5] face verified
      (user.trustScore ?? 50) / 100, // [6] trust score
      user.gender === 'male' ? 1 : 0, // [7] gender
      user.marital ? 1 : 0, // [8] marital status
      user.education ? 1 : 0, // [9] education
    ];

    return raw.map((v, i) => v * weights[i]);
  }

  private async encodeBehavior(events: any): Promise<number[]> {
    const weights = await this.getWeightArray(
      'feature:weights:behavior',
      DEFAULT_BEHAVIOR_WEIGHTS,
    );
    const raw = [
      Math.min((events.totalEvents ?? 0) / 1000, 1), // [0] activity volume
      Math.min((events.activeDays ?? 0) / 30, 1), // [1] retention
      events.purchaseRate ?? 0, // [2] purchase probability
      events.responseRate ?? 0, // [3] response rate
      events.matchRate ?? 0, // [4] match rate
    ];
    return raw.map((v, i) => v * weights[i]);
  }

  private async encodePersonality(personality: any): Promise<number[]> {
    if (
      personality?.matchingEligible !== true ||
      !personality?.ocean ||
      ![
        personality.ocean.openness,
        personality.ocean.conscientiousness,
        personality.ocean.extraversion,
        personality.ocean.agreeableness,
        personality.ocean.neuroticism,
      ].every((value) => typeof value === 'number' && Number.isFinite(value))
    ) {
      // A neutral zero segment means "unavailable", never an inferred default.
      return new Array(VECTOR_DIMS.personality).fill(0);
    }

    const weights = await this.getWeightArray(
      'feature:weights:personality',
      DEFAULT_PERSONALITY_WEIGHTS,
    );
    const ocean = personality.ocean;
    const raw = [
      ocean.openness,
      ocean.conscientiousness,
      ocean.extraversion,
      ocean.agreeableness,
      ocean.neuroticism,
    ];
    return raw.map((value, index) => value * weights[index]);
  }

  /**
   * تبدیل lat/lng به بردار normalize شده [-1, 1].
   * محدوده ایران: lat [25, 40], lng [44, 64]
   *
   * نسخه قبلی همیشه [0,0] برمی‌گرداند — این Fix شده.
   */
  private encodeGeo(user: User): number[] {
    const lat = (user as any).latitude ?? (user as any).lat ?? null;
    const lng = (user as any).longitude ?? (user as any).lng ?? null;

    if (lat == null || lng == null) {
      return [0, 0]; // مرکز (نه گوشه) — کمترین تأثیر
    }

    const normalizedLat =
      ((lat - GEO_LAT.min) / (GEO_LAT.max - GEO_LAT.min)) * 2 - 1;
    const normalizedLng =
      ((lng - GEO_LNG.min) / (GEO_LNG.max - GEO_LNG.min)) * 2 - 1;

    return [
      Math.max(-1, Math.min(1, normalizedLat)),
      Math.max(-1, Math.min(1, normalizedLng)),
    ];
  }

  // ─── Utils ────────────────────────────────────────────────────────────────

  private calculateAge(birthYear: string | number | null | undefined): number {
    if (!birthYear) return 0;
    const year = parseInt(String(birthYear));
    if (isNaN(year)) return 0;

    // تشخیص تاریخ شمسی
    const currentYear = new Date().getFullYear();
    const age =
      year > 1300 && year < 1420
        ? currentYear - (year + 621)
        : currentYear - year;

    return Math.max(0, Math.min(100, age));
  }

  private async ensureSemanticCollection(): Promise<void> {
    try {
      const exists = await this.qdrant.collectionExists(
        QDRANT_SEMANTIC_COLLECTION,
      );

      if (!exists.exists) {
        await this.qdrant.createCollection(QDRANT_SEMANTIC_COLLECTION, {
          vectors: {
            size: SEMANTIC_VECTOR_DIMS,
            distance: 'Cosine',
          },
        });

        this.logger.log(
          `Created ${QDRANT_SEMANTIC_COLLECTION} (${SEMANTIC_VECTOR_DIMS}D)`,
        );
        // A newly created collection is empty; invalidate any completion marker
        // left by a previous collection instance so the idempotent backfill runs.
        await this.redis.del(
          'semantic_profile_backfill_cursor_v2',
          'semantic_profile_backfill_complete_v2',
        );
        await this.ensureSemanticPayloadIndexes();
        return;
      }

      const info = await this.qdrant.getCollection(QDRANT_SEMANTIC_COLLECTION);
      const config = info.config.params.vectors;

      if (
        !config ||
        Array.isArray(config) ||
        !('size' in config) ||
        config.size !== SEMANTIC_VECTOR_DIMS ||
        config.distance !== 'Cosine'
      ) {
        this.logger.error(
          `Semantic Qdrant collection has incompatible vector configuration. ` +
            `Expected ${SEMANTIC_VECTOR_DIMS} dimensions with Cosine distance; ` +
            `refusing automatic deletion.`,
        );
        return;
      }
      await this.ensureSemanticPayloadIndexes();
    } catch (error) {
      this.logger.error(
        'Semantic Qdrant initialization failed',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private async ensureSemanticPayloadIndexes(): Promise<void> {
    const fields = [
      { name: 'userId', schema_type: 'integer' as const },
      { name: 'gender', schema_type: 'keyword' as const },
      { name: 'semanticProfileVersion', schema_type: 'integer' as const },
    ];
    for (const field of fields) {
      try {
        await this.qdrant.createPayloadIndex(QDRANT_SEMANTIC_COLLECTION, {
          field_name: field.name,
          field_schema: field.schema_type,
          wait: true,
        });
      } catch (error) {
        this.logger.warn(
          `Could not create/verify semantic payload index "${field.name}": ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  private async upsertSemanticVector(
    userId: number,
    user: Partial<User>,
  ): Promise<void> {
    const text = buildSemanticProfileText(user);

    // پروفایل خالی نباید embedding جعلی تولید کند.
    if (!text) {
      // Remove stale embeddings when a user clears all semantic profile fields.
      await this.qdrant.delete(QDRANT_SEMANTIC_COLLECTION, {
        wait: true,
        points: [userId],
      });
      this.logger.debug(`Removed empty semantic profile for ${userId}`);
      return;
    }

    const embedding = await this.semanticEmbedding.embedTextWithMetadata(text);
    const vector = embedding.embedding;

    if (
      vector.length !== SEMANTIC_VECTOR_DIMS ||
      !vector.every(Number.isFinite)
    ) {
      throw new Error(`Invalid semantic vector for user ${userId}`);
    }

    await this.qdrant.upsert(QDRANT_SEMANTIC_COLLECTION, {
      wait: true,
      points: [
        {
          id: userId,
          vector,
          payload: {
            userId,
            gender: user.gender ?? '',
            city: user.city ?? null,
            model_name: embedding.modelName,
            model_version: embedding.modelVersion,
            dimension: embedding.dimension,
            semanticProfileVersion: 2,
            updatedAt: new Date().toISOString(),
          },
        },
      ],
    });
  }
}
