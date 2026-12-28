import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { AdminApiGuard } from '../../guards/api-key.guard';
import { AiOpsService } from '../../../ai-ops/ai-ops.service';
import { AiFeedbackService } from '../../../ai-feedback/ai-feedback.service';

@Controller('admin-api/ai-ops')
@UseGuards(AdminApiGuard)
export class AiQualityController {
  private readonly feedbackUrl: string;
  private readonly upliftUrl: string;
  private readonly mlUrl: string;

  constructor(
    private readonly aiOpsService: AiOpsService,
    private readonly aiFeedbackService: AiFeedbackService,
    private readonly http: HttpService,
    config: ConfigService,
  ) {
    this.feedbackUrl = config.get('AI_FEEDBACK_URL') || 'http://ai_feedback:8005';
    this.upliftUrl = config.get('AI_UPLIFT_URL') || 'http://ai_uplift:8031';
    this.mlUrl = config.get('ML_SERVICE_URL') || 'http://ml_service:8000';
  }

  @Post('feedback/train')
  async trainFeedbackBatch() {
    return this.aiFeedbackService.trainConversionModel();
  }

  @Get('feedback')
  async getRecentFeedback(@Query('limit') limit?: string) {
    const parsedLimit = Number.parseInt(limit ?? '50', 10);
    return this.aiFeedbackService.findRecentForAdmin(
      Number.isFinite(parsedLimit) ? parsedLimit : 50,
    );
  }

  @Get('overview')
  async getOverview() {
    return this.aiOpsService.getOverview();
  }

  @Get('models')
  async getModelRegistry() {
    const [feedback, uplift, matching] = await Promise.allSettled([
      firstValueFrom(this.http.get(`${this.feedbackUrl}/feedback/model/registry`)),
      firstValueFrom(this.http.get(`${this.upliftUrl}/model/registry`)),
      firstValueFrom(this.http.get(`${this.mlUrl}/health`)),
    ]);
    const feedbackRegistry =
      feedback.status === 'fulfilled' ? feedback.value.data : null;
    const drift = feedbackRegistry?.drift;
    return {
      feedback: feedback.status === 'fulfilled'
        ? { dataAvailable: true, registry: feedbackRegistry }
        : { dataAvailable: false },
      uplift: uplift.status === 'fulfilled'
        ? { dataAvailable: true, registry: uplift.value.data }
        : { dataAvailable: false },
      matching: matching.status === 'fulfilled'
        ? { dataAvailable: true, runtime: matching.value.data }
        : { dataAvailable: false },
      driftAlerts: drift?.detected
        ? [{
            service: 'ai_feedback',
            metric: 'feedback_score',
            baselineMeanScore: drift.baselineMeanScore,
            recentMeanScore: drift.recentMeanScore,
            absoluteDelta: drift.absoluteDelta,
            threshold: drift.threshold,
          }]
        : [],
    };
  }

  @Post('models/:service/promote')
  async promoteModel(
    @Param('service') service: string,
    @Body() body: { version: string },
  ) {
    if (!['feedback', 'uplift'].includes(service) || !body?.version?.trim()) {
      throw new BadRequestException('A supported model service and version are required');
    }
    const baseUrl = service === 'feedback' ? this.feedbackUrl : this.upliftUrl;
    const endpoint = service === 'feedback'
      ? '/feedback/model/promote'
      : '/model/promote';
    const { data } = await firstValueFrom(
      this.http.post(`${baseUrl}${endpoint}`, { version: body.version }),
    );
    return data;
  }

  @Post('models/:service/rollback')
  async rollbackModel(@Param('service') service: string) {
    if (!['feedback', 'uplift'].includes(service)) {
      throw new BadRequestException('Unsupported model service');
    }
    const baseUrl = service === 'feedback' ? this.feedbackUrl : this.upliftUrl;
    const endpoint = service === 'feedback'
      ? '/feedback/model/rollback'
      : '/model/rollback';
    const { data } = await firstValueFrom(
      this.http.post(`${baseUrl}${endpoint}`, {}),
    );
    return data;
  }
}
