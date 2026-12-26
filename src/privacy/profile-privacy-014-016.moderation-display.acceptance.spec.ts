import { describe, expect, it, jest } from '@jest/globals';

import { UserFilterService } from '../users/filter/user-filter.service';
import { UserDiscoveryService } from '../users/discovery/user-discovery.service';
import { UserImageAccessService } from '../user_images/access/user-image-access.service';
import { ImageVisibility } from '../user_images/enums/image-visibility.enum';

function makeQueryBuilder(result: any[] = []) {
  const qb: any = {
    leftJoinAndSelect: jest.fn(() => qb),
    where: jest.fn(() => qb),
    andWhere: jest.fn(() => qb),
    orderBy: jest.fn(() => qb),
    skip: jest.fn(() => qb),
    take: jest.fn(() => qb),
    limit: jest.fn(() => qb),
    getQueryAndParameters: jest.fn(() => ['SELECT fixture', []]),
    getMany: jest.fn(async () => result),
  };

  return qb;
}

describe('PROFILE-PRIVACY-014..016 — moderation and image visibility', () => {
  it('014 — Filter query joins only images approved by moderation and AI safety', async () => {
    const qb = makeQueryBuilder([]);
    const repo: any = {
      findOne: jest.fn(async () => ({
        id: 10,
        gender: 'men',
        status: 'active',
        isCompleted: true,
      })),
      createQueryBuilder: jest.fn(() => qb),
    };

    const service = new UserFilterService(repo);
    await service.filterUsers({}, 10, 0, 10);

    expect(qb.leftJoinAndSelect).toHaveBeenCalledWith(
      'user.userImages',
      'mainImage',
      expect.stringContaining('mainImage.approved = :approved'),
      expect.objectContaining({
        approved: true,
        moderationStatus: 'approved',
        aiAnalysisStatus: 'completed',
        aiSafetyStatuses: ['clear', 'flagged'],
      }),
    );
    expect(qb.leftJoinAndSelect.mock.calls[0][2]).toContain(
      'mainImage.moderationStatus = :moderationStatus',
    );
    expect(qb.leftJoinAndSelect.mock.calls[0][2]).toContain(
      'mainImage.aiAnalysisStatus = :aiAnalysisStatus',
    );
    expect(qb.leftJoinAndSelect.mock.calls[0][2]).toContain(
      'mainImage.aiSafetyStatus IN (:...aiSafetyStatuses)',
    );
  });

  it('findAllUsersExceptMe only joins public images with completed AI safety', async () => {
    const qb = makeQueryBuilder([]);
    const repo: any = {
      createQueryBuilder: jest.fn(() => qb),
    };

    const service = new UserFilterService(repo);
    await service.findAllUsersExceptMe(10);

    expect(qb.leftJoinAndSelect).toHaveBeenCalledWith(
      'user.userImages',
      'images',
      expect.stringContaining('images.aiAnalysisStatus = :aiAnalysisStatus'),
      expect.objectContaining({
        visibility: 'public',
        approved: true,
        moderationStatus: 'approved',
        aiAnalysisStatus: 'completed',
        aiSafetyStatuses: ['clear', 'flagged'],
      }),
    );
  });

  it('015 — Explore query joins only images approved by moderation and AI safety', async () => {
    const qb = makeQueryBuilder([]);
    const repo: any = {
      createQueryBuilder: jest.fn(() => qb),
      findOne: jest.fn(async () => ({
        id: 10,
        gender: 'men',
        status: 'active',
        isCompleted: true,
      })),
    };

    const service = new UserDiscoveryService(repo);
    await service.exploreUsers(10, 0, 10);

    expect(qb.leftJoinAndSelect).toHaveBeenCalledWith(
      'user.userImages',
      'images',
      expect.stringContaining('images.approved = :approved'),
      expect.objectContaining({
        approved: true,
        moderationStatus: 'approved',
        aiAnalysisStatus: 'completed',
        aiSafetyStatuses: ['clear', 'flagged'],
      }),
    );
    expect(qb.leftJoinAndSelect.mock.calls[0][2]).toContain(
      'images.moderationStatus = :moderationStatus',
    );
    expect(qb.leftJoinAndSelect.mock.calls[0][2]).toContain(
      'images.aiAnalysisStatus = :aiAnalysisStatus',
    );
    expect(qb.leftJoinAndSelect.mock.calls[0][2]).toContain(
      'images.aiSafetyStatus IN (:...aiSafetyStatuses)',
    );
  });

  it.each([
    ['pending', false],
    ['flagged', false],
    ['rejected', false],
    ['pending', true],
    ['approved', false],
  ])(
    '016 — denies moderationStatus=%s and approved=%s regardless of public visibility',
    async (moderationStatus, approved) => {
      const selectedRepo: any = { findOne: jest.fn(async () => null) };
      const messageRepo: any = { count: jest.fn(async () => 0) };
      const blockRepo: any = { findOne: jest.fn(async () => null) };

      const access = new UserImageAccessService(
        {} as any,
        selectedRepo,
        messageRepo,
        blockRepo,
      );

      await expect(
        access.canViewImage(
          {
            id: 100,
            visibility: ImageVisibility.PUBLIC,
            approved,
            moderationStatus,
          } as any,
          10,
          20,
        ),
      ).resolves.toBe(false);

      expect(blockRepo.findOne).not.toHaveBeenCalled();
    },
  );

  it('016 — an approved public image is visible to an unblocked viewer', async () => {
    const access = new UserImageAccessService(
      {} as any,
      { findOne: jest.fn(async () => null) } as any,
      { count: jest.fn(async () => 0) } as any,
      { findOne: jest.fn(async () => null) } as any,
    );

    await expect(
      access.canViewImage(
        {
          id: 101,
          visibility: ImageVisibility.PUBLIC,
          approved: true,
          moderationStatus: 'approved',
          aiAnalysisStatus: 'completed',
          aiSafetyStatus: 'clear',
        } as any,
        10,
        20,
      ),
    ).resolves.toBe(true);
  });

  it('016 — an approved private image is not exposed to another user', async () => {
    const access = new UserImageAccessService(
      {} as any,
      { findOne: jest.fn(async () => null) } as any,
      { count: jest.fn(async () => 0) } as any,
      { findOne: jest.fn(async () => null) } as any,
    );

    await expect(
      access.canViewImage(
        {
          id: 102,
          visibility: ImageVisibility.PRIVATE,
          approved: true,
          moderationStatus: 'approved',
          aiAnalysisStatus: 'completed',
          aiSafetyStatus: 'clear',
        } as any,
        10,
        20,
      ),
    ).resolves.toBe(false);
  });
});
