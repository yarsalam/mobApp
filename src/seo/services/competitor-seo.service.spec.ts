import { CompetitorSEOService } from './competitor-seo.service';

describe('CompetitorSEOService', () => {
  it('does not create competitor snapshots from hardcoded fixtures', async () => {
    const repo = { count: jest.fn().mockResolvedValue(0), save: jest.fn() };
    const service = new CompetitorSEOService(repo as any);
    await expect(service.analyzeCompetitors()).resolves.toBeNull();
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('does not reuse historical snapshots without source provenance', async () => {
    const service = new CompetitorSEOService({ count: jest.fn().mockResolvedValue(2) } as any);
    await expect(service.detectCompetitorChanges()).resolves.toEqual(expect.objectContaining({
      status: 'unavailable',
      data: null,
    }));
  });
});
