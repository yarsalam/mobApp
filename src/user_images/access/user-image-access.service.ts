import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserImage } from '../entities/user_image.entity';
import { ImageVisibility } from '../enums/image-visibility.enum';
import { UserImageSelectedUser } from '../entities/user-image-selected-user.entity';
import { Message } from 'src/message/entities/message.entity';
import { Block } from 'src/report-block/entities/block.entity';

@Injectable()
export class UserImageAccessService {
  constructor(
    @InjectRepository(UserImage)
    private readonly imageRepository: Repository<UserImage>,
    @InjectRepository(UserImageSelectedUser)
    private readonly selectedUserRepository: Repository<UserImageSelectedUser>,
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
    @InjectRepository(Block)
    private readonly blockRepository: Repository<Block>,
  ) {}

  isPublicApprovedImage(image: UserImage | null | undefined): boolean {
    return (
      image?.approved === true &&
      image?.moderationStatus === 'approved' &&
      image?.visibility === ImageVisibility.PUBLIC &&
      image?.aiAnalysisStatus === 'completed' &&
      ['clear', 'flagged'].includes(image?.aiSafetyStatus ?? '')
    );
  }

  async canViewImage(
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

    // Public access requires completed AI analysis. A flagged result can only
    // be exposed after the audited Admin override changes moderation to approved.
    if (
      image.aiAnalysisStatus !== 'completed' ||
      !['clear', 'flagged'].includes(image.aiSafetyStatus ?? '')
    ) {
      return false;
    }

    const blocked = await this.blockRepository.findOne({
      where: [
        { user: { id: ownerId }, targetUser: { id: viewerId } },
        { user: { id: viewerId }, targetUser: { id: ownerId } },
      ],
    });

    if (blocked) {
      return false;
    }

    switch (image.visibility) {
      case ImageVisibility.PUBLIC:
        return true;

      case ImageVisibility.PRIVATE:
        return false;

      case ImageVisibility.SELECTED_USERS: {
        const selected = await this.selectedUserRepository.findOne({
          where: {
            image: { id: image.id },
            user: { id: viewerId },
          },
        });
        return !!selected;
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

  async filterVisibleImages(
    images: UserImage[],
    ownerId: number,
    viewerId: number,
  ): Promise<UserImage[]> {
    const visible: UserImage[] = [];

    for (const image of images ?? []) {
      if (await this.canViewImage(image, ownerId, viewerId)) {
        visible.push(image);
      }
    }

    return visible;
  }
}
