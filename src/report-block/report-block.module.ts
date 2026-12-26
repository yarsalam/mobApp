import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Block } from './entities/block.entity';
import { Report } from './entities/report.entity';
import { AdminReportAction } from './entities/admin-report-action.entity';
import { ReportBlockService } from './report-block.service';
import { ReportBlockController } from './report-block.controller';
import { UserEventModule } from 'src/user-event/user-event.module';
import { User } from 'src/users/entities/user.entity';
import { FeatureStoreModule } from 'src/feature-store/feature-store.module';
import { TrustModule } from 'src/trust/trust.module';
import { AdminUserBlockModule } from 'src/admin-user-block/admin-user-block.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Block, Report, AdminReportAction, User]),
    UserEventModule,
    FeatureStoreModule,
    TrustModule,
    AdminUserBlockModule,
  ],
  controllers: [ReportBlockController],
  providers: [ReportBlockService],
  exports: [ReportBlockService],
})
export class ReportBlockModule {}
