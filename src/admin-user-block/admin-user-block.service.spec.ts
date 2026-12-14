import { describe, expect, it, jest } from '@jest/globals';
import { AdminUserBlockService } from './admin-user-block.service';
import { AdminUserBlock } from './entities/admin-user-block.entity';
import { AdminUserBlockAction } from './entities/admin-user-block-action.entity';
import { User } from '../users/entities/user.entity';
import { EventType } from '../user-event/type/event-type.enum';

const startsAt = new Date('2026-12-12T10:00:00.000Z');
const endsAt = new Date('2026-12-15T10:00:00.000Z');

const input = {
  userId: 42,
  actorType: 'system' as const,
  actorId: null,
  source: 'multiple_reports',
  reason: 'Three confirmed reports from distinct reporters',
  startsAt,
  endsAt,
  operationId: 'auto-block-user-42-window-001',
};

function makeHarness(options: {
  duplicateBlock?: any;
  priorAction?: any;
  priorBlock?: any;
  activeBlock?: any;
  actionBlock?: any;
  actionAfterLock?: any;
} = {}) {
  const block = {
    id: 501,
    userId: input.userId,
    actorType: 'system',
    actorId: null,
    source: input.source,
    reason: input.reason,
    startsAt,
    endsAt,
    status: 'active',
    operationId: input.operationId,
  };

  const blockRepo: any = {
    findOne: jest.fn(async (args: any) => {
      if (args.where?.operationId) return options.duplicateBlock ?? null;
      if (args.where?.id) {
        return options.actionBlock ?? options.priorBlock ?? null;
      }
      return null;
    }),
    create: jest.fn((value: any) => value),
    save: jest.fn(async (value: any) => ({ ...value, id: 501 })),
    createQueryBuilder: jest.fn(() => {
      const qb: any = {
        setLock: jest.fn(() => qb),
        where: jest.fn(() => qb),
        andWhere: jest.fn(() => qb),
        orderBy: jest.fn(() => qb),
        getOne: jest.fn(async () => options.activeBlock ?? null),
      };
      return qb;
    }),
  };

  let actionLookupCount = 0;
  const actionRepo: any = {
    findOne: jest.fn(async () => {
      actionLookupCount += 1;
      if (actionLookupCount === 1) return options.priorAction ?? null;
      return options.actionAfterLock ?? null;
    }),
    create: jest.fn((value: any) => value),
    save: jest.fn(async (value: any) => ({ ...value, id: 701 })),
  };

  const userRepo: any = {
    findOne: jest.fn(async () => ({ id: input.userId })),
  };

  const manager: any = {
    getRepository: jest.fn((entity: any) => {
      if (entity === AdminUserBlock) return blockRepo;
      if (entity === AdminUserBlockAction) return actionRepo;
      if (entity === User) return userRepo;
      throw new Error(`Unexpected repository: ${entity?.name}`);
    }),
  };

  const dataSource: any = {
    transaction: jest.fn(async (callback: any) => callback(manager)),
  };

  const userEventService: any = {
    logWithManager: jest.fn(async () => undefined),
  };

  const service = new AdminUserBlockService(dataSource, userEventService);

  return {
    service,
    block,
    blockRepo,
    actionRepo,
    userRepo,
    manager,
    dataSource,
    userEventService,
  };
}

describe('AdminUserBlockService.hasActiveBlock', () => {
  it('checks status, start time and finite or indefinite expiry', async () => {
    const now = new Date('2026-12-13T10:00:00.000Z');
    const qb: any = {
      select: jest.fn(() => qb),
      where: jest.fn(() => qb),
      andWhere: jest.fn(() => qb),
      getOne: jest.fn(async () => ({ id: 501 })),
    };
    const repository = {
      createQueryBuilder: jest.fn(() => qb),
    };
    const dataSource: any = {
      getRepository: jest.fn(() => repository),
    };
    const service = new AdminUserBlockService(dataSource, {} as any);

    await expect(service.hasActiveBlock(42, now)).resolves.toBe(true);

    expect(dataSource.getRepository).toHaveBeenCalledWith(AdminUserBlock);
    expect(qb.where).toHaveBeenCalledWith(
      'block.userId = :userId',
      { userId: 42 },
    );
    expect(qb.andWhere).toHaveBeenCalledWith(
      'block.status = :status',
      { status: 'active' },
    );
    expect(qb.andWhere).toHaveBeenCalledWith(
      'block.startsAt <= :now',
      { now },
    );
    expect(qb.andWhere).toHaveBeenCalledWith(
      '(block.endsAt IS NULL OR block.endsAt > :now)',
      { now },
    );

    qb.getOne.mockResolvedValue(null);
    await expect(service.hasActiveBlock(42, now)).resolves.toBe(false);
  });
});

describe('AdminUserBlockService.findActiveBlock', () => {
  it('returns the latest currently active block using the same expiry rules', async () => {
    const now = new Date('2026-12-13T10:00:00.000Z');
    const activeBlock = {
      id: 502,
      userId: 42,
      status: 'active',
      startsAt: new Date('2026-12-13T09:00:00.000Z'),
      endsAt: null,
    };

    const qb: any = {
      where: jest.fn(() => qb),
      andWhere: jest.fn(() => qb),
      orderBy: jest.fn(() => qb),
      addOrderBy: jest.fn(() => qb),
      getOne: jest.fn(async () => activeBlock),
    };
    const repository = {
      createQueryBuilder: jest.fn(() => qb),
    };
    const dataSource: any = {
      getRepository: jest.fn(() => repository),
    };
    const service = new AdminUserBlockService(dataSource, {} as any);

    await expect(service.findActiveBlock(42, now)).resolves.toBe(activeBlock);

    expect(dataSource.getRepository).toHaveBeenCalledWith(AdminUserBlock);
    expect(qb.where).toHaveBeenCalledWith(
      'block.userId = :userId',
      { userId: 42 },
    );
    expect(qb.andWhere).toHaveBeenCalledWith(
      'block.status = :status',
      { status: 'active' },
    );
    expect(qb.andWhere).toHaveBeenCalledWith(
      'block.startsAt <= :now',
      { now },
    );
    expect(qb.andWhere).toHaveBeenCalledWith(
      '(block.endsAt IS NULL OR block.endsAt > :now)',
      { now },
    );
    expect(qb.orderBy).toHaveBeenCalledWith('block.startsAt', 'DESC');
    expect(qb.addOrderBy).toHaveBeenCalledWith('block.id', 'DESC');

    qb.getOne.mockResolvedValue(null);
    await expect(service.findActiveBlock(42, now)).resolves.toBeNull();
  });

  it('rejects invalid user IDs', async () => {
    const dataSource: any = {
      getRepository: jest.fn(),
    };
    const service = new AdminUserBlockService(dataSource, {} as any);

    await expect(service.findActiveBlock(0)).rejects.toThrow(
      'A valid user ID is required',
    );
    expect(dataSource.getRepository).not.toHaveBeenCalled();
  });
});
describe('AdminUserBlockService', () => {
  it('creates a finite system block, action and audit event in one transaction', async () => {
    const h = makeHarness();

    const result = await h.service.createBlock(input);

    expect(result.created).toBe(true);
    expect(result.block.id).toBe(501);
    expect(h.dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(h.userRepo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: input.userId },
        lock: { mode: 'pessimistic_write' },
      }),
    );
    expect(h.actionRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        actionType: 'created',
        operationId: input.operationId,
      }),
    );
    expect(h.userEventService.logWithManager).toHaveBeenCalledWith(
      h.manager,
      expect.objectContaining({
        userId: input.userId,
        type: EventType.USER_AUTO_BLOCKED,
      }),
    );
  });

  it('replays an identical block operation without creating another block or event', async () => {
    const h = makeHarness({ duplicateBlock: hBlock() });

    const result = await h.service.createBlock(input);

    expect(result.created).toBe(false);
    expect(h.blockRepo.save).not.toHaveBeenCalled();
    expect(h.actionRepo.save).not.toHaveBeenCalled();
    expect(h.userEventService.logWithManager).not.toHaveBeenCalled();
  });

  it('rejects reuse of a block operationId with different data', async () => {
    const h = makeHarness({ duplicateBlock: hBlock() });

    await expect(
      h.service.createBlock({ ...input, reason: 'Different reason' }),
    ).rejects.toThrow('operationId was already used with different block data');

    expect(h.blockRepo.save).not.toHaveBeenCalled();
  });

  it('records a suppressed operation and does not emit another auto-block event', async () => {
    const activeBlock = {
      ...hBlock(),
      id: 888,
      operationId: 'an-earlier-operation',
      endsAt: new Date('2026-12-14T10:00:00.000Z'),
    };
    const h = makeHarness({ activeBlock });

    const result = await h.service.createBlock(input);

    expect(result.created).toBe(false);
    expect(result.block.id).toBe(888);
    expect(h.blockRepo.save).not.toHaveBeenCalled();
    expect(h.actionRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        adminUserBlockId: 888,
        actionType: 'suppressed',
        operationId: input.operationId,
      }),
    );
    expect(h.userEventService.logWithManager).not.toHaveBeenCalled();
  });

  it('replays a suppressed operation after the original active block is gone', async () => {
    const priorBlock = {
      ...hBlock(),
      id: 888,
      operationId: 'an-earlier-operation',
    };
    const priorAction = {
      adminUserBlockId: 888,
      actorType: 'system',
      actorId: null,
      actionType: 'suppressed',
      operationId: input.operationId,
      metadata: {
        requestedSource: input.source,
        requestedReason: input.reason,
        requestedEndsAt: input.endsAt.toISOString(),
        requestedStartsAt: input.startsAt.toISOString(),
      },
    };
    const h = makeHarness({ priorAction, priorBlock });

    const result = await h.service.createBlock(input);

    expect(result.created).toBe(false);
    expect(result.block.id).toBe(888);
    expect(h.blockRepo.save).not.toHaveBeenCalled();
    expect(h.actionRepo.save).not.toHaveBeenCalled();
    expect(h.userEventService.logWithManager).not.toHaveBeenCalled();
  });

  it('rejects a suppressed operation when its referenced block belongs to another user', async () => {
    const priorBlock = {
      ...hBlock(),
      id: 888,
      userId: 99,
      operationId: 'an-earlier-operation',
    };
    const priorAction = {
      adminUserBlockId: 888,
      actorType: 'system',
      actorId: null,
      actionType: 'suppressed',
      operationId: input.operationId,
      metadata: {
        requestedSource: input.source,
        requestedReason: input.reason,
        requestedEndsAt: input.endsAt.toISOString(),
        requestedStartsAt: input.startsAt.toISOString(),
      },
    };
    const h = makeHarness({ priorAction, priorBlock });

    await expect(h.service.createBlock(input)).rejects.toThrow(
      'operationId was already used for a different user',
    );

    expect(h.blockRepo.save).not.toHaveBeenCalled();
    expect(h.actionRepo.save).not.toHaveBeenCalled();
    expect(h.userEventService.logWithManager).not.toHaveBeenCalled();
  });

  it('rejects a suppressed operationId replayed with different data', async () => {
    const priorAction = {
      adminUserBlockId: 888,
      actorType: 'system',
      actorId: null,
      actionType: 'suppressed',
      operationId: input.operationId,
      metadata: {
        requestedSource: input.source,
        requestedReason: input.reason,
        requestedEndsAt: input.endsAt.toISOString(),
        requestedStartsAt: input.startsAt.toISOString(),
      },
    };
    const h = makeHarness({ priorAction });

    await expect(
      h.service.createBlock({ ...input, reason: 'Changed reason' }),
    ).rejects.toThrow('operationId was already used with different block data');

    expect(h.blockRepo.save).not.toHaveBeenCalled();
  });

  it('expires a due block and records exactly one expiry action', async () => {
    const dueBlock = {
      ...hBlock(),
      id: 901,
      status: 'active',
      endsAt: new Date(Date.now() - 60_000),
    };

    const expiryActionRepo: any = {
      findOne: jest.fn(async () => null),
      create: jest.fn((value: any) => value),
      save: jest.fn(async (value: any) => value),
    };

    const expiryBlockRepo: any = {
      createQueryBuilder: jest.fn(() => {
        const qb: any = {
          select: jest.fn(() => qb),
          where: jest.fn(() => qb),
          andWhere: jest.fn(() => qb),
          orderBy: jest.fn(() => qb),
          take: jest.fn(() => qb),
          getMany: jest.fn(async () => [{ id: dueBlock.id }]),
        };
        return qb;
      }),
      findOne: jest.fn(async () => dueBlock),
      save: jest.fn(async (value: any) => value),
    };

    const expiryManager: any = {
      getRepository: jest.fn((entity: any) => {
        if (entity === AdminUserBlock) return expiryBlockRepo;
        if (entity === AdminUserBlockAction) return expiryActionRepo;
        throw new Error(`Unexpected repository: ${entity?.name}`);
      }),
    };

    const expiryDataSource: any = {
      getRepository: jest.fn(() => expiryBlockRepo),
      transaction: jest.fn(async (callback: any) => callback(expiryManager)),
    };

    const service = new AdminUserBlockService(
      expiryDataSource,
      { logWithManager: jest.fn(async () => undefined) } as any,
    );

    await service.expireDueBlocks();

    expect(dueBlock.status).toBe('expired');
    expect(expiryBlockRepo.save).toHaveBeenCalledTimes(1);
    expect(expiryActionRepo.save).toHaveBeenCalledTimes(1);
    expect(expiryActionRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        adminUserBlockId: dueBlock.id,
        actorType: 'system',
        actorId: null,
        actionType: 'expired',
        operationId: `admin-block-expire:${dueBlock.id}:${dueBlock.endsAt.getTime()}`,
      }),
    );
  });

  it('does not expire a block extended before the locked recheck', async () => {
    const extendedBlock = {
      ...hBlock(),
      id: 902,
      status: 'active',
      endsAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    };

    const actionRepo: any = {
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    };

    const blockRepo: any = {
      createQueryBuilder: jest.fn(() => {
        const qb: any = {
          select: jest.fn(() => qb),
          where: jest.fn(() => qb),
          andWhere: jest.fn(() => qb),
          orderBy: jest.fn(() => qb),
          take: jest.fn(() => qb),
          getMany: jest.fn(async () => [{ id: extendedBlock.id }]),
        };
        return qb;
      }),
      findOne: jest.fn(async () => extendedBlock),
      save: jest.fn(),
    };

    const manager: any = {
      getRepository: jest.fn((entity: any) => {
        if (entity === AdminUserBlock) return blockRepo;
        if (entity === AdminUserBlockAction) return actionRepo;
        throw new Error(`Unexpected repository: ${entity?.name}`);
      }),
    };

    const dataSource: any = {
      getRepository: jest.fn(() => blockRepo),
      transaction: jest.fn(async (callback: any) => callback(manager)),
    };

    const service = new AdminUserBlockService(
      dataSource,
      { logWithManager: jest.fn(async () => undefined) } as any,
    );

    await service.expireDueBlocks();

    expect(extendedBlock.status).toBe('active');
    expect(blockRepo.save).not.toHaveBeenCalled();
    expect(actionRepo.save).not.toHaveBeenCalled();
  });

  it('does not process an already-expired block on a subsequent cron run', async () => {
    const queryBuilder = () => {
      const qb: any = {
        select: jest.fn(() => qb),
        where: jest.fn(() => qb),
        andWhere: jest.fn(() => qb),
        orderBy: jest.fn(() => qb),
        take: jest.fn(() => qb),
        getMany: jest.fn(async () => []),
      };
      return qb;
    };

    const blockRepo: any = {
      createQueryBuilder: jest.fn(queryBuilder),
    };

    const dataSource: any = {
      getRepository: jest.fn(() => blockRepo),
      transaction: jest.fn(),
    };

    const service = new AdminUserBlockService(
      dataSource,
      { logWithManager: jest.fn(async () => undefined) } as any,
    );

    await service.expireDueBlocks();
    await service.expireDueBlocks();

    expect(blockRepo.createQueryBuilder).toHaveBeenCalledTimes(2);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('extends a finite admin block and records the admin action without changing User restrictions', async () => {
    const actionBlock = {
      ...hBlock(),
      actorType: 'admin',
      actorId: 7,
      endsAt: new Date('2026-12-15T10:00:00.000Z'),
    };
    const h = makeHarness({ actionBlock });
    const newEndsAt = new Date('2026-12-20T10:00:00.000Z');

    const result = await h.service.extendBlock({
      blockId: actionBlock.id,
      actorId: 17,
      reason: 'Reviewed and extended',
      operationId: 'admin-extend-501-001',
      newEndsAt,
    });

    expect(result.endsAt).toEqual(newEndsAt);
    expect(h.blockRepo.save).toHaveBeenCalledTimes(1);
    expect(h.actionRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        adminUserBlockId: actionBlock.id,
        actorType: 'admin',
        actorId: 17,
        actionType: 'extended',
        previousEndsAt: new Date('2026-12-15T10:00:00.000Z'),
        newEndsAt,
        operationId: 'admin-extend-501-001',
      }),
    );
    expect(h.userRepo.findOne).not.toHaveBeenCalled();
    expect(h.userEventService.logWithManager).not.toHaveBeenCalled();
  });

  it('makes a finite admin block indefinite and records the admin action', async () => {
    const actionBlock = {
      ...hBlock(),
      actorType: 'admin',
      actorId: 7,
      endsAt: new Date('2026-12-15T10:00:00.000Z'),
    };
    const h = makeHarness({ actionBlock });

    const result = await h.service.makeBlockIndefinite({
      blockId: actionBlock.id,
      actorId: 17,
      reason: 'Explicit indefinite decision',
      operationId: 'admin-indefinite-501-001',
    });

    expect(result.endsAt).toBeNull();
    expect(actionBlock.endsAt).toBeNull();
    expect(h.blockRepo.save).toHaveBeenCalledTimes(1);
    expect(h.actionRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        adminUserBlockId: actionBlock.id,
        actorType: 'admin',
        actorId: 17,
        actionType: 'made_indefinite',
        newEndsAt: null,
        operationId: 'admin-indefinite-501-001',
      }),
    );
    expect(h.userRepo.findOne).not.toHaveBeenCalled();
  });

  it('revokes an active admin block and records the admin action', async () => {
    const actionBlock = {
      ...hBlock(),
      actorType: 'admin',
      actorId: 7,
    };
    const h = makeHarness({ actionBlock });

    const result = await h.service.revokeBlock({
      blockId: actionBlock.id,
      actorId: 17,
      reason: 'Admin reviewed the case',
      operationId: 'admin-revoke-501-001',
    });

    expect(result.status).toBe('revoked');
    expect(actionBlock.status).toBe('revoked');
    expect(h.blockRepo.save).toHaveBeenCalledTimes(1);
    expect(h.actionRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        adminUserBlockId: actionBlock.id,
        actorType: 'admin',
        actorId: 17,
        actionType: 'revoked',
        operationId: 'admin-revoke-501-001',
      }),
    );
    expect(h.userRepo.findOne).not.toHaveBeenCalled();
  });

  it('replays an identical admin action without another write', async () => {
    const actionBlock = {
      ...hBlock(),
      actorType: 'admin',
      actorId: 7,
      endsAt: new Date('2026-12-15T10:00:00.000Z'),
    };
    const newEndsAt = new Date('2026-12-20T10:00:00.000Z');
    const priorAction = {
      adminUserBlockId: actionBlock.id,
      actorType: 'admin',
      actorId: 17,
      actionType: 'extended',
      reason: 'Reviewed and extended',
      operationId: 'admin-extend-replay-501',
      metadata: { requestedEndsAt: newEndsAt.toISOString() },
    };
    const h = makeHarness({ actionBlock, priorAction });

    const result = await h.service.extendBlock({
      blockId: actionBlock.id,
      actorId: 17,
      reason: 'Reviewed and extended',
      operationId: 'admin-extend-replay-501',
      newEndsAt,
    });

    expect(result).toBe(actionBlock);
    expect(h.blockRepo.save).not.toHaveBeenCalled();
    expect(h.actionRepo.save).not.toHaveBeenCalled();
  });

  it('rejects reuse of an admin action operationId with different data', async () => {
    const actionBlock = { ...hBlock(), actorType: 'admin', actorId: 7 };
    const priorAction = {
      adminUserBlockId: actionBlock.id,
      actorType: 'admin',
      actorId: 17,
      actionType: 'revoked',
      reason: 'Original reason',
      operationId: 'admin-action-conflict-501',
      metadata: { requestedEndsAt: null },
    };
    const h = makeHarness({ actionBlock, priorAction });

    await expect(
      h.service.revokeBlock({
        blockId: actionBlock.id,
        actorId: 17,
        reason: 'Different reason',
        operationId: 'admin-action-conflict-501',
      }),
    ).rejects.toThrow(
      'operationId was already used with different admin action data',
    );

    expect(h.blockRepo.save).not.toHaveBeenCalled();
    expect(h.actionRepo.save).not.toHaveBeenCalled();
  });

  it('rejects extending an indefinite block without changing it', async () => {
    const actionBlock = {
      ...hBlock(),
      actorType: 'admin',
      actorId: 7,
      endsAt: null,
    };
    const h = makeHarness({ actionBlock });

    await expect(
      h.service.extendBlock({
        blockId: actionBlock.id,
        actorId: 17,
        reason: 'Extend indefinite block',
        operationId: 'admin-extend-indefinite-501',
        newEndsAt: new Date('2026-12-20T10:00:00.000Z'),
      }),
    ).rejects.toThrow('Indefinite admin blocks cannot be extended');

    expect(h.blockRepo.save).not.toHaveBeenCalled();
    expect(h.actionRepo.save).not.toHaveBeenCalled();
  });

  it('rejects making an already-indefinite block indefinite again', async () => {
    const actionBlock = {
      ...hBlock(),
      actorType: 'admin',
      actorId: 7,
      endsAt: null,
    };
    const h = makeHarness({ actionBlock });

    await expect(
      h.service.makeBlockIndefinite({
        blockId: actionBlock.id,
        actorId: 17,
        reason: 'Repeat indefinite action',
        operationId: 'admin-indefinite-repeat-501',
      }),
    ).rejects.toThrow('Admin block is already indefinite');

    expect(h.blockRepo.save).not.toHaveBeenCalled();
    expect(h.actionRepo.save).not.toHaveBeenCalled();
  });

  it('rejects changing a revoked block', async () => {
    const actionBlock = {
      ...hBlock(),
      actorType: 'admin',
      actorId: 7,
      status: 'revoked',
    };
    const h = makeHarness({ actionBlock });

    await expect(
      h.service.revokeBlock({
        blockId: actionBlock.id,
        actorId: 17,
        reason: 'Second revoke',
        operationId: 'admin-revoke-again-501',
      }),
    ).rejects.toThrow('Only active admin blocks can be changed');

    expect(h.blockRepo.save).not.toHaveBeenCalled();
    expect(h.actionRepo.save).not.toHaveBeenCalled();
  });

  it('rejects indefinite system-generated blocks before opening a transaction', async () => {
    const h = makeHarness();

    await expect(
      h.service.createBlock({ ...input, endsAt: null }),
    ).rejects.toThrow('System-generated blocks must have a finite expiry');

    expect(h.dataSource.transaction).not.toHaveBeenCalled();
  });
});

function hBlock() {
  return {
    id: 501,
    userId: input.userId,
    actorType: 'system',
    actorId: null,
    source: input.source,
    reason: input.reason,
    startsAt,
    endsAt,
    status: 'active',
    operationId: input.operationId,
  };
}
