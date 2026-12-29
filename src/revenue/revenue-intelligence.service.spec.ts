import { RevenueIntelligenceService } from './revenue-intelligence.service';

describe('RevenueIntelligenceService data boundaries', () => {
  it('returns insufficient_data and null growth when revenue history is absent', async () => {
    const service = new RevenueIntelligenceService({} as any, {} as any, {} as any, {} as any, {} as any);
    (service as any).getDailyRevenueHistory = jest.fn().mockResolvedValue([]);
    const result = await service.forecastRevenue();
    expect(result.status).toBe('insufficient_data');
    expect(result.growthRate).toBeNull();
    expect(result.forecast).toEqual([]);
  });

  it('keeps unknown acquisition source instead of assigning organic', async () => {
    const query = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([{
        id: 1,
        acquisitionSource: null,
        metadata: {},
        payments: [{ status: 'paid', currency: 'IRT', amount: 1200 }],
      }]),
    };
    const service = new RevenueIntelligenceService({
      createQueryBuilder: jest.fn().mockReturnValue(query),
    } as any, {} as any, {} as any, {} as any, {} as any);
    const result = await service.getLTVByChannel('IRT');
    expect(result.unknown).toEqual(expect.objectContaining({ users: 1, ltv: 1200 }));
    expect(result.organic).toBeUndefined();
  });

  it('does not count users without paid payments in channel LTV', async () => {
    const query = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([{
        id: 1, acquisitionSource: 'google', metadata: {}, payments: [],
      }]),
    };
    const service = new RevenueIntelligenceService({
      createQueryBuilder: jest.fn().mockReturnValue(query),
    } as any, {} as any, {} as any, {} as any, {} as any);
    const result = await service.getLTVByChannel('IRT');
    expect(result).toEqual({});
  });
});
