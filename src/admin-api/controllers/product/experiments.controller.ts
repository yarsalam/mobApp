import {
  BadRequestException,
  Controller,
  Logger,
  NotFoundException,
  Post,
  Body,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { AdminApiGuard } from '../../guards/api-key.guard';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from 'src/users/entities/user.entity';
import { FeatureService } from 'src/user-metrics/feature.service';

@Controller('admin-api/product/experiments')
@UseGuards(AdminApiGuard)
export class ExperimentsController {
  private readonly supportedVariants = new Set(['vip', 'boost', 'credit', 'profile']);
  private readonly logger = new Logger(ExperimentsController.name);
  private readonly aiMonUrl: string;

  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
    private readonly featureService: FeatureService,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
  ) {
    this.aiMonUrl = (
      this.config.get('AI_MONETIZATION_URL') || 'http://ai_monetization:8015'
    ).replace(/\/+$/, '');
  }

  @Post('run-ab')
  async runAB(
    @Body() body: { userId: number; variantA: string; variantB: string },
  ) {
    if (
      !body ||
      !Number.isSafeInteger(body.userId) ||
      body.userId <= 0 ||
      typeof body.variantA !== 'string' ||
      !body.variantA.trim() ||
      typeof body.variantB !== 'string' ||
      !body.variantB.trim() ||
      body.variantA.trim() === body.variantB.trim() ||
      !this.supportedVariants.has(body.variantA.trim()) ||
      !this.supportedVariants.has(body.variantB.trim())
    ) {
      throw new BadRequestException('A valid user and two supported, distinct variants are required');
    }

    const user = await this.userRepo.findOne({ where: { id: body.userId } });
    if (!user) {
      throw new NotFoundException('Experiment user was not found');
    }

    let features: Record<string, number>;
    try {
      features = await this.featureService.getUserFeatures(body.userId);
    } catch (error: unknown) {
      this.logger.error(
        `Could not load experiment features for user ${body.userId}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException('Experiment features are unavailable');
    }

    if (
      !features ||
      Object.keys(features).length === 0 ||
      Object.values(features).some(
        (value) => typeof value !== 'number' || !Number.isFinite(value),
      )
    ) {
      throw new ServiceUnavailableException('Experiment features are unavailable');
    }

    try {
      const { data } = await firstValueFrom(
        this.http.post(`${this.aiMonUrl}/api/predict-promotion`, {
          user_id: body.userId,
          features,
          candidates: [body.variantA.trim(), body.variantB.trim()],
        }),
      );
      return data;
    } catch (error: unknown) {
      this.logger.error(
        `AI monetization experiment request failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException('AI monetization provider is unavailable');
    }
  }
}
