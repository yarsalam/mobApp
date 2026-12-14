import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ModerationLog } from './entities/moderation-log.entity';
import { User } from '../users/entities/user.entity';
import { ModerationService } from './moderation.service';

@Processor('moderation')
export class ModerationProcessor extends WorkerHost {
  private readonly logger = new Logger(ModerationProcessor.name);

  constructor(
    @InjectRepository(ModerationLog)
    private logRepo: Repository<ModerationLog>,
    @InjectRepository(User)
    private userRepo: Repository<User>,
    private readonly moderationService: ModerationService,
  ) {
    super();
  }

  async process(job: Job<any>): Promise<any> {
    switch (job.name) {
      case 'process-later':
        return this.processLater(job.data);
      case 'moderate-async':
        return this.moderateAsync(job.data);
      case 'update-trust-scores':
        return this.updateTrustScores();
      default:
        this.logger.warn(`Unknown job: ${job.name}`);
    }
  }

  private async processLater(data: {
    message: string;
    senderId: number;
    receiverId: number;
    operationId: string;
  }) {
    this.logger.log(`Processing delayed message from user ${data.senderId}`);
    return this.moderationService.processQueuedModeration(data);
  }

  private async moderateAsync(data: any) {
    // TODO: پیاده‌سازی
  }

  private async updateTrustScores() {
    this.logger.log('Updating trust scores...');

    // Query درست با QueryBuilder
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const usersWithViolations = await this.logRepo
      .createQueryBuilder('log')
      .select('log.userId', 'userId')
      .addSelect('COUNT(*)', 'violationCount')
      .where('log.createdAt > :date', { date: sevenDaysAgo })
      .andWhere('log.isSafe = false')
      .groupBy('log.userId')
      .getRawMany();

    for (const row of usersWithViolations) {
      const delta = -Math.min(row.violationCount * 5, 30);
      await this.userRepo
        .createQueryBuilder()
        .update(User)
        .set({
          trustScore: () => `GREATEST(0, LEAST(100, "trustScore" + ${delta}))`,
        })
        .where('id = :id', { id: row.userId })
        .execute();
    }

    this.logger.log(
      `Updated trust scores for ${usersWithViolations.length} users`,
    );
  }
}
