import { Controller, Post, Body, Get, Patch, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { GetUser } from 'src/auth/decorator/get-user/get-user.decorator';
import { PersonalityTextConsentDto } from './dto/personality-text-consent.dto';
import { PersonalityMatchingConsentDto } from './dto/personality-matching-consent.dto';
import { PersonalityQuestionnaireConsentDto } from './dto/personality-questionnaire-consent.dto';
import { SubmitBfi29QuestionnaireDto } from './dto/submit-bfi29-questionnaire.dto';
import { PersonalityService } from './personality.service';
import { PersonalityCombinationService } from './services/personality-combination.service';

@Controller('personality')
export class PersonalityController {
  constructor(
    private readonly personalityService: PersonalityService,
    private readonly personalityCombinationService: PersonalityCombinationService,
  ) {}

  @Get('text-analysis-consent')
  @UseGuards(JwtAuthGuard)
  getTextAnalysisConsent(@GetUser('id') userId: number) {
    return this.personalityService.getTextAnalysisConsent(userId);
  }

  @Patch('text-analysis-consent')
  @UseGuards(JwtAuthGuard)
  setTextAnalysisConsent(
    @GetUser('id') userId: number,
    @Body() body: PersonalityTextConsentDto,
  ) {
    return this.personalityService.setTextAnalysisConsent(userId, body.enabled, body.sources);
  }

  @Get('matching-consent')
  @UseGuards(JwtAuthGuard)
  getPersonalityMatchingConsent(@GetUser('id') userId: number) {
    return this.personalityService.getPersonalityMatchingConsent(userId);
  }

  @Patch('matching-consent')
  @UseGuards(JwtAuthGuard)
  setPersonalityMatchingConsent(
    @GetUser('id') userId: number,
    @Body() body: PersonalityMatchingConsentDto,
  ) {
    return this.personalityService.setPersonalityMatchingConsent(
      userId,
      body.enabled,
      body.source,
    );
  }

  @Get('questionnaire-consent')
  @UseGuards(JwtAuthGuard)
  getQuestionnaireConsent(@GetUser('id') userId: number) {
    return this.personalityService.getQuestionnaireConsent(userId);
  }

  @Patch('questionnaire-consent')
  @UseGuards(JwtAuthGuard)
  setQuestionnaireConsent(
    @GetUser('id') userId: number,
    @Body() body: PersonalityQuestionnaireConsentDto,
  ) {
    return this.personalityService.setQuestionnaireConsent(userId, body.enabled);
  }

  @Get('questionnaire/bfi29-fa')
  @UseGuards(JwtAuthGuard)
  getBfi29Questionnaire(@GetUser('id') userId: number) {
    return this.personalityService.getBfi29Questionnaire(userId);
  }

  @Post('questionnaire/bfi29-fa')
  @UseGuards(JwtAuthGuard)
  submitBfi29Questionnaire(
    @GetUser('id') userId: number,
    @Body() body: SubmitBfi29QuestionnaireDto,
  ) {
    return this.personalityService.submitBfi29Questionnaire(userId, body.answers);
  }

  @Get('ocean/text-estimate')
  @UseGuards(JwtAuthGuard)
  getTextPersonalityEstimate(@GetUser('id') userId: number) {
    return this.personalityService.getTextPersonalityEstimate(userId);
  }

  @Post('ocean/text-estimate')
  @UseGuards(JwtAuthGuard)
  analyzeTextPersonality(@GetUser('id') userId: number) {
    return this.personalityService.analyzeTextPersonality(userId);
  }

  @Get('ocean/combined-estimate')
  @UseGuards(JwtAuthGuard)
  getCombinedPersonalityEstimate(@GetUser('id') userId: number) {
    return this.personalityCombinationService.getCurrent(userId);
  }

  @Post('ocean/combined-estimate')
  @UseGuards(JwtAuthGuard)
  buildCombinedPersonalityEstimate(@GetUser('id') userId: number) {
    return this.personalityCombinationService.buildAndPersist(userId);
  }

  @Post('sentiment')
  @UseGuards(JwtAuthGuard)
  sentiment(@GetUser('id') userId: number) {
    return this.personalityService.analyzeSentiment(userId);
  }

  @Post('emotion')
  @UseGuards(JwtAuthGuard)
  emotion(@GetUser('id') userId: number) {
    return this.personalityService.analyzeEmotion(userId);
  }
}
