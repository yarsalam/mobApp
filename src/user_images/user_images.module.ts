import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserImageService } from './user_images.service';
import { UserImageController } from './user_images.controller';
import { UserImage } from './entities/user_image.entity';
import { UserImageSelectedUser } from './entities/user-image-selected-user.entity';
import { User } from 'src/users/entities/user.entity';
import { Message } from 'src/message/entities/message.entity';
import { Block } from 'src/report-block/entities/block.entity';
import { UsersModule } from 'src/users/users.module';
import { AuthModule } from 'src/auth/auth.module';
import { AiImageModule } from 'src/ai-image/ai-image.module';
import { UserEventModule } from 'src/user-event/user-event.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserImage,
      User,
      UserImageSelectedUser,
      Message,
      Block,
    ]),
    UsersModule,
    AuthModule,
    AiImageModule,
    UserEventModule,
  ],
  controllers: [UserImageController],
  providers: [UserImageService],
})
export class UserImagesModule {}
