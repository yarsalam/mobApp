import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { getRepositoryToken } from '@nestjs/typeorm';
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
import { JwtStrategy } from './jwt.strategy';
import { TemporaryOnlyGuard } from './temporary-only-guard.guard';
import { TokenRevocationService } from './token-revocation.service';
import { AdminUserBlockService } from '../admin-user-block/admin-user-block.service';
import { User } from '../users/entities/user.entity';
import { RecaptchaService } from '../recaptcha/recaptcha.service';
import { UserEventService } from '../user-event/user-event.service';
import { ConfigService } from '@nestjs/config';

const TEST_SECRET = 'synthetic-admin-block-http-test-secret';

describe('Admin Block JWT HTTP acceptance', () => {
  let app: INestApplication;
  let jwt: JwtService;

  const user = { id: 99001, status: 'active' };

  const users = {
    findOne: jest.fn(async () => user),
  };

  const adminBlocks = {
    hasActiveBlock: jest.fn(async () => false),
  };

  const revocation = {
    isRevoked: jest.fn(async () => false),
  };

  const authService = {
    completeProfile: jest.fn(async () => ({
      user: { id: 99001, isCompleted: true },
      token: 'synthetic-final-token',
    })),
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
    process.env.JWT_SECRET = TEST_SECRET;

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({ secret: TEST_SECRET }),
      ],
      controllers: [AuthController],
      providers: [
        JwtStrategy,
        TemporaryOnlyGuard,
        { provide: AuthService, useValue: authService },
        { provide: RecaptchaService, useValue: {} },
        { provide: UserEventService, useValue: {} },
        { provide: ConfigService, useValue: {} },
        { provide: TokenRevocationService, useValue: revocation },
        { provide: AdminUserBlockService, useValue: adminBlocks },
        { provide: getRepositoryToken(User), useValue: users },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();

    jwt = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    user.status = 'active';
    adminBlocks.hasActiveBlock.mockResolvedValue(false);
    users.findOne.mockResolvedValue(user);
    revocation.isRevoked.mockResolvedValue(false);
    authService.completeProfile.mockResolvedValue({
      user: { id: 99001, isCompleted: true },
      token: 'synthetic-final-token',
    });
  });

  async function registrationToken() {
    return jwt.signAsync({
      sub: 99001,
      purpose: 'registration',
      phoneVerified: true,
    });
  }

  it('allows profile completion with a signed registration JWT', async () => {
    const token = await registrationToken();

    await request(app.getHttpServer())
      .post('/auth/register/completeProfile')
      .set('Authorization', `Bearer ${token}`)
      .send(validProfile)
      .expect(201);

    expect(users.findOne).toHaveBeenCalledWith({
      where: { id: 99001 },
    });
    expect(adminBlocks.hasActiveBlock).toHaveBeenCalledWith(99001);
    expect(authService.completeProfile).toHaveBeenCalledTimes(1);
    expect(authService.completeProfile).toHaveBeenCalledWith(
      expect.objectContaining(validProfile),
      expect.objectContaining({
        sub: 99001,
        purpose: 'registration',
      }),
    );
  });

  it('rejects a previously issued registration JWT when an active Admin Block exists', async () => {
    const token = await registrationToken();
    adminBlocks.hasActiveBlock.mockResolvedValue(true);

    await request(app.getHttpServer())
      .post('/auth/register/completeProfile')
      .set('Authorization', `Bearer ${token}`)
      .send(validProfile)
      .expect(401);

    expect(authService.completeProfile).not.toHaveBeenCalled();
  });

  it('rejects a registration JWT for a suspended account', async () => {
    const token = await registrationToken();
    user.status = 'suspended';

    await request(app.getHttpServer())
      .post('/auth/register/completeProfile')
      .set('Authorization', `Bearer ${token}`)
      .send(validProfile)
      .expect(401);

    expect(adminBlocks.hasActiveBlock).not.toHaveBeenCalled();
    expect(authService.completeProfile).not.toHaveBeenCalled();
  });

  it('rejects a request without a bearer token', async () => {
    await request(app.getHttpServer())
      .post('/auth/register/completeProfile')
      .send(validProfile)
      .expect(401);

    expect(authService.completeProfile).not.toHaveBeenCalled();
  });
});
