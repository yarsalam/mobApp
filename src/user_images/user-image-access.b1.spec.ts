jest.mock('src/helpers/resizeImage', () => ({ resizeAndSaveImageHelper: jest.fn() }));
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { NotFoundException } from '@nestjs/common';
import { UserImageService } from './user_images.service';
import { ImageVisibility } from './enums/image-visibility.enum';
import { getPrivateUserImagePath } from './image-storage';

describe('Image visibility B1 — protected image access', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function setup(
    visibility: ImageVisibility,
    options: {
      approved?: boolean;
      moderationStatus?: string;
      blocked?: boolean;
      selected?: boolean;
      messageCounts?: number[];
      aiAnalysisStatus?: 'pending' | 'processing' | 'completed' | 'failed';
      aiSafetyStatus?: 'unknown' | 'clear' | 'flagged' | 'unavailable';
    } = {},
  ) {
    const image: any = {
      id: 501,
      filename: 'photo.webp',
      path: '/private/user-images/10/800/photo.webp',
      url: '/user-image/file/10/800/photo.webp',
      isMain: true,
      user: { id: 10 },
      approved: options.approved ?? true,
      moderationStatus: options.moderationStatus ?? 'approved',
      aiAnalysisStatus: options.aiAnalysisStatus ?? 'completed',
      aiSafetyStatus: options.aiSafetyStatus ?? 'clear',
      aiQualityScore: null,
      aiAnalyzedAt: null,
      visibility,
    };

    const imageRepository: any = {
      findOne: jest.fn(async () => image),
      find: jest.fn(async () => [image]),
    };

    const selectedRepository: any = {
      findOne: jest.fn(async () =>
        options.selected ? { id: 1 } : null,
      ),
    };

    const messageCounts = [...(options.messageCounts ?? [])];
    const messageRepository: any = {
      count: jest.fn(async () => messageCounts.shift() ?? 0),
    };

    const blockRepository: any = {
      findOne: jest.fn(async () =>
        options.blocked ? { id: 1 } : null,
      ),
    };

    const userRepository: any = {};
    const aiImageService: any = {};
    const userEventService: any = {};

    const service = new UserImageService(
      imageRepository,
      userRepository,
      selectedRepository,
      messageRepository,
      blockRepository,
      aiImageService,
      userEventService,
    );

    return {
      service,
      imageRepository,
      selectedRepository,
      messageRepository,
      blockRepository,
    };
  }

  function mockFileExists() {
    const filePath = getPrivateUserImagePath(10, '800', 'photo.webp');
    const directory = path.dirname(filePath);

    if (fs.existsSync(filePath)) {
      throw new Error(
        `STOP: refusing to overwrite an existing file: ${filePath}`,
      );
    }

    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(filePath, 'b1-test-image');

    return () => {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    };
  }

  it('allows the owner to access their own pending private upload', async () => {
    const { service, blockRepository } = setup(ImageVisibility.PRIVATE, {
      approved: false,
      moderationStatus: 'pending',
      aiAnalysisStatus: 'pending',
      aiSafetyStatus: 'unknown',
    });
    const cleanup = mockFileExists();

    const result = await service.getAuthorizedImagePath(
      10,
      '800',
      'photo.webp',
      10,
    );

    expect(result).toContain('/private/user-images/10/800/photo.webp');
    expect(blockRepository.findOne).not.toHaveBeenCalled();
    cleanup();
  });

  it('allows another authenticated user to access an approved public image', async () => {
    const { service, blockRepository } = setup(ImageVisibility.PUBLIC);
    const cleanup = mockFileExists();

    await expect(
      service.getAuthorizedImagePath(10, '800', 'photo.webp', 20),
    ).resolves.toContain('/private/user-images/10/800/photo.webp');

    expect(blockRepository.findOne).toHaveBeenCalledTimes(1);
    cleanup();
  });

  it('denies private images to non-owners', async () => {
    const { service } = setup(ImageVisibility.PRIVATE);

    await expect(
      service.getAuthorizedImagePath(10, '800', 'photo.webp', 20),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('allows only explicitly selected users for selected_users visibility', async () => {
    const allowed = setup(ImageVisibility.SELECTED_USERS, {
      selected: true,
    });
    const cleanup = mockFileExists();

    await expect(
      allowed.service.getAuthorizedImagePath(10, '800', 'photo.webp', 20),
    ).resolves.toContain('/private/user-images/10/800/photo.webp');
    cleanup();

    const denied = setup(ImageVisibility.SELECTED_USERS, {
      selected: false,
    });

    await expect(
      denied.service.getAuthorizedImagePath(10, '800', 'photo.webp', 20),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('requires approved persisted messages in both directions for chat_contacts', async () => {
    const allowed = setup(ImageVisibility.CHAT_CONTACTS, {
      messageCounts: [1, 1],
    });
    const cleanup = mockFileExists();

    await expect(
      allowed.service.getAuthorizedImagePath(10, '800', 'photo.webp', 20),
    ).resolves.toContain('/private/user-images/10/800/photo.webp');

    expect(allowed.messageRepository.count).toHaveBeenCalledTimes(2);
    cleanup();

    const denied = setup(ImageVisibility.CHAT_CONTACTS, {
      messageCounts: [1, 0],
    });

    await expect(
      denied.service.getAuthorizedImagePath(10, '800', 'photo.webp', 20),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('denies access when either user has blocked the other', async () => {
    const { service, blockRepository } = setup(ImageVisibility.PUBLIC, {
      blocked: true,
    });

    await expect(
      service.getAuthorizedImagePath(10, '800', 'photo.webp', 20),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(blockRepository.findOne).toHaveBeenCalledWith({
      where: [
        { user: { id: 10 }, targetUser: { id: 20 } },
        { user: { id: 20 }, targetUser: { id: 10 } },
      ],
    });
  });

  it('denies pending or rejected images regardless of visibility', async () => {
    const pending = setup(ImageVisibility.PUBLIC, {
      approved: false,
      moderationStatus: 'pending',
    });

    await expect(
      pending.service.getAuthorizedImagePath(10, '800', 'photo.webp', 20),
    ).rejects.toBeInstanceOf(NotFoundException);

    const rejected = setup(ImageVisibility.PUBLIC, {
      approved: false,
      moderationStatus: 'rejected',
    });

    await expect(
      rejected.service.getAuthorizedImagePath(10, '800', 'photo.webp', 20),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('denies visitor access until AI analysis is complete and safe or explicitly overridden', async () => {
    const pending = setup(ImageVisibility.PUBLIC, {
      aiAnalysisStatus: 'pending',
      aiSafetyStatus: 'unknown',
    });

    await expect(
      pending.service.getAuthorizedImagePath(10, '800', 'photo.webp', 20),
    ).rejects.toBeInstanceOf(NotFoundException);

    const flagged = setup(ImageVisibility.PUBLIC, {
      approved: false,
      moderationStatus: 'flagged',
      aiAnalysisStatus: 'completed',
      aiSafetyStatus: 'flagged',
    });

    await expect(
      flagged.service.getAuthorizedImagePath(10, '800', 'photo.webp', 20),
    ).rejects.toBeInstanceOf(NotFoundException);

    const adminOverridden = setup(ImageVisibility.PUBLIC, {
      approved: true,
      moderationStatus: 'approved',
      aiAnalysisStatus: 'completed',
      aiSafetyStatus: 'flagged',
    });
    const cleanup = mockFileExists();

    await expect(
      adminOverridden.service.getAuthorizedImagePath(10, '800', 'photo.webp', 20),
    ).resolves.toContain('/private/user-images/10/800/photo.webp');
    cleanup();
  });

  it('rejects invalid size and path-like filenames', async () => {
    const { service } = setup(ImageVisibility.PUBLIC);

    await expect(
      service.getAuthorizedImagePath(10, '1600', 'photo.webp', 20),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      service.getAuthorizedImagePath(10, '800', '../photo.webp', 20),
    ).rejects.toBeInstanceOf(NotFoundException);
  });


  it('returns management metadata to the owner, including pending images, without private relations', async () => {
    const { service, imageRepository } = setup(ImageVisibility.PRIVATE, {
      approved: false,
      moderationStatus: 'pending',
      aiAnalysisStatus: 'pending',
      aiSafetyStatus: 'unknown',
    });

    const result = await service.getImagesByUserId(10, 10);

    expect(imageRepository.find).toHaveBeenCalledWith({
      where: { user: { id: 10 } },
      order: { created_at: 'DESC' },
    });

    expect(result).toEqual([
      {
        id: 501,
        filename: 'photo.webp',
        url: '/user-image/file/10/800/photo.webp',
        isMain: true,
        visibility: ImageVisibility.PRIVATE,
        approved: false,
        moderationStatus: 'pending',
        aiAnalysisStatus: 'pending',
        aiSafetyStatus: 'unknown',
        aiQualityScore: null,
        aiAnalyzedAt: null,
      },
    ]);

    expect(result[0]).not.toHaveProperty('path');
    expect(result[0]).not.toHaveProperty('user');
    expect(result[0]).not.toHaveProperty('selectedUsers');
  });

  it('returns only authorized public image fields to a visitor', async () => {
    const { service, imageRepository } = setup(ImageVisibility.PUBLIC);

    const result = await service.getImagesByUserId(10, 20);

    expect(imageRepository.find).toHaveBeenCalledWith({
      where: {
        user: { id: 10 },
        approved: true,
        moderationStatus: 'approved',
      },
      order: { created_at: 'DESC' },
    });

    expect(result).toEqual([
      {
        url: '/user-image/file/10/800/photo.webp',
        isMain: true,
      },
    ]);

    expect(result[0]).not.toHaveProperty('id');
    expect(result[0]).not.toHaveProperty('filename');
    expect(result[0]).not.toHaveProperty('visibility');
    expect(result[0]).not.toHaveProperty('path');
    expect(result[0]).not.toHaveProperty('user');
  });

  it('does not return pending images to visitors, even if visibility is public', async () => {
    const { service } = setup(ImageVisibility.PUBLIC, {
      approved: false,
      moderationStatus: 'pending',
    });

    await expect(service.getImagesByUserId(10, 20)).resolves.toEqual([]);
  });

});
