import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AiJobProcessor } from './workers/ai-job.processor';
import { OpsAlertsProcessor } from './workers/ops-alerts.processor';
import { NotificationModule } from 'src/notification/notification.module';

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const namespace = config.get<string>('REDIS_NAMESPACE')?.trim();

        return {
          connection: {
            host: config.get('REDIS_HOST') ?? 'localhost',
            port: config.get('REDIS_PORT') ?? 6379,
          },
          ...(namespace ? { prefix: `${namespace}:bull` } : {}),
        };
      },
    }),
    BullModule.registerQueue(
      { name: 'ai-jobs' },
      { name: 'ai-feedback' },
      { name: 'conversion-analysis' },
      { name: 'event-ingestion' },
      { name: 'event-aggregation' },
      { name: 'cohort-calculation' },
      { name: 'ai-support' },
      { name: 'ops-alerts' },
      { name: 'personality' },
      { name: 'ml-training' },
      { name: 'notification' },
      { name: 'phase-check' },
      { name: 'crypto-watcher' },
    ),
    NotificationModule,
  ],
  providers: [AiJobProcessor, OpsAlertsProcessor],
  exports: [BullModule],
})
export class QueuesModule {}
