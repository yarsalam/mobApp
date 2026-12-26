import { describe, expect, it, jest, beforeEach } from '@jest/globals';

import { PhotoRankingService } from '../user_images/ranking/photo-ranking.service';

function setup(photos: any[]) {
  const imageRepo: any = {
    findOne: jest.fn(async () => ({
      id: 1,
      user: { id: 22 },
      views: 0,
      likes: 0,
      ...photos.find((p) => p.id === 1),
    })),
    find: jest.fn(async () => photos),
    save: jest.fn(async (value: any) => value),
  };

  const userEventService: any = {
    log: jest.fn(async () => undefined),
  };

  const service = new PhotoRankingService(imageRepo, userEventService);

  return { service, imageRepo, userEventService };
}

describe('PROFILE-PRIVACY-024..029 — Photo ranking moderation boundary', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('024 — auto-selects a pending image as main when no current main exists', async () => {
    const pending = {
      id: 1,
      user: { id: 22 },
      isMain: false,
      approved: false,
      moderationStatus: 'pending',
      views: 10,
      likes: 8,
      engagementScore: 0.8,
    };

    const { service, imageRepo } = setup([pending]);

    await service.updatePhotoScore(1, 'VIEW');

    expect(pending.isMain).toBe(true);
    expect(imageRepo.save).toHaveBeenCalledWith(pending);
  });

  it.each(['flagged', 'rejected'])(
    '025/026 — auto-selects a %s image as main when no current main exists',
    async (moderationStatus) => {
      const unapproved = {
        id: 1,
        user: { id: 22 },
        isMain: false,
        approved: false,
        moderationStatus,
        views: 10,
        likes: 8,
        engagementScore: 0.8,
      };

      const { service, imageRepo } = setup([unapproved]);

      await service.updatePhotoScore(1, 'VIEW');

      expect(unapproved.isMain).toBe(true);
      expect(imageRepo.save).toHaveBeenCalledWith(unapproved);
    },
  );

  it('027 — replaces an approved current main with a higher-scoring pending image', async () => {
    const currentMain = {
      id: 1,
      user: { id: 22 },
      isMain: true,
      approved: true,
      moderationStatus: 'approved',
      views: 100,
      likes: 20,
      engagementScore: 0.2,
    };

    const pending = {
      id: 2,
      user: { id: 22 },
      isMain: false,
      approved: false,
      moderationStatus: 'pending',
      views: 100,
      likes: 80,
      engagementScore: 0.8,
    };

    const { service, imageRepo } = setup([pending, currentMain]);

    await service.updatePhotoScore(1, 'VIEW');

    expect(currentMain.isMain).toBe(false);
    expect(pending.isMain).toBe(true);
    expect(imageRepo.save).toHaveBeenCalledWith([currentMain, pending]);
  });

  it('028 — getPhotoAdvice ranks and recommends a pending image', async () => {
    const pending = {
      id: 2,
      user: { id: 22 },
      approved: false,
      moderationStatus: 'pending',
      engagementScore: 0.8,
      faceCount: 1,
      smileScore: 0.9,
    };

    const { service, imageRepo } = setup([pending]);

    const advice = await service.getPhotoAdvice(22);

    expect(imageRepo.find).toHaveBeenCalledWith({
      where: { user: { id: 22 } },
    });
    expect(advice).toContain('Photo Boost');
  });

  it('029 — does not save a rejected image when the ranking list is empty', async () => {
    const { service, imageRepo } = setup([]);

    await service.updatePhotoScore(1, 'VIEW');

    expect(imageRepo.save).toHaveBeenCalledTimes(1);
    expect(imageRepo.find).toHaveBeenCalledWith({
      where: { user: { id: 22 } },
      order: { engagementScore: 'DESC' },
    });
  });
});
