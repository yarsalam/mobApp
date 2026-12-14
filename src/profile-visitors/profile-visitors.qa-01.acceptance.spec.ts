import { describe, expect, it, jest } from '@jest/globals';
import { ProfileVisitorsService } from './profile-visitors.service';
import { ProfileVisitorsController } from './profile-visitors.controller';

describe('QA-01 Profile Visitors acceptance gaps', () => {
  const makeService = (overrides: Record<string, any> = {}) => {
    const visitorRepo: any = {
      findOne: jest.fn(),
      find: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
      create: jest.fn((value) => value),
      ...overrides.visitorRepo,
    };

    const userRepo: any = {
      findOne: jest.fn(),
      ...overrides.userRepo,
    };

    const userEventService: any = {
      log: jest.fn(),
      ...overrides.userEventService,
    };

    const redis: any = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
      ...overrides.redis,
    };

    const relationStatus: any = {
      getEffectiveRelationsBatch: jest.fn(),
      ...overrides.relationStatus,
    };

    const eventEmitter: any = {
      emit: jest.fn(),
      ...overrides.eventEmitter,
    };

    const imageAccess: any = {
      filterVisibleImages: jest.fn(async (images) => images),
      ...overrides.imageAccess,
    };

    return {
      service: new ProfileVisitorsService(
        visitorRepo,
        userRepo,
        userEventService,
        redis,
        relationStatus,
        eventEmitter,
        imageAccess,
      ),
      visitorRepo,
      userRepo,
      userEventService,
      redis,
      relationStatus,
      eventEmitter,
      imageAccess,
    };
  };

  it('does not expose a visitor blocked by the profile owner', async () => {
    const visitor = {
      visitorId: 22,
      profileId: 10,
      visitedAt: new Date(),
      readAt: null,
      visitor: { id: 22, userImages: [] },
    };

    const { service, relationStatus } = makeService({
      visitorRepo: {
        find: jest.fn(async () => [visitor]),
      },
      relationStatus: {
        getEffectiveRelationsBatch: jest.fn(async () =>
          new Map([[22, { isBlocked: true }]]),
        ),
      },
    });

    await expect(service.getProfileVisitors(10)).resolves.toEqual([]);
    expect(relationStatus.getEffectiveRelationsBatch)
      .toHaveBeenCalledWith(10, [22]);
  });

  it('fails closed when relation authorization lookup fails', async () => {
    const visitor = {
      visitorId: 22,
      profileId: 10,
      visitedAt: new Date(),
      readAt: null,
      visitor: { id: 22, userImages: [] },
    };

    const { service } = makeService({
      visitorRepo: {
        find: jest.fn(async () => [visitor]),
      },
      relationStatus: {
        getEffectiveRelationsBatch: jest.fn(async () => {
          throw new Error('relation service unavailable');
        }),
      },
    });

    await expect(service.getProfileVisitors(10)).resolves.toEqual([]);
  });

  it('updates read state only for the exact owner and visitor pair', async () => {
    const { service, visitorRepo } = makeService();

    await service.markAsRead(10, 22);

    expect(visitorRepo.update).toHaveBeenCalledTimes(1);
    expect(visitorRepo.update).toHaveBeenCalledWith(
      { profileId: 10, visitorId: 22 },
      expect.objectContaining({ readAt: expect.any(Date) }),
    );
  });

  it('uses the authenticated profile owner for mark-as-read', async () => {
    const markAsRead = jest.fn(async () => undefined);
    const controller = new ProfileVisitorsController({
      markAsRead,
    } as any);

    await controller.markAsRead(
      { user: { sub: 10 } },
      22,
    );

    expect(markAsRead).toHaveBeenCalledWith(10, 22);
  });

  it('updates an existing visitor record instead of creating a duplicate', async () => {
    const existing = {
      visitorId: 22,
      profileId: 10,
      visitCount: 2,
      viewDuration: 15,
      visitedAt: new Date('2026-12-01T10:00:00Z'),
      metadata: { source: 'profile' },
    };

    const { service, visitorRepo, userRepo } = makeService({
      userRepo: {
        findOne: jest.fn(async () => ({ id: 22, status: 'active' })),
      },
      visitorRepo: {
        findOne: jest.fn(async () => existing),
        save: jest.fn().mockImplementation(async (value) => value),
      },
    });

    const result = await service.createVisitor(22, 10, {
      duration: 5,
      deviceType: 'mobile',
    });

    expect(result).toBe(existing);
    expect(existing.visitCount).toBe(3);
    expect(existing.viewDuration).toBe(20);
    expect(existing.metadata).toEqual({
      source: 'profile',
      duration: 5,
      deviceType: 'mobile',
    });
    expect(visitorRepo.save).toHaveBeenCalledTimes(1);
    expect(userRepo.findOne).toHaveBeenCalledTimes(2);
  });
});
