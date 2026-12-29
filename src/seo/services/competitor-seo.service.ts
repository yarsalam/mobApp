import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CompetitorData } from '../entities/competitor-data.entity';

@Injectable()
export class CompetitorSEOService {
  private readonly logger = new Logger(CompetitorSEOService.name);

  constructor(
    @InjectRepository(CompetitorData)
    private readonly competitorRepo: Repository<CompetitorData>,
  ) {}

  async analyzeCompetitors() {
    // No verified competitor traffic/backlink provider is configured.
    // Do not persist the previous hardcoded competitor fixtures as real snapshots.
    this.logger.warn('Competitor SEO unavailable: no verified provider is configured');
    return null;
  }

  async detectCompetitorChanges() {
    const existing = await this.competitorRepo.count();
    if (existing > 0) {
      return {
        status: 'unavailable',
        reason: 'Existing competitor snapshots have no verified source provenance and are not used.',
        data: null,
      };
    }
    return { status: 'no_data', data: null };
  }
}