import { AiSupportProcessor } from './ai-support.processor';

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
});
