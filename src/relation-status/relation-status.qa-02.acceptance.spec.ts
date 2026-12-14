import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { RelationStatusService } from './relation-status.service';

describe('QA-02 Batch 3 — Relation Status / Block Enforcement', () => {
  let service: any;
  let interactionRepo: any;
  let reportRepo: any;
  let blockRepo: any;
  let redis: any;

  const queryBuilder = (many: any[] = [], one: any = null) => ({
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getRawMany: jest.fn(async () => many),
    getRawOne: jest.fn(async () => one),
  });

  beforeEach(() => {
    interactionRepo = {
      createQueryBuilder: jest.fn(() => queryBuilder()),
    };
    reportRepo = {
      createQueryBuilder: jest.fn(() => queryBuilder()),
    };
    blockRepo = {
      createQueryBuilder: jest.fn(() => queryBuilder()),
    };
    redis = {
      get: jest.fn(async () => null),
      set: jest.fn(async () => undefined),
    };

    service = Object.create(RelationStatusService.prototype);
    Object.assign(service, {
      interactionRepo,
      reportRepo,
      blockRepo,
      redis,
    });
  });

  it('returns cached relation without querying repositories', async () => {
    const cached = {
      isBlocked: true,
      blockedByMe: false,
      blockedMe: true,
      effectiveState: 'blocked',
    };
    redis.get.mockResolvedValue(JSON.stringify(cached));

    await expect(service.getEffectiveRelation(1, 2)).resolves.toEqual(cached);

    expect(interactionRepo.createQueryBuilder).not.toHaveBeenCalled();
    expect(blockRepo.createQueryBuilder).not.toHaveBeenCalled();
    expect(reportRepo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('marks a relation as blocked when the current user blocked the target', async () => {
    blockRepo.createQueryBuilder.mockReturnValueOnce(
      queryBuilder([{ userId: 1, targetUserId: 2 }]),
    );

    const result = await service.getEffectiveRelation(1, 2);

    expect(result.isBlocked).toBe(true);
    expect(result.blockedByMe).toBe(true);
    expect(result.blockedMe).toBe(false);
    expect(result.effectiveState).toBe('blocked');
  });

  it('marks a relation as blocked when the target blocked the current user', async () => {
    blockRepo.createQueryBuilder.mockReturnValueOnce(
      queryBuilder([{ userId: 2, targetUserId: 1 }]),
    );

    const result = await service.getEffectiveRelation(1, 2);

    expect(result.isBlocked).toBe(true);
    expect(result.blockedByMe).toBe(false);
    expect(result.blockedMe).toBe(true);
    expect(result.effectiveState).toBe('blocked');
  });

  it('does not mark an unblocked relation as blocked', async () => {
    const result = await service.getEffectiveRelation(1, 2);

    expect(result.isBlocked).toBe(false);
    expect(result.blockedByMe).toBe(false);
    expect(result.blockedMe).toBe(false);
    expect(result.effectiveState).toBe('none');
  });

  it('gives block state priority over a match interaction', async () => {
    interactionRepo.createQueryBuilder.mockReturnValueOnce(
      queryBuilder([{ senderId: 1, receiverId: 2, i_type: 'match' }]),
    );
    blockRepo.createQueryBuilder.mockReturnValueOnce(
      queryBuilder([{ userId: 2, targetUserId: 1 }]),
    );

    const result = await service.getEffectiveRelation(1, 2);

    expect(result.isMatch).toBe(true);
    expect(result.isBlocked).toBe(true);
    expect(result.effectiveState).toBe('blocked');
  });

  it('stores the computed relation in Redis with a 60-second TTL', async () => {
    blockRepo.createQueryBuilder.mockReturnValueOnce(
      queryBuilder([{ userId: 1, targetUserId: 2 }]),
    );

    const result = await service.getEffectiveRelation(1, 2);

    expect(redis.set).toHaveBeenCalledWith(
      'relation:1:2',
      JSON.stringify(result),
      60,
    );
  });

  it('returns an empty map for an empty batch without querying repositories', async () => {
    const result = await service.getEffectiveRelationsBatch(1, []);

    expect(result).toBeInstanceOf(Map);
    expect(result.size).toBe(0);
    expect(blockRepo.createQueryBuilder).not.toHaveBeenCalled();
    expect(reportRepo.createQueryBuilder).not.toHaveBeenCalled();
    expect(interactionRepo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('maps blocks in both directions in batch relation lookup', async () => {
    const byMe = queryBuilder([{ targetUserId: 2 }]);
    const ofMe = queryBuilder([{ userId: 3 }]);

    blockRepo.createQueryBuilder
      .mockReturnValueOnce(byMe)
      .mockReturnValueOnce(ofMe);

    const result = await service.getEffectiveRelationsBatch(1, [2, 3]);

    expect(result.get(2)?.blockedByMe).toBe(true);
    expect(result.get(2)?.blockedMe).toBe(false);
    expect(result.get(2)?.isBlocked).toBe(true);
    expect(result.get(2)?.effectiveState).toBe('blocked');

    expect(result.get(3)?.blockedByMe).toBe(false);
    expect(result.get(3)?.blockedMe).toBe(true);
    expect(result.get(3)?.isBlocked).toBe(true);
    expect(result.get(3)?.effectiveState).toBe('blocked');
  });
});
