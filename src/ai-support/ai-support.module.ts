import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { ScheduleModule } from '@nestjs/schedule';
import { HttpModule } from '@nestjs/axios';

import { SupportTicket } from './entities/ticket.entity';
import { TicketMessage } from './entities/ticket-message.entity';
import { TicketFeedback } from './entities/ticket-feedback.entity';
import { TicketEvent } from './entities/ticket-event.entity';
import { TicketService } from './services/ticket.service';
import { AiSupportProcessor } from './processors/ai-support.processor';
import { UserEventModule } from 'src/user-event/user-event.module';
import { TicketController } from './ticket.controller';
import { QueuesModule } from 'src/queues/queues.module';
import { OpenRouterClientService } from 'src/ai-assistant/llm/openrouter-client.service';

@Module({
  imports: [
    HttpModule.register({ timeout: 60_000, maxRedirects: 3 }),
    TypeOrmModule.forFeature([
      SupportTicket,
      TicketMessage,
      TicketFeedback,
      TicketEvent,
    ]),
    UserEventModule,
    QueuesModule,
  ],
  controllers: [TicketController],
  providers: [TicketService, AiSupportProcessor, OpenRouterClientService],
  exports: [TicketService],
})
export class AiSupportModule {}
