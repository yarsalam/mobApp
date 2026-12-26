import { describe, expect, it, jest } from '@jest/globals';
import { UserDiscoveryService } from './user-discovery.service';

function makeQueryBuilder() {
  const builder: any = {
    leftJoinAndSelect: jest.fn(),
    where: jest.fn(),
    andWhere: jest.fn(),
    orderBy: jest.fn(),
    skip: jest.fn(),
    take: jest.fn(),
    limit: jest.fn(),
    getMany: jest.fn(),
  };

  for (const key of [
    'leftJoinAndSelect',
    'where',
    'andWhere',
    'orderBy',
    'skip',
    'take',
    'limit',
  ]) {
    builder[key].mockReturnValue(builder);
  }

  return builder;
}

describe('UserDiscoveryService account eligibility', () => {
  it('always filters candidates to active and completed accounts', async () => {
    const builder = makeQueryBuilder();
    builder.getMany.mockResolvedValue([]);

    const repository: any = {
      createQueryBuilder: jest.fn().mockReturnValue(builder),
    };
    const service = new UserDiscoveryService(repository);

    await service.findCandidates({} as any);

    expect(builder.where).toHaveBeenCalledWith(
      'user.status = :status',
      { status: 'active' },
    );
    expect(builder.andWhere).toHaveBeenCalledWith(
      'user.isCompleted = true',
    );
  });

  it('does not explore users for a missing requester', async () => {
    const builder = makeQueryBuilder();
    const repository: any = {
      createQueryBuilder: jest.fn().mockReturnValue(builder),
      findOne: jest.fn(async () => null as any),
    };
    const service = new UserDiscoveryService(repository);

    await expect(service.exploreUsers(42)).resolves.toEqual([]);
    expect(builder.getMany).not.toHaveBeenCalled();
  });

  it('does not return seed profiles for a missing requester', async () => {
    const builder = makeQueryBuilder();
    const repository: any = {
      createQueryBuilder: jest.fn().mockReturnValue(builder),
      findOne: jest.fn(async () => null as any),
    };
    const service = new UserDiscoveryService(repository);

    await expect(service.findSeedProfiles(42)).resolves.toEqual([]);
    expect(builder.getMany).not.toHaveBeenCalled();
  });

  it('requires active and completed requester for exploration', async () => {
    const builder = makeQueryBuilder();
    builder.getMany.mockResolvedValue([]);

    const repository: any = {
      createQueryBuilder: jest.fn().mockReturnValue(builder),
      findOne: jest.fn(async () => ({
        id: 42,
        gender: 'men',
      })),
    };
    const service = new UserDiscoveryService(repository);

    await service.exploreUsers(42);

    expect(repository.findOne).toHaveBeenCalledWith({
      where: {
        id: 42,
        status: 'active',
        isCompleted: true,
      },
      select: ['id', 'gender', 'status', 'isCompleted'],
    });
  });

  it('requires active and completed requester for seed profiles', async () => {
    const builder = makeQueryBuilder();
    builder.getMany.mockResolvedValue([]);

    const repository: any = {
      createQueryBuilder: jest.fn().mockReturnValue(builder),
      findOne: jest.fn(async () => ({
        id: 42,
        gender: 'men',
      })),
    };
    const service = new UserDiscoveryService(repository);

    await service.findSeedProfiles(42);

    expect(repository.findOne).toHaveBeenCalledWith({
      where: {
        id: 42,
        status: 'active',
        isCompleted: true,
      },
      select: ['id', 'gender', 'status', 'isCompleted'],
    });
  });
});
