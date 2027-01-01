import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AiAssistantService } from './ai-assistant.service';
import { AiProductFeaturesService } from './ai-product-features.service';
import { SendMessageDto } from './dto/send-message.dto';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { IcebreakersDto } from './dto/icebreakers.dto';
import { GetUser } from 'src/auth/decorator/get-user/get-user.decorator';
import { StartConversationDto } from './dto/start-conversation.dto';
import { SuggestReplyDto } from './dto/suggest-reply.dto';
import { RewriteMessageDto } from './dto/rewrite-message.dto';

/**
 * همه endpointها با JwtAuthGuard محافظت می‌شوند.
 * userId همیشه از JWT گرفته می‌شود — نه از URL param.
 */
@Controller('ai-assistant')
@UseGuards(JwtAuthGuard) // ← Guard روی کل controller
export class AiAssistantController {
  constructor(
    private readonly assistant: AiAssistantService,
    private readonly productFeatures: AiProductFeaturesService,
  ) {}


  /** AI-027: optional completeness guidance based only on non-sensitive profile fields. */
  @Get('profile-completeness-guidance')
  getProfileCompletenessGuidance(@GetUser('id') userId: number) {
    return this.productFeatures.getProfileCompletenessGuidance(userId);
  }
  /** AI-023: analyze only the authenticated user's own visible profile fields. */
  @Post('self-profile-analysis')
  async analyzeOwnProfile(
    @GetUser('id') userId: number,
    @Body() body: { consent: boolean },
  ) {
    if (body?.consent !== true) {
      throw new BadRequestException('Explicit consent is required for this analysis');
    }
    return this.productFeatures.analyzeOwnProfile(userId);
  }
  /** AI-024: Explain only fields visible on the public profile. */
  @Post('profile-explanation')
  async explainProfile(
    @GetUser('id') userId: number,
    @Body() body: { targetUserId: number },
  ) {
    return this.productFeatures.explainProfile(userId, Number(body.targetUserId));
  }

  /** AI-026: Compare only explicitly shared, visible profile attributes. */
  @Post('compatibility-explanation')
  async explainCompatibility(
    @GetUser('id') userId: number,
    @Body() body: { targetUserId: number },
  ) {
    return this.productFeatures.explainCompatibility(userId, Number(body.targetUserId));
  }

  /** AI-025: Summarize the authenticated user's approved, visible chat messages. */
  @Post('conversation-summary')
  async summarizeConversation(
    @GetUser('id') userId: number,
    @Body() body: { targetUserId: number },
  ) {
    return this.productFeatures.summarizeConversation(userId, Number(body.targetUserId));
  }

  // ─── Advice ───────────────────────────────────────────────────────────────

  /** GET /ai-assistant/advice */
  @Get('advice')
  async getAdvice(@GetUser('id') userId: number) {
    return this.assistant.getAdvice(userId);
  }

  /** GET /ai-assistant/guidance */
  @Get('guidance')
  async getNextGuidance(@GetUser('id') userId: number) {
    return this.assistant.getNextGuidance(userId);
  }

  /** GET /ai-assistant/optimization-plan */
  @Get('optimization-plan')
  async getOptimizationPlan(@GetUser('id') userId: number) {
    return this.assistant.getOptimizationPlan(userId);
  }

  /** GET /ai-assistant/problems */
  @Get('problems')
  async getUserProblems(@GetUser('id') userId: number) {
    return this.assistant.getUserProblems(userId);
  }

  // ─── Conversation ─────────────────────────────────────────────────────────

  /** POST /ai-assistant/conversations */
  @Post('conversations')
  async startConversation(
    @GetUser('id') userId: number,
    @Body() body: StartConversationDto,
  ) {
    return this.assistant.startConversation(userId, body.initialMessage);
  }

  /** GET /ai-assistant/conversations */
  @Get('conversations')
  async listConversations(@GetUser('id') userId: number) {
    return this.assistant.listConversationsForUser(userId);
  }

  /** GET /ai-assistant/conversations/:convId */
  @Get('conversations/:convId')
  async getConversation(
    @GetUser('id') userId: number,
    @Param('convId', ParseIntPipe) convId: number,
  ) {
    // ownership check داخل service انجام می‌شود
    return this.assistant.getConversation(convId, userId);
  }

  /** POST /ai-assistant/conversations/:convId/messages */
  @Post('conversations/:convId/messages')
  async sendMessage(
    @GetUser('id') userId: number,
    @Param('convId', ParseIntPipe) convId: number,
    @Body() dto: SendMessageDto,
  ) {
    return this.assistant.userSendsMessage(convId, userId, dto.message);
  }

  /** POST /ai-assistant/conversations/:convId/messages/:messageId/retry */
  @Post('conversations/:convId/messages/:messageId/retry')
  async retryMessage(
    @GetUser('id') userId: number,
    @Param('convId', ParseIntPipe) convId: number,
    @Param('messageId', ParseIntPipe) messageId: number,
  ) {
    return this.assistant.retryMessage(convId, userId, messageId);
  }

  // ─── Premium Features ─────────────────────────────────────────────────────

  /** POST /ai-assistant/icebreakers */
  @Post('icebreakers')
  async getIcebreakers(
    @GetUser('id') userId: number,
    @Body() dto: IcebreakersDto,
  ) {
    return this.assistant.getIcebreakers(userId, dto.targetUserId);
  }

  /** POST /ai-assistant/rewrite-message — returns a draft, never sends it. */
  @Post('rewrite-message')
  async rewriteMessage(
    @GetUser('id') userId: number,
    @Body() body: RewriteMessageDto,
  ) {
    return this.assistant.rewriteMessage(
      userId,
      body.targetUserId,
      body.message,
    );
  }

  /**
   * POST /ai-assistant/suggest-reply
   * ← Fix: convId اضافه شد تا history مکالمه در دسترس باشد
   */
  @Post('suggest-reply')
  async suggestReply(
    @GetUser('id') userId: number,
    @Body() body: SuggestReplyDto,
  ) {
    const reply = await this.assistant.suggestReply(
      userId,
      body.convId,
      body.message,
      body.targetUserId,
    );

    return { reply };
  }
}
