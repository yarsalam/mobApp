import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isDeepStrictEqual } from 'node:util';
import { EntityManager, Repository } from 'typeorm';
import { User } from '../../users/entities/user.entity';

const OCEAN_AXES = [
  'openness',
  'conscientiousness',
  'extraversion',
  'agreeableness',
  'neuroticism',
] as const;

type OceanAxis = (typeof OCEAN_AXES)[number];

type SourceAssessment = {
  source: string;
  sourceVersion?: string;
  instrumentId?: string;
  instrumentVersion?: string;
  itemSetStatus?: string;
  status?: string;
  assessedAt?: string;
  consentGrantedAt: string;
  scores?: Record<string, any>;
  sourceTypes?: string[];
  input?: Record<string, unknown>;
};

function finiteScore(value: unknown, minimum: number, maximum: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= minimum && value <= maximum;
}

@Injectable()
export class PersonalityCombinationService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  private async withLockedUser<T>(
    userId: number,
    operation: (user: User, repository: Repository<User>, manager: EntityManager) => Promise<T>,
  ): Promise<T> {
    return this.userRepo.manager.transaction(async (manager) => {
      const repository = manager.getRepository(User);
      const user = await repository.findOne({
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!user) throw new NotFoundException('User not found');
      return operation(user, repository, manager);
    });
  }

  private currentSources(metadata: any): {
    questionnaire?: SourceAssessment;
    text?: SourceAssessment;
    epochs: Record<string, string>;
  } {
    const epochs: Record<string, string> = {};
    const questionnaireConsent = metadata?.personalityQuestionnaireConsent;
    const questionnaire = metadata?.personalityQuestionnaire?.latestAssessment;
    const questionnaireScoresComplete =
      questionnaire &&
      OCEAN_AXES.every((axis) => finiteScore(questionnaire.scores?.[axis], 1, 5));
    if (
      questionnaireConsent?.enabled === true &&
      typeof questionnaireConsent.grantedAt === 'string' &&
      questionnaireConsent.grantedAt.trim() &&
      questionnaire?.consentGrantedAt === questionnaireConsent.grantedAt &&
      questionnaire?.source === 'bfi-29-fa' &&
      questionnaire?.instrumentId === 'bfi-29-fa' &&
      questionnaire?.instrumentVersion === 'bfi29-fa-minaei-hassani-1401-v1' &&
      questionnaire?.itemSetStatus === 'source_matched_item_set' &&
      questionnaire?.status === 'auxiliary_only_unvalidated' &&
      questionnaireScoresComplete
    ) {
      epochs.questionnaire = questionnaireConsent.grantedAt;
    }

    const textConsent = metadata?.personalityTextAnalysisConsent;
    const text = metadata?.personalityTextAnalysis?.latestAssessment;
    if (
      textConsent?.enabled === true &&
      typeof textConsent.grantedAt === 'string' &&
      textConsent.grantedAt.trim() &&
      text?.consentGrantedAt === textConsent.grantedAt
    ) {
      epochs.text = textConsent.grantedAt;
    }

    return {
      questionnaire: epochs.questionnaire ? questionnaire : undefined,
      text: epochs.text ? text : undefined,
      epochs,
    };
  }

  private createDimensions(
    questionnaire: SourceAssessment | undefined,
    text: SourceAssessment | undefined,
  ) {
    return Object.fromEntries(
      OCEAN_AXES.map((axis: OceanAxis) => {
        const observations: Array<Record<string, unknown>> = [];
        const questionnaireScore = questionnaire?.scores?.[axis];
        if (finiteScore(questionnaireScore, 1, 5)) {
          observations.push({
            source: 'bfi-29-fa',
            score: questionnaireScore,
            scale: { minimum: 1, maximum: 5 },
            instrumentId: questionnaire?.instrumentId ?? 'bfi-29-fa',
            instrumentVersion: questionnaire?.instrumentVersion ?? null,
            itemSetStatus: questionnaire?.itemSetStatus ?? 'unknown',
            assessedAt: questionnaire?.assessedAt ?? null,
          });
        }

        const textDimension = text?.scores?.[axis];
        const textScore = textDimension?.score;
        if (finiteScore(textScore, 0, 1)) {
          observations.push({
            source: 'self_authored_profile_and_messages',
            score: textScore,
            scale: { minimum: 0, maximum: 1 },
            confidence: finiteScore(textDimension?.confidence, 0, 0.5)
              ? textDimension.confidence
              : 0,
            confidenceCalibration: 'uncalibrated',
            evidenceRecords: Array.isArray(textDimension?.evidenceRecords)
              ? textDimension.evidenceRecords
              : [],
            assessedAt: text?.assessedAt ?? null,
            sourceVersion: text?.sourceVersion ?? null,
          });
        }
        return [axis, { observations }];
      }),
    );
  }

  async buildAndPersist(userId: number) {
    return this.withLockedUser(userId, async (user, repository) => {
      if (user.status !== 'active' || user.isCompleted !== true) {
        throw new ForbiddenException('حساب کاربری فعال و تکمیل‌شده نیست.');
      }

      const metadata = user.metadata ?? {};
      const current = this.currentSources(metadata);
      if (!current.questionnaire && !current.text) {
        throw new BadRequestException(
          'برای ساخت گزارش کمکی، دست‌کم یک ارزیابی با رضایت فعال و متعلق به دوره رضایت فعلی لازم است.',
        );
      }

      const sourceAssessments = {
        ...(current.questionnaire
          ? {
              questionnaire: {
                source: current.questionnaire.source ?? 'bfi-29-fa',
                instrumentId: current.questionnaire.instrumentId ?? 'bfi-29-fa',
                instrumentVersion: current.questionnaire.instrumentVersion ?? null,
                itemSetStatus: current.questionnaire.itemSetStatus ?? 'unknown',
                status: current.questionnaire.status ?? null,
                assessedAt: current.questionnaire.assessedAt ?? null,
                consentGrantedAt: current.epochs.questionnaire,
              },
            }
          : {}),
        ...(current.text
          ? {
              text: {
                source: current.text.source ?? 'self_authored_profile_and_messages',
                sourceVersion: current.text.sourceVersion ?? null,
                status: current.text.status ?? null,
                sourceTypes: current.text.sourceTypes ?? [],
                input: current.text.input ?? {},
                assessedAt: current.text.assessedAt ?? null,
                consentGrantedAt: current.epochs.text,
              },
            }
          : {}),
      };

      const assessment = {
        source: 'auxiliary_source_comparison',
        version: 'personality-auxiliary-comparison-v1',
        status: 'auxiliary_source_comparison',
        assessedAt: new Date().toISOString(),
        sourceConsentEpochs: current.epochs,
        sourceAssessmentRefs: {
          ...(current.questionnaire
            ? {questionnaire: {
                assessedAt: current.questionnaire.assessedAt ?? null,
                instrumentVersion: current.questionnaire.instrumentVersion ?? null,
              }}
            : {}),
          ...(current.text
            ? {text: {
                assessedAt: current.text.assessedAt ?? null,
                sourceVersion: current.text.sourceVersion ?? null,
              }}
            : {}),
        },
        sourceAssessments,
        dimensions: this.createDimensions(current.questionnaire, current.text),
        calibrated: false,
        matchingEligible: false,
        compositeScores: null,
        combinationPolicy:
          'provenance_preserving_parallel_observations_without_composite_scoring',
        limitations: [
          'این گزارش، شواهد هر منبع را کنار هم نگه می‌دارد و نمره مرکب تولید نمی‌کند.',
          'مقیاس BFI-29 (۱ تا ۵) و برآورد متن (۰ تا ۱) هم‌کالیبره نیستند؛ میانگین‌گیری یا مقایسه عددی آن‌ها بدون مطالعه کالیبراسیون معتبر نیست.',
          'این گزارش صرفاً کمکی است و تحت هیچ شرایطی به‌تنهایی مجوز ورود به Matching نیست.',
        ],
      };

      const previous = metadata.personalityAuxiliaryComparison ?? {};
      const history = Array.isArray(previous.assessmentHistory)
        ? [...previous.assessmentHistory]
        : [];
      if (previous.latestAssessment) history.push(previous.latestAssessment);

      user.metadata = {
        ...metadata,
        personalityAuxiliaryComparison: {
          ...previous,
          assessmentHistory: [...history, assessment].slice(-10, -1),
          latestAssessment: assessment,
        },
      };
      await repository.save(user);
      return assessment;
    });
  }

  async getCurrent(userId: number) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: ['id', 'status', 'isCompleted', 'metadata'],
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.status !== 'active' || user.isCompleted !== true) {
      return { enabled: false, assessment: null };
    }

    const current = this.currentSources(user.metadata ?? {});
    const stored = user.metadata?.personalityAuxiliaryComparison?.latestAssessment;
    const currentAssessmentRefs = {
      ...(current.questionnaire
        ? {questionnaire: {
            assessedAt: current.questionnaire.assessedAt ?? null,
            instrumentVersion: current.questionnaire.instrumentVersion ?? null,
          }}
        : {}),
      ...(current.text
        ? {text: {
            assessedAt: current.text.assessedAt ?? null,
            sourceVersion: current.text.sourceVersion ?? null,
          }}
        : {}),
    };
    if (
      !stored ||
      stored.source !== 'auxiliary_source_comparison' ||
      !isDeepStrictEqual(stored.sourceConsentEpochs ?? {}, current.epochs) ||
      !isDeepStrictEqual(stored.sourceAssessmentRefs ?? {}, currentAssessmentRefs)
    ) {
      return { enabled: true, assessment: null };
    }
    return { enabled: true, assessment: stored };
  }
}
