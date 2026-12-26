import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  ArgumentMetadata,
  BadRequestException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
jest.mock('src/helpers/resizeImage', () => ({
  resizeAndSaveImageHelper: jest.fn(),
}));

import { UserImageService } from './user_images.service';
import { UserImageController } from './user_images.controller';
import { UserImage } from './entities/user_image.entity';
import { UserImageSelectedUser } from './entities/user-image-selected-user.entity';
import { User } from 'src/users/entities/user.entity';
import { ImageVisibility } from './enums/image-visibility.enum';
import { UpdateImageVisibilityDto } from './dto/update-image-visibility.dto';

describe('User image visibility — Batch C', () => {
  let service: UserImageService;
  let controller: UserImageController;

  let image: any;
  let imageTxRepo: any;
  let selectionTxRepo: any;
  let userTxRepo: any;
  let manager: any;
  let imageRepository: any;
  let selectedUserRepository: any;

  beforeEach(() => {
    image = {
      id: 501,
      filename: 'photo.webp',
      visibility: ImageVisibility.PRIVATE,
      approved: false,
      moderationStatus: 'pending',
    };

    imageTxRepo = {
      findOne: jest.fn<any>().mockResolvedValue(image),
      save: jest.fn(async (value) => value),
    };

    selectionTxRepo = {
      delete: jest.fn<any>().mockResolvedValue({ affected: 2 }),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };

    userTxRepo = {
      find: jest.fn<any>().mockResolvedValue([{ id: 12 }, { id: 18 }]),
    };

    manager = {
      getRepository: jest.fn((entity) => {
        if (entity === UserImage) return imageTxRepo;
        if (entity === UserImageSelectedUser) return selectionTxRepo;
        if (entity === User) return userTxRepo;
        throw new Error('Unexpected repository');
      }),
    };

    imageRepository = {
      manager: {
        transaction: jest.fn<any>(async (callback: (tx: any) => Promise<any>) => callback(manager)),
      },
    };

    selectedUserRepository = {};

    service = new UserImageService(
      imageRepository,
      {} as any,
      selectedUserRepository,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    controller = new UserImageController(service);
  });

  it('updates visibility only for the authenticated owner', async () => {
    await controller.updateImageVisibility(
      'photo.webp',
      { visibility: ImageVisibility.PUBLIC },
      { user: { sub: '41' } },
    );

    expect(imageTxRepo.findOne).toHaveBeenCalledWith({
      where: {
        filename: 'photo.webp',
        user: { id: 41 },
      },
    });

    expect(image.visibility).toBe(ImageVisibility.PUBLIC);
  });

  it('rejects a request without a valid authenticated user ID', async () => {
    await expect(
      controller.updateImageVisibility(
        'photo.webp',
        { visibility: ImageVisibility.PUBLIC },
        { user: { sub: '0' } },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(imageRepository.manager.transaction).not.toHaveBeenCalled();
  });

  it('stores selected users atomically with selected_users visibility', async () => {
    const result = await service.updateImageVisibility(
      41,
      'photo.webp',
      ImageVisibility.SELECTED_USERS,
      [12, 18],
    );

    expect(userTxRepo.find).toHaveBeenCalled();
    expect(selectionTxRepo.delete).toHaveBeenCalledWith({
      image: { id: 501 },
    });
    expect(selectionTxRepo.save).toHaveBeenCalledWith([
      { image, user: { id: 12 } },
      { image, user: { id: 18 } },
    ]);
    expect(imageTxRepo.save).toHaveBeenCalled();
    expect(result.selectedUserIds).toEqual([12, 18]);
    expect(result.visibility).toBe(ImageVisibility.SELECTED_USERS);
  });

  it('allows an empty selected-users list, granting access only to the owner', async () => {
    const result = await service.updateImageVisibility(
      41,
      'photo.webp',
      ImageVisibility.SELECTED_USERS,
      [],
    );

    expect(selectionTxRepo.delete).toHaveBeenCalled();
    expect(selectionTxRepo.save).not.toHaveBeenCalled();
    expect(result.selectedUserIds).toEqual([]);
  });

  it('clears previous selections when switching to another visibility mode', async () => {
    await service.updateImageVisibility(
      41,
      'photo.webp',
      ImageVisibility.PUBLIC,
    );

    expect(selectionTxRepo.delete).toHaveBeenCalledWith({
      image: { id: 501 },
    });
    expect(selectionTxRepo.save).not.toHaveBeenCalled();
    expect(image.visibility).toBe(ImageVisibility.PUBLIC);
  });

  it('rejects unknown selected users without changing image or selections', async () => {
    userTxRepo.find.mockResolvedValue([{ id: 12 }]);

    await expect(
      service.updateImageVisibility(
        41,
        'photo.webp',
        ImageVisibility.SELECTED_USERS,
        [12, 999],
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(selectionTxRepo.delete).not.toHaveBeenCalled();
    expect(imageTxRepo.save).not.toHaveBeenCalled();
  });

  it('rejects duplicate or invalid selected user IDs', async () => {
    await expect(
      service.updateImageVisibility(
        41,
        'photo.webp',
        ImageVisibility.SELECTED_USERS,
        [12, 12],
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.updateImageVisibility(
        41,
        'photo.webp',
        ImageVisibility.SELECTED_USERS,
        [0],
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(imageRepository.manager.transaction).not.toHaveBeenCalled();
  });

  it('rejects selectedUserIds for visibility modes other than selected_users', async () => {
    await expect(
      service.updateImageVisibility(
        41,
        'photo.webp',
        ImageVisibility.PUBLIC,
        [12],
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(imageRepository.manager.transaction).not.toHaveBeenCalled();
  });

  it('rejects an invalid visibility value', async () => {
    await expect(
      service.updateImageVisibility(
        41,
        'photo.webp',
        'everyone' as ImageVisibility,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(imageRepository.manager.transaction).not.toHaveBeenCalled();
  });


  it('returns a safe upload projection without filesystem path or user relation', async () => {
    const savedImage = {
      id: 501,
      filename: 'photo.webp',
      path: '/private/user-images/41/800/photo.webp',
      url: '/user-image/file/41/800/photo.webp',
      isMain: false,
      visibility: ImageVisibility.PRIVATE,
      approved: false,
      moderationStatus: 'pending',
      aiAnalysisStatus: 'pending',
      aiSafetyStatus: 'unknown',
      aiQualityScore: null,
      aiAnalyzedAt: null,
      user: { id: 41, phone: 'synthetic-only' },
    };

    (service as any).createUserImage = jest.fn<any>().mockResolvedValue(savedImage);

    const result = await controller.uploadImage(
      { buffer: Buffer.from('synthetic-image') } as Express.Multer.File,
      { user: { sub: '41' } },
    );

    expect(result).toEqual({
      id: 501,
      filename: 'photo.webp',
      url: '/user-image/file/41/800/photo.webp',
      isMain: false,
      visibility: ImageVisibility.PRIVATE,
      approved: false,
      moderationStatus: 'pending',
      aiAnalysisStatus: 'pending',
      aiSafetyStatus: 'unknown',
      aiQualityScore: null,
      aiAnalyzedAt: null,
    });

    expect(result).not.toHaveProperty('path');
    expect(result).not.toHaveProperty('user');
  });

  it('returns management fields only when the authenticated viewer is the owner', async () => {
    const managedImage = {
      id: 501,
      filename: 'photo.webp',
      path: '/private/user-images/41/800/photo.webp',
      url: '/user-image/file/41/800/photo.webp',
      isMain: true,
      visibility: ImageVisibility.PRIVATE,
      approved: true,
      moderationStatus: 'approved',
      aiAnalysisStatus: 'completed',
      aiSafetyStatus: 'clear',
      aiQualityScore: 0.91,
      aiAnalyzedAt: new Date('2026-12-26T00:00:00.000Z'),
      user: { id: 41 },
    };

    (service as any).getImagesByUserId = jest.fn<any>().mockResolvedValue([
      managedImage,
    ]);

    const ownerResult = await controller.getUserImages(41, {
      user: { sub: '41' },
    });

    expect(ownerResult.images[0]).toEqual({
      id: 501,
      filename: 'photo.webp',
      url: '/user-image/file/41/800/photo.webp',
      isMain: true,
      visibility: ImageVisibility.PRIVATE,
      approved: true,
      moderationStatus: 'approved',
      aiAnalysisStatus: 'completed',
      aiSafetyStatus: 'clear',
      aiQualityScore: 0.91,
      aiAnalyzedAt: new Date('2026-12-26T00:00:00.000Z'),
    });

    const visitorResult = await controller.getUserImages(41, {
      user: { sub: '72' },
    });

    expect(visitorResult.images[0]).toEqual({
      url: '/user-image/file/41/800/photo.webp',
      isMain: true,
    });

    expect(visitorResult.images[0]).not.toHaveProperty('id');
    expect(visitorResult.images[0]).not.toHaveProperty('filename');
    expect(visitorResult.images[0]).not.toHaveProperty('visibility');
    expect(visitorResult.images[0]).not.toHaveProperty('path');
  });

  it('does not update an image that does not belong to the authenticated owner', async () => {
    imageTxRepo.findOne.mockResolvedValue(null);

    await expect(
      service.updateImageVisibility(
        99,
        'photo.webp',
        ImageVisibility.PUBLIC,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(imageTxRepo.save).not.toHaveBeenCalled();
    expect(selectionTxRepo.delete).not.toHaveBeenCalled();
  });
});


describe('UpdateImageVisibilityDto — global ValidationPipe', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    transform: true,
    forbidNonWhitelisted: true,
  });

  const metadata: ArgumentMetadata = {
    type: 'body',
    metatype: UpdateImageVisibilityDto,
    data: '',
  };

  it('accepts a valid public visibility request', async () => {
    await expect(
      pipe.transform(
        { visibility: ImageVisibility.PUBLIC },
        metadata,
      ),
    ).resolves.toMatchObject({
      visibility: ImageVisibility.PUBLIC,
    });
  });

  it('accepts selected_users with unique positive integer IDs', async () => {
    await expect(
      pipe.transform(
        {
          visibility: ImageVisibility.SELECTED_USERS,
          selectedUserIds: [12, 18],
        },
        metadata,
      ),
    ).resolves.toMatchObject({
      visibility: ImageVisibility.SELECTED_USERS,
      selectedUserIds: [12, 18],
    });
  });

  it('rejects unknown body properties under forbidNonWhitelisted', async () => {
    await expect(
      pipe.transform(
        {
          visibility: ImageVisibility.PUBLIC,
          unexpectedField: true,
        },
        metadata,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects duplicate, non-positive, and non-integer selected user IDs', async () => {
    for (const selectedUserIds of [[12, 12], [0], ['12']]) {
      await expect(
        pipe.transform(
          {
            visibility: ImageVisibility.SELECTED_USERS,
            selectedUserIds,
          },
          metadata,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('rejects invalid visibility values', async () => {
    await expect(
      pipe.transform(
        { visibility: 'everyone' },
        metadata,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
