import { SEOScoreEngine } from './seo-score-engine.service';

describe('SEOScoreEngine evidence boundaries', () => {
  const engine = new SEOScoreEngine();

  it('does not convert recommender/backlink health into quality scores', () => {
    const result = engine.calculateOverallScore({
      technical: { score: 80 }, user: { score: 70 }, campaign: { score: 60 },
      competitor: { score: 50 }, recommender: { status: 'healthy', model_trained: true },
      backlink: { status: 'healthy' },
    });
    expect(result.breakdown.recommender).toBeNull();
    expect(result.breakdown.backlink).toBeNull();
    expect(result.overall).not.toBeNull();
  });

  it('distinguishes a valid zero AEO rate from unavailable AEO data', () => {
    expect(engine.calculateOverallScore({ aeo: { data_available: true, mention_rate: 0 } }).breakdown.aeo).toBe(0);
    expect(engine.calculateOverallScore({ aeo: { data_available: false, mention_rate: null } }).breakdown.aeo).toBeNull();
  });

  it('returns no fabricated overall score when there are no measured inputs', () => {
    const result = engine.calculateOverallScore({});
    expect(result.overall).toBeNull();
    expect(result.grade).toBeNull();
  });

  it('does not claim a fixed organic ranking uplift', () => {
    const result = engine.calculateOverallScore({ technical: { score: 40 } });
    expect(result.recommendations.some(item => item.impact.includes('+۱۵٪'))).toBe(false);
  });
});
