import { describe, expect, it, jest } from '@jest/globals';
import { CreditsService } from './credits.service';
import { EventType } from 'src/user-event/type/event-type.enum';

function createHarness(initialBalance = 10, eventShouldFail = false) {
  let balance = initialBalance;

  const repo: any = {
    insert: jest.fn(async (..._args: any[]) => undefined),
    findOne: jest.fn(async (..._args: any[]) => ({
      userId: 7001,
      balance,
    })),
    create: jest.fn((value: any) => value),
    save: jest.fn(async (value: any) => value),
    decrement: jest.fn(async (_where: any, _column: string, amount: number) => {
      balance -= amount;
      return { affected: 1 };
    }),
    increment: jest.fn(async (_where: any, _column: string, amount: number) => {
      balance += amount;
      return { affected: 1 };
    }),
  };

  const userEventService: any = {
    log: jest.fn(async (..._args: any[]) => {
      if (eventShouldFail) {
        throw new Error('synthetic event persistence failure');
      }
    }),
    logWithManager: jest.fn(async (..._args: any[]) => undefined),
  };

  const boostQueueService: any = {
    enqueueHighCredit: jest.fn(async (..._args: any[]) => undefined),
  };

  const dataSource: any = {
    transaction: jest.fn(async (callback: any) =>
      callback({
        getRepository: () => ({
          findOne: jest.fn(async () => null),
          createQueryBuilder: () => ({
            insert() {
              return this;
            },
            values() {
              return this;
            },
            orIgnore() {
              return this;
            },
            execute: async () => undefined,
          }),
          increment: jest.fn(async () => undefined),
        }),
      }),
    ),
  };

  const service = new CreditsService(
    repo,
    userEventService,
    boostQueueService,
    dataSource,
  );

  return {
    service,
    repo,
    userEventService,
    boostQueueService,
    dataSource,
    getBalance: () => balance,
  };
}

describe('QA-03 PAY-015 — Credit consumption integrity', () => {
  it('consumes the requested amount and records one CREDITS_SPENT event', async () => {
    const h = createHarness(20);

    await h.service.consume(7001, 5, 'synthetic-test');

    expect(h.repo.decrement).toHaveBeenCalledTimes(1);
    expect(h.repo.decrement).toHaveBeenCalledWith(
      { userId: 7001 },
      'balance',
      5,
    );
    expect(h.userEventService.log).toHaveBeenCalledTimes(1);
    expect(h.userEventService.log).toHaveBeenCalledWith({
      userId: 7001,
      type: EventType.CREDITS_SPENT,
      metadata: { amount: 5, reason: 'synthetic-test' },
    });
    expect(h.getBalance()).toBe(15);
  });

  it('rejects consumption when the balance is insufficient without mutation', async () => {
    const h = createHarness(3);

    await expect(
      h.service.consume(7001, 5, 'synthetic-test'),
    ).rejects.toThrow();

    expect(h.repo.decrement).not.toHaveBeenCalled();
    expect(h.userEventService.log).not.toHaveBeenCalled();
    expect(h.getBalance()).toBe(3);
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid consumption amount: %s',
    async (amount) => {
      const h = createHarness(20);

      await expect(
        h.service.consume(7001, amount, 'synthetic-invalid-amount'),
      ).rejects.toThrow();

      expect(h.repo.decrement).not.toHaveBeenCalled();
      expect(h.userEventService.log).not.toHaveBeenCalled();
      expect(h.getBalance()).toBe(20);
    },
  );

  it('does not allow concurrent consumption to make the balance negative', async () => {
    const h = createHarness(10);

    const results = await Promise.allSettled([
      h.service.consume(7001, 7, 'concurrent-a'),
      h.service.consume(7001, 7, 'concurrent-b'),
    ]);

    const fulfilled = results.filter(
      (result) => result.status === 'fulfilled',
    );

    expect(fulfilled).toHaveLength(1);
    expect(h.getBalance()).toBeGreaterThanOrEqual(0);
    expect(h.repo.decrement).toHaveBeenCalledTimes(1);
  });

  it('keeps balance unchanged when spending-event persistence fails', async () => {
    const h = createHarness(20, true);

    await expect(
      h.service.consume(7001, 5, 'event-failure'),
    ).rejects.toThrow('synthetic event persistence failure');

    expect(h.getBalance()).toBe(20);
  });
});
