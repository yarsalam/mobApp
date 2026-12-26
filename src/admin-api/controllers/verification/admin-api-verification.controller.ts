import {
  Controller,
  BadRequestException,
  ForbiddenException,
  Req,
  Get,
  Post,
  Param,
  UseGuards,
  ParseIntPipe,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { AdminApiGuard } from '../../guards/api-key.guard';
import { AdminActorGuard } from '../../guards/admin-actor.guard';
import { Request } from 'express';
import { VerificationService } from '../../../verification/verification.service';

type AdminActorRequest = Request & { adminActorId?: number };

@Controller('admin-api/verification')
@UseGuards(AdminApiGuard)
export class AdminApiVerificationController {
  constructor(private readonly verificationService: VerificationService) {}

  /**
   * وضعیت فعلی تأیید چهره‌ی یک کاربر — برای نمایش در User360.
   */
  @Get(':userId/status')
  async getStatus(@Param('userId', ParseIntPipe) userId: number) {
    return this.verificationService.getVerificationStatus(userId);
  }

  /**
   * اجرای مجدد تأیید چهره توسط ادمین — مثلاً وقتی کاربر عکس پروفایل جدید گذاشته
   * و تیم Trust & Safety می‌خواهد دستی دوباره تأیید را اجرا کند.
   * selfie از طریق فرم آپلود می‌شود؛ عکس اصلی پروفایل خودکار از userImages گرفته می‌شود.
   */
  @Post(':userId/re-verify')
  @UseGuards(AdminActorGuard)
  @UseInterceptors(
    FileFieldsInterceptor(
      [{ name: 'selfie', maxCount: 1 }],
      {
        limits: { fileSize: 5 * 1024 * 1024, files: 1 },
        fileFilter: (_request, file, callback) => {
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
            return callback(new BadRequestException('Unsupported image type'), false);
          }
          callback(null, true);
        },
      },
    ),
  )
  async reVerify(
    @Param('userId', ParseIntPipe) userId: number,
    @UploadedFiles() files: { selfie?: Express.Multer.File[] },
    @Req() request: AdminActorRequest,
  ) {
    const selfieFile = files?.selfie?.[0];
    if (!selfieFile) {
      return { success: false, message: 'فایل selfie ارسال نشده است' };
    }
    const adminId = request.adminActorId;
    if (typeof adminId !== 'number' || !Number.isSafeInteger(adminId) || adminId <= 0) {
      throw new ForbiddenException('Verified admin actor is required');
    }
    const consentGranted = await this.verificationService.hasConsent(userId);
    if (!consentGranted) {
      throw new ForbiddenException('User consent is required before re-verification');
    }
    return this.verificationService.requestVerification(userId, selfieFile, true, 'admin', adminId);
  }
}
