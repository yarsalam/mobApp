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

    jest.spyOn(service as any, 'getProvider').mockReturnValue(null);
    const fallbackSpy = jest.spyOn(service as any, 'fallbackResponse');

    await expect(service.askStrict(request)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

    expect(fallbackSpy).not.toHaveBeenCalled();
  });

  it('throws 503 when the selected provider fails, without fallback', async () => {
    const service = createService();
    const provider = {
      name: 'TestProvider',
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockRejectedValue(new Error('provider unavailable')),
      classify: async () => null,
    };

    jest.spyOn(service as any, 'getProvider').mockReturnValue(provider);
    const fallbackSpy = jest.spyOn(service as any, 'fallbackResponse');

    await expect(service.askStrict(request)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

    expect(provider.chat).toHaveBeenCalledTimes(1);
    expect(fallbackSpy).not.toHaveBeenCalled();
  });

  it('returns the provider response and uses the strict token default', async () => {
    const service = createService();
    const provider = {
      name: 'TestProvider',
      available: () => true,
      chat: jest.fn<(...args: any[]) => Promise<string>>()
        .mockResolvedValue('{"scores":{}}'),
      classify: async () => null,
    };

    jest.spyOn(service as any, 'getProvider').mockReturnValue(provider);

    await expect(service.askStrict(request)).resolves.toBe('{"scores":{}}');

    expect(provider.chat).toHaveBeenCalledTimes(1);
    expect(provider.chat.mock.calls[0][1]).toBe(900);
  });
});
