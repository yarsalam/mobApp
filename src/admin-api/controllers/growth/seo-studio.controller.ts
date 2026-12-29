import {
  BadRequestException,
  BadRequestException,
  Controller,
  Get,
  Post,
  Query,
  Body,
  UseGuards,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AdminApiGuard } from '../../guards/api-key.guard';
import { ContentOpportunityService } from '../../../seo/services/intelligence/content-opportunity.service';
import { SEOService } from '../../../seo/services/seo.service';
import { ExternalSEOToolsService } from '../../../seo/services/external-seo-tools.service';
import { SERPFeatureHunterService } from '../../../seo/services/serp-feature-hunter.service';
import { CompetitorSEOService } from '../../../seo/services/competitor-seo.service';
import { ConfigService } from '@nestjs/config';
import { SEOCollectorService } from 'src/seo/services/seo-collector.service';
import { SEOScoreEngine } from 'src/seo/services/seo-score-engine.service';

@Controller('admin-api/growth/seo-studio')
@UseGuards(AdminApiGuard)
export class SeoStudioController {
  private readonly logger = new Logger(SeoStudioController.name);
  constructor(
    private readonly contentOpportunity: ContentOpportunityService,
    private readonly seoService: SEOService,
    private readonly externalTools: ExternalSEOToolsService,
    private readonly serpHunter: SERPFeatureHunterService,
    private readonly competitorSEO: CompetitorSEOService,
    private readonly config: ConfigService,
    private readonly seoCollectorService: SEOCollectorService,
    private readonly seoScoreEngine: SEOScoreEngine,
  ) {
  }

  @Get('content-ideas')
  async getContentIdeas(): Promise<any[]> {
    try {
      return await this.contentOpportunity.generateContentIdeas();
    } catch {
      return [];
    }
  }

  @Get('high-intent-content')
  async getHighIntentContent() {
    try {
      return await this.contentOpportunity.generateHighIntentContent();
    } catch {
      return [];
    }
  }

  @Get('behavioral-keywords')
  async getBehavioralKeywords() {
    try {
      return await this.seoService.discoverBehavioralKeywords();
    } catch {
      return [];
    }
  }

  @Get('keyword-rankings')
  async getKeywordRankings(@Query('keyword') keyword?: string) {
    if (!keyword?.trim()) throw new BadRequestException('keyword is required');
    const domain = this.config.get<string>('APP_DOMAIN');
    if (!domain) return { status: 'unavailable', data: null, reason: 'APP_DOMAIN is not configured.' };
    const data = await this.externalTools.getLiveSerpRanking(keyword.trim(), domain);
    return data ? { status: 'available', data } : { status: 'unavailable', data: null, reason: 'SERP provider data is unavailable.' };
  }
  @Get('serp-features')
  async getSERPFeatures(@Query('keyword') keyword: string) {
    try {
      const data = await this.serpHunter.huntFeatures(keyword);
      return Array.isArray(data) && data.length > 0
        ? { status: 'available', data }
        : { status: 'no_data', data: [] };
    } catch {
      return { status: 'unavailable', data: null, reason: 'SERP feature provider is unavailable.' };
    }
  }

  @Get('competitor-analysis')
  async getCompetitorAnalysis() {
    try {
      const data = await this.competitorSEO.analyzeCompetitors();
      return data
        ? { status: 'available', data }
        : { status: 'unavailable', data: null, reason: 'No verified competitor data provider is connected.' };
    } catch {
      throw new ServiceUnavailableException('Competitor analysis is unavailable');
    }
  }

  @Get('competitor-changes')
  async getCompetitorChanges() {
    try {
      return await this.competitorSEO.detectCompetitorChanges();
    } catch {
      throw new ServiceUnavailableException('Competitor change history is unavailable');
    }
  }

  @Get('ai-recommendations')
  async getAIRecommendations() {
    return {
      status: 'not_ready',
      data: null,
      reason: 'AI-012 collaborative recommender is not connected to a verified SEO content-interaction source or training lifecycle.',
    };
  }

  @Get('google-trends')
  async getGoogleTrends(
    @Query('keyword') keyword: string,
    @Query('geo') geo = 'IR',
  ) {
    try {
      return await this.externalTools.getGoogleTrends(keyword, geo);
    } catch {
      return null;
    }
  }

  @Post('keyword-gap')
  async getKeywordGap(@Body() body: { domain: string; competitors: string[] }) {
    try {
      return await this.externalTools.getKeywordGap(
        body.domain,
        body.competitors,
      );
    } catch {
      return [];
    }
  }

  @Get('health-summary')
  async getHealthSummary() {
    try {
      const metrics = await this.seoCollectorService.collectAllMetrics();
      const score = this.seoScoreEngine.calculateOverallScore(metrics);

      const recommendation =
        await this.seoScoreEngine.generateNextAction(score);

      return {
        overall: score.overall,
        breakdown: score.breakdown,
        status:
          score.overall === null
            ? 'unavailable'
            : score.overall >= 70
              ? 'good'
              : score.overall >= 40
                ? 'warning'
                : 'critical',
        nextAction: recommendation,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`health-summary failed: ${message}`);
      return {
        overall: null,
        breakdown: {},
        status: 'unknown',
        nextAction: null,
      };
    }
  }
}
