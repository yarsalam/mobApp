import { describe, expect, it, jest } from '@jest/globals';
import { RevenueAttributionService } from './revenue-attribution.service';

describe('RevenueAttributionService source attribution', () => {
  it('keeps missing acquisition sources as unknown and separates paid revenue by currency', async () => {
    const builder: any = {};
    builder.leftJoinAndSelect = jest.fn(() => builder);
    builder.where = jest.fn(() => builder);
    builder.getMany = jest.fn(async () => [
      {
        acquisitionSource: '  ',
        metadata: { acquisitionSource: '' },
        payments: [
          { status: 'paid', currency: 'IRT', amount: 1000 },
          { status: 'paid', currency: 'USD', amount: 50 },
          { status: 'pending', currency: 'IRT', amount: 9000 },
        ],
      },
      {
        acquisitionSource: 'instagram',
        metadata: {},
        payments: [
          { status: 'paid', currency: 'IRT', amount: 2000 },
          { status: 'paid', currency: 'USDT', amount: 300 },
        ],
      },
    ]);
    const userRepo: any = {
      createQueryBuilder: jest.fn(() => builder),
    };
    const service = new RevenueAttributionService(
      userRepo,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    const result = await service.calculateLTVBySource(90);

    expect(builder.leftJoinAndSelect).toHaveBeenCalledWith('user.payments', 'payments');
    expect(builder.where).toHaveBeenCalledWith(
      'user.createdAt >= :date',
      expect.objectContaining({ date: expect.any(Date) }),
    );
    expect(result).toEqual([
      expect.objectContaining({
        source: 'unknown',
        currency: 'IRT',
        userCount: 1,
        totalRevenue: 1000,
        ltv: 1000,
        cac: null,
        paybackPeriod: null,
      }),
      expect.objectContaining({
        source: 'unknown',
        currency: 'USD',
        userCount: 1,
        totalRevenue: 50,
      }),
      expect.objectContaining({
        source: 'instagram',
        currency: 'IRT',
        userCount: 1,
        totalRevenue: 2000,
      }),
      expect.objectContaining({
        source: 'instagram',
        currency: 'USDT',
        userCount: 1,
        totalRevenue: 300,
      }),
    ]);
  });
});
