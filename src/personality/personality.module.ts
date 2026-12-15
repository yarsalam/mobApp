import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { Personality } from './entities/personality.entity';
import { Payment } from '../payments/entities/payment.entity';
import { User } from '../users/entities/user.entity';
import { Message } from '../message/entities/message.entity';
import { SupportTicket } from '../ai-support/entities/ticket.entity';
import { TicketMessage } from '../ai-support/entities/ticket-message.entity';
import { AssistantConversation } from '../ai-assistant/entities/assistant-conversation.entity';
import { AssistantMessage } from '../ai-assistant/entities/assistant-message.entity';
import { OpenRouterClientService } from '../ai-assistant/llm/openrouter-client.service';
import { RedisModule } from '../redis/redis.module';
import { PersonalityController } from './personality.controller';
import { PersonalityService } from './personality.service';
import { PersonalityAIClient } from './services/personality-ai-client.service';
import { PersonalityWeightService } from './services/personality-weight.service';
import { PersonalityLearningService } from './services/personality-learning.service';
import { PersonalityEvidenceService } from './services/personality-evidence.service';
import { PersonalityCombinationService } from './services/personality-combination.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Personality, Payment, User, Message, SupportTicket, TicketMessage, AssistantConversation, AssistantMessage]),
    HttpModule.register({ timeout: 5000 }),
    RedisModule,
  ],
  controllers: [PersonalityController],
  providers: [
    PersonalityService,
    PersonalityAIClient,
    PersonalityWeightService,
    PersonalityLearningService,
    PersonalityEvidenceService,
    PersonalityCombinationService,
    OpenRouterClientService,
  ],
  exports: [PersonalityService, PersonalityCombinationService],
})
export class PersonalityModule {}
