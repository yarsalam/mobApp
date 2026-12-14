import { readFileSync } from 'fs';
import { join } from 'path';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import { UserFilterService } from '../users/filter/user-filter.service';
import { UsersController } from '../users/users.controller';
import { UserDiscoveryService } from '../users/discovery/user-discovery.service';
import { UserSimilarityService } from '../users/similarity/user-similarity.service';
import { ProfileVisitorsService } from '../profile-visitors/profile-visitors.service';
import { UserImageController } from '../user_images/user_images.controller';
import { AiImageModule } from '../ai-image/ai-image.module';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { ModerationController } from '../moderation/moderation.controller';
import { AdminApiGuard } from '../admin-api/guards/api-key.guard';

// Isolate controller tests from image-processing dependencies.
jest.mock('../user_images/user_images.service', () => ({
  UserImageService: class UserImageService {},
}));

const privateUser = {
  id: 22,
  nickname: 'privacy-fixture',
  gender: 'women',
  city: 'Tehran',
  phone: '09120000000',
  password: 'HASH_FIXTURE',
  birth_year: '1370',
  metadata: { internal: true },
  trustScore: 91,
  userImages: [{
    id: 8,
    url: 'https://example.test/photo.jpg',
    filename: 'private-photo.jpg',
    path: '/private/users/22/photo.jpg',
    isMain: true,
    moderationStatus: 'pending',
    faceCount: 1,
    smileScore: 0.9,
    approved: false,
  }],
};

function makeQueryBuilder(result: any[]) {
  const qb: any = {
    leftJoinAndSelect: jest.fn(() => qb),
    where: jest.fn(() => qb),
    andWhere: jest.fn(() => qb),
    orderBy: jest.fn(() => qb),
    skip: jest.fn(() => qb),
    take: jest.fn(() => qb),
    getQueryAndParameters: jest.fn(() => ['SELECT fixture', []]),
    getMany: jest.fn(async () => result),
    getCount: jest.fn(async () => result.length),
  };
  return qb;
}

describe('PROFILE-PRIVACY-002..008 — profile data exposure acceptance', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('PROFILE-PRIVACY-002 — all-users controller excludes private User and image fields', async () => {
    const usersService: any = {
      findAllUsersExceptMe: jest.fn(async () => [privateUser]),
    };
    const imageAccess: any = {
      filterVisibleImages: jest.fn(async () => []),
    };
    const controller = new UsersController(usersService, imageAccess);

    const result = await controller.findAllUsersExceptMe({ user: { sub: 10 } });

    expect(result).toHaveLength(1);
    expect(result[0]).not.toHaveProperty('phone');
    expect(result[0]).not.toHaveProperty('password');
    expect(result[0]).not.toHaveProperty('metadata');
    expect(result[0].userImages).toEqual([]);
    expect(imageAccess.filterVisibleImages).toHaveBeenCalledWith(
      privateUser.userImages,
      privateUser.id,
      10,
    );
  });

  it('PROFILE-PRIVACY-003 — Explore and Filter controller responses use allowlists and visible images only', async () => {
    const usersService: any = {
      exploreUsers: jest.fn(async () => [privateUser]),
      filterUsers: jest.fn(async () => [privateUser]),
    };
    const imageAccess: any = {
      filterVisibleImages: jest.fn(async () => []),
    };
    const controller = new UsersController(usersService, imageAccess);
    const req = { user: { sub: 10 } };

    const explored = await controller.exploreUsers(req, 0, 10);
    expect(explored).toHaveLength(1);
    expect(explored[0]).not.toHaveProperty('phone');
    expect(explored[0]).not.toHaveProperty('password');
    expect(explored[0]).not.toHaveProperty('metadata');
    expect(explored[0].userImages).toEqual([]);

    const filtered = await controller.filterUsers({}, req);
    expect(filtered).toHaveLength(1);
    expect(filtered[0]).not.toHaveProperty('phone');
    expect(filtered[0]).not.toHaveProperty('password');
    expect(filtered[0]).not.toHaveProperty('metadata');
    expect(filtered[0]).not.toHaveProperty('userImages');
    expect(filtered[0].avatar).toBe('/images/defaults/avatar-woman.jpg');
    expect(imageAccess.filterVisibleImages).toHaveBeenCalledTimes(2);
  });

  it('PROFILE-PRIVACY-004 — similar-user results must not expose matching features or internal scores', async () => {
    const repo: any = {
      findOne: jest.fn(async () => ({ id: 10, gender: 'men' })),
      find: jest.fn(async () => [privateUser]),
    };
    const relationStatus: any = {
      getEffectiveRelationsBatch: jest.fn(async () => new Map()),
    };
    const featureStore: any = {
      getUserFeatures: jest.fn(async () => null),
    };

    const imageAccess: any = {
      filterVisibleImages: jest.fn(async () => []),
    };

    const service = new UserSimilarityService(
      repo,
      featureStore,
      relationStatus,
      imageAccess,
    );

    const result = await service.findRecentSimilarUsers(10, 5, 30);

    expect(result).toHaveLength(1);
    expect(result[0]).not.toHaveProperty('phone');
    expect(result[0]).not.toHaveProperty('password');
    expect(result[0]).not.toHaveProperty('birth_year');
    expect(result[0]).not.toHaveProperty('aboutme');
    expect(result[0]).not.toHaveProperty('trustScore');
    expect(result[0]).not.toHaveProperty('hobbies_self');
    expect(result[0]).not.toHaveProperty('values_self');
    expect(result[0].avatar).toBeNull();
    expect(result[0]).not.toHaveProperty('userImages');
    expect(imageAccess.filterVisibleImages).toHaveBeenCalledWith(
      privateUser.userImages,
      privateUser.id,
      10,
    );
  });

  it('PROFILE-PRIVACY-005 — visitor responses must not expose full UserImage entities', async () => {
    const visitor = {
      visitorId: 22,
      visitedAt: new Date('2026-12-01T10:00:00Z'),
      visitCount: 2,
      isMutual: false,
      readAt: null,
      visitor: {
        id: 22,
        nickname: 'visitor-fixture',
        gender: 'women',
        userImages: [{
          ...privateUser.userImages[0],
          approved: true,
          moderationStatus: 'approved',
          visibility: 'public',
        }],
      },
    };

    const visitorRepo: any = {
      find: jest.fn(async () => [visitor]),
    };
    const userRepo: any = {};
    const userEventService: any = {};
    const redis: any = {};
    const relationStatus: any = {
      getEffectiveRelationsBatch: jest.fn(async () => new Map()),
    };
    const eventEmitter: any = {};
    const imageAccess: any = {
      filterVisibleImages: jest.fn(async (images: any[]) => images),
    };

    const service = new ProfileVisitorsService(
      visitorRepo,
      userRepo,
      userEventService,
      redis,
      relationStatus,
      eventEmitter,
      imageAccess,
    );

    const result = await service.getProfileVisitors(10);

    expect(result).toHaveLength(1);
    expect(imageAccess.filterVisibleImages).toHaveBeenCalledWith(
      visitor.visitor.userImages,
      22,
      10,
    );
    const visitorResult = result[0] as any;
    expect(visitorResult.visitor).toBeTruthy();
    expect(visitorResult.visitor.userImages).toBeDefined();
    expect(visitorResult.visitor.userImages).toHaveLength(1);

    const image = visitorResult.visitor.userImages[0];
    expect(image).toHaveProperty('url');
    expect(image).not.toHaveProperty('path');
    expect(image).not.toHaveProperty('filename');
    expect(image).not.toHaveProperty('moderationStatus');
    expect(image).not.toHaveProperty('faceCount');
  });

  it('PROFILE-PRIVACY-006 — user-image response must expose only public image fields', async () => {
    const imageService: any = {
      getImagesByUserId: jest.fn(async () => [{
        id: 8,
        url: 'https://example.test/photo.jpg',
        isMain: true,
        filename: 'private-photo.jpg',
      }]),
    };

    const controller = new UserImageController(imageService);
    const response = await controller.getUserImages(22, {
      user: { sub: 10 },
    });

    expect(response.images).toHaveLength(1);
    expect(Object.keys(response.images[0]).sort()).toEqual(
      ['isMain', 'url'].sort(),
    );
  });

  it('PROFILE-PRIVACY-007 — legacy AI image HTTP controller is not registered', () => {
    const controllers =
      Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, AiImageModule) ?? [];

    expect(controllers).toEqual([]);
  });

  it('PROFILE-PRIVACY-008 — static root configuration and moderation admin guards must be explicit', () => {
    const appModule = readFileSync(
      join(process.cwd(), 'src/app.module.ts'),
      'utf8',
    );

    // Record the currently configured static exposure boundary.
    expect(appModule).toMatch(/ServeStaticModule\.forRoot/);
    expect(appModule).toMatch(/rootPath:\s*['"]\/app\/public['"]/);
    expect(appModule).toMatch(/serveRoot:\s*['"]\/['"]/);

    const prototype = ModerationController.prototype;
    const guardedMethods = [
      'getUserRisk',
      'getDailyStats',
      'getHighRiskUsers',
      'unblockUser',
      'exportReports',
    ];

    for (const method of guardedMethods) {
      const guards = Reflect.getMetadata('__guards__', prototype[method]) || [];
      expect(guards).toContain(AdminApiGuard);
    }
  });
});
