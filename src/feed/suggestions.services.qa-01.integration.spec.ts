import { describe, expect, it, jest } from '@jest/globals';
import { FeedAssemblerService } from './services/feed-assembler.service';
import { FeedScoringService } from './services/feed-scoring.service';
import { FeedRelationService } from './services/feed-relation.service';
import { SuggestionService } from '../suggestion/suggestion.service';
import { getTargetGender } from '../common/utils/gender.util';

describe('QA-01 — Feed and Suggestions service orchestration', () => {
  it('builds Feed through the full service path and filters blocked, duplicate, wrong-city and moderated candidates', async () => {
    const viewerId = 10;
    const targetGender = getTargetGender('male');

    const makeUser = (id: number, overrides: Record<string, any> = {}) => ({
      id,
      nickname: `Synthetic-${id}`,
      gender: targetGender,
      city: 'Synthetic City',
      createdAt: new Date('2025-01-01T00:00:00Z'),
      canSendMessage: true,
      trustScore: 80,
      hobbies_self: ['reading'],
      values_self: ['honesty'],
      userImages: [],
      ...overrides,
    });

    const users = new Map<number, any>([
      [30, makeUser(30)],
      [31, makeUser(31, { city: 'Other City' })],
      [40, makeUser(40)],
      [41, makeUser(41)],
      [42, makeUser(42, { canSendMessage: false })],
    ]);

    const candidateService = {
      getBoostedCandidates: jest.fn(async () => [40, 41]),
      getVipCandidates: jest.fn(async () => [40]),
      getHighCreditCandidates: jest.fn(async () => [42]),
      getSuggestionCandidates: jest.fn(async () => [
        {
          id: 30,
          nickname: 'Synthetic-30',
          gender: targetGender,
          city: 'Synthetic City',
          compatibilityScore: 90,
          intelligenceScore: 0.9,
          intelligenceConfidence: 0.95,
          trustScore: 80,
          trustMultiplier: 1.18,
          canSendMessage: true,
        },
        {
          id: 31,
          nickname: 'Synthetic-31',
          gender: targetGender,
          city: 'Other City',
          compatibilityScore: 85,
          intelligenceScore: 0.85,
          trustScore: 80,
          canSendMessage: true,
        },
      ]),
      getUsersByIds: jest.fn(async (ids: number[]) =>
        ids.map((id) => users.get(id)).filter(Boolean),
      ),
    };

    const relationStatus = {
      getEffectiveRelationsBatch: jest.fn(async (_viewerId: number, ids: number[]) =>
        new Map(
          ids.map((id) => [
            id,
            {
              isBlocked: id === 40,
              blockedByMe: id === 40,
              blockedMe: false,
              hasLiked: false,
              hasSuperLiked: false,
              likedByThem: false,
              superLikedByThem: false,
              isMatch: false,
              hasReported: false,
              hasMessaged: false,
              hasViewed: false,
              effectiveState: id === 40 ? 'blocked' : 'none',
            },
          ]),
        ),
      ),
    };

    const relationService = new FeedRelationService(relationStatus as any);
    const promotion = {
      id: 'synthetic-promotion',
      type: 'promotion',
      data: { variant: 'profile' },
    };

    const promotionService = {
      getAllowedPromotionTypes: jest.fn(() => ['profile']),
      decideBatch: jest.fn(async () => [promotion]),
    };

    const imageAccess = {
      filterVisibleImages: jest.fn(async (images: any[]) => images),
    };

    const seoCollector = {
      collectFeedMetrics: jest.fn(async () => undefined),
    };

    const service = new FeedAssemblerService(
      {
        findOne: jest.fn(async () => ({
          id: viewerId,
          gender: 'male',
          isCompleted: false,
          boost: null,
        })),
      } as any,
      { hasVip: jest.fn(async () => false) } as any,
      { get: jest.fn(async () => ({ balance: 0 })) } as any,
      seoCollector as any,
      candidateService as any,
      new FeedScoringService(),
      relationService,
      promotionService as any,
      {
        get: jest.fn(async () => ({
          userId: viewerId,
          phase: 'warm',
          everPaid: false,
        })),
      } as any,
      imageAccess as any,
    );

    const result = await service.buildFeed(viewerId, {
      limit: 2,
      city: 'Synthetic City',
    });

    const userIds = result
      .filter((item) => item.type === 'user')
      .map((item) => (item.data as any).id);

    expect(userIds).toEqual([30, 41]);
    expect(result.map((item) => item.type)).toEqual([
      'user',
      'promotion',
      'user',
    ]);

    expect(candidateService.getBoostedCandidates).toHaveBeenCalledWith(
      targetGender,
      3,
    );
    expect(candidateService.getVipCandidates).toHaveBeenCalledWith(
      targetGender,
      2,
    );
    expect(candidateService.getHighCreditCandidates).toHaveBeenCalledWith(
      targetGender,
      2,
    );
    expect(candidateService.getSuggestionCandidates).toHaveBeenCalledWith(
      viewerId,
      targetGender,
      2,
    );

    expect(candidateService.getUsersByIds).toHaveBeenCalled();
    expect(relationStatus.getEffectiveRelationsBatch).toHaveBeenCalledWith(
      viewerId,
      [30, 40, 41],
    );
    expect(promotionService.decideBatch).toHaveBeenCalled();
    expect(seoCollector.collectFeedMetrics).toHaveBeenCalledWith(
      viewerId,
      result.length,
    );

    expect(userIds).not.toContain(40);
    expect(userIds).not.toContain(42);
    expect(userIds).not.toContain(31);
    expect(userIds).not.toContain(viewerId);
  });

  it('runs the complete Suggestions pipeline, preserves MMR order and filters blocked, wrong-gender and moderated users', async () => {
    const viewerId = 10;
    const candidateIds = [20, 21, 22, 23, 24];

    const scoreFor = (candidateId: number, compatibilityScore: number) => ({
      userId: viewerId,
      candidateId,
      compatibilityScore,
      decisionScore: compatibilityScore,
      expectedRevenue: 10,
      confidence: 0.9,
      components: {},
    });

    const scores = candidateIds.map((id, index) =>
      scoreFor(id, 0.95 - index * 0.05),
    );

    const makeUser = (id: number, overrides: Record<string, any> = {}) => ({
      id,
      nickname: `Synthetic-${id}`,
      gender: 'female',
      city: 'Synthetic City',
      birth_year: '1370',
      birth_month: '1',
      birth_day: '1',
      createdAt: new Date('2025-01-01T00:00:00Z'),
      trustScore: 80,
      canSendMessage: true,
      hobbies_self: ['reading'],
      values_self: ['honesty'],
      devices: [{ isOnline: true }],
      userImages: [
        {
          url: `/private/${id}.jpg`,
          isMain: true,
          approved: false,
          visibility: 'private',
        },
        {
          url: `/public/${id}.jpg`,
          isMain: false,
          approved: true,
          visibility: 'public',
        },
      ],
      ...overrides,
    });

    // Deliberately return users in a different order from MMR.
    const users = [
      makeUser(24),
      makeUser(23, { canSendMessage: false }),
      makeUser(22, { gender: 'male' }),
      makeUser(21),
      makeUser(20),
    ];

    const vectorSearch = {
      findCandidates: jest.fn(async () => candidateIds),
    };

    const revenueScorer = {
      scoreBatch: jest.fn(async () => scores),
    };

    const interactionsService = {
      getUserInteractions: jest.fn(async () => []),
    };

    const diversityOptimizer = {
      getAdaptiveEpsilon: jest.fn(() => 0.3),
      optimizeWithMMR: jest.fn(async () => [
        { id: 21, score: 0.9 },
        { id: 20, score: 0.8 },
        { id: 24, score: 0.7 },
        { id: 22, score: 0.6 },
        { id: 23, score: 0.5 },
      ]),
    };

    const relationStatus = {
      getEffectiveRelationsBatch: jest.fn(async () =>
        new Map([
          [20, { isBlocked: true, effectiveState: 'blocked' }],
          [21, { isBlocked: false, effectiveState: 'none' }],
          [22, { isBlocked: false, effectiveState: 'none' }],
          [23, { isBlocked: false, effectiveState: 'none' }],
          [24, { isBlocked: false, effectiveState: 'none' }],
        ]),
      ),
    };

    const imageAccess = {
      isPublicApprovedImage: jest.fn(
        (image: any) =>
          image.approved === true && image.visibility === 'public',
      ),
    };

    const userEventService = {
      log: jest.fn(async () => undefined),
    };

    const service = new SuggestionService(
      {
        findById: jest.fn(),
        findByIds: jest.fn(async () => users),
      } as any,
      interactionsService as any,
      userEventService as any,
      vectorSearch as any,
      revenueScorer as any,
      diversityOptimizer as any,
      relationStatus as any,
      imageAccess as any,
    );

    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.99);

    try {
      const result = await service.getSuggestionsForUser(viewerId, {
        limit: 2,
        city: 'Synthetic City',
        targetGender: 'female',
      });

      expect(vectorSearch.findCandidates).toHaveBeenCalledWith(
        viewerId,
        200,
        'female',
      );
      expect(revenueScorer.scoreBatch).toHaveBeenCalledWith(
        viewerId,
        candidateIds,
      );
      expect(interactionsService.getUserInteractions).toHaveBeenCalledWith(
        viewerId,
      );
      expect(diversityOptimizer.optimizeWithMMR).toHaveBeenCalledWith(
        scores.map((score) => ({
          id: score.candidateId,
          score: score.decisionScore,
        })),
        5,
        0.72,
      );

      expect(relationStatus.getEffectiveRelationsBatch).toHaveBeenCalledWith(
        viewerId,
        [21, 20, 24, 22, 23],
      );

      expect(result.map((item) => item.id)).toEqual([21, 24]);
      expect(result[0].avatar).toBe('/public/21.jpg');
      expect(result[1].avatar).toBe('/public/24.jpg');
      expect(result[0].isOnline).toBe(true);

      expect(result.some((item) => item.id === 20)).toBe(false);
      expect(result.some((item) => item.id === 22)).toBe(false);
      expect(result.some((item) => item.id === 23)).toBe(false);
      expect(result.some((item) => item.id === viewerId)).toBe(false);

      expect(imageAccess.isPublicApprovedImage).toHaveBeenCalled();
      expect(userEventService.log).toHaveBeenCalled();
    } finally {
      randomSpy.mockRestore();
    }
  });

  it('sends only candidates with valid scorer results into MMR and enrichment', async () => {
    const viewerId = 10;
    const candidateIds = [20, 21];
    const validScore = {
      userId: viewerId,
      candidateId: 20,
      compatibilityScore: 0.8,
      decisionScore: 0.8,
      expectedRevenue: 0,
      confidence: 0.4,
      components: {},
    };

    const vectorSearch = {
      findCandidates: jest.fn(async () => candidateIds),
    };
    const revenueScorer = {
      scoreBatch: jest.fn(async () => [validScore]),
    };
    const interactionsService = {
      getUserInteractions: jest.fn(async () => []),
    };
    const diversityOptimizer = {
      getAdaptiveEpsilon: jest.fn(() => 0),
      optimizeWithMMR: jest.fn(async (items: { id: number; score: number }[]) =>
        items,
      ),
    };
    const relationStatus = {
      getEffectiveRelationsBatch: jest.fn(async () =>
        new Map([[20, { isBlocked: false, effectiveState: 'none' }]]),
      ),
    };
    const userEventService = {
      log: jest.fn(async () => undefined),
    };
    const user = {
      id: 20,
      nickname: 'Synthetic-20',
      gender: 'female',
      city: 'Synthetic City',
      birth_year: '1370',
      birth_month: '1',
      birth_day: '1',
      createdAt: new Date('2025-01-01T00:00:00Z'),
      trustScore: 80,
      canSendMessage: true,
      hobbies_self: [],
      values_self: [],
      devices: [],
      userImages: [],
    };
    const usersService = {
      findById: jest.fn(),
      findByIds: jest.fn(async () => [user]),
    };
    const imageAccess = {
      isPublicApprovedImage: jest.fn(() => false),
    };

    const service = new SuggestionService(
      usersService as any,
      interactionsService as any,
      userEventService as any,
      vectorSearch as any,
      revenueScorer as any,
      diversityOptimizer as any,
      relationStatus as any,
      imageAccess as any,
    );

    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.99);

    try {
      const result = await service.getSuggestionsForUser(viewerId, {
        limit: 10,
        city: 'Synthetic City',
        targetGender: 'female',
      });

      expect(result.map((item) => item.id)).toEqual([20]);
      expect(diversityOptimizer.optimizeWithMMR).toHaveBeenCalledWith(
        [{ id: 20, score: 0.8 }],
        1,
        0.72,
      );
      expect(usersService.findByIds).toHaveBeenCalledWith(
        [20],
        expect.objectContaining({
          relations: ['userImages', 'boost', 'devices'],
        }),
      );
      expect(relationStatus.getEffectiveRelationsBatch).toHaveBeenCalledWith(
        viewerId,
        [20],
      );
      expect(result.some((item) => item.id === 21)).toBe(false);
    } finally {
      randomSpy.mockRestore();
    }
  });

  it('returns an empty Suggestions result for an invalid user ID without calling external dependencies', async () => {
    const vectorSearch = {
      findCandidates: jest.fn(),
    };

    const service = new SuggestionService(
      {} as any,
      {} as any,
      {} as any,
      vectorSearch as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect(
      service.getSuggestionsForUser(0, { limit: 10 }),
    ).resolves.toEqual([]);

    expect(vectorSearch.findCandidates).not.toHaveBeenCalled();
  });
});
