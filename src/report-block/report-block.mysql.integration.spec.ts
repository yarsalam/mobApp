import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { DataSource, EntitySchema, In } from 'typeorm';

import { User } from '../users/entities/user.entity';
import { Report, ReportStatus } from './entities/report.entity';
import { AdminReportAction } from './entities/admin-report-action.entity';
import { Block } from './entities/block.entity';
import { AdminUserBlock } from '../admin-user-block/entities/admin-user-block.entity';
import { AdminUserBlockAction } from '../admin-user-block/entities/admin-user-block-action.entity';
import { PartitionedEvent } from '../user-event/entities/partitioned-event.entity';
import { EventOutbox } from '../user-event/entities/event-outbox.entity';
import { UserEventService } from '../user-event/user-event.service';
import { AdminUserBlockService } from '../admin-user-block/admin-user-block.service';
import { ReportBlockService } from './report-block.service';

const mysqlUrl = process.env.MYSQL_INTEGRATION_URL;
const mysqlDescribe = mysqlUrl ? describe : describe.skip;

const USER_IDS = [99127001, 99127002, 99127003, 99127004];
const ADMIN_ID = 'qa-report-admin-20261213';
const TARGET_ID = USER_IDS[3];

const userSchema = new EntitySchema<any>({
  name: 'User',
  target: User,
  tableName: 'user',
  columns: {
    id: { type: Number, primary: true },
  },
});

const reportSchema = new EntitySchema<any>({
  name: 'Report',
  target: Report,
  tableName: 'reports',
  columns: {
    id: { type: Number, primary: true, generated: true },
    reporterId: { type: Number },
    reportedUserId: { type: Number },
    reason: { type: 'varchar', length: 40 },
    message: { type: 'text', nullable: true },
    messageId: { type: 'varchar', length: 255, nullable: true },
    status: { type: 'varchar', length: 20, default: 'pending' },
    confirmed: { type: Boolean, default: false },
    confirmedBy: { type: 'varchar', length: 128, nullable: true },
    confirmedAt: { type: 'datetime', precision: 3, nullable: true },
    createdAt: { type: 'datetime', precision: 3, createDate: true },
  },
  relations: {
    reporter: {
      type: 'many-to-one',
      target: 'User',
      joinColumn: { name: 'reporterId', referencedColumnName: 'id' },
      createForeignKeyConstraints: false,
    },
    reportedUser: {
      type: 'many-to-one',
      target: 'User',
      joinColumn: { name: 'reportedUserId', referencedColumnName: 'id' },
      createForeignKeyConstraints: false,
    },
  },
});

const receiptSchema = new EntitySchema<any>({
  name: 'AdminReportAction',
  target: AdminReportAction,
  tableName: 'admin_report_actions',
  columns: {
    id: { type: Number, primary: true, generated: true },
    actorId: { type: 'varchar', length: 128 },
    operationId: { type: 'varchar', length: 96 },
    reportId: { type: Number },
    actionType: { type: 'varchar', length: 16 },
    requestHash: { type: 'char', length: 64 },
    status: { type: 'varchar', length: 16, default: 'completed' },
    result: { type: 'json' },
    createdAt: { type: 'datetime', precision: 3, createDate: true },
  },
  uniques: [{
    name: 'UQ_admin_report_actions_actor_operation',
    columns: ['actorId', 'operationId'],
  }],
  indices: [{
    name: 'IDX_admin_report_actions_report_created',
    columns: ['reportId', 'createdAt'],
  }],
});

const blockSchema = new EntitySchema<any>({
  name: 'Block',
  target: Block,
  tableName: 'blocks',
  columns: {
    id: { type: Number, primary: true, generated: true },
    userId: { type: Number },
    targetUserId: { type: Number },
  },
});

const adminBlockSchema = new EntitySchema<any>({
  name: 'AdminUserBlock',
  target: AdminUserBlock,
  tableName: 'admin_user_blocks',
  columns: {
    id: { type: Number, primary: true, generated: true },
    userId: { type: Number },
    actorType: { type: 'varchar', length: 16 },
    actorId: { type: Number, nullable: true },
    source: { type: 'varchar', length: 32 },
    reason: { type: 'text' },
    startsAt: { type: 'datetime', precision: 3 },
    endsAt: { type: 'datetime', precision: 3, nullable: true },
    status: { type: 'varchar', length: 16, default: 'active' },
    operationId: { type: 'varchar', length: 128, unique: true },
    createdAt: { type: 'datetime', precision: 3, createDate: true },
    updatedAt: { type: 'datetime', precision: 3, updateDate: true },
  },
});

const adminBlockActionSchema = new EntitySchema<any>({
  name: 'AdminUserBlockAction',
  target: AdminUserBlockAction,
  tableName: 'admin_user_block_actions',
  columns: {
    id: { type: Number, primary: true, generated: true },
    adminUserBlockId: { type: Number },
    actorType: { type: 'varchar', length: 16 },
    actorId: { type: Number, nullable: true },
    actionType: { type: 'varchar', length: 24 },
    reason: { type: 'text', nullable: true },
    previousEndsAt: { type: 'datetime', precision: 3, nullable: true },
    newEndsAt: { type: 'datetime', precision: 3, nullable: true },
    operationId: { type: 'varchar', length: 128, unique: true },
    metadata: { type: 'json', nullable: true },
    createdAt: { type: 'datetime', precision: 3, createDate: true },
  },
});

const eventSchema = new EntitySchema<any>({
  name: 'PartitionedEvent',
  target: PartitionedEvent,
  tableName: 'user_events',
  columns: {
    id: { type: Number, primary: true, generated: true },
    userId: { type: Number },
    targetUserId: { type: Number, nullable: true },
    type: { type: 'varchar', length: 100 },
    sessionId: { type: 'varchar', length: 255, nullable: true },
    metadata: { type: 'json', nullable: true },
    value: { type: 'float', nullable: true },
    currency: { type: 'varchar', length: 10, nullable: true },
    duration: { type: 'int', nullable: true },
    platform: { type: 'varchar', length: 20, nullable: true },
    country: { type: 'varchar', length: 20, nullable: true },
    idempotencyKey: { type: 'varchar', length: 128, nullable: true },
    createdAt: { type: 'datetime', precision: 3, createDate: true },
  },
  uniques: [{
    name: 'UQ_report_test_event_idempotency',
    columns: ['userId', 'idempotencyKey'],
  }],
});

const outboxSchema = new EntitySchema<any>({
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
    dispatchedAt: { type: 'datetime', precision: 3, nullable: true },
    createdAt: { type: 'datetime', precision: 3, createDate: true },
    updatedAt: { type: 'datetime', precision: 3, updateDate: true },
  },
});

mysqlDescribe('Report admin actions — isolated MySQL integration', () => {
  let dataSource: DataSource;
  let service: ReportBlockService;
  let fixturesOwned = false;

  const createTables = async () => {
    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`user\` (
        \`id\` int NOT NULL,
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB
    `);

    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`reports\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`reporterId\` int NOT NULL,
        \`reportedUserId\` int NOT NULL,
        \`reason\` varchar(40) NOT NULL,
        \`message\` text NULL,
        \`messageId\` varchar(255) NULL,
        \`status\` varchar(20) NOT NULL DEFAULT 'pending',
        \`confirmed\` tinyint NOT NULL DEFAULT 0,
        \`confirmedBy\` varchar(128) NULL,
        \`confirmedAt\` datetime(3) NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        KEY \`IDX_report_test_status_created\` (\`status\`, \`createdAt\`),
        KEY \`IDX_report_test_reported_status_created\` (\`reportedUserId\`, \`status\`, \`createdAt\`)
      ) ENGINE=InnoDB
    `);

    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`admin_report_actions\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`actorId\` varchar(128) NOT NULL,
        \`operationId\` varchar(96) NOT NULL,
        \`reportId\` int NOT NULL,
        \`actionType\` varchar(16) NOT NULL,
        \`requestHash\` char(64) NOT NULL,
        \`status\` varchar(16) NOT NULL DEFAULT 'completed',
        \`result\` json NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_admin_report_actions_actor_operation\` (\`actorId\`, \`operationId\`),
        KEY \`IDX_admin_report_actions_report_created\` (\`reportId\`, \`createdAt\`)
      ) ENGINE=InnoDB
    `);

    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`blocks\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`userId\` int NOT NULL,
        \`targetUserId\` int NOT NULL,
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB
    `);

    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`admin_user_blocks\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`userId\` int NOT NULL,
        \`actorType\` varchar(16) NOT NULL,
        \`actorId\` int NULL,
        \`source\` varchar(32) NOT NULL,
        \`reason\` text NOT NULL,
        \`startsAt\` datetime(3) NOT NULL,
        \`endsAt\` datetime(3) NULL,
        \`status\` varchar(16) NOT NULL DEFAULT 'active',
        \`operationId\` varchar(128) NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_report_test_admin_block_operation\` (\`operationId\`),
        KEY \`IDX_report_test_admin_block_user_status\` (\`userId\`, \`status\`)
      ) ENGINE=InnoDB
    `);

    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`admin_user_block_actions\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`adminUserBlockId\` int NOT NULL,
        \`actorType\` varchar(16) NOT NULL,
        \`actorId\` int NULL,
        \`actionType\` varchar(24) NOT NULL,
        \`reason\` text NULL,
        \`previousEndsAt\` datetime(3) NULL,
        \`newEndsAt\` datetime(3) NULL,
        \`operationId\` varchar(128) NOT NULL,
        \`metadata\` json NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_report_test_admin_block_action_operation\` (\`operationId\`),
        KEY \`IDX_report_test_admin_block_action_block\` (\`adminUserBlockId\`)
      ) ENGINE=InnoDB
    `);

    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`user_events\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`userId\` int NOT NULL,
        \`targetUserId\` int NULL,
        \`type\` varchar(100) NOT NULL,
        \`sessionId\` varchar(255) NULL,
        \`metadata\` json NULL,
        \`value\` float NULL,
        \`currency\` varchar(10) NULL,
        \`duration\` int NULL,
        \`platform\` varchar(20) NULL,
        \`country\` varchar(20) NULL,
        \`idempotencyKey\` varchar(128) NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_report_test_event_idempotency\` (\`userId\`, \`idempotencyKey\`)
      ) ENGINE=InnoDB
    `);

    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`event_outbox\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`eventId\` int NOT NULL,
        \`userId\` int NOT NULL,
        \`type\` varchar(64) NOT NULL,
        \`status\` varchar(20) NOT NULL DEFAULT 'pending',
        \`attempts\` int NOT NULL DEFAULT 0,
        \`lastError\` text NULL,
        \`dispatchedAt\` datetime(3) NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_report_test_outbox_event\` (\`eventId\`)
      ) ENGINE=InnoDB
    `);
  };

  const createReport = async (reporterId: number) => {
    return dataSource.getRepository(Report).save(
      dataSource.getRepository(Report).create({
        reporter: { id: reporterId } as User,
        reportedUser: { id: TARGET_ID } as User,
        reason: 'spam',
        message: 'Synthetic integration fixture',
        status: ReportStatus.PENDING,
        confirmed: false,
      }),
    );
  };

  const counts = async () => {
    const [reports, receipts, events, outbox, blocks, actions] = await Promise.all([
      dataSource.query('SELECT COUNT(*) AS n FROM reports'),
      dataSource.query('SELECT COUNT(*) AS n FROM admin_report_actions'),
      dataSource.query('SELECT COUNT(*) AS n FROM user_events'),
      dataSource.query('SELECT COUNT(*) AS n FROM event_outbox'),
      dataSource.query('SELECT COUNT(*) AS n FROM admin_user_blocks'),
      dataSource.query('SELECT COUNT(*) AS n FROM admin_user_block_actions'),
    ]);
    return {
      reports: Number(reports[0].n),
      receipts: Number(receipts[0].n),
      events: Number(events[0].n),
      outbox: Number(outbox[0].n),
      blocks: Number(blocks[0].n),
      actions: Number(actions[0].n),
    };
  };

  beforeAll(async () => {
    if (!mysqlUrl) throw new Error('MYSQL_INTEGRATION_URL is required');

    const target = new URL(mysqlUrl);
    if (
      target.hostname !== '127.0.0.1' ||
      target.port !== '13307' ||
      target.pathname.replace(/^\//, '') !== 'yarsalam_report_test_20261213'
    ) {
      throw new Error(
        'Refusing integration test: URL must target 127.0.0.1:13307/yarsalam_report_test_20261213',
      );
    }

    dataSource = new DataSource({
      type: 'mysql',
      url: mysqlUrl,
      entities: [
        userSchema,
        reportSchema,
        receiptSchema,
        blockSchema,
        adminBlockSchema,
        adminBlockActionSchema,
        eventSchema,
        outboxSchema,
      ],
      synchronize: false,
      dropSchema: false,
      logging: false,
    });

    await dataSource.initialize();
    await createTables();

    const existingUsers = await dataSource.getRepository(User).count({
      where: { id: In(USER_IDS) },
    });
    const existingReports = await dataSource.query(
      'SELECT COUNT(*) AS n FROM reports WHERE reporterId IN (?, ?, ?, ?) OR reportedUserId IN (?, ?, ?, ?)',
      [...USER_IDS, ...USER_IDS],
    );

    if (existingUsers || Number(existingReports[0].n) > 0) {
      throw new Error('Synthetic report fixture IDs already exist; refusing to modify them');
    }

    fixturesOwned = true;

    await dataSource.getRepository(User).save(USER_IDS.map((id) => ({ id })));

    const eventRepo = dataSource.getRepository(PartitionedEvent);
    const userEventService = new UserEventService(
      eventRepo,
      {} as any,
      {} as any,
      {} as any,
      dataSource,
    );

    const adminBlockService = new AdminUserBlockService(
      dataSource,
      userEventService,
    );

    service = new ReportBlockService(
      dataSource.getRepository(Block),
      dataSource.getRepository(Report),
      dataSource.getRepository(AdminReportAction),
      dataSource,
      userEventService,
      {} as any,
      { calculateTrustScore: async () => undefined } as any,
      { del: async () => undefined } as any,
      dataSource.getRepository(User),
      adminBlockService,
    );
  }, 30000);

  beforeEach(async () => {
    if (!fixturesOwned) return;

    await dataSource.query('DROP TRIGGER IF EXISTS report_test_fail_event_insert');
    await dataSource.query('DELETE FROM event_outbox');
    await dataSource.query('DELETE FROM user_events');
    await dataSource.query('DELETE FROM admin_report_actions');
    await dataSource.query('DELETE FROM admin_user_block_actions');
    await dataSource.query('DELETE FROM admin_user_blocks');
    await dataSource.query('DELETE FROM reports');
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;

    try {
      if (fixturesOwned) {
        await dataSource.query('DROP TRIGGER IF EXISTS report_test_fail_event_insert');
        await dataSource.query('DELETE FROM event_outbox');
        await dataSource.query('DELETE FROM user_events');
        await dataSource.query('DELETE FROM admin_report_actions');
        await dataSource.query('DELETE FROM admin_user_block_actions');
        await dataSource.query('DELETE FROM admin_user_blocks');
        await dataSource.query('DELETE FROM reports');
        await dataSource.getRepository(User).delete({ id: In(USER_IDS) });
      }
    } finally {
      await dataSource.destroy();
    }
  });

  it('commits report status, receipt, event and outbox atomically', async () => {
    const report = await createReport(USER_IDS[0]);

    const result = await service.confirmReport(report.id, ADMIN_ID, {
      reason: 'Verified synthetic evidence',
      operationId: 'mysql-confirm-atomic-001',
    });

    expect(result.status).toBe(ReportStatus.CONFIRMED);
    expect(result.confirmed).toBe(true);

    const receipt = await dataSource.getRepository(AdminReportAction).findOneByOrFail({
      actorId: ADMIN_ID,
      operationId: 'mysql-confirm-atomic-001',
    });
    expect(receipt.actionType).toBe('confirm');
    expect(receipt.reportId).toBe(report.id);

    const event = await dataSource.query(
      'SELECT * FROM user_events WHERE userId = ? AND idempotencyKey = ?',
      [TARGET_ID, `report-confirmed:${report.id}`],
    );
    expect(event).toHaveLength(1);
    expect(Number(event[0].targetUserId)).toBe(USER_IDS[0]);

    const outbox = await dataSource.query(
      'SELECT * FROM event_outbox WHERE eventId = ?',
      [event[0].id],
    );
    expect(outbox).toHaveLength(1);
  });

  it('creates a three-day system block after three distinct confirmed reporters', async () => {
    const reports = await Promise.all(
      USER_IDS.slice(0, 3).map((id) => createReport(id)),
    );

    for (let i = 0; i < reports.length; i++) {
      await service.confirmReport(reports[i].id, ADMIN_ID, {
        reason: 'Confirmed distinct reporter',
        operationId: `mysql-auto-block-${i + 1}`,
      });
    }

    const blocks = await dataSource.getRepository(AdminUserBlock).findBy({
      userId: TARGET_ID,
    });
    expect(blocks).toHaveLength(1);
    expect(blocks[0].actorType).toBe('system');
    expect(blocks[0].actorId).toBeNull();
    expect(blocks[0].source).toBe('multiple_confirmed_reports');
    expect(blocks[0].operationId).toBe(`auto-report-block:${reports[2].id}`);
    expect(blocks[0].endsAt).not.toBeNull();

    const duration = blocks[0].endsAt!.getTime() - blocks[0].startsAt.getTime();
    expect(duration).toBe(3 * 24 * 60 * 60 * 1000);

    const blockActions = await dataSource.getRepository(AdminUserBlockAction).findBy({
      operationId: `auto-report-block:${reports[2].id}`,
    });
    expect(blockActions).toHaveLength(1);

    const autoEvents = await dataSource.query(
      'SELECT * FROM user_events WHERE userId = ? AND type = ?',
      [TARGET_ID, 'USER_AUTO_BLOCKED'],
    );
    expect(autoEvents).toHaveLength(1);
  });

  it('replays a concurrent request with the same operationId without duplicate effects', async () => {
    const report = await createReport(USER_IDS[0]);
    const action = {
      reason: 'Concurrent retry test',
      operationId: 'mysql-confirm-concurrent-001',
    };

    const results = await Promise.all([
      service.confirmReport(report.id, ADMIN_ID, action),
      service.confirmReport(report.id, ADMIN_ID, action),
    ]);

    expect(results.every((item) => item.status === ReportStatus.CONFIRMED)).toBe(true);

    const receiptCount = await dataSource.getRepository(AdminReportAction).count({
      where: { actorId: ADMIN_ID, operationId: action.operationId },
    });
    const eventCount = await dataSource.query(
      'SELECT COUNT(*) AS n FROM user_events WHERE userId = ? AND idempotencyKey = ?',
      [TARGET_ID, `report-confirmed:${report.id}`],
    );
    const outboxCount = await dataSource.query(
      `SELECT COUNT(*) AS n
       FROM event_outbox o
       INNER JOIN user_events e ON e.id = o.eventId
       WHERE e.userId = ? AND e.idempotencyKey = ?`,
      [TARGET_ID, `report-confirmed:${report.id}`],
    );

    expect(receiptCount).toBe(1);
    expect(Number(eventCount[0].n)).toBe(1);
    expect(Number(outboxCount[0].n)).toBe(1);
  });

  it('rejects reuse of an operationId with a different payload', async () => {
    const report = await createReport(USER_IDS[0]);
    const operationId = 'mysql-confirm-payload-001';

    await service.confirmReport(report.id, ADMIN_ID, {
      reason: 'Original reason',
      operationId,
    });

    await expect(
      service.confirmReport(report.id, ADMIN_ID, {
        reason: 'Changed reason',
        operationId,
      }),
    ).rejects.toMatchObject({ status: 409 });

    expect(
      await dataSource.getRepository(AdminReportAction).count({
        where: { actorId: ADMIN_ID, operationId },
      }),
    ).toBe(1);
  });

  it('rolls back report status and receipt when event insertion fails', async () => {
    const report = await createReport(USER_IDS[0]);

    await dataSource.query(`
      CREATE TRIGGER report_test_fail_event_insert
      BEFORE INSERT ON user_events
      FOR EACH ROW
      SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'synthetic event insert failure'
    `);

    await expect(
      service.confirmReport(report.id, ADMIN_ID, {
        reason: 'Rollback test',
        operationId: 'mysql-confirm-rollback-001',
      }),
    ).rejects.toThrow();

    await dataSource.query('DROP TRIGGER IF EXISTS report_test_fail_event_insert');

    const savedReport = await dataSource.getRepository(Report).findOneByOrFail({
      id: report.id,
    });
    expect(savedReport.status).toBe(ReportStatus.PENDING);
    expect(savedReport.confirmed).toBe(false);

    expect(
      await dataSource.getRepository(AdminReportAction).count({
        where: { operationId: 'mysql-confirm-rollback-001' },
      }),
    ).toBe(0);
    expect(
      await dataSource.query(
        'SELECT COUNT(*) AS n FROM user_events WHERE userId = ?',
        [TARGET_ID],
      ).then((rows) => Number(rows[0].n)),
    ).toBe(0);
  });

  it('rejects a pending report atomically and writes its receipt and outbox', async () => {
    const report = await createReport(USER_IDS[0]);

    const result = await service.rejectReport(report.id, ADMIN_ID, {
      reason: 'Insufficient evidence',
      operationId: 'mysql-reject-atomic-001',
    });

    expect(result.status).toBe(ReportStatus.REJECTED);
    expect(result.confirmed).toBe(false);

    const event = await dataSource.query(
      'SELECT * FROM user_events WHERE userId = ? AND idempotencyKey = ?',
      [TARGET_ID, `report-rejected:${report.id}`],
    );
    expect(event).toHaveLength(1);

    const outbox = await dataSource.query(
      'SELECT * FROM event_outbox WHERE eventId = ?',
      [event[0].id],
    );
    expect(outbox).toHaveLength(1);

    expect(
      await dataSource.getRepository(AdminReportAction).count({
        where: {
          actorId: ADMIN_ID,
          operationId: 'mysql-reject-atomic-001',
        },
      }),
    ).toBe(1);
  });
});
