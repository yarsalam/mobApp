import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AdminImageModerationService } from './admin-image-moderation.service';
import { UserImage } from '../../user_images/entities/user_image.entity';
import { UserImageModerationAudit } from '../entities/user-image-moderation-audit.entity';

describe('AdminImageModerationService', () => {
  let service: AdminImageModerationService;

  type AsyncMock = jest.Mock<(...args: any[]) => Promise<any>>;
  type SyncMock = jest.Mock<(...args: any[]) => any>;

  type MockManager = {
    getRepository: SyncMock;
  };

  let imageRepo: {
    find: AsyncMock;
    findOne: AsyncMock;
    save: AsyncMock;
  };

  let auditRepo: {
    create: SyncMock;
    save: AsyncMock;
  };

  let manager: MockManager;

  let dataSource: {
    transaction: jest.Mock<
      (callback: (manager: MockManager) => Promise<any>) => Promise<any>
    >;
  };
  let aiImageService: { upload: AsyncMock };

  const image = {
    id: 21,
    filename: 'test-image.webp',
    path: '/private/internal/path.webp',
    url: '/user-image/file/10/800/test-image.webp',
    visibility: 'private',
    approved: false,
    moderationStatus: 'pending',
    aiAnalysisStatus: 'completed',
    aiSafetyStatus: 'clear',
    aiAnalysisResult: null,
    aiQualityScore: 87,
    isMain: false,
    created_at: new Date('2026-12-01T10:00:00Z'),
    updated_at: new Date('2026-12-01T10:00:00Z'),
    user: { id: 10 },
  } as unknown as UserImage;

  beforeEach(() => {
    imageRepo = {
      find: jest.fn(),
      findOne: jest.fn(),
      save: jest.fn(),
    };

    auditRepo = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value: any): Promise<any> => value),
    };

    manager = {
      getRepository: jest.fn((entity) => {
        if (entity === UserImage) return imageRepo;
        if (entity === UserImageModerationAudit) return auditRepo;
        throw new Error('Unexpected repository');
      }),
    };

    dataSource = {
      transaction: jest.fn(
        async (callback: (manager: MockManager) => Promise<any>) =>
          callback(manager),
      ),
    };

    aiImageService = { upload: jest.fn(async () => ({ id: 99 })) };
    service = new AdminImageModerationService(
      dataSource as any,
      imageRepo as any,
      aiImageService as any,
    );
  });

  it('returns safe metadata without filesystem path or URL', async () => {
    imageRepo.find.mockResolvedValue([image]);

    const result = await service.listUserImages(10);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: 21,
      ownerUserId: 10,
      filename: 'test-image.webp',
      visibility: 'private',
      approved: false,
      moderationStatus: 'pending',
    });

    expect(result[0]).not.toHaveProperty('path');
    expect(result[0]).not.toHaveProperty('url');
    expect(result[0]).not.toHaveProperty('user');
    expect(result[0]).not.toHaveProperty('selectedUsers');
  });

  it('rejects invalid owner IDs when listing images', async () => {
    await expect(service.listUserImages(0)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(imageRepo.find).not.toHaveBeenCalled();
  });

  it('requeues image analysis and audits the verified Admin actor', async () => {
    const target = { ...image };
    imageRepo.findOne.mockResolvedValue(target);
    imageRepo.save.mockImplementation(async (value) => value);
    aiImageService.upload.mockResolvedValue({ id: 99 } as any);

    const result = await service.requeue(21, 10, 7);

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(target.aiAnalysisStatus).toBe('pending');
    expect(target.aiSafetyStatus).toBe('unknown');
    expect(target.approved).toBe(false);
    expect(target.moderationStatus).toBe('pending');
    expect(auditRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        imageId: '21',
        ownerUserId: '10',
        adminId: '7',
        action: 'requeued',
        newStatus: 'pending',
      }),
    );
    expect(aiImageService.upload).toHaveBeenCalledWith({
      userId: 10,
      userImageId: 21,
      path: image.path,
      filename: image.filename,
      url: image.url,
    });
    expect(result).toMatchObject({
      success: true,
      imageId: 21,
      ownerUserId: 10,
      aiAnalysisStatus: 'pending',
    });
  });

  it('approves an image and preserves its visibility in one transaction', async () => {
    const target = { ...image };

    imageRepo.findOne.mockResolvedValue(target);
    imageRepo.save.mockImplementation(async (value) => value);

    const result = await service.approve(21, 10, 7);

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(target.approved).toBe(true);
    expect(target.moderationStatus).toBe('approved');
    expect(target.visibility).toBe('private');

    expect(auditRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        imageId: '21',
        ownerUserId: '10',
        adminId: '7',
        action: 'approved',
        previousStatus: 'pending',
        newStatus: 'approved',
        reason: null,
      }),
    );

    expect(result).toMatchObject({
      success: true,
      imageId: 21,
      ownerUserId: 10,
      approved: true,
      moderationStatus: 'approved',
    });
  });

  it('requires an explicit reason to approve an AI-flagged image', async () => {
    const target = {
      ...image,
      aiAnalysisStatus: 'completed',
      aiSafetyStatus: 'flagged',
    };
    imageRepo.findOne.mockResolvedValue(target);

    await expect(service.approve(21, 10, 7)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(auditRepo.save).not.toHaveBeenCalled();

    const result = await service.approve(21, 10, 7, 'Reviewed by Admin');
    expect(result).toMatchObject({ success: true, approved: true });
    expect(auditRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'approved',
        reason: 'Reviewed by Admin',
      }),
    );
  });

  it('does not duplicate audit effects for repeated identical approval', async () => {
    const target = { ...image };
    imageRepo.findOne.mockResolvedValue(target);
    imageRepo.save.mockImplementation(async (value) => value);

    await service.approve(21, 10, 7);
    await service.approve(21, 10, 7);

    expect(auditRepo.save).toHaveBeenCalledTimes(1);
    expect(target.approved).toBe(true);
    expect(target.moderationStatus).toBe('approved');
  });

  it('rejects an image with a reason and preserves its visibility', async () => {
    const target = { ...image };

    imageRepo.findOne.mockResolvedValue(target);
    imageRepo.save.mockImplementation(async (value) => value);

    await service.reject(21, 10, 7, '  Policy violation  ');

    expect(target.approved).toBe(false);
    expect(target.moderationStatus).toBe('rejected');
    expect(target.visibility).toBe('private');

    expect(auditRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'rejected',
        previousStatus: 'pending',
        newStatus: 'rejected',
        reason: 'Policy violation',
      }),
    );
  });

  it('rejects blank reasons without starting a transaction', async () => {
    await expect(service.reject(21, 10, 7, '   ')).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('does not update or audit an image that does not belong to the owner', async () => {
    imageRepo.findOne.mockResolvedValue(null);

    await expect(service.approve(21, 99, 7)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(imageRepo.save).not.toHaveBeenCalled();
    expect(auditRepo.save).not.toHaveBeenCalled();
  });

  it('finds preview metadata only for the requested owner and image', async () => {
    imageRepo.findOne.mockResolvedValue({
      id: 21,
      filename: 'test-image.webp',
    });

    const result = await service.findImageForPreview(10, 21);

    expect(imageRepo.findOne).toHaveBeenCalledWith({
      where: {
        id: 21,
        user: { id: 10 },
      },
      select: {
        id: true,
        filename: true,
      },
    });

    expect(result).toEqual({
      id: 21,
      filename: 'test-image.webp',
    });
  });
});
