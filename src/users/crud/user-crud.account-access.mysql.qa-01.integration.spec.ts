import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { DataSource, EntitySchema, Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { UserCrudService } from './user-crud.service';

const password = process.env.AI004_MYSQL_PASSWORD;

if (!password) {
  throw new Error('AI004_MYSQL_PASSWORD is required');
}

// محدود به ستون‌های موردنیاز این آزمون؛ بدون بارگذاری روابط کامل User.
const AccountAccessUserSchema = new EntitySchema<any>({
  name: 'User',
  target: User,
  tableName: 'user',
  columns: {
    id: {
      type: Number,
      primary: true,
      generated: true,
    },
    phone: {
      type: String,
      unique: true,
      default: '',
    },
    nickname: {
      type: String,
      nullable: true,
    },
    gender: {
      type: String,
      nullable: true,
    },
    status: {
      type: String,
      nullable: true,
    },
    isCompleted: {
      type: Boolean,
      default: false,
    },
    metadata: {
      type: 'json',
      nullable: true,
    },
    updatedAt: {
      type: 'timestamp',
      updateDate: true,
      nullable: true,
    },
  },
});

const dataSource = new DataSource({
  type: 'mysql',
  host: '127.0.0.1',
  port: 33317,
  username: 'ai004_test',
  password,
  database: 'ai004_account_access',
  entities: [AccountAccessUserSchema],
  synchronize: true,
  dropSchema: true,
  logging: false,
});

describe('AI-004 Account Access — MySQL integration', () => {
  let repository: Repository<User>;
  let service: UserCrudService;

  beforeAll(async () => {
    await dataSource.initialize();
    repository = dataSource.getRepository(User);
    service = new UserCrudService(repository, {} as any);
  });

  afterAll(async () => {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  });

  beforeEach(async () => {
    await repository.clear();
  });

  async function createAccount(
    status: string | null,
    isCompleted = false,
    metadata: Record<string, unknown> | null = null,
  ): Promise<User> {
    const entity = repository.create({
      phone: `+49170000${Math.floor(Math.random() * 1_000_000)
        .toString()
        .padStart(6, '0')}`,
      nickname: 'Before',
      status: status as any,
      isCompleted,
      metadata,
    } as any);

    return (await repository.save(entity as any)) as unknown as User;
  }

  it('activates a NULL-status incomplete account in MySQL', async () => {
    const account = await createAccount(null, false);

    const result = await service.completeRegistrationProfile(account.id, {
      nickname: 'Completed Profile',
    });

    expect(result).not.toBeNull();
    expect(result?.status).toBe('active');
    expect(result?.isCompleted).toBe(true);
    expect(result?.nickname).toBe('Completed Profile');

    const persisted = await repository.findOneByOrFail({ id: account.id });
    expect(persisted.status).toBe('active');
    expect(persisted.isCompleted).toBe(true);
    expect(persisted.nickname).toBe('Completed Profile');
  });

  it('rejects every non-registration account state', async () => {
    const invalidStates: Array<{
      status: string | null;
      isCompleted: boolean;
    }> = [
      { status: 'active', isCompleted: false },
      { status: 'suspended', isCompleted: false },
      { status: 'resigned', isCompleted: false },
      { status: 'admin_blocked', isCompleted: false },
      { status: 'unknown', isCompleted: false },
      { status: null, isCompleted: true },
    ];

    for (const state of invalidStates) {
      const account = await createAccount(state.status, state.isCompleted);

      const result = await service.completeRegistrationProfile(account.id, {
        nickname: 'Should Not Persist',
      });

      expect(result).toBeNull();

      const persisted = await repository.findOneByOrFail({
        id: account.id,
      });

      expect(persisted.status).toBe(state.status);
      expect(persisted.isCompleted).toBe(state.isCompleted);
      expect(persisted.nickname).toBe('Before');
    }
  });

  it('does not allow caller-supplied protected fields to override server state', async () => {
    const account = await createAccount(null, false, {
      serverOwned: 'preserve',
    });

    const result = await service.completeRegistrationProfile(account.id, {
      nickname: 'Safe Update',
      metadata: { injected: true },
      platform: 'injected-platform',
      recaptchaToken: 'injected-token',
      status: 'admin_blocked',
      isCompleted: false,
    });

    expect(result).not.toBeNull();

    const persisted = await repository.findOneByOrFail({
      id: account.id,
    });

    expect(persisted.nickname).toBe('Safe Update');
    expect(persisted.status).toBe('active');
    expect(persisted.isCompleted).toBe(true);
    expect(persisted.metadata).toEqual({ serverOwned: 'preserve' });
  });

  it('allows only one of two concurrent completion attempts to activate the account', async () => {
    const account = await createAccount(null, false);

    const results = await Promise.all([
      service.completeRegistrationProfile(account.id, {
        nickname: 'Concurrent A',
      }),
      service.completeRegistrationProfile(account.id, {
        nickname: 'Concurrent B',
      }),
    ]);

    expect(results.filter((result) => result !== null)).toHaveLength(1);
    expect(results.filter((result) => result === null)).toHaveLength(1);

    const persisted = await repository.findOneByOrFail({
      id: account.id,
    });

    expect(persisted.status).toBe('active');
    expect(persisted.isCompleted).toBe(true);
    expect(['Concurrent A', 'Concurrent B']).toContain(persisted.nickname);
  });
});
