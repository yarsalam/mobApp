import { Injectable } from '@nestjs/common';

export interface SeoRecommendation {
  domain: 'technical' | 'campaign' | 'competitor' | 'user';
  priority: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  impact: string;
}

export interface SeoScoreResult {
  overall: number | null;
  breakdown: Record<string, number | null>;
  weights: Record<string, number>;
  effective: number | null;
  grade: string | null;
  recommendations: SeoRecommendation[];
}

@Injectable()
export class SEOScoreEngine {
  private readonly weights: Record<string, number> = {
    technical: 0.25, user: 0.2, campaign: 0.15, competitor: 0.15,
    aeo: 0.1, recommender: 0.05, backlink: 0.1,
  };

  calculateOverallScore(metrics: any): SeoScoreResult {
    const scores: Record<string, number | null> = {
      technical: this.readScore(metrics?.technical?.score),
      user: this.readScore(metrics?.user?.score),
      campaign: this.readScore(metrics?.campaign?.score),
      competitor: this.readScore(metrics?.competitor?.score),
      aeo: this.calculateAeoScore(metrics),
      // Readiness/health is not a measured SEO outcome.
      recommender: null,
      // No verified backlink graph and quality observations are supplied.
      backlink: null,
    };
    const available = Object.entries(scores).filter(
      (entry): entry is [string, number] => entry[1] !== null,
    );
    const availableWeight = available.reduce((sum, [key]) => sum + this.weights[key], 0);
    const weighted = available.reduce((sum, [key, value]) => sum + value * this.weights[key], 0);
    const overall = availableWeight > 0 ? Math.round(weighted / availableWeight) : null;

    return {
      overall, breakdown: scores, weights: this.weights, effective: overall,
      grade: overall === null ? null : this.getGrade(overall),
      recommendations: this.generateRecommendations(metrics, scores),
    };
  }

  private readScore(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value)
      ? Math.max(0, Math.min(100, value))
      : null;
  }

  private calculateAeoScore(metrics: any): number | null {
    const aeo = metrics?.aeo;
    if (!aeo || aeo.data_available === false ||
      typeof aeo.mention_rate !== 'number' ||
      !Number.isFinite(aeo.mention_rate) ||
      aeo.mention_rate < 0 || aeo.mention_rate > 1) return null;
    return Math.round(aeo.mention_rate * 100);
  }

  private generateRecommendations(metrics: any, scores: Record<string, number | null>): SeoRecommendation[] {
    const recs: SeoRecommendation[] = [];
    const technical = scores.technical;
    if (technical !== null && technical < 70) recs.push({
      domain: 'technical', priority: technical < 50 ? 'high' : 'medium',
      title: 'بهبود وضعیت فنی سئو',
      description: 'امتیاز فنی ثبت‌شده ' + technical + ' است.',
      impact: 'اثر کمی تا زمان ارزیابی مجدد مشخص نیست.',
    });
    const crawlErrors = metrics?.technical?.crawlErrors;
    if (typeof crawlErrors === 'number' && crawlErrors > 0) recs.push({
      domain: 'technical', priority: crawlErrors > 10 ? 'high' : 'medium',
      title: 'بررسی خطاهای Crawl',
      description: crawlErrors + ' خطای crawl در داده ورودی ثبت شده است.',
      impact: 'اثر کمی پس از رفع خطا و پایش مجدد قابل سنجش است.',
    });
    const campaign = scores.campaign;
    if (campaign !== null && campaign < 50) recs.push({
      domain: 'campaign', priority: 'medium',
      title: 'بازبینی داده و عملکرد کمپین',
      description: 'امتیاز کمپین ثبت‌شده کمتر از ۵۰ است.',
      impact: 'اثر تغییرات هنوز اندازه‌گیری نشده است.',
    });
    const threats = metrics?.competitor?.threats;
    const highThreats = Array.isArray(threats) ? threats.filter((item: any) => item?.threatLevel === 'high') : [];
    if (highThreats.length > 0) recs.push({
      domain: 'competitor', priority: 'high',
      title: 'بررسی ' + highThreats.length + ' تهدید ثبت‌شده رقبا',
      description: highThreats.map((item: any) => item.name).filter((name: unknown) => typeof name === 'string').join('، '),
      impact: 'اثر کمی هنوز اندازه‌گیری نشده است.',
    });
    const user = scores.user;
    if (user !== null && user < 50) recs.push({
      domain: 'user', priority: 'medium',
      title: 'بررسی سیگنال‌های کاربری',
      description: 'امتیاز سیگنال کاربری ثبت‌شده ' + user + ' است.',
      impact: 'اثر کمی پس از پایش قابل سنجش است.',
    });
    const order = { high: 0, medium: 1, low: 2 } as const;
    return recs.sort((a, b) => order[a.priority] - order[b.priority]);
  }

  async generateNextAction(score: SeoScoreResult): Promise<{
    priority: 'high' | 'medium' | 'low'; action: string; reason: string;
  }> {
    const entries = Object.entries(score.breakdown)
      .filter((entry): entry is [string, number] => entry[1] !== null)
      .sort((a, b) => a[1] - b[1]);
    if (!entries.length) return {
      priority: 'low',
      action: 'ابتدا داده معتبر سئو را متصل کنید',
      reason: 'برای اولویت‌بندی اقدام‌ها داده اندازه‌گیری‌شده کافی در دسترس نیست.',
    };
    const labels: Record<string, string> = {
      technical: 'بررسی وضعیت فنی سئو',
      user: 'بررسی سیگنال‌های کاربری',
      campaign: 'بازبینی کمپین‌ها',
      competitor: 'بررسی داده رقبا',
      aeo: 'تکمیل اندازه‌گیری AEO',
    };
    const [weakest, value] = entries[0];
    return {
      priority: value < 40 ? 'high' : value < 70 ? 'medium' : 'low',
      action: labels[weakest] ?? 'بررسی داده سئو',
      reason: 'این حوزه کمترین امتیاز را در میان ورودی‌های اندازه‌گیری‌شده دارد.',
    };
  }

  private getGrade(score: number): string {
    if (score >= 90) return 'A';
    if (score >= 75) return 'B';
    if (score >= 60) return 'C';
    if (score >= 40) return 'D';
    return 'F';
  }
}
