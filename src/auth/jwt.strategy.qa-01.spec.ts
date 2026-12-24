import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy account access reload', () => {
  let userRepo: { findOne: jest.Mock<any> };
  let revocation: { isRevoked: jest.Mock<any> };
  let adminBlock: { hasActiveBlock: jest.Mock<any> };
  let strategy: JwtStrategy;

  const req = {
    headers: { authorization: 'Bearer test-token' },
  } as any;

  beforeEach(() => {
    process.env.JWT_SECRET = 'ai004-test-secret';

    userRepo = {
      findOne: jest.fn(async () => ({
        id: 42,
        status: 'active',
        isCompleted: true,
      })),
    };

    revocation = {
      isRevoked: jest.fn(async () => false),
    };

    adminBlock = {
      hasActiveBlock: jest.fn(async () => false),
    };

    strategy = new JwtStrategy(
      revocation as any,
      adminBlock as any,
      userRepo as any,
    );
  });

  it('loads current account state from database', async () => {
    const result = await strategy.validate(req, {
      sub: 42,
      status: 'suspended',
      isCompleted: false,
      purpose: 'ordinary',
    });

    expect(userRepo.findOne).toHaveBeenCalledWith({
      where: { id: 42 },
    });

    expect(result).toEqual({
      sub: 42,
      status: 'suspended',
      isCompleted: false,
      purpose: 'ordinary',
      accountStatus: 'active',
      accountCompleted: true,
    });
  });

  it('rejects a token with an invalid user id', async () => {
    await expect(
      strategy.validate(req, { sub: 'invalid' } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(userRepo.findOne).not.toHaveBeenCalled();
  });

  it('rejects a token when the user no longer exists', async () => {
    userRepo.findOne.mockResolvedValueOnce(null);

    await expect(
      strategy.validate(req, { sub: 42 }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it.each(['suspended', 'resigned', 'admin_blocked'])(
    'rejects current database status %s',
    async (status) => {
      userRepo.findOne.mockResolvedValueOnce({
        id: 42,
        status,
        isCompleted: true,
      });

      await expect(
        strategy.validate(req, {
          sub: 42,
          accountStatus: 'active',
          accountCompleted: true,
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    },
  );

  it('returns current completion state from database', async () => {
    userRepo.findOne.mockResolvedValueOnce({
      id: 42,
      status: null,
      isCompleted: false,
    });

    const result = await strategy.validate(req, {
      sub: 42,
      purpose: 'registration',
    });

    expect(result.accountStatus).toBeNull();
    expect(result.accountCompleted).toBe(false);
    expect(result.purpose).toBe('registration');
  });

  it('rejects a revoked token', async () => {
    revocation.isRevoked.mockResolvedValueOnce(true);

    await expect(
      strategy.validate(req, { sub: 42 }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(userRepo.findOne).not.toHaveBeenCalled();
  });

  it('rejects an administratively blocked account', async () => {
    adminBlock.hasActiveBlock.mockResolvedValueOnce(true);

    await expect(
      strategy.validate(req, { sub: 42 }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
