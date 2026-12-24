import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { ExecutionContext } from '@nestjs/common';
import { createHash, createHmac } from 'crypto';
import { AdminActorGuard } from './admin-actor.guard';
import { RedisService } from '../../redis/redis.service';

describe('AdminActorGuard', () => {
  const secret = 'qa-admin-actor-secret-with-at-least-32-characters';
  const actorId = '17';
  const method = 'POST';
  const requestPath = '/admin-api/safety/moderation/images/42/approve';
  const body = {};

  let redis: { setIfAbsent: jest.Mock<RedisService['setIfAbsent']> };
  let request: any;
  let guard: AdminActorGuard;

  const makeSignature = (
    timestamp: string,
    nonce: string,
    path = requestPath,
    requestBody: unknown = body,
  ) => {
    const bodyHash = createHash('sha256')
      .update(JSON.stringify(requestBody ?? {}))
      .digest('hex');

    const canonical = [
      actorId,
      timestamp,
      nonce,
      method,
      path,
      bodyHash,
    ].join('\n');

    return createHmac('sha256', secret)
      .update(canonical)
      .digest('hex');
  };

  const makeContext = (): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    }) as unknown as ExecutionContext;

  const prepareRequest = (
    options: {
      timestamp?: string;
      nonce?: string;
      signature?: string;
      actor?: string;
    } = {},
  ) => {
    const timestamp =
      options.timestamp ?? String(Math.floor(Date.now() / 1000));
    const nonce = options.nonce ?? 'qa_nonce_1234567890';
    const signature =
      options.signature ?? makeSignature(timestamp, nonce);

    request = {
      method,
      originalUrl: requestPath,
      body,
      headers: {
        'x-admin-actor-id': options.actor ?? actorId,
        'x-admin-timestamp': timestamp,
        'x-admin-nonce': nonce,
        'x-admin-signature': signature,
      },
    };
  };

  beforeEach(() => {
    process.env.ADMIN_ACTOR_HMAC_SECRET = secret;

    redis = {
      setIfAbsent: jest.fn<RedisService['setIfAbsent']>().mockResolvedValue(true),
    };

    guard = new AdminActorGuard(
      redis as unknown as RedisService,
    );

    prepareRequest();
  });

  afterEach(() => {
    delete process.env.ADMIN_ACTOR_HMAC_SECRET;
    jest.clearAllMocks();
  });

  it('accepts a valid signed actor and stores the actor ID', async () => {
    await expect(
      guard.canActivate(makeContext()),
    ).resolves.toBe(true);

    expect(request.adminActorId).toBe(17);
    expect(redis.setIfAbsent).toHaveBeenCalledWith(
      `admin-actor:nonce:${actorId}:qa_nonce_1234567890`,
      expect.any(String),
      600,
    );
  });

  it('rejects an invalid signature', async () => {
    prepareRequest({ signature: 'a'.repeat(64) });

    await expect(
      guard.canActivate(makeContext()),
    ).rejects.toThrow(UnauthorizedException);

    expect(redis.setIfAbsent).not.toHaveBeenCalled();
  });

  it('rejects an expired timestamp', async () => {
    const oldTimestamp = String(
      Math.floor(Date.now() / 1000) - 301,
    );

    prepareRequest({ timestamp: oldTimestamp });

    await expect(
      guard.canActivate(makeContext()),
    ).rejects.toThrow(UnauthorizedException);

    expect(redis.setIfAbsent).not.toHaveBeenCalled();
  });

  it('rejects a replayed nonce', async () => {
    redis.setIfAbsent.mockResolvedValue(false);

    await expect(
      guard.canActivate(makeContext()),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('fails closed when Redis is unavailable', async () => {
    redis.setIfAbsent.mockRejectedValue(
      new Error('Redis unavailable'),
    );

    await expect(
      guard.canActivate(makeContext()),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects an invalid actor ID', async () => {
    prepareRequest({ actor: '0' });

    await expect(
      guard.canActivate(makeContext()),
    ).rejects.toThrow(UnauthorizedException);

    expect(redis.setIfAbsent).not.toHaveBeenCalled();
  });
});
