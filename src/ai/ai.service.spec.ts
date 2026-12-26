import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ServiceUnavailableException } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { AiService } from './ai.service';

const validResponse = () => ({
  embedding: Array(384).fill(0.01),
  model_name: 'minilm-local',
  model_version: 'minilm-local-v1',
  dimension: 384,
});

describe('AiService AI-002 embedding integration', () => {
  const previousUrl = process.env.ML_SERVICE_URL;
  const previousApiKey = process.env.ML_SERVICE_API_KEY;

  beforeEach(() => {
    process.env.ML_SERVICE_URL = 'http://ml_service:8000/';
    process.env.ML_SERVICE_API_KEY = 'test-ml-service-key';
  });

  afterEach(() => {
    if (previousUrl === undefined) {
      delete process.env.ML_SERVICE_URL;
    } else {
      process.env.ML_SERVICE_URL = previousUrl;
    }

    if (previousApiKey === undefined) {
      delete process.env.ML_SERVICE_API_KEY;
    } else {
      process.env.ML_SERVICE_API_KEY = previousApiKey;
    }
  });

  it('calls the ML endpoint and returns the validated metadata contract', async () => {
    const response = validResponse();
    const httpService = {
      post: jest.fn().mockReturnValue(of({ data: response })),
    };
    const service = new AiService(httpService as any);

    await expect(service.embedText('hello world')).resolves.toEqual(response);

    expect(httpService.post).toHaveBeenCalledWith(
      'http://ml_service:8000/api/embed',
      { text: 'hello world' },
      {
        timeout: 35_000,
        headers: { 'X-ML-Service-API-Key': 'test-ml-service-key' },
      },
    );
  });

  it('uses the internal ML service default when URL is not configured', async () => {
    delete process.env.ML_SERVICE_URL;

    const httpService = {
      post: jest.fn().mockReturnValue(of({ data: validResponse() })),
    };
    const service = new AiService(httpService as any);

    await service.embedText('hello');

    expect(httpService.post).toHaveBeenCalledWith(
      'http://ml_service:8000/api/embed',
      { text: 'hello' },
      {
        timeout: 35_000,
        headers: { 'X-ML-Service-API-Key': 'test-ml-service-key' },
      },
    );
  });

  it('fails closed without an ML service API key', async () => {
    delete process.env.ML_SERVICE_API_KEY;

    const httpService = {
      post: jest.fn().mockReturnValue(of({ data: validResponse() })),
    };
    const service = new AiService(httpService as any);

    await expect(service.embedText('hello')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(httpService.post).not.toHaveBeenCalled();
  });

  it('rejects a response with missing model metadata as 503', async () => {
    const httpService = {
      post: jest.fn().mockReturnValue(
        of({ data: { embedding: Array(384).fill(0.01) } }),
      ),
    };
    const service = new AiService(httpService as any);

    await expect(service.embedText('hello')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('rejects an incorrect vector dimension as 503', async () => {
    const httpService = {
      post: jest.fn().mockReturnValue(
        of({ data: { ...validResponse(), embedding: Array(383).fill(0.01) } }),
      ),
    };
    const service = new AiService(httpService as any);

    await expect(service.embedText('hello')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('maps an unavailable embedding service to 503', async () => {
    const httpService = {
      post: jest.fn().mockReturnValue(
        throwError(() => new Error('connection refused')),
      ),
    };
    const service = new AiService(httpService as any);

    await expect(service.embedText('hello')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});


describe('AiService AI-001 recommendation integration', () => {
  const previousUrl = process.env.PYTHON_AI_URL;
  const previousApiKey = process.env.ML_SERVICE_API_KEY;

  beforeEach(() => {
    process.env.PYTHON_AI_URL = 'http://python-ai:8000/';
    process.env.ML_SERVICE_API_KEY = 'test-ml-service-key';
  });

  afterEach(() => {
    if (previousUrl === undefined) delete process.env.PYTHON_AI_URL;
    else process.env.PYTHON_AI_URL = previousUrl;
    if (previousApiKey === undefined) delete process.env.ML_SERVICE_API_KEY;
    else process.env.ML_SERVICE_API_KEY = previousApiKey;
  });

  it('calls the mounted /api/recommend route with service authentication and validates its response', async () => {
    const response = {recommendations: [{user_id: 8, score: 0.7}], status: 'ok'};
    const httpService = {post: jest.fn().mockReturnValue(of({data: response}))};
    const service = new AiService(httpService as any);

    await expect(service.recommend(7, [8, 9])).resolves.toEqual(response);
    expect(httpService.post).toHaveBeenCalledWith(
      'http://python-ai:8000/api/recommend',
      {user_id: 7, candidates: [8, 9]},
      {timeout: 35_000, headers: {'X-ML-Service-API-Key': 'test-ml-service-key'}},
    );
  });

  it('fails closed when the service key is missing', async () => {
    delete process.env.ML_SERVICE_API_KEY;
    const httpService = {post: jest.fn()};
    const service = new AiService(httpService as any);
    await expect(service.recommend(7, [8])).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(httpService.post).not.toHaveBeenCalled();
  });

  it('does not fabricate fallback recommendation scores when Python is unavailable', async () => {
    const httpService = {post: jest.fn().mockReturnValue(throwError(() => new Error('connection refused')))};
    const service = new AiService(httpService as any);
    await expect(service.recommend(7, [8])).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('rejects a response that does not contain recommendations', async () => {
    const httpService = {post: jest.fn().mockReturnValue(of({data: {results: []}}))};
    const service = new AiService(httpService as any);
    await expect(service.recommend(7, [8])).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
