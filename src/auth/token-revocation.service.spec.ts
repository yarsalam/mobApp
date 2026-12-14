import { describe, expect, it, jest } from '@jest/globals';
import { createHash } from 'crypto';
import { TokenRevocationService } from './token-revocation.service';

describe('TokenRevocationService', () => {
  it('stores only a SHA-256 token key with an expiration TTL', async () => {
    const redis = {
      set: jest.fn(async (_key: string, _value: string, _ttl: number) => undefined),
      get: jest.fn(async (_key: string) => null as string | null),
    };
    const service = new TokenRevocationService(redis as any);
    const token = 'synthetic.jwt.for-revocation-test';
    const exp = Math.floor(Date.now() / 1000) + 180;

    await service.revoke(token, exp);

    const expectedHash = createHash('sha256').update(token, 'utf8').digest('hex');
    expect(redis.set).toHaveBeenCalledWith(
      `auth:revoked:sha256:${expectedHash}`,
      '1',
      expect.any(Number),
    );
    expect(JSON.stringify(redis.set.mock.calls)).not.toContain(token);
    const ttl = redis.set.mock.calls[0][2];
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(180);
  });

  it('reports a token as revoked when its hash key exists', async () => {
    const redis = {
      set: jest.fn(async () => undefined),
      get: jest.fn(async () => '1' as string | null),
    };
    const service = new TokenRevocationService(redis as any);
    await expect(service.isRevoked('synthetic-token')).resolves.toBe(true);
  });

  it('reports a token as not revoked when its key is absent', async () => {
    const redis = {
      set: jest.fn(async () => undefined),
      get: jest.fn(async () => null as string | null),
    };
    const service = new TokenRevocationService(redis as any);
    await expect(service.isRevoked('synthetic-token')).resolves.toBe(false);
  });

  it('fails instead of accepting a token when Redis lookup fails', async () => {
    const redis = {
      set: jest.fn(async () => undefined),
      get: jest.fn(async () => { throw new Error('synthetic Redis outage'); }),
    };
    const service = new TokenRevocationService(redis as any);
    await expect(service.isRevoked('synthetic-token')).rejects.toThrow('synthetic Redis outage');
  });

  it('rejects invalid or expired expiration times', async () => {
    const redis = { set: jest.fn(async () => undefined), get: jest.fn(async () => null) };
    const service = new TokenRevocationService(redis as any);
    await expect(service.revoke('synthetic-token', 0)).rejects.toThrow();
    expect(redis.set).not.toHaveBeenCalled();
  });
});
