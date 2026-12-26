import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { UserImage } from '../../user_images/entities/user_image.entity';
import { UserImageModerationAudit } from '../entities/user-image-moderation-audit.entity';

@Injectable()
export class AdminImageModerationService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(UserImage)
    private readonly imageRepo: Repository<UserImage>,
  ) {}

  private toSafeDto(image: UserImage) {
    return {
      id: image.id,
      ownerUserId: image.user?.id,
      filename: image.filename,
      visibility: image.visibility,
      approved: image.approved,
      moderationStatus: image.moderationStatus,
      isMain: image.isMain,
      createdAt: image.created_at,
      updatedAt: image.updated_at,
    };
  }

  private async moderate(
    imageId: number,
    ownerUserId: number,
    adminId: number,
    action: 'approved' | 'rejected',
    reason: string | null,
  ) {
    if (
      !Number.isSafeInteger(imageId) ||
      imageId <= 0 ||
      !Number.isSafeInteger(ownerUserId) ||
      ownerUserId <= 0 ||
      !Number.isSafeInteger(adminId) ||
      adminId <= 0
    ) {
      throw new BadRequestException('Invalid moderation identifiers');
    }

    return this.dataSource.transaction(async (manager) => {
      const images = manager.getRepository(UserImage);
      const audits = manager.getRepository(UserImageModerationAudit);

      const image = await images.findOne({
        where: {
          id: imageId,
          user: { id: ownerUserId },
        },
        lock: { mode: 'pessimistic_write' },
      });

      if (!image) {
        throw new NotFoundException('Image not found for this user');
      }

      const previousStatus = image.moderationStatus;

      image.approved = action === 'approved';
      image.moderationStatus = action;

      await images.save(image);

      await audits.save(
        audits.create({
          imageId: String(image.id),
          ownerUserId: String(ownerUserId),
          adminId: String(adminId),
          action,
          previousStatus,
          newStatus: action,
          reason,
        }),
      );

      return {
        success: true,
        imageId: image.id,
        ownerUserId,
        approved: image.approved,
        moderationStatus: image.moderationStatus,
      };
    });
  }

  async listFlaggedImages() {
    const images = await this.imageRepo.find({
      where: { moderationStatus: 'flagged' },
      relations: ['user'],
      order: { created_at: 'ASC' },
    });

    return images.map((image) => this.toSafeDto(image));
  }

  async listUserImages(ownerUserId: number) {
    if (!Number.isSafeInteger(ownerUserId) || ownerUserId <= 0) {
      throw new BadRequestException('Invalid owner user ID');
    }

    const images = await this.imageRepo.find({
      where: { user: { id: ownerUserId } },
      relations: ['user'],
      order: { created_at: 'DESC' },
    });

    return images.map((image) => this.toSafeDto(image));
  }

  async approve(imageId: number, ownerUserId: number, adminId: number) {
    return this.moderate(imageId, ownerUserId, adminId, 'approved', null);
  }

  async reject(
    imageId: number,
    ownerUserId: number,
    adminId: number,
    reason: string,
  ) {
    const normalizedReason = typeof reason === 'string' ? reason.trim() : '';

    if (!normalizedReason) {
      throw new BadRequestException('A rejection reason is required');
    }

    return this.moderate(
      imageId,
      ownerUserId,
      adminId,
      'rejected',
      normalizedReason,
    );
  }

  async findImageForPreview(ownerUserId: number, imageId: number) {
    if (
      !Number.isSafeInteger(ownerUserId) ||
      ownerUserId <= 0 ||
      !Number.isSafeInteger(imageId) ||
      imageId <= 0
    ) {
      throw new BadRequestException('Invalid image identifiers');
    }

    const image = await this.imageRepo.findOne({
      where: {
        id: imageId,
        user: { id: ownerUserId },
      },
      select: {
        id: true,
        filename: true,
      },
    });

    return image;
  }
}
