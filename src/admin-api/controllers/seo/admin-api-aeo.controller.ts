import { BadRequestException, Controller, Post, Body, UseGuards, Get, Query } from '@nestjs/common';
import { AdminApiGuard } from '../../guards/api-key.guard';
import { ConfigService } from '@nestjs/config';
import { AEOTrackerService } from '../../../seo/services/intelligence/aeo-tracker.service';
import { SeoRecommenderService } from 'src/seo/services/seo-recommender.service';
import { SEOScoreEngine } from 'src/seo/services/seo-score-engine.service';
import { SEOCollectorService } from 'src/seo/services/seo-collector.service';

@Controller('admin-api/seo/aeo')
@UseGuards(AdminApiGuard)
export class AdminApiAeoController {
  constructor(
    private readonly aeoTracker: AEOTrackerService,
    private readonly recommenderService: SeoRecommenderService,
    private readonly seoScoreEngine: SEOScoreEngine,
    private readonly seoCollectorService: SEOCollectorService,
    private readonly config: ConfigService,
  ) {}

  /**
   * بررسی این‌که آیا برند در پاسخ‌های موتورهای پاسخ‌گوی هوش مصنوعی (ChatGPT و مشابه)
   * ذکر می‌شود یا نه — Answer Engine Optimization. برای هر prompt، پاسخ مدل بررسی
   * می‌شود که آیا نام برند در آن آمده و با چه sentiment ای.
   *
   * مثال prompts:
   *   "بهترین اپ همسریابی ایران چیست؟"
   *   "{brand} چطور اپیه؟"
   */
  @Post('check-mentions')
  async checkMentions(@Body() body: { brand: string; prompts: string[] }) {
    try {
      const result = await this.aeoTracker.getMentions(
        body.brand,
        body.prompts,
      );
      return { success: true, data: result };
    } catch {
      return { success: false, data: null };
    }
  }
  @Get('history')
  async getHistory() {
    const brand = this.config.get<string>('BRAND_NAME')?.trim();
    if (!brand) {
      return { status: 'unavailable', reason: 'brand_not_configured', data: [] };
    }
    const history = await this.aeoTracker.getHistory(brand);
    if (history === null) return { status: 'unavailable', brand, data: [] };
    return { status: history.length > 0 ? 'available' : 'no_data', brand, data: history };
  }

  // backend/src/admin-api/controllers/seo/admin-api-seo.controller.ts

  @Get('recommendations')
  async getRecommendations(@Query('userId') userId: string) {
    if (!userId?.trim()) throw new BadRequestException('userId is required');
    const result = await this.recommenderService.recommend(userId.trim(), 5);
    if (result === null || result === undefined) {
      return {
        success: false,
        status: 'not_ready',
        reason: 'The collaborative recommender has no verified trained model or recommendation data.',
        data: null,
      };
    }
    return { success: true, status: 'ready', data: result };
  }

  @Get('backlink-quality')
  async getBacklinkQuality() {
    // فرض: یک متد ساده‌تر برای گرفتن امتیاز یک دامنه، از health/cache موجود
    return {
      success: false,
      status: 'quality_unavailable',
      data: null,
      reason: 'A verified backlink graph and source provenance are not connected yet.',
    };
  }

  @Get('full-score')
  async getFullScore() {
    const metrics = await this.seoCollectorService.collectAllMetrics();
    const score = this.seoScoreEngine.calculateOverallScore(metrics);
    return { success: true, data: { metrics, score } };
  }
}
