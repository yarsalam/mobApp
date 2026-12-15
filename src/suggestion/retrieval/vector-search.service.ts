import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { QdrantClient } from '@qdrant/js-client-rest';
import Redis from 'ioredis';

import { UserFeatureSnapshot } from '../../feature-store/entities/user-feature.entity';
import { BoostQueueService } from '../../redis/boost-queue.service';
import { User } from '../../users/entities/user.entity';

import { REDIS_CLIENT } from 'src/redis/redis.constants';
import { QDRANT_CLIENT } from 'src/qdrant/qdrant.provider';
import { FeatureStoreService } from 'src/feature-store/feature-store.service';
import {
  QDRANT_COLLECTION,
  QDRANT_SEMANTIC_COLLECTION,
} from 'src/feature-store/feature-store.constan';

import { SemanticEmbeddingService } from 'src/feature-store/semantic-embedding.service';

@Injectable()
export class VectorSearchService {
  private readonly logger = new Logger(VectorSearchService.name);

  constructor(
    @InjectRepository(UserFeatureSnapshot)
    private readonly featureRepo: Repository<UserFeatureSnapshot>,

    @InjectRepository(User)
    private readonly userRepo: Repository<User>,

    @Inject(REDIS_CLIENT)
    private readonly redis: Redis,

    @Inject(QDRANT_CLIENT)
    private readonly qdrant: QdrantClient,

    private readonly boostQueue: BoostQueueService,
    private readonly featureStore: FeatureStoreService,
    private readonly semanticEmbedding: SemanticEmbeddingService,
  ) {}

  async findCandidates(
    userId: number,
    limit = 200,
    targetGender?: string,
  ): Promise<number[]> {
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return [];
    }

    const safeLimit = Math.max(1, Math.min(Math.floor(limit), 500));

    const userFeatures = await this.featureRepo.findOne({
      where: { userId },
    });

    let searchVector: number[] | null = null;

    if (userFeatures) {
      const profile = this.normalizeVector(
        userFeatures.profileVector ?? [],
        10,
      );

      const preference = this.normalizeVector(
        userFeatures.preferenceVector?.length
          ? userFeatures.preferenceVector
          : profile,
        10,
      );

      const behavior = this.normalizeVector(
        userFeatures.behaviorVector ?? [],
        5,
      );

      const personality = this.normalizeVector(
        new Array(5).fill(0),
        5,
      );

      const geo = this.normalizeVector(userFeatures.geoVector ?? [], 2);

      searchVector = this.featureStore.buildMergedVector(
        profile,
        preference,
        behavior,
        personality,
        geo,
      );
    }

    if (!searchVector || searchVector.length !== 32) {
      const user = await this.userRepo.findOne({
        where: { id: userId, status: 'active' },
      });

      if (user) {
        const profile = this.buildProfileVectorFromUser(user);

        searchVector = this.featureStore.buildMergedVector(
          profile,
          profile,
          [0, 0, 0, 0, 0],
          [0, 0, 0, 0, 0],
          [0, 0],
        );
      }
    }

    if (!searchVector || searchVector.length !== 32) {
      return this.getFallbackCandidates(userId, safeLimit, targetGender);
    }

    const retrievalLimit = Math.min(Math.max(safeLimit * 5, 100), 500);

    const [similarIds, boostedIds, semanticIds] = await Promise.all([
      this.findSimilarUsers(searchVector, retrievalLimit, userId, targetGender),
      this.getValidBoostedUsers(
        userId,
        targetGender,
        Math.min(safeLimit * 2, 100),
      ),
      this.findSemanticUsers(userId, retrievalLimit, targetGender),
    ]);

    const merged = this.uniqueIds([
      ...similarIds,
      ...semanticIds,
      ...boostedIds,
    ]).filter((id) => id !== userId);

    if (merged.length >= safeLimit) {
      return merged.slice(0, safeLimit);
    }

    /*
     * اگر Qdrant نتیجهٔ کافی نداد یا موقتاً در دسترس نبود،
     * از دیتابیس برای تکمیل candidate pool استفاده می‌کنیم.
     */
    const fallbackIds = await this.getFallbackCandidates(
      userId,
      Math.min(safeLimit * 2, 500),
      targetGender,
    );

    return this.uniqueIds([...merged, ...fallbackIds])
      .filter((id) => id !== userId)
      .slice(0, safeLimit);
  }

  private async findSimilarUsers(
    searchVector: number[],
    limit: number,
    excludeUserId: number,
    targetGender?: string,
  ): Promise<number[]> {
    const genderKey = targetGender ?? 'any';
    const cacheKey = `similar:v2-no-personality:${excludeUserId}:${genderKey}:${limit}`;

    /*
     * Redis صرفاً cache است؛ وضعیت فعال بودن کاربران
     * در هر بار خواندن cache دوباره از دیتابیس بررسی می‌شود.
     */
    try {
      const cached = await this.redis.get(cacheKey);

      if (cached) {
        try {
          const parsed: unknown = JSON.parse(cached);

          if (
            Array.isArray(parsed) &&
            parsed.every((id) => Number.isSafeInteger(id) && id > 0)
          ) {
            const cachedIds = this.uniqueIds(parsed as number[]).filter(
              (id) => id !== excludeUserId,
            );

            const validated = await this.validateActiveUsers(
              cachedIds,
              targetGender,
            );

            if (validated.length > 0) {
              return validated.slice(0, limit);
            }
          }

          await this.redis.del(cacheKey);
        } catch {
          await this.redis.del(cacheKey);
        }
      }
    } catch (error) {
      this.logger.warn(
        `Redis candidate cache unavailable: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    try {
      const must: Array<Record<string, unknown>> = [
        { key: 'semanticProfileVersion', match: { value: 2 } },
      ];

      if (targetGender) {
        must.push({
          key: 'gender',
          match: { value: targetGender },
        });
      }

      const result = await this.qdrant.query(QDRANT_COLLECTION, {
        query: searchVector,
        limit: Math.min(limit + 1, 500),
        filter: {
          must,
          must_not: [
            {
              key: 'userId',
              match: { value: excludeUserId },
            },
          ],
        },
        with_payload: false,
      });

      /*
       * ترتیب Qdrant بر اساس شباهت است؛ بنابراین فقط
       * duplicateها حذف می‌شوند و ترتیب رتبه حفظ می‌شود.
       */
      const ids = this.uniqueIds(
        result.points
          .map((item) => Number(item.id))
          .filter(
            (id) => Number.isSafeInteger(id) && id > 0 && id !== excludeUserId,
          ),
      );

      if (ids.length === 0) {
        await this.cacheIds(cacheKey, []);
        return [];
      }

      const activeIds = await this.validateActiveUsers(ids, targetGender);

      await this.cacheIds(cacheKey, activeIds);

      return activeIds.slice(0, limit);
    } catch (error) {
      this.logger.error(
        'Qdrant candidate retrieval failed',
        error instanceof Error ? error.stack : String(error),
      );

      // fallback در findCandidates اجرا خواهد شد.
      return [];
    }
  }

  private async validateActiveUsers(
    ids: number[],
    targetGender?: string,
  ): Promise<number[]> {
    const uniqueIds = this.uniqueIds(ids);

    if (uniqueIds.length === 0) {
      return [];
    }

    const where: Record<string, unknown> = {
      id: In(uniqueIds),
      status: 'active',
    };

    if (targetGender) {
      where.gender = targetGender;
    }

    const users = await this.userRepo.find({
      where,
      select: ['id'],
    });

    const activeIds = new Set(users.map((user) => Number(user.id)));

    // ترتیب ورودی حفظ می‌شود؛ مرتب‌سازی دیتابیس جایگزین
    // رتبه‌بندی شباهت Qdrant نمی‌شود.
    return uniqueIds.filter((id) => activeIds.has(id));
  }

  private async cacheIds(cacheKey: string, ids: number[]): Promise<void> {
    try {
      await this.redis.set(
        cacheKey,
        JSON.stringify(ids),
        'EX',
        ids.length > 0 ? 45 : 15,
      );
    } catch (error) {
      this.logger.debug(
        `Could not cache candidate IDs: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async getValidBoostedUsers(
    excludeUserId: number,
    targetGender: string | undefined,
    limit: number,
  ): Promise<number[]> {
    try {
      const boostedIds = await this.boostQueue.getBoostedUsers(
        Math.min(Math.max(limit * 2, 10), 100),
      );

      const ids = this.uniqueIds(
        boostedIds.map(Number).filter((id) => id !== excludeUserId),
      );

      if (ids.length === 0) return [];

      const validIds = await this.validateActiveUsers(ids, targetGender);

      return validIds.slice(0, limit);
    } catch (error) {
      this.logger.warn(
        `Failed to retrieve boosted candidates: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );

      return [];
    }
  }

  private async getFallbackCandidates(
    userId: number,
    limit: number,
    targetGender?: string,
  ): Promise<number[]> {
    try {
      const where: Record<string, unknown> = {
        status: 'active',
      };

      if (targetGender) {
        where.gender = targetGender;
      }

      const users = await this.userRepo.find({
        where,
        select: ['id'],
        take: Math.min(Math.max(limit * 3, limit + 10), 500),
        order: { updatedAt: 'DESC' },
      });

      return this.uniqueIds(
        users
          .map((user) => Number(user.id))
          .filter((id) => Number.isSafeInteger(id) && id > 0 && id !== userId),
      ).slice(0, limit);
    } catch (error) {
      this.logger.error(
        'Fallback candidate retrieval failed',
        error instanceof Error ? error.stack : String(error),
      );

      return [];
    }
  }

  private uniqueIds(ids: number[]): number[] {
    return [
      ...new Set(
        (ids ?? []).filter((id) => Number.isSafeInteger(id) && id > 0),
      ),
    ];
  }

  private normalizeVector(
    vector: number[] | undefined,
    dimension: number,
  ): number[] {
    const result = (Array.isArray(vector) ? vector : [])
      .slice(0, dimension)
      .map((value) => (Number.isFinite(value) ? value : 0));

    while (result.length < dimension) {
      result.push(0);
    }

    return result;
  }

  private buildProfileVectorFromUser(user: User): number[] {
    const birthYear = user.birth_year
      ? Number.parseInt(String(user.birth_year), 10)
      : 0;

    let age = 0;

    if (birthYear > 1300 && birthYear < 1420) {
      age = new Date().getFullYear() - (birthYear + 621);
    } else if (birthYear > 1900) {
      age = new Date().getFullYear() - birthYear;
    }

    age = Math.max(0, Math.min(100, age));

    return [
      user.city ? 1 : 0,
      age / 100,
      Math.min((user.aboutme?.length ?? 0) / 500, 1),
      Math.min((user.hobbies_self?.length ?? 0) / 10, 1),
      Math.min((user.values_self?.length ?? 0) / 5, 1),
      user.isFaceVerified ? 1 : 0,
      (user.trustScore ?? 50) / 100,
      user.gender === 'male' ? 1 : 0,
      user.marital ? 1 : 0,
      user.education ? 1 : 0,
    ];
  }

  async getSemanticScores(
    userId: number,
    candidateIds: number[],
  ): Promise<Map<number, number>> {
    const safeCandidateIds = [
      ...new Set(
        (candidateIds ?? []).filter(
          (id) => Number.isSafeInteger(id) && id > 0 && id !== userId,
        ),
      ),
    ].slice(0, 500);
    if (!Number.isSafeInteger(userId) || userId <= 0 || safeCandidateIds.length === 0) {
      return new Map();
    }

    try {
      const user = await this.userRepo.findOne({
        where: { id: userId, status: 'active' },
        select: [
          'id',
          'aboutme',
          'hobbies_self',
          'values_self',
          'partner_about',
          'hobbies_partner',
          'values_partner',
          'city',
          'education',
        ],
      });
      if (!user) return new Map();

      const text = [
        user.aboutme ? `درباره من: ${user.aboutme}` : '',
        user.hobbies_self ? `علایق شخصی: ${String(user.hobbies_self)}` : '',
        user.values_self ? `ارزش‌های شخصی: ${String(user.values_self)}` : '',
        user.partner_about ? `انتظارات و اهداف رابطه: ${user.partner_about}` : '',
        user.hobbies_partner ? `علایق مورد انتظار از شریک: ${String(user.hobbies_partner)}` : '',
        user.values_partner ? `ارزش‌های مشترک مورد انتظار: ${String(user.values_partner)}` : '',
        user.city ? `شهر: ${user.city}` : '',
        user.education ? `تحصیلات: ${String(user.education)}` : '',
      ].filter(Boolean).join('\\n').slice(0, 6000);
      if (!text.trim()) return new Map();

      const vector = await this.semanticEmbedding.embedText(text);
      if (!Array.isArray(vector) || vector.length === 0 || !vector.every(Number.isFinite)) {
        return new Map();
      }

      const result = await this.qdrant.query(QDRANT_SEMANTIC_COLLECTION, {
        query: vector,
        limit: safeCandidateIds.length,
        filter: {
          must: [
            { key: 'userId', match: { any: safeCandidateIds } },
            { key: 'semanticProfileVersion', match: { value: 2 } },
          ],
        },
        with_payload: false,
      });

      const scores = new Map<number, number>();
      for (const point of result.points ?? []) {
        const candidateId = Number(point.id);
        const rawScore = Number(point.score);
        if (
          !safeCandidateIds.includes(candidateId) ||
          !Number.isFinite(rawScore)
        ) continue;
        scores.set(candidateId, Math.max(0, Math.min(1, (rawScore + 1) / 2)));
      }
      return scores;
    } catch (error) {
      this.logger.warn(
        `Semantic pairwise scoring unavailable: ${error instanceof Error ? error.message : String(error)}`,
      );
      return new Map();
    }
  }

  private async findSemanticUsers(
    userId: number,
    limit: number,
    targetGender?: string,
  ): Promise<number[]> {
    try {
      const user = await this.userRepo.findOne({
        where: { id: userId, status: 'active' },
        select: [
          'id',
          'nickname',
          'aboutme',
          'hobbies_self',
          'values_self',
          'partner_about',
          'hobbies_partner',
          'values_partner',
          'city',
          'education',
        ],
      });

      if (!user) return [];

      const text = [
        user.nickname ? `نام نمایشی: ${user.nickname}` : '',
        user.aboutme ? `درباره من: ${user.aboutme}` : '',
        user.hobbies_self ? `علایق شخصی: ${String(user.hobbies_self)}` : '',
        user.values_self ? `ارزش‌های شخصی: ${String(user.values_self)}` : '',
        user.partner_about ? `انتظارات و اهداف رابطه: ${user.partner_about}` : '',
        user.hobbies_partner ? `علایق مورد انتظار از شریک: ${String(user.hobbies_partner)}` : '',
        user.values_partner ? `ارزش‌های مشترک مورد انتظار: ${String(user.values_partner)}` : '',
        user.city ? `شهر: ${user.city}` : '',
        user.education ? `تحصیلات: ${String(user.education)}` : '',
      ]
        .filter(Boolean)
        .join('\n')
        .slice(0, 6000);

      if (!text.trim()) return [];

      const vector = await this.semanticEmbedding.embedText(text);

      const must: Array<Record<string, unknown>> = [];

      if (targetGender) {
        must.push({
          key: 'gender',
          match: { value: targetGender },
        });
      }

      const result = await this.qdrant.query(QDRANT_SEMANTIC_COLLECTION, {
        query: vector,
        limit: Math.min(limit + 1, 500),
        filter: {
          must,
          must_not: [
            {
              key: 'userId',
              match: { value: userId },
            },
          ],
        },
        with_payload: false,
      });

      const ids = this.uniqueIds(
        result.points.map((point) => Number(point.id)).filter((id) => id !== userId),
      );

      return this.validateActiveUsers(ids, targetGender);
    } catch (error) {
      this.logger.warn(
        `Semantic retrieval unavailable: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );

      // بازیابی ساختاریافته و fallback دیتابیس همچنان کار می‌کنند.
      return [];
    }
  }
}
