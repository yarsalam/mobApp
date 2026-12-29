import { CampaignSEOService } from './campaign-seo.service';

describe('CampaignSEOService', () => {
  it('returns no campaign metrics when no persisted activities exist', async () => {
    const activityRepo = { find: jest.fn().mockResolvedValue([]), create: jest.fn(), save: jest.fn() };
    const metricsRepo = { save: jest.fn() };
    const service = new CampaignSEOService(activityRepo as any, metricsRepo as any);
    await expect(service.analyzeCampaigns()).resolves.toBeNull();
    expect(metricsRepo.save).not.toHaveBeenCalled();
  });

  it('does not mark campaign ROI as a normalized SEO score', async () => {
    const activityRepo = {
      find: jest.fn().mockResolvedValue([{
        id: 1, platform: 'web', cost: 100, results: { revenue: 150 },
        performedAt: new Date(),
      }]),
    };
    const metricsRepo = { save: jest.fn().mockImplementation(async value => value) };
    const service = new CampaignSEOService(activityRepo as any, metricsRepo as any);
    const result = await service.analyzeCampaigns();
    expect(result.avgROI).toBe(50);
    expect(metricsRepo.save).toHaveBeenCalledWith(expect.objectContaining({ score: null }));
  });
});
