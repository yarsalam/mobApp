import { describe, expect, it, jest } from '@jest/globals';
import { BoostService } from './boosts.service';
import { BoostController } from './boostController';
import { VipService } from '../vip/vip.service';
import { EntitlementService } from '../wallet/entitlement/entitlement.service';
import { AdminApiGuard } from 'src/admin-api/guards/api-key.guard';
import { EventType } from 'src/user-event/type/event-type.enum';

function createBoostHarness(existingEvent: any = null) {
  const boost = { id: 44, user: { id: 7001 }, instantCount: 5 };
  const increment = jest.fn(async (..._args: any[]) => undefined);
  const logWithManager = jest.fn(async (..._args: any[]) => undefined);

  const events = {
    findOne: jest.fn(async (..._args: any[]) => existingEvent),
  };

  const boosts = {
    createQueryBuilder: () => ({
      insert() { return this; },
      values() { return this; },
      orIgnore() { return this; },
      execute: async () => undefined,
    }),
    increment,
  };

  const manager = {
    getRepository: (entity: any) => {
      if (entity.name === 'PartitionedEvent') return events;
      return boosts;
    },
  };

  const repo: any = {
    findOne: jest.fn(async (..._args: any[]) => boost),
  };

  const dataSource: any = {
    transaction: jest.fn(async (callback: any) => callback(manager)),
  };

  const userEventService: any = { logWithManager };
  const queue: any = { enqueue: jest.fn(async (..._args: any[]) => undefined) };
  const phase: any = {
    get: jest.fn(async () => ({ phase: 'cold' })),
    learnFromFeedback: jest.fn(async () => undefined),
  };

  return {
    service: new BoostService(repo, phase, userEventService, queue, dataSource),
    repo, dataSource, events, increment, logWithManager, queue, phase,
  };
}

function createVipHarness(existingVip: any = null, existingEvent: any = null) {
  const finalVip = existingVip ?? {
    id: 91,
    userId: 7001,
    active: true,
    expiresAt: new Date(Date.now() + 30 * 86400000),
  };

  const vipRepo: any = {
    findOne: jest.fn(async (..._args: any[]) => existingVip),
    create: jest.fn((value: any) => value),
    save: jest.fn(async (value: any) => {
      Object.assign(finalVip, value);
      return finalVip;
    }),
    update: jest.fn(async (..._args: any[]) => ({ affected: 1 })),
  };

  const events = {
    findOne: jest.fn(async (..._args: any[]) => existingEvent),
  };

  const manager = {
    getRepository: (entity: any) => {
      if (entity.name === 'PartitionedEvent') return events;
      return vipRepo;
    },
  };

  const repo: any = {
    findOne: jest.fn(async (..._args: any[]) => finalVip),
    update: jest.fn(async (..._args: any[]) => ({ affected: 1 })),
  };

  const dataSource: any = {
    transaction: jest.fn(async (callback: any) => callback(manager)),
  };

  const userEventService: any = {
    log: jest.fn(async (..._args: any[]) => undefined),
    logWithManager: jest.fn(async (..._args: any[]) => undefined),
  };

  const queue: any = {
    enqueueVip: jest.fn(async (..._args: any[]) => undefined),
  };

  return {
    service: new VipService(repo, userEventService, queue, dataSource),
    repo, vipRepo, events, dataSource, userEventService, queue, finalVip,
  };
}

describe('QA-03 PAY-016 — Boost and VIP entitlement', () => {
  it('grants bundle boosts and writes a durable purchase receipt', async () => {
    const h = createBoostHarness();

    await h.service.grantInstantOnce(7001, 3, 'bundle:7001:order-1', 'gold');

    expect(h.dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(h.increment).toHaveBeenCalledTimes(1);
    expect(h.increment).toHaveBeenCalledWith(
      { user: { id: 7001 } },
      'instantCount',
      3,
    );
    expect(h.logWithManager).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        userId: 7001,
        type: EventType.PURCHASE,
        idempotencyKey: 'bundle:7001:order-1',
      }),
    );
  });

  it('does not grant boosts again when the same receipt already exists', async () => {
    const receipt = {
      type: EventType.PURCHASE,
      metadata: { entitlement: 'boost', amount: 3, bundleCode: 'gold' },
    };
    const h = createBoostHarness(receipt);

    await h.service.grantInstantOnce(7001, 3, 'bundle:7001:order-1', 'gold');

    expect(h.increment).not.toHaveBeenCalled();
    expect(h.logWithManager).not.toHaveBeenCalled();
  });

  it('rejects reuse of a boost idempotency key for different grant data', async () => {
    const h = createBoostHarness({
      type: EventType.PURCHASE,
      metadata: { entitlement: 'boost', amount: 2, bundleCode: 'silver' },
    });

    await expect(
      h.service.grantInstantOnce(7001, 3, 'bundle:7001:order-1', 'gold'),
    ).rejects.toThrow(/Idempotency key/);

    expect(h.increment).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, NaN, Infinity])(
    'rejects invalid boost grant count: %s',
    async (count) => {
      const h = createBoostHarness();

      await expect(
        h.service.grantInstantOnce(7001, count, 'bundle:7001:order-1', 'gold'),
      ).rejects.toThrow();

      expect(h.dataSource.transaction).not.toHaveBeenCalled();
    },
  );

  it('rejects an empty boost idempotency key', async () => {
    const h = createBoostHarness();

    await expect(
      h.service.grantInstantOnce(7001, 2, '  ', 'gold'),
    ).rejects.toThrow(/idempotency key/i);

    expect(h.dataSource.transaction).not.toHaveBeenCalled();
  });

  it('reports VIP active only when active flag and expiry are valid', async () => {
    const active = createVipHarness();
    active.repo.findOne.mockResolvedValue({
      userId: 7001,
      active: true,
      expiresAt: new Date(Date.now() + 60000),
    });

    await expect(active.service.hasVip(7001)).resolves.toBe(true);

    const expired = createVipHarness();
    expired.repo.findOne.mockResolvedValue({
      userId: 7001,
      active: true,
      expiresAt: new Date(Date.now() - 60000),
    });

    await expect(expired.service.hasVip(7001)).resolves.toBe(false);
  });

  it('extends an existing active VIP from its current expiry', async () => {
    const currentExpiry = new Date(Date.now() + 10 * 86400000);
    const existing = {
      id: 91,
      userId: 7001,
      active: true,
      expiresAt: currentExpiry,
    };
    const h = createVipHarness(existing);

    await h.service.activateVipOnce(7001, 30, 'vip:7001:order-1', 'vip30');

    expect(h.vipRepo.update).toHaveBeenCalledWith(
      { id: 91 },
      expect.objectContaining({ active: true }),
    );

    const updatedExpiry = h.vipRepo.update.mock.calls[0][1].expiresAt;
    expect(updatedExpiry.getTime()).toBe(currentExpiry.getTime() + 30 * 86400000);
    expect(h.userEventService.logWithManager).toHaveBeenCalledTimes(1);
    expect(h.queue.enqueueVip).toHaveBeenCalledWith(7001, expect.any(Date));
  });

  it('creates a new VIP record when no active VIP exists', async () => {
    const h = createVipHarness();

    await h.service.activateVipOnce(7001, 30, 'vip:7001:order-2', 'vip30');

    expect(h.vipRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 7001, active: true }),
    );
    expect(h.vipRepo.save).toHaveBeenCalledTimes(1);
    expect(h.userEventService.logWithManager).toHaveBeenCalledTimes(1);
    expect(h.queue.enqueueVip).toHaveBeenCalledTimes(1);
  });

  it('does not extend VIP twice when the same durable receipt is replayed', async () => {
    const h = createVipHarness(null, {
      type: EventType.VIP_ACTIVATED,
      metadata: { durationDays: 30, bundleCode: 'vip30' },
    });

    await h.service.activateVipOnce(7001, 30, 'vip:7001:order-1', 'vip30');

    expect(h.vipRepo.save).not.toHaveBeenCalled();
    expect(h.vipRepo.update).not.toHaveBeenCalled();
    expect(h.userEventService.logWithManager).not.toHaveBeenCalled();
    expect(h.queue.enqueueVip).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid VIP duration before starting a transaction', async () => {
    const h = createVipHarness();

    await expect(
      h.service.activateVipOnce(7001, 0, 'vip:7001:order-1', 'vip30'),
    ).rejects.toThrow(/duration/i);

    expect(h.dataSource.transaction).not.toHaveBeenCalled();
  });

  it('marks VIP inactive and records an expiry event', async () => {
    const h = createVipHarness();

    await h.service.expireVip(7001);

    expect(h.repo.update).toHaveBeenCalledWith(
      { userId: 7001, active: true },
      { active: false },
    );
    expect(h.userEventService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 7001,
        type: EventType.VIP_EXPIRED,
      }),
    );
  });

  it('does not grant wallet top-ups as bundle entitlements', async () => {
    const payments: any = { grantBundle: jest.fn(async () => undefined) };
    const service = new EntitlementService(payments);

    await service.grantFromPayment({
      id: 501,
      userId: 7001,
      productCode: 'wallet_charge',
      currency: 'IRT',
      amount: '100000',
    } as any);

    expect(payments.grantBundle).not.toHaveBeenCalled();
  });

  it('rejects an unsafe or unsupported payment amount before granting a bundle', async () => {
    const payments: any = { grantBundle: jest.fn(async () => undefined) };
    const service = new EntitlementService(payments);

    await expect(
      service.grantFromPayment({
        id: 502,
        userId: 7001,
        productCode: 'gold',
        currency: 'EUR',
        amount: '10',
      } as any),
    ).rejects.toThrow(/safely convertible/i);

    expect(payments.grantBundle).not.toHaveBeenCalled();
  });

  it('maps a valid paid bundle to an idempotent grant request', async () => {
    const payments: any = { grantBundle: jest.fn(async () => undefined) };
    const service = new EntitlementService(payments);

    await service.grantFromPayment({
      id: 503,
      userId: 7001,
      productCode: 'gold',
      currency: 'IRT',
      amount: '250000',
    } as any);

    expect(payments.grantBundle).toHaveBeenCalledWith(
      7001,
      'gold',
      expect.objectContaining({
        amountRials: 250000,
        source: 'payment',
        idempotencyKey: 'payment:503:bundle',
      }),
    );
  });

  it('protects the free Boost grant endpoint with AdminApiGuard', () => {
    const guards = Reflect.getMetadata(
      '__guards__',
      BoostController.prototype.grantFreeOnce,
    );

    expect(guards).toContain(AdminApiGuard);
  });
});
