import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { AiFeedback } from './entities/ai-feedback.entity';
import { CreateAiFeedbackDto } from './dto/create-ai-feedback.dto';
import { UserEventService } from 'src/user-event/user-event.service';
import { ConversionAnalyticsService } from './services/conversion-analytics.service';
import { Cron } from '@nestjs/schedule';
import { EventType } from 'src/user-event/type/event-type.enum';

@Injectable()
export class AiFeedbackService {
  private readonly logger = new Logger(AiFeedbackService.name);

  constructor(
    @InjectRepository(AiFeedback)
    private repo: Repository<AiFeedback>,
    private readonly userEventService: UserEventService,
    private readonly conversionAnalytics: ConversionAnalyticsService,
    @InjectQueue('ai-feedback') private feedbackQueue: Queue,
    @InjectQueue('conversion-analysis') private conversionQueue: Queue,
  ) {}

  async create(dto: CreateAiFeedbackDto & { userId: number }) {
    let saved: AiFeedback;
    const existing = dto.outputId
      ? await this.repo.findOne({
          where: {
            outputId: dto.outputId,
            userId: dto.userId,
            feature: dto.feature,
          },
        })
      : null;

    if (existing) {
      Object.assign(existing, dto);
      saved = await this.repo.save(existing);
    } else {
      try {
        saved = await this.repo.save(this.repo.create(dto));
      } catch (error) {
        const driverError = (error as { driverError?: { code?: string } })
          ?.driverError;
        if (!dto.outputId || driverError?.code !== 'ER_DUP_ENTRY') throw error;
        const raced = await this.repo.findOne({
          where: {
            outputId: dto.outputId,
            userId: dto.userId,
            feature: dto.feature,
          },
        });
        if (!raced) throw error;
        Object.assign(raced, dto);
        saved = await this.repo.save(raced);
      }
    }

    await Promise.all([
      this.feedbackQueue.add('new_feedback', saved, {
        jobId: `feedback-${saved.id}`,
        attempts: 3,
      }),
      this.conversionQueue.add(
        'analyze_conversion',
        { feedbackId: saved.id, userId: dto.userId },
        { jobId: `conversion-${saved.id}` },
      ),
      this.userEventService.log({
        userId: dto.userId,
        type: EventType.AI_FEEDBACK_SUBMITTED,
        idempotencyKey: `ai-feedback:${saved.id}`,
        metadata: {
          feedbackId: saved.id,
          feature: saved.feature,
          outputId: saved.outputId ?? null,
          modelVersion: saved.modelVersion ?? null,
          phase: saved.phase,
          score: saved.value?.score,
        },
      }),
    ]);

    return saved;
  }

  async getConversionInsights(userId?: number) {
    return this.conversionAnalytics.analyzeConversion(userId);
  }

  async getTopPerformingFeatures() {
    const insights = await this.conversionAnalytics.analyzeConversion();
    return insights.topPerformingFeatures;
  }

  @Cron('0 2 * * *')
  async trainConversionModel() {
    this.logger.log('Starting daily conversion model training...');

    const last30Days = new Date();
    last30Days.setDate(last30Days.getDate() - 30);

    const feedbacks = await this.repo.find({
      where: { createdAt: MoreThan(last30Days) },
      relations: ['user', 'user.payments'],
    });

    const trainingData = feedbacks.map((f) => ({
      feedbackId: String(f.id),
      userId: f.userId,
      feature: f.feature,
      phase: f.phase,
      feedbackType: f.feedbackType,
      impactScore: f.impactScore,
      source: f.source,
      value: f.value ?? {},
      context: f.context ?? {},
      outputId: f.outputId ?? null,
      modelVersion: f.modelVersion ?? null,
      createdAt: f.createdAt.toISOString(),
      convertedToPurchase: !!f.user?.payments?.some(
        (p) =>
          p.createdAt > f.createdAt &&
          p.createdAt <
            new Date(f.createdAt.getTime() + 7 * 24 * 60 * 60 * 1000),
      ),
      revenue: f.user?.payments?.reduce((sum, p) => sum + p.amount, 0) || 0,
    }));

    if (trainingData.length === 0) {
      return { status: 'skipped', submittedRecords: 0, reason: 'no feedback in the last 30 days' };
    }

    const jobId = `feedback-batch-${Date.now()}`;
    const job = await this.feedbackQueue.add(
      'train_conversion',
      {
        feedbacks: trainingData,
        timestamp: new Date(),
      },
      { jobId },
    );

    return {
      status: 'queued',
      jobId: String(job.id ?? jobId),
      submittedRecords: trainingData.length,
      feedbackIds: trainingData.map((item) => item.feedbackId),
    };
  }

  async findRecentForAdmin(limit = 50) {
    const safeLimit = Math.min(100, Math.max(1, Math.trunc(limit) || 50));
    const rows = await this.repo.find({
      take: safeLimit,
      order: { createdAt: 'DESC' },
    });
    return rows.map((feedback) => ({
      id: feedback.id,
      feature: feedback.feature,
      outputId: feedback.outputId ?? null,
      modelVersion: feedback.modelVersion ?? null,
      feedbackType: feedback.feedbackType ?? null,
      source: feedback.source ?? null,
      score: feedback.value?.score ?? null,
      createdAt: feedback.createdAt,
    }));
  }

  async findAll(limit = 100) {
    return this.repo.find({
      take: limit,
      order: { createdAt: 'DESC' },
    });
  }

  async getMetrics() {
    const total = await this.repo.count();
    const avgScore = await this.repo
      .createQueryBuilder('f')
      .select("AVG((f.value->>'score')::float)", 'avg')
      .getRawOne();

    return {
      total,
      averageScore: avgScore?.avg || 0,
    };
  }
}
