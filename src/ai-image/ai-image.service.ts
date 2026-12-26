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
    const saved = await this.repo.save(this.repo.create(dto));

    try {
      await this.queue.add(
        'analyze_image',
        saved,
        {
          jobId: `ai-image-${saved.userImageId}`,
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
      await this.userEventService.log({
        userId: dto.userId,
        type: EventType.AI_IMAGE_UPLOADED,
        idempotencyKey: `ai-image-upload:${dto.userImageId}`,
        metadata: {
          imageId: dto.userImageId,
          filename: dto.filename,
          analysisStatus: 'queued',
        },
      });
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
    return this.repo.find({ where: { userId }, order: { createdAt: 'DESC' } });
  }
}
