import { AiSupportProcessor } from './ai-support.processor';
import { SupportTicket, TicketStatus } from '../entities/ticket.entity';
import { TicketEvent, TicketEventType } from '../entities/ticket-event.entity';
import { TicketMessage, MessageType } from '../entities/ticket-message.entity';

describe('AiSupportProcessor AI reply lifecycle', () => {
  const makeProcessor = (
    existingReplyEvents: any[] = [],
    options: { status?: TicketStatus; latestUserMessage?: any } = {},
  ) => {
    const ticket = {
      id: 12,
      status: options.status,
      aiSuggestions: null,
      sentimentAnalysis: null,
      firstResponseAt: null,
      slaDeadline: null,
    };

    const ticketRepo = {
      findOne: jest.fn().mockResolvedValue(ticket),
      save: jest.fn().mockImplementation(async (value) => value),
      update: jest.fn(),
    };

    const messageRepo = {
      create: jest.fn((value) => value),
      save: jest.fn().mockImplementation(async (value) => ({
        ...value,
        id: 501,
        createdAt: new Date('2026-12-31T10:00:00.000Z'),
      })),
      find: jest.fn(),
      findOne: jest.fn().mockResolvedValue(
        options.latestUserMessage ?? { id: 101, type: MessageType.USER },
      ),
    };

    const transactionEventRepo = {
      find: jest.fn().mockResolvedValue(existingReplyEvents),
      create: jest.fn((value) => value),
      save: jest.fn().mockResolvedValue({}),
    };

    const transactionTicketRepo = {
      findOne: jest.fn().mockResolvedValue(ticket),
      save: jest.fn().mockImplementation(async (value) => value),
    };

    const manager = {
      getRepository: jest.fn((entity) => {
        if (entity === SupportTicket) return transactionTicketRepo;
        if (entity === TicketMessage) return messageRepo;
        if (entity === TicketEvent) return transactionEventRepo;
        throw new Error('Unexpected repository');
      }),
    };

    const dataSource = {
      transaction: jest.fn(async (callback) => callback(manager)),
    };

    const eventRepo = {
      create: jest.fn((value) => value),
      save: jest.fn().mockResolvedValue({}),
    };

    const processor = new AiSupportProcessor(
      ticketRepo as any,
      eventRepo as any,
      messageRepo as any,
      dataSource as any,
      {} as any,
      {} as any,
    );

    return {
      processor,
      ticket,
      ticketRepo,
      messageRepo,
      transactionEventRepo,
      transactionTicketRepo,
      dataSource,
      eventRepo,
    };
  };

  it('creates a visible AI message and records first response time', async () => {
    const ctx = makeProcessor();

    await (ctx.processor as any).applyAnalysis(
      12,
      {
        suggested_category: 'technical',
        suggested_priority: 'medium',
        confidence_score: null,
        confidence_method: 'llm_semantic_v1',
        auto_response: 'برای رفع مشکل، لطفاً برنامه را یک‌بار ببندید و دوباره باز کنید.',
        reply_mode: 'auto',
        reply_provider: 'cloudflare',
        reply_model_version: 'test-model',
        sentiment: null,
      },
      101,
      'job-101',
    );

    expect(ctx.messageRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MessageType.AI,
        content: 'برای رفع مشکل، لطفاً برنامه را یک‌بار ببندید و دوباره باز کنید.',
        sender: null,
        isAIGenerated: true,
        aiConfidence: null,
      }),
    );
    expect(ctx.messageRepo.save).toHaveBeenCalledTimes(1);
    expect(ctx.transactionTicketRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        firstResponseAt: new Date('2026-12-31T10:00:00.000Z'),
      }),
    );
    expect(ctx.transactionEventRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        type: TicketEventType.AI_REPLIED,
        meta: expect.objectContaining({
          sourceMessageId: 101,
          sourceJobId: 'job-101',
          messageId: 501,
        }),
      }),
    );
  });

  it('does not create a duplicate AI message when the job is retried', async () => {
    const ctx = makeProcessor([
      {
        meta: { sourceMessageId: 101, sourceJobId: 'job-101' },
      },
    ]);

    await (ctx.processor as any).applyAnalysis(
      12,
      {
        suggested_category: 'technical',
        suggested_priority: 'medium',
        auto_response: 'این پاسخ نباید دوباره ارسال شود.',
        reply_mode: 'auto',
      },
      101,
      'job-101',
    );

    expect(ctx.messageRepo.save).not.toHaveBeenCalled();
    expect(ctx.transactionEventRepo.save).not.toHaveBeenCalled();
    expect(ctx.transactionTicketRepo.save).not.toHaveBeenCalled();
  });

  it.each([TicketStatus.CLOSED, TicketStatus.RESOLVED])(
    'does not send an AI message when the ticket is %s',
    async (status) => {
      const ctx = makeProcessor([], { status });
      await (ctx.processor as any).applyAnalysis(12, {
        suggested_category: 'technical',
        suggested_priority: 'medium',
        auto_response: 'این پاسخ نباید ارسال شود.',
        reply_mode: 'auto',
      }, 101, 'job-101');

      expect(ctx.messageRepo.save).not.toHaveBeenCalled();
      expect(ctx.transactionEventRepo.save).not.toHaveBeenCalled();
      expect(ctx.transactionTicketRepo.save).not.toHaveBeenCalled();
    },
  );

  it('does not send a stale reply when a newer user message exists', async () => {
    const ctx = makeProcessor([], {
      latestUserMessage: { id: 102, type: MessageType.USER },
    });
    await (ctx.processor as any).applyAnalysis(12, {
      suggested_category: 'technical',
      suggested_priority: 'medium',
      auto_response: 'این پاسخ قدیمی نباید ارسال شود.',
      reply_mode: 'auto',
    }, 101, 'job-101');

    expect(ctx.messageRepo.save).not.toHaveBeenCalled();
    expect(ctx.transactionEventRepo.save).not.toHaveBeenCalled();
    expect(ctx.transactionTicketRepo.save).not.toHaveBeenCalled();
  });

  it('does not send a message for human-review cases', async () => {
    const ctx = makeProcessor();

    await (ctx.processor as any).applyAnalysis(
      12,
      {
        suggested_category: 'billing',
        suggested_priority: 'high',
        auto_response: null,
        reply_mode: 'human',
        reply_reason: 'sensitive_or_human_review',
      },
      101,
      'job-101',
    );

    expect(ctx.messageRepo.save).not.toHaveBeenCalled();
    expect(ctx.transactionEventRepo.save).not.toHaveBeenCalled();
  });

  it('propagates provider failures so BullMQ can retry the job', async () => {
    const providerError = new Error('provider unavailable');
    const llm = {
      askWithMetadata: jest.fn().mockRejectedValue(providerError),
    };

    const processor = new AiSupportProcessor(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      llm as any,
    );

    await expect(
      (processor as any).applySemanticAnalysis('خطای ورود', {}),
    ).rejects.toThrow('provider unavailable');

    expect(llm.askWithMetadata).toHaveBeenCalledTimes(1);
  });

  it('routes sensitive tickets to a human without calling the LLM', async () => {
    const llm = { askWithMetadata: jest.fn() };
    const processor = new AiSupportProcessor(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      llm as any,
    );

    const result = await (processor as any).applySemanticAnalysis(
      'برای پرداخت و بازپرداخت پول کمک می‌خواهم',
      {},
    );

    expect(result.reply_mode).toBe('human');
    expect(result.auto_response).toBeNull();
    expect(llm.askWithMetadata).not.toHaveBeenCalled();
  });
});
