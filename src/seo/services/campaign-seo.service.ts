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

      const campaigns = activities.map((activity) => {
        const cost = Number(activity.cost ?? 0);
        const revenue = Number(activity.results?.revenue ?? 0);
        const roi = revenue - cost;
        return {
          ...activity,
          cost,
          roi,
          // Net ROI, not revenue/cost ROAS. Null when cost is zero.
          roi_percentage: cost > 0 ? (roi / cost) * 100 : null,
        };
      });
      const totalSpent = campaigns.reduce((sum, item) => sum + item.cost, 0);
      const totalRevenue = campaigns.reduce((sum, item) => sum + Number(item.results?.revenue ?? 0), 0);
      const validRoi = campaigns.map((item) => item.roi_percentage).filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
      const topCampaigns = [...campaigns]
        .sort((a, b) => (b.roi_percentage ?? Number.NEGATIVE_INFINITY) - (a.roi_percentage ?? Number.NEGATIVE_INFINITY))
        .slice(0, 5);
      const metrics = {
        data_available: true,
        totalSpent,
        totalRevenue,
        avgROI: validRoi.length ? validRoi.reduce((sum, value) => sum + value, 0) / validRoi.length : null,
        topCampaigns,
        byPlatform: this.groupByPlatform(campaigns),
        aiPredictionsStatus: 'not_generated_no_verified_feature_contract',
        timestamp: new Date(),
      };
      // Campaign ROI is not a normalized SEO quality score.
      await this.metricsRepo.save({
        metricDate: new Date(),
        type: 'campaign',
        data: metrics,
        score: null,
      });
      return metrics;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Campaign analysis failed: ${message}`);
      return null;
    }
  }

  private groupByPlatform(activities: Array<{ platform: string; cost: number; results: any }>) {
    const groups: Record<string, { count: number; revenue: number; cost: number }> = {};
    for (const activity of activities) {
      if (!groups[activity.platform]) groups[activity.platform] = { count: 0, revenue: 0, cost: 0 };
      groups[activity.platform].count += 1;
      groups[activity.platform].revenue += Number(activity.results?.revenue ?? 0);
      groups[activity.platform].cost += Number(activity.cost ?? 0);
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