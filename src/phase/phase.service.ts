import { Injectable, Logger, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { UserPhase } from './entities/user-phase.entity';
import { UserMetricsService } from '../user-metrics/user-metrics.service';
import { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.constants';
import { FeatureStoreService } from 'src/feature-store/feature-store.service';
import { User } from 'src/users/entities/user.entity';
import { PartitionedEvent } from 'src/user-event/entities/partitioned-event.entity';
import { Interaction } from 'src/interaction/entities/interaction.entity';
import { Message } from 'src/message/entities/message.entity';
import { EventType } from 'src/user-event/type/event-type.enum';
import { PersonalityService } from 'src/personality/personality.service';

const WEIGHT_TTL = 86400 * 90; // 90 روز

export interface PhaseWeights {
  matches: number;
  messages: number;
  views: number;
  retentionDays: number;
  boostUsed: number;
  cityUsers: number;
  learningScore: number;
  profileCompleteness: number;
  sentimentScore: number;
}

const DEFAULT_WEIGHTS: PhaseWeights = {
  matches: 2.5,
  messages: 2.0,
  views: 0.3,
  retentionDays: 1.5,
  boostUsed: 1.0,
  cityUsers: 5.0,
  learningScore: 4.0,
  profileCompleteness: 4.0,
  sentimentScore: 2.0,
};

@Injectable()
export class PhaseService {
  private readonly logger = new Logger(PhaseService.name);

  constructor(
    @InjectRepository(UserPhase)
    private readonly repo: Repository<UserPhase>,

    @InjectRepository(User)
    private readonly userRepo: Repository<User>,

    @InjectRepository(PartitionedEvent)
    private readonly eventRepo: Repository<PartitionedEvent>,

    @Inject(REDIS_CLIENT)
    private readonly redis: Redis,

    @InjectRepository(Interaction)
    private readonly interactionRepo: Repository<Interaction>,

    @InjectRepository(Message)
    private readonly messageRepo: Repository<Message>,

    private readonly metricsService: UserMetricsService,
    private readonly featureStore: FeatureStoreService,
    private readonly personalityService: PersonalityService,
  ) {}

  // ─── Dynamic Weights ──────────────────────────────────────────────────────

  async getWeight(key: keyof PhaseWeights): Promise<number> {
    const stored = await this.redis.get(`phase:weight:${key}`);
    return stored ? parseFloat(stored) : DEFAULT_WEIGHTS[key];
  }

  async setWeight(key: keyof PhaseWeights, value: number): Promise<void> {
    await this.redis.set(
      `phase:weight:${key}`,
      value.toString(),
      'EX',
      WEIGHT_TTL,
    );
  }

  async getAllWeights(): Promise<PhaseWeights> {
    const keys = Object.keys(DEFAULT_WEIGHTS) as (keyof PhaseWeights)[];
    const values = await Promise.all(keys.map((k) => this.getWeight(k)));
    return Object.fromEntries(
      keys.map((k, i) => [k, values[i]]),
    ) as unknown as PhaseWeights;
  }

  // ─── Learning Score ───────────────────────────────────────────────────────

  async calculateLearningScore(userId: number): Promise<number> {
    const cacheKey = `phase:learning_score:${userId}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) return parseFloat(cached);

    const events = await this.eventRepo.find({
      where: { userId },
      take: 200,
      order: { createdAt: 'DESC' },
    });

    // Match و پیام از امتیاز یادگیری حذف شده‌اند؛ تعامل زوج فقط در
    // qualifiedConversationCount و فقط یک بار در Phase محاسبه می‌شود.
    const nonConversationEvents = events.filter(
      (event) =>
        event.type !== EventType.MATCH &&
        event.type !== EventType.MESSAGE_SENT,
    );
    const usedFeatures = new Set(nonConversationEvents.map((e) => e.type));
    const featureDiversity = Math.min(usedFeatures.size / 10, 1) * 100;
    const slope = await this.metricsService.getEngagementSlope(userId);
    const guidanceRaw = await this.redis.get(`guidance:completion:${userId}`);
    const guidanceCompletion = guidanceRaw ? parseFloat(guidanceRaw) : 0;

    // نرمال‌سازی وزن‌های باقی‌مانده به بازه ۰ تا ۱۰۰
    const learningScore =
      (featureDiversity * 0.25 +
        guidanceCompletion * 0.2 +
        slope * 100 * 0.1) /
      0.55;

    const result = Math.round(learningScore * 100) / 100;
    await this.redis.set(cacheKey, result.toString(), 'EX', 600);
    return result;
  }

  private calculateMessageDepth(messages: Array<{ content?: string }>): number {
    if (messages.length === 0) return 0;

    const contents = messages
      .map((m) => m.content ?? '')
      .filter((c) => c.trim().length > 0);

    if (contents.length === 0) return 0;

    const avgLength =
      contents.reduce((sum, c) => sum + c.length, 0) / contents.length;

    const uniqueMessages = new Set(contents.map((c) => c.trim().toLowerCase()));
    const diversityRatio = uniqueMessages.size / contents.length;

    return Math.min((avgLength / 100) * diversityRatio * 100, 100);
  }

  /**
   * یک گفت‌وگوی واجد شرایط: پس از Match، حداقل سه پیام واقعی و
   * حداقل یک پیام از هر دو طرف. پیام یک‌طرفه یا Match بدون گفتگو شمرده نمی‌شود.
   */
  async getQualifiedConversationCount(
    userId: number,
    activeSince?: Date,
  ): Promise<number> {
    const matchEvents = await this.eventRepo.find({
      where: { userId, type: EventType.MATCH },
      order: { createdAt: 'DESC' },
      take: 2000,
    });

    const latestMatchByPair = new Map<string, { targetId: number; matchedAt: Date }>();
    for (const event of matchEvents) {
      const targetId = Number(event.targetUserId);
      if (!targetId || targetId === userId) continue;
      const low = Math.min(userId, targetId);
      const high = Math.max(userId, targetId);
      const key = `${low}:${high}`;
      if (!latestMatchByPair.has(key)) {
        latestMatchByPair.set(key, { targetId, matchedAt: event.createdAt });
      }
    }

    let qualified = 0;
    for (const { targetId, matchedAt } of latestMatchByPair.values()) {
      const rows = await this.messageRepo
        .createQueryBuilder('m')
        .select('m.from_id', 'senderId')
        .addSelect('COUNT(*)', 'messageCount')
        .addSelect('MAX(m.created_at)', 'lastMessageAt')
        .where(
          '((m.from_id = :userId AND m.to_id = :targetId) OR (m.from_id = :targetId AND m.to_id = :userId))',
          { userId, targetId },
        )
        .andWhere('m.created_at >= :matchedAt', { matchedAt })
        .groupBy('m.from_id')
        .getRawMany<{ senderId: string | number; messageCount: string | number; lastMessageAt: Date }>();

      const total = rows.reduce((sum, row) => sum + Number(row.messageCount), 0);
      const bothReplied = rows.some((row) => Number(row.senderId) === userId) &&
        rows.some((row) => Number(row.senderId) === targetId);
      const lastMessageAt = rows.reduce<Date | null>((latest, row) => {
        const value = new Date(row.lastMessageAt);
        return !latest || value > latest ? value : latest;
      }, null);

      if (
        total >= 3 &&
        bothReplied &&
        (!activeSince || (lastMessageAt !== null && lastMessageAt >= activeSince))
      ) {
        qualified += 1;
      }
    }
    return qualified;
  }

  async hasQualifiedConversation(userId: number): Promise<boolean> {
    return (await this.getQualifiedConversationCount(userId)) > 0;
  }

  private async armColdReturnQuota(userId: number): Promise<void> {
    const now = new Date();
    const startedAt = now.toISOString().slice(0, 19).replace('T', ' ');
    const expiresAt = new Date(now.getTime() + 30 * 86400000)
      .toISOString()
      .slice(0, 19)
      .replace('T', ' ');
    await this.userRepo.query(
      `UPDATE \`user\`
       SET metadata = JSON_SET(
         COALESCE(metadata, JSON_OBJECT()),
         '$.paywallColdQuota',
         JSON_OBJECT('startedAt', ?, 'expiresAt', ?, 'used', 0)
       )
       WHERE id = ?
         AND isCompleted = 1
         AND (
           JSON_EXTRACT(metadata, '$.paywallColdQuota.expiresAt') IS NULL
           OR CAST(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.paywallColdQuota.expiresAt')) AS DATETIME) <= ?
         )`,
      [startedAt, expiresAt, userId, startedAt],
    );
  }

  // ─── Phase Calculation ────────────────────────────────────────────────────

  async calculate(
    userId: number,
    externalMetrics?: any,
    strict = false,
  ): Promise<UserPhase> {
    try {
      // FIX: قبلاً فقط get7dMetrics صدا زده می‌شد و retentionDays، cityUsers، pastPayments
      // همیشه undefined بودند. حالا هر سه منبع موازی fetch می‌شوند.
      const [raw7d, extraMetrics, user] = await Promise.all([
        externalMetrics
          ? Promise.resolve(externalMetrics)
          : this.metricsService.get7dMetrics(userId),
        this.metricsService.buildExtraMetrics(userId),
        this.userRepo.findOne({ where: { id: userId } }),
      ]);

      // تعداد کاربران هم‌شهری — برای bonus cityUsers
      const cityUsers = user?.city
        ? await this.userRepo.count({ where: { city: user.city } })
        : 0;

      // ادغام همه metrics در یک object
      const sevenDaysAgo = new Date(Date.now() - 7 * 86400000);
      const qualifiedConversations7d =
        await this.getQualifiedConversationCount(userId, sevenDaysAgo);
      const baseMetrics = {
        matches7d: qualifiedConversations7d,
        messages7d: 0,
        views7d: raw7d.views7d ?? extraMetrics.views7d ?? 0,
        likes7d: raw7d.likes7d ?? 0,
        boostUsed7d: raw7d.boostUsed7d ?? extraMetrics.boostUsed7d ?? 0,
        retentionDays: extraMetrics.retentionDays ?? 0, // FIX: از buildExtraMetrics
        pastPayments: extraMetrics.pastPayments ?? 0, // FIX: از buildExtraMetrics
        cityUsers, // FIX: محاسبه واقعی
      };

      const [weights, learningScore, profileCompleteness, sentimentScore] =
        await Promise.all([
          this.getAllWeights(),
          this.calculateLearningScore(userId),
          this.getProfileCompleteness(userId),
          this.getSentimentScore(userId),
        ]);

      // فقط گفت‌وگوی واجد شرایط امتیاز تعامل می‌گیرد؛ پیام خام جداگانه شمرده نمی‌شود.
      const effectiveMatches = baseMetrics.matches7d;
      const effectiveMessages = 0;

      const score =
        effectiveMatches * weights.matches +
        effectiveMessages * weights.messages +
        baseMetrics.views7d * weights.views +
        baseMetrics.retentionDays * weights.retentionDays +
        baseMetrics.boostUsed7d * weights.boostUsed +
        (baseMetrics.cityUsers > 100 ? weights.cityUsers : 0) +
        (learningScore / 100) * weights.learningScore +
        profileCompleteness * weights.profileCompleteness +
        sentimentScore * weights.sentimentScore;

      const safeScore = isNaN(score) || !isFinite(score) ? 10 : score;

      let phase: string;
      if (safeScore >= 40) phase = 'hot';
      else if (safeScore >= 15) phase = 'warm';
      else phase = 'cold';

      let record = await this.repo.findOne({ where: { userId } });
      if (!record) record = this.repo.create({ userId });
      const previousPhase = record.phase;

      record.score = safeScore;
      record.phase = phase;
      record.learningScore = learningScore ?? 0;
      record.everPaid = baseMetrics.pastPayments > 0;

      const saved = await this.repo.save(record);

      await this.featureStore.syncPhaseScore(userId, phase, safeScore);
      await this.userRepo.update(userId, { phase: phase as any });

      // سهمیه فقط هنگام بازگشت واقعی از warm/hot به cold و پس از
      // داشتن حداقل یک گفت‌وگوی واجد شرایط فعال می‌شود.
      if (
        previousPhase &&
        previousPhase !== 'cold' &&
        phase === 'cold' &&
        user?.isCompleted &&
        (await this.hasQualifiedConversation(userId))
      ) {
        await this.armColdReturnQuota(userId);
      }
      return saved;
    } catch (error) {
      this.logger.error(
        `Phase calculation failed for user ${userId}: ${error.message}`,
      );
      if (strict) throw error;
      const fallback = await this.repo.findOne({ where: { userId } });
      if (!fallback) {
        return this.repo.save(
          this.repo.create({
            userId,
            phase: 'cold',
            score: 10,
            learningScore: 0,
            everPaid: false,
          }),
        );
      }
      return fallback;
    }
  }

  private calculateQualityMultiplier(metrics: any): {
    likeQuality: number;
    messageQuality: number;
  } {
    const likeQuality =
      metrics.matches7d > 0
        ? Math.min(metrics.matches7d / (metrics.likes7d || 1), 1)
        : 0.5;

    // FIX: قبلاً receivedMessages7d هرگز پر نمی‌شد → messages7d > 0 بود ولی
    // receivedMessages7d = 0 → messageQuality = 0 (اشتباه).
    // حالا: اگر داده نداریم → default 0.5
    const messageQuality =
      (metrics.receivedMessages7d ?? 0) > 0 && metrics.messages7d > 0
        ? Math.min(metrics.receivedMessages7d / metrics.messages7d, 1)
        : 0.5;

    return { likeQuality, messageQuality };
  }

  // ─── Reinforcement Learning ───────────────────────────────────────────────

  async learnFromFeedback(
    userId: number,
    event:
      | 'purchase'
      | 'match'
      | 'message'
      | 'boost_used'
      | 'churn'
      | 'profile_completed',
    context?: { amount?: number; productType?: string },
  ) {
    const rewardMap: Record<string, number> = {
      purchase: 2,
      match: 0.5,
      message: 0.3,
      boost_used: 0.4,
      churn: -1,
      profile_completed: 1.5,
    };

    const targetWeightMap: Record<string, keyof PhaseWeights> = {
      match: 'matches',
      message: 'messages',
      boost_used: 'boostUsed',
      churn: 'retentionDays',
      profile_completed: 'profileCompleteness',
    };

    if (event === 'churn') {
      const user = await this.userRepo.findOneBy({ id: userId });
      if (user) {
        const source = user.metadata?.acquisitionSource ?? 'organic';
        const currentRaw = await this.redis.get(`revenue:source:${source}`);
        const current = currentRaw ? parseFloat(currentRaw) : 1.0;
        const newWeight = Math.max(0.1, current + 0.01 * -0.5);
        await this.redis.set(`revenue:source:${source}`, newWeight.toString());
      }
    }

    const baseReward = rewardMap[event] ?? 0;
    const reward =
      context?.amount && context.amount > 100 ? baseReward * 1.5 : baseReward;
    const targetWeight = targetWeightMap[event];
    if (!targetWeight || reward === 0) return;

    const currentWeight = await this.getWeight(targetWeight);
    const learningRate = 0.01;
    const newWeight = Math.max(
      0.1,
      Math.min(10, currentWeight + learningRate * reward),
    );

    await this.setWeight(targetWeight, newWeight);

    this.logger.log(
      `Weight "${targetWeight}": ${currentWeight.toFixed(2)} → ${newWeight.toFixed(2)} (${event})`,
    );

    await this.calculate(userId);
  }

  // ─── Profile Completeness ─────────────────────────────────────────────────

  private async getProfileCompleteness(userId: number): Promise<number> {
    const cacheKey = `phase:completeness:${userId}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) return parseFloat(cached);

    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['userImages', 'phones'],
    });

    if (!user) return 0;

    const checks = [
      !!user.nickname,
      !!user.city,
      !!user.birth_year,
      !!user.aboutme && user.aboutme.length > 20,
      Array.isArray(user.hobbies_self) && user.hobbies_self.length > 0,
      Array.isArray(user.values_self) && user.values_self.length > 0,
      !!user.education,
      !!user.marital,
      user.isFaceVerified ?? false,
      (user.userImages?.length ?? 0) >= 2,
      user.phones?.some((p) => p.isVerified) ?? false,
    ];

    const completeness = checks.filter(Boolean).length / checks.length;
    await this.redis.set(cacheKey, completeness.toString(), 'EX', 1800);

    return completeness;
  }

  // ─── Sentiment Score ──────────────────────────────────────────────────────

  private async getSentimentScore(userId: number): Promise<number> {
    const cacheKey = `phase:sentiment:${userId}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) return parseFloat(cached);

    try {
      const personality =
        await this.personalityService.analyzePersonality(userId);

      const sentimentMap: Record<string, number> = {
        positive: 1.0,
        neutral: 0.5,
        negative: 0.0,
      };

      const score = sentimentMap[personality.sentiment] ?? 0.5;
      await this.redis.set(cacheKey, score.toString(), 'EX', 3600);

      return score;
    } catch {
      return 0.5;
    }
  }

  // ─── Read API ─────────────────────────────────────────────────────────────

  async get(userId: number): Promise<UserPhase> {
    let record = await this.repo.findOne({ where: { userId } });
    if (!record) {
      record = this.repo.create({ userId });
      await this.repo.save(record);
    }
    return record;
  }

  async markEverPaid(userId: number) {
    let record = await this.repo.findOne({ where: { userId } });
    if (!record) record = this.repo.create({ userId });
    record.everPaid = true;
    return this.repo.save(record);
  }

  async getPhaseMetrics(userId: number) {
    const phase = await this.get(userId);
    return {
      phase: phase.phase,
      score: phase.score,
      learningScore: phase.learningScore,
      everPaid: phase.everPaid,
      percentile: await this.calculatePercentile(phase.score),
      nextPhaseThreshold: this.getNextPhaseThreshold(phase.phase),
      suggestedActions: this.getSuggestedActions(phase.phase, phase.everPaid),
    };
  }

  private async calculatePercentile(score: number): Promise<number> {
    const total = await this.repo.count();
    if (total === 0) return 0;
    const less = await this.repo.count({
      where: { score: LessThan(Math.max(score, 0)) },
    });
    return Math.round((less / total) * 100);
  }

  private getNextPhaseThreshold(currentPhase: string): number {
    return currentPhase === 'cold' ? 15 : currentPhase === 'warm' ? 40 : 0;
  }

  private getSuggestedActions(phase: string, everPaid: boolean): string[] {
    const actions: string[] = [];
    switch (phase) {
      case 'cold':
        actions.push(
          'پروفایل خود را کامل کنید',
          'از بوست رایگان استفاده کنید',
          'عکس پروفایل باکیفیت آپلود کنید',
        );
        break;
      case 'warm':
        actions.push('برای شروع گفتگو اعتبار بخرید', 'با بوست بیشتر دیده شوید');
        if (!everPaid) actions.push('اولین خرید با تخفیف ویژه');
        break;
      case 'hot':
        actions.push(
          'VIP شوید و لایک نامحدود داشته باشید',
          'سوپرلایک روزانه رایگان',
        );
        break;
    }
    return actions;
  }

  async getPhaseDistribution() {
    const total = await this.repo.count();
    if (total === 0) return { cold: 0, warm: 0, hot: 0 };

    const [cold, warm, hot] = await Promise.all([
      this.repo.count({ where: { phase: 'cold' } }),
      this.repo.count({ where: { phase: 'warm' } }),
      this.repo.count({ where: { phase: 'hot' } }),
    ]);

    return {
      cold: Math.round((cold / total) * 100),
      warm: Math.round((warm / total) * 100),
      hot: Math.round((hot / total) * 100),
    };
  }
}
