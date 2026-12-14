import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { UserSimilarityService } from './user-similarity.service';

describe('QA-01 ID-013 — Recent similar users image privacy', () => {
  const candidate = {
    id: 202,
    nickname: 'synthetic-candidate',
    city: 'Tehran',
    gender: 'female',
    birth_year: '1375',
    aboutme: 'synthetic profile',
    hobbies_self: ['reading'],
    values_self: ['honesty'],
    isFaceVerified: true,
    trustScore: 80,

    // Must never leak into SimilarUserResult.
    phone: 'SYNTHETIC_PHONE',
    password: 'SYNTHETIC_HASH',
    metadata: { internal: true },
    userImages: [
      {
        id: 1,
        url: '/private/pending-main.webp',
        isMain: true,
        approved: false,
        moderationStatus: 'pending',
        path: '/private/storage/pending-main.webp',
        visibility: 'private',
        allowed: false,
      },
      {
        id: 2,
        url: '/private/visible-image.webp',
        isMain: false,
        approved: true,
        moderationStatus: 'approved',
        path: '/private/storage/visible-image.webp',
        visibility: 'public',
        allowed: true,
      },
      {
        id: 3,
        url: '/private/visible-main.webp',
        isMain: true,
        approved: true,
        moderationStatus: 'approved',
        path: '/private/storage/visible-main.webp',
        visibility: 'public',
        allowed: true,
      },
    ],
  };

  const userRepository = {
    findOne: jest.fn<(...args: any[]) => Promise<any>>(),
    find: jest.fn<(...args: any[]) => Promise<any[]>>(),
  };

  const featureStore = {
    getUserFeatures: jest.fn<(...args: any[]) => Promise<any>>(),
  };

  const relationStatus = {
    getEffectiveRelationsBatch:
      jest.fn<(...args: any[]) => Promise<Map<number, any>>>(),
  };

  const userImageAccess = {
    filterVisibleImages: jest.fn(
      async (images: any[]) =>
        images.filter((image) => image.allowed === true),
    ),
  };

  let service: UserSimilarityService;

  beforeEach(() => {
    jest.clearAllMocks();

    userRepository.findOne.mockResolvedValue({
      id: 101,
      gender: 'male',
    });

    userRepository.find.mockResolvedValue([candidate]);

    featureStore.getUserFeatures.mockRejectedValue(
      new Error('Synthetic FeatureStore unavailable'),
    );

    relationStatus.getEffectiveRelationsBatch.mockResolvedValue(
      new Map([[202, { isBlocked: false }]]),
    );

    service = new UserSimilarityService(
      userRepository as any,
      featureStore as any,
      relationStatus as any,
      userImageAccess as any,
    );
  });

  it('never selects a hidden main image when an authorized image exists', async () => {
    const result = await service.findRecentSimilarUsers(101);

    expect(userImageAccess.filterVisibleImages).toHaveBeenCalledWith(
      candidate.userImages,
      202,
      101,
    );

    expect(result).toHaveLength(1);
    expect(result[0].avatar).toBe('/private/visible-main.webp');
  });

  it('returns null avatar when no image is authorized for the viewer', async () => {
    userImageAccess.filterVisibleImages.mockResolvedValueOnce([]);

    const result = await service.findRecentSimilarUsers(101);

    expect(result).toHaveLength(1);
    expect(result[0].avatar).toBeNull();
  });

  it('returns only the approved result fields and does not expose user or image internals', async () => {
    const result = await service.findRecentSimilarUsers(101);

    expect(Object.keys(result[0]).sort()).toEqual(
      [
        'id',
        'nickname',
        'city',
        'similarityScore',
        'avatar',
        'relation',
      ].sort(),
    );

    expect(JSON.stringify(result)).not.toContain('SYNTHETIC_PHONE');
    expect(JSON.stringify(result)).not.toContain('SYNTHETIC_HASH');
    expect(JSON.stringify(result)).not.toContain('/private/storage/');
    expect(JSON.stringify(result)).not.toContain('moderationStatus');
    expect(JSON.stringify(result)).not.toContain('metadata');
  });

  it('does not return blocked candidates or evaluate their images', async () => {
    relationStatus.getEffectiveRelationsBatch.mockResolvedValue(
      new Map([[202, { isBlocked: true }]]),
    );

    const result = await service.findRecentSimilarUsers(101);

    expect(result).toEqual([]);
    expect(userImageAccess.filterVisibleImages).not.toHaveBeenCalled();
  });
});
