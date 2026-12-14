import { DataSource, EntitySchema, In } from 'typeorm';
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from '@jest/globals';

import { User } from '../users/entities/user.entity';
import { AdminUserBlock } from './entities/admin-user-block.entity';
import { AdminUserBlockAction } from './entities/admin-user-block-action.entity';
import { PartitionedEvent } from '../user-event/entities/partitioned-event.entity';
import { EventOutbox } from '../user-event/entities/event-outbox.entity';
import { EventType } from '../user-event/type/event-type.enum';
import { UserEventService } from '../user-event/user-event.service';
import { AdminUserBlockService } from './admin-user-block.service';

const mysqlUrl = process.env.MYSQL_INTEGRATION_URL;
const mysqlDescribe = mysqlUrl ? describe : describe.skip;

const TEST_USERS = [
  99127001,
  99127002,
  99127003,
  99127004,
  99127005,
  99127006,
];

const userSchema = new EntitySchema<User>({
  name: 'User',
  target: User,
  tableName: 'user',
  columns: {
    id: { type: Number, primary: true },
    canSendMessage: { type: Boolean, default: true },
    restrictedUntil: { type: 'timestamp', nullable: true },
    status: { type: 'varchar', length: 24, default: 'active' },
  },
});

const blockSchema = new EntitySchema<AdminUserBlock>({
  name: 'AdminUserBlock',
  target: AdminUserBlock,
  tableName: 'admin_user_blocks',
  columns: {
    id: { type: Number, primary: true, generated: true },
    userId: { type: Number },
    actorType: { type: 'varchar', length: 16 },
    actorId: { type: 'int', nullable: true },
    source: { type: 'varchar', length: 32 },
    reason: { type: 'text' },
    startsAt: { type: 'datetime', precision: 3 },
    endsAt: { type: 'datetime', precision: 3, nullable: true },
    status: { type: 'varchar', length: 16, default: 'active' },
    operationId: { type: 'varchar', length: 128, unique: true },
    createdAt: { type: 'datetime', precision: 3, createDate: true },
    updatedAt: { type: 'datetime', precision: 3, updateDate: true },
  },
  relations: {
    user: {
      type: 'many-to-one',
      target: () => User,
      joinColumn: { name: 'userId' },
      onDelete: 'RESTRICT',
    },
  },
});

const actionSchema = new EntitySchema<AdminUserBlockAction>({
  name: 'AdminUserBlockAction',
  target: AdminUserBlockAction,
  tableName: 'admin_user_block_actions',
  columns: {
    id: { type: Number, primary: true, generated: true },
    adminUserBlockId: { type: Number },
    actorType: { type: 'varchar', length: 16 },
    actorId: { type: 'int', nullable: true },
    actionType: { type: 'varchar', length: 24 },
    reason: { type: 'text', nullable: true },
    previousEndsAt: { type: 'datetime', precision: 3, nullable: true },
    newEndsAt: { type: 'datetime', precision: 3, nullable: true },
    operationId: { type: 'varchar', length: 128, unique: true },
    metadata: { type: 'json', nullable: true },
    createdAt: { type: 'datetime', precision: 3, createDate: true },
  },
  relations: {
    adminUserBlock: {
      type: 'many-to-one',
      target: () => AdminUserBlock,
      joinColumn: { name: 'adminUserBlockId' },
      onDelete: 'RESTRICT',
    },
  },
});

const eventSchema = new EntitySchema<PartitionedEvent>({
  name: 'PartitionedEvent',
  target: PartitionedEvent,
  tableName: 'user_events',
  columns: {
    id: { type: Number, primary: true, generated: true },
    userId: { type: Number },
    type: { type: 'varchar', length: 100 },
    metadata: { type: 'json', nullable: true },
    idempotencyKey: { type: 'varchar', length: 128, nullable: true },
    createdAt: { type: 'datetime', createDate: true },
  },
  uniques: [{
    name: 'UQ_moderation_test_user_event_idempotency',
    columns: ['userId', 'idempotencyKey'],
  }],
});

const outboxSchema = new EntitySchema<EventOutbox>({
  name: 'EventOutbox',
  target: EventOutbox,
  tableName: 'event_outbox',
  columns: {
    id: { type: Number, primary: true, generated: true },
    eventId: { type: Number, unique: true },
    userId: { type: Number },
    type: { type: 'varchar', length: 64 },
    status: { type: 'varchar', length: 20, default: 'pending' },
    attempts: { type: 'int', default: 0 },
    lastError: { type: 'text', nullable: true },
    dispatchedAt: { type: 'timestamp', nullable: true },
    createdAt: { type: 'datetime', createDate: true },
    updatedAt: { type: 'datetime', updateDate: true },
  },
});

mysqlDescribe('AdminUserBlock MySQL integration', () => {
  let dataSource: DataSource;
  let service: AdminUserBlockService;
  let fixturesOwned = false;

  const createSupportTables = async () => {
    const userColumns = await dataSource.query(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'user'
         AND COLUMN_NAME = 'status'`,
    );
    if (userColumns.length === 0) {
      await dataSource.query(
        `ALTER TABLE user
         ADD COLUMN status varchar(24) NOT NULL DEFAULT 'active'`,
      );
    }

    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS blocks (
        id int NOT NULL AUTO_INCREMENT,
        userId int NOT NULL,
        targetUserId int NOT NULL,
        PRIMARY KEY (id)
      ) ENGINE=InnoDB
    `);

    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS admin_user_blocks (
        id int NOT NULL AUTO_INCREMENT,
        userId int NOT NULL,
        actorType varchar(16) NOT NULL,
        actorId int DEFAULT NULL,
        source varchar(32) NOT NULL,
        reason text NOT NULL,
        startsAt datetime(3) NOT NULL,
        endsAt datetime(3) DEFAULT NULL,
        status varchar(16) NOT NULL DEFAULT 'active',
        operationId varchar(128) NOT NULL,
        createdAt datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        updatedAt datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
          ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (id),
        UNIQUE KEY UQ_admin_user_blocks_operationId (operationId),
        KEY IDX_admin_user_blocks_user_status (userId, status),
        KEY IDX_admin_user_blocks_status_ends_at (status, endsAt),
        CONSTRAINT FK_admin_user_blocks_user
          FOREIGN KEY (userId) REFERENCES user(id) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS admin_user_block_actions (
        id int NOT NULL AUTO_INCREMENT,
        adminUserBlockId int NOT NULL,
        actorType varchar(16) NOT NULL,
        actorId int DEFAULT NULL,
        actionType varchar(24) NOT NULL,
        reason text DEFAULT NULL,
        previousEndsAt datetime(3) DEFAULT NULL,
        newEndsAt datetime(3) DEFAULT NULL,
        operationId varchar(128) NOT NULL,
        metadata json DEFAULT NULL,
        createdAt datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (id),
        UNIQUE KEY UQ_admin_user_block_actions_operationId (operationId),
        KEY IDX_admin_user_block_actions_block_created
          (adminUserBlockId, createdAt),
        CONSTRAINT FK_admin_user_block_actions_block
          FOREIGN KEY (adminUserBlockId)
          REFERENCES admin_user_blocks(id) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
  };

  const makeSystemInput = (userId: number, operationId: string) => ({
    userId,
    actorType: 'system' as const,
    actorId: null,
    source: 'confirmed_reports',
    reason: 'Synthetic integration test',
    startsAt: new Date(),
    endsAt: new Date(Date.now() + 3 * 86400000),
    operationId,
  });

  beforeAll(async () => {
    if (!mysqlUrl) throw new Error('MYSQL_INTEGRATION_URL is required');

    const target = new URL(mysqlUrl);
    if (
      target.hostname !== '127.0.0.1' ||
      target.port !== '13307' ||
      target.pathname.replace(/^\//, '') !== 'yarsalam_moderation_test'
    ) {
      throw new Error(
        'Refusing integration test: URL must target 127.0.0.1:13307/yarsalam_moderation_test',
      );
    }

    dataSource = new DataSource({
      type: 'mysql',
      url: mysqlUrl,
      entities: [
        userSchema,
        blockSchema,
        actionSchema,
        eventSchema,
        outboxSchema,
      ],
      synchronize: false,
      dropSchema: false,
      logging: false,
    });

    await dataSource.initialize();
    await createSupportTables();

    const existing = await Promise.all([
      dataSource.getRepository(User).count({
        where: { id: In(TEST_USERS) },
      }),
      dataSource.getRepository(AdminUserBlock).count({
        where: { userId: In(TEST_USERS) },
      }),
      dataSource.getRepository(PartitionedEvent).count({
        where: { userId: In(TEST_USERS) },
      }),
    ]);

    if (existing.some((count) => count > 0)) {
      throw new Error(
        'Synthetic AdminUserBlock identifiers already exist; refusing to modify existing rows',
      );
    }

    fixturesOwned = true;

    await dataSource.getRepository(User).save(
      TEST_USERS.map((id) => ({
        id,
        canSendMessage: true,
      })),
    );

    const eventService = new UserEventService(
      dataSource.getRepository(PartitionedEvent),
      {} as any,
      {} as any,
      {} as any,
      dataSource,
    );

    service = new AdminUserBlockService(dataSource, eventService);
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;

    try {
      if (fixturesOwned) {
        const placeholders = TEST_USERS.map(() => '?').join(',');
        await dataSource.query(
          `DELETE FROM blocks WHERE userId IN (${placeholders}) OR targetUserId IN (${placeholders})`,
          [...TEST_USERS, ...TEST_USERS],
        );

        const blocks = await dataSource.getRepository(AdminUserBlock).find({
          where: { userId: In(TEST_USERS) },
          select: ['id'],
        });
        const blockIds = blocks.map((block) => block.id);

        if (blockIds.length) {
          await dataSource.getRepository(AdminUserBlockAction).delete({
            adminUserBlockId: In(blockIds),
          });
          await dataSource.getRepository(AdminUserBlock).delete({
            id: In(blockIds),
          });
        }

        const events = await dataSource.getRepository(PartitionedEvent).find({
          where: { userId: In(TEST_USERS) },
          select: ['id'],
        });
        const eventIds = events.map((event) => event.id);

        if (eventIds.length) {
          await dataSource.getRepository(EventOutbox).delete({
            eventId: In(eventIds),
          });
          await dataSource.getRepository(PartitionedEvent).delete({
            id: In(eventIds),
          });
        }

        await dataSource.getRepository(User).delete({
          id: In(TEST_USERS),
        });
      }
    } finally {
      await dataSource.destroy();
    }
  });

  it('creates a system block, action, event and outbox atomically', async () => {
    const userId = TEST_USERS[0];
    const input = makeSystemInput(userId, 'admin-block-mysql-create-1');

    const result = await service.createBlock(input);

    expect(result.created).toBe(true);
    expect(result.block.userId).toBe(userId);
    expect(result.block.actorType).toBe('system');
    expect(result.block.actorId).toBeNull();
    expect(result.block.status).toBe('active');

    const actions = await dataSource.getRepository(AdminUserBlockAction).find({
      where: { adminUserBlockId: result.block.id },
    });
    expect(actions).toHaveLength(1);
    expect(actions[0].actionType).toBe('created');

    const events = await dataSource.getRepository(PartitionedEvent).find({
      where: { userId, type: EventType.USER_AUTO_BLOCKED },
    });
    expect(events).toHaveLength(1);
    expect(events[0].metadata).toMatchObject({
      adminUserBlockId: result.block.id,
      actorType: 'system',
      operationId: input.operationId,
    });

    expect(
      await dataSource.getRepository(EventOutbox).count({
        where: { userId, type: EventType.USER_AUTO_BLOCKED },
      }),
    ).toBe(1);
  });

  it('replays the same system operation without duplicate durable records', async () => {
    const userId = TEST_USERS[1];
    const input = makeSystemInput(userId, 'admin-block-mysql-replay-1');

    const first = await service.createBlock(input);
    const second = await service.createBlock(input);

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.block.id).toBe(first.block.id);

    expect(
      await dataSource.getRepository(AdminUserBlock).count({ where: { userId } }),
    ).toBe(1);
    expect(
      await dataSource.getRepository(AdminUserBlockAction).count({
        where: { adminUserBlockId: first.block.id },
      }),
    ).toBe(1);
    expect(
      await dataSource.getRepository(PartitionedEvent).count({
        where: { userId, type: EventType.USER_AUTO_BLOCKED },
      }),
    ).toBe(1);
  });

  it('serializes concurrent system block requests for the same user', async () => {
    const userId = TEST_USERS[2];

    const [first, second] = await Promise.all([
      service.createBlock(makeSystemInput(userId, 'admin-block-mysql-race-a')),
      service.createBlock(makeSystemInput(userId, 'admin-block-mysql-race-b')),
    ]);

    expect([first.created, second.created].filter(Boolean)).toHaveLength(1);

    expect(
      await dataSource.getRepository(AdminUserBlock).count({
        where: { userId, status: 'active' },
      }),
    ).toBe(1);

    expect(
      await dataSource.getRepository(AdminUserBlockAction).count({
        where: {
          adminUserBlockId: first.block.id,
          actionType: In(['created', 'suppressed']),
        },
      }),
    ).toBe(2);

    expect(
      await dataSource.getRepository(PartitionedEvent).count({
        where: { userId, type: EventType.USER_AUTO_BLOCKED },
      }),
    ).toBe(1);
  });

  it('creates an admin block and records extension, indefinite and revoke actions', async () => {
    const userId = TEST_USERS[3];
    const actorId = 731;
    const initialEnd = new Date(Date.now() + 2 * 86400000);
    const restrictedUntil = new Date(Date.now() + 86400000);

    await dataSource.getRepository(User).update(userId, {
      status: 'suspended',
      canSendMessage: false,
      restrictedUntil,
    });
    await dataSource.query(
      'INSERT INTO blocks (userId, targetUserId) VALUES (?, ?)',
      [userId, TEST_USERS[2]],
    );

    const created = await service.createBlock({
      userId,
      actorType: 'admin',
      actorId,
      source: 'admin_panel',
      reason: 'Manual administrative action',
      startsAt: new Date(),
      endsAt: initialEnd,
      operationId: 'admin-block-mysql-admin-create',
    });

    expect(created.created).toBe(true);

    const extendedEnd = new Date(Date.now() + 5 * 86400000);
    const extended = await service.extendBlock({
      blockId: created.block.id,
      actorId,
      reason: 'Extension approved by admin',
      operationId: 'admin-block-mysql-admin-extend',
      newEndsAt: extendedEnd,
    });

    expect(extended.endsAt?.getTime()).toBe(extendedEnd.getTime());

    const replay = await service.extendBlock({
      blockId: created.block.id,
      actorId,
      reason: 'Extension approved by admin',
      operationId: 'admin-block-mysql-admin-extend',
      newEndsAt: extendedEnd,
    });
    expect(replay.endsAt?.getTime()).toBe(extendedEnd.getTime());

    const indefinite = await service.makeBlockIndefinite({
      blockId: created.block.id,
      actorId,
      reason: 'Admin approved indefinite block',
      operationId: 'admin-block-mysql-admin-indefinite',
    });
    expect(indefinite.endsAt).toBeNull();

    const revoked = await service.revokeBlock({
      blockId: created.block.id,
      actorId,
      reason: 'Admin revoked block',
      operationId: 'admin-block-mysql-admin-revoke',
    });
    expect(revoked.status).toBe('revoked');

    const actions = await dataSource.getRepository(AdminUserBlockAction).find({
      where: { adminUserBlockId: created.block.id },
      order: { id: 'ASC' },
    });

    expect(actions.map((action) => action.actionType)).toEqual([
      'created',
      'extended',
      'made_indefinite',
      'revoked',
    ]);
    expect(actions[1].actorId).toBe(actorId);
    expect(actions[1].previousEndsAt).toBeInstanceOf(Date);
    expect(actions[1].newEndsAt).toBeInstanceOf(Date);

    const user = await dataSource.getRepository(User).findOneByOrFail({
      id: userId,
    });
    expect(user.status).toBe('suspended');
    expect(user.canSendMessage).toBe(false);
    expect(user.restrictedUntil?.getTime()).toBe(Math.floor(restrictedUntil.getTime() / 1000) * 1000);
    expect(
      await dataSource.query(
        'SELECT id FROM blocks WHERE userId = ? AND targetUserId = ?',
        [userId, TEST_USERS[2]],
      ),
    ).toHaveLength(1);

    expect(
      await dataSource.getRepository(PartitionedEvent).count({
        where: { userId, type: EventType.USER_AUTO_BLOCKED },
      }),
    ).toBe(0);
  });

  it('expires a due block exactly once when two independent workers run concurrently', async () => {
    const userId = TEST_USERS[5];
    const now = new Date();
    const previousEndsAt = new Date(now.getTime() - 60_000);
    const restrictedUntil = new Date(now.getTime() + 2 * 86400000);

    await dataSource.getRepository(User).update(userId, {
      status: 'resigned',
      canSendMessage: false,
      restrictedUntil,
    });
    await dataSource.query(
      'INSERT INTO blocks (userId, targetUserId) VALUES (?, ?)',
      [userId, TEST_USERS[4]],
    );

    const blockRepo = dataSource.getRepository(AdminUserBlock);
    const block = await blockRepo.save(
      blockRepo.create({
        userId,
        actorType: 'system',
        actorId: null,
        source: 'confirmed_reports',
        reason: 'Synthetic concurrent expiry test',
        startsAt: new Date(now.getTime() - 4 * 86400000),
        endsAt: previousEndsAt,
        status: 'active',
        operationId: 'admin-block-mysql-expiry-race',
      }),
    );

    const userBefore = await dataSource.getRepository(User).findOneByOrFail({
      id: userId,
    });

    // Separate service instances have independent in-process cron guards.
    const secondWorker = new AdminUserBlockService(dataSource, {} as any);

    await Promise.all([
      service.expireDueBlocks(),
      secondWorker.expireDueBlocks(),
    ]);

    const persistedBlock = await blockRepo.findOneByOrFail({ id: block.id });
    expect(persistedBlock.status).toBe('expired');

    const expiryActions = await dataSource
      .getRepository(AdminUserBlockAction)
      .find({
        where: { adminUserBlockId: block.id, actionType: 'expired' },
      });

    expect(expiryActions).toHaveLength(1);
    expect(expiryActions[0]).toMatchObject({
      actorType: 'system',
      actorId: null,
      operationId: `admin-block-expire:${block.id}:${previousEndsAt.getTime()}`,
    });

    const userAfter = await dataSource.getRepository(User).findOneByOrFail({
      id: userId,
    });
    expect(userAfter.canSendMessage).toBe(userBefore.canSendMessage);
    expect(userAfter.restrictedUntil).toEqual(userBefore.restrictedUntil);
    expect(userAfter.status).toBe('resigned');
    expect(userAfter.canSendMessage).toBe(false);
    expect(userAfter.restrictedUntil?.getTime()).toBe(Math.floor(restrictedUntil.getTime() / 1000) * 1000);
    expect(
      await dataSource.query(
        'SELECT id FROM blocks WHERE userId = ? AND targetUserId = ?',
        [userId, TEST_USERS[4]],
      ),
    ).toHaveLength(1);
  });

  it('rolls back system block, action and event when outbox persistence fails', async () => {
    const userId = TEST_USERS[4];
    const input = makeSystemInput(userId, 'admin-block-mysql-forced-rollback');
    const actionCountBefore =
      await dataSource.getRepository(AdminUserBlockAction).count();
    const originalTransaction = dataSource.transaction.bind(dataSource);

    (dataSource as any).transaction = (callback: any) =>
      originalTransaction((manager) => {
        const wrappedManager = new Proxy(manager, {
          get(target, property) {
            if (property === 'getRepository') {
              return (entity: any) => {
                const repository = target.getRepository(entity);
                if (entity !== EventOutbox) return repository;

                return new Proxy(repository, {
                  get(repoTarget, repoProperty) {
                    if (
                      repoProperty === 'save' ||
                      repoProperty === 'insert'
                    ) {
                      return async () => {
                        throw new Error('forced admin block outbox failure');
                      };
                    }

                    const value = Reflect.get(
                      repoTarget,
                      repoProperty,
                      repoTarget,
                    );
                    return typeof value === 'function'
                      ? value.bind(repoTarget)
                      : value;
                  },
                });
              };
            }

            const value = Reflect.get(target, property, target);
            return typeof value === 'function'
              ? value.bind(target)
              : value;
          },
        });

        return callback(wrappedManager);
      });

    try {
      await expect(service.createBlock(input)).rejects.toThrow(
        'forced admin block outbox failure',
      );
    } finally {
      (dataSource as any).transaction = originalTransaction;
    }

    expect(
      await dataSource.getRepository(AdminUserBlock).count({ where: { userId } }),
    ).toBe(0);
    expect(
      await dataSource.getRepository(AdminUserBlockAction).count(),
    ).toBe(actionCountBefore);
    expect(
      await dataSource.getRepository(PartitionedEvent).count({
        where: { userId, type: EventType.USER_AUTO_BLOCKED },
      }),
    ).toBe(0);
    expect(
      await dataSource.getRepository(EventOutbox).count({ where: { userId } }),
    ).toBe(0);
  });
});
