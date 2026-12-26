import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  ParseIntPipe,
  Query,
  HttpCode,
  HttpStatus,
  Req,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { ModerationService } from './moderation.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../current-user/current-user.decorator';
import { AdminApiGuard } from 'src/admin-api/guards/api-key.guard';
import { AdminActorGuard } from 'src/admin-api/guards/admin-actor.guard';

@ApiTags('moderation')
@Controller('moderation')
export class ModerationController {
  constructor(private readonly moderationService: ModerationService) {}

  @Post('check')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'بررسی یک متن قبل از ارسال' })
  @ApiResponse({ status: 200, description: 'نتیجه بررسی برگردانده شد' })
  async checkMessage(
    @CurrentUser('sub') userId: number,
    @Body() body: { text: string; receiverId: number; operationId?: string },
    @Req() req: any,
  ) {
    const result = await this.moderationService.moderateMessage(
      body.text,
      userId,
      body.receiverId,
      { ip: req.ip, userAgent: req.headers['user-agent'] },
      false,
      body.operationId,
      'preview',
    );

    return {
      success: true,
      data: {
        allowed: result.action === 'allow' && result.severity === 'low',
        requiresConfirmation:
          result.action !== 'block' && result.severity === 'medium',
        blocked: result.action === 'block',
        severity: result.severity,
        ...(process.env.NODE_ENV === 'development' && {
          flags: result.flags,
          confidence: result.confidence,
        }),
      },
    };
  }

  @Post('check-async')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'بررسی در پس‌زمینه (برای پیام‌های قدیمی)' })
  async checkMessageAsync(
    @CurrentUser('sub') userId: number,
    @Body() body: { text: string; receiverId: number; messageId?: number },
  ) {
    await this.moderationService.moderateMessageAsync(
      body.text,
      userId,
      body.receiverId,
      body.messageId,
    );
    return { success: true, message: 'بررسی در صف قرار گرفت' };
  }

    @Get('user/:userId/risk')
  @UseGuards(AdminApiGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'دریافت ریسک کاربر' })
  async getUserRisk(@Param('userId', ParseIntPipe) userId: number) {
    const risk = await this.moderationService.getUserRiskProfile(userId);
    return { success: true, data: risk };
  }

    @Get('stats/daily')
  @UseGuards(AdminApiGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'آمار روزانه' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  async getDailyStats(@Query('days') days: number = 7) {
    const stats = await this.moderationService.getDailyStats(days);
    return { success: true, data: stats };
  }

    @Get('high-risk-users')
  @UseGuards(AdminApiGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'لیست کاربران پرخطر' })
  async getHighRiskUsers(
    @Query('limit') limit: number = 20,
    @Query('minSeverity') minSeverity: string = 'high',
  ) {
    const users = await this.moderationService.getHighRiskUsers(
      limit,
      minSeverity,
    );
    return { success: true, data: users };
  }

  @Post('user/:userId/unblock')
  @UseGuards(AdminApiGuard, AdminActorGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'رفع محدودیت کاربر' })
  async unblockUser(
    @Param('userId', ParseIntPipe) userId: number,
    @Req() request: { adminActorId?: number },
    @Body() body: { operationId?: string },
  ) {
    const actorId = request.adminActorId;
    if (typeof actorId !== 'number' || !Number.isSafeInteger(actorId) || actorId <= 0) {
      throw new UnauthorizedException('Verified admin actor is required');
    }

    const operationId = body?.operationId;
    if (
      typeof operationId !== 'string' ||
      operationId.trim().length === 0 ||
      operationId.trim().length > 128
    ) {
      throw new BadRequestException('A valid operationId is required');
    }

    const result = await this.moderationService.unblockUser(
      userId,
      actorId,
      operationId,
    );
    return {
      success: result.unblocked,
      data: result,
      message: result.unblocked
        ? 'محدودیت محتوایی کاربر رفع شد'
        : 'وضعیت حساب نیازمند بررسی جداگانه ادمین است',
    };
  }

    @Get('reports/export')
  @UseGuards(AdminApiGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'خروجی اکسل گزارش‌ها' })
  async exportReports(@Query('start') start: Date, @Query('end') end: Date) {
    const csv = await this.moderationService.exportReportsToCsv(
      new Date(start),
      new Date(end),
    );
    return { success: true, data: csv };
  }

  @Get('health')
  async healthCheck() {
    const health = await this.moderationService.healthCheck();
    return { success: true, data: health };
  }
}
