import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { QdrantClient } from '@qdrant/js-client-rest';
import Redis from 'ioredis';

import { BoostQueueService } from '../../redis/boost-queue.service';

import { REDIS_CLIENT } from 'src/redis/redis.constants';
import { QDRANT_CLIENT } from 'src/qdrant/qdrant.provider';
import {
  QDRANT_SEMANTIC_COLLECTION,
} from 'src/feature-store/feature-store.constan';

import {
  buildSemanticProfileText,
  SemanticEmbeddingService,
} from 'src/feature-store/semantic-embedding.service';

@Injectable()
export class VectorSearchService {
  private readonly logger = new Logger(VectorSearchService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,

    @Inject(REDIS_CLIENT)
    private readonly redis: Redis,

    @Inject(QDRANT_CLIENT)
    private readonly qdrant: QdrantClient,

    private readonly boostQueue: BoostQueueService,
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

    // Candidate retrieval uses semantic vectors and validated boosts.
    // Personality is excluded; pairwise scoring checks current eligibility.
    const retrievalLimit = Math.min(Math.max(safeLimit * 5, 100), 500);

    const [boostedIds, semanticIds] = await Promise.all([
      this.getValidBoostedUsers(
        userId,
        targetGender,
        Math.min(safeLimit * 2, 100),
      ),
      this.findSemanticUsers(userId, retrievalLimit, targetGender),
    ]);

    const merged = this.uniqueIds([...semanticIds, ...boostedIds])
      .filter((id) => id !== userId);

    if (merged.length >= safeLimit) {
      return merged.slice(0, safeLimit);
    }

    // SQL fallback is profile/eligibility-neutral and never reads personality vectors.
    const fallbackIds = await this.getFallbackCandidates(
      userId,
      Math.min(safeLimit * 2, 500),
      targetGender,
    );

    return this.uniqueIds([...merged, ...fallbackIds])
      .filter((id) => id !== userId)
      .slice(0, safeLimit);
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

      throw error;
    }
  }

  private uniqueIds(ids: number[]): number[] {
    return [
      ...new Set(
        (ids ?? []).filter((id) => Number.isSafeInteger(id) && id > 0),
      ),
    ];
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

      const text = buildSemanticProfileText(user);

      if (!text.trim()) return [];

      const embedding = await this.semanticEmbedding.embedTextWithMetadata(text);

      const must: Array<Record<string, unknown>> = [
        {
          key: 'model_name',
          match: { value: embedding.modelName },
        },
        {
          key: 'model_version',
          match: { value: embedding.modelVersion },
        },
        {
          key: 'dimension',
          match: { value: embedding.dimension },
        },
      ];

      if (targetGender) {
        must.unshift({
          key: 'gender',
          match: { value: targetGender },
        });
      }

      const result = await this.qdrant.query(QDRANT_SEMANTIC_COLLECTION, {
        query: embedding.embedding,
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
      const activeIds = await this.validateActiveUsers(ids, targetGender);
      this.logger.log(
        `LIVE_TRACE vector user=${userId} qdrant_points=${result.points.length} unique_ids=${ids.length} active_ids=${activeIds.length}`,
      );

      return activeIds;
    } catch (error) {
      this.logger.error(
        `Semantic retrieval unavailable: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );

      throw new ServiceUnavailableException(
        'Semantic retrieval is unavailable',
      );
    }
  }
}
