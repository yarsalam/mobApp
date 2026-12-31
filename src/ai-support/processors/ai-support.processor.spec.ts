import { of, throwError } from 'rxjs';
import { AiSupportProcessor } from './ai-support.processor';
import {
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '../entities/ticket.entity';

describe('AiSupportProcessor semantic ticket analysis', () => {
  const baseAnalysis = {
    suggested_category: null,
    suggested_priority: null,
    confidence_score: null,
    confidence_method: 'llm_semantic_pending',
    sentiment: {
      label: null,
      score: null,
      emotions: [],
      method: null,
    },
    keywords: ['برنامه'],
    estimated_resolution_hours: null,
    urgency_score: null,
  };

  const createHarness = (options?: {
    content?: string;
    llmResponse?: string;
    llmError?: Error;
    httpError?: Error;
  }) => {
    const httpError = options?.httpError;
    const llmError = options?.llmError;
    const ticket: any = {
      id: 101,
      category: TicketCategory.OTHER,
      priority: TicketPriority.MEDIUM,
      status: TicketStatus.OPEN,
      assignedToId: null,
      firstResponseAt: null,
      aiConfidenceScore: null,
      aiSuggestions: null,
      sentimentAnalysis: null,
      keywords: [],
      slaDeadline: null,
    };

    const ticketRepo = {
      findOne: jest.fn().mockResolvedValue(ticket),
      save: jest.fn().mockImplementation(async (value) => value),
    };
    const eventRepo = {
      create: jest.fn().mockImplementation((value) => value),
      save: jest.fn().mockResolvedValue({}),
    };
    const http = {
      post: jest.fn().mockReturnValue(
        httpError
          ? throwError(() => httpError)
          : of({ data: { analysis: baseAnalysis } }),
      ),
    };
    const llm = {
      askWithMetadata: jest.fn().mockImplementation(async () => {
        if (llmError) throw llmError;
        return {
          content: options?.llmResponse ??
            JSON.stringify({
              category: 'technical',
              priority: 'high',
              can_auto_reply: true,
              reply: 'لطفاً نسخه برنامه و مدل دستگاه را بررسی و ارسال کنید.',
            }),
          provider: 'Cloudflare Workers AI',
          modelVersion: 'Cloudflare Workers AI:@cf/meta/llama-3.1-8b-instruct',
        };
      }),
    };

    const processor = new AiSupportProcessor(
      ticketRepo as any,
      eventRepo as any,
      http as any,
      llm as any,
    );

    const job: any = {
      name: 'analyze-ticket',
      data: {
        ticketId: 101,
        content: options?.content ?? 'برنامه هنگام باز شدن بسته می‌شود',
        userId: 7,
      },
    };

    return { processor, ticket, ticketRepo, eventRepo, http, llm, job };
  };

  it('uses semantic LLM output instead of Python keyword categories', async () => {
    const { processor, ticket, llm, job } = createHarness();

    await processor.process(job);

    expect(llm.askWithMetadata).toHaveBeenCalledTimes(1);
    expect(ticket.category).toBe(TicketCategory.TECHNICAL);
    expect(ticket.priority).toBe(TicketPriority.HIGH);
    expect(ticket.aiConfidenceScore).toBeNull();
    expect(ticket.aiSuggestions.autoResponse).toContain('نسخه برنامه');
    expect(ticket.aiSuggestions.autoResponseSource).toBe('llm');
    expect(ticket.aiSuggestions.replyProvider).toBe('Cloudflare Workers AI');
    expect(ticket.aiSuggestions.replyModelVersion).toBe(
      'Cloudflare Workers AI:@cf/meta/llama-3.1-8b-instruct',
    );
    expect(ticket.sentimentAnalysis).toBeNull();
    expect(ticket.firstResponseAt).toBeNull();
  });

  it('routes sensitive billing tickets to a human without calling the LLM', async () => {
    const { processor, ticket, llm, job } = createHarness({
      content: 'پول از حساب بانکی من کسر شده است',
    });

    await processor.process(job);

    expect(llm.askWithMetadata).not.toHaveBeenCalled();
    expect(ticket.category).toBe(TicketCategory.BILLING);
    expect(ticket.status).toBe(TicketStatus.ESCALATED);
    expect(ticket.aiSuggestions.autoResponse).toBeNull();
    expect(ticket.aiSuggestions.replyReason).toBe(
      'sensitive_or_human_review',
    );
  });

  it('does not fabricate classification or reply when LLM is unavailable', async () => {
    const { processor, ticket, llm, job } = createHarness({
      llmError: new Error('provider unavailable'),
    });

    await processor.process(job);

    expect(llm.askWithMetadata).toHaveBeenCalledTimes(1);
    expect(ticket.category).toBe(TicketCategory.OTHER);
    expect(ticket.priority).toBe(TicketPriority.MEDIUM);
    expect(ticket.aiConfidenceScore).toBeNull();
    expect(ticket.aiSuggestions.suggestedCategory).toBeNull();
    expect(ticket.aiSuggestions.suggestedPriority).toBeNull();
    expect(ticket.aiSuggestions.autoResponse).toBeNull();
    expect(ticket.aiSuggestions.confidenceMethod).toBe('llm_unavailable');
    expect(ticket.status).toBe(TicketStatus.ESCALATED);
  });

  it('stores the generated suggestion without posting an AI message or setting firstResponseAt', async () => {
    const { processor, ticket, ticketRepo, job } = createHarness();

    await processor.process(job);

    expect(ticketRepo.save).toHaveBeenCalledTimes(1);
    expect(ticket.firstResponseAt).toBeNull();
    expect(ticket.aiSuggestions.autoResponseGenerated).toBe(true);
  });

  it('rethrows Python analysis errors so BullMQ can retry', async () => {
    const { processor, http, job } = createHarness({
      httpError: new Error('AI analysis endpoint unavailable'),
    });

    await expect(processor.process(job)).rejects.toThrow(
      'AI analysis endpoint unavailable',
    );
    expect(http.post).toHaveBeenCalledTimes(1);
  });
});
