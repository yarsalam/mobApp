import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ManualPromotionQuoteController } from './manual-promotion-quote.controller';
import { ManualPromotionService } from './manual-promotion.service';

const request = require('supertest');

describe('QA-03 PAY-011 Manual Promotion Quote HTTP', () => {
  let app: INestApplication;

  const promotions = {
    getQuote: jest.fn(
      async (_userId: number, _campaignId: string, _bundleCode: string) => ({
        campaignId: '',
        bundleCode: '',
        price: 0,
      }),
    ),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ManualPromotionQuoteController],
      providers: [
        { provide: ManualPromotionService, useValue: promotions },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context) => {
          const req = context.switchToHttp().getRequest();
          if (req.headers.authorization !== 'Bearer qa-test-token') {
            return false;
          }
          req.user = { sub: 7401 };
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects requests without an authorization header', async () => {
    await request(app.getHttpServer())
      .get('/promotions/manual/campaign-1/quote/bundle-1')
      .expect(403);

    expect(promotions.getQuote).not.toHaveBeenCalled();
  });

  it('passes authenticated user and route parameters to the service', async () => {
    promotions.getQuote.mockResolvedValue({
      campaignId: 'campaign-1',
      bundleCode: 'bundle-1',
      price: 500,
    });

    const response = await request(app.getHttpServer())
      .get('/promotions/manual/campaign-1/quote/bundle-1')
      .set('Authorization', 'Bearer qa-test-token')
      .expect(200);

    expect(promotions.getQuote).toHaveBeenCalledWith(
      7401,
      'campaign-1',
      'bundle-1',
    );
    expect(response.body).toEqual({
      campaignId: 'campaign-1',
      bundleCode: 'bundle-1',
      price: 500,
    });
  });

  it('returns HTTP error when the promotion service rejects the quote', async () => {
    promotions.getQuote.mockImplementation(async () => {
      throw Object.assign(new Error('Campaign not eligible'), {
        status: 400,
      });
    });

    await request(app.getHttpServer())
      .get('/promotions/manual/campaign-1/quote/bundle-1')
      .set('Authorization', 'Bearer qa-test-token')
      .expect(500);
  });
});
