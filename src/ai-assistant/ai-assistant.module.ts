import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';

import { PhaseModule } from '../phase/phase.module';
import { AiImageModule } from '../ai-image/ai-image.module';
import { ProfileVisitorsModule } from '../profile-visitors/profile-visitors.module';
import { UserMetricsModule } from '../user-metrics/user-metrics.module';
import { FeedModule } from '../feed/feed.module';
import { AiSupportModule } from '../ai-support/ai-support.module';
import { UserEventModule } from '../user-event/user-event.module';
import { PaymentsModule } from '../payments/payments.module';
import { InteractionsModule } from 'src/interaction/interaction.module';
import { RelationStatusModule } from 'src/relation-status/relation-status.module';
import { FeatureStoreModule } from '../feature-store/feature-store.module';
import { TrustModule } from '../trust/trust.module';
import { QueuesModule } from 'src/queues/queues.module';
import { PersonalityModule } from '../personality/personality.module';
import { ModerationModule } from '../moderation/moderation.module';
// RedisModule is @Global() — نیازی به import صریح نیست،
// اما RedisService باید در providers این ماژول در دسترس باشد.
// چون QdrantModule و RedisModule هر دو Global هستند، inject مستقیم کار می‌کند.

import { AiAssistantController } from './ai-assistant.controller';
import { AiAssistantService } from './ai-assistant.service';
import { AiProductFeaturesService } from './ai-product-features.service';
import { AssistantConversation } from './entities/assistant-conversation.entity';
import { AssistantMessage } from './entities/assistant-message.entity';
import { ProfileVisitor } from 'src/profile-visitors/entities/profile-visitor.entity';
import { User } from 'src/users/entities/user.entity';
import { Message } from 'src/message/entities/message.entity';
import { SupportTicket } from 'src/ai-support/entities/ticket.entity';
import { TicketFeedback } from 'src/ai-support/entities/ticket-feedback.entity';
import { TicketMessage } from 'src/ai-support/entities/ticket-message.entity';

import { ProblemDetectorService } from './analyzers/problem-detector.service';
import { GuidanceGeneratorService } from './guidance/guidance-generator.service';
import { PhaseOptimizerService } from './optimizers/phase-optimizer.service';
import { UserContextService } from './context/user-context.service';
import { OpenRouterClientService } from './llm/openrouter-client.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AssistantConversation,
      AssistantMessage,
      ProfileVisitor,
      SupportTicket,
      TicketFeedback,
      TicketMessage,
      User,
      Message,
    ]),
    QueuesModule, // ← Bull queues (phase-check, ai-support)
    HttpModule,
    PhaseModule,
    AiImageModule,
    InteractionsModule,
    ProfileVisitorsModule,
    UserMetricsModule,
    FeedModule,
    AiSupportModule,
    UserEventModule,
    PaymentsModule,
    RelationStatusModule,
    ModerationModule,
    FeatureStoreModule,
    TrustModule,
		PersonalityModule,
  ],
  controllers: [AiAssistantController],
  providers: [
    AiAssistantService,
    AiProductFeaturesService,
    ProblemDetectorService,
    GuidanceGeneratorService,
    PhaseOptimizerService,
    UserContextService,
    OpenRouterClientService,
    // TicketService از AiSupportModule export می‌شود
  ],
  exports: [AiAssistantService, GuidanceGeneratorService],
})
export class AiAssistantModule {}
