import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { FeatureStoreController } from './feature-store.controller';
import { FeatureStoreService } from './feature-store.service';
import { AdminApiGuard } from '../admin-api/guards/api-key.guard';

const request = require('supertest');

describe('AI-002 POST /feature-store/refresh HTTP security', () => {
  let app: INestApplication;

  const originalInternalApiKey = process.env.INTERNAL_API_KEY;
  const refreshAllFeatures = jest.fn<() => Promise<void>>();

  beforeAll(async () => {
    refreshAllFeatures.mockResolvedValue(undefined);

    const moduleRef = await Test.createTestingModule({
      controllers: [FeatureStoreController],
      providers: [
        AdminApiGuard,
        {
          provide: FeatureStoreService,
          useValue: { refreshAllFeatures },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  beforeEach(() => {
    refreshAllFeatures.mockClear();
    refreshAllFeatures.mockResolvedValue(undefined);
    process.env.INTERNAL_API_KEY = 'ai002-synthetic-internal-key';
  });

  afterAll(async () => {
    if (originalInternalApiKey === undefined) {
      delete process.env.INTERNAL_API_KEY;
    } else {
      process.env.INTERNAL_API_KEY = originalInternalApiKey;
    }

    await app?.close();
  });

  it('rejects requests when INTERNAL_API_KEY is not configured', async () => {
    delete process.env.INTERNAL_API_KEY;

    await request(app.getHttpServer())
      .post('/feature-store/refresh')
      .set('x-api-key', 'ai002-synthetic-internal-key')
      .expect(401);

    expect(refreshAllFeatures).not.toHaveBeenCalled();
  });

  it('rejects requests without an API key header', async () => {
    await request(app.getHttpServer())
      .post('/feature-store/refresh')
      .expect(401);

    expect(refreshAllFeatures).not.toHaveBeenCalled();
  });

  it('rejects an incorrect API key', async () => {
    await request(app.getHttpServer())
      .post('/feature-store/refresh')
      .set('x-api-key', 'incorrect-synthetic-key')
      .expect(401);

    expect(refreshAllFeatures).not.toHaveBeenCalled();
  });

  it('accepts the configured API key and invokes the service once', async () => {
    const response = await request(app.getHttpServer())
      .post('/feature-store/refresh')
      .set('x-api-key', 'ai002-synthetic-internal-key')
      .expect(201);

    expect(response.body).toEqual({ status: 'done' });
    expect(refreshAllFeatures).toHaveBeenCalledTimes(1);
  });
});
