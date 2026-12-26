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

    await this.userImageRepository.update(
      { id: image.userImageId },
      { aiAnalysisStatus: 'processing', aiSafetyStatus: 'unknown' },
    );

    try {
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
      const response = await axios.post<ImageAnalysisResponse>(
        `${baseUrl}/image/analyze`,
        form,
        {
          headers: form.getHeaders(),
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
            ? { engagementScore: data.quality_score }
            : {}),
          ...(typeof data.face_count === 'number'
            ? { faceCount: data.face_count }
            : {}),
          ...(flagged
            ? { approved: false, moderationStatus: 'flagged', isMain: false }
            : {}),
        },
      );

      this.logger.log(
        `Image analysis completed: imageId=${image.userImageId}, status=${data.status}`,
      );
      return data;
    } catch (error: unknown) {
      await this.userImageRepository.update(
        { id: image.userImageId },
        {
          aiAnalysisStatus: 'failed',
          aiSafetyStatus: 'unavailable',
          approved: false,
          isMain: false,
        },
      );

      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `AI image analysis failed for image ${image.userImageId}: ${message}`,
      );
      throw error;
    }
  }
}
