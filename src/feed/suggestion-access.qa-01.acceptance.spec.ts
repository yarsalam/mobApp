import { describe, expect, it, jest } from '@jest/globals';
import { FeedRelationService } from './services/feed-relation.service';
import { SuggestionService } from '../suggestion/suggestion.service';

describe('QA-01 Batch 4 — Feed and Suggestions relation enforcement', () => {
  it('removes blocked users from Feed while preserving non-user items', async () => {
    const service = Object.create(FeedRelationService.prototype) as any;

    service.relationStatus = {
      getEffectiveRelationsBatch: jest.fn(async () =>
        new Map([
          [20, { isBlocked: true }],
          [30, { isBlocked: false, effectiveState: 'none' }],
        ]),
      ),
    };

    const relations = await service.filterBlockedUsers(10, [10, 20, 30, 20]);

    const feed = [
      { id: 'blocked', type: 'user', data: { id: 20 } },
      { id: 'allowed', type: 'user', data: { id: 30 } },
      { id: 'promotion', type: 'promotion', data: { id: 'promo-1' } },
    ];

    const result = service.applyRelationFilter(feed, relations);

    expect(result.map((item: any) => item.id)).toEqual([
      'allowed',
      'promotion',
    ]);
    expect(
      service.relationStatus.getEffectiveRelationsBatch,
    ).toHaveBeenCalledWith(10, [20, 30]);
  });

  it('does not produce a Feed relation map when relation lookup fails', async () => {
    const service = Object.create(FeedRelationService.prototype) as any;

    service.relationStatus = {
      getEffectiveRelationsBatch: jest.fn(async () => {
        throw new Error('synthetic relation lookup failure');
      }),
    };

    await expect(
      service.filterBlockedUsers(10, [20, 30]),
    ).rejects.toThrow('synthetic relation lookup failure');
  });

  it('excludes blocked candidates from Suggestions', async () => {
    const service = Object.create(SuggestionService.prototype) as any;

    service.usersService = {
      findByIds: jest.fn(async () => [
        {
          id: 20,
          gender: 'female',
          city: 'Synthetic City',
          createdAt: new Date('2020-01-01T00:00:00Z'),
        },
      ]),
    };

    service.relationStatus = {
      getEffectiveRelationsBatch: jest.fn(async () =>
        new Map([[20, { isBlocked: true }]]),
      ),
    };

    const result = await (service as any).enrichResults(
      10,
      [20],
      new Map([
        [
          20,
          {
            compatibilityScore: 0.8,
            expectedRevenue: 10,
            confidence: 0.9,
            decisionScore: 0.8,
            components: {},
          },
        ],
      ]),
      'female',
    );

    expect(result).toEqual([]);
    expect(service.relationStatus.getEffectiveRelationsBatch)
      .toHaveBeenCalledWith(10, [20]);
  });

  it('does not produce Suggestions when relation lookup fails', async () => {
    const service = Object.create(SuggestionService.prototype) as any;

    service.usersService = {
      findByIds: jest.fn(async () => [
        {
          id: 20,
          gender: 'female',
          city: 'Synthetic City',
          createdAt: new Date('2020-01-01T00:00:00Z'),
        },
      ]),
    };

    service.relationStatus = {
      getEffectiveRelationsBatch: jest.fn(async () => {
        throw new Error('synthetic relation lookup failure');
      }),
    };

    await expect(
      (service as any).enrichResults(
        10,
        [20],
        new Map([[20, { compatibilityScore: 0.8 }]]),
        'female',
      ),
    ).rejects.toThrow('synthetic relation lookup failure');
  });
});
