import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { UserImage } from '../../user_images/entities/user_image.entity';
import { ImageVisibility } from '../../user_images/enums/image-visibility.enum';
import { UserImageModerationAudit } from '../entities/user-image-moderation-audit.entity';
import { AiImageService } from 'src/ai-image/ai-image.service';

@Injectable()
export class AdminImageModerationService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(UserImage)
    private readonly imageRepo: Repository<UserImage>,
    private readonly aiImageService: AiImageService,
  ) {}

  private toSafeDto(image: UserImage) {
    return {
      id: image.id,
      ownerUserId: image.user?.id,
      filename: image.filename,
      visibility: image.visibility,
      approved: image.approved,
      moderationStatus: image.moderationStatus,
      aiAnalysisStatus: image.aiAnalysisStatus,
      aiSafetyStatus: image.aiSafetyStatus,
      aiQualityScore: image.aiQualityScore ?? null,
      aiAnalyzedAt: image.aiAnalyzedAt ?? null,
      aiSafetyDetails: image.aiAnalysisResult?.safety
        ? {
            confidence: image.aiAnalysisResult.safety.confidence ?? null,
            threshold: image.aiAnalysisResult.safety.threshold ?? null,
            matchedClasses: image.aiAnalysisResult.safety.matched_classes ?? [],
          }
        : null,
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

      if (action === 'approved') {
        const cleanAnalysis =
          image.aiAnalysisStatus === 'completed' &&
          image.aiSafetyStatus === 'clear';
        const reviewedFlaggedImage =
          image.aiAnalysisStatus === 'completed' &&
          image.aiSafetyStatus === 'flagged' &&
          typeof reason === 'string' &&
          reason.trim().length > 0;

        if (!cleanAnalysis && !reviewedFlaggedImage) {
          throw new BadRequestException(
            'Image safety analysis must complete cleanly; flagged images require an explicit Admin override reason',
          );
        }
      }

      const targetApproved = action === 'approved';
      if (
        image.moderationStatus === action &&
        image.approved === targetApproved
      ) {
        return {
          success: true,
          imageId: image.id,
          ownerUserId,
          approved: image.approved,
          moderationStatus: image.moderationStatus,
          unchanged: true,
        };
      }

      const previousStatus = image.moderationStatus;

      image.approved = targetApproved;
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

  async requeue(imageId: number, ownerUserId: number, adminId: number) {
    if (
      !Number.isSafeInteger(imageId) ||
      imageId <= 0 ||
      !Number.isSafeInteger(ownerUserId) ||
      ownerUserId <= 0 ||
      !Number.isSafeInteger(adminId) ||
      adminId <= 0
    ) {
      throw new BadRequestException('Invalid requeue identifiers');
    }

    const image = await this.dataSource.transaction(async (manager) => {
      const images = manager.getRepository(UserImage);
      const audits = manager.getRepository(UserImageModerationAudit);
      const current = await images.findOne({
        where: { id: imageId, user: { id: ownerUserId } },
        lock: { mode: 'pessimistic_write' },
      });
      if (!current) throw new NotFoundException('Image not found for this user');

      const previousStatus = current.moderationStatus;
      current.aiAnalysisStatus = 'pending';
      current.aiSafetyStatus = 'unknown';
      current.aiAnalysisResult = null;
      current.aiAnalyzedAt = null;
      current.aiQualityScore = null;
      current.faceCount = null;
      current.visibility = ImageVisibility.PRIVATE;
      current.approved = false;
      current.moderationStatus = 'pending';
      current.isMain = false;
      await images.save(current);

      await audits.save(
        audits.create({
          imageId: String(current.id),
          ownerUserId: String(ownerUserId),
          adminId: String(adminId),
          action: 'requeued',
          previousStatus,
          newStatus: 'pending',
          reason: 'Admin requested image safety re-analysis',
        }),
      );
      return current;
    });

    try {
      await this.aiImageService.upload({
        userId: ownerUserId,
        userImageId: image.id,
        path: image.path,
        filename: image.filename,
        url: image.url,
      });
    } catch (error) {
      await this.imageRepo.update(
        { id: image.id },
        {
          aiAnalysisStatus: 'failed',
          aiSafetyStatus: 'unavailable',
          approved: false,
          isMain: false,
        },
      );
      throw error;
    }

    return {
      success: true,
      imageId: image.id,
      ownerUserId,
      aiAnalysisStatus: 'pending',
    };
  }

  async approve(
    imageId: number,
    ownerUserId: number,
    adminId: number,
    reason?: string,
  ) {
    return this.moderate(
      imageId,
      ownerUserId,
      adminId,
      'approved',
      typeof reason === 'string' && reason.trim() ? reason.trim() : null,
    );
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
