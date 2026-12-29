import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { SEOActivity } from '../entities/seo-activity.entity';
import { SEOMetrics } from '../entities/seo-metrics.entity';

@Injectable()
export class CampaignSEOService {
  private readonly logger = new Logger(CampaignSEOService.name);

  constructor(
    @InjectRepository(SEOActivity)
    private readonly activityRepo: Repository<SEOActivity>,
    @InjectRepository(SEOMetrics)
    private readonly metricsRepo: Repository<SEOMetrics>,
  ) {}

  async analyzeCampaigns() {
    try {
      const activities = await this.activityRepo.find({
        where: { performedAt: MoreThan(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)) },
      });
      if (!activities.length) return null;
      const metrics = {
        data_available: true,
        activityCount: activities.length,
        byPlatform: this.groupByPlatform(activities),
        financialMetricsStatus: 'unavailable_currency_not_recorded',
        aiPredictionsStatus: 'not_generated_no_verified_feature_contract',
        timestamp: new Date(),
      };
      // SEOActivity has no currency contract; do not aggregate mixed/unknown amounts.
      await this.metricsRepo.save({ metricDate: new Date(), type: 'campaign', data: metrics, score: null });
      return metrics;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Campaign analysis failed: ${message}`);
      return null;
    }
  }
  private groupByPlatform(activities: SEOActivity[]) {
    const groups: Record<string, number> = {};
    for (const activity of activities) {
      groups[activity.platform] = (groups[activity.platform] ?? 0) + 1;
    }
    return groups;
  }
  async createActivity(dto: Partial<SEOActivity>) {
    const activity = this.activityRepo.create(dto);
    return this.activityRepo.save(activity);
  }

  async getAllActivities(): Promise<SEOActivity[]> {
    return this.activityRepo.find({ order: { performedAt: 'DESC' }, take: 100 });
  }
}