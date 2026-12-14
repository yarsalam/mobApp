import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createHash, createHmac } from 'crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';

import { SafetyReportsController } from './controllers/safety/safety-reports.controller';
import { AdminApiGuard } from './guards/api-key.guard';
import { AdminActorGuard } from './guards/admin-actor.guard';
import { RedisService } from '../redis/redis.service';
import { Report, ReportStatus } from '../report-block/entities/report.entity';
import { ReportBlockService } from '../report-block/report-block.service';
import { AdminUserBlockService } from '../admin-user-block/admin-user-block.service';

describe('QA-02 Batch 4 — Admin Safety HTTP Integration', () => {
  let app: INestApplication;
  let previousApiKey: string | undefined;
  let previousActorSecret: string | undefined;

  const actorSecret = 'qa-admin-actor-secret-with-at-least-32-characters';
  const redis = {
    setIfAbsent: jest.fn(async () => true),
  };

  const signActorRequest = (
    path: string,
    body: Record<string, unknown>,
  ) => {
    const actorId = '17';
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = `qa_nonce_${Math.random().toString(36).slice(2)}_${Date.now()}`;
    const bodyHash = createHash('sha256')
      .update(JSON.stringify(body))
      .digest('hex');
    const canonical = [
      actorId,
      timestamp,
      nonce,
      'POST',
      path,
      bodyHash,
    ].join('\n');
    const signature = createHmac('sha256', actorSecret)
      .update(canonical)
      .digest('hex');

    return {
      'x-admin-actor-id': actorId,
      'x-admin-timestamp': timestamp,
      'x-admin-nonce': nonce,
      'x-admin-signature': signature,
    };
  };

  const reportRepo = {
    find: jest.fn(async () => [{ id: 77, status: 'pending' }]),
    findOne: jest.fn(async () => ({
      id: 77,
      reason: 'test report',
      reportedUser: { id: 34 },
    })),
    update: jest.fn(async () => ({ affected: 1 })),
  };

  const reportBlockService = {
    confirmReport: jest.fn(async () => ({ id: 77 })),
    rejectReport: jest.fn(async () => ({ id: 77 })),
  };

  const adminUserBlockService = {
    createBlock: jest.fn(async (input: any) => ({
      block: { id: 90, ...input },
      created: true,
    })),
    extendBlock: jest.fn(async (input: any) => ({ id: input.blockId, endsAt: input.newEndsAt })),
    makeBlockIndefinite: jest.fn(async (input: any) => ({ id: input.blockId, endsAt: null })),
    revokeBlock: jest.fn(async (input: any) => ({ id: input.blockId, status: 'revoked' })),
  };

  beforeEach(async () => {
    previousApiKey = process.env.INTERNAL_API_KEY;
    previousActorSecret = process.env.ADMIN_ACTOR_HMAC_SECRET;
    process.env.INTERNAL_API_KEY = 'qa-batch4-internal-key';
    process.env.ADMIN_ACTOR_HMAC_SECRET = actorSecret;

    redis.setIfAbsent.mockClear();
    redis.setIfAbsent.mockResolvedValue(true);

    reportRepo.find.mockClear();
    reportRepo.findOne.mockClear();
    reportRepo.update.mockClear();

    reportBlockService.confirmReport.mockClear();
    reportBlockService.rejectReport.mockClear();

    adminUserBlockService.createBlock.mockClear();
    adminUserBlockService.extendBlock.mockClear();
    adminUserBlockService.makeBlockIndefinite.mockClear();
    adminUserBlockService.revokeBlock.mockClear();

    const moduleRef = await Test.createTestingModule({
      controllers: [SafetyReportsController],
      providers: [
        AdminApiGuard,
        AdminActorGuard,
        { provide: RedisService, useValue: redis },
        { provide: getRepositoryToken(Report), useValue: reportRepo },
        { provide: ReportBlockService, useValue: reportBlockService },
        { provide: AdminUserBlockService, useValue: adminUserBlockService },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    if (previousApiKey === undefined) {
      delete process.env.INTERNAL_API_KEY;
    } else {
      process.env.INTERNAL_API_KEY = previousApiKey;
    }

    if (previousActorSecret === undefined) {
      delete process.env.ADMIN_ACTOR_HMAC_SECRET;
    } else {
      process.env.ADMIN_ACTOR_HMAC_SECRET = previousActorSecret;
    }

    await app.close();
  });

  it('rejects HTTP requests with an incorrect API key', async () => {
    await request(app.getHttpServer())
      .get('/admin-api/safety/reports')
      .set('x-api-key', 'wrong-key')
      .expect(401);

    expect(reportRepo.find).not.toHaveBeenCalled();
  });

  it('allows HTTP report listing with the configured API key', async () => {
    const response = await request(app.getHttpServer())
      .get('/admin-api/safety/reports?status=pending')
      .set('x-api-key', 'qa-batch4-internal-key')
      .expect(200);

    expect(response.body).toEqual([{ id: 77, status: 'pending' }]);
    expect(reportRepo.find).toHaveBeenCalledWith({
      where: { status: 'pending' },
      relations: ['reporter', 'reportedUser'],
    });
  });

  it('requires a signed admin actor to confirm a report', async () => {
    await request(app.getHttpServer())
      .post('/admin-api/safety/reports/77/confirm')
      .set('x-api-key', 'qa-batch4-internal-key')
      .send({})
      .expect(401);

    expect(reportBlockService.confirmReport).not.toHaveBeenCalled();
  });

  it('confirms a report through the signed HTTP route', async () => {
    const path = '/admin-api/safety/reports/77/confirm';
    const body = {};

    await request(app.getHttpServer())
      .post(path)
      .set('x-api-key', 'qa-batch4-internal-key')
      .set(signActorRequest(path, body))
      .send(body)
      .expect(201)
      .expect({ success: true });

    expect(reportBlockService.confirmReport).toHaveBeenCalledWith(77, '17');
  });

  it('rejects a report through the signed HTTP route', async () => {
    const path = '/admin-api/safety/reports/77/reject';
    const body = {};

    await request(app.getHttpServer())
      .post(path)
      .set('x-api-key', 'qa-batch4-internal-key')
      .set(signActorRequest(path, body))
      .send(body)
      .expect(201)
      .expect({ success: true });

    expect(reportBlockService.rejectReport).toHaveBeenCalledWith(77, '17');
  });

  it('rejects an unsigned block action without creating a block', async () => {
    await request(app.getHttpServer())
      .post('/admin-api/safety/reports/77/block')
      .set('x-api-key', 'qa-batch4-internal-key')
      .send({
        reason: 'policy violation',
        operationId: 'qa-block-unsigned',
        endsAt: '2030-01-01T00:00:00.000Z',
      })
      .expect(401);

    expect(reportRepo.findOne).not.toHaveBeenCalled();
    expect(adminUserBlockService.createBlock).not.toHaveBeenCalled();
  });

  it('creates an admin block using the authenticated actor, not a body actor', async () => {
    const path = '/admin-api/safety/reports/77/block';
    const body = {
      adminId: '999',
      reason: 'confirmed safety violation',
      operationId: 'qa-block-001',
      endsAt: '2030-01-01T00:00:00.000Z',
    };

    await request(app.getHttpServer())
      .post(path)
      .set('x-api-key', 'qa-batch4-internal-key')
      .set(signActorRequest(path, body))
      .send(body)
      .expect(201);

    expect(adminUserBlockService.createBlock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 34,
        actorType: 'admin',
        actorId: 17,
        source: 'admin_report_action',
        reason: 'confirmed safety violation',
        operationId: 'admin-report:77:qa-block-001',
      }),
    );

    expect(reportRepo.update).toHaveBeenCalledWith(77, {
      status: ReportStatus.ACTIONTAKEN,
    });
  });

  it('requires an explicit endsAt choice for an admin block', async () => {
    const path = '/admin-api/safety/reports/77/block';
    const body = {
      reason: 'policy violation',
      operationId: 'qa-block-no-end',
    };

    await request(app.getHttpServer())
      .post(path)
      .set('x-api-key', 'qa-batch4-internal-key')
      .set(signActorRequest(path, body))
      .send(body)
      .expect(400);

    expect(adminUserBlockService.createBlock).not.toHaveBeenCalled();
  });

  it('supports an explicitly indefinite admin block', async () => {
    const path = '/admin-api/safety/reports/77/block';
    const body = {
      reason: 'serious policy violation',
      operationId: 'qa-block-indefinite',
      endsAt: null,
    };

    await request(app.getHttpServer())
      .post(path)
      .set('x-api-key', 'qa-batch4-internal-key')
      .set(signActorRequest(path, body))
      .send(body)
      .expect(201);

    expect(adminUserBlockService.createBlock).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 17,
        endsAt: null,
      }),
    );
  });

  it('extends an admin block through the signed route', async () => {
    const path = '/admin-api/safety/reports/blocks/90/extend';
    const body = {
      reason: 'reviewed extension',
      operationId: 'qa-extend-001',
      newEndsAt: '2030-01-01T00:00:00.000Z',
    };

    await request(app.getHttpServer())
      .post(path)
      .set('x-api-key', 'qa-batch4-internal-key')
      .set(signActorRequest(path, body))
      .send(body)
      .expect(201);

    expect(adminUserBlockService.extendBlock).toHaveBeenCalledWith(
      expect.objectContaining({
        blockId: 90,
        actorId: 17,
        reason: 'reviewed extension',
        operationId: 'qa-extend-001',
      }),
    );
  });

  it('makes an admin block indefinite through the signed route', async () => {
    const path = '/admin-api/safety/reports/blocks/90/indefinite';
    const body = {
      reason: 'admin decision',
      operationId: 'qa-indefinite-001',
    };

    await request(app.getHttpServer())
      .post(path)
      .set('x-api-key', 'qa-batch4-internal-key')
      .set(signActorRequest(path, body))
      .send(body)
      .expect(201);

    expect(adminUserBlockService.makeBlockIndefinite).toHaveBeenCalledWith(
      expect.objectContaining({ blockId: 90, actorId: 17 }),
    );
  });

  it('revokes an admin block through the signed route', async () => {
    const path = '/admin-api/safety/reports/blocks/90/revoke';
    const body = {
      reason: 'review completed',
      operationId: 'qa-revoke-001',
    };

    await request(app.getHttpServer())
      .post(path)
      .set('x-api-key', 'qa-batch4-internal-key')
      .set(signActorRequest(path, body))
      .send(body)
      .expect(201);

    expect(adminUserBlockService.revokeBlock).toHaveBeenCalledWith(
      expect.objectContaining({ blockId: 90, actorId: 17 }),
    );
  });

  it('rejects requests when INTERNAL_API_KEY is missing', async () => {
    delete process.env.INTERNAL_API_KEY;

    await request(app.getHttpServer())
      .get('/admin-api/safety/reports')
      .expect(401);

    expect(reportRepo.find).not.toHaveBeenCalled();
  });
});
