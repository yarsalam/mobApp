import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from '@jest/globals';
import { Controller, Get, UseGuards } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AdminApiGuard } from '../admin-api/guards/api-key.guard';

const request = require('supertest');

@Controller('guard-probe')
@UseGuards(AdminApiGuard)
class GuardProbeController {
  @Get()
  check() {
    return { success: true };
  }
}

describe('PROFILE-PRIVACY-036..039 — Admin API key guard', () => {
  let app: any;
  const previousKey = process.env.INTERNAL_API_KEY;

  beforeAll(async () => {
    process.env.INTERNAL_API_KEY = 'qa-only-test-key';

    const moduleRef = await Test.createTestingModule({
      controllers: [GuardProbeController],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();

    if (previousKey === undefined) {
      delete process.env.INTERNAL_API_KEY;
    } else {
      process.env.INTERNAL_API_KEY = previousKey;
    }
  });

  it('036 — rejects a request without x-api-key', async () => {
    const response = await request(app.getHttpServer())
      .get('/guard-probe');

    expect(response.status).toBe(401);
  });

  it('037 — rejects an incorrect API key', async () => {
    const response = await request(app.getHttpServer())
      .get('/guard-probe')
      .set('x-api-key', 'wrong-test-key');

    expect(response.status).toBe(401);
  });

  it('038 — accepts the configured API key', async () => {
    const response = await request(app.getHttpServer())
      .get('/guard-probe')
      .set('x-api-key', 'qa-only-test-key');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true });
  });

  it('039 — detects authentication bypass when both configured key and request header are absent', async () => {
    delete process.env.INTERNAL_API_KEY;

    try {
      const response = await request(app.getHttpServer())
        .get('/guard-probe');

      // Fail-closed behavior: missing configured key must deny access.
      expect(response.status).toBe(401);
    } finally {
      process.env.INTERNAL_API_KEY = 'qa-only-test-key';
    }
  });
});
