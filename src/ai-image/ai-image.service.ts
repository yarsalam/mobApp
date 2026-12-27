import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiImage } from './entities/ai-image.entity';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { CreateAiImageDto } from './dto/create-ai-image.dto';
import { UserEventService } from 'src/user-event/user-event.service';
import { EventType } from 'src/user-event/type/event-type.enum';

@Injectable()
export class AiImageService {
  private readonly logger = new Logger(AiImageService.name);

  constructor(
    @InjectRepository(AiImage)
    private repo: Repository<AiImage>,
    private readonly userEventService: UserEventService,
    @InjectQueue('ai-image') private queue: Queue,
  ) {}

  async upload(dto: CreateAiImageDto) {
    // The unique userImageId index and stable BullMQ job ID make retries
    // idempotent across concurrent upload/requeue requests.
    let saved = await this.repo.findOne({
      where: { userImageId: dto.userImageId },
    });

    if (saved) {
      Object.assign(saved, dto);
      saved = await this.repo.save(saved);
    } else {
      try {
        saved = await this.repo.save(this.repo.create(dto));
      } catch (error) {
        const raced = await this.repo.findOne({
          where: { userImageId: dto.userImageId },
        });
        if (!raced) throw error;
        Object.assign(raced, dto);
        saved = await this.repo.save(raced);
      }
    }

    const jobId = `ai-image-${dto.userImageId}`;
    const recordUploadEvent = () =>
      this.userEventService.log({
        userId: dto.userId,
        type: EventType.AI_IMAGE_UPLOADED,
        idempotencyKey: `ai-image-upload:${dto.userImageId}`,
        metadata: {
          imageId: dto.userImageId,
          filename: dto.filename,
          analysisStatus: 'queued',
        },
      });

    const existingJob = await this.queue.getJob(jobId);
    if (existingJob) {
      const state = await existingJob.getState();
      if (['waiting', 'active', 'delayed', 'prioritized', 'paused', 'waiting-children'].includes(state)) {
        await recordUploadEvent();
        return saved;
      }
      await existingJob.remove();
    }

    try {
      await this.queue.add(
        'analyze_image',
        saved,
        {
          jobId,
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
      await recordUploadEvent();
    } catch (error) {
      this.logger.error(
        `Could not enqueue image analysis for image ${dto.userImageId}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }

    return saved;
  }

  async findByUser(userId: number) {
    // The assistant only needs these analysis fields. Never return private
    // storage paths or upload metadata from this internal read method.
    return this.repo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      select: {
        id: true,
        url: true,
        qualityScore: true,
      },
    });
  }
}
