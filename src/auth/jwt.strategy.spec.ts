import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { JwtStrategy } from './jwt.strategy';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'synthetic-jwt-strategy-test-secret';

describe('JwtStrategy account and Admin Block validation', () => {
  const payload = { sub: 987654, exp: Math.floor(Date.now() / 1000) + 300 };
  const request = {
    headers: { authorization: 'Bearer synthetic.jwt.token' },
  } as any;

  function createStrategy(options: {
    revoked?: boolean;
    user?: any;
    activeBlock?: boolean;
    revocationError?: Error;
    userLookupError?: Error;
    blockLookupError?: Error;
  } = {}) {
    const revocation = {
      isRevoked: jest.fn(async () => {
        if (options.revocationError) throw options.revocationError;
        return options.revoked ?? false;
      }),
    };
    const adminBlocks = {
      hasActiveBlock: jest.fn(async () => {
        if (options.blockLookupError) throw options.blockLookupError;
        return options.activeBlock ?? false;
      }),
    };
    const users = {
      findOne: jest.fn(async () => {
        if (options.userLookupError) throw options.userLookupError;
        return options.user === undefined
          ? { id: payload.sub, status: 'active' }
          : options.user;
      }),
    };

    return {
      strategy: new JwtStrategy(revocation as any, adminBlocks as any, users as any),
      revocation,
      adminBlocks,
      users,
    };
  }

  it('accepts an active account without an active Admin Block', async () => {
    const ctx = createStrategy();
    await expect(ctx.strategy.validate(request, payload)).resolves.toEqual(payload);
    expect(ctx.users.findOne).toHaveBeenCalledWith({ where: { id: payload.sub } });
    expect(ctx.adminBlocks.hasActiveBlock).toHaveBeenCalledWith(payload.sub);
  });

  it('rejects a previously issued token when an active Admin Block exists', async () => {
    const ctx = createStrategy({ activeBlock: true });
    await expect(ctx.strategy.validate(request, payload)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it.each(['suspended', 'resigned', 'admin_blocked'])(
    'rejects an account with status %s',
    async (status) => {
      const ctx = createStrategy({ user: { id: payload.sub, status } });
      await expect(ctx.strategy.validate(request, payload)).rejects.toBeInstanceOf(UnauthorizedException);
      expect(ctx.adminBlocks.hasActiveBlock).not.toHaveBeenCalled();
    },
  );

  it('rejects a token whose account no longer exists', async () => {
    const ctx = createStrategy({ user: null });
    await expect(ctx.strategy.validate(request, payload)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('preserves valid registration-purpose tokens for eligible accounts', async () => {
    const ctx = createStrategy();
    const registrationPayload = { ...payload, purpose: 'registration' };
    await expect(ctx.strategy.validate(request, registrationPayload)).resolves.toEqual(registrationPayload);
  });

  it('rejects revoked tokens before looking up the account', async () => {
    const ctx = createStrategy({ revoked: true });
    await expect(ctx.strategy.validate(request, payload)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(ctx.users.findOne).not.toHaveBeenCalled();
  });

  it('rejects requests without a bearer token', async () => {
    const ctx = createStrategy();
    await expect(ctx.strategy.validate({ headers: {} } as any, payload)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(ctx.revocation.isRevoked).not.toHaveBeenCalled();
  });

  it('fails closed when the account lookup fails', async () => {
    const ctx = createStrategy({ userLookupError: new Error('synthetic DB outage') });
    await expect(ctx.strategy.validate(request, payload)).rejects.toThrow('synthetic DB outage');
  });

  it('fails closed when the Admin Block lookup fails', async () => {
    const ctx = createStrategy({ blockLookupError: new Error('synthetic block lookup outage') });
    await expect(ctx.strategy.validate(request, payload)).rejects.toThrow('synthetic block lookup outage');
  });

  it('fails closed when token revocation lookup fails', async () => {
    const ctx = createStrategy({ revocationError: new Error('synthetic Redis outage') });
    await expect(ctx.strategy.validate(request, payload)).rejects.toThrow('synthetic Redis outage');
    expect(ctx.users.findOne).not.toHaveBeenCalled();
  });

  it('rejects an invalid subject', async () => {
    const ctx = createStrategy();
    await expect(
      ctx.strategy.validate(request, { ...payload, sub: 0 }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(ctx.users.findOne).not.toHaveBeenCalled();
  });
});
