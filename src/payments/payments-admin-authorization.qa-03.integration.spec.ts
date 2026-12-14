import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';

import { PaymentsController } from './payments.controller';
import { BoostController } from './boosts/boostController';
import { PaymentsService } from './payments.service';
import { CardTransferProvider } from './wallet/providers/card-transfer.provider';
import { CryptoProvider } from './wallet/providers/crypto.provider';
import { ManualVerifierService } from './wallet/verification/manual-verifier.service';
import { WalletService } from './wallet/wallet.service';
import { ProductBundle } from '../product/entities/product-bundle.entity';
import { REDIS_CLIENT } from '../redis/redis.constants';
import { BoostService } from './boosts/boosts.service';
import { AdminApiGuard } from '../admin-api/guards/api-key.guard';

describe('QA-03 PAY-018 — Admin grant authorization over HTTP', () => {
  let app: INestApplication;
  const previousKey = process.env.INTERNAL_API_KEY;
  const testKey = 'qa03-pay018-synthetic-admin-key';

  const paymentsService = {
    grantBundle: jest.fn(async () => undefined),
  };

  const manualVerifier = {
    confirm: jest.fn(async () => undefined),
    reject: jest.fn(async () => undefined),
  };

  const boostService = {
    grantFreeOnce: jest.fn(async () => undefined),
  };

  beforeAll(async () => {
    process.env.INTERNAL_API_KEY = testKey;

    const moduleRef = await Test.createTestingModule({
      controllers: [PaymentsController, BoostController],
      providers: [
        AdminApiGuard,
        { provide: PaymentsService, useValue: paymentsService },
        { provide: CardTransferProvider, useValue: {} },
        { provide: CryptoProvider, useValue: {} },
        { provide: ManualVerifierService, useValue: manualVerifier },
        { provide: WalletService, useValue: {} },
        { provide: getRepositoryToken(ProductBundle), useValue: {} },
        { provide: REDIS_CLIENT, useValue: {} },
        { provide: BoostService, useValue: boostService },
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
  });

  const protectedRoutes = [
    '/payments/grant-bundle/7001/gold',
    '/payments/admin/confirm/501',
    '/payments/admin/reject/502',
    '/boost/grant-free/7001',
  ];

  it.each(protectedRoutes)(
    'rejects a request without an API key: %s',
    async (route) => {
      await request(app.getHttpServer())
        .post(route)
        .send({ note: 'synthetic QA request', reason: 'synthetic QA reason' })
        .expect(401);

      expect(paymentsService.grantBundle).not.toHaveBeenCalled();
      expect(manualVerifier.confirm).not.toHaveBeenCalled();
      expect(manualVerifier.reject).not.toHaveBeenCalled();
      expect(boostService.grantFreeOnce).not.toHaveBeenCalled();
    },
  );

  it.each(protectedRoutes)(
    'rejects a request with an incorrect API key: %s',
    async (route) => {
      await request(app.getHttpServer())
        .post(route)
        .set('x-api-key', 'incorrect-synthetic-key')
        .send({ note: 'synthetic QA request', reason: 'synthetic QA reason' })
        .expect(401);

      expect(paymentsService.grantBundle).not.toHaveBeenCalled();
      expect(manualVerifier.confirm).not.toHaveBeenCalled();
      expect(manualVerifier.reject).not.toHaveBeenCalled();
      expect(boostService.grantFreeOnce).not.toHaveBeenCalled();
    },
  );

  it('allows an authorized admin to grant a bundle to the requested user', async () => {
    await request(app.getHttpServer())
      .post('/payments/grant-bundle/7001/gold')
      .set('x-api-key', testKey)
      .expect(201)
      .expect({ success: true, userId: 7001, bundleCode: 'gold' });

    expect(paymentsService.grantBundle).toHaveBeenCalledWith(7001, 'gold');
  });

  it('allows an authorized admin to confirm a manual payment', async () => {
    await request(app.getHttpServer())
      .post('/payments/admin/confirm/501')
      .set('x-api-key', testKey)
      .send({ note: 'synthetic confirmation' })
      .expect(201)
      .expect({ success: true });

    expect(manualVerifier.confirm).toHaveBeenCalledWith(
      501,
      'synthetic confirmation',
    );
  });

  it('allows an authorized admin to reject a manual payment', async () => {
    await request(app.getHttpServer())
      .post('/payments/admin/reject/502')
      .set('x-api-key', testKey)
      .send({ reason: 'synthetic rejection' })
      .expect(201)
      .expect({ success: true });

    expect(manualVerifier.reject).toHaveBeenCalledWith(
      502,
      'synthetic rejection',
    );
  });

  it('allows an authorized admin to grant the free Boost entitlement', async () => {
    await request(app.getHttpServer())
      .post('/boost/grant-free/7001')
      .set('x-api-key', testKey)
      .expect(201)
      .expect({ success: true, userId: 7001 });

    expect(boostService.grantFreeOnce).toHaveBeenCalledWith(7001);
  });

  it('rejects a malformed target user ID before invoking the grant service', async () => {
    await request(app.getHttpServer())
      .post('/payments/grant-bundle/not-a-number/gold')
      .set('x-api-key', testKey)
      .expect(400);

    expect(paymentsService.grantBundle).not.toHaveBeenCalled();
  });
});
