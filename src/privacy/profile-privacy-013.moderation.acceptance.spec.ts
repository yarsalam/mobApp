import { describe, expect, it, jest } from '@jest/globals';
jest.mock('../helpers/resizeImage', () => ({
  resizeAndSaveImageHelper: jest.fn(),
}));

import { UserImageService } from '../user_images/user_images.service';

describe('PROFILE-PRIVACY-013 — user image moderation boundary', () => {
  it('returns all of the owner\'s images with review state for management', async () => {
    const fixtures = [
      {
        id: 1,
        url: '/public/approved.jpg',
        filename: 'approved.jpg',
        isMain: true,
        approved: true,
        moderationStatus: 'approved',
        user: { id: 22 },
      },
      {
        id: 2,
        url: '/public/pending.jpg',
        filename: 'pending.jpg',
        isMain: false,
        approved: false,
        moderationStatus: 'pending',
        user: { id: 22 },
      },
      {
        id: 3,
        url: '/public/flagged.jpg',
        filename: 'flagged.jpg',
        isMain: false,
        approved: false,
        moderationStatus: 'flagged',
        user: { id: 22 },
      },
      {
        id: 4,
        url: '/public/rejected.jpg',
        filename: 'rejected.jpg',
        isMain: false,
        approved: false,
        moderationStatus: 'rejected',
        user: { id: 22 },
      },
      {
        id: 5,
        url: '/public/inconsistent-pending.jpg',
        filename: 'inconsistent-pending.jpg',
        isMain: false,
        approved: true,
        moderationStatus: 'pending',
        user: { id: 22 },
      },
      {
        id: 6,
        url: '/public/inconsistent-approved.jpg',
        filename: 'inconsistent-approved.jpg',
        isMain: false,
        approved: false,
        moderationStatus: 'approved',
        user: { id: 22 },
      },
      {
        id: 7,
        url: '/public/other-user.jpg',
        filename: 'other-user.jpg',
        isMain: false,
        approved: true,
        moderationStatus: 'approved',
        user: { id: 99 },
      },
    ];

    const repository: any = {
      find: jest.fn(async (options: any) => {
        const where = options.where;

        return fixtures.filter((image) => {
          if (image.user.id !== where.user.id) return false;

          if (
            where.approved !== undefined &&
            image.approved !== where.approved
          ) return false;

          if (
            where.moderationStatus !== undefined &&
            image.moderationStatus !== where.moderationStatus
          ) return false;

          return true;
        });
      }),
    };

    const userRepository: any = {};
    const aiImageService: any = {};
    const selectedUserRepository: any = {};
    const messageRepository: any = {};
    const blockRepository: any = {};
    const userEventService: any = {};

    const service = new UserImageService(
      repository,
      userRepository,
      selectedUserRepository,
      messageRepository,
      blockRepository,
      aiImageService,
      userEventService,
    );

    const result = await service.getImagesByUserId(22, 22);

    expect(repository.find).toHaveBeenCalledWith({
      where: { user: { id: 22 } },
      order: { created_at: 'DESC' },
    });

    expect(result.map((image) => image.url)).toEqual([
      '/public/approved.jpg',
      '/public/pending.jpg',
      '/public/flagged.jpg',
      '/public/rejected.jpg',
      '/public/inconsistent-pending.jpg',
      '/public/inconsistent-approved.jpg',
    ]);

    expect(result).toHaveLength(6);
    expect(result.every((image) => image.user === undefined)).toBe(true);
  });
});
