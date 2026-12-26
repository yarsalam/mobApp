import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AdminApiGuard } from '../../guards/api-key.guard';
import { AdminActorGuard } from '../../guards/admin-actor.guard';
import { Report, ReportStatus } from '../../../report-block/entities/report.entity';
import { ReportBlockService } from '../../../report-block/report-block.service';
import { AdminUserBlockService } from '../../../admin-user-block/admin-user-block.service';

type AdminActorRequest = Request & { adminActorId?: number };

@Controller('admin-api/safety/reports')
@UseGuards(AdminApiGuard)
export class SafetyReportsController {
  constructor(
    @InjectRepository(Report)
    private readonly reportRepo: Repository<Report>,
    private readonly reportBlockService: ReportBlockService,
    private readonly adminUserBlockService: AdminUserBlockService,
  ) {}

  private actorId(request: AdminActorRequest): number {
    const actorId = request.adminActorId;
    if (!Number.isSafeInteger(actorId) || !actorId || actorId <= 0) {
      throw new UnauthorizedException('Authenticated admin actor is required');
    }
    return actorId;
  }

  private validateActionBody(body: any) {
    if (!body || typeof body !== 'object') {
      throw new BadRequestException('A request body is required');
    }
    if (typeof body.reason !== 'string' || !body.reason.trim()) {
      throw new BadRequestException('A non-empty reason is required');
    }
    if (
      typeof body.operationId !== 'string' ||
      !body.operationId.trim() ||
      body.operationId.length > 96
    ) {
      throw new BadRequestException('operationId must contain 1 to 128 characters');
    }
  }

  @Get()
  async getAll(@Query('status') status?: string) {
    const where: any = {};
    if (status) where.status = status;
    return this.reportRepo.find({
      where,
      relations: ['reporter', 'reportedUser'],
    });
  }

  @UseGuards(AdminActorGuard)
  @Post(':id/confirm')
  async confirm(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @Req() request: AdminActorRequest,
  ) {
    const adminId = this.actorId(request);
    this.validateActionBody(body);
    await this.reportBlockService.confirmReport(id, String(adminId), {
      reason: body.reason.trim(),
      operationId: body.operationId,
    });
    return { success: true };
  }

  @UseGuards(AdminActorGuard)
  @Post(':id/reject')
  async reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @Req() request: AdminActorRequest,
  ) {
    const adminId = this.actorId(request);
    this.validateActionBody(body);
    await this.reportBlockService.rejectReport(id, String(adminId), {
      reason: body.reason.trim(),
      operationId: body.operationId,
    });
    return { success: true };
  }

  @UseGuards(AdminActorGuard)
  @Post(':id/block')
  async blockUser(
    @Param('id', ParseIntPipe) reportId: number,
    @Body() body: any,
    @Req() request: AdminActorRequest,
  ) {
    const adminId = this.actorId(request);
    this.validateActionBody(body);

    if (!Object.prototype.hasOwnProperty.call(body, 'endsAt')) {
      throw new BadRequestException('endsAt is required; use null for indefinite');
    }

    let endsAt: Date | null = null;
    if (body.endsAt !== null) {
      if (typeof body.endsAt !== 'string' || !body.endsAt.trim()) {
        throw new BadRequestException('endsAt must be an ISO date string or null');
      }
      endsAt = new Date(body.endsAt);
      if (Number.isNaN(endsAt.getTime())) {
        throw new BadRequestException('endsAt is invalid');
      }
      if (endsAt.getTime() <= Date.now()) {
        throw new BadRequestException('endsAt must be in the future');
      }
    }

    const report = await this.reportRepo.findOne({
      where: { id: reportId },
      relations: ['reportedUser'],
    });
    if (!report) throw new NotFoundException('Report not found');

    const result = await this.adminUserBlockService.createBlock({
      userId: report.reportedUser.id,
      actorType: 'admin',
      actorId: adminId,
      source: 'admin_report_action',
      reason: body.reason.trim(),
      endsAt,
      operationId: `admin-report:${reportId}:${body.operationId}`,
      metadata: { reportId },
    });

    await this.reportRepo.update(reportId, {
      status: ReportStatus.ACTIONTAKEN,
    });

    return { success: true, block: result.block, created: result.created };
  }

  @UseGuards(AdminActorGuard)
  @Post('blocks/:blockId/extend')
  async extendBlock(
    @Param('blockId', ParseIntPipe) blockId: number,
    @Body() body: any,
    @Req() request: AdminActorRequest,
  ) {
    const adminId = this.actorId(request);
    this.validateActionBody(body);
    if (typeof body.newEndsAt !== 'string') {
      throw new BadRequestException('newEndsAt must be an ISO date string');
    }
    const newEndsAt = new Date(body.newEndsAt);
    if (
      Number.isNaN(newEndsAt.getTime()) ||
      newEndsAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException('newEndsAt must be a valid future date');
    }

    const block = await this.adminUserBlockService.extendBlock({
      blockId,
      actorId: adminId,
      reason: body.reason.trim(),
      operationId: body.operationId,
      newEndsAt,
    });
    return { success: true, block };
  }

  @UseGuards(AdminActorGuard)
  @Post('blocks/:blockId/indefinite')
  async makeBlockIndefinite(
    @Param('blockId', ParseIntPipe) blockId: number,
    @Body() body: any,
    @Req() request: AdminActorRequest,
  ) {
    const adminId = this.actorId(request);
    this.validateActionBody(body);
    const block = await this.adminUserBlockService.makeBlockIndefinite({
      blockId,
      actorId: adminId,
      reason: body.reason.trim(),
      operationId: body.operationId,
    });
    return { success: true, block };
  }

  @UseGuards(AdminActorGuard)
  @Post('blocks/:blockId/revoke')
  async revokeBlock(
    @Param('blockId', ParseIntPipe) blockId: number,
    @Body() body: any,
    @Req() request: AdminActorRequest,
  ) {
    const adminId = this.actorId(request);
    this.validateActionBody(body);
    const block = await this.adminUserBlockService.revokeBlock({
      blockId,
      actorId: adminId,
      reason: body.reason.trim(),
      operationId: body.operationId,
    });
    return { success: true, block };
  }
}
