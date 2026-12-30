import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import {
  SupportTicket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '../entities/ticket.entity';
import { TicketEvent, TicketEventType } from '../entities/ticket-event.entity';
import { TicketMessage, MessageType } from '../entities/ticket-message.entity';

@Processor('ai-support')
@Injectable()
export class AiSupportProcessor extends WorkerHost {
  private readonly logger = new Logger(AiSupportProcessor.name);
  private readonly aiUrl =
    process.env.AI_SUPPORT_URL || 'http://ai_support:8016';

  constructor(
    @InjectRepository(SupportTicket)
    private ticketRepo: Repository<SupportTicket>,
    @InjectRepository(TicketEvent)
    private eventRepo: Repository<TicketEvent>,
    @InjectRepository(TicketMessage)
    private messageRepo: Repository<TicketMessage>,
    private http: HttpService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name === 'analyze-ticket') return this.analyzeTicket(job);
    if (job.name === 'ticket-feedback') return this.processFeedback(job);
    this.logger.warn(`Unknown job: ${job.name}`);
  }

  // ── analyze ────────────────────────────────────────────────────────────────

  private async analyzeTicket(job: Job) {
    const { ticketId, content, userId } = job.data;
    this.logger.log(`[Queue] analyze-ticket #${ticketId}`);

    try {
      const { data } = await firstValueFrom(
        this.http.post(`${this.aiUrl}/api/analyze`, {
          ticketId,
          content,
          userId,
          userTier: job.data.userTier ?? 'free',
          totalPurchases: job.data.totalPurchases ?? 0,
        }),
      );
      await this.applyAnalysis(ticketId, data.analysis);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`analyze-ticket #${ticketId} failed: ${message}`);
      // Re-throw so BullMQ can apply the configured retry/backoff policy.
      throw err;
    }
  }

  private async applyAnalysis(
    ticketId: number,
    analysis: Record<string, any>,
  ) {
    const ticket = await this.ticketRepo.findOne({ where: { id: ticketId } });
    if (!ticket) return;

    const catMap: Record<string, TicketCategory> = {
      technical: TicketCategory.TECHNICAL,
      billing: TicketCategory.BILLING,
      account: TicketCategory.ACCOUNT,
      feature_request: TicketCategory.FEATURE_REQUEST,
      report: TicketCategory.REPORT,
      other: TicketCategory.OTHER,
    };
    const priMap: Record<string, TicketPriority> = {
      urgent: TicketPriority.URGENT,
      high: TicketPriority.HIGH,
      medium: TicketPriority.MEDIUM,
      low: TicketPriority.LOW,
    };

    // Update ticket fields
    ticket.category = catMap[analysis.suggested_category] ?? ticket.category;
    ticket.priority = priMap[analysis.suggested_priority] ?? ticket.priority;
    ticket.aiConfidenceScore = analysis.confidence_score;
    ticket.keywords = analysis.keywords ?? [];
    if (analysis.reply_mode === 'human' && !ticket.assignedToId) {
      ticket.status = TicketStatus.ESCALATED;
    }
    ticket.aiSuggestions = {
      suggestedCategory: analysis.suggested_category,
      suggestedPriority: analysis.suggested_priority,
      similarTickets: analysis.similar_tickets ?? [],
      estimatedResolutionTime: analysis.estimated_resolution_hours,
      autoResponse: analysis.auto_response ?? null,
      replyMode: analysis.reply_mode ?? 'human',
      replyProvider: analysis.reply_provider ?? null,
      replyModelVersion: analysis.reply_model_version ?? null,
      replyReason: analysis.reply_reason ?? 'not_available',
      confidenceMethod: analysis.confidence_method ?? 'unknown',
    };
    ticket.sentimentAnalysis = {
      score: analysis.sentiment?.score ?? 0,
      label: analysis.sentiment?.label ?? 'neutral',
      emotions: analysis.sentiment?.emotions ?? [],
      urgencyScore: analysis.urgency_score ?? 0,
    };

    // SLA deadline (only set once)
    if (!ticket.slaDeadline && analysis.estimated_resolution_hours) {
      const d = new Date();
      d.setHours(d.getHours() + analysis.estimated_resolution_hours);
      ticket.slaDeadline = d;
    }

    await this.ticketRepo.save(ticket);

    if (
      analysis.reply_mode === 'auto' &&
      typeof analysis.auto_response === 'string' &&
      !ticket.assignedToId &&
      ticket.status !== TicketStatus.IN_PROGRESS
    ) {
      const latestAiMessage = await this.messageRepo.findOne({
        where: { ticket: { id: ticketId }, type: MessageType.AI },
        order: { createdAt: 'DESC' },
      });
      if (latestAiMessage?.content !== analysis.auto_response) {
        await this.messageRepo.save(this.messageRepo.create({
          ticket: { id: ticketId } as any,
          type: MessageType.AI,
          content: analysis.auto_response,
          isAIGenerated: true,
        }));
        await this.logEvent(ticketId, TicketEventType.AI_REPLIED, {
          provider: analysis.reply_provider ?? 'unknown',
          modelVersion: analysis.reply_model_version ?? 'unknown',
          reason: analysis.reply_reason ?? 'low_risk_supported_topic',
        });
      }
    } else if (analysis.reply_mode === 'human') {
      await this.logEvent(ticketId, TicketEventType.ESCALATED, {
        reason: analysis.reply_reason ?? 'human_review_required',
      });
    }

    await this.logEvent(ticketId, TicketEventType.AI_ANALYZED, {
      category: analysis.suggested_category,
      priority: analysis.suggested_priority,
      urgencyScore: analysis.urgency_score,
    });
  }

  // ── feedback ───────────────────────────────────────────────────────────────

  private async processFeedback(job: Job) {
    const { ticketId } = job.data;
    try {
      await firstValueFrom(
        this.http.post(`${this.aiUrl}/api/feedback`, job.data),
      );
      await this.logEvent(ticketId, TicketEventType.FEEDBACK_RECEIVED, {
        rating: job.data.rating,
      });
    } catch (err) {
      this.logger.error(`ticket-feedback #${ticketId} failed: ${err}`);
    }
  }

  // ── helpers ────────────────────────────────────────────────────────────────

  private async logEvent(
    ticketId: number,
    type: TicketEventType,
    meta?: Record<string, any>,
    actorId?: number,
  ) {
    try {
      await this.eventRepo.save(
        this.eventRepo.create({ ticketId, type, meta, actorId }),
      );
    } catch {}
  }
}
