import { describe, it, expect, jest } from '@jest/globals';
import { SuggestionService } from './suggestion.service';
import { UserImageAccessService } from 'src/user_images/access/user-image-access.service';
import { ImageVisibility } from 'src/user_images/enums/image-visibility.enum';

describe('Suggestion image visibility — D3', () => {
  const imageAccess = Object.create(
    UserImageAccessService.prototype,
  ) as UserImageAccessService;

  const image = (
    visibility: ImageVisibility,
    url: string,
    isMain = false,
    overrides: Record<string, unknown> = {},
  ) =>
    ({
      visibility,
      url,
      isMain,
      approved: true,
      moderationStatus: 'approved',
      aiAnalysisStatus: 'completed',
      aiSafetyStatus: 'clear',
      ...overrides,
    }) as any;

  const makeUser = (id: number, userImages: any[]) => ({
    id,
    nickname: `synthetic-${id}`,
    status: 'active',
    isCompleted: true,
    gender: 'female',
    city: 'Synthetic City',
    birth_year: '1370',
    hobbies_self: [],
    values_self: [],
    canSendMessage: true,
    restrictedUntil: null,
    trustScore: 50,
    createdAt: new Date('2020-01-01T00:00:00Z'),
    devices: [],
    userImages,
  });

  const makeScore = () =>
    ({
      compatibilityScore: 0.8,
      expectedRevenue: 10,
      confidence: 0.9,
      components: {},
    }) as any;

  const createService = (users: any[]) => {
    const service = Object.create(SuggestionService.prototype) as any;

    service.usersService = {
      findByIds: jest.fn(async () => users),
    };
    service.relationStatus = {
      getEffectiveRelationsBatch: jest.fn(
        async (_userId: number, candidateIds: number[]) =>
          new Map(candidateIds.map((id) => [id, { isBlocked: false }])),
      ),
    };
    service.imageAccess = imageAccess;

    return service;
  };

  it('uses only public images approved by moderation and completed AI safety for avatars', async () => {
    const users = [
      makeUser(2, [
        image(ImageVisibility.PUBLIC, '/public.webp', true),
        image(ImageVisibility.PRIVATE, '/private.webp'),
        image(ImageVisibility.CHAT_CONTACTS, '/contacts.webp'),
        image(ImageVisibility.SELECTED_USERS, '/selected.webp'),
        image(ImageVisibility.PUBLIC, '/pending.webp', false, {
          approved: false,
          moderationStatus: 'pending',
        }),
        image(ImageVisibility.PUBLIC, '/rejected.webp', false, {
          moderationStatus: 'rejected',
        }),
        image(ImageVisibility.PUBLIC, '/ai-pending.webp', false, {
          aiAnalysisStatus: 'pending',
          aiSafetyStatus: 'unknown',
        }),
        image(ImageVisibility.PUBLIC, '/ai-flagged.webp', false, {
          approved: false,
          moderationStatus: 'flagged',
          aiSafetyStatus: 'flagged',
        }),
        image(ImageVisibility.PUBLIC, '/admin-overridden.webp', false, {
          aiSafetyStatus: 'flagged',
        }),
      ]),
    ];

    const service = createService(users);
    const results = await service.enrichResults(
      1,
      [2],
      new Map([[2, makeScore()]]),
      'female',
    );

    expect(results).toHaveLength(1);
    expect(results[0].avatar).toBe('/public.webp');
  });

  it('prefers a public main image and otherwise falls back to the first public image', async () => {
    const users = [
      makeUser(2, [
        image(ImageVisibility.PUBLIC, '/first.webp'),
        image(ImageVisibility.PRIVATE, '/private-main.webp', true),
        image(ImageVisibility.PUBLIC, '/public-main.webp', true),
      ]),
      makeUser(3, [
        image(ImageVisibility.PRIVATE, '/private.webp', true),
        image(ImageVisibility.PUBLIC, '/fallback.webp'),
      ]),
    ];

    const service = createService(users);
    const results = await service.enrichResults(
      1,
      [2, 3],
      new Map([
        [2, makeScore()],
        [3, makeScore()],
      ]),
      'female',
    );

    expect(results.map((item: any) => item.avatar)).toEqual([
      '/public-main.webp',
      '/fallback.webp',
    ]);
  });

  it('returns null avatar when the candidate has no public approved image', async () => {
    const users = [
      makeUser(2, [
        image(ImageVisibility.PRIVATE, '/private.webp', true),
        image(ImageVisibility.CHAT_CONTACTS, '/contacts.webp'),
        image(ImageVisibility.PUBLIC, '/pending.webp', false, {
          approved: false,
          moderationStatus: 'pending',
        }),
      ]),
    ];

    const service = createService(users);
    const results = await service.enrichResults(
      1,
      [2],
      new Map([[2, makeScore()]]),
      'female',
    );

    expect(results).toHaveLength(1);
    expect(results[0].avatar).toBeNull();
  });

  it('preserves candidateIds order in the suggestion output', async () => {
    const users = [
      makeUser(2, [image(ImageVisibility.PUBLIC, '/two.webp', true)]),
      makeUser(3, [image(ImageVisibility.PUBLIC, '/three.webp', true)]),
      makeUser(4, [image(ImageVisibility.PUBLIC, '/four.webp', true)]),
    ];

    const service = createService(users);
    const results = await service.enrichResults(
      1,
      [4, 2, 3],
      new Map([
        [2, makeScore()],
        [3, makeScore()],
        [4, makeScore()],
      ]),
      'female',
    );

    expect(results.map((item: any) => item.id)).toEqual([4, 2, 3]);
    expect(results.map((item: any) => item.avatar)).toEqual([
      '/four.webp',
      '/two.webp',
      '/three.webp',
    ]);
  });
});
