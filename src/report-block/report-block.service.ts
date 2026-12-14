import { Injectable, Logger, BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import { createHash } from 'crypto';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, MoreThan, Repository } from 'typeorm';
import { Block } from './entities/block.entity';
import { Report, ReportStatus } from './entities/report.entity';
import { AdminReportAction } from './entities/admin-report-action.entity';
import { CreateReportDto } from './dto/create-report.dto';
import { UserEventService } from '../user-event/user-event.service';
import { RedisService } from '../redis/redis.service';
import { TrustScoreService } from 'src/trust/trust-score.service';
import { User } from 'src/users/entities/user.entity';
import { FeatureStoreService } from 'src/feature-store/feature-store.service';
import { EventType } from 'src/user-event/type/event-type.enum';
import { AdminUserBlockService } from 'src/admin-user-block/admin-user-block.service';

type ReportAdminAction = {
  reason: string;
  operationId: string;
};

@Injectable()
export class ReportBlockService {
  private readonly logger = new Logger(ReportBlockService.name);

  constructor(
    @InjectRepository(Block)
    private readonly blockRepo: Repository<Block>,

    @InjectRepository(Report)
    private readonly reportRepo: Repository<Report>,

    @InjectRepository(AdminReportAction)
    private readonly adminReportActionRepo: Repository<AdminReportAction>,

    private readonly dataSource: DataSource,

    private readonly userEventService: UserEventService,
    private readonly featureStore: FeatureStoreService,
    private readonly trustScoreService: TrustScoreService,

    private readonly redis: RedisService,

    @InjectRepository(User)
    private readonly userRepo: Repository<User>,

    private readonly adminUserBlockService: AdminUserBlockService,
  ) {}

  async blockUser(userId: number, targetId: number) {
    const exists = await this.blockRepo.findOne({
      where: { user: { id: userId }, targetUser: { id: targetId } },
    });
    if (exists) return exists;

    const blockCountKey = `block:count:${userId}`;
    const count = parseInt((await this.redis.get(blockCountKey)) || '0');
    if (count >= 10) {
      throw new BadRequestException(
        'شما نمی‌توانید بیش از ۵ بار در ۲۴ ساعت بلاک کنید',
      );
    }
    await this.redis.incr(blockCountKey);
    if (count === 0) {
      await this.redis.expire(blockCountKey, 86400); // 24 ساعت
    }

    const block = this.blockRepo.create({
      user: { id: userId },
      targetUser: { id: targetId },
    });
    const saved = await this.blockRepo.save(block);
    await this.redis.del(`relation:${userId}:${targetId}`);
    await this.redis.del(`relation:${targetId}:${userId}`);
    // 🆕 لاگ رویداد
    await this.userEventService.log({
      userId,
      type: EventType.USER_BLOCKED, // باید در EventType وجود داشته باشد
      targetUserId: targetId,
      metadata: { source: 'manual' },
    });

    return saved;
  }

  async unblockUser(userId: number, targetId: number) {
    const block = await this.blockRepo.findOne({
      where: { user: { id: userId }, targetUser: { id: targetId } },
    });

    if (!block) return { deleted: false };

    await this.blockRepo.remove(block);

    await this.redis.del(`relation:${userId}:${targetId}`);
    await this.redis.del(`relation:${targetId}:${userId}`);

    await this.userEventService.log({
      userId,
      type: EventType.USER_UNBLOCKED,
      targetUserId: targetId,
      metadata: { source: 'manual' },
    });

    return { deleted: true };
  }

  async reportUser(dto: CreateReportDto & { reporterId: number }) {
    const reporterId = dto.reporterId;

    // ✅ حالا TypeScript می‌دونه reporterId از نوع number قطعیه
    if (
      typeof reporterId !== 'number' ||
      !Number.isSafeInteger(reporterId) ||
      reporterId <= 0
    ) {
      throw new BadRequestException('Invalid reporter ID');
    }

    const reportedUserId = Number(dto.reportedUserId);

    if (!Number.isSafeInteger(reportedUserId) || reportedUserId <= 0) {
      throw new BadRequestException('شناسه کاربر گزارش‌شده معتبر نیست');
    }

    if (reporterId === reportedUserId) {
      throw new BadRequestException('امکان گزارش‌کردن حساب خودتان وجود ندارد');
    }

    if (
      typeof dto.reason !== 'string' ||
      !['abuse', 'spam', 'fake', 'inappropriate_message', 'other'].includes(
        dto.reason,
      )
    ) {
      throw new BadRequestException('دلیل گزارش معتبر نیست');
    }

    if (
      dto.message !== undefined &&
      (typeof dto.message !== 'string' || dto.message.length > 2000)
    ) {
      throw new BadRequestException('متن گزارش بیش از حد مجاز است');
    }

    // از این نقطه، منطق موجود پیدا کردن گزارش قبلی،
    // اعتبارسنجی سهمیه و ساخت گزارش را ادامه بده.
    // برای گزارش قبلی هم validateReport باید اجرا شود.

    // ۱. چک وجود گزارش قبلی
    const existing = await this.reportRepo.findOne({
      where: {
        reporter: { id: dto.reporterId },
        reportedUser: { id: dto.reportedUserId },
      },
      order: { createdAt: 'DESC' },
    });

    if (existing) {
      const isValid = await this.validateReport(
        dto.reporterId,
        dto.reportedUserId,
      );
      if (!isValid) {
        throw new BadRequestException(
          'گزارش معتبر نیست یا محدودیت روزانه دارید',
        );
      }
      // بروزرسانی
      existing.reason = dto.reason;
      existing.message = dto.message ?? existing.message;
      existing.status = ReportStatus.PENDING;
      existing.confirmed = false;
      existing.confirmedBy = null;
      existing.confirmedAt = null;
      await this.reportRepo.save(existing);

      if (dto.blockUser) {
        await this.blockUser(dto.reporterId, dto.reportedUserId);
      }

      await this.userEventService.log({
        userId: dto.reporterId,
        type: EventType.USER_REPORTED,
        targetUserId: dto.reportedUserId,
        metadata: { reportId: existing.id, reason: dto.reason, isUpdate: true },
      });

      return existing;
    }

    // ۲. اعتبارسنجی (فقط برای گزارش جدید)
    const isValid = await this.validateReport(
      dto.reporterId,
      dto.reportedUserId,
    );
    if (!isValid) {
      throw new BadRequestException('گزارش معتبر نیست یا محدودیت روزانه دارید');
    }

    // ۳. ایجاد گزارش جدید
    const report = this.reportRepo.create({
      reporter: { id: dto.reporterId },
      reportedUser: { id: dto.reportedUserId },
      reason: dto.reason,
      message: dto.message,
      messageId: dto.messageId,
      status: ReportStatus.PENDING,
    });
    const saved = await this.reportRepo.save(report);

    if (dto.blockUser) {
      await this.blockUser(dto.reporterId, dto.reportedUserId);
    }

    await this.userEventService.log({
      userId: dto.reporterId,
      type: EventType.USER_REPORTED,
      targetUserId: dto.reportedUserId,
      metadata: {
        reportId: saved.id,
        reason: dto.reason,
        hasBlock: dto.blockUser,
      },
    });

    // Automatic admin blocking is evaluated only after an admin confirms
    // a report. A newly submitted report must never trigger an auto-block.
    return saved;
  }

  async confirmReport(
    reportId: number,
    adminId: string,
    action: ReportAdminAction,
  ): Promise<Report> {
    this.validateAdminReportIdentity(reportId, adminId, action);

    const normalizedAdminId = adminId.trim();
    const normalizedAction = {
      reason: action.reason.trim(),
      operationId: action.operationId.trim(),
    };

    const result = await this.executeAdminReportAction(
      reportId,
      normalizedAdminId,
      normalizedAction,
      'confirm',
    );

    // These external effects intentionally happen after the database commit.
    // A retry with the same receipt replays the result and retries this repair.
    await this.trustScoreService.calculateTrustScore(result.reportedUser.id);
    await this.redis.del(`trust:${result.reportedUser.id}`);

    return result;
  }

  async rejectReport(
    reportId: number,
    adminId: string,
    action: ReportAdminAction,
  ): Promise<Report> {
    this.validateAdminReportIdentity(reportId, adminId, action);

    return this.executeAdminReportAction(
      reportId,
      adminId.trim(),
      {
        reason: action.reason.trim(),
        operationId: action.operationId.trim(),
      },
      'reject',
    );
  }

  private validateAdminReportIdentity(
    reportId: number,
    adminId: string,
    action: ReportAdminAction,
  ): void {
    if (!Number.isSafeInteger(reportId) || reportId <= 0) {
      throw new BadRequestException('Invalid report ID');
    }

    if (
      typeof adminId !== 'string' ||
      !adminId.trim() ||
      adminId.trim().length > 128
    ) {
      throw new BadRequestException('A valid admin actor ID is required');
    }

    this.validateAdminReportAction(action);
  }

  private serializeAdminReportResult(report: Report): Record<string, unknown> {
    return {
      id: report.id,
      reporter: report.reporter ? { id: report.reporter.id } : null,
      reportedUser: report.reportedUser ? { id: report.reportedUser.id } : null,
      reason: report.reason,
      message: report.message ?? null,
      messageId: report.messageId ?? null,
      status: report.status,
      confirmed: report.confirmed,
      confirmedBy: report.confirmedBy ?? null,
      confirmedAt: report.confirmedAt
        ? new Date(report.confirmedAt).toISOString()
        : null,
      createdAt: report.createdAt
        ? new Date(report.createdAt).toISOString()
        : null,
    };
  }

  private restoreAdminReportResult(
    result: Record<string, unknown>,
  ): Report {
    return {
      ...result,
      confirmedAt: result.confirmedAt
        ? new Date(String(result.confirmedAt))
        : null,
      createdAt: result.createdAt
        ? new Date(String(result.createdAt))
        : new Date(0),
    } as Report;
  }

  private resolveAdminReportReceipt(
    receipt: AdminReportAction,
    requestHash: string,
    reportId: number,
    actionType: 'confirm' | 'reject',
  ): Report {
    if (
      receipt.requestHash !== requestHash ||
      receipt.reportId !== reportId ||
      receipt.actionType !== actionType
    ) {
      throw new ConflictException(
        'The operation ID has already been used with a different request',
      );
    }

    if (receipt.status !== 'completed' || !receipt.result) {
      throw new ConflictException('The previous report action is incomplete');
    }

    return this.restoreAdminReportResult(receipt.result);
  }

  private isDuplicateReceiptError(error: unknown): boolean {
    const value = error as {
      code?: string;
      errno?: number;
      driverError?: { code?: string; errno?: number };
    };

    const code = value?.driverError?.code ?? value?.code;
    const errno = value?.driverError?.errno ?? value?.errno;

    return (
      code === 'ER_DUP_ENTRY' ||
      code === '23505' ||
      errno === 1062
    );
  }

  private async executeAdminReportAction(
    reportId: number,
    adminId: string,
    action: ReportAdminAction,
    actionType: 'confirm' | 'reject',
  ): Promise<Report> {
    const requestHash = createHash('sha256')
      .update(
        JSON.stringify({
          actorId: adminId,
          reportId,
          actionType,
          reason: action.reason,
        }),
      )
      .digest('hex');

    const findMatchingReceipt = async (
      manager: EntityManager,
      lockForCurrentRead = false,
    ): Promise<Report | null> => {
      const receipts = manager.getRepository(AdminReportAction);
      const receipt = await receipts.findOne({
        where: {
          actorId: adminId,
          operationId: action.operationId,
        },
        ...(lockForCurrentRead
          ? { lock: { mode: 'pessimistic_write' as const } }
          : {}),
      });

      return receipt
        ? this.resolveAdminReportReceipt(
            receipt,
            requestHash,
            reportId,
            actionType,
          )
        : null;
    };

    let result: Report;

    try {
      result = await this.dataSource.transaction(async (manager) => {
        const reports = manager.getRepository(Report);
        const receipts = manager.getRepository(AdminReportAction);

        // Fast replay path. The receipt is checked again after locking the report.
        const existingReceipt = await findMatchingReceipt(manager);
        if (existingReceipt) return existingReceipt;

        const report = await reports.findOne({
          where: { id: reportId },
          relations: ['reporter', 'reportedUser'],
          lock: { mode: 'pessimistic_write' },
        });

        if (!report) {
          throw new NotFoundException('Report not found');
        }

        // A concurrent retry may have committed while this transaction waited.
        const receiptAfterLock = await findMatchingReceipt(manager, true);
        if (receiptAfterLock) return receiptAfterLock;

        if (report.status !== ReportStatus.PENDING) {
          throw new ConflictException(
            'This report has already been processed',
          );
        }

        if (!report.reporter?.id || !report.reportedUser?.id) {
          throw new ConflictException(
            'The report is missing its reporter or reported user',
          );
        }

        if (actionType === 'confirm') {
          report.status = ReportStatus.CONFIRMED;
          report.confirmed = true;
          report.confirmedBy = adminId;
          report.confirmedAt = new Date();
        } else {
          report.status = ReportStatus.REJECTED;
          report.confirmed = false;
          report.confirmedBy = null;
          report.confirmedAt = null;
        }

        const savedReport = await reports.save(report);

        if (actionType === 'confirm') {
          const cutoff = new Date(
            Date.now() - 30 * 24 * 60 * 60 * 1000,
          );

          const confirmedReports = await reports.find({
            where: {
              reportedUser: { id: savedReport.reportedUser.id },
              status: ReportStatus.CONFIRMED,
              confirmed: true,
              createdAt: MoreThan(cutoff),
            },
            relations: ['reporter'],
          });

          const distinctReporterIds = new Set(
            confirmedReports
              .map((item) => item.reporter?.id)
              .filter(
                (id): id is number =>
                  Number.isSafeInteger(id) && id > 0,
              ),
          );

          if (distinctReporterIds.size >= 3) {
            const startsAt = savedReport.confirmedAt ?? new Date();
            const endsAt = new Date(
              startsAt.getTime() + 3 * 24 * 60 * 60 * 1000,
            );

            await this.adminUserBlockService.createBlockWithManager(
              manager,
              {
                userId: savedReport.reportedUser.id,
                actorType: 'system',
                actorId: null,
                source: 'multiple_confirmed_reports',
                reason:
                  'Three distinct reporters submitted confirmed reports within 30 days',
                startsAt,
                endsAt,
                operationId: `auto-report-block:${savedReport.id}`,
                metadata: {
                  triggeringReportId: savedReport.id,
                  distinctReporterCount: distinctReporterIds.size,
                  windowDays: 30,
                  defaultDurationDays: 3,
                },
              },
            );
          }
        }

        await this.userEventService.logWithManager(manager, {
          userId: savedReport.reportedUser.id,
          type:
            actionType === 'confirm'
              ? EventType.REPORT_CONFIRMED
              : EventType.REPORT_REJECTED,
          idempotencyKey:
            actionType === 'confirm'
              ? `report-confirmed:${reportId}`
              : `report-rejected:${reportId}`,
          targetUserId: savedReport.reporter.id,
          metadata: {
            reportId,
            reason: savedReport.reason,
            adminId,
            adminActionReason: action.reason,
            operationId: action.operationId,
          },
        });

        const snapshot = this.serializeAdminReportResult(savedReport);
        await receipts.save(
          receipts.create({
            actorId: adminId,
            operationId: action.operationId,
            reportId,
            actionType,
            requestHash,
            status: 'completed',
            result: snapshot,
          }),
        );

        return this.restoreAdminReportResult(snapshot);
      });
    } catch (error) {
      if (!this.isDuplicateReceiptError(error)) {
        throw error;
      }

      // Handles the unique-key race when the same actor reuses an operation ID
      // concurrently against different report rows.
      const receipt = await this.adminReportActionRepo.findOne({
        where: {
          actorId: adminId,
          operationId: action.operationId,
        },
      });

      if (!receipt) throw error;

      result = this.resolveAdminReportReceipt(
        receipt,
        requestHash,
        reportId,
        actionType,
      );
    }

    return result;
  }

  private validateAdminReportAction(action: ReportAdminAction): void {
    if (
      !action ||
      typeof action.reason !== 'string' ||
      !action.reason.trim() ||
      action.reason.trim().length > 2000 ||
      typeof action.operationId !== 'string' ||
      !action.operationId.trim() ||
      action.operationId.trim().length > 96
    ) {
      throw new BadRequestException('Invalid admin report action');
    }
  }

  async getReports(
    status?: 'pending' | 'confirmed' | 'rejected',
  ): Promise<Report[]> {
    const where: any = {};
    if (status) where.status = status;

    return this.reportRepo.find({
      where,
      relations: ['reporter', 'reportedUser'],
      order: { createdAt: 'DESC' },
    });
  }

  async isBlocked(userId: number, targetId: number): Promise<boolean> {
    const found = await this.blockRepo.findOne({
      where: [
        { user: { id: userId }, targetUser: { id: targetId } },
        { user: { id: targetId }, targetUser: { id: userId } },
      ],
    });
    return !!found;
  }

  async getBlockedUserIds(userId: number): Promise<number[]> {
    const blocks = await this.blockRepo.find({
      where: { user: { id: userId } },
      relations: ['targetUser'],
    });
    return blocks.map((b) => b.targetUser.id);
  }

  private async validateReport(
    reporterId: number,
    reportedId: number,
  ): Promise<boolean> {
    // 1. محدودیت روزانه
    const dailyKey = `report:daily:${reporterId}:${new Date().toISOString().split('T')[0]}`;
    const dailyCount = await this.redis.incr(dailyKey);
    if (dailyCount === 1) {
      await this.redis.expire(dailyKey, 86400);
    }
    if (dailyCount > 5) {
      return false; // بیش از ۵ گزارش در روز
    }

    // 3. اعتماد گزارش‌دهنده
    const reporterTrust =
      await this.trustScoreService.calculateTrustScore(reporterId);
    if (reporterTrust < 40) {
      return false; // کاربر کم‌اعتماد
    }

    return true;
  }

  async getReportsAgainst(userId: number): Promise<Report[]> {
    return this.reportRepo.find({
      where: {
        reportedUser: { id: userId },
        confirmed: true,
        status: ReportStatus.CONFIRMED,
      },
    });
  }
}
