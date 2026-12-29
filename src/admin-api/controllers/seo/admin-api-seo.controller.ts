import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Logger,
  Post,
  Query,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { AdminApiGuard } from '../../guards/api-key.guard';
import { SEOCollectorService } from '../../../seo/services/seo-collector.service';
import { SEOService } from '../../../seo/services/seo.service';
import { SEORetentionService } from '../../../seo/services/analytics/seo-retention.service';
import { ContentOpportunityService } from '../../../seo/services/intelligence/content-opportunity.service';
import { RevenueIntelligenceService } from '../../../revenue/revenue-intelligence.service';
import { RevenueAttributionService } from 'src/revenue/revenue-attribution.service';
import { ExternalSEOToolsService } from 'src/seo/services/external-seo-tools.service';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { SEOMetrics } from 'src/seo/entities/seo-metrics.entity';
import { User } from 'src/users/entities/user.entity';
import { Payment } from 'src/payments/entities/payment.entity';
import { PartitionedEvent } from 'src/user-event/entities/partitioned-event.entity';
import { SEOScoreEngine } from 'src/seo/services/seo-score-engine.service';
import { SeoRecommenderService } from 'src/seo/services/seo-recommender.service';

@Controller('admin-api/seo')
@UseGuards(AdminApiGuard)
export class AdminApiSeoController {
  private readonly logger = new Logger(AdminApiSeoController.name);
  private readonly aiSeoUrl: string;

  constructor(
    private readonly seoCollector: SEOCollectorService,
    private readonly seoRetentionService: SEORetentionService,
    private readonly seoService: SEOService,
    private readonly contentOpportunity: ContentOpportunityService,
    private readonly revenueIntelligence: RevenueIntelligenceService,
    private readonly revenueAttribution: RevenueAttributionService,
    private readonly httpService: HttpService,
    private readonly config: ConfigService,
    private readonly externalTools: ExternalSEOToolsService,
    private readonly seoScoreEngine: SEOScoreEngine,
    private readonly recommenderService: SeoRecommenderService,

    @InjectRepository(SEOMetrics)
    private readonly seoMetricsRepo: Repository<SEOMetrics>,

    @InjectRepository(User)
    private readonly userRepo: Repository<User>,

    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,

    @InjectRepository(PartitionedEvent)
    private readonly eventRepo: Repository<PartitionedEvent>,
  ) {
    this.aiSeoUrl = this.config.get('AI_SEO_URL') || 'http://ai_seo:8021';
  }

  @Get('audience-overview')
  async getAudienceOverview(@Query('days') daysQuery?: string) {
    const days = Number(daysQuery ?? 30);
    if (!Number.isInteger(days) || days < 7 || days > 90) {
      throw new BadRequestException('days must be an integer from 7 to 90');
    }
    const minimumCohortSize = 20;
    const since = new Date(Date.now() - days * 86_400_000);
    const [registered, completed, eventRows, paymentRows] = await Promise.all([
      this.userRepo.createQueryBuilder('u').where('u.createdAt >= :since', { since }).getCount(),
      this.userRepo.createQueryBuilder('u').where('u.createdAt >= :since', { since }).andWhere('u.isCompleted = :completed', { completed: true }).getCount(),
      this.eventRepo.createQueryBuilder('e')
        .select('e.type', 'type')
        .addSelect('COUNT(*)', 'eventCount')
        .addSelect('COUNT(DISTINCT e.userId)', 'userCount')
        .where('e.createdAt >= :since', { since })
        .groupBy('e.type')
        .getRawMany<{ type: string; eventCount: string; userCount: string }>(),
      this.paymentRepo.createQueryBuilder('p')
        .select('p.currency', 'currency')
        .addSelect('COUNT(*)', 'paymentCount')
        .addSelect('COUNT(DISTINCT p.userId)', 'userCount')
        .addSelect('SUM(p.amount)', 'grossAmountStoredUnits')
        .where('p.status = :status', { status: 'paid' })
        .andWhere('p.createdAt >= :since', { since })
        .groupBy('p.currency')
        .getRawMany<{ currency: string; paymentCount: string; userCount: string; grossAmountStoredUnits: string }>(),
    ]);
    const eventMap = new Map(eventRows.map((row) => [row.type, row]));
    const aggregate = (type: string) => {
      const row = eventMap.get(type);
      const users = Number(row?.userCount ?? 0);
      if (!row) return { status: 'no_data', users: null, events: null };
      if (users < minimumCohortSize) return { status: 'suppressed', users: null, events: null };
      return { status: 'available', users, events: Number(row?.eventCount ?? 0) };
    };
    const profileCompletion = registered === 0
      ? { status: 'no_data', registered: null, completed: null, rate: null }
      : registered < minimumCohortSize || completed < minimumCohortSize
        ? { status: 'suppressed', registered: null, completed: null, rate: null }
      : { status: 'available', registered, completed, rate: registered > 0 ? Math.round((completed / registered) * 1000) / 1000 : null };
    const paidPurchasesByCurrency = paymentRows.map((row) => {
      const users = Number(row.userCount ?? 0);
      return users < minimumCohortSize
        ? { currency: row.currency, status: 'suppressed', users: null, payments: null, grossAmountStoredUnits: null, amountUnit: null }
        : { currency: row.currency, status: 'available', users, payments: Number(row.paymentCount), grossAmountStoredUnits: Number(row.grossAmountStoredUnits), amountUnit: row.currency === 'IRT' ? 'ریال' : row.currency === 'USDT' ? 'سنت USDT' : row.currency === 'BTC' ? 'ساتوشی' : 'واحد ذخیره‌شده' };
    });
    return {
      windowDays: days, minimumCohortSize,
      profileCompletion,
      behavioralFunnel: [
        { step: 'app_open', label: 'بازکردن برنامه', ...aggregate('app_open') },
        { step: 'login', label: 'ورود', ...aggregate('login') },
        { step: 'profile_view', label: 'بازدید پروفایل', ...aggregate('profile_view') },
        { step: 'like', label: 'علاقه‌مندی', ...aggregate('like') },
        { step: 'match', label: 'تطابق', ...aggregate('match') },
        { step: 'message_sent', label: 'ارسال پیام', ...aggregate('message_sent') },
      ],
      interactionOutcomes: {
        like: aggregate('like'), superlike: aggregate('superlike'),
        skip: aggregate('skip'), match: aggregate('match'),
      },
      featureAdoption: {
        aiSuggestionShown: aggregate('ai_suggestion_shown'),
        aiSuggestionAccepted: aggregate('ai_suggestion_accepted'),
        aiChatStarted: aggregate('ai_chat_started'),
        promotionShown: aggregate('promotion_shown'),
        promotionClicked: aggregate('promotion_clicked'),
        notificationClicked: aggregate('notification_clicked'),
      },
      paidPurchasesByCurrency,
      limitations: [
        'قیف رفتاری شمارش کاربران یکتا در هر رویداد است و به‌معنی مسیر ترتیبی یا نرخ تبدیل مرحله‌به‌مرحله نیست.',
        'مرحله‌های جزئی تکمیل پروفایل در رویدادها ذخیره نشده‌اند؛ فقط وضعیت isCompleted گزارش می‌شود.',
        'PaymentStatus فعلی وضعیت refund/chargeback ندارد؛ مبالغ gross paid و در کوچک‌ترین واحد ذخیره‌سازی هر ارز هستند و درآمد خالص یا قابل‌مقایسه بین ارزها محسوب نمی‌شوند.',
        'هر گروه با کمتر از حداقل cohort به‌صورت کامل سرکوب می‌شود.',
      ],
    };
  }
  @Get('dashboard')
  async getDashboard() {
    const metrics = await this.seoCollector.collectAllMetrics();
    return metrics;
  }

  @Get('recommendations')
  async getRecommendations() {
    try {
      const metrics = await this.seoCollector.collectAllMetrics();
      const score = this.seoScoreEngine.calculateOverallScore(metrics);
      return score.recommendations;
    } catch (error: unknown) {
      this.logger.error('SEO recommendations failed', error);
      throw new ServiceUnavailableException('SEO recommendations are temporarily unavailable');
    }
  }

  @Get('funnel')
  async getFunnel() {
    try {
      const since = new Date(Date.now() - 30 * 86_400_000);
      const organicSources = ['organic'];
      const [searchConsole, registrations, paidUsers, revenueRows] = await Promise.all([
        this.externalTools.getSearchConsoleData(process.env.GOOGLE_SEARCH_CONSOLE_SITE, 30),
        this.userRepo.createQueryBuilder('u')
          .where('u.acquisitionSource IN (:...sources)', { sources: organicSources })
          .andWhere('u.createdAt > :since', { since })
          .getCount(),
        this.paymentRepo.createQueryBuilder('p')
          .innerJoin('p.user', 'u')
          .where('u.acquisitionSource IN (:...sources)', { sources: organicSources })
          .andWhere('p.status = :status', { status: 'paid' })
          .andWhere('p.createdAt > :since', { since })
          .select('COUNT(DISTINCT u.id)', 'count')
          .getRawOne(),
        this.paymentRepo.createQueryBuilder('p')
          .innerJoin('p.user', 'u')
          .where('u.acquisitionSource IN (:...sources)', { sources: organicSources })
          .andWhere('p.status = :status', { status: 'paid' })
          .andWhere('p.createdAt > :since', { since })
          .select('p.currency', 'currency')
          .addSelect('SUM(p.amount)', 'grossAmountStoredUnits')
          .groupBy('p.currency')
          .getRawMany(),
      ]);
      return {
        status: 'available',
        windowDays: 30,
        steps: [
          { step: 'impressions', label: 'نمایش در جستجو', count: searchConsole?.dataAvailable ? searchConsole.totalImpressions : null, status: searchConsole?.dataAvailable ? 'available' : 'no_data' },
          { step: 'clicks', label: 'کلیک', count: searchConsole?.dataAvailable ? searchConsole.totalClicks : null, status: searchConsole?.dataAvailable ? 'available' : 'no_data' },
          { step: 'registrations', label: 'ثبت‌نام با منبع ارگانیک ثبت‌شده', count: registrations, status: 'available' },
          { step: 'paid', label: 'کاربر دارای پرداخت موفق با منبع ارگانیک ثبت‌شده', count: Number(paidUsers?.count ?? 0), status: 'available' },
        ],
        revenue30dByCurrency: revenueRows.map((row) => ({
          currency: row.currency,
          grossAmountStoredUnits: Number(row.grossAmountStoredUnits),
          amountUnit: row.currency === 'IRT' ? 'ریال' : row.currency === 'USDT' ? 'سنت USDT' : row.currency === 'BTC' ? 'ساتوشی' : 'واحد ذخیره‌شده',
        })),
        limitations: [
          'نمایش و کلیک فقط در صورت اتصال Search Console گزارش می‌شود؛ نبود اتصال به صفر تبدیل نمی‌شود.',
          'منبع ارگانیک فقط از acquisitionSource ثبت‌شده محاسبه می‌شود؛ مقدار نامشخص به‌صورت ارگانیک فرض نمی‌شود.',
          'مبالغ به تفکیک ارز و در واحد ذخیره‌سازی هستند؛ بین ارزها جمع یا تبدیل نمی‌شوند.',
        ],
      };
    } catch (error) {
      this.logger.error('SEO funnel failed', error);
      throw new ServiceUnavailableException('SEO funnel data is temporarily unavailable');
    }
  }
  @Get('trends-mom')
  async getTrendsMoM() {
    try {
      const monthAgo = new Date(Date.now() - 30 * 86_400_000);
      const findClosest = (type: string) =>
        this.seoMetricsRepo
          .createQueryBuilder('m')
          .where('m.type = :type', { type })
          .andWhere('m.metricDate <= :d', { d: monthAgo })
          .orderBy('m.metricDate', 'DESC')
          .getOne();

      // بعد:
      const [current, prevTechnical] = await Promise.all([
        this.seoCollector.collectAllMetrics(),
        findClosest('technical'),
      ]);

      const currentScore = this.seoScoreEngine.calculateOverallScore(current);

      const pctDelta = (curr: number | null, prev?: number | null) =>
        curr === null || prev === null || prev === undefined || prev === 0
          ? null
          : Math.round(((curr - prev) / prev) * 1000) / 10;

      // Campaign activity has no verified currency/financial contract.
      // Do not turn unavailable revenue into a measured zero.
      const currCampaignRevenue: number | null = null;
      const prevCampaignRevenue: number | null = null;
      const currTechnicalScore =
        typeof currentScore?.breakdown?.technical === 'number'
          ? currentScore.breakdown.technical
          : null;

      return {
        campaignRevenue: {
          current: currCampaignRevenue,
          previous: prevCampaignRevenue,
          deltaPercent: pctDelta(currCampaignRevenue, prevCampaignRevenue),
        },
        technicalScore: {
          current: currTechnicalScore,
          previous: prevTechnical?.score ?? null,
          deltaPercent: pctDelta(currTechnicalScore, prevTechnical?.score),
        },
      };
    } catch (error: unknown) {
      this.logger.error('SEO MoM trends failed', error);
      return { campaignRevenue: null, technicalScore: null };
    }
  }

  @Get('traffic-proxy-history')
  async getTrafficProxyHistory(@Query('days') days?: string) {
    try {
      const n = Math.min(365, Math.max(14, Number(days) || 90));
      const rows = await this.userRepo
        .createQueryBuilder('u')
        .select('DATE(u.createdAt)', 'date')
        .addSelect('COUNT(*)', 'count')
        .where('u.createdAt > :since', {
          since: new Date(Date.now() - n * 86_400_000),
        })
        .groupBy('date')
        .orderBy('date', 'ASC')
        .getRawMany();

      return rows.map((r) => ({
        date: r.date,
        traffic: parseInt(r.count, 10),
      }));
    } catch (error: unknown) {
      this.logger.error('Traffic proxy history failed', error);
      throw new ServiceUnavailableException('Traffic proxy history is temporarily unavailable');
    }
  }

  @Get('revenue-dashboard')
  async getRevenueDashboard() {
    const attribution = await this.revenueAttribution.calculateLTVBySource();
    return attribution;
  }

  @Get('behavioral-keywords')
  async getBehavioralKeywords() {
    return this.seoService.discoverBehavioralKeywords();
  }

  @Get('admin-dashboard')
  async getAdminDashboard() {
    // تجمیع داده‌ها از سرویس‌ها - هر کدوم در try/catch خودش
    const [overall, retention, keywords, opportunities, forecastResult] =
      await Promise.all([
        this.seoCollector.collectAllMetrics().catch((e) => {
          this.logger.error('collectAllMetrics failed', e);
          return null;
        }),
        this.seoRetentionService.getKeywordRetentionReport().catch((e) => {
          this.logger.error('getKeywordRetentionReport failed', e);
          return [];
        }),
        this.seoService.discoverBehavioralKeywords().catch((e) => {
          this.logger.error('discoverBehavioralKeywords failed', e);
          return [];
        }),
        this.contentOpportunity.generateHighIntentContent().catch((e) => {
          this.logger.error('generateHighIntentContent failed', e);
          return [];
        }),
        this.revenueIntelligence.forecastRevenue(90).catch((e) => {
          this.logger.error('forecastRevenue failed', e);
          return null;
        }),
      ]);
    const overallScore = overall
      ? this.seoScoreEngine.calculateOverallScore(overall)
      : null;

    // ۱. استخراج داده‌های کمپین و رقبا (با نام صحیح)
    const campaign = overall?.campaign; // verified activity aggregates only

    // ۲. استخراج nextMonth از forecast آرایه‌ای
    const forecastArray = forecastResult?.forecast; // آرایه پیش‌بینی
    const nextMonthRevenue = forecastArray?.length
      ? forecastArray[0].revenue
      : 0;

    // ۳. ساخت پاسخ نهایی
    return {
      overall: {
        score: overallScore ?? {
          overall: null,
          effective: null,
          grade: 'N/A',
          breakdown: {},
          recommendations: [],
        },
        technical: {
          lcp: overall?.technical?.lcp ?? null,
          cls: overall?.technical?.cls ?? null,
          fid: overall?.technical?.fid ?? null,
          mobileScore: overall?.technical?.mobileScore ?? null,
          crawlErrors: overall?.technical?.crawlErrors ?? null,
          brokenLinks: overall?.technical?.brokenLinks ?? null,
        },
        campaigns: {
          activityCount: campaign?.activityCount ?? null,
          byPlatform: campaign?.byPlatform ?? null,
          financialMetricsStatus: campaign?.financialMetricsStatus ?? 'unavailable',
          aiPredictionsStatus: campaign?.aiPredictionsStatus ?? 'unavailable',
        },
        competitors: {
          status: 'unavailable',
          threats: null,
        },
      },
      retentionByKeyword: retention,
      behavioralKeywords: keywords,
      contentOpportunities: opportunities,
      revenueForecast: {
        nextMonth: forecastResult?.forecast?.[0]?.revenue ?? null,
        growthRate: forecastResult?.growthRate ?? null,
        status: forecastResult ? 'available' : 'unavailable',
      },
      recommendations: [],
      learnings: [],
    };
  }

  @Get('content-opportunities')
  async getContentOpportunities() {
    return this.contentOpportunity.generateHighIntentContent();
  }

  @Get('competitor-analysis')
  getCompetitorAnalysis() {
    return {
      status: 'unavailable',
      data: null,
      reason: 'No verified competitor traffic/backlink provider is connected; placeholder competitor data is disabled.',
    };
  }

  // @Get('competitor-changes')
  // async getCompetitorChanges() {
  //   try {
  //     const { data } = await this.httpService.axiosRef.get(
  //       `${this.aiSeoUrl}/competitor-changes`,
  //     );
  //     return data;
  //   } catch (error: unknown) {
  //     this.logger.error('Failed to fetch competitor changes', error);
  //     return [];
  //   }
  // }

  // @Get('serp-features')
  // async getSERPFeatures(@Query('keyword') keyword: string) {
  //   try {
  //     const { data } = await this.httpService.axiosRef.get(
  //       `${this.aiSeoUrl}/serp-features?keyword=${encodeURIComponent(keyword)}`,
  //     );
  //     return data;
  //   } catch (error: unknown) {
  //     this.logger.error('Failed to fetch SERP features', error);
  //     return [];
  //   }
  // }

  // @Get('keywords-ranking')
  // async getKeywordsRanking() {
  //   return this.seoService.discoverBehavioralKeywords();
  // }

  // @Get('keywords-ranking')
  // async getKeywordsRanking() {
  //   try {
  //     return await this.seoService.discoverBehavioralKeywords();
  //   } catch (error: unknown) {
  //     this.logger.error('SEO keywords ranking failed, returning mock', error);
  //     // داده‌های Mock برای نمایش در پنل
  //     return [
  //       { keyword: 'همسریابی', position: 3, volume: 12000, trend: 'up' },
  //       { keyword: 'دوستیابی', position: 8, volume: 8000, trend: 'stable' },
  //       { keyword: 'ازدواج', position: 12, volume: 15000, trend: 'down' },
  //     ];
  //   }
  // }

  // @Get('competitor-changes')
  // async getCompetitorChanges() {
  //   try {
  //     const { data } = await this.httpService.axiosRef.get(
  //       `${this.aiSeoUrl}/competitor-changes`,
  //     );
  //     return data;
  //   } catch (error: unknown) {
  //     this.logger.error('Competitor changes fetch failed');
  //     return [];
  //   }
  // }

  @Get('serp-features')
  async getSERPFeatures(@Query('keyword') keyword: string) {
    try {
      const { data } = await this.httpService.axiosRef.get(
        `${this.aiSeoUrl}/serp-features?keyword=${encodeURIComponent(keyword)}`,
      );
      return data;
    } catch (error: unknown) {
      this.logger.error('SERP features fetch failed', error);
      return []; // یا یک Mock مناسب
    }
  }

  @Get('full-score')
  async getFullScore() {
    const metrics = await this.seoCollector.collectAllMetrics();
    const score = this.seoScoreEngine.calculateOverallScore(metrics);
    return { success: true, data: { metrics, score } };
  }

  @Get('recommendations/personalized')
  async getPersonalizedRecommendations(@Query('userId') userId: string) {
    const data = await this.recommenderService.recommend(userId, 5);
    return { success: true, data };
  }

  @Get('backlink-quality')
  async getBacklinkQuality(@Query('domain') domain: string) {
    return {
      success: false,
      status: 'quality_unavailable',
      data: null,
      reason: 'A verified backlink graph and source provenance are not connected yet.',
    };
  }

  @Get('google-trends')
  async getGoogleTrends(
    @Query('keyword') keyword: string,
    @Query('geo') geo?: string,
  ) {
    return this.externalTools.getGoogleTrends(keyword, geo ?? 'IR');
  }

  @Post('keyword-gap')
  async getKeywordGap(@Body() body: { domain: string; competitors: string[] }) {
    return this.externalTools.getKeywordGap(body.domain, body.competitors);
  }

  @Get('keywords-ranking')
  async getKeywordsRanking(@Query('keyword') keyword?: string) {
    // Search Console remains the source of truth for Google keyword rankings.
    const gscData = await this.externalTools.getSearchConsoleData(
      process.env.GOOGLE_SEARCH_CONSOLE_SITE,
      90,
    );

    // A provider error (for example HTTP 403) is not the same as a successful
    // query with no rows. Preserve that distinction for the Admin UI.
    if (gscData === null || gscData === undefined) {
      throw new ServiceUnavailableException('Google Search Console data is unavailable');
    }
    if (!Array.isArray(gscData.rows)) {
      throw new ServiceUnavailableException('Google Search Console returned an invalid response');
    }
    if (gscData.rows.length === 0) return [];

    const rows = gscData.rows as any[];
    const normalizedKeyword = keyword?.trim().toLocaleLowerCase();
    const filtered = normalizedKeyword
      ? rows.filter((r: any) =>
          String(r.keys?.[0] ?? '').toLocaleLowerCase().includes(normalizedKeyword),
        )
      : rows;

    return filtered
      .slice(0, 50)
      .map((r: any) => ({
        keyword: r.keys?.[0] ?? '',
        page: r.keys?.[1] ?? '',
        position: Math.round(r.position ?? 100),
        volume: r.impressions ?? 0,
        clicks: r.clicks ?? 0,
        ctr: r.ctr ?? 0,
        trend: r.position < 15 ? 'up' : r.position > 30 ? 'down' : 'stable',
        difficulty: undefined,
      }))
      .sort((a: any, b: any) => a.position - b.position);
  }
}
