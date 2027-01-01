import { Injectable } from '@nestjs/common';
import { ExternalSEOToolsService } from './external-seo-tools.service';

@Injectable()
export class SERPFeatureHunterService {
  constructor(private readonly externalTools: ExternalSEOToolsService) {}

  async huntFeatures(keyword: string): Promise<any> {
    if (!keyword?.trim()) return { status: 'invalid_input', data: null };
    const serpData = await this.externalTools.getLiveSerpRanking(keyword.trim(), '');
    if (!serpData) return { status: 'unavailable', data: null, reason: 'SERP provider data is not available.' };
    return {
      status: 'partial', keyword: keyword.trim(),
      position: serpData.position ?? null,
      peopleAlsoAsk: Array.isArray(serpData.peopleAlsoAsk) ? serpData.peopleAlsoAsk : null,
      featuredSnippet: null, videoCarousel: null,
      limitations: ['Provider response does not supply verified Featured Snippet or video-carousel fields.'],
    };
  }
}