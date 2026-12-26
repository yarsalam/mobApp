import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AdminUserBlock } from './entities/admin-user-block.entity';
import { AdminUserBlockAction } from './entities/admin-user-block-action.entity';
import { AdminUserBlockService } from './admin-user-block.service';
import { UserEventModule } from 'src/user-event/user-event.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([AdminUserBlock, AdminUserBlockAction]),
    UserEventModule,
  ],
  providers: [AdminUserBlockService],
  exports: [AdminUserBlockService],
})
export class AdminUserBlockModule {}
