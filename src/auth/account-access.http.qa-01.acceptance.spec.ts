import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { TokenRevocationService } from './token-revocation.service';
import { AdminUserBlockService } from '../admin-user-block/admin-user-block.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { TemporaryOnlyGuard } from './temporary-only-guard.guard';
import { RecaptchaService } from '../recaptcha/recaptcha.service';
import { UserEventService } from '../user-event/user-event.service';
import { User } from '../users/entities/user.entity';

const TEST_SECRET = 'ai004-http-test-secret-not-for-production';

describe('AI-004 Account Access HTTP acceptance', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let dbUser: {
    id: number;
    status: string | null | undefined;
    isCompleted: boolean | null | undefined;
  };
  let completeProfileCalls: number;

  const authService = {
    getProfile: async (user: any) => ({
      id: user.sub,
      accountStatus: user.accountStatus,
      accountCompleted: user.accountCompleted,
    }),
    completeProfile: async () => {
      completeProfileCalls += 1;
      return {
        user: { id: 42, phone: '09120000000' },
        token: 'new-session-token',
      };
    },
  };

  const userRepo = {
    findOne: async () => ({
      id: dbUser.id,
      status: dbUser.status,
      isCompleted: dbUser.isCompleted,
    }),
  };

  let previousJwtSecret: string | undefined;

  beforeAll(async () => {
    previousJwtSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = TEST_SECRET;

    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: TEST_SECRET,
          signOptions: { expiresIn: '30m' },
        }),
      ],
      controllers: [AuthController],
      providers: [
        JwtStrategy,
        {
          provide: TokenRevocationService,
          useValue: { isRevoked: async () => false },
        },
        {
          provide: AdminUserBlockService,
          useValue: { hasActiveBlock: async () => false },
        },
        JwtAuthGuard,
        TemporaryOnlyGuard,
        { provide: AuthService, useValue: authService },
        { provide: RecaptchaService, useValue: {} },
        { provide: UserEventService, useValue: { log: async () => undefined } },
        { provide: ConfigService, useValue: { get: () => 'test' } },
        { provide: getRepositoryToken(User), useValue: userRepo },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    jwtService = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    if (app) await app.close();

    if (previousJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousJwtSecret;
    }
  });

  beforeEach(() => {
    dbUser = {
      id: 42,
      status: 'active',
      isCompleted: true,
    };
    completeProfileCalls = 0;
  });

  async function token(temporary = false): Promise<string> {
    return jwtService.sign({
      sub: 42,
      phone: '09120000000',
      ...(temporary ? { purpose: 'registration' } : {}),
    });
  }

  it('allows an ordinary token for an active completed account', async () => {
    const accessToken = await token();

    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
  });

  it('rejects a temporary token on an ordinary API', async () => {
    const accessToken = await token(true);

    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(401);
  });

  it('rejects an ordinary token on the registration completion endpoint', async () => {
    const accessToken = await token();

    await request(app.getHttpServer())
      .post('/auth/register/completeProfile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({})
      .expect(401);

    expect(completeProfileCalls).toBe(0);
  });

  it.each(['suspended', 'resigned', 'admin_blocked', 'unknown'])(
    'rejects the same ordinary JWT after DB status changes to %s',
    async (status) => {
      const accessToken = await token();

      dbUser.status = status;

      await request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(401);
    },
  );

  it('rejects an ordinary token when the account is incomplete', async () => {
    dbUser.isCompleted = false;
    const accessToken = await token();

    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(401);
  });

  it('rejects an ordinary token when account status is null', async () => {
    dbUser.status = null;
    const accessToken = await token();

    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(401);
  });

  it('allows a temporary token only for a null-status incomplete account', async () => {
    dbUser.status = null;
    dbUser.isCompleted = false;
    const accessToken = await token(true);

    await request(app.getHttpServer())
      .post('/auth/register/completeProfile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({})
      .expect(201);

    expect(completeProfileCalls).toBe(1);
  });

  it('rejects a temporary token after the account becomes active and completed', async () => {
    dbUser.status = 'active';
    dbUser.isCompleted = true;
    const accessToken = await token(true);

    await request(app.getHttpServer())
      .post('/auth/register/completeProfile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({})
      .expect(401);

    expect(completeProfileCalls).toBe(0);
  });

  it('rejects requests without a bearer token', async () => {
    await request(app.getHttpServer())
      .get('/auth/me')
      .expect(401);
  });
});
