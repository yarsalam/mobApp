import { Controller, Post, UseGuards } from '@nestjs/common';
import { AdminApiGuard } from '../admin-api/guards/api-key.guard';
import { FeatureStoreService } from './feature-store.service';

@Controller('feature-store')
@UseGuards(AdminApiGuard)
export class FeatureStoreController {
  constructor(private readonly featureStoreService: FeatureStoreService) {}

  @Post('refresh')
  async refresh() {
    await this.featureStoreService.refreshAllFeatures();
    return { status: 'done' };
  }
}
