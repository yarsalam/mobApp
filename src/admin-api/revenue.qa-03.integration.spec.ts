import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AdminApiRevenueController } from './controllers/revenue/admin-api-revenue.controller';
import { AdminApiGuard } from './guards/api-key.guard';
import { RevenueAttributionService } from '../revenue/revenue-attribution.service';
import { RevenueIntelligenceService } from '../revenue/revenue-intelligence.service';
import { RevenueTrendService } from '../revenue/revenue-trend.service';
import { RevenueAnalyticsService } from '../revenue/revenue-analytics.service';

describe('QA-03 PAY-017 — Admin revenue HTTP contract', () => {
  let app: INestApplication;
  const previousKey = process.env.INTERNAL_API_KEY;

  const analytics = {
    byGender: jest.fn(async () => ({ currency: 'IRT', total: { revenue: 0 } })),
    byProduct: jest.fn(async () => ({
      currency: 'IRT',
      totalRevenue: 400000,
      totalFulfilledRevenue: 400000,
      rows: [{ product: 'credits_100', revenue: 400000 }],
    })),
    arppu: jest.fn(async () => ({ currency: 'IRT', arppu: 200000 })),
    mrr: jest.fn(async () => ({ currency: 'IRT', mrr: null })),
    cohort: jest.fn(async () => ({ currency: 'IRT', cohorts: [] })),
    funnel: jest.fn(async () => ({ currency: 'IRT', steps: [] })),
    vipChurn: jest.fn(async () => ({ revenueMetricsAvailable: false })),
    concentration: jest.fn(async () => ({ currency: 'IRT', payingUsers: 0 })),
    forecastAccuracy: jest.fn(async () => ({ dataAvailable: false })),
  };

  beforeAll(async () => {
    process.env.INTERNAL_API_KEY = 'qa-03-revenue-test-key';

    const moduleRef = await Test.createTestingModule({
      controllers: [AdminApiRevenueController],
      providers: [
        AdminApiGuard,
        {
          provide: RevenueAttributionService,
          useValue: {
            calculateLTVBySource: jest.fn(async () => []),
          },
        },
        {
          provide: RevenueIntelligenceService,
          useValue: {
            forecastRevenue: jest.fn(async () => []),
          },
        },
        {
          provide: RevenueTrendService,
          useValue: {
            getMonthlyTrend: jest.fn(async () => []),
            getDailyHistory: jest.fn(async () => []),
          },
        },
        {
          provide: RevenueAnalyticsService,
          useValue: analytics,
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();

    if (previousKey === undefined) {
      delete process.env.INTERNAL_API_KEY;
    } else {
      process.env.INTERNAL_API_KEY = previousKey;
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.INTERNAL_API_KEY = 'qa-03-revenue-test-key';
  });

  it('rejects a request without the admin API key', async () => {
    await request(app.getHttpServer())
      .get('/admin-api/revenue/by-product')
      .expect(401);
  });

  it('rejects an incorrect admin API key', async () => {
    await request(app.getHttpServer())
      .get('/admin-api/revenue/by-product')
      .set('x-api-key', 'wrong-key')
      .expect(401);
  });

  it('returns the product report and forwards validated query parameters', async () => {
    const response = await request(app.getHttpServer())
      .get('/admin-api/revenue/by-product?days=90&currency=IRT')
      .set('x-api-key', 'qa-03-revenue-test-key')
      .expect(200);

    expect(response.body.totalRevenue).toBe(400000);
    expect(analytics.byProduct).toHaveBeenCalledWith('IRT', 90);
  });

  it('rejects unsupported currencies before calling the analytics service', async () => {
    await request(app.getHttpServer())
      .get('/admin-api/revenue/by-product?currency=EUR')
      .set('x-api-key', 'qa-03-revenue-test-key')
      .expect(400);

    expect(analytics.byProduct).not.toHaveBeenCalled();
  });

  it('rejects invalid day ranges before calling the analytics service', async () => {
    await request(app.getHttpServer())
      .get('/admin-api/revenue/by-product?days=0')
      .set('x-api-key', 'qa-03-revenue-test-key')
      .expect(400);

    expect(analytics.byProduct).not.toHaveBeenCalled();
  });

  it('routes the ARPPU endpoint with its default period and currency', async () => {
    const response = await request(app.getHttpServer())
      .get('/admin-api/revenue/arppu')
      .set('x-api-key', 'qa-03-revenue-test-key')
      .expect(200);

    expect(response.body.arppu).toBe(200000);
    expect(analytics.arppu).toHaveBeenCalledWith('IRT', 30);
  });
});
