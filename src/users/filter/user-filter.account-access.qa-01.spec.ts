import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';
import { UserFilterService } from './user-filter.service';

describe('UserFilterService account access', () => {
  let service: UserFilterService;
  let repo: any;
  let query: any;

  beforeEach(() => {
    query = {};
    for (const method of [
      'leftJoinAndSelect',
      'where',
      'andWhere',
      'orderBy',
      'skip',
      'take',
    ]) {
      query[method] = jest.fn(() => query);
    }
    query.getMany = jest.fn(async () => []);
    query.getCount = jest.fn(async () => 0);
    query.getQueryAndParameters = jest.fn(() => ['', []]);

    repo = {
      findOne: jest.fn(async () => ({
        id: 10,
        gender: 'men',
        status: 'active',
        isCompleted: true,
      })),
      createQueryBuilder: jest.fn(() => query),
    };

    service = new UserFilterService(repo);
  });

  it.each([
    ['suspended', true],
    ['admin_blocked', true],
    ['resigned', true],
    [null, true],
    ['active', false],
  ])(
    'rejects filterUsers when requester status=%s and completed=%s',
    async (status, completed) => {
      repo.findOne.mockImplementation(async () => ({
        id: 10,
        gender: 'men',
        status,
        isCompleted: completed,
      }));

      await expect(
        service.filterUsers({} as any, 10),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(repo.createQueryBuilder).not.toHaveBeenCalled();
    },
  );

  it('rejects countFilteredUsers for an incomplete requester', async () => {
    repo.findOne.mockImplementation(async () => ({
      id: 10,
      gender: 'men',
      status: 'active',
      isCompleted: false,
    }));

    await expect(
      service.countFilteredUsers({} as any, 10),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(repo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('filters incomplete candidates in filterUsers', async () => {
    await service.filterUsers({} as any, 10);

    expect(query.andWhere).toHaveBeenCalledWith(
      'user.isCompleted = :completed',
      { completed: true },
    );
  });

  it('filters incomplete candidates in countFilteredUsers', async () => {
    await service.countFilteredUsers({} as any, 10);

    expect(query.andWhere).toHaveBeenCalledWith(
      'user.isCompleted = :completed',
      { completed: true },
    );
  });
});
