import {
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { TraceContextService } from '../common/trace/trace-context.service';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly baseUrl =
    process.env.PYTHON_AI_URL || 'http://python-ai:8000';

  constructor(
    private readonly httpService: HttpService,
    @Optional() private readonly traceContext?: TraceContextService,
  ) {}

  async recommend(userId: number, candidates: number[]) {
    const mlServiceApiKey = process.env.ML_SERVICE_API_KEY?.trim();
    if (!mlServiceApiKey) {
      throw new ServiceUnavailableException(
        'ML service authentication is not configured',
      );
    }

    const traceId = this.traceContext?.getTraceId();
    const headers = {
      'X-ML-Service-API-Key': mlServiceApiKey,
      ...(traceId ? { 'X-Trace-Id': traceId } : {}),
    };

    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.baseUrl.replace(/\/+$/, '')}/api/recommend`,
          { user_id: userId, candidates },
          { timeout: 35_000, headers },
        ),
      );
      const data: unknown = response.data;
      if (
        !data ||
        typeof data !== 'object' ||
        !Array.isArray((data as Record<string, unknown>).recommendations)
      ) {
        throw new Error('Invalid ML recommendation response contract');
      }
      return data;
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.name : 'UnknownRecommendationError';
      this.logger.error(`ML recommend unavailable: ${reason}`);
      throw new ServiceUnavailableException(
        'AI recommendation service unavailable or returned an invalid contract',
      );
    }
  }

  async embedText(text: string) {
    const embeddingBaseUrl = (
      process.env.ML_SERVICE_URL || 'http://ml_service:8000'
    ).replace(/\/+$/, '');

    try {
      const mlServiceApiKey = process.env.ML_SERVICE_API_KEY?.trim();
      if (!mlServiceApiKey) {
        throw new ServiceUnavailableException(
          'ML service authentication is not configured',
        );
      }

      const traceId = this.traceContext?.getTraceId();
      const headers = {
        'X-ML-Service-API-Key': mlServiceApiKey,
        ...(traceId ? { 'X-Trace-Id': traceId } : {}),
      };

      const res = await firstValueFrom(
        this.httpService.post(
          `${embeddingBaseUrl}/api/embed`,
          { text },
          {
            timeout: 35_000,
            headers,
          },
        ),
      );

      const data: unknown = res.data;
      if (!data || typeof data !== 'object') {
        throw new Error('Invalid embedding response object');
      }

      const result = data as Record<string, unknown>;
      const vector = result.embedding;
      const modelName = result.model_name;
      const modelVersion = result.model_version;
      const dimension = result.dimension;

      if (
        !Array.isArray(vector) ||
        vector.length !== 384 ||
        !vector.every(
          (value): value is number =>
            typeof value === 'number' && Number.isFinite(value),
        )
      ) {
        throw new Error('Invalid embedding vector contract');
      }

      if (
        typeof modelName !== 'string' ||
        !modelName.trim() ||
        typeof modelVersion !== 'string' ||
        !modelVersion.trim() ||
        typeof dimension !== 'number' ||
        !Number.isInteger(dimension) ||
        dimension !== 384
      ) {
        throw new Error('Invalid embedding model metadata');
      }

      return {
        embedding: vector,
        model_name: modelName.trim(),
        model_version: modelVersion.trim(),
        dimension,
      };
    } catch (error: unknown) {
      const reason =
        error instanceof Error ? error.name : 'UnknownEmbeddingError';

      this.logger.error(`embedText failed: ${reason}`);
      throw new ServiceUnavailableException(
        'AI embedding service unavailable or returned an invalid contract',
      );
    }
  }

  async compareTexts(text1: string, text2: string) {
    try {
      const res = await firstValueFrom(
        this.httpService.post(`${this.baseUrl}/compare`, { text1, text2 }),
      );
      return res.data;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error('compareText failed', message);
      throw new Error('AI service unavailable');
    }
  }

  async predict(data: { userA: number; userB: number }) {
    try {
      const res = await firstValueFrom(
        this.httpService.post(`${this.baseUrl}/predict`, data),
      );
      return res.data;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error('predict failed', message);
      throw new Error('AI service unavailable');
    }
  }

  async train(modelName: string, datasetPath: string) {
    try {
      const res = await firstValueFrom(
        this.httpService.post(`${this.baseUrl}/train`, {
          modelName,
          datasetPath,
        }),
      );
      return res.data;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error('train failed: ' + message);
      throw new Error('AI service unavailable');
    }
  }

  async healthCheck() {
    try {
      const res = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/health`),
      );
      return res.data;
    } catch (error: unknown) {
      return { status: 'down' };
    }
  }

  async compareById(idA: number, idB: number) {
    try {
      const res = await firstValueFrom(
        this.httpService.post(`${this.baseUrl}/similarity-by-id`, { idA, idB }),
      );
      return res.data;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error('compareById failed', message);
      throw new Error('AI service unavailable');
    }
  }
}
