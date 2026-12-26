import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

const request = require('supertest');

describe('AI-002 POST /ai/embed HTTP acceptance', () => {
  let app: INestApplication;

  const responsePayload = {
    embedding: Array(384).fill(0.125),
    model_name: 'minilm-local',
    model_version: 'minilm-local-v1',
    dimension: 384,
  };

  const embedText = jest.fn<(_text: string) => Promise<typeof responsePayload>>();

  beforeAll(async () => {
    embedText.mockResolvedValue(responsePayload);

    const moduleRef = await Test.createTestingModule({
      controllers: [AiController],
      providers: [
        {
          provide: AiService,
          useValue: { embedText },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest();
          if (req.headers.authorization !== 'Bearer test-token') {
            throw new UnauthorizedException();
          }
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });

  beforeEach(() => {
    embedText.mockClear();
    embedText.mockResolvedValue(responsePayload);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('accepts a valid authenticated request and trims text', async () => {
    const response = await request(app.getHttpServer())
      .post('/ai/embed')
      .set('Authorization', 'Bearer test-token')
      .send({ text: '  semantic profile  ' })
      .expect(201);

    expect(response.body).toEqual(responsePayload);
    expect(embedText).toHaveBeenCalledTimes(1);
    expect(embedText).toHaveBeenCalledWith('semantic profile');
  });

  it('rejects a request without authentication', async () => {
    await request(app.getHttpServer())
      .post('/ai/embed')
      .send({ text: 'semantic profile' })
      .expect(401);

    expect(embedText).not.toHaveBeenCalled();
  });

  it.each([
    ['empty string', { text: '' }],
    ['whitespace only', { text: '   \n  ' }],
    ['number instead of string', { text: 123 }],
    ['boolean instead of string', { text: true }],
    ['null instead of string', { text: null }],
    ['array instead of string', { text: ['profile'] }],
    ['object instead of string', { text: { value: 'profile' } }],
    ['text longer than 10000 characters', { text: 'x'.repeat(10001) }],
    ['unknown property', { text: 'profile', unexpected: true }],
  ])('rejects %s with HTTP 400', async (_caseName, body) => {
    await request(app.getHttpServer())
      .post('/ai/embed')
      .set('Authorization', 'Bearer test-token')
      .send(body as any)
      .expect(400);

    expect(embedText).not.toHaveBeenCalled();
  });
});
