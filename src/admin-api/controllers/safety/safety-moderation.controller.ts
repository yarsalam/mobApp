import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import { AdminApiGuard } from '../../guards/api-key.guard';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ModerationLog } from '../../../moderation/entities/moderation-log.entity';
import { UserImage } from '../../../user_images/entities/user_image.entity';
import { Message } from '../../../message/entities/message.entity';

@Controller('admin-api/safety/moderation')
@UseGuards(AdminApiGuard)
export class SafetyModerationController {
  constructor(
    @InjectRepository(ModerationLog)
    private readonly modLogRepo: Repository<ModerationLog>,
    @InjectRepository(UserImage)
    private readonly imageRepo: Repository<UserImage>,
    @InjectRepository(Message)
    private readonly messageRepo: Repository<Message>,
  ) {}

  @Get('flagged-messages')
  async getFlaggedMessages() {
    return this.messageRepo.find({
      where: { moderationStatus: 'flagged' },
    });
  }

  @Post('approve/message/:id')
  async approveMessage(
    @Param('id', ParseIntPipe) id: number,
    @Body('adminId') adminId?: number,
  ) {
    await this.messageRepo.update(id, { moderationStatus: 'approved' });

    await this.modLogRepo.save(
      this.modLogRepo.create({
        userId: adminId,
        action: 'approve_message',
        targetId: id,
        targetType: 'message',
        createdAt: new Date(),
      } as any),
    );

    return { success: true };
  }

  @Post('reject/message/:id')
  async rejectMessage(
    @Param('id', ParseIntPipe) id: number,
    @Body('adminId') adminId?: number,
  ) {
    await this.messageRepo.update(id, { moderationStatus: 'rejected' });

    await this.modLogRepo.save(
      this.modLogRepo.create({
        userId: adminId,
        action: 'reject_message',
        targetId: id,
        targetType: 'message',
        createdAt: new Date(),
      } as any),
    );

    return { success: true };
  }


  @Get('stats')
  async getStats() {
    const [totalImages, flaggedImages] = await Promise.all([
      this.imageRepo.count(),
      this.imageRepo.count({ where: { moderationStatus: 'flagged' } }),
    ]);
    return { totalImages, flaggedImages };
  }

  @Get('logs/:userId')
  async getLogsForUser(@Param('userId', ParseIntPipe) userId: number) {
    return this.modLogRepo.find({ where: { userId } });
  }
}
