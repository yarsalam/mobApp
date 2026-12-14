import { Controller, Post, Body, Get, Patch, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { GetUser } from 'src/auth/decorator/get-user/get-user.decorator';
import { PersonalityTextConsentDto } from './dto/personality-text-consent.dto';
import { PersonalityMatchingConsentDto } from './dto/personality-matching-consent.dto';
import { PersonalityService } from './personality.service';

@Controller('personality')
@UseGuards(JwtAuthGuard)
export class PersonalityController {
  constructor(private readonly personalityService: PersonalityService) {}

  @Get('matching-consent')
  getPersonalityMatchingConsent(@GetUser('id') userId: number) {
    return this.personalityService.getPersonalityMatchingConsent(userId);
  }

  @Patch('matching-consent')
  setPersonalityMatchingConsent(
    @GetUser('id') userId: number,
    @Body() body: PersonalityMatchingConsentDto,
  ) {
    return this.personalityService.setPersonalityMatchingConsent(userId, body.enabled);
  }

  @Get('text-analysis-consent')
  getTextAnalysisConsent(@GetUser('id') userId: number) {
    return this.personalityService.getTextAnalysisConsent(userId);
  }

  @Patch('text-analysis-consent')
  setTextAnalysisConsent(
    @GetUser('id') userId: number,
    @Body() body: PersonalityTextConsentDto,
  ) {
    return this.personalityService.setTextAnalysisConsent(userId, body.enabled);
  }

  @Get('ocean/text-estimate')
  getTextPersonalityEstimate(@GetUser('id') userId: number) {
    return this.personalityService.getTextPersonalityEstimate(userId);
  }

  @Post('ocean/text-estimate')
  analyzeTextPersonality(@GetUser('id') userId: number) {
    return this.personalityService.analyzeTextPersonality(userId);
  }

  @Post('sentiment')
  async sentiment(@Body() body: { messages: string[] }) {
    return this.personalityService.analyzeSentiment(body.messages);
  }

  @Post('emotion')
  async emotion(@Body() body: { messages: string[] }) {
    return this.personalityService.analyzeEmotion(body.messages);
  }
}
