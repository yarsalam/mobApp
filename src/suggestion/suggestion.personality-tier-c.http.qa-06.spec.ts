import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import { SuggestionController } from './suggestion.controller';
import { SuggestionService } from './suggestion.service';
import { UserEventService } from '../user-event/user-event.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PersonalityService } from '../personality/personality.service';
import { FeatureStoreService } from '../feature-store/feature-store.service';
import { RevenueScorerService } from './scoring/revenue-scorer.service';

const USER_A = 101;
const USER_B = 102;
const CITY = 'qa-test-city';
const EPOCH = '2026-12-15T10:00:00.000Z';

const AXES = [
  'openness',
  'conscientiousness',
  'extraversion',
  'agreeableness',
  'neuroticism',
] as const;

const validation = {
  tier: 'C',
  status: 'validated',
  validationId: 'qa-tier-c-validation-101-102',
  sourceVersion: 'qa-tier-c-fixture-v1',
  validatedDimensions: [...AXES],
  dimensionEvidence: Object.fromEntries(
    AXES.map((axis) => [
      axis,
      {
        reliabilityReportId: `qa-${axis}-reliability`,
        benchmarkAgreementReportId: `qa-${axis}-benchmark`,
        calibrationReportId: `qa-${axis}-calibration`,
        fairnessReviewId: `qa-${axis}-fairness`,
        independentEvaluationId: `qa-${axis}-independent`,
        matchingImpactReportId: `qa-${axis}-matching-impact`,
      },
    ]),
  ),
};

function makeUser(id: number, gender: 'women' | 'men') {
  return {
    id,
    status: 'active',
    isCompleted: true,
    gender,
    city: CITY,
    nickname: `QA User ${id}`,
    birth_year: 1370,
    birth_month: 1,
    birth_day: 1,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    trustScore: 80,
    canSendMessage: true,
    restrictedUntil: null,
    userImages: [],
    devices: [],
    metadata: {
      personalityMatchingQuestionnaireConsent: {
        enabled: true,
        source: 'validated_questionnaire',
        validationId: validation.validationId,
        policyVersion: 'personality-matching-v1',
        grantedAt: EPOCH,
      },
      personalityQuestionnaireConsent: {
        enabled: true,
        grantedAt: EPOCH,
      },
      personalityQuestionnaire: {
        latestAssessment: {
          source: 'validated_questionnaire',
          status: 'validated',
          consentGrantedAt: EPOCH,
          validation,
          scores: {
            openness: 0.80,
            conscientiousness: 0.70,
            extraversion: 0.60,
            agreeableness: 0.50,
            neuroticism: 0.40,
          },
        },
      },
    },
  };
}

function makePersonalityRow(userId: number) {
  return {
    userId,
    openness: 0.80,
    conscientiousness: 0.70,
    extraversion: 0.60,
    agreeableness: 0.50,
    neuroticism: 0.40,
  };
}

function makeSnapshot(userId: number) {
  const personalityVector =
    userId === USER_A
      ? [0.80, 0.70, 0.60, 0.50, 0.40]
      : [0.82, 0.72, 0.62, 0.52, 0.42];

  return {
    userId,
    profileVector: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    positivePreferenceVector: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    positivePreferenceCount: 3,
    behaviorVector: [1, 0, 0, 0, 0],
    personalityVector,
    geoVector: userId === USER_A ? [0.10, 0.10] : [0.11, 0.10],
    phase: 'warm',
    phaseScore: 0.7,
    trustScore: 80,
    avgLTV: 0,
    purchaseProbability: 0,
    responseProbability: 0,
    matchProbability: 0,
    retentionDays: 10,
    boostStrength: 0,
  };
}

function createHarness() {
  const users = [
    makeUser(USER_A, 'women'),
    makeUser(USER_B, 'men'),
  ];

  const userById = new Map(users.map((user) => [user.id, user]));
  const personalityRows = [
    makePersonalityRow(USER_A),
    makePersonalityRow(USER_B),
  ];
  const snapshots = [
    makeSnapshot(USER_A),
    makeSnapshot(USER_B),
  ];

  const personalityService = Object.create(
    PersonalityService.prototype,
  ) as PersonalityService;

  (personalityService as any).userRepo = {
    find: jest.fn(async () => users),
  };
  (personalityService as any).repo = {
    find: jest.fn(async () => personalityRows),
  };

  const featureStore = new FeatureStoreService(
    {
      find: jest.fn(async () => snapshots),
    } as any,
    {} as any,
    {
      get: jest.fn(async () => null),
      set: jest.fn(async () => 'OK'),
      del: jest.fn(async () => 1),
    } as any,
    personalityService,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );

  const scorer = new RevenueScorerService(
    featureStore,
    {
      get: jest.fn(async () => null),
      set: jest.fn(async () => 'OK'),
    } as any,
  );

  const relationsFor = (ids: number[]) =>
    new Map(
      ids.map((id) => [
        id,
        {
          isBlocked: false,
          isMatched: false,
          status: 'none',
        },
      ]),
    );

  const suggestionService = new SuggestionService(
    {
      findById: jest.fn(async (id: number) => userById.get(id) ?? null),
      findByIds: jest.fn(async (ids: number[]) =>
        ids.map((id) => userById.get(id)).filter(Boolean),
      ),
    } as any,
    {
      getUserInteractions: jest.fn(async () => []),
    } as any,
    {
      log: jest.fn(() => Promise.resolve()),
    } as any,
    {
      findCandidates: jest.fn(async (userId: number) =>
        userId === USER_A ? [USER_B] : [USER_A],
      ),
    } as any,
    scorer,
    {
      getAdaptiveEpsilon: jest.fn(() => 0),
      optimizeWithMMR: jest.fn(async (items: any[]) => items),
    } as any,
    {
      getEffectiveRelationsBatch: jest.fn(
        async (_userId: number, ids: number[]) => relationsFor(ids),
      ),
    } as any,
    {
      isPublicApprovedImage: jest.fn(() => false),
    } as any,
  );

  return { suggestionService };
}

describe('QA-06 — Tier-C personality Matching through HTTP', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const harness = createHarness();

    const moduleRef = await Test.createTestingModule({
      controllers: [SuggestionController],
      providers: [
        {
          provide: SuggestionService,
          useValue: harness.suggestionService,
        },
        {
          provide: UserEventService,
          useValue: { log: jest.fn(async () => undefined) },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: any) => {
          const req = context.switchToHttp().getRequest();
          const rawId = req.headers['x-qa-user-id'];
          const userId = Number(rawId);

          if (![USER_A, USER_B].includes(userId)) {
            return false;
          }

          // Synthetic QA identity only; no real JWT is verified.
          req.user = { id: userId };
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('rejects requests without a synthetic QA identity', async () => {
    await request(app.getHttpServer())
      .get('/suggestions')
      .expect(403);
  });

  it('returns user 102 in user 101 suggestions with personality score', async () => {
    const response = await request(app.getHttpServer())
      .get('/suggestions?limit=10')
      .set('x-qa-user-id', String(USER_A))
      .expect(200);

    expect(Array.isArray(response.body)).toBe(true);

    const match = response.body.find(
      (item: any) => item.id === USER_B,
    );

    expect(match).toBeDefined();
    expect(match.scoreComponents.personalityFit).not.toBeNull();
    expect(match.scoreComponents.personalityFit).toBeCloseTo(0.98, 5);
    expect(match.intelligenceScore).toBeGreaterThan(0);
  });

  it('returns user 101 in user 102 suggestions with personality score', async () => {
    const response = await request(app.getHttpServer())
      .get('/suggestions?limit=10')
      .set('x-qa-user-id', String(USER_B))
      .expect(200);

    expect(Array.isArray(response.body)).toBe(true);

    const match = response.body.find(
      (item: any) => item.id === USER_A,
    );

    expect(match).toBeDefined();
    expect(match.scoreComponents.personalityFit).not.toBeNull();
    expect(match.scoreComponents.personalityFit).toBeCloseTo(0.98, 5);
    expect(match.intelligenceScore).toBeGreaterThan(0);
  });
});
