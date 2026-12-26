import {
  Controller,
  Post,
  Patch,
  UploadedFile,
  UseInterceptors,
  Delete,
  Param,
  Req,
  UseGuards,
  NotFoundException,
  Body,
  Get,
  ParseIntPipe,
  BadRequestException,
  Header,
  StreamableFile,
} from '@nestjs/common';
import { createReadStream } from 'fs';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserImageService } from './user_images.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { RequestWithUser } from 'src/types/express';
import { UpdateImageVisibilityDto } from './dto/update-image-visibility.dto';

@UseGuards(JwtAuthGuard)
@Controller('user-image')
export class UserImageController {
  constructor(private readonly userImageService: UserImageService) {}

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
      },
      fileFilter: (_req, file, callback) => {
        const allowed = ['image/jpeg', 'image/png', 'image/webp'];

        if (!allowed.includes(file.mimetype)) {
          return callback(
            new BadRequestException('فرمت تصویر مجاز نیست'),
            false,
          );
        }

        callback(null, true);
      },
    }),
  )
  async uploadImage(
    @UploadedFile() file: Express.Multer.File,
    @Req() req: { user?: { sub?: number | string } },
  ) {
    const userId = Number(req.user?.sub);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new BadRequestException('شناسه کاربر معتبر نیست');
    }

    if (!file?.buffer?.length) {
      throw new BadRequestException('تصویری ارسال نشده است');
    }

    const image = await this.userImageService.createUserImage(file, userId);

    // Never expose the private filesystem path or entity relations.
    return {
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
    };
  }

  @Get('file/:userId/:size/:filename')
  @Header('Content-Type', 'image/webp')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  @Header('Pragma', 'no-cache')
  @Header('X-Content-Type-Options', 'nosniff')
  async getImageFile(
    @Param('userId', ParseIntPipe) userId: number,
    @Param('size') size: string,
    @Param('filename') filename: string,
    @Req() req: { user?: { sub?: number | string } },
  ): Promise<StreamableFile> {
    const viewerId = Number(req.user?.sub);

    if (!Number.isSafeInteger(viewerId) || viewerId <= 0) {
      throw new BadRequestException('شناسه کاربر معتبر نیست');
    }

    const filePath = await this.userImageService.getAuthorizedImagePath(
      userId,
      size,
      filename,
      viewerId,
    );

    return new StreamableFile(createReadStream(filePath));
  }

  @Patch(':filename/visibility')
  async updateImageVisibility(
    @Param('filename') filename: string,
    @Body() body: UpdateImageVisibilityDto,
    @Req() req: { user?: { sub?: number | string } },
  ) {
    const ownerId = Number(req.user?.sub);

    if (!Number.isSafeInteger(ownerId) || ownerId <= 0) {
      throw new BadRequestException('شناسه کاربر معتبر نیست');
    }

    return this.userImageService.updateImageVisibility(
      ownerId,
      filename,
      body?.visibility,
      body?.selectedUserIds,
    );
  }

  @Delete(':filename')
  async deleteImage(
    @Param('filename') filename: string,
    @Req() req: RequestWithUser,
    @Body() body: { newMainImageId?: number },
  ) {
    const userId = Number(req.user?.['sub']);
    const newMainImageId = body.newMainImageId;

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new BadRequestException('شناسه کاربر یافت نشد');
    }

    const imageToDelete = await this.userImageService.findByFilename(
      userId,
      filename,
    );

    if (!imageToDelete) {
      throw new NotFoundException('تصویر موردنظر پیدا نشد');
    }

    if (imageToDelete.isMain) {
      return this.userImageService.deleteMainImageAndSetNew(
        userId,
        filename,
        newMainImageId,
      );
    }

    return this.userImageService.deleteImage(userId, filename);
  }

  @Post('set-main')
  async setMainImage(
    @Body('imageId', ParseIntPipe) imageId: number,
    @Req() req: { user?: { sub?: number | string } },
  ) {
    const userId = Number(req.user?.sub);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new BadRequestException('شناسه کاربر معتبر نیست');
    }

    return this.userImageService.setMainImage(userId, imageId);
  }

  @Get(':userId')
  async getUserImages(
    @Param('userId', ParseIntPipe) userId: number,
    @Req() req: { user?: { sub?: number | string } },
  ) {
    const viewerId = Number(req.user?.sub);

    if (!Number.isSafeInteger(viewerId) || viewerId <= 0) {
      throw new BadRequestException('شناسه کاربر معتبر نیست');
    }

    const images = await this.userImageService.getImagesByUserId(
      userId,
      viewerId,
    );

    return {
      images: images.map((image) =>
        viewerId === userId
          ? {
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
            }
          : {
              url: image.url,
              isMain: image.isMain,
            },
      ),
    };
  }
}
