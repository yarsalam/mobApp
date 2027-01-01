import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { ServiceUnavailableException } from '@nestjs/common';
import { OpenRouterClientService } from './openrouter-client.service';

describe('OpenRouterClientService.askStrict', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  const createService = () =>
    new OpenRouterClientService({} as any);

  const request = {
    userMessage: 'Return structured personality evidence.',
    contextString: '',
    conversationHistory: [],
  };

  it('throws 503 when no provider is configured', async () => {
    const service = createService();

    jest.spyOn(service as any, 'getStrictProviders').mockReturnValue([]);

    await expect(service.askStrict(request)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

  });

  it('throws 503 when the selected provider fails, without fallback', async () => {
    const service = createService();
    const provider = {
      name: 'TestProvider',
      modelVersion: 'test-model',
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockRejectedValue(new Error('provider unavailable')),
      classify: async () => null,
    };

    jest.spyOn(service as any, 'getStrictProviders').mockReturnValue([provider]);

    await expect(service.askStrict(request)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

    expect(provider.chat).toHaveBeenCalledTimes(1);
  });

  it('returns the provider response and uses the strict token default', async () => {
    const service = createService();
    const provider = {
      name: 'TestProvider',
      modelVersion: 'test-model',
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockResolvedValue('{"scores":{}}'),
      classify: async () => null,
    };

    jest.spyOn(service as any, 'getStrictProviders').mockReturnValue([provider]);

    await expect(service.askStrict(request)).resolves.toBe('{"scores":{}}');

    expect(provider.chat).toHaveBeenCalledTimes(1);
    expect(provider.chat.mock.calls[0][1]).toBe(900);
  });

  it('returns provider and model metadata for the successful strict provider', async () => {
    const service = createService();
    const provider = {
      name: 'Cloudflare Workers AI',
      modelVersion: '@cf/meta/test-model',
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockResolvedValue('{"result":"ok"}'),
      classify: async () => null,
    };

    jest.spyOn(service as any, 'getStrictProviders').mockReturnValue([provider]);

    await expect(service.askStrictWithMetadata(request)).resolves.toEqual({
      content: '{"result":"ok"}',
      provider: 'Cloudflare Workers AI',
      modelVersion: 'Cloudflare Workers AI:@cf/meta/test-model',
    });
  });

  it('returns metadata from the fallback provider after the first provider fails', async () => {
    const service = createService();
    const first = {
      name: 'First',
      modelVersion: 'first-model',
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockRejectedValue(new Error('unavailable')),
      classify: async () => null,
    };
    const second = {
      name: 'Second',
      modelVersion: 'second-model',
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockResolvedValue('{"result":"fallback"}'),
      classify: async () => null,
    };

    jest.spyOn(service as any, 'getStrictProviders').mockReturnValue([first, second]);

    await expect(service.askStrictWithMetadata(request)).resolves.toEqual({
      content: '{"result":"fallback"}',
      provider: 'Second',
      modelVersion: 'Second:second-model',
    });
    expect(first.chat).toHaveBeenCalledTimes(1);
    expect(second.chat).toHaveBeenCalledTimes(1);
  });

  it('uses Cloudflare first and excludes Gemini in askStrict', async () => {
    const service = createService();

    const makeProvider = (name: string, answer: string) => ({
      name,
      modelVersion: 'test-model',
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockResolvedValue(answer),
      classify: async () => null,
    });

    const cloudflare = makeProvider(
      'Cloudflare Workers AI',
      '{"source":"cloudflare"}',
    );
    const groq = makeProvider('Groq', '{"source":"groq"}');
    const openRouter = makeProvider('OpenRouter', '{"source":"openrouter"}');

    const geminiSpy = jest.spyOn(service as any, 'geminiProvider');
    jest.spyOn(service as any, 'cloudflareProvider').mockReturnValue(cloudflare);
    jest.spyOn(service as any, 'groqProvider').mockReturnValue(groq);
    jest.spyOn(service as any, 'openRouterProvider').mockReturnValue(openRouter);

    await expect(service.askStrict(request)).resolves.toBe(
      '{"source":"cloudflare"}',
    );

    expect(cloudflare.chat).toHaveBeenCalledTimes(1);
    expect(groq.chat).not.toHaveBeenCalled();
    expect(openRouter.chat).not.toHaveBeenCalled();
    expect(geminiSpy).not.toHaveBeenCalled();
  });

  it('throws 503 when ask has no configured provider', async () => {
    const service = createService();
    jest.spyOn(service as any, 'getProviders').mockReturnValue([]);

    await expect(service.ask(request)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('throws 503 when every ask provider fails', async () => {
    const service = createService();
    const providers = ['First', 'Second'].map((name) => ({
      name,
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockRejectedValue(new Error('provider unavailable')),
      classify: async () => null,
    }));

    jest.spyOn(service as any, 'getProviders').mockReturnValue(providers);

    await expect(service.ask(request)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

    for (const provider of providers) {
      expect(provider.chat).toHaveBeenCalledTimes(1);
    }
  });

  it('falls through to the next provider in ask', async () => {
    const service = createService();
    const first = {
      name: 'First',
      modelVersion: 'test-model',
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockRejectedValue(new Error('unavailable')),
      classify: async () => null,
    };
    const second = {
      name: 'Second',
      modelVersion: 'test-model',
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockResolvedValue('Cloudflare answer'),
      classify: async () => null,
    };

    jest.spyOn(service as any, 'getProviders').mockReturnValue([first, second]);

    await expect(service.ask(request)).resolves.toBe('Cloudflare answer');
    expect(first.chat).toHaveBeenCalledTimes(1);
    expect(second.chat).toHaveBeenCalledTimes(1);
  });

  it('falls through to the next provider in askStrict', async () => {
    const service = createService();
    const first = {
      name: 'First',
      modelVersion: 'test-model',
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockRejectedValue(new Error('unavailable')),
      classify: async () => null,
    };
    const second = {
      name: 'Second',
      modelVersion: 'test-model',
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockResolvedValue('{"scores":{}}'),
      classify: async () => null,
    };

    jest.spyOn(service as any, 'getStrictProviders').mockReturnValue([first, second]);

    await expect(service.askStrict(request)).resolves.toBe('{"scores":{}}');
    expect(first.chat).toHaveBeenCalledTimes(1);
    expect(second.chat).toHaveBeenCalledTimes(1);
    expect(second.chat.mock.calls[0][1]).toBe(900);
  });

  it('throws 503 when all strict providers fail', async () => {
    const service = createService();
    const providers = ['First', 'Second'].map((name) => ({
      name,
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockRejectedValue(new Error('unavailable')),
      classify: async () => null,
    }));

    jest.spyOn(service as any, 'getStrictProviders').mockReturnValue(providers);

    await expect(service.askStrict(request)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    for (const provider of providers) {
      expect(provider.chat).toHaveBeenCalledTimes(1);
    }
  });

  it('falls through to the next provider in classify', async () => {
    const service = createService();
    const first = {
      name: 'First',
      modelVersion: 'test-model',
      available: () => true,
      chat: async () => '',
      classify: jest.fn<() => Promise<string | null>>()
        .mockRejectedValue(new Error('unavailable')),
    };
    const second = {
      name: 'Second',
      modelVersion: 'test-model',
      available: () => true,
      chat: async () => '',
      classify: jest.fn<() => Promise<string | null>>()
        .mockResolvedValue('GENERAL_CHAT'),
    };

    jest.spyOn(service as any, 'getProviders').mockReturnValue([first, second]);

    await expect(service.classify('سلام')).resolves.toBe('GENERAL_CHAT');
    expect(first.classify).toHaveBeenCalledTimes(1);
    expect(second.classify).toHaveBeenCalledTimes(1);
  });

  it('sends the expected authenticated request to Cloudflare Workers AI', async () => {
    const previousAccount = process.env.CLOUDFLARE_ACCOUNT_ID;
    const previousToken = process.env.CLOUDFLARE_API_TOKEN;
    const previousModel = process.env.CLOUDFLARE_AI_MODEL;

    process.env.CLOUDFLARE_ACCOUNT_ID = 'test-account';
    process.env.CLOUDFLARE_API_TOKEN = 'test-token';
    process.env.CLOUDFLARE_AI_MODEL = '@cf/meta/llama-3.1-8b-instruct';

    try {
      const { of } = await import('rxjs');
      const post = jest.fn<
        (url: string, body: any, config: any) => any
      >().mockReturnValue(
        of({
          data: {
            success: true,
            result: { response: '  پاسخ آزمایشی Cloudflare  ' },
          },
        }),
      );
      const service = new OpenRouterClientService({ post } as any);
      const provider = (service as any).cloudflareProvider();

      await expect(
        provider.chat(
          [
            { role: 'system', content: 'System instruction' },
            { role: 'user', content: 'سلام' },
          ],
          300,
          {
            type: 'json_schema',
            json_schema: {
              type: 'object',
              properties: { result: { type: 'string' } },
              required: ['result'],
            },
          },
        ),
      ).resolves.toBe('پاسخ آزمایشی Cloudflare');

      expect(post).toHaveBeenCalledTimes(1);
      expect(post.mock.calls[0][0]).toBe(
        'https://api.cloudflare.com/client/v4/accounts/test-account/ai/run/@cf/meta/llama-3.1-8b-instruct',
      );
      expect(post.mock.calls[0][1]).toMatchObject({
        max_tokens: 300,
        temperature: 0.7,
        response_format: {
          type: 'json_schema',
          json_schema: {
            type: 'object',
            properties: { result: { type: 'string' } },
            required: ['result'],
          },
        },
        messages: [
          { role: 'system', content: 'System instruction' },
          { role: 'user', content: 'سلام' },
        ],
      });
      expect(post.mock.calls[0][2].headers.Authorization).toBe(
        'Bearer test-token',
      );
    } finally {
      if (previousAccount === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
      else process.env.CLOUDFLARE_ACCOUNT_ID = previousAccount;

      if (previousToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
      else process.env.CLOUDFLARE_API_TOKEN = previousToken;

      if (previousModel === undefined) delete process.env.CLOUDFLARE_AI_MODEL;
      else process.env.CLOUDFLARE_AI_MODEL = previousModel;
    }
  });

  it('extracts OpenAI-compatible choices content from Cloudflare Workers AI', async () => {
    const previousAccount = process.env.CLOUDFLARE_ACCOUNT_ID;
    const previousToken = process.env.CLOUDFLARE_API_TOKEN;
    const previousModel = process.env.CLOUDFLARE_AI_MODEL;

    process.env.CLOUDFLARE_ACCOUNT_ID = 'test-account';
    process.env.CLOUDFLARE_API_TOKEN = 'test-token';
    process.env.CLOUDFLARE_AI_MODEL = '@cf/meta/llama-3.1-8b-instruct';

    try {
      const { of } = await import('rxjs');
      const post = jest.fn<
        (url: string, body: any, config: any) => any
      >().mockReturnValue(
        of({
          data: {
            success: true,
            result: {
              id: 'test-response',
              object: 'chat.completion',
              choices: [
                {
                  message: {
                    role: 'assistant',
                    content: '  پاسخ واقعی قالب سازگار با OpenAI  ',
                  },
                },
              ],
            },
          },
        }),
      );

      const service = new OpenRouterClientService({ post } as any);
      const provider = (service as any).cloudflareProvider();

      await expect(
        provider.chat(
          [
            { role: 'system', content: 'System instruction' },
            { role: 'user', content: 'راهنمایی کن' },
          ],
          300,
        ),
      ).resolves.toBe('پاسخ واقعی قالب سازگار با OpenAI');

      expect(post).toHaveBeenCalledTimes(1);
    } finally {
      if (previousAccount === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
      else process.env.CLOUDFLARE_ACCOUNT_ID = previousAccount;

      if (previousToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
      else process.env.CLOUDFLARE_API_TOKEN = previousToken;

      if (previousModel === undefined) delete process.env.CLOUDFLARE_AI_MODEL;
      else process.env.CLOUDFLARE_AI_MODEL = previousModel;
    }
  });

  it('serializes structured JSON response objects from Cloudflare Workers AI', async () => {
    const previousAccount = process.env.CLOUDFLARE_ACCOUNT_ID;
    const previousToken = process.env.CLOUDFLARE_API_TOKEN;
    const previousModel = process.env.CLOUDFLARE_AI_MODEL;

    process.env.CLOUDFLARE_ACCOUNT_ID = 'test-account';
    process.env.CLOUDFLARE_API_TOKEN = 'test-token';
    process.env.CLOUDFLARE_AI_MODEL = '@cf/meta/llama-3.1-8b-instruct';

    try {
      const { of } = await import('rxjs');
      const structuredResponse = {
        problems: [{ description: 'مشکل اول', impact: 'اثر اول' }],
        guidanceMessage: 'راهنمایی مشخص',
        planActions: ['گام اول'],
      };

      const post = jest.fn<
        (url: string, body: any, config: any) => any
      >().mockReturnValue(
        of({
          data: {
            success: true,
            result: {
              response: structuredResponse,
            },
          },
        }),
      );

      const service = new OpenRouterClientService({ post } as any);
      const provider = (service as any).cloudflareProvider();

      await expect(
        provider.chat(
          [
            { role: 'system', content: 'System instruction' },
            { role: 'user', content: 'راهنمایی کن' },
          ],
          900,
        ),
      ).resolves.toBe(JSON.stringify(structuredResponse));

      expect(post).toHaveBeenCalledTimes(1);
    } finally {
      if (previousAccount === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
      else process.env.CLOUDFLARE_ACCOUNT_ID = previousAccount;

      if (previousToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
      else process.env.CLOUDFLARE_API_TOKEN = previousToken;

      if (previousModel === undefined) delete process.env.CLOUDFLARE_AI_MODEL;
      else process.env.CLOUDFLARE_AI_MODEL = previousModel;
    }
  });

describe('OpenRouterClientService.askStrictWithMetadata', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns the exact provider/model that generated the output after fallback', async () => {
    const service = new OpenRouterClientService({} as any);
    const first = {
      name: 'Cloudflare Workers AI',
      modelVersion: '@cf/meta/llama-3.1-8b-instruct',
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockRejectedValue(new Error('unavailable')),
      classify: async () => null,
    };
    const second = {
      name: 'Groq',
      modelVersion: 'llama-3.1-8b-instant',
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockResolvedValue('fallback output'),
      classify: async () => null,
    };
    jest.spyOn(service as any, 'getStrictProviders').mockReturnValue([first, second]);

    await expect(service.askStrictWithMetadata(request)).resolves.toEqual({
      content: 'fallback output',
      provider: 'Groq',
      modelVersion: 'Groq:llama-3.1-8b-instant',
    });
    expect(first.chat).toHaveBeenCalledTimes(1);
    expect(second.chat).toHaveBeenCalledTimes(1);
  });
});

});
