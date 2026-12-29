import { SERPFeatureHunterService } from './serp-feature-hunter.service';

describe('SERPFeatureHunterService', () => {
  it('does not invent a Featured Snippet opportunity when SERP data is unavailable', async () => {
    const service = new SERPFeatureHunterService({
      getLiveSerpRanking: jest.fn().mockResolvedValue(null),
    } as any);
    const result = await service.huntFeatures('keyword');
    expect(result.status).toBe('unavailable');
    expect(result.data).toBeNull();
    expect(result.opportunity).toBeUndefined();
  });

  it('reports only fields actually returned by the provider', async () => {
    const service = new SERPFeatureHunterService({
      getLiveSerpRanking: jest.fn().mockResolvedValue({
        position: 4,
        peopleAlsoAsk: ['question'],
      }),
    } as any);
    const result = await service.huntFeatures('keyword');
    expect(result.status).toBe('partial');
    expect(result.position).toBe(4);
    expect(result.peopleAlsoAsk).toEqual(['question']);
    expect(result.featuredSnippet).toBeNull();
    expect(result.videoCarousel).toBeNull();
  });
});
