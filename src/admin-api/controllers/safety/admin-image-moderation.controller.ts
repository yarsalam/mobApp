import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { createReadStream, promises as fs } from 'fs';
import { Request } from 'express';
import { AdminApiGuard } from '../../guards/api-key.guard';
import { AdminActorGuard } from '../../guards/admin-actor.guard';
import { AdminImageModerationService } from '../../services/admin-image-moderation.service';
import { getPrivateUserImagePath } from '../../../user_images/image-storage';

type AdminActorRequest = Request & {
  adminActorId?: number;
};

@Controller('admin-api/safety/image-moderation')
@UseGuards(AdminApiGuard, AdminActorGuard)
export class AdminImageModerationController {
  constructor(
    private readonly moderationService: AdminImageModerationService,
  ) {}

  @Get('flagged')
  getFlaggedImages() {
    return this.moderationService.listFlaggedImages();
  }

  @Get('users/:id/images')
  getUserImages(@Param('id', ParseIntPipe) ownerId: number) {
    return this.moderationService.listUserImages(ownerId);
  }

  @Get('users/:id/images/:imageId/preview')
  @Header('Content-Type', 'image/webp')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  @Header('Pragma', 'no-cache')
  @Header('X-Content-Type-Options', 'nosniff')
  async previewImage(
    @Param('id', ParseIntPipe) ownerId: number,
    @Param('imageId', ParseIntPipe) imageId: number,
    @Query('size') size = '400',
  ): Promise<StreamableFile> {
    if (!['100', '400', '800'].includes(size)) {
      throw new BadRequestException('Invalid image size');
    }

    const image = await this.moderationService.findImageForPreview(
      ownerId,
      imageId,
    );

    if (!image) {
      throw new NotFoundException('Image not found');
    }

    if (
      typeof image.filename !== 'string' ||
      image.filename === '.' ||
      image.filename === '..' ||
      !/^[A-Za-z0-9._-]{1,255}$/.test(image.filename) ||
      image.filename !== image.filename.split(/[\\/]/).pop()
    ) {
      throw new NotFoundException('Image not found');
    }

    const filePath = getPrivateUserImagePath(ownerId, size, image.filename);

    try {
      const fileStat = await fs.stat(filePath);

      if (!fileStat.isFile()) {
        throw new Error('Not a regular file');
      }
    } catch {
      throw new NotFoundException('Image not found');
    }

    return new StreamableFile(createReadStream(filePath));
  }

  @Post('users/:id/images/:imageId/requeue')
  requeueImage(
    @Param('id', ParseIntPipe) ownerId: number,
    @Param('imageId', ParseIntPipe) imageId: number,
    @Req() request: AdminActorRequest,
  ) {
    const adminId = request.adminActorId;
    if (
      typeof adminId !== 'number' ||
      !Number.isSafeInteger(adminId) ||
      adminId <= 0
    ) {
      throw new BadRequestException('Verified admin actor is required');
    }
    return this.moderationService.requeue(imageId, ownerId, adminId);
  }

  @Post('users/:id/images/:imageId/approve')
  approveImage(
    @Param('id', ParseIntPipe) ownerId: number,
    @Param('imageId', ParseIntPipe) imageId: number,
    @Body() body: { reason?: string },
    @Req() request: AdminActorRequest,
  ) {
    const adminId = request.adminActorId;

    if (
      typeof adminId !== 'number' ||
      !Number.isSafeInteger(adminId) ||
      adminId <= 0
    ) {
      throw new BadRequestException('Verified admin actor is required');
    }

    return this.moderationService.approve(imageId, ownerId, adminId, body?.reason);
  }

  @Post('users/:id/images/:imageId/reject')
  rejectImage(
    @Param('id', ParseIntPipe) ownerId: number,
    @Param('imageId', ParseIntPipe) imageId: number,
    @Body() body: { reason?: string },
    @Req() request: AdminActorRequest,
  ) {
    const adminId = request.adminActorId;

    if (
      typeof adminId !== 'number' ||
      !Number.isSafeInteger(adminId) ||
      adminId <= 0
    ) {
      throw new BadRequestException('Verified admin actor is required');
    }

    return this.moderationService.reject(
      imageId,
      ownerId,
      adminId,
      body?.reason ?? '',
    );
  }
}
