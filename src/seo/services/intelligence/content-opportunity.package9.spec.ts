import { ServiceUnavailableException } from '@nestjs/common';
import { ContentOpportunityService } from './content-opportunity.service';

describe('Package 9 high-intent content currency contract', () => {
  let service: ContentOpportunityService;
  const analyticsConnection = { query: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    service = Object.create(ContentOpportunityService.prototype) as ContentOpportunityService;
    (service as any).analyticsConnection = analyticsConnection;
    (service as any).logger = { error: jest.fn() };
  });

  it('keeps paid acquisition aggregates separated by currency and preserves stored amounts', async () => {
    analyticsConnection.query.mockResolvedValue([
      {
        keyword: 'organic dating',
        currency: 'IRT',
        paid_users: '8',
        average_paid_amount_90d: '1250000',
        total_paid_amount_90d: '10000000',
      },
      {
        keyword: 'organic dating',
        currency: 'USDT',
        paid_users: '6',
        average_paid_amount_90d: '450',
        total_paid_amount_90d: '2700',
      },
    ]);

    const result = await service.generateHighIntentContent();

    expect(analyticsConnection.query).toHaveBeenCalledWith(
      expect.stringContaining('GROUP BY u.acquisitionKeyword, p.currency'),
    );
    expect(analyticsConnection.query.mock.calls[0][0]).toContain("p.status = 'paid'");
    expect(result).toEqual([
      {
        keyword: 'organic dating',
        title: 'راهنمای کامل organic dating',
        currency: 'IRT',
        paidUsers: 8,
        averagePaidAmount90d: '1250000',
        totalPaidAmount90d: '10000000',
        source: 'paid_acquisition_keyword',
        windowDays: 90,
      },
      {
        keyword: 'organic dating',
        title: 'راهنمای کامل organic dating',
        currency: 'USDT',
        paidUsers: 6,
        averagePaidAmount90d: '450',
        totalPaidAmount90d: '2700',
        source: 'paid_acquisition_keyword',
        windowDays: 90,
      },
    ]);
  });

  it('surfaces analytics provider failures instead of returning empty success', async () => {
    analyticsConnection.query.mockRejectedValue(new Error('database unavailable'));
    await expect(service.generateHighIntentContent()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
