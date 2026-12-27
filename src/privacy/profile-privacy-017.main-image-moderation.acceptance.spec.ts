import { describe, expect, it, jest } from '@jest/globals';
jest.mock('../helpers/resizeImage', () => ({
  resizeAndSaveImageHelper: jest.fn(),
}));

jest.mock('src/helpers/resizeImage', () => ({
  resizeAndSaveImageHelper: jest.fn(),
}));

import { UserImageService } from '../user_images/user_images.service';

function setup(image: any) {
  const repo: any = {
    findOne: jest.fn(async (options: any) => {
      if (!image) return null;

      const candidate = {
        aiAnalysisStatus: 'completed',
        aiSafetyStatus: 'clear',
        ...image,
        user: image.user ?? { id: 22 },
      };
      const where = options?.where ?? {};
      return Object.entries(where).every(([key, value]) => {
        if (key === 'user' && value && typeof value === 'object') {
          return candidate.user?.id === (value as any).id;
        }
        return candidate[key] === value;
      }) ? candidate : null;
    }),
    update: jest.fn(async () => undefined),
    save: jest.fn(async (value: any) => value),
  };

  repo.manager = {
    transaction: jest.fn(async (callback: any) =>
      callback({ getRepository: () => repo }),
    ),
  };

  const userRepo: any = {};
  const selectedUserRepo: any = {};
  const messageRepo: any = {};
  const blockRepo: any = {};
  const aiImageService: any = {};
  const userEventService: any = {
    log: jest.fn(async () => undefined),
  };

  const service = new UserImageService(
    repo,
    userRepo,
    selectedUserRepo,
    messageRepo,
    blockRepo,
    aiImageService,
    userEventService,
  );

  return { service, repo, userEventService };
}

describe('PROFILE-PRIVACY-017 — Main image moderation', () => {
  it.each([
    ['pending', false],
    ['flagged', false],
    ['rejected', false],
    ['pending', true],
    ['approved', false],
  ])(
    'must reject main-image selection when status=%s and approved=%s',
    async (moderationStatus, approved) => {
      const { service, repo } = setup({
        id: 22,
        url: '/user-image/file/22/800/test.webp',
        isMain: false,
        moderationStatus,
        approved,
      });

      await expect(
        service.setMainImage(22, 22),
      ).rejects.toBeDefined();

      expect(repo.update).not.toHaveBeenCalled();
    },
  );

  it('allows main-image selection only when moderation and AI safety approve it', async () => {
    const { service, repo, userEventService } = setup({
      id: 22,
      url: '/user-image/file/22/800/approved.webp',
      isMain: false,
      approved: true,
      moderationStatus: 'approved',
    });

    await expect(
      service.setMainImage(22, 22),
    ).resolves.toEqual({
      message: 'Image has been set as the main image',
    });

    expect(repo.update).toHaveBeenNthCalledWith(
      1,
      { user: { id: 22 }, isMain: true },
      { isMain: false },
    );

    expect(repo.update).toHaveBeenCalledTimes(1);
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 22,
        isMain: true,
        approved: true,
        moderationStatus: 'approved',
      }),
    );

    expect(userEventService.log).toHaveBeenCalledTimes(1);
  });

  it('does not update any image when the requested image does not exist', async () => {
    const { service, repo } = setup(null);

    await expect(
      service.setMainImage(22, 999),
    ).rejects.toThrow('Approved image not found');

    expect(repo.update).not.toHaveBeenCalled();
  });
});
