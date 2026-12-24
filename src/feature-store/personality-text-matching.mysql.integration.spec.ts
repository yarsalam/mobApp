import 'reflect-metadata';
import { jest } from '@jest/globals';
jest.setTimeout(60000);
import 'dotenv/config';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { EntitySchema, DataSource, In } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { Personality } from '../personality/entities/personality.entity';
import { UserFeatureSnapshot } from './entities/user-feature.entity';
import { FeatureWeightState } from './entities/feature-weight-state.entity';
import { FeatureStoreService } from './feature-store.service';
import { PersonalityService } from '../personality/personality.service';
import { PersonalityAIClient } from '../personality/services/personality-ai-client.service';
import { PersonalityWeightService } from '../personality/services/personality-weight.service';
import { PersonalityLearningService } from '../personality/services/personality-learning.service';
import { OpenRouterClientService } from '../ai-assistant/llm/openrouter-client.service';
import { RevenueScorerService } from '../suggestion/scoring/revenue-scorer.service';
import { PERSONALITY_TEXT_ANALYSIS_CONSENT_POLICY_VERSION } from '../personality/personality.service';

const mysqlUrl =
  process.env.MYSQL_INTEGRATION_URL ??
  (() => {
    const username = process.env.DB_USER ?? process.env.MYSQL_USER;
    const password =
      process.env.DB_PASS ??
      process.env.DB_PASSWORD ??
      process.env.MYSQL_PASSWORD;
    if (!username || !password) return undefined;
    return `mysql://${encodeURIComponent(username)}:${encodeURIComponent(password)}@127.0.0.1:3307/yarsalam_mobile_test`;
  })();
const mysqlDescribe = mysqlUrl ? describe : describe.skip;

// Deliberately isolated identifiers; never reuse existing QA users 101/102.
const FIXTURE_USER_IDS = [99128001, 99128002] as const;
const FIXTURE_PHONES = ['+499912800001', '+499912800002'] as const;
const PERSONALITY_WEIGHT_KEY = 'feature:weights:personality';

const AXES = [
  'openness',
  'conscientiousness',
  'extraversion',
  'agreeableness',
  'neuroticism',
] as const;

const scoreSets = [
  [0.91, 0.82, 0.23, 0.34, 0.45],
  [0.19, 0.28, 0.87, 0.76, 0.65],
] as const;

const makeMetadata = (index: number, epoch: string) => {
  const scores = Object.fromEntries(
    AXES.map((axis, axisIndex) => [
      axis,
      {
        score: scoreSets[index][axisIndex],
        confidenceCalibration: 'uncalibrated',
        evidenceRecords: [`qa-fixture-${FIXTURE_USER_IDS[index]}-${axis}`],
      },
    ]),
  );

  return {
    qaFixture: 'personality-text-matching-mysql-v1',
    personalityTextAnalysisConsent: {
      enabled: true,
      policyVersion: PERSONALITY_TEXT_ANALYSIS_CONSENT_POLICY_VERSION,
      grantedAt: epoch,
      sources: ['profile', 'messages', 'assistant_prompts'],
    },
    personalityTextAnalysis: {
      latestAssessment: {
        consentGrantedAt: epoch,
        policyVersion: PERSONALITY_TEXT_ANALYSIS_CONSENT_POLICY_VERSION,
        status: 'text_estimate_uncalibrated',
        sourceVersion: 'text-evidence-v2',
        matchingEligible: false,
        calibrated: false,
        scores,
      },
    },
    personalityMatchingTextConsent: {
      enabled: true,
                  textConsentGrantedAt: epoch,
      policyVersion: 'personality-matching-v1',
      grantedAt: new Date(Date.parse(epoch) + 1000).toISOString(),
      updatedAt: new Date(Date.parse(epoch) + 1000).toISOString(),
      revokedAt: null,
    },
  };
};

// Minimal EntitySchemas map only the columns this integration path reads/writes.
// They target the real entity classes but deliberately avoid loading unrelated User relations.
const userSchema = new EntitySchema<User>({
  name: 'User',
  target: User,
  tableName: 'user',
  columns: {
    id: { type: Number, primary: true, generated: true },
    phone: { type: String, unique: true, length: 32 },
    status: { type: String, nullable: true, length: 32 },
    isCompleted: { type: Boolean, default: false },
    gender: { type: String, nullable: true, length: 32 },
    metadata: { type: 'json', nullable: true },
  },
});

const personalitySchema = new EntitySchema<Personality>({
  name: 'Personality',
  target: Personality,
  tableName: 'personalities',
  columns: {
    id: { type: Number, primary: true, generated: true },
    userId: { type: Number, unique: true },
    openness: { type: 'float', nullable: true },
    conscientiousness: { type: 'float', nullable: true },
    extraversion: { type: 'float', nullable: true },
    agreeableness: { type: 'float', nullable: true },
    neuroticism: { type: 'float', nullable: true },
    ocean: { type: 'json', nullable: true },
    sentiment: { type: String, nullable: true },
    emotion: { type: String, nullable: true },
    updatedAt: { type: 'timestamp', updateDate: true },
  },
});

mysqlDescribe('Personality text Matching MySQL integration', () => {
  let dataSource: DataSource;
  let personalityService: PersonalityService;
  let featureStore: FeatureStoreService;
  let scorer: RevenueScorerService;
  let fixturesOwned = false;
  let epochs: string[];

  const redis = {
    get: async () => null,
    set: async () => 'OK',
    del: async () => 1,
  };

  beforeAll(async () => {
    if (!mysqlUrl) throw new Error('MYSQL_INTEGRATION_URL is required');

    const target = new URL(mysqlUrl);
    if (
      target.hostname !== '127.0.0.1' ||
      target.port !== '3307' ||
      target.pathname.replace(/^\//, '') !== 'yarsalam_mobile_test'
    ) {
      throw new Error(
        'Refusing integration test: MYSQL_INTEGRATION_URL must target 127.0.0.1:3307/yarsalam_mobile_test',
      );
    }

    dataSource = new DataSource({
      type: 'mysql',
      url: mysqlUrl,
      entities: [
        userSchema,
        personalitySchema,
        UserFeatureSnapshot,
        FeatureWeightState,
      ],
      synchronize: false,
      dropSchema: false,
      logging: false,
    });
    await dataSource.initialize();

    const userRepo = dataSource.getRepository(User);
    const featureRepo = dataSource.getRepository(UserFeatureSnapshot);
    const weightRepo = dataSource.getRepository(FeatureWeightState);

    // Refuse to take ownership if either fixture ID/phone or its snapshot exists.
    const [existingUsers, existingPhones, existingSnapshots, personalityWeight] =
      await Promise.all([
        userRepo.count({ where: { id: In([...FIXTURE_USER_IDS]) } }),
        userRepo.count({ where: { phone: In([...FIXTURE_PHONES]) } }),
        featureRepo.count({ where: { userId: In([...FIXTURE_USER_IDS]) } }),
        weightRepo.findOne({ where: { key: PERSONALITY_WEIGHT_KEY } }),
      ]);

    if (existingUsers || existingPhones || existingSnapshots) {
      throw new Error(
        'Synthetic fixture collision detected; refusing to modify existing rows',
      );
    }
    if (
      !personalityWeight ||
      !Array.isArray(personalityWeight.weights) ||
      personalityWeight.weights.length !== 5 ||
      !personalityWeight.weights.every(
        (value) => Number.isFinite(value) && value >= 0.1 && value <= 10,
      )
    ) {
      throw new Error(
        'Expected an existing valid feature:weights:personality row; refusing to create or alter shared weights',
      );
    }

    // Ownership is set only after every collision check has passed.
    fixturesOwned = true;

    const personalityRepo = dataSource.getRepository(Personality);
    personalityService = new PersonalityService(
      personalityRepo,
      userRepo,
      {} as any, // Message repository is not used by the consent/read gates under test.
      {} as PersonalityAIClient,
      {} as PersonalityWeightService,
      {} as PersonalityLearningService,
      {} as OpenRouterClientService,
    );

    featureStore = new FeatureStoreService(
      featureRepo,
      userRepo,
      redis as any,
      personalityService,
      {} as any,
      dataSource,
      {} as any,
      {} as any,
    );

    scorer = new RevenueScorerService(featureStore, redis as any);
  });

  beforeEach(async () => {
    if (!dataSource?.isInitialized || !fixturesOwned) return;

    const baseEpoch = new Date(Date.now() - 60_000).toISOString();
    epochs = [baseEpoch, new Date(Date.parse(baseEpoch) + 10_000).toISOString()];

    const userRepo = dataSource.getRepository(User);
    const featureRepo = dataSource.getRepository(UserFeatureSnapshot);

    for (let index = 0; index < FIXTURE_USER_IDS.length; index += 1) {
      const id = FIXTURE_USER_IDS[index];
      await userRepo.save(
        userRepo.create({
          id,
          phone: FIXTURE_PHONES[index],
          status: 'active',
          isCompleted: true,
          gender: index === 0 ? 'female' : 'male',
          metadata: makeMetadata(index, epochs[index]),
        }),
      );

      await featureRepo.save(
        featureRepo.create({
          userId: id,
          profileVector: Array.from({ length: 10 }, (_, n) =>
            index === 0 ? 0.2 + n * 0.01 : 0.8 - n * 0.01,
          ),
          personalityVector: [0, 0, 0, 0, 0],
          positivePreferenceCount: 0,
          negativePreferenceCount: 0,
          phase: 'cold',
          trustScore: 50,
        }),
      );
    }
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      try {
        if (fixturesOwned) {
          // Delete only rows owned by these two synthetic IDs.
          await dataSource.getRepository(UserFeatureSnapshot).delete({
            userId: In([...FIXTURE_USER_IDS]),
          });
          await dataSource.getRepository(User).delete({
            id: In([...FIXTURE_USER_IDS]),
          });
        }
      } finally {
        await dataSource.destroy();
      }
    }
  });

  it('passes current text consent through PersonalityService → FeatureStoreService → RevenueScorerService', async () => {
    const ids = [...FIXTURE_USER_IDS];
    const tierC = await personalityService.getBatchMatchingEligibility(ids);
    expect(tierC.get(FIXTURE_USER_IDS[0])).toBe(false);
    expect(tierC.get(FIXTURE_USER_IDS[1])).toBe(false);

    const signals = await personalityService.getBatchTextMatchingSignals(ids);
    expect(signals.size).toBe(2);
    expect(signals.get(FIXTURE_USER_IDS[0])?.consentEpoch).toBe(epochs[0]);
    expect(signals.get(FIXTURE_USER_IDS[1])?.consentEpoch).toBe(epochs[1]);

    const features = await featureStore.getBatchFeatures(ids);
    for (const id of ids) {
      const feature = features.get(id)!;
      expect(feature.personalityMatchingEligible).toBe(false);
      expect(feature.personalitySignalEligible).toBe(true);
      expect(feature.personalitySignalType).toBe('text_estimate_uncalibrated');
      expect(feature.personalitySignalDimensions).toHaveLength(5);
      expect(feature.personalityVector).toHaveLength(5);
      expect(feature.personalityVector!.some((value) => value !== 0)).toBe(true);
    }

    const scores = await scorer.scoreBatch(FIXTURE_USER_IDS[0], [FIXTURE_USER_IDS[1]]);
    expect(scores).toHaveLength(1);
    expect(scores[0].components.personalityFit).not.toBeNull();
    expect(scores[0].components.personalitySignalType).toBe(
      'text_estimate_uncalibrated',
    );
  });

  it('excludes the pairwise text signal when Matching consent is revoked for either fixture', async () => {
    const userRepo = dataSource.getRepository(User);
    const revoked = await userRepo.findOneByOrFail({ id: FIXTURE_USER_IDS[1] });
    revoked.metadata = {
      ...revoked.metadata,
      personalityMatchingTextConsent: {
        ...revoked.metadata?.personalityMatchingTextConsent,
        enabled: false,
                revokedAt: new Date().toISOString(),
      },
    };
    await userRepo.save(revoked);

    const signals = await personalityService.getBatchTextMatchingSignals([
      ...FIXTURE_USER_IDS,
    ]);
    expect(signals.has(FIXTURE_USER_IDS[0])).toBe(true);
    expect(signals.has(FIXTURE_USER_IDS[1])).toBe(false);

    const features = await featureStore.getBatchFeatures([...FIXTURE_USER_IDS]);
    expect(features.get(FIXTURE_USER_IDS[0])?.personalitySignalEligible).toBe(true);
    expect(features.get(FIXTURE_USER_IDS[1])?.personalitySignalEligible).toBe(false);

    const scores = await scorer.scoreBatch(FIXTURE_USER_IDS[0], [FIXTURE_USER_IDS[1]]);
    expect(scores).toHaveLength(1);
    expect(scores[0].components.personalityFit).toBeNull();
    expect(scores[0].components.personalitySignalType).toBeNull();
  });

  it('rejects stale text-consent epochs even when Matching consent remains enabled', async () => {
    const userRepo = dataSource.getRepository(User);
    const stale = await userRepo.findOneByOrFail({ id: FIXTURE_USER_IDS[1] });
    stale.metadata = {
      ...stale.metadata,
      personalityTextAnalysisConsent: {
        ...stale.metadata?.personalityTextAnalysisConsent,
        grantedAt: new Date(Date.parse(epochs[1]) + 5000).toISOString(),
      },
    };
    await userRepo.save(stale);

    const signals = await personalityService.getBatchTextMatchingSignals([
      ...FIXTURE_USER_IDS,
    ]);
    expect(signals.has(FIXTURE_USER_IDS[0])).toBe(true);
    expect(signals.has(FIXTURE_USER_IDS[1])).toBe(false);

    const scores = await scorer.scoreBatch(FIXTURE_USER_IDS[0], [FIXTURE_USER_IDS[1]]);
    expect(scores).toHaveLength(1);
    expect(scores[0].components.personalityFit).toBeNull();
  });
});
