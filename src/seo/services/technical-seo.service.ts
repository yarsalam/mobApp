import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SEOMetrics } from '../entities/seo-metrics.entity';
import { ExternalSEOToolsService } from './external-seo-tools.service';

@Injectable()
export class TechnicalSEOService {
  private readonly logger = new Logger(TechnicalSEOService.name);

  constructor(
    @InjectRepository(SEOMetrics)
    private readonly metricsRepo: Repository<SEOMetrics>,
    private readonly externalTools: ExternalSEOToolsService,
  ) {}

  async analyzeTechnicalSEO() {
    try {
      const [psiMobile, psiDesktop, crux, gsc] = await Promise.all([
        this.externalTools.getPageSpeedMetrics(undefined, 'mobile'),
        this.externalTools.getPageSpeedMetrics(undefined, 'desktop'),
        this.externalTools.getCruxData(),
        this.externalTools.getSearchConsoleData(undefined, 28),
      ]);
      const readNumber = (value: unknown): number | null =>
        typeof value === 'number' && Number.isFinite(value) ? value : null;
      const seoScore = readNumber(psiMobile?.seoScore);
      const performanceScore = readNumber(psiMobile?.performanceScore);
      const score = seoScore;
      const hasMeasuredData = [
        psiMobile?.lcp, psiMobile?.performanceScore, psiMobile?.seoScore,
        psiDesktop?.lcp, psiDesktop?.performanceScore, crux?.lcp?.p75,
        crux?.inp?.p75, gsc?.totalClicks, gsc?.totalImpressions,
      ].some((value) => typeof value === 'number' && Number.isFinite(value));
      if (!hasMeasuredData) {
        this.logger.warn('Technical SEO metrics unavailable: no measured provider data');
        return null;
      }
      const metrics = {
        lcp: readNumber(psiMobile?.lcp),
        fid: readNumber(psiMobile?.fid),
        cls: readNumber(psiMobile?.cls),
        ttfb: readNumber(psiMobile?.ttfb),
        fcp: readNumber(psiMobile?.fcp),
        performanceScore,
        seoScore,
        accessibilityScore: readNumber(psiMobile?.accessibilityScore),
        mobileScore: readNumber(psiMobile?.mobileScore) ?? performanceScore,
        crawlErrors: readNumber(gsc?.crawlErrors),
        brokenLinks: readNumber(gsc?.brokenLinks),
        desktopLcp: readNumber(psiDesktop?.lcp),
        desktopCls: readNumber(psiDesktop?.cls),
        desktopScore: readNumber(psiDesktop?.performanceScore),
        fieldLcp: readNumber(crux?.lcp?.p75),
        fieldInp: readNumber(crux?.inp?.p75),
        fieldCls: readNumber(crux?.cls?.p75),
        fieldTtfb: readNumber(crux?.ttfb?.p75),
        opportunities: Array.isArray(psiMobile?.opportunities) ? psiMobile.opportunities : null,
        clicks: readNumber(gsc?.totalClicks),
        impressions: readNumber(gsc?.totalImpressions),
        avgCTR: readNumber(gsc?.avgCTR),
        avgPosition: readNumber(gsc?.avgPosition),
        topQueries: Array.isArray(gsc?.topQueries) ? gsc.topQueries : null,
        score,
        timestamp: new Date(),
      };
      await this.metricsRepo.save({
        metricDate: new Date(),
        type: 'technical',
        data: metrics,
        ...(score !== null ? { score } : {}),
      });
      return metrics;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Technical SEO analysis failed: ${message}`);
      return null;
    }
  }

  async notifyNewContent(urls: string[]): Promise<{ success: number; failed: number }> {
    return this.externalTools.batchRequestIndexing(urls);
  }
}