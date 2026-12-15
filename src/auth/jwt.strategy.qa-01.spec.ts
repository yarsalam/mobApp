import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy account access reload', () => {
  let userRepo: { findOne: jest.Mock<any> };
  let strategy: JwtStrategy;

  beforeEach(() => {
    process.env.JWT_SECRET = 'ai004-test-secret';

    userRepo = {
      findOne: jest.fn(async () => ({
        id: 42,
        status: 'active',
        isCompleted: true,
      })),
    };

    strategy = new JwtStrategy(userRepo as any);
  });

  it('loads current account state from database', async () => {
    const result = await strategy.validate({
      sub: 42,
      status: 'suspended',
      isCompleted: false,
      temporary: false,
    });

    expect(userRepo.findOne).toHaveBeenCalledWith({
      where: { id: 42 },
      select: ['id', 'status', 'isCompleted'],
    });

    expect(result).toEqual({
      sub: 42,
      status: 'suspended',
      isCompleted: false,
      temporary: false,
      accountStatus: 'active',
      accountCompleted: true,
    });
  });

  it('rejects a token with an invalid user id', async () => {
    await expect(
      strategy.validate({ sub: 'invalid', temporary: false } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(userRepo.findOne).not.toHaveBeenCalled();
  });

  it('rejects a token when the user no longer exists', async () => {
    userRepo.findOne.mockResolvedValueOnce(null);

    await expect(
      strategy.validate({ sub: 42, temporary: false }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('returns current suspended status instead of trusting an old active claim', async () => {
    userRepo.findOne.mockResolvedValueOnce({
      id: 42,
      status: 'suspended',
      isCompleted: true,
    });

    const result = await strategy.validate({
      sub: 42,
      accountStatus: 'active',
      accountCompleted: true,
      temporary: false,
    });

    expect(result.accountStatus).toBe('suspended');
    expect(result.accountCompleted).toBe(true);
  });

  it('returns current completion state from database', async () => {
    userRepo.findOne.mockResolvedValueOnce({
      id: 42,
      status: null,
      isCompleted: false,
    });

    const result = await strategy.validate({
      sub: 42,
      temporary: true,
    });

    expect(result.accountStatus).toBeNull();
    expect(result.accountCompleted).toBe(false);
    expect(result.temporary).toBe(true);
  });

  it('preserves the temporary-token claim for TemporaryOnlyGuard', async () => {
    const result = await strategy.validate({
      sub: 42,
      temporary: true,
    });

    expect(result.temporary).toBe(true);
  });
});
