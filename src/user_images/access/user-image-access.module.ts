import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserImage } from '../entities/user_image.entity';
import { UserImageSelectedUser } from '../entities/user-image-selected-user.entity';
import { Message } from 'src/message/entities/message.entity';
import { Block } from 'src/report-block/entities/block.entity';
import { UserImageAccessService } from './user-image-access.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserImage,
      UserImageSelectedUser,
      Message,
      Block,
    ]),
  ],
  providers: [UserImageAccessService],
  exports: [UserImageAccessService],
})
export class UserImageAccessModule {}
