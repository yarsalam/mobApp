import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class UserSEOSignalsService {
  private readonly logger = new Logger(UserSEOSignalsService.name);

  async analyzeUserSignals() {
    // No verified SEO audience source is currently connected to this service.
    // Do not emit the former hardcoded city, engagement, hobby, or values metrics.
    this.logger.warn('User SEO signals unavailable: no verified source is configured');
    return null;
  }
}