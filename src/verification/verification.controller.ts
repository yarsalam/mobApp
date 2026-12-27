import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { VerificationService } from './verification.service';

type AuthenticatedRequest = {
  user?: { id?: number | string; sub?: number | string };
};

@Controller('verification')
@UseGuards(JwtAuthGuard)
export class VerificationController {
  constructor(private readonly verificationService: VerificationService) {}

  @Get('status')
  getStatus(@Req() request: AuthenticatedRequest) {
    const userId = Number(request.user?.id ?? request.user?.sub);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new BadRequestException('شناسه کاربر معتبر نیست');
    }
    return this.verificationService.getVerificationStatus(userId);
  }

  @Post('request')
  @UseInterceptors(
    FileInterceptor('selfie', {
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
      fileFilter: (_request, file, callback) => {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
          return callback(new BadRequestException('فرمت تصویر پشتیبانی نمی‌شود'), false);
        }
        callback(null, true);
      },
    }),
  )
  requestVerification(
    @Req() request: AuthenticatedRequest,
    @UploadedFile() selfie: Express.Multer.File,
    @Body('consent') consent: string | boolean,
  ) {
    const userId = Number(request.user?.id ?? request.user?.sub);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new BadRequestException('شناسه کاربر معتبر نیست');
    }
    if (consent !== true && consent !== 'true') {
      throw new BadRequestException('رضایت صریح برای مقایسه تصویر الزامی است');
    }
    if (!selfie?.buffer?.length) {
      throw new BadRequestException('تصویر سلفی ارسال نشده است');
    }
    return this.verificationService.requestVerification(userId, selfie, true);
  }
}
