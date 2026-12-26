import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import * as fs from 'fs';
import { UserImage } from './entities/user_image.entity';
import { UserImageSelectedUser } from './entities/user-image-selected-user.entity';
import { ImageVisibility } from './enums/image-visibility.enum';
import { User } from 'src/users/entities/user.entity';
import { Message } from 'src/message/entities/message.entity';
import { Block } from 'src/report-block/entities/block.entity';
import { CreateUserImageDto } from './dto/create-user_image.dto';
import { resizeAndSaveImageHelper } from 'src/helpers/resizeImage';
import { getPrivateUserImagePath } from './image-storage';
import { AiImageService } from 'src/ai-image/ai-image.service';
import { UserEventService } from 'src/user-event/user-event.service';
import { EventType } from 'src/user-event/type/event-type.enum';

@Injectable()
export class UserImageService {
  constructor(
    @InjectRepository(UserImage)
    private userImageRepository: Repository<UserImage>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(UserImageSelectedUser)
    private selectedUserRepository: Repository<UserImageSelectedUser>,
    @InjectRepository(Message)
    private messageRepository: Repository<Message>,
    @InjectRepository(Block)
    private blockRepository: Repository<Block>,
    private readonly aiImageService: AiImageService,
    private readonly userEventService: UserEventService,
  ) {}

  async createUserImage(
    file: Express.Multer.File,
    userId: number,
  ): Promise<UserImage> {
    const dto: CreateUserImageDto = await resizeAndSaveImageHelper(
      file,
      userId,
    );

    const user = await this.userRepository.findOne({
      where: { id: dto.user_id },
    });

    if (!user) {
      throw new Error('User not found');
    }

    const newImage = this.userImageRepository.create({
      filename: dto.filename,
      path: dto.path,
      url: dto.url,
      approved: false,
      moderationStatus: 'pending',
      aiAnalysisStatus: 'pending',
      aiSafetyStatus: 'unknown',
      isMain: false,
      visibility: ImageVisibility.PRIVATE,
      user,
    });

    // Persist the owner-scoped image first so the analysis job can update
    // this exact record. Until safety analysis and manual moderation complete,
    // the image remains private, unapproved and non-main.
    const savedImage = await this.userImageRepository.save(newImage);

    try {
      await this.aiImageService.upload({
        userId: user.id,
        userImageId: savedImage.id,
        path: dto.path,
        filename: dto.filename,
        url: dto.url,
      });
    } catch {
      await this.userImageRepository.update(
        { id: savedImage.id },
        {
          aiAnalysisStatus: 'failed',
          aiSafetyStatus: 'unavailable',
          approved: false,
          isMain: false,
        },
      );
      savedImage.aiAnalysisStatus = 'failed';
      savedImage.aiSafetyStatus = 'unavailable';
    }

    await this.userEventService.log({
      userId,
      type: EventType.PHOTO_UPLOAD,
      metadata: {
        imageId: savedImage.id,
        filename: dto.filename,
        aiAnalysisStatus: savedImage.aiAnalysisStatus,
      },
    });

    return savedImage;
  }

  async countUserImages(userId: number): Promise<number> {
    return this.userImageRepository.count({
      where: { user: { id: userId } },
    });
  }

  private async canViewImage(
    image: UserImage,
    ownerId: number,
    viewerId: number,
  ): Promise<boolean> {
    if (
      !Number.isSafeInteger(ownerId) ||
      ownerId <= 0 ||
      !Number.isSafeInteger(viewerId) ||
      viewerId <= 0
    ) {
      return false;
    }

    // The owner can inspect their own pending or flagged upload. Public access
    // remains gated by moderation and completed AI safety analysis.
    if (ownerId === viewerId) {
      return true;
    }

    if (
      image.approved !== true ||
      image.moderationStatus !== 'approved'
    ) {
      return false;
    }

    // A public image must have a completed AI safety result. A flagged result
    // is visible only after an audited Admin override approved moderation.
    if (
      image.aiAnalysisStatus !== 'completed' ||
      !['clear', 'flagged'].includes(image.aiSafetyStatus ?? '')
    ) {
      return false;
    }

    const block = await this.blockRepository.findOne({
      where: [
        {
          user: { id: ownerId },
          targetUser: { id: viewerId },
        },
        {
          user: { id: viewerId },
          targetUser: { id: ownerId },
        },
      ],
    });

    if (block) {
      return false;
    }

    switch (image.visibility) {
      case ImageVisibility.PUBLIC:
        return true;

      case ImageVisibility.PRIVATE:
        return false;

      case ImageVisibility.SELECTED_USERS: {
        const selection = await this.selectedUserRepository.findOne({
          where: {
            image: { id: image.id },
            user: { id: viewerId },
          },
        });

        return Boolean(selection);
      }

      case ImageVisibility.CHAT_CONTACTS: {
        const viewerToOwner = await this.messageRepository.count({
          where: {
            from_id: viewerId,
            to_id: ownerId,
            moderationStatus: 'approved',
          },
        });

        if (viewerToOwner < 1) {
          return false;
        }

        const ownerToViewer = await this.messageRepository.count({
          where: {
            from_id: ownerId,
            to_id: viewerId,
            moderationStatus: 'approved',
          },
        });

        return ownerToViewer > 0;
      }

      default:
        return false;
    }
  }

  async getImagesByUserId(
    userId: number,
    viewerId: number,
  ): Promise<Partial<UserImage>[]> {
    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      !Number.isSafeInteger(viewerId) ||
      viewerId <= 0
    ) {
      throw new BadRequestException('شناسه کاربر معتبر نیست');
    }

    const isOwner = userId === viewerId;

    // Owners need moderation and management metadata, including pending
    // images. Visitors must only query moderation-approved candidates.
    const images = await this.userImageRepository.find({
      where: isOwner
        ? { user: { id: userId } }
        : {
            user: { id: userId },
            approved: true,
            moderationStatus: 'approved',
          },
      order: { created_at: 'DESC' },
    });

    const result: Partial<UserImage>[] = [];

    for (const image of images) {
      if (isOwner) {
        // Explicit allowlist: never return path, user, or selectedUsers.
        result.push({
          id: image.id,
          filename: image.filename,
          url: image.url,
          isMain: image.isMain,
          visibility: image.visibility,
          approved: image.approved,
          moderationStatus: image.moderationStatus,
          aiAnalysisStatus: image.aiAnalysisStatus,
          aiSafetyStatus: image.aiSafetyStatus,
          aiQualityScore: image.aiQualityScore ?? null,
          aiAnalyzedAt: image.aiAnalyzedAt ?? null,
        });
        continue;
      }

      if (await this.canViewImage(image, userId, viewerId)) {
        result.push({
          url: image.url,
          isMain: image.isMain,
        });
      }
    }

    return result;
  }

  async updateImageVisibility(
    ownerId: number,
    filename: string,
    visibility: ImageVisibility,
    selectedUserIds?: number[],
  ) {
    if (
      !Number.isSafeInteger(ownerId) ||
      ownerId <= 0 ||
      typeof filename !== 'string' ||
      !/^[A-Za-z0-9._-]{1,255}$/.test(filename)
    ) {
      throw new BadRequestException('درخواست نامعتبر است');
    }

    if (!Object.values(ImageVisibility).includes(visibility)) {
      throw new BadRequestException('سطح نمایش تصویر معتبر نیست');
    }

    if (visibility === ImageVisibility.SELECTED_USERS) {
      if (
        !Array.isArray(selectedUserIds) ||
        selectedUserIds.some(
          (id) => !Number.isSafeInteger(id) || id <= 0,
        ) ||
        new Set(selectedUserIds).size !== selectedUserIds.length
      ) {
        throw new BadRequestException(
          'فهرست کاربران منتخب معتبر نیست',
        );
      }
    } else if (selectedUserIds !== undefined) {
      throw new BadRequestException(
        'فهرست کاربران فقط برای حالت selected_users مجاز است',
      );
    }

    return this.userImageRepository.manager.transaction(
      async (manager) => {
        const imageRepository = manager.getRepository(UserImage);
        const selectionRepository =
          manager.getRepository(UserImageSelectedUser);
        const userRepository = manager.getRepository(User);

        const image = await imageRepository.findOne({
          where: {
            filename,
            user: { id: ownerId },
          },
        });

        if (!image) {
          throw new NotFoundException('تصویر موردنظر پیدا نشد');
        }

        const ids = selectedUserIds ?? [];

        if (visibility === ImageVisibility.SELECTED_USERS && ids.length) {
          const users = await userRepository.find({
            where: { id: In(ids) },
            select: { id: true },
          });

          if (users.length !== ids.length) {
            throw new BadRequestException(
              'یک یا چند کاربر منتخب وجود ندارند',
            );
          }
        }

        // حذف انتخاب‌های قبلی، حتی هنگام تغییر به حالت دیگر
        await selectionRepository.delete({
          image: { id: image.id },
        });

        image.visibility = visibility;
        await imageRepository.save(image);

        if (
          visibility === ImageVisibility.SELECTED_USERS &&
          ids.length
        ) {
          const selections = ids.map((userId) =>
            selectionRepository.create({
              image,
              user: { id: userId } as User,
            }),
          );

          await selectionRepository.save(selections);
        }

        return {
          imageId: image.id,
          visibility: image.visibility,
          selectedUserIds:
            visibility === ImageVisibility.SELECTED_USERS ? ids : [],
        };
      },
    );
  }

  async findByFilename(userId: number, filename: string) {
    return this.userImageRepository.findOne({
      where: {
        user: { id: userId },
        filename,
      },
    });
  }

  async getAuthorizedImagePath(
    ownerId: number,
    size: string,
    filename: string,
    viewerId: number,
  ): Promise<string> {
    if (
      !Number.isSafeInteger(ownerId) ||
      ownerId <= 0 ||
      !Number.isSafeInteger(viewerId) ||
      viewerId <= 0 ||
      !['100', '400', '800'].includes(size) ||
      !/^[A-Za-z0-9._-]{1,255}$/.test(filename) ||
      filename !== filename.split(/[\\/]/).pop()
    ) {
      throw new NotFoundException('Image not found');
    }

    const image = await this.findByFilename(ownerId, filename);

    if (!image || !(await this.canViewImage(image, ownerId, viewerId))) {
      throw new NotFoundException('Image not found');
    }

    const filePath = getPrivateUserImagePath(ownerId, size, filename);

    try {
      if (!fs.statSync(filePath).isFile()) {
        throw new NotFoundException('Image not found');
      }
    } catch {
      throw new NotFoundException('Image not found');
    }

    return filePath;
  }

  private deletePrivateImageFiles(userId: number, filename: string): void {
    for (const size of ['100', '400', '800']) {
      const filePath = getPrivateUserImagePath(userId, size, filename);

      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (error) {
          console.error('Error deleting private image file:', filePath, error);
        }
      }
    }
  }

  async deleteMainImageAndSetNew(
    userId: number,
    oldFilename: string,
    newMainImageId?: number | null,
  ) {
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new BadRequestException('شناسه کاربر معتبر نیست');
    }

    if (
      newMainImageId !== undefined &&
      newMainImageId !== null &&
      (!Number.isSafeInteger(newMainImageId) || newMainImageId <= 0)
    ) {
      throw new BadRequestException('شناسه تصویر جایگزین معتبر نیست');
    }

    // Database changes are atomic. Private files are removed only after commit.
    const oldImage = await this.userImageRepository.manager.transaction(
      async (manager) => {
        const imageRepository = manager.getRepository(UserImage);

        const currentImage = await imageRepository.findOne({
          where: { filename: oldFilename, user: { id: userId } },
        });

        if (!currentImage) {
          throw new NotFoundException('تصویر قبلی پیدا نشد');
        }

        let replacementImage: UserImage | null = null;

        if (newMainImageId !== undefined && newMainImageId !== null) {
          if (newMainImageId === currentImage.id) {
            throw new BadRequestException(
              'تصویر جایگزین باید با تصویر در حال حذف متفاوت باشد',
            );
          }

          replacementImage = await imageRepository.findOne({
            where: {
              id: newMainImageId,
              user: { id: userId },
              approved: true,
              moderationStatus: 'approved',
              aiAnalysisStatus: 'completed',
              aiSafetyStatus: 'clear',
            },
          });

          if (!replacementImage) {
            throw new NotFoundException(
              'تصویر جایگزین تأییدشده پیدا نشد',
            );
          }
        }

        await imageRepository.update(
          { user: { id: userId }, isMain: true },
          { isMain: false },
        );

        if (replacementImage) {
          replacementImage.isMain = true;
          await imageRepository.save(replacementImage);
        }

        await imageRepository.delete({
          filename: oldFilename,
          user: { id: userId },
        });

        return currentImage;
      },
    );

    this.deletePrivateImageFiles(userId, oldImage.filename);

    await this.userEventService.log({
      userId,
      type: EventType.PHOTO_DELETE,
      metadata: {
        filename: oldImage.filename,
        replacementImageId: newMainImageId ?? null,
      },
    });

    return {
      message: newMainImageId
        ? 'تصویر اصلی حذف و جایگزین شد'
        : 'تصویر اصلی حذف شد',
    };
  }

  async deleteImage(userId: number, filename: string) {
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new BadRequestException('شناسه کاربر معتبر نیست');
    }

    await this.userImageRepository.manager.transaction(async (manager) => {
      const imageRepository = manager.getRepository(UserImage);

      const image = await imageRepository.findOne({
        where: { filename, user: { id: userId } },
      });

      if (!image) {
        throw new NotFoundException('تصویر موردنظر پیدا نشد');
      }

      if (image.isMain) {
        throw new BadRequestException(
          'برای حذف تصویر اصلی باید عملیات جایگزینی انجام شود',
        );
      }

      await imageRepository.delete({
        filename,
        user: { id: userId },
      });
    });

    this.deletePrivateImageFiles(userId, filename);

    await this.userEventService.log({
      userId,
      type: EventType.PHOTO_DELETE,
      metadata: { filename },
    });

    return { message: 'تصویر با موفقیت حذف شد' };
  }

  async setMainImage(userId: number, imageId: number) {
    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      !Number.isSafeInteger(imageId) ||
      imageId <= 0
    ) {
      throw new BadRequestException('شناسه کاربر یا تصویر معتبر نیست');
    }

    await this.userImageRepository.manager.transaction(async (manager) => {
      const imageRepository = manager.getRepository(UserImage);

      const image = await imageRepository.findOne({
        where: {
          id: imageId,
          user: { id: userId },
          approved: true,
          moderationStatus: 'approved',
          aiAnalysisStatus: 'completed',
          aiSafetyStatus: 'clear',
        },
      });

      if (!image) {
        throw new NotFoundException('Approved image not found');
      }

      await imageRepository.update(
        { user: { id: userId }, isMain: true },
        { isMain: false },
      );

      image.isMain = true;
      await imageRepository.save(image);
    });

    await this.userEventService.log({
      userId,
      type: EventType.PROFILE_UPDATE_PHOTO_MAIN,
      metadata: { imageId },
    });

    return { message: 'Image has been set as the main image' };
  }
}
