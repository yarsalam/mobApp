import { beforeEach, describe, expect, it, jest } from "@jest/globals";
jest.mock('src/helpers/resizeImage', () => ({
  resizeAndSaveImageHelper: jest.fn(),
}));

jest.mock('fs', () => ({
  ...jest.requireActual<typeof import('fs')>('fs'),
  existsSync: jest.fn(() => false),
  unlinkSync: jest.fn(),
}));

import * as fs from 'fs';
import { UserImageService } from '../user_images/user_images.service';
import { resizeAndSaveImageHelper } from 'src/helpers/resizeImage';

const resizeMock = resizeAndSaveImageHelper as any;

describe('PROFILE-PRIVACY-021..023 — image creation and replacement moderation', () => {
  let service: UserImageService;
  let imageRepo: any;
  let userRepo: any;
  let aiImageService: any;
  let userEventService: any;

  const user = { id: 22 };

  beforeEach(() => {
    jest.clearAllMocks();

    imageRepo = {
      findOne: jest.fn(async (options: any) => {
        const where = options?.where ?? {};
        const candidate = where.filename === 'old-main.jpg'
          ? { id: 300, filename: 'old-main.jpg', isMain: true, user: { id: 22 } }
          : {
              id: 301,
              filename: 'pending-replacement.jpg',
              approved: false,
              moderationStatus: 'pending',
                      user: { id: 22 },
            };

        return Object.entries(where).every(([key, value]) => {
          if (key === 'user' && value && typeof value === 'object') {
            return candidate.user?.id === (value as any).id;
          }
          return candidate[key] === value;
        }) ? candidate : null;
      }),
      update: (jest.fn() as any).mockResolvedValue({ affected: 1 }),
      create: jest.fn((value: any) => ({ id: 301, ...value })),
      save: jest.fn(async (value) => value),
      delete: (jest.fn() as any).mockResolvedValue({ affected: 1 }),
    };

    userRepo = {
      findOne: (jest.fn() as any).mockResolvedValue(user),
    };

    imageRepo.manager = {
      transaction: jest.fn(async (callback: any) =>
        callback({ getRepository: () => imageRepo }),
      ),
    };

    aiImageService = {
      upload: (jest.fn() as any).mockResolvedValue(undefined),
    };

    userEventService = {
      log: (jest.fn() as any).mockResolvedValue(undefined),
    };

    service = new UserImageService(
      imageRepo,
      userRepo,
      {} as any,
      {} as any,
      {} as any,
      aiImageService,
      userEventService,
    );
  });

  it('021 — new uploads are explicitly pending, unapproved and non-main', async () => {
    resizeMock.mockResolvedValue({
      filename: 'new-pending.jpg',
      path: '/private/new-pending.jpg',
      url: '/user-image/file/22/800/new-pending.jpg',
      approved: false,
      user_id: 22,
    });

    await service.createUserImage({} as any, 22);

    expect(imageRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        filename: 'new-pending.jpg',
        approved: false,
        moderationStatus: 'pending',
          user,
      }),
    );

    const createPayload = imageRepo.create.mock.calls[0][0];
    expect(createPayload).toHaveProperty('moderationStatus', 'pending');
    expect(createPayload).toHaveProperty('isMain', false);
    expect(createPayload).toHaveProperty('visibility', 'private');
    expect(imageRepo.save).toHaveBeenCalledTimes(1);
  });

  it('022 — pending upload cannot become main or demote the current main image', async () => {
    resizeMock.mockResolvedValue({
      filename: 'pending-main.jpg',
      path: '/private/pending-main.jpg',
      url: '/user-image/file/22/800/pending-main.jpg',
      approved: false,
      user_id: 22,
    });

    await service.createUserImage({} as any, 22);

    expect(imageRepo.update).not.toHaveBeenCalled();

    expect(imageRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        approved: false,
        moderationStatus: 'pending',
        isMain: false,
        visibility: 'private',
        filename: 'pending-main.jpg',
      }),
    );

    expect(imageRepo.save).toHaveBeenCalledTimes(1);
  });

  it('023 — pending replacement is rejected before the old main image is changed', async () => {
    await expect(
      service.deleteMainImageAndSetNew(22, 'old-main.jpg', 301),
    ).rejects.toThrow('تصویر جایگزین تأییدشده پیدا نشد');

    expect(imageRepo.manager.transaction).toHaveBeenCalledTimes(1);
    expect(imageRepo.findOne).toHaveBeenCalledTimes(2);
    expect(imageRepo.save).not.toHaveBeenCalled();
    expect(imageRepo.update).not.toHaveBeenCalled();
    expect(imageRepo.delete).not.toHaveBeenCalled();
    expect(fs.existsSync).not.toHaveBeenCalled();
    expect(fs.unlinkSync).not.toHaveBeenCalled();
  });
});
