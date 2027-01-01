import { describe, expect, it, jest } from '@jest/globals';
import { RevenueAnalyticsService } from './revenue-analytics.service';
import { EventType } from '../user-event/type/event-type.enum';

describe('RevenueAnalyticsService forecast accuracy', () => {
  const createService = () =>
    new RevenueAnalyticsService({} as any, {} as any, {} as any, {} as any);

  it('does not report accuracy when the observed history is too short', async () => {
    const service = createService();
    const result = await service.forecastAccuracy(
      Array.from({ length: 14 }, (_, index) => ({
        date: `2026-10-${String(index + 1).padStart(2, '0')}`,
        amount: 100,
      })),
    );

    expect(result.dataAvailable).toBe(false);
    expect(result.mape).toBeNull();
    expect(result.rmse).toBeNull();
  });

  it('evaluates a 7-day rolling mean against held-out actual revenue', async () => {
    const service = createService();
    const history = [
      ...Array.from({ length: 7 }, (_, index) => ({
        date: `2026-10-${String(index + 1).padStart(2, '0')}`,
        amount: 100,
      })),
      ...Array.from({ length: 8 }, (_, index) => ({
        date: `2026-10-${String(index + 8).padStart(2, '0')}`,
        amount: 200,
      })),
    ];

    const result = await service.forecastAccuracy(history, 'IRT');

    expect(result.dataAvailable).toBe(true);
    expect(result.currency).toBe('IRT');
    expect(result.evaluationSamples).toBe(8);
    expect(result.mape).toBe(25);
    expect(result.rmse).toBeCloseTo(59.76, 2);
    expect(result.history[0]).toMatchObject({
      predicted: 100,
      actual: 200,
      error: 100,
    });
  });

  it('excludes zero-actual days from MAPE while retaining them in RMSE', async () => {
    const service = createService();
    const history = [
      ...Array.from({ length: 7 }, (_, index) => ({
        date: `2026-10-${String(index + 1).padStart(2, '0')}`,
        amount: 0,
      })),
      ...Array.from({ length: 8 }, (_, index) => ({
        date: `2026-10-${String(index + 8).padStart(2, '0')}`,
        amount: 0,
      })),
    ];

    const result = await service.forecastAccuracy(history);

    expect(result.dataAvailable).toBe(true);
    expect(result.mape).toBeNull();
    expect(result.rmse).toBe(0);
  });
});


describe('RevenueAnalyticsService by-product reporting', () => {
  const makeBuilder = (rows: any[]) => {
    const builder: any = {};
    for (const method of [
      'select',
      'addSelect',
      'where',
      'andWhere',
      'groupBy',
      'orderBy',
    ]) {
      builder[method] = jest.fn(() => builder);
    }
    builder.getRawMany = jest.fn(async () => rows);
    return builder;
  };

  it('includes directly paid bundle purchases even without a wallet debit event', async () => {
    const debitBuilder = makeBuilder([]);
    const fulfilledBuilder = makeBuilder([
      {
        product: 'vip_monthly',
        fulfilledRevenue: '1250000',
        fulfilledPurchaseCount: '2',
        fulfilledPayingUsers: '2',
      },
    ]);
    let queryCount = 0;
    const events: any = {
      createQueryBuilder: jest.fn(() =>
        queryCount++ === 0 ? debitBuilder : fulfilledBuilder,
      ),
    };
    const service = new RevenueAnalyticsService(
      {} as any,
      {} as any,
      {} as any,
      events,
    );

    const result = await service.byProduct('IRT', 90);

    expect(result.totalRevenue).toBe(0);
    expect(result.totalFulfilledRevenue).toBe(1_250_000);
    expect(result.fulfilledPurchaseCount).toBe(2);
    expect(result.rows).toEqual([
      expect.objectContaining({
        product: 'vip_monthly',
        revenue: 0,
        fulfilledRevenue: 1_250_000,
        fulfilledPurchaseCount: 2,
        fulfilledPayingUsers: 2,
      }),
    ]);
  });

  it('unions wallet debits and fulfilled purchases without double-counting either measure', async () => {
    const debitBuilder = makeBuilder([
      { product: 'credits_100', revenue: '400000', transactionCount: '2', payingUsers: '2' },
    ]);
    const fulfilledBuilder = makeBuilder([
      {
        product: 'credits_100',
        fulfilledRevenue: '400000',
        fulfilledPurchaseCount: '2',
        fulfilledPayingUsers: '2',
      },
      {
        product: 'vip_monthly',
        fulfilledRevenue: '900000',
        fulfilledPurchaseCount: '1',
        fulfilledPayingUsers: '1',
      },
    ]);
    let queryCount = 0;
    const events: any = {
      createQueryBuilder: jest.fn(() =>
        queryCount++ === 0 ? debitBuilder : fulfilledBuilder,
      ),
    };
    const service = new RevenueAnalyticsService(
      {} as any,
      {} as any,
      {} as any,
      events,
    );

    const result = await service.byProduct('IRT', 90);

    expect(result.totalRevenue).toBe(400_000);
    expect(result.totalFulfilledRevenue).toBe(1_300_000);
    expect(result.rows).toHaveLength(2);
    expect(result.rows.find((row) => row.product === 'credits_100')).toMatchObject({
      revenue: 400_000,
      fulfilledRevenue: 400_000,
    });
    expect(result.rows.find((row) => row.product === 'vip_monthly')).toMatchObject({
      revenue: 0,
      fulfilledRevenue: 900_000,
    });
  });
});


describe('RevenueAnalyticsService historical gender attribution', () => {
  const makeBuilder = (rows: any[]) => {
    const builder: any = {};
    for (const method of ['innerJoin', 'select', 'addSelect', 'where', 'andWhere', 'groupBy']) {
      builder[method] = jest.fn(() => builder);
    }
    builder.getRawMany = jest.fn(async () => rows);
    return builder;
  };

  it('uses purchase-time snapshots and exposes legacy fallback coverage', async () => {
    const debitBuilder = makeBuilder([]);
    const fulfilledBuilder = makeBuilder([
      {
        gender: 'female',
        fulfilledRevenue: '300000',
        fulfilledCount: '2',
        fulfilledUsers: '1',
        legacyGenderFallbackCount: '1',
      },
    ]);
    const depositBuilder = makeBuilder([]);
    let eventQuery = 0;
    const events: any = {
      createQueryBuilder: jest.fn(() =>
        eventQuery++ === 0 ? debitBuilder : fulfilledBuilder,
      ),
    };
    const payments: any = {
      createQueryBuilder: jest.fn(() => depositBuilder),
    };
    const service = new RevenueAnalyticsService(
      payments,
      {} as any,
      {} as any,
      events,
    );

    const result = await service.byGender('IRT', 90);

    expect(fulfilledBuilder.select).toHaveBeenCalledWith(
      "COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(e.metadata, '$.genderAtPurchase')), ''), u.gender)",
      'gender',
    );
    expect(fulfilledBuilder.addSelect).toHaveBeenCalledWith(
      expect.stringContaining("= ''"),
      'legacyGenderFallbackCount',
    );
    expect(result.female.fulfilledRevenue).toBe(300000);
    expect(result.female.fulfilledPurchaseCount).toBe(2);
    expect(result.fulfilledPurchaseLegacyGenderFallbackCount).toBe(1);
    expect(result.fulfilledPurchaseSnapshotCoveragePercent).toBe(50);
    expect(result.walletDebitGenderBasis).toContain('current user profile');
  });
});


describe('RevenueAnalyticsService fulfilled purchase cohorts', () => {
  it('reconciles cohort revenue from fulfilled commercial purchase events only', async () => {
    const builder: any = {};
    for (const method of ['leftJoin', 'select', 'addSelect', 'where', 'groupBy', 'orderBy']) {
      builder[method] = jest.fn(() => builder);
    }
    builder.getRawMany = jest.fn(async () => [
      {
        cohort: '2020-01',
        users: '10',
        revenue30d: '100000',
        revenue60d: '150000',
        revenue90d: '175000',
        revenue180d: '200000',
      },
    ]);
    const users: any = {
      createQueryBuilder: jest.fn(() => builder),
    };
    const service = new RevenueAnalyticsService(
      {} as any,
      users,
      {} as any,
      {} as any,
    );

    const result = await service.cohort('IRT', 12);
    const join = builder.leftJoin.mock.calls[0];

    expect(join[0]).toBe('u.userEvents');
    expect(join[1]).toBe('e');
    expect(join[2]).toContain('e.type = :eventType');
    expect(join[2]).toContain("isCommercialPurchase");
    expect(join[2]).toContain("currency");
    expect(join[2]).toContain('e.createdAt >= u.createdAt');
    expect(join[3]).toEqual({ eventType: EventType.PURCHASE });
    expect(join[2]).not.toContain('CREDITS_SPENT');
    expect(join[2]).not.toContain('payments');
    expect(result.source).toContain('successfully fulfilled commercial purchase events');
    expect(result.cohorts[0]).toMatchObject({
      cohort: '2020-01',
      users: 10,
      revenue30d: 100000,
      revenue60d: 150000,
      revenue90d: 175000,
      revenue180d: 200000,
    });
  });
});
