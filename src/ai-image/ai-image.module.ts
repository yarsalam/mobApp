import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { AiImageService } from './ai-image.service';
import { AiImageProcessor } from './ai-image.processor';
import { AiImage } from './entities/ai-image.entity';
import { UserImage } from 'src/user_images/entities/user_image.entity';
import { UserEventModule } from 'src/user-event/user-event.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([AiImage, UserImage]),
    BullModule.registerQueue({ name: 'ai-image' }),
    UserEventModule,
  ],
  providers: [AiImageService, AiImageProcessor],
  exports: [AiImageService],
})
export class AiImageModule {}
