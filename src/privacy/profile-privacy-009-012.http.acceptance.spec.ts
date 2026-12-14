import { INestApplication } from '@nestjs/common';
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

import { UserImageController } from '../user_images/user_images.controller';
import { UserImageService } from '../user_images/user_images.service';
import { AiImageModule } from '../ai-image/ai-image.module';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

// Keep this HTTP test isolated from image-processing dependencies.
jest.mock('../user_images/user_images.service', () => ({
  UserImageService: class UserImageService {},
}));

describe('PROFILE-PRIVACY-009..012 — image HTTP privacy boundaries', () => {
  let app: INestApplication;

  const userImageService: any = {
    getImagesByUserId: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UserImageController],
      providers: [
        {
          provide: UserImageService,
          useValue: userImageService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context) => {
          context.switchToHttp().getRequest().user = { sub: 10 };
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

  it('PROFILE-PRIVACY-009 — image listing passes target and viewer IDs to visibility enforcement', async () => {
    userImageService.getImagesByUserId.mockResolvedValue([]);

    const response = await request(app.getHttpServer())
      .get('/user-image/22')
      .expect(200);

    expect(response.body).toEqual({ images: [] });
    expect(userImageService.getImagesByUserId).toHaveBeenCalledWith(22, 10);
  });

  it('PROFILE-PRIVACY-011 — user-image HTTP response must not expose internal fields', async () => {
    userImageService.getImagesByUserId.mockResolvedValue([
      {
        id: 8,
        url: 'https://example.test/photo.jpg',
        isMain: true,
        filename: 'internal-photo.jpg',
        path: '/private/users/22/photo.jpg',
        approved: false,
        moderationStatus: 'pending',
        faceCount: 1,
      },
    ]);

    const response = await request(app.getHttpServer())
      .get('/user-image/10')
      .expect(200);

    expect(response.body.images).toHaveLength(1);
    expect(response.body.images[0]).not.toHaveProperty('path');
    expect(response.body.images[0]).not.toHaveProperty('filename');
    expect(response.body.images[0]).not.toHaveProperty('moderationStatus');
    expect(response.body.images[0]).not.toHaveProperty('faceCount');
  });

  it('PROFILE-PRIVACY-012 — legacy AI image HTTP controller is not registered', () => {
    const controllers =
      Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, AiImageModule) ?? [];

    expect(controllers).toEqual([]);
  });
});
