import { AiSupportProcessor } from './ai-support.processor';
import { throwError } from 'rxjs';

describe('AiSupportProcessor AI reply lifecycle', () => {
  it('posts a safe AI reply as a ticket message and records its provider', async () => {
    const ticket = {
      id: 12,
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
    const eventRepo = {
      create: jest.fn((value) => value),
      save: jest.fn().mockResolvedValue({}),
    };
    const messageRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((value) => value),
      save: jest.fn().mockImplementation(async (value) => value),
    };
    const http = {};
    const processor = new AiSupportProcessor(ticketRepo as any, eventRepo as any, messageRepo as any, http as any);
    await (processor as any).applyAnalysis(12, {
      suggested_category: 'technical',
      suggested_priority: 'medium',
      confidence_score: 0.6,
      confidence_method: 'weighted_rule_evidence_v1',
      auto_response: 'پاسخ پیشنهادی',
      reply_mode: 'auto',
      reply_provider: 'groq',
      reply_model_version: 'llama-3.1-8b-instant',
      reply_reason: 'low_risk_supported_topic',
      sentiment: { label: 'neutral', score: 0.5, confidence: 0.35, method: 'keyword_heuristic' },
    });

    expect(ticketRepo.save).toHaveBeenCalledWith(expect.objectContaining({
      aiSuggestions: expect.objectContaining({
        autoResponse: 'پاسخ پیشنهادی',
        replyMode: 'auto',
        replyProvider: 'groq',
      }),
    }));
    expect(messageRepo.save).toHaveBeenCalledWith(expect.objectContaining({
      type: 'ai',
      content: 'پاسخ پیشنهادی',
      isAIGenerated: true,
    }));
    expect(ticketRepo.update).not.toHaveBeenCalled();
    expect(eventRepo.save).toHaveBeenCalled();
  });
  it('escalates tickets when AI requires a human', async () => {
    const ticket = {
      id: 13,
      assignedToId: null,
      status: 'open',
      aiSuggestions: null,
      sentimentAnalysis: null,
      firstResponseAt: null,
      slaDeadline: null,
    };
    const ticketRepo = {
      findOne: jest.fn().mockResolvedValue(ticket),
      save: jest.fn().mockImplementation(async (value) => value),
    };
    const eventRepo = {
      create: jest.fn((value) => value),
      save: jest.fn().mockResolvedValue({}),
    };
    const messageRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((value) => value),
      save: jest.fn().mockImplementation(async (value) => value),
    };
    const processor = new AiSupportProcessor(
      ticketRepo as any, eventRepo as any, messageRepo as any, {} as any,
    );

    await (processor as any).applyAnalysis(13, {
      suggested_category: 'billing',
      suggested_priority: 'high',
      confidence_score: 0.7,
      confidence_method: 'weighted_rule_evidence_v1',
      auto_response: null,
      reply_mode: 'human',
      reply_reason: 'sensitive_or_human_review',
      sentiment: { label: 'negative', score: 0.8, confidence: 0.35, method: 'keyword_heuristic' },
    });

    expect(ticketRepo.save).toHaveBeenCalledWith(expect.objectContaining({
      status: 'escalated',
      aiSuggestions: expect.objectContaining({ replyMode: 'human' }),
    }));
    expect(messageRepo.save).not.toHaveBeenCalled();
    expect(eventRepo.save).toHaveBeenCalled();
  });

  it('rethrows Python API failures so BullMQ can retry the job', async () => {
    const http = {
      post: jest.fn().mockReturnValue(
        throwError(() => new Error('python unavailable')),
      ),
    };
    const processor = new AiSupportProcessor(
      {} as any, {} as any, {} as any, http as any,
    );

    await expect((processor as any).analyzeTicket({
      data: { ticketId: 14, content: 'مشکل ورود', userId: 2 },
    })).rejects.toThrow('python unavailable');
    expect(http.post).toHaveBeenCalledWith(
      expect.stringContaining('/api/analyze'),
      expect.objectContaining({ ticketId: 14, userId: 2 }),
    );
  });

  it('does not save the same latest AI response twice', async () => {
    const ticket = {
      id: 15,
      aiSuggestions: null,
      sentimentAnalysis: null,
      slaDeadline: null,
    };
    const ticketRepo = {
      findOne: jest.fn().mockResolvedValue(ticket),
      save: jest.fn().mockImplementation(async (value) => value),
    };
    const eventRepo = {
      create: jest.fn((value) => value),
      save: jest.fn().mockResolvedValue({}),
    };
    const messageRepo = {
      findOne: jest.fn().mockResolvedValue({ content: 'پاسخ یکسان' }),
      create: jest.fn((value) => value),
      save: jest.fn(),
    };
    const processor = new AiSupportProcessor(
      ticketRepo as any, eventRepo as any, messageRepo as any, {} as any,
    );

    await (processor as any).applyAnalysis(15, {
      suggested_category: 'other',
      suggested_priority: 'medium',
      auto_response: 'پاسخ یکسان',
      reply_mode: 'auto',
      reply_provider: 'cloudflare',
    });

    expect(messageRepo.save).not.toHaveBeenCalled();
    expect(eventRepo.create).toHaveBeenCalledTimes(1);
  });

  it('does not escalate or overwrite the status of an assigned ticket', async () => {
    const ticket = {
      id: 16,
      assignedToId: 77,
      status: 'in_progress',
      aiSuggestions: null,
      sentimentAnalysis: null,
      slaDeadline: null,
    };
    const ticketRepo = {
      findOne: jest.fn().mockResolvedValue(ticket),
      save: jest.fn().mockImplementation(async (value) => value),
    };
    const eventRepo = {
      create: jest.fn((value) => value),
      save: jest.fn().mockResolvedValue({}),
    };
    const messageRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((value) => value),
      save: jest.fn(),
    };
    const processor = new AiSupportProcessor(
      ticketRepo as any, eventRepo as any, messageRepo as any, {} as any,
    );

    await (processor as any).applyAnalysis(16, {
      suggested_category: 'billing',
      suggested_priority: 'high',
      auto_response: null,
      reply_mode: 'human',
      reply_reason: 'model_escalation_required',
    });

    expect(ticketRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'in_progress', assignedToId: 77 }),
    );
    expect(messageRepo.save).not.toHaveBeenCalled();
  });

  it('does not post an automatic AI reply over an assigned ticket', async () => {
    const ticket = {
      id: 17,
      assignedToId: 77,
      status: 'in_progress',
      aiSuggestions: null,
      sentimentAnalysis: null,
      slaDeadline: null,
    };
    const ticketRepo = {
      findOne: jest.fn().mockResolvedValue(ticket),
      save: jest.fn().mockImplementation(async (value) => value),
    };
    const eventRepo = {
      create: jest.fn((value) => value),
      save: jest.fn().mockResolvedValue({}),
    };
    const messageRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((value) => value),
      save: jest.fn(),
    };
    const processor = new AiSupportProcessor(
      ticketRepo as any, eventRepo as any, messageRepo as any, {} as any,
    );

    await (processor as any).applyAnalysis(17, {
      suggested_category: 'technical',
      suggested_priority: 'medium',
      auto_response: 'پاسخ خودکار',
      reply_mode: 'auto',
      reply_provider: 'cloudflare',
    });

    expect(ticketRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'in_progress', assignedToId: 77 }),
    );
    expect(messageRepo.save).not.toHaveBeenCalled();
    expect(eventRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'ai_analyzed' }),
    );
    expect(eventRepo.save).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'ai_replied' }),
    );
  });

});
