import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  NotFoundException,
  Param,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { SEOActivity } from './entities/seo-activity.entity';
import { CampaignSEOService } from './services/campaign-seo.service';
import { SEOCollectorService } from './services/seo-collector.service';
import { SEORetentionService } from './services/analytics/seo-retention.service';
import { SEOService } from './services/seo.service';
import { ContentOpportunityService } from './services/intelligence/content-opportunity.service';
import { RevenueIntelligenceService } from 'src/revenue/revenue-intelligence.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SEORecommendation } from './entities/seo-recommendation.entity';
import { AutoExecutorService } from './services/intelligence/auto-executor.service';
import { RevenueAttributionService } from 'src/revenue/revenue-attribution.service';
import { SEOScoreEngine } from './services/seo-score-engine.service';

@ApiTags('seo')
@Controller('seo')
@UseGuards(JwtAuthGuard)
export class SEOController {
  constructor(
    @InjectRepository(SEORecommendation)
    private seoRecommendationRepo: Repository<SEORecommendation>,

    private readonly seoCollector: SEOCollectorService,
    private readonly campaignService: CampaignSEOService,
    private readonly seoRetentionService: SEORetentionService,
    private readonly seoService: SEOService,
    private readonly contentOpportunity: ContentOpportunityService,
    private readonly revenueIntelligence: RevenueIntelligenceService,
    private readonly revenueAttribution: RevenueAttributionService,
    private readonly autoExecutor: AutoExecutorService,
    private readonly seoScoreEngine: SEOScoreEngine,
  ) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'دریافت داشبورد سئو' })
  async getDashboard() {
    const metrics = await this.seoCollector.collectAllMetrics();
    return {
      success: true,
      data: metrics,
    };
  }

  @Get('revenue-dashboard')
  @ApiOperation({ summary: 'داشبورد درآمدی سئو' })
  async getRevenueDashboard(): Promise<{ success: boolean; data: any }> {
    const metrics = await this.seoCollector.collectAllMetrics();
    const score = this.seoScoreEngine.calculateOverallScore(metrics);
    const attribution = await this.revenueAttribution.calculateLTVBySource();
    const opportunities = await this.contentOpportunity.generateContentIdeas();
    const userCount = typeof metrics?.user?.eligibleUsers === 'number' ? metrics.user.eligibleUsers : null;
    const totalRevenue = typeof metrics?.campaign?.totalRevenue === 'number' ? metrics.campaign.totalRevenue : null;
    const revenuePerUser = userCount && userCount > 0 && totalRevenue !== null ? totalRevenue / userCount : null;
    const ltvByCurrency = attribution.reduce((acc, item) => {
      const current = acc[item.currency] ?? { revenue: 0, users: 0 };
      current.revenue += Number(item.totalRevenue);
      current.users += Number(item.userCount);
      acc[item.currency] = current;
      return acc;
    }, {} as Record<string, { revenue: number; users: number }>);
    const averageLTVByCurrency = Object.fromEntries(Object.entries(ltvByCurrency).map(([currency, value]) => [
      currency, value.users > 0 ? value.revenue / value.users : null,
    ]));
    const bestSourceByCurrency = Object.fromEntries(Object.keys(ltvByCurrency).map((currency) => [
      currency, attribution.filter((item) => item.currency === currency).sort((a, b) => b.ltv - a.ltv)[0] ?? null,
    ]));
    const forecast = null;
    return {
      success: true,
      data: {
        summary: { totalRevenue, seoScore: score.effective, growthRate: metrics?.campaign?.growthRate ?? null, revenuePerUser },
        attribution: {
          bySource: attribution,
          bestSourceByCurrency,
          averageLTVByCurrency,
        },
        forecast,
        forecastStatus: forecast ? 'available' : 'unavailable',
        opportunities: Array.isArray(opportunities) ? opportunities.slice(0, 5) : [],
        scaling: null,
        scalingStatus: 'unavailable_no_measured_server_load',
        recommendations: score.recommendations ?? [],
      },
    };
  }

  @Post('activity')
  @ApiOperation({ summary: 'ثبت فعالیت سئو' })
  async createActivity(@Body() activity: Partial<SEOActivity>) {
    const result = await this.campaignService.createActivity(activity);
    return {
      success: true,
      data: result,
    };
  }

  @Get('recommendations')
  @ApiOperation({ summary: 'دریافت پیشنهادات سئو' })
  async getRecommendations() {
    const metrics = await this.seoCollector.collectAllMetrics();
    const score = this.seoScoreEngine.calculateOverallScore(metrics);
    return {
      success: true,
      data: { recommendations: score.recommendations ?? [] },
    };
  }

  // در SEOController
  @Get('admin/dashboard')
  async getAdminDashboard() {
    const [overall, retention, keywords, opportunities, forecast] = await Promise.all([
      this.seoCollector.collectAllMetrics(),
      this.seoRetentionService.getKeywordRetentionReport(),
      this.seoService.discoverBehavioralKeywords(),
      this.contentOpportunity.generateHighIntentContent(),
      this.revenueIntelligence.forecastRevenue(90),
    ]);
    const overallScore = this.seoScoreEngine.calculateOverallScore(overall);
    return {
      success: true,
      data: {
        overall: {
          score: overallScore.overall,
          technical: overall?.technical?.score ?? null,
          userSignals: overall?.user?.score ?? null,
          campaigns: overall?.campaign?.score ?? null,
          competitors: overall?.competitor?.score ?? null,
        },
        retentionByKeyword: Array.isArray(retention) ? retention.slice(0, 10) : [],
        behavioralKeywords: Array.isArray(keywords) ? keywords.slice(0, 20) : [],
        contentOpportunities: Array.isArray(opportunities) ? opportunities : [],
        revenueForecast: forecast ?? null,
        recommendations: overallScore.recommendations ?? [],
        learnings: [],
        learningsStatus: 'unavailable_no_verified_learning_evidence',
      },
    };
  }

  @Post('execute-recommendation/:id')
  async executeRecommendation(@Param('id') id: number) {
    const rec = await this.seoRecommendationRepo.findOne({ where: { id } });
    if (!rec) throw new NotFoundException();
    await this.autoExecutor.executeRecommendation(rec);
    return { status: 'executed' };
  }
}
