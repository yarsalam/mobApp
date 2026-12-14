import { describe, expect, it, jest } from '@jest/globals';
import { InteractionsService } from './interaction.service';

describe('QA-01 Batch 5 — Interactions', () => {
  const createService = () => {
    const service = Object.create(InteractionsService.prototype) as any;

    service.userRepo = {
      findOne: jest.fn(),
    };

    service.reportBlockService = {
      getBlockedUserIds: jest.fn(async () => []),
    };

    service.interactionRepo = {
      create: jest.fn((value: any) => value),
      save: jest.fn(async (value: any) => ({ id: 501, ...value })),
    };

    service.redis = {
      del: jest.fn(async () => undefined),
    };

    service.doPostInteractionTasks = jest.fn(async () => undefined);

    return service;
  };

  it('allows an active user to interact with another active user', async () => {
    const service = createService();

    service.userRepo.findOne
      .mockResolvedValueOnce({ id: 10, status: 'active' })
      .mockResolvedValueOnce({ id: 20, status: 'active' });

    await expect(service.canInteract(10, 20)).resolves.toBe(true);
  });

  it('rejects interaction with self', async () => {
    const service = createService();

    await expect(service.canInteract(10, 10)).resolves.toBe(false);

    expect(service.userRepo.findOne).not.toHaveBeenCalled();
  });

  it('rejects interaction when sender is inactive', async () => {
    const service = createService();

    service.userRepo.findOne
      .mockResolvedValueOnce({ id: 10, status: 'suspended' })
      .mockResolvedValueOnce({ id: 20, status: 'active' });

    await expect(service.canInteract(10, 20)).resolves.toBe(false);
  });

  it('rejects interaction when target is inactive', async () => {
    const service = createService();

    service.userRepo.findOne
      .mockResolvedValueOnce({ id: 10, status: 'active' })
      .mockResolvedValueOnce({ id: 20, status: 'inactive' });

    await expect(service.canInteract(10, 20)).resolves.toBe(false);
  });

  it('rejects interaction when either user has blocked the other', async () => {
    const service = createService();

    service.userRepo.findOne
      .mockResolvedValueOnce({ id: 10, status: 'active' })
      .mockResolvedValueOnce({ id: 20, status: 'active' });

    service.reportBlockService.getBlockedUserIds
      .mockResolvedValueOnce([20])
      .mockResolvedValueOnce([]);

    await expect(service.canInteract(10, 20)).resolves.toBe(false);
  });

  it.each(['view', 'like', 'superlike'] as const)(
    'persists %s and invalidates both relation cache directions',
    async (type) => {
      const service = createService();
      service.canInteract = jest.fn(async () => true);

      const result = await service.record(10, 20, type, {
        source: 'qa-01',
      });

      expect(service.interactionRepo.create).toHaveBeenCalledWith({
        sender: { id: 10 },
        receiver: { id: 20 },
        type,
        metadata: { source: 'qa-01' },
      });

      expect(service.interactionRepo.save).toHaveBeenCalled();
      expect(result).toMatchObject({ id: 501, type });
      expect(service.redis.del).toHaveBeenCalledWith('relation:10:20');
      expect(service.redis.del).toHaveBeenCalledWith('relation:20:10');
    },
  );

  it('does not persist an interaction when authorization rejects it', async () => {
    const service = createService();
    service.canInteract = jest.fn(async () => false);

    await expect(service.record(10, 20, 'like')).resolves.toBeNull();

    expect(service.interactionRepo.create).not.toHaveBeenCalled();
    expect(service.interactionRepo.save).not.toHaveBeenCalled();
    expect(service.redis.del).not.toHaveBeenCalled();
  });
});
