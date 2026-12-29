import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class AEOTrackerService {
  private readonly logger = new Logger(AEOTrackerService.name);
  private readonly baseUrl = process.env.AEO_TRACKER_URL || 'http://aeo_tracker:8030';

  constructor(private readonly httpService: HttpService) {}

  async getMentions(brand: string, prompts: string[]) {
    const url = `${this.baseUrl}/check-mentions`;
    const { data } = await firstValueFrom(
      this.httpService.post(url, { brand, prompts }),
    );
    return data;
  }

  async getHistory(brand: string): Promise<any[] | null> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/history/${encodeURIComponent(brand)}`, { timeout: 5000 }),
      );
      return Array.isArray(data?.history) ? data.history : [];
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`AEO history unavailable: ${message}`);
      return null;
    }
  }
}
