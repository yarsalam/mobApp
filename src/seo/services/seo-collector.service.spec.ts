import { SEOCollectorService } from './seo-collector.service';

describe('SEOCollectorService AEO collection', () => {
  const makeCollector = (brandName: string | undefined, history: any[]) => {
    const aeoTracker = {
      getMentions: jest.fn(),
      getHistory: jest.fn().mockReturnValue(history),
    };
    const collector = new SEOCollectorService(
      { analyzeTechnicalSEO: jest.fn().mockResolvedValue({ score: 80 }) } as any,
      { analyzeUserSignals: jest.fn().mockResolvedValue({ score: 70 }) } as any,
      { analyzeCampaigns: jest.fn().mockResolvedValue({ score: 60 }) } as any,
      { analyzeCompetitors: jest.fn().mockResolvedValue({ score: 50 }) } as any,
      {} as any,
      aeoTracker as any,
      { health: jest.fn().mockResolvedValue({ status: 'healthy', model_trained: false }) } as any,
      { health: jest.fn().mockResolvedValue({ status: 'healthy' }) } as any,
      { get: jest.fn().mockReturnValue(brandName) } as any,
    );
    return { collector, aeoTracker };
  };

  it('reads persisted AEO data without calling the provider during broad collection', async () => {
    const { collector, aeoTracker } = makeCollector('Yarsalam', [
      { date: '2026-12-29', data_available: true, mention_rate: 0.25, checked_count: 4, failed_count: 1 },
    ]);
    const result = await collector.collectAllMetrics();
    expect(result.aeo.mention_rate).toBe(0.25);
    expect(aeoTracker.getMentions).not.toHaveBeenCalled();
    expect(aeoTracker.getHistory).toHaveBeenCalledWith('Yarsalam');
  });

  it('keeps AEO unavailable when there is no brand or persisted snapshot', async () => {
    const noBrand = makeCollector(undefined, []);
    const noSnapshot = makeCollector('Yarsalam', []);
    const a = await noBrand.collector.collectAllMetrics();
    const b = await noSnapshot.collector.collectAllMetrics();
    expect(a.aeo.data_available).toBe(false);
    expect(a.aeo.mention_rate).toBeNull();
    expect(b.aeo.data_available).toBe(false);
    expect(b.aeo.mention_rate).toBeNull();
  });
});


describe('SEOCollectorService AEO history failure state', () => {
  it('does not present a history provider failure as an empty successful result', async () => {
    const aeoTracker = { getMentions: jest.fn(), getHistory: jest.fn().mockResolvedValue(null) };
    const collector = new SEOCollectorService(
      { analyzeTechnicalSEO: jest.fn().mockResolvedValue(null) } as any,
      { analyzeUserSignals: jest.fn().mockResolvedValue(null) } as any,
      { analyzeCampaigns: jest.fn().mockResolvedValue(null) } as any,
      { analyzeCompetitors: jest.fn().mockResolvedValue(null) } as any,
      {} as any, aeoTracker as any,
      { health: jest.fn().mockResolvedValue(null) } as any,
      { health: jest.fn().mockResolvedValue(null) } as any,
      { get: jest.fn().mockReturnValue('Yarsalam') } as any,
    );
    const result = await collector.collectAllMetrics();
    expect(result.aeo.reason).toBe('aeo_history_unavailable');
    expect(result.aeo.mention_rate).toBeNull();
  });
});
