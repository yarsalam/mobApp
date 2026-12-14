import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class TokenRevocationService {
  constructor(private readonly redis: RedisService) {}

  private keyFor(token: string): string {
    const digest = createHash('sha256').update(token, 'utf8').digest('hex');
    return `auth:revoked:sha256:${digest}`;
  }

  async revoke(token: string, expiresAtSeconds: number): Promise<void> {
    if (!token || !Number.isFinite(expiresAtSeconds)) {
      throw new Error('Cannot revoke a token without a valid expiration');
    }

    const ttlSeconds = Math.ceil(expiresAtSeconds - Date.now() / 1000);
    if (ttlSeconds <= 0) {
      throw new Error('Cannot revoke an expired token');
    }

    await this.redis.set(this.keyFor(token), '1', ttlSeconds);
  }

  async isRevoked(token: string): Promise<boolean> {
    if (!token) return false;
    return (await this.redis.get(this.keyFor(token))) !== null;
  }
}
