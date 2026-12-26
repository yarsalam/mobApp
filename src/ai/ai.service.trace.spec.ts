import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { of } from 'rxjs';
import { AiService } from './ai.service';
import { TraceContextService } from '../common/trace/trace-context.service';

describe('AI-002 trace propagation to ML service', () => {
  const previousApiKey = process.env.ML_SERVICE_API_KEY;

  beforeEach(() => {
    process.env.ML_SERVICE_API_KEY = 'test-ml-service-key';
  });

  afterEach(() => {
    if (previousApiKey === undefined) {
      delete process.env.ML_SERVICE_API_KEY;
    } else {
      process.env.ML_SERVICE_API_KEY = previousApiKey;
    }
  });

  it('forwards the active trace ID to the ML embedding endpoint', async () => {
    const httpService = {
      post: jest.fn().mockReturnValue(of({
        data: {
          embedding: Array(384).fill(0.01),
          model_name: 'minilm-local',
          model_version: 'minilm-local-v1',
          dimension: 384,
        },
      })),
    };
    const traceContext = new TraceContextService();
    const service = new AiService(httpService as any, traceContext);

    await traceContext.run('qa-trace-123', async () => {
      await service.embedText('hello');
    });

    expect(httpService.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/embed$/),
      { text: 'hello' },
      {
        timeout: 35_000,
        headers: {
          'X-ML-Service-API-Key': 'test-ml-service-key',
          'X-Trace-Id': 'qa-trace-123',
        },
      },
    );
  });

  it('does not send an empty trace header outside an HTTP context', async () => {
    const httpService = {
      post: jest.fn().mockReturnValue(of({
        data: {
          embedding: Array(384).fill(0.01),
          model_name: 'minilm-local',
          model_version: 'minilm-local-v1',
          dimension: 384,
        },
      })),
    };
    const traceContext = new TraceContextService();
    const service = new AiService(httpService as any, traceContext);

    await service.embedText('background job');

    expect(httpService.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/embed$/),
      { text: 'background job' },
      {
        timeout: 35_000,
        headers: { 'X-ML-Service-API-Key': 'test-ml-service-key' },
      },
    );
  });
});
