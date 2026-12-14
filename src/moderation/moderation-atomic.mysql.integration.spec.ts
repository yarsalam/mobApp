import { EntitySchema, DataSource, In } from 'typeorm';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';

import { User } from '../users/entities/user.entity';
import { ModerationLog } from './entities/moderation-log.entity';
import { ModerationPenaltyState } from './entities/moderation-penalty-state.entity';
import { ModerationPenaltyEvent } from './entities/moderation-penalty-event.entity';
import { PartitionedEvent } from '../user-event/entities/partitioned-event.entity';
import { EventOutbox } from '../user-event/entities/event-outbox.entity';
import { EventType } from '../user-event/type/event-type.enum';
import { UserEventService } from '../user-event/user-event.service';
import { ModerationPenaltyService } from './moderation-penalty.service';
import { ModerationService } from './moderation.service';

const mysqlUrl = process.env.MYSQL_INTEGRATION_URL;
const mysqlDescribe = mysqlUrl ? describe : describe.skip;

const TEST_USERS = [99126001, 99126002, 99126003, 99126004];

const userSchema = new EntitySchema<User>({
  name: 'User',
  target: User,
  tableName: 'user',
  columns: {
    id: { type: Number, primary: true },
    canSendMessage: { type: Boolean, default: true },
    restrictedUntil: { type: 'timestamp', nullable: true },
  },
});

const logSchema = new EntitySchema<ModerationLog>({
  name: 'ModerationLog',
  target: ModerationLog,
  tableName: 'moderation_logs',
  columns: {
    id: { type: Number, primary: true, generated: true },
    userId: { type: Number },
    messageHash: { type: 'varchar', length: 64, nullable: true },
    messagePreview: { type: 'varchar', length: 100, nullable: true },
    isSafe: { type: Boolean },
    confidence: { type: 'float' },
    flags: { type: 'json' },
    severity: { type: 'varchar', length: 20 },
    processingTimeMs: { type: 'float', nullable: true },
    ipAddress: { type: 'varchar', length: 255, nullable: true },
    userAgent: { type: 'varchar', length: 255, nullable: true },
    createdAt: { type: 'datetime', createDate: true },
  },
  indices: [{ columns: ['userId'] }],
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
  indices: [{ columns: ['status', 'createdAt'] }],
});

mysqlDescribe('Moderation atomic MySQL integration', () => {
  let dataSource: DataSource;
  let service: ModerationService;
  let fixturesOwned = false;

  const createSupportTables = async () => {
    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`user\` (
        \`id\` int NOT NULL,
        \`canSendMessage\` tinyint NOT NULL DEFAULT 1,
        \`restrictedUntil\` timestamp NULL DEFAULT NULL,
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`moderation_logs\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`userId\` int NOT NULL,
        \`messageHash\` varchar(64) DEFAULT NULL,
        \`messagePreview\` varchar(100) DEFAULT NULL,
        \`isSafe\` tinyint NOT NULL,
        \`confidence\` float NOT NULL,
        \`flags\` json NOT NULL,
        \`severity\` varchar(20) NOT NULL,
        \`processingTimeMs\` float DEFAULT NULL,
        \`ipAddress\` varchar(255) DEFAULT NULL,
        \`userAgent\` varchar(255) DEFAULT NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        KEY \`IDX_moderation_logs_userId\` (\`userId\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`user_events\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`userId\` int NOT NULL,
        \`type\` varchar(100) NOT NULL,
        \`metadata\` json DEFAULT NULL,
        \`idempotencyKey\` varchar(128) DEFAULT NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_moderation_test_user_event_idempotency\`
          (\`userId\`, \`idempotencyKey\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`event_outbox\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`eventId\` int NOT NULL,
        \`userId\` int NOT NULL,
        \`type\` varchar(64) NOT NULL,
        \`status\` varchar(20) NOT NULL DEFAULT 'pending',
        \`attempts\` int NOT NULL DEFAULT 0,
        \`lastError\` text DEFAULT NULL,
        \`dispatchedAt\` timestamp NULL DEFAULT NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
          ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_moderation_test_outbox_event\` (\`eventId\`),
        KEY \`IDX_moderation_test_outbox_status_created\` (\`status\`, \`createdAt\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
  };

  const commit = (
    userId: number,
    severity: 'high' | 'critical',
    operationId: string,
  ) =>
    (service as any).commitModerationDecision(
      userId,
      `synthetic moderation integration test ${operationId}`,
      {
        severity,
        isSafe: false,
        confidence: 0.99,
        flags: ['synthetic_test'],
        processingTimeMs: 1,
      },
      operationId,
    );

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
        ModerationPenaltyState,
        ModerationPenaltyEvent,
        userSchema,
        logSchema,
        eventSchema,
        outboxSchema,
      ],
      synchronize: false,
      dropSchema: false,
      logging: false,
    });

    await dataSource.initialize();
    await createSupportTables();

    const userRepo = dataSource.getRepository(User);
    const penaltyEventRepo = dataSource.getRepository(ModerationPenaltyEvent);
    const logRepo = dataSource.getRepository(ModerationLog);
    const partitionedEventRepo = dataSource.getRepository(PartitionedEvent);
    const outboxRepo = dataSource.getRepository(EventOutbox);
    const stateRepo = dataSource.getRepository(ModerationPenaltyState);

    const existing = await Promise.all([
      userRepo.count({ where: { id: In(TEST_USERS) } }),
      penaltyEventRepo.count({ where: { userId: In(TEST_USERS) } }),
      logRepo.count({ where: { userId: In(TEST_USERS) } }),
      partitionedEventRepo.count({ where: { userId: In(TEST_USERS) } }),
      outboxRepo.count({ where: { userId: In(TEST_USERS) } }),
      stateRepo.count({ where: { userId: In(TEST_USERS) } }),
    ]);

    if (existing.some((count) => count > 0)) {
      throw new Error(
        'Synthetic moderation identifiers already exist; refusing to modify existing rows',
      );
    }

    fixturesOwned = true;

    await userRepo.save(
      TEST_USERS.map((id) => ({
        id,
        canSendMessage: true,
      })),
    );

    const userEventService = new UserEventService(
      partitionedEventRepo,
      {} as any,
      {} as any,
      {} as any,
      dataSource,
    );

    const penaltyService = new ModerationPenaltyService(dataSource);

    service = new ModerationService(
      userRepo,
      {} as any,
      logRepo,
      userEventService,
      {} as any,
      {} as any,
      {} as any,
      penaltyService,
      dataSource,
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;

    try {
      if (fixturesOwned) {
        const eventRows = await dataSource
          .getRepository(PartitionedEvent)
          .find({ where: { userId: In(TEST_USERS) }, select: ['id'] });

        if (eventRows.length) {
          await dataSource.getRepository(EventOutbox).delete({
            eventId: In(eventRows.map((event) => event.id)),
          });
        }

        await dataSource.getRepository(PartitionedEvent).delete({
          userId: In(TEST_USERS),
        });
        await dataSource.getRepository(ModerationLog).delete({
          userId: In(TEST_USERS),
        });
        await dataSource.getRepository(ModerationPenaltyEvent).delete({
          userId: In(TEST_USERS),
        });
        await dataSource.getRepository(ModerationPenaltyState).delete({
          userId: In(TEST_USERS),
        });
        await dataSource.getRepository(User).delete({
          id: In(TEST_USERS),
        });
      }
    } finally {
      await dataSource.destroy();
    }
  });

  it('records three High violations and restricts messaging on the third', async () => {
    const userId = TEST_USERS[0];

    await commit(userId, 'high', 'mysql-high-1');
    await commit(userId, 'high', 'mysql-high-2');

    let user = await dataSource.getRepository(User).findOneByOrFail({ id: userId });
    expect(user.canSendMessage).toBe(true);

    await commit(userId, 'high', 'mysql-high-3');

    user = await dataSource.getRepository(User).findOneByOrFail({ id: userId });
    expect(user.canSendMessage).toBe(false);
    expect(user.restrictedUntil).toBeInstanceOf(Date);

    const remainingDays =
      (user.restrictedUntil!.getTime() - Date.now()) / 86400000;
    expect(remainingDays).toBeGreaterThan(8.9);
    expect(remainingDays).toBeLessThanOrEqual(9.01);

    expect(
      await dataSource.getRepository(ModerationPenaltyEvent).count({
        where: { userId, eventType: 'penalty_added' },
      }),
    ).toBe(3);
  });

  it('applies Critical restriction immediately using the total violation count', async () => {
    const userId = TEST_USERS[1];

    await commit(userId, 'high', 'mysql-critical-high-1');
    await commit(userId, 'high', 'mysql-critical-high-2');
    await commit(userId, 'critical', 'mysql-critical-3');

    const user = await dataSource.getRepository(User).findOneByOrFail({ id: userId });
    expect(user.canSendMessage).toBe(false);
    expect(user.restrictedUntil).toBeInstanceOf(Date);

    const remainingDays =
      (user.restrictedUntil!.getTime() - Date.now()) / 86400000;
    expect(remainingDays).toBeGreaterThan(12.9);
    expect(remainingDays).toBeLessThanOrEqual(13.01);
  });

  it('does not duplicate durable records when the same operation is replayed', async () => {
    const userId = TEST_USERS[2];
    const operationId = 'mysql-idempotency-replay';

    await commit(userId, 'high', operationId);
    await commit(userId, 'high', operationId);

    expect(
      await dataSource.getRepository(ModerationPenaltyEvent).count({
        where: { userId, eventKey: `message-moderation:${operationId}` },
      }),
    ).toBe(1);

    expect(
      await dataSource.getRepository(ModerationLog).count({ where: { userId } }),
    ).toBe(1);

    expect(
      await dataSource.getRepository(PartitionedEvent).count({
        where: { userId, type: EventType.USER_VIOLATION },
      }),
    ).toBe(1);

    expect(
      await dataSource.getRepository(EventOutbox).count({ where: { userId } }),
    ).toBe(1);
  });

  it('rolls back penalty, moderation log, user event and outbox when outbox persistence fails', async () => {
    const userId = TEST_USERS[3];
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
                        throw new Error('forced outbox write failure');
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
      await expect(
        commit(userId, 'critical', 'mysql-forced-rollback'),
      ).rejects.toThrow('forced outbox write failure');
    } finally {
      (dataSource as any).transaction = originalTransaction;
    }

    expect(
      await dataSource.getRepository(ModerationPenaltyEvent).count({
        where: { userId },
      }),
    ).toBe(0);
    expect(
      await dataSource.getRepository(ModerationPenaltyState).count({
        where: { userId },
      }),
    ).toBe(0);
    expect(
      await dataSource.getRepository(ModerationLog).count({
        where: { userId },
      }),
    ).toBe(0);
    expect(
      await dataSource.getRepository(PartitionedEvent).count({
        where: { userId },
      }),
    ).toBe(0);
    expect(
      await dataSource.getRepository(EventOutbox).count({
        where: { userId },
      }),
    ).toBe(0);

    const user = await dataSource.getRepository(User).findOneByOrFail({ id: userId });
    expect(user.canSendMessage).toBe(true);
    expect(user.restrictedUntil).toBeNull();
  });
});
