import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import axios from 'axios';
import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as fs from 'fs';
import FormData from 'form-data';
import { UserImage } from 'src/user_images/entities/user_image.entity';
import { AiImage } from './entities/ai-image.entity';

type ImageAnalysisResponse = {
  status: 'completed' | 'flagged';
  safety: {
    is_nsfw: boolean;
    confidence: number;
    threshold: number;
    matched_classes: string[];
  };
  quality_score: number | null;
  face_count: number | null;
  analysis: Record<string, unknown> | null;
  analyzed_at: string;
  identity_verified: false;
  liveness_verified: false;
};

@Injectable()
@Processor('ai-image')
export class AiImageProcessor extends WorkerHost {
  private readonly logger = new Logger(AiImageProcessor.name);

  constructor(
    @InjectRepository(UserImage)
    private readonly userImageRepository: Repository<UserImage>,
    @InjectRepository(AiImage)
    private readonly aiImageRepository: Repository<AiImage>,
  ) {
    super();
  }

  async process(job: Job<any>): Promise<ImageAnalysisResponse> {
    const image = job.data as {
      id: number;
      userId: number;
      userImageId: number;
      path: string;
      filename: string;
    };

    if (
      !Number.isSafeInteger(image?.userImageId) ||
      image.userImageId <= 0 ||
      typeof image.path !== 'string' ||
      !image.path
    ) {
      throw new Error('Invalid AI image job payload');
    }

    try {
      await this.userImageRepository.update(
        { id: image.userImageId },
        { aiAnalysisStatus: 'processing', aiSafetyStatus: 'unknown' },
      );

      if (!fs.existsSync(image.path) || !fs.statSync(image.path).isFile()) {
        throw new Error('Image file is unavailable');
      }

      const form = new FormData();
      const contentType = image.path.toLowerCase().endsWith('.png')
        ? 'image/png'
        : image.path.toLowerCase().endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg';
      form.append('file', fs.createReadStream(image.path), {
        filename: image.filename || 'profile-image',
        contentType,
      });

      const baseUrl =
        process.env.AI_IMAGE_URL?.trim() || 'http://ai_image:8100';
      const internalApiKey =
        process.env.AI_IMAGE_INTERNAL_API_KEY?.trim();
      if (!internalApiKey) {
        throw new Error('AI image internal API key is not configured');
      }

      const response = await axios.post<ImageAnalysisResponse>(
        `${baseUrl}/image/analyze`,
        form,
        {
          headers: {
            ...form.getHeaders(),
            'X-Internal-API-Key': internalApiKey,
          },
          timeout: 30000,
          maxBodyLength: 6 * 1024 * 1024,
          maxContentLength: 2 * 1024 * 1024,
        },
      );

      const data = response.data;
      if (
        !data ||
        !['completed', 'flagged'].includes(data.status) ||
        typeof data.safety?.is_nsfw !== 'boolean' ||
        (data.status === 'completed' &&
          (typeof data.quality_score !== 'number' ||
            !Number.isFinite(data.quality_score)))
      ) {
        throw new Error('Invalid AI image analysis response');
      }

      const flagged = data.status === 'flagged' || data.safety.is_nsfw;
      await this.userImageRepository.update(
        { id: image.userImageId },
        {
          aiAnalysisStatus: 'completed',
          aiSafetyStatus: flagged ? 'flagged' : 'clear',
          aiAnalysisResult: data as unknown as Record<string, any>,
          aiAnalyzedAt: data.analyzed_at ? new Date(data.analyzed_at) : new Date(),
          ...(typeof data.quality_score === 'number'
            ? { aiQualityScore: data.quality_score }
            : {}),
          ...(typeof data.face_count === 'number'
            ? { faceCount: data.face_count }
            : {}),
          ...(flagged
            ? { approved: false, moderationStatus: 'flagged', isMain: false }
            : {}),
        },
      );

      if (typeof data.quality_score === 'number') {
        await this.aiImageRepository.update(
          { id: image.id },
          { qualityScore: data.quality_score },
        );
      }

      // Preserve the existing incremental-feedback path, but never let a
      // feedback provider outage invalidate a completed safety decision.
      if (typeof data.quality_score === 'number' && process.env.PYTHON_AI_URL) {
        try {
          await axios.post(
            `${process.env.PYTHON_AI_URL}/feedback/train_incremental`,
            {
              feedbackId: `image-${image.userImageId}`,
              userId: image.userId,
              feature: 'image',
              feedbackType: 'implicit',
              impactScore: data.quality_score,
              source: 'ai_image',
              value: { score: data.quality_score },
              context: { imageId: image.userImageId },
              outputId: `image-analysis-${image.userImageId}`,
              modelVersion: 'image-quality-v1',
              createdAt: new Date().toISOString(),
            },
            { timeout: 3000 },
          );
        } catch (feedbackError) {
          const feedbackMessage =
            feedbackError instanceof Error
              ? feedbackError.message
              : String(feedbackError);
          this.logger.warn(
            `Image feedback update skipped for image ${image.userImageId}: ${feedbackMessage}`,
          );
        }
      }

      this.logger.log(
        `Image analysis completed: imageId=${image.userImageId}, status=${data.status}`,
      );
      return data;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      try {
        await this.userImageRepository.update(
          { id: image.userImageId },
          {
            aiAnalysisStatus: 'failed',
            aiSafetyStatus: 'unavailable',
            approved: false,
            isMain: false,
          },
        );
      } catch (persistenceError: unknown) {
        const persistenceMessage =
          persistenceError instanceof Error
            ? persistenceError.message
            : String(persistenceError);
        this.logger.error(
          `Could not persist AI image failure state for image ${image.userImageId}: ${persistenceMessage}`,
        );
      }

      this.logger.error(
        `AI image analysis failed for image ${image.userImageId}: ${message}`,
      );
      throw error;
    }
  }
}
