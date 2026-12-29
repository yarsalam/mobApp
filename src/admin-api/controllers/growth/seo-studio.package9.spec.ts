import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { SeoStudioController } from './seo-studio.controller';

describe('Package 9 SEO provider contracts', () => {
  let controller: SeoStudioController;
  const contentOpportunity = { generateContentIdeas: jest.fn(), generateHighIntentContent: jest.fn() };
  const seoService = { discoverBehavioralKeywords: jest.fn() };
  const externalTools = { getLiveSerpRanking: jest.fn(), getGoogleTrends: jest.fn(), getKeywordGap: jest.fn() };
  const serpHunter = { huntFeatures: jest.fn() };
  const competitorSEO = { analyzeCompetitors: jest.fn(), detectCompetitorChanges: jest.fn() };
  const config = { get: jest.fn() };
  const collector = { collectAllMetrics: jest.fn() };
  const scoreEngine = { calculateOverallScore: jest.fn(), generateNextAction: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new SeoStudioController(
      contentOpportunity as any,
      seoService as any,
      externalTools as any,
      serpHunter as any,
      competitorSEO as any,
      config as any,
      collector as any,
      scoreEngine as any,
    );
  });

  it('keeps content ideas and high-intent content as separate data contracts', async () => {
    contentOpportunity.generateContentIdeas.mockResolvedValue([{ title: 'idea' }]);
    contentOpportunity.generateHighIntentContent.mockResolvedValue([{ keyword: 'intent' }]);
    await expect(controller.getContentIdeas()).resolves.toEqual([{ title: 'idea' }]);
    await expect(controller.getHighIntentContent()).resolves.toEqual([{ keyword: 'intent' }]);
    expect(contentOpportunity.generateContentIdeas).toHaveBeenCalledTimes(1);
    expect(contentOpportunity.generateHighIntentContent).toHaveBeenCalledTimes(1);
  });

  it('does not label missing competitor provider data as available', async () => {
    competitorSEO.analyzeCompetitors.mockResolvedValue(null);
    await expect(controller.getCompetitorAnalysis()).resolves.toMatchObject({
      status: 'unavailable',
      data: null,
    });
  });

  it('reports competitor history as no-data when there are no verified snapshots', async () => {
    competitorSEO.detectCompetitorChanges.mockResolvedValue({ status: 'no_data', data: null });
    await expect(controller.getCompetitorChanges()).resolves.toMatchObject({
      status: 'no_data',
      data: null,
    });
  });

  it('keeps the AI recommender explicitly not-ready until its data lifecycle is connected', async () => {
    await expect(controller.getAIRecommendations()).resolves.toMatchObject({
      status: 'not_ready',
      data: null,
    });
  });

  it('requires a keyword before calling the live SERP provider', async () => {
    await expect(controller.getKeywordRankings(' ')).rejects.toBeInstanceOf(BadRequestException);
    expect(externalTools.getLiveSerpRanking).not.toHaveBeenCalled();
  });

  it('returns an explicit unavailable state when SERP feature analysis fails', async () => {
    serpHunter.huntFeatures.mockRejectedValue(new Error('provider unavailable'));
    await expect(controller.getSERPFeatures('dating')).resolves.toMatchObject({
      status: 'unavailable',
      data: null,
    });
  });

  it('surfaces content-ideas provider failures instead of returning an empty success', async () => {
    contentOpportunity.generateContentIdeas.mockRejectedValue(new Error('provider down'));
    await expect(controller.getContentIdeas()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('surfaces high-intent provider failures instead of returning an empty success', async () => {
    contentOpportunity.generateHighIntentContent.mockRejectedValue(new Error('provider down'));
    await expect(controller.getHighIntentContent()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('surfaces behavioral-keyword provider failures instead of returning an empty success', async () => {
    seoService.discoverBehavioralKeywords.mockRejectedValue(new Error('provider down'));
    await expect(controller.getBehavioralKeywords()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('requires a keyword before calling SERP feature analysis', async () => {
    await expect(controller.getSERPFeatures(' ')).rejects.toBeInstanceOf(BadRequestException);
    expect(serpHunter.huntFeatures).not.toHaveBeenCalled();
  });

  it('surfaces Google Trends provider failures', async () => {
    externalTools.getGoogleTrends.mockRejectedValue(new Error('provider down'));
    await expect(controller.getGoogleTrends('dating', 'IR')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('validates keyword-gap inputs and surfaces provider failures', async () => {
    await expect(controller.getKeywordGap({ domain: '', competitors: ['competitor.test'] })).rejects.toBeInstanceOf(BadRequestException);
    externalTools.getKeywordGap.mockRejectedValue(new Error('provider down'));
    await expect(controller.getKeywordGap({ domain: 'yarsalam.top', competitors: ['competitor.test'] })).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

});
