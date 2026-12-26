import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { UsersController } from './users.controller';
import { UserImageAccessService } from 'src/user_images/access/user-image-access.service';
import { UsersService } from './users.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

describe('PROFILE-AUTHZ-009 — legacy POST /users boundary', () => {
  let app: INestApplication;

  const usersService = {
    create: jest.fn(),
    findFullProfile: jest.fn<() => Promise<any>>(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        {
          provide: UsersService,
          useValue: usersService,
        },
        {
          provide: UserImageAccessService,
          useValue: {
            filterVisibleImages: jest.fn(async (images) => images ?? []),
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context) => {
          context.switchToHttp().getRequest().user = {
            sub: 901,
            phone: 'synthetic-test-phone',
          };
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns 404 for legacy POST /users and never creates an account', async () => {
    await request(app.getHttpServer())
      .post('/users')
      .send({
        phone: '09120000000',
        gender: 'female',
      })
      .expect(404);

    expect(usersService.create).not.toHaveBeenCalled();
  });

  it('PROFILE-PRIVACY-001 — returns only the approved public profile fields', async () => {
    usersService.findFullProfile.mockResolvedValue({
      id: 123,
      nickname: 'privacy-fixture',
      gender: 'female',
      lastActive: '2026-12-01T05:00:00.000Z',
      tier: 'free',
      isFaceVerified: true,
      city: 'Tehran',
      province: 'Tehran',
      marital: 'single',
      education: 'university',
      employment: 'employed',
      height: 170,
      weight: 65,
      nationality: 'Iranian',
      religion: 'fixture-religion',
      aboutme: 'public profile fixture',
      partner_about: 'partner fixture',

      // These fields must never appear in the public response.
      phone: '09120000000',
      password: 'HASH_FIXTURE',
      metadata: { internal: 'fixture' },
      status: 'active',
      devices: [{
        id: 1,
        ipAddress: '192.0.2.10',
        deviceId: 'DEVICE_FIXTURE',
        timezone: 'Asia/Tehran',
      }],
      userImages: [{
        id: 2,
        url: 'https://example.test/profile.jpg',
        isMain: true,
        path: '/private/fixture.jpg',
        filename: 'fixture.jpg',
        moderationStatus: 'pending',
        faceCount: 1,
        smileScore: 0.9,
        approved: false,
        views: 10,
        likes: 5,
      }],
    });

    const response = await request(app.getHttpServer())
      .get('/users/profile/123')
      .expect(200);

    const body = response.body;

    const allowedUserKeys = [
      'id',
      'nickname',
      'gender',
      'lastActive',
      'tier',
      'isFaceVerified',
      'city',
      'province',
      'marital',
      'education',
      'employment',
      'height',
      'weight',
      'nationality',
      'religion',
      'aboutme',
      'partner_about',
      'userImages',
    ];

    expect(Object.keys(body).sort()).toEqual(allowedUserKeys.sort());

    expect(body).toMatchObject({
      id: 123,
      nickname: 'privacy-fixture',
      gender: 'female',
      tier: 'free',
      isFaceVerified: true,
      city: 'Tehran',
      province: 'Tehran',
      height: 170,
      weight: 65,
    });

    expect(body.userImages).toEqual([{
      url: 'https://example.test/profile.jpg',
      isMain: true,
    }]);

    expect(body.devices).toBeUndefined();
    expect(body.password).toBeUndefined();
    expect(body.phone).toBeUndefined();
    expect(body.metadata).toBeUndefined();
  });
});
