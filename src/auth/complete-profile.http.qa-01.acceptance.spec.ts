import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { RecaptchaService } from 'src/recaptcha/recaptcha.service';
import { UserEventService } from 'src/user-event/user-event.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { TokenRevocationService } from './token-revocation.service';
import { TemporaryOnlyGuard } from './temporary-only-guard.guard';

describe('QA-01 ID-011 — Complete profile HTTP validation', () => {
  let app: INestApplication;

  const authService = {
    completeProfile: jest.fn<
      (...args: any[]) => Promise<{ user: any; token: string }>
    >(),
  };

  const validProfile = {
    nickname: 'nima',
    birthDate: { day: '10', month: '05', year: '1370' },
    marital: 'single',
    province: 'test',
    city: 'test',
    nationality: 'test',
    employment: 'test',
    education: 'test',
    weight: '70',
    height: '175',
    religion: 'test',
    health: 'test',
    values_partner: ['a'],
    partner_about: '1234567890',
    hobbies_partner: ['a'],
    aboutme: '1234567890',
    values_self: ['a'],
    hobbies_self: ['a'],
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: RecaptchaService, useValue: {} },
        { provide: UserEventService, useValue: {} },
        { provide: JwtService, useValue: {} },
        { provide: ConfigService, useValue: {} },
        { provide: TokenRevocationService, useValue: {} },
      ],
    })
      .overrideGuard(TemporaryOnlyGuard)
      .useValue({
        canActivate: (context) => {
          context.switchToHttp().getRequest().user = {
            sub: 99001,
            temporary: true,
          };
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

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    authService.completeProfile.mockResolvedValue({
      user: { id: 99001, isCompleted: true },
      token: 'synthetic-final-token',
    });
  });

  it('accepts a valid profile at the HTTP boundary', async () => {
    await request(app.getHttpServer())
      .post('/auth/register/completeProfile')
      .send(validProfile)
      .expect(201);

    expect(authService.completeProfile).toHaveBeenCalledTimes(1);
    expect(authService.completeProfile).toHaveBeenCalledWith(
      expect.objectContaining(validProfile),
      expect.objectContaining({ sub: 99001, temporary: true }),
    );
  });

  it.each([
    ['nickname below minimum', { nickname: 'ab' }],
    ['nickname above maximum', { nickname: 'abcdefgh' }],
    ['aboutme above maximum', { aboutme: '12345678901' }],
    ['partner_about above maximum', { partner_about: '12345678901' }],
    ['missing birthDate', { birthDate: undefined }],
    ['empty birthDate.day', { birthDate: { day: '', month: '05', year: '1370' } }],
    ['non-string birthDate.month', { birthDate: { day: '10', month: 5, year: '1370' } }],
    ['non-string birthDate.year', { birthDate: { day: '10', month: '05', year: 1370 } }],
    ['values_partner overflow', { values_partner: ['a', 'b', 'c', 'd'] }],
    ['hobbies_partner overflow', { hobbies_partner: ['a', 'b', 'c', 'd', 'e', 'f'] }],
    ['values_self overflow', { values_self: ['a', 'b', 'c', 'd'] }],
    ['hobbies_self overflow', { hobbies_self: ['a', 'b', 'c', 'd', 'e', 'f'] }],
  ])('rejects %s before invoking the service', async (_label, patch) => {
    const payload = { ...validProfile, ...patch };

    await request(app.getHttpServer())
      .post('/auth/register/completeProfile')
      .send(payload)
      .expect(400);

    expect(authService.completeProfile).not.toHaveBeenCalled();
  });

  it('rejects unknown fields before invoking the service', async () => {
    await request(app.getHttpServer())
      .post('/auth/register/completeProfile')
      .send({
        ...validProfile,
        unexpectedField: 'must-not-pass',
      })
      .expect(400);

    expect(authService.completeProfile).not.toHaveBeenCalled();
  });
});
