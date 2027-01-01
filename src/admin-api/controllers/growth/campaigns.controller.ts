// backend/src/admin-api/controllers/growth/campaigns.controller.ts
import { BadRequestException, Controller, Get, Post, Body, UseGuards, ServiceUnavailableException } from '@nestjs/common';
import { AdminApiGuard } from '../../guards/api-key.guard';
import { CampaignSEOService } from '../../../seo/services/campaign-seo.service';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { RevenueAttributionService } from 'src/revenue/revenue-attribution.service';

@Controller('admin-api/growth/campaigns')
@UseGuards(AdminApiGuard)
export class CampaignsController {
  private aiSeoUrl: string;
  constructor(
    private readonly campaignSEOService: CampaignSEOService,
    private readonly revenueAttribution: RevenueAttributionService,
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {
    this.aiSeoUrl = this.config.get('AI_SEO_URL') || 'http://ai_seo:8021';
  }

  @Get()
  async listActivities() {
    try {
      return await this.campaignSEOService.getAllActivities();
    } catch {
      return []; // fallback mock
    }
  }

  @Post()
  async createActivity(@Body() dto: any) {
    return this.campaignSEOService.createActivity(dto);
  }

  @Get('analyze')
  async analyze() {
    try {
      return await this.campaignSEOService.analyzeCampaigns();
    } catch {
      return null;
    }
  }

  @Get('ltv-by-source')
  async ltvBySource() {
    try {
      return await this.revenueAttribution.calculateLTVBySource();
    } catch {
      return [];
    }
  }

  @Post('forecast')
  async forecast(@Body() body: { historicalData: any[]; days?: number; source?: 'registration_proxy' | 'operator_supplied' }) {
    if (
      !Array.isArray(body?.historicalData) ||
      body.historicalData.length < 14 ||
      body.historicalData.some((row) =>
        !row || typeof row.date !== 'string' ||
        !Number.isFinite(Number(row.traffic)),
      )
    ) {
      throw new BadRequestException(
        'At least 14 daily registration-proxy observations are required',
      );
    }
    const days = Number(body.days ?? 90);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      throw new BadRequestException('days must be an integer from 1 to 365');
    }
    try {
      const { data } = await firstValueFrom(
        this.http.post(`${this.aiSeoUrl}/predict/traffic`, {
          historical_data: body.historicalData,
          days,
        }, { timeout: 30000 }),
      );
      if (!data || !Array.isArray(data.forecast)) {
        throw new Error('Invalid AI SEO forecast response');
      }
      const source = body.source === 'registration_proxy' ? 'registration_proxy' : 'operator_supplied';
      return {
        ...data,
        provenance: {
          source,
          sourceLabel: source === 'registration_proxy'
            ? 'Daily registrations (proxy; not Search Console organic visits)'
            : 'Operator-supplied historical series; source not independently verified',
          model: 'Prophet',
          generatedAt: new Date().toISOString(),
          observations: body.historicalData.length,
        },
      };
    } catch {
      throw new ServiceUnavailableException(
        'SEO forecast is temporarily unavailable; no forecast was generated',
      );
    }
  }

  @Post('feedback')
  async sendFeedback(@Body() body: any) {
    try {
      const { data } = await firstValueFrom(
        this.http.post(`${this.aiSeoUrl}/feedback/campaign`, {
          campaigns: body,
        }),
      );
      return data;
    } catch {
      return null;
    }
  }
}
