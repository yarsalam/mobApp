import { Injectable, Logger, BadRequestException, NotFoundException, ServiceUnavailableException, HttpException, HttpStatus } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import FormData from 'form-data';
import sharp from 'sharp';
import { RedisService } from '../redis/redis.service';
import { UserEventService } from '../user-event/user-event.service';
import { EventType } from '../user-event/type/event-type.enum';
import { PartitionedEvent } from '../user-event/entities/partitioned-event.entity';

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly httpService: HttpService,
    private readonly redis: RedisService,
    private readonly userEventService: UserEventService,
    @InjectRepository(PartitionedEvent)
    private readonly eventRepo: Repository<PartitionedEvent>,
  ) {}

  /**
   * درخواست تأیید چهره
   */

  async requestVerification(
    userId: number,
    selfieFile: Express.Multer.File,
    consentGranted: boolean,
    source: 'mobile' | 'admin' = 'mobile',
    adminId?: number,
  ): Promise<{
    success: boolean;
    verified?: boolean;
    confidence?: number;
    message: string;
  }> {
    let selfiePath: string | undefined;
    const attemptId = randomUUID();

    try {
      if (consentGranted !== true) {
        throw new BadRequestException('رضایت صریح برای مقایسه تصویر الزامی است');
      }

      if (
        !Number.isSafeInteger(userId) ||
        userId <= 0 ||
        !selfieFile?.buffer?.length
      ) {
        return {
          success: false,
          message: 'اطلاعات تصویر یا کاربر معتبر نیست',
        };
      }

      // محدودیت پایه؛ محدودیت اصلی باید در FileInterceptor نیز باشد.
      const maxBytes = 5 * 1024 * 1024;

      if (selfieFile.buffer.length > maxBytes) {
        return {
          success: false,
          message: 'حجم تصویر نباید بیشتر از ۵ مگابایت باشد',
        };
      }

      if (
        !['image/jpeg', 'image/png', 'image/webp'].includes(selfieFile.mimetype)
      ) {
        return {
          success: false,
          message: 'فرمت تصویر پشتیبانی نمی‌شود',
        };
      }

      const user = await this.userRepo.findOne({
        where: { id: userId },
        relations: ['userImages'],
      });

      if (!user) {
        return { success: false, message: 'کاربر یافت نشد' };
      }

      if (user.isFaceVerified) {
        return {
          success: true,
          verified: true,
          message: 'این حساب قبلاً تأیید شده است',
        };
      }

      const mainPhoto = user.userImages?.find(
        (img) =>
          img.isMain &&
          img.approved === true &&
          img.moderationStatus === 'approved' &&
          img.aiAnalysisStatus === 'completed' &&
          img.aiSafetyStatus === 'clear',
      );

      if (!mainPhoto) {
        return {
          success: false,
          message: 'عکس اصلی تأییدشده‌ای برای پروفایل وجود ندارد',
        };
      }

      // Verify the stored profile photo is readable before consuming a rate-limit slot.
      await fs.promises.access(mainPhoto.path, fs.constants.R_OK);

      const day = new Date().toISOString().slice(0, 10);
      try {
        const cooldownAccepted = await this.redis.setIfAbsent(
          `face-verification:cooldown:${userId}`,
          '1',
          60,
        );
        if (!cooldownAccepted) {
          throw new HttpException('لطفاً یک دقیقه بعد دوباره تلاش کنید', HttpStatus.TOO_MANY_REQUESTS);
        }

        const dailyKey = `face-verification:daily:${userId}:${day}`;
        const attempts = await this.redis.incr(dailyKey);
        if (attempts === 1) {
          await this.redis.expire(dailyKey, 24 * 60 * 60);
        }
        if (attempts > 5) {
          throw new HttpException('سقف روزانه درخواست تأیید چهره تکمیل شده است', HttpStatus.TOO_MANY_REQUESTS);
        }
      } catch (error) {
        if (error instanceof HttpException && error.getStatus() === HttpStatus.TOO_MANY_REQUESTS) throw error;
        throw new ServiceUnavailableException('محدودکننده درخواست تأیید در دسترس نیست');
      }

      if (source === 'mobile') {
        await this.userEventService.log({
          userId,
          type: EventType.FACE_VERIFICATION_CONSENT,
          idempotencyKey: `face-verification-consent:${userId}:${day}`,
          metadata: {
            consent: true,
            version: 'face-verification-v1',
            purpose: 'compare-selfie-with-approved-main-profile-photo',
            source,
          },
        });
      }

      selfiePath = path.join('/tmp', `selfie_${randomUUID()}.jpg`);

      let normalizedSelfie: Buffer;
      let normalizedProfile: Buffer;
      try {
        normalizedSelfie = await sharp(selfieFile.buffer)
          .rotate()
          .jpeg({ quality: 90 })
          .toBuffer();
        normalizedProfile = await sharp(mainPhoto.path)
          .rotate()
          .jpeg({ quality: 90 })
          .toBuffer();
      } catch {
        throw new BadRequestException('فایل تصویر معتبر نیست');
      }

      await fs.promises.writeFile(selfiePath, normalizedSelfie, {
        mode: 0o600,
        flag: 'wx',
      });

      const form = new FormData();

      form.append('selfie', fs.createReadStream(selfiePath), {
        filename: 'selfie.jpg',
        contentType: 'image/jpeg',
      });

      form.append('profile_photo', normalizedProfile, {
        filename: 'approved-profile.jpg',
        contentType: 'image/jpeg',
      });

      const baseUrl = process.env.FACE_VERIFICATION_URL;

      if (!baseUrl) {
        throw new Error('FACE_VERIFICATION_URL is not configured');
      }

      const response = await firstValueFrom(
        this.httpService.post(`${baseUrl}/verify`, form, {
          headers: form.getHeaders(),
          timeout: 8000,
          maxBodyLength: 10 * 1024 * 1024,
          maxContentLength: 2 * 1024 * 1024,
        }),
      );

      const result = response.data as {
        verified?: unknown;
        confidence?: unknown;
        message?: unknown;
      };

      if (typeof result?.verified !== 'boolean') {
        throw new Error('Invalid face verification response');
      }

      const confidence = Number(result.confidence);

      if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
        throw new Error('Invalid face verification confidence');
      }

      let verificationUpdated = false;

      // Persist the verification decision and its audit/outbox event atomically.
      await this.userRepo.manager.transaction(async (manager) => {
        if (result.verified) {
          const updateResult = await manager
            .getRepository(User)
            .createQueryBuilder()
            .update(User)
            .set({
              isFaceVerified: true,
              faceVerifiedAt: new Date(),
              trustScore: () => 'LEAST(100, COALESCE(trustScore, 50) + 15)',
            })
            .where('id = :userId', { userId })
            .andWhere('isFaceVerified = :verified', { verified: false })
            .execute();
          verificationUpdated = Boolean(updateResult.affected);
        }

        await this.userEventService.logWithManager(manager, {
          userId,
          type: EventType.FACE_VERIFICATION_RESULT,
          idempotencyKey: `face-verification-result:${attemptId}`,
          metadata: {
            attemptId,
            verified: result.verified,
            confidence,
            purpose: 'face-similarity-only-no-identity-or-liveness-claim',
            source,
            ...(source === 'admin' && adminId ? { adminId } : {}),
          },
        });
      });

      if (verificationUpdated) {
        await this.queueUpdate(userId);
      }

      return {
        success: true,
        verified: result.verified,
        confidence,
        message:
          typeof result.message === 'string'
            ? result.message
            : result.verified
              ? 'تأیید چهره موفق بود'
              : 'تأیید چهره انجام نشد',
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);

      this.logger.error(`Verification failed: ${message}`);

      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException ||
        (error instanceof HttpException && error.getStatus() === HttpStatus.TOO_MANY_REQUESTS)
      ) {
        throw error;
      }

      // Record provider/rate-limit/audit failures without exposing internals.
      try {
        await this.userEventService.log({
          userId,
          type: EventType.FACE_VERIFICATION_RESULT,
          idempotencyKey: `face-verification-result:${attemptId}`,
          metadata: {
            attemptId,
            verified: false,
            status: 'unavailable',
            purpose: 'face-similarity-only-no-identity-or-liveness-claim',
            source,
            ...(source === 'admin' && adminId ? { adminId } : {}),
          },
        });
      } catch (auditError) {
        this.logger.warn(
          `Could not persist failed face verification audit: ${auditError instanceof Error ? auditError.message : String(auditError)}`,
        );
      }

      throw new ServiceUnavailableException(
        'سرویس مقایسه چهره فعلاً در دسترس نیست',
      );
    } finally {
      if (selfiePath) {
        try {
          await fs.promises.unlink(selfiePath);
        } catch (error: unknown) {
          const code =
            typeof error === 'object' && error !== null && 'code' in error
              ? String((error as { code: unknown }).code)
              : '';

          if (code !== 'ENOENT') {
            this.logger.warn('Could not remove temporary selfie file');
          }
        }
      }
    }
  }

  /**
   * دریافت وضعیت تأیید کاربر
   */
  async getVerificationStatus(userId: number): Promise<any> {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: ['id', 'isFaceVerified', 'faceVerifiedAt', 'trustScore'],
    });

    if (!user) throw new NotFoundException('کاربر یافت نشد');

    return {
      verified: user.isFaceVerified === true,
      verifiedAt: user.faceVerifiedAt ?? null,
      trustScore: user.trustScore ?? 50,
      badge: this.getBadge(user),
      consentRecorded: await this.hasConsent(userId),
      purpose: 'face_similarity_only',
      identityVerified: false,
      livenessVerified: false,
    };
  }

  async hasConsent(userId: number): Promise<boolean> {
    const consentEvent = await this.eventRepo
      .createQueryBuilder('event')
      .select('event.id')
      .where('event.userId = :userId', { userId })
      .andWhere('event.type = :type', {
        type: EventType.FACE_VERIFICATION_CONSENT,
      })
      .andWhere(
        "JSON_UNQUOTE(JSON_EXTRACT(event.metadata, '$.consent')) = :consent",
        { consent: 'true' },
      )
      .andWhere(
        "JSON_UNQUOTE(JSON_EXTRACT(event.metadata, '$.version')) = :version",
        { version: 'face-verification-v1' },
      )
      .getOne();

    return Boolean(consentEvent);
  }

  private getBadge(user: any): string | null {
    if (!user?.isFaceVerified) return null;

    if (user.trustScore > 80) {
      return '⭐ کاربر ویژه تأیید شده';
    }
    return '✅ کاربر تأیید شده';
  }

  private async queueUpdate(userId: number) {
    // TODO: ارسال به صف برای به‌روزرسانی سرویس‌های دیگه
    this.logger.log(`User ${userId} verification queued for updates`);
  }
}
