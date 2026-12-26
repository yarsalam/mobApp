import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';

import { ReportBlockService } from './report-block.service';
import { ReportBlockController } from './report-block.controller';
import { SafetyReportsController } from '../admin-api/controllers/safety/safety-reports.controller';
import { AdminApiGuard } from '../admin-api/guards/api-key.guard';
import { Report, ReportStatus } from './entities/report.entity';
import { AdminReportAction } from './entities/admin-report-action.entity';
import { EventType } from '../user-event/type/event-type.enum';

describe('QA-02 Batch 2 — Block / Report / Admin Safety', () => {
  let service: any;
  let blockRepo: any;
  let reportRepo: any;
  let redis: any;
  let userEventService: any;
  let trustScoreService: any;

  beforeEach(() => {
    blockRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((value: any) => ({ ...value })),
      save: jest.fn(async (value: any) => ({ ...value, id: 11 })),
      remove: jest.fn(async () => undefined),
    };

    reportRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((value: any) => ({ ...value })),
      save: jest.fn(async (value: any) => ({ ...value, id: 77 })),
      update: jest.fn(async () => ({ affected: 1 })),
    };

    redis = {
      get: jest.fn(async () => '0'),
      incr: jest.fn(async () => 1),
      expire: jest.fn(async () => 1),
      del: jest.fn(async () => 1),
    };

    userEventService = {
      log: jest.fn(async () => undefined),
    };

    trustScoreService = {
      calculateTrustScore: jest.fn(async () => 80),
      shouldAutoBlock: jest.fn(async () => false),
    };

    // Isolated unit instance: no Nest application or database connection.
    service = Object.create(ReportBlockService.prototype);
    Object.assign(service, {
      blockRepo,
      reportRepo,
      redis,
      userEventService,
      trustScoreService,
      userRepo: {
        findOne: jest.fn(),
        save: jest.fn(),
      },
    });
  });

  describe('COM-013 — Block / Unblock', () => {
    it('creates a block, invalidates both relation cache directions and logs the event', async () => {
      blockRepo.findOne.mockResolvedValue(null);

      const result = await service.blockUser(12, 34);

      expect(blockRepo.create).toHaveBeenCalledWith({
        user: { id: 12 },
        targetUser: { id: 34 },
      });
      expect(blockRepo.save).toHaveBeenCalledTimes(1);
      expect(redis.incr).toHaveBeenCalledWith('block:count:12');
      expect(redis.expire).toHaveBeenCalledWith('block:count:12', 86400);
      expect(redis.del).toHaveBeenCalledWith('relation:12:34');
      expect(redis.del).toHaveBeenCalledWith('relation:34:12');
      expect(userEventService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 12,
          type: EventType.USER_BLOCKED,
          targetUserId: 34,
        }),
      );
      expect(result.id).toBe(11);
    });

    it('does not create a duplicate block or consume the daily block counter', async () => {
      const existing = { id: 5, user: { id: 12 }, targetUser: { id: 34 } };
      blockRepo.findOne.mockResolvedValue(existing);

      const result = await service.blockUser(12, 34);

      expect(result).toBe(existing);
      expect(blockRepo.create).not.toHaveBeenCalled();
      expect(blockRepo.save).not.toHaveBeenCalled();
      expect(redis.incr).not.toHaveBeenCalled();
    });

    it('rejects a new block when the Redis daily counter reaches the implemented limit', async () => {
      blockRepo.findOne.mockResolvedValue(null);
      redis.get.mockResolvedValue('10');

      await expect(service.blockUser(12, 34)).rejects.toBeInstanceOf(
        BadRequestException,
      );

      expect(blockRepo.save).not.toHaveBeenCalled();
    });

    it('removes an existing block, invalidates both caches and logs unblock', async () => {
      const existing = { id: 5 };
      blockRepo.findOne.mockResolvedValue(existing);

      const result = await service.unblockUser(12, 34);

      expect(blockRepo.remove).toHaveBeenCalledWith(existing);
      expect(redis.del).toHaveBeenCalledWith('relation:12:34');
      expect(redis.del).toHaveBeenCalledWith('relation:34:12');
      expect(userEventService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 12,
          type: EventType.USER_UNBLOCKED,
          targetUserId: 34,
        }),
      );
      expect(result).toEqual({ deleted: true });
    });

    it('returns deleted false when the block does not exist', async () => {
      blockRepo.findOne.mockResolvedValue(null);

      await expect(service.unblockUser(12, 34)).resolves.toEqual({
        deleted: false,
      });

      expect(blockRepo.remove).not.toHaveBeenCalled();
      expect(userEventService.log).not.toHaveBeenCalled();
    });

    it('returns only target IDs belonging to the authenticated blocker', async () => {
      blockRepo.find.mockResolvedValue([
        { targetUser: { id: 34 } },
        { targetUser: { id: 56 } },
      ]);

      await expect(service.getBlockedUserIds(12)).resolves.toEqual([34, 56]);

      expect(blockRepo.find).toHaveBeenCalledWith({
        where: { user: { id: 12 } },
        relations: ['targetUser'],
      });
    });
  });

  describe('COM-015 — User reporting', () => {
    it('rejects self-report before querying or saving a report', async () => {
      await expect(
        service.reportUser({
          reporterId: 12,
          reportedUserId: 12,
          reason: 'spam',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(reportRepo.findOne).not.toHaveBeenCalled();
      expect(reportRepo.save).not.toHaveBeenCalled();
    });

    it('rejects a reason outside the service allowlist', async () => {
      await expect(
        service.reportUser({
          reporterId: 12,
          reportedUserId: 34,
          reason: 'harassment',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(reportRepo.save).not.toHaveBeenCalled();
    });

    it('creates a pending report after daily quota and trust validation', async () => {
      reportRepo.findOne.mockResolvedValue(null);

      const result = await service.reportUser({
        reporterId: 12,
        reportedUserId: 34,
        reason: 'spam',
        message: 'Synthetic QA report',
        messageId: 'qa-message-001',
      });

      expect(redis.incr).toHaveBeenCalled();
      expect(redis.expire).toHaveBeenCalled();
      expect(trustScoreService.calculateTrustScore).toHaveBeenCalledWith(12);
      expect(reportRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          reporter: { id: 12 },
          reportedUser: { id: 34 },
          reason: 'spam',
          status: ReportStatus.PENDING,
        }),
      );
      expect(reportRepo.save).toHaveBeenCalledTimes(1);
      expect(trustScoreService.shouldAutoBlock).not.toHaveBeenCalled();
      expect(userEventService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 12,
          type: EventType.USER_REPORTED,
          targetUserId: 34,
        }),
      );
      expect(result.id).toBe(77);
    });

    it('updates an existing report and returns it to pending review', async () => {
      const existing = {
        id: 88,
        reason: 'spam',
        message: 'Old report',
        status: ReportStatus.CONFIRMED,
      };
      reportRepo.findOne.mockResolvedValue(existing);

      const result = await service.reportUser({
        reporterId: 12,
        reportedUserId: 34,
        reason: 'abuse',
        message: 'Updated report',
      });

      expect(existing.reason).toBe('abuse');
      expect(existing.message).toBe('Updated report');
      expect(existing.status).toBe(ReportStatus.PENDING);
      expect(reportRepo.save).toHaveBeenCalledWith(existing);
      expect(result).toBe(existing);
      expect(trustScoreService.shouldAutoBlock).not.toHaveBeenCalled();
    });

    it('rejects a report when the daily quota is exceeded', async () => {
      reportRepo.findOne.mockResolvedValue(null);
      redis.incr.mockResolvedValue(6);

      await expect(
        service.reportUser({
          reporterId: 12,
          reportedUserId: 34,
          reason: 'spam',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(reportRepo.save).not.toHaveBeenCalled();
    });

    it('rejects a report when reporter trust score is below 40', async () => {
      reportRepo.findOne.mockResolvedValue(null);
      trustScoreService.calculateTrustScore.mockResolvedValue(39);

      await expect(
        service.reportUser({
          reporterId: 12,
          reportedUserId: 34,
          reason: 'spam',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(reportRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('COM-015 — Admin confirmation, rejection and automatic block', () => {
    const makeReport = (): any => ({
      id: 77,
      reporter: { id: 11 },
      reportedUser: { id: 34 },
      reason: 'spam',
      message: 'Synthetic report',
      messageId: 'qa-message-77',
      status: ReportStatus.PENDING,
      confirmed: false,
      confirmedBy: null,
      confirmedAt: null,
      createdAt: new Date('2026-12-10T10:00:00.000Z'),
    });

    let receiptRows: any[];
    let receiptRepo: any;
    let manager: any;
    let dataSource: any;
    let eventManager: any;

    beforeEach(() => {
      receiptRows = [];

      receiptRepo = {
        findOne: jest.fn(async (options: any) => {
          const where = options?.where ?? {};
          return receiptRows.find(
            (item) =>
              item.actorId === where.actorId &&
              item.operationId === where.operationId,
          ) ?? null;
        }),
        create: jest.fn((value: any) => ({ ...value })),
        save: jest.fn(async (value: any) => {
          const saved = { id: receiptRows.length + 1, ...value };
          receiptRows.push(saved);
          return saved;
        }),
      };

      reportRepo.findOne.mockReset();
      reportRepo.find.mockReset();
      reportRepo.save.mockReset();
      reportRepo.save.mockImplementation(async (value: any) => ({
        ...value,
        id: value.id ?? 77,
      }));

      eventManager = {};
      manager = {
        getRepository: jest.fn((entity: any) => {
          if (entity === Report) return reportRepo;
          if (entity === AdminReportAction) return receiptRepo;
          throw new Error(`Unexpected transaction repository: ${entity?.name}`);
        }),
      };

      dataSource = {
        transaction: jest.fn(async (callback: any) => callback(manager)),
      };

      userEventService.logWithManager = jest.fn(async () => true);

      service.dataSource = dataSource;
      service.adminReportActionRepo = receiptRepo;
      service.userEventService = userEventService;
      service.adminUserBlockService = {
        createBlockWithManager: jest.fn(async (_manager: any, input: any) => ({
          block: { id: 901, ...input },
          created: true,
        })),
      };
    });

    it('confirms a pending report atomically without auto-blocking fewer than three reporters', async () => {
      const report = makeReport();
      reportRepo.findOne.mockResolvedValue(report);
      reportRepo.find.mockResolvedValue([
        { reporter: { id: 11 } },
        { reporter: { id: 11 } },
        { reporter: { id: 12 } },
      ]);

      const result = await service.confirmReport(77, '17', {
        reason: 'Reviewed evidence',
        operationId: 'qa-confirm-77',
      });

      expect(result.status).toBe(ReportStatus.CONFIRMED);
      expect(result.confirmed).toBe(true);
      expect(receiptRows).toHaveLength(1);
      expect(receiptRows[0]).toEqual(
        expect.objectContaining({
          actorId: '17',
          operationId: 'qa-confirm-77',
          reportId: 77,
          actionType: 'confirm',
          status: 'completed',
        }),
      );
      expect(receiptRows[0].result).not.toHaveProperty('reporter.email');
      expect(service.adminUserBlockService.createBlockWithManager).not.toHaveBeenCalled();
      expect(userEventService.logWithManager).toHaveBeenCalledWith(
        manager,
        expect.objectContaining({
          userId: 34,
          type: EventType.REPORT_CONFIRMED,
          targetUserId: 11,
          idempotencyKey: 'report-confirmed:77',
          metadata: expect.objectContaining({
            reportId: 77,
            adminId: '17',
            adminActionReason: 'Reviewed evidence',
            operationId: 'qa-confirm-77',
          }),
        }),
      );
      expect(trustScoreService.calculateTrustScore).toHaveBeenCalledWith(34);
      expect(redis.del).toHaveBeenCalledWith('trust:34');
    });

    it('creates a three-day system block in the same transaction for three distinct reporters', async () => {
      const report = makeReport();
      reportRepo.findOne.mockResolvedValue(report);
      reportRepo.find.mockResolvedValue([
        { reporter: { id: 11 } },
        { reporter: { id: 12 } },
        { reporter: { id: 13 } },
        { reporter: { id: 13 } },
      ]);

      await service.confirmReport(77, '17', {
        reason: 'Reviewed evidence',
        operationId: 'qa-auto-block-confirm-77',
      });

      const calls =
        service.adminUserBlockService.createBlockWithManager.mock.calls;
      expect(calls).toHaveLength(1);
      expect(calls[0][0]).toBe(manager);
      expect(calls[0][1]).toEqual(
        expect.objectContaining({
          userId: 34,
          actorType: 'system',
          actorId: null,
          source: 'multiple_confirmed_reports',
          operationId: 'auto-report-block:77',
          metadata: expect.objectContaining({
            triggeringReportId: 77,
            distinctReporterCount: 3,
            windowDays: 30,
            defaultDurationDays: 3,
          }),
        }),
      );

      const duration =
        calls[0][1].endsAt.getTime() - calls[0][1].startsAt.getTime();
      expect(duration).toBe(3 * 24 * 60 * 60 * 1000);
    });

    it('replays the same operation without duplicating receipt, event or auto-block', async () => {
      const report = makeReport();
      reportRepo.findOne.mockResolvedValue(report);
      reportRepo.find.mockResolvedValue([
        { reporter: { id: 11 } },
        { reporter: { id: 12 } },
        { reporter: { id: 13 } },
      ]);

      const action = {
        reason: 'Reviewed evidence',
        operationId: 'qa-confirm-replay-77',
      };

      const first = await service.confirmReport(77, '17', action);
      const second = await service.confirmReport(77, '17', action);

      expect(second).toEqual(first);
      expect(receiptRows).toHaveLength(1);
      expect(reportRepo.save).toHaveBeenCalledTimes(1);
      expect(userEventService.logWithManager).toHaveBeenCalledTimes(1);
      expect(
        service.adminUserBlockService.createBlockWithManager,
      ).toHaveBeenCalledTimes(1);

      // Post-commit repair is retried even when the receipt is replayed.
      expect(trustScoreService.calculateTrustScore).toHaveBeenCalledTimes(2);
      expect(redis.del).toHaveBeenCalledWith('trust:34');
    });

    it('rejects reuse of an operation ID with a different reason', async () => {
      const report = makeReport();
      reportRepo.findOne.mockResolvedValue(report);
      reportRepo.find.mockResolvedValue([]);

      await service.confirmReport(77, '17', {
        reason: 'First review',
        operationId: 'qa-confirm-payload-conflict',
      });

      await expect(
        service.confirmReport(77, '17', {
          reason: 'Changed review',
          operationId: 'qa-confirm-payload-conflict',
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(receiptRows).toHaveLength(1);
      expect(reportRepo.save).toHaveBeenCalledTimes(1);
      expect(userEventService.logWithManager).toHaveBeenCalledTimes(1);
    });

    it('rejects a new operation on an already processed report', async () => {
      const report = makeReport();
      reportRepo.findOne.mockResolvedValue(report);
      reportRepo.find.mockResolvedValue([]);

      await service.confirmReport(77, '17', {
        reason: 'First review',
        operationId: 'qa-confirm-first-operation',
      });

      await expect(
        service.rejectReport(77, '18', {
          reason: 'Second review',
          operationId: 'qa-reject-second-operation',
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(receiptRows).toHaveLength(1);
      expect(reportRepo.save).toHaveBeenCalledTimes(1);
    });

    it('rejects a pending report and records its event and receipt atomically', async () => {
      const report = makeReport();
      report.confirmed = true;
      report.confirmedBy = 'old-admin';
      report.confirmedAt = new Date('2026-12-10T12:00:00.000Z');
      reportRepo.findOne.mockResolvedValue(report);

      const result = await service.rejectReport(77, '18', {
        reason: 'Insufficient evidence',
        operationId: 'qa-reject-77',
      });

      expect(result.status).toBe(ReportStatus.REJECTED);
      expect(result.confirmed).toBe(false);
      expect(result.confirmedBy).toBeNull();
      expect(result.confirmedAt).toBeNull();
      expect(receiptRows).toHaveLength(1);
      expect(receiptRows[0].actionType).toBe('reject');
      expect(userEventService.logWithManager).toHaveBeenCalledWith(
        manager,
        expect.objectContaining({
          userId: 34,
          type: EventType.REPORT_REJECTED,
          targetUserId: 11,
          idempotencyKey: 'report-rejected:77',
          metadata: expect.objectContaining({
            reportId: 77,
            adminId: '18',
            adminActionReason: 'Insufficient evidence',
            operationId: 'qa-reject-77',
          }),
        }),
      );
      expect(trustScoreService.calculateTrustScore).not.toHaveBeenCalled();
    });

    it('validates report ID consistently for confirmation and rejection', async () => {
      await expect(
        service.confirmReport(0, '17', {
          reason: 'Review',
          operationId: 'qa-invalid-confirm',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.rejectReport(-1, '17', {
          reason: 'Review',
          operationId: 'qa-invalid-reject',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(dataSource.transaction).not.toHaveBeenCalled();
    });
  });

  describe('COM-013 / COM-015 — JWT identity enforcement', () => {
    it('overrides a client-supplied reporterId with the authenticated JWT identity', async () => {
      const reportService = {
        reportUser: jest.fn(async (value: any) => value),
      };
      const controller = new ReportBlockController(reportService as any);

      await controller.report(
        { user: { id: 21 } },
        {
          reporterId: 999,
          reportedUserId: 34,
          reason: 'spam',
        } as any,
      );

      expect(reportService.reportUser).toHaveBeenCalledWith(
        expect.objectContaining({
          reporterId: 21,
          reportedUserId: 34,
          reason: 'spam',
        }),
      );
    });

    it('uses JWT sub when user.id is absent', async () => {
      const reportService = {
        getBlockedUserIds: jest.fn(async () => [34]),
      };
      const controller = new ReportBlockController(reportService as any);

      await expect(
        controller.getBlockedUsers({ user: { sub: '21' } }),
      ).resolves.toEqual({ data: [34] });

      expect(reportService.getBlockedUserIds).toHaveBeenCalledWith(21);
    });

    it('rejects missing or invalid authenticated identity', async () => {
      const controller = new ReportBlockController({} as any);

      await expect(
        controller.getBlockedUsers({ user: {} }),
      ).rejects.toBeInstanceOf(ForbiddenException);

      await expect(
        controller.getBlockedUsers({ user: { id: '0' } }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('COM-016 — Admin report actions and API-key guard', () => {
    let adminController: SafetyReportsController;
    let adminReportRepo: any;
    let reportBlockService: any;
    let adminUserBlockService: any;

    const actorRequest = { adminActorId: 17 } as any;

    beforeEach(() => {
      adminReportRepo = {
        find: jest.fn(async () => []),
        findOne: jest.fn(async () => ({
          id: 77,
          reportedUser: { id: 34 },
        })),
        update: jest.fn(async () => ({ affected: 1 })),
      };

      reportBlockService = {
        confirmReport: jest.fn(async () => ({ id: 77 })),
        rejectReport: jest.fn(async () => ({ id: 77 })),
      };

      adminUserBlockService = {
        createBlock: jest.fn(async (input: any) => ({
          block: { id: 90, ...input },
          created: true,
        })),
        extendBlock: jest.fn(async (input: any) => ({ id: input.blockId })),
        makeBlockIndefinite: jest.fn(async (input: any) => ({ id: input.blockId })),
        revokeBlock: jest.fn(async (input: any) => ({ id: input.blockId })),
      };

      adminController = new SafetyReportsController(
        adminReportRepo,
        reportBlockService,
        adminUserBlockService,
      );
    });

    it('lists reports and applies the requested status filter', async () => {
      await adminController.getAll('pending');

      expect(adminReportRepo.find).toHaveBeenCalledWith({
        where: { status: 'pending' },
        relations: ['reporter', 'reportedUser'],
      });
    });

    it('confirms a report using the authenticated admin actor', async () => {
      await expect(
        adminController.confirm(77, { reason: 'Reviewed evidence', operationId: 'qa-controller-confirm-77' }, actorRequest),
      ).resolves.toEqual({ success: true });

      expect(reportBlockService.confirmReport).toHaveBeenCalledWith(77, '17', {
        reason: 'Reviewed evidence',
        operationId: 'qa-controller-confirm-77',
      });
    });

    it('rejects a report using the authenticated admin actor', async () => {
      await expect(
        adminController.reject(77, { reason: 'Insufficient evidence', operationId: 'qa-controller-reject-77' }, actorRequest),
      ).resolves.toEqual({ success: true });

      expect(reportBlockService.rejectReport).toHaveBeenCalledWith(77, '17', {
        reason: 'Insufficient evidence',
        operationId: 'qa-controller-reject-77',
      });
    });

    it('rejects an invalid or missing admin actor', async () => {
      await expect(
        adminController.confirm(77, { reason: 'Reviewed evidence', operationId: 'qa-invalid-actor' }, { adminActorId: 0 } as any),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(reportBlockService.confirmReport).not.toHaveBeenCalled();
    });

    it('returns NotFound when an admin tries to block for a missing report', async () => {
      adminReportRepo.findOne.mockResolvedValue(null);

      await expect(
        adminController.blockUser(
          77,
          {
            reason: 'policy violation',
            operationId: 'qa-block-missing',
            endsAt: '2030-01-01T00:00:00.000Z',
          },
          actorRequest,
        ),
      ).rejects.toThrow('Report not found');

      expect(adminUserBlockService.createBlock).not.toHaveBeenCalled();
    });

    it('creates an admin block using the authenticated actor, not a body actor', async () => {
      const body = {
        adminId: 999,
        reason: 'confirmed safety violation',
        operationId: 'qa-block-001',
        endsAt: '2030-01-01T00:00:00.000Z',
      };

      await adminController.blockUser(77, body, actorRequest);

      expect(adminUserBlockService.createBlock).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 34,
          actorType: 'admin',
          actorId: 17,
          source: 'admin_report_action',
          reason: 'confirmed safety violation',
          endsAt: new Date(body.endsAt),
          operationId: 'admin-report:77:qa-block-001',
        }),
      );

      expect(adminReportRepo.update).toHaveBeenCalledWith(77, {
        status: ReportStatus.ACTIONTAKEN,
      });
    });

    it('requires an explicit endsAt choice for an admin block', async () => {
      await expect(
        adminController.blockUser(
          77,
          {
            reason: 'policy violation',
            operationId: 'qa-block-no-end',
          },
          actorRequest,
        ),
      ).rejects.toThrow('endsAt is required');

      expect(adminUserBlockService.createBlock).not.toHaveBeenCalled();
    });

    it('supports an explicitly indefinite admin block', async () => {
      await adminController.blockUser(
        77,
        {
          reason: 'serious policy violation',
          operationId: 'qa-block-indefinite',
          endsAt: null,
        },
        actorRequest,
      );

      expect(adminUserBlockService.createBlock).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: 17,
          endsAt: null,
        }),
      );
    });

    it('revokes a block through the dedicated admin action', async () => {
      await adminController.revokeBlock(
        90,
        {
          reason: 'review completed',
          operationId: 'qa-revoke-001',
        },
        actorRequest,
      );

      expect(adminUserBlockService.revokeBlock).toHaveBeenCalledWith({
        blockId: 90,
        actorId: 17,
        reason: 'review completed',
        operationId: 'qa-revoke-001',
      });
    });

    it('allows the configured internal API key', () => {
      const previous = process.env.INTERNAL_API_KEY;
      process.env.INTERNAL_API_KEY = 'qa-internal-key';

      const request = { headers: { 'x-api-key': 'qa-internal-key' } };
      const context: any = {
        switchToHttp: () => ({
          getRequest: () => request,
        }),
      };

      try {
        expect(new AdminApiGuard().canActivate(context)).toBe(true);
      } finally {
        if (previous === undefined) delete process.env.INTERNAL_API_KEY;
        else process.env.INTERNAL_API_KEY = previous;
      }
    });

    it('rejects a missing or incorrect internal API key', () => {
      const previous = process.env.INTERNAL_API_KEY;
      process.env.INTERNAL_API_KEY = 'qa-internal-key';

      const context: any = {
        switchToHttp: () => ({
          getRequest: () => ({ headers: { 'x-api-key': 'wrong-key' } }),
        }),
      };

      try {
        expect(() => new AdminApiGuard().canActivate(context)).toThrow(
          UnauthorizedException,
        );
      } finally {
        if (previous === undefined) delete process.env.INTERNAL_API_KEY;
        else process.env.INTERNAL_API_KEY = previous;
      }
    });
  });
});
