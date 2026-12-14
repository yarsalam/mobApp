import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { BullModule } from '@nestjs/bullmq';

import { ModerationService } from './moderation.service';
import { ModerationController } from './moderation.controller';
import { ModerationProcessor } from './moderation.processor';
import { ModerationLog } from './entities/moderation-log.entity';
import { ModerationPenaltyState } from './entities/moderation-penalty-state.entity';
import { ModerationPenaltyEvent } from './entities/moderation-penalty-event.entity';
import { ModerationPenaltyService } from './moderation-penalty.service';
import { User } from '../users/entities/user.entity';
import { Message } from '../message/entities/message.entity';
import { UserEventModule } from '../user-event/user-event.module';
import { NotificationModule } from 'src/notification/notification.module';
import { AdminActorGuard } from '../admin-api/guards/admin-actor.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([ModerationLog, ModerationPenaltyState, ModerationPenaltyEvent, User, Message]),
    HttpModule.register({ timeout: 5000, maxRedirects: 3 }),
    BullModule.registerQueue({ name: 'moderation' }),
    UserEventModule,
    NotificationModule,
  ],
  controllers: [ModerationController],
  providers: [ModerationService, ModerationProcessor, ModerationPenaltyService, AdminActorGuard],
  exports: [ModerationService, ModerationPenaltyService],
})
export class ModerationModule {}
