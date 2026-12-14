import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { RedisService } from '../../redis/redis.service';

type AdminActorRequest = Request & {
  adminActorId?: number;
};

@Injectable()
export class AdminActorGuard implements CanActivate {
  constructor(private readonly redis: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AdminActorRequest>();

    const secret = process.env.ADMIN_ACTOR_HMAC_SECRET;
    const actorId = request.headers['x-admin-actor-id'];
    const timestamp = request.headers['x-admin-timestamp'];
    const nonce = request.headers['x-admin-nonce'];
    const signature = request.headers['x-admin-signature'];

    if (
      typeof secret !== 'string' ||
      secret.length < 32 ||
      typeof actorId !== 'string' ||
      !/^[1-9]\d*$/.test(actorId) ||
      typeof timestamp !== 'string' ||
      !/^\d{10}$/.test(timestamp) ||
      typeof nonce !== 'string' ||
      !/^[A-Za-z0-9_-]{16,128}$/.test(nonce) ||
      typeof signature !== 'string' ||
      !/^[a-f0-9]{64}$/.test(signature)
    ) {
      throw new UnauthorizedException('Invalid admin actor signature');
    }

    const parsedActorId = Number(actorId);

    if (!Number.isSafeInteger(parsedActorId) || parsedActorId <= 0) {
      throw new UnauthorizedException('Invalid admin actor ID');
    }

    const timestampSeconds = Number(timestamp);
    const nowSeconds = Math.floor(Date.now() / 1000);

    if (Math.abs(nowSeconds - timestampSeconds) > 300) {
      throw new UnauthorizedException('Expired admin actor signature');
    }

    const method = request.method.toUpperCase();
    const requestPath = request.originalUrl || request.url;

    const bodyHash = createHash('sha256')
      .update(JSON.stringify(request.body ?? {}))
      .digest('hex');

    const canonical = [
      actorId,
      timestamp,
      nonce,
      method,
      requestPath,
      bodyHash,
    ].join('\n');

    const expected = createHmac('sha256', secret).update(canonical).digest();

    const supplied = Buffer.from(signature, 'hex');

    if (
      supplied.length !== expected.length ||
      !timingSafeEqual(expected, supplied)
    ) {
      throw new UnauthorizedException('Invalid admin actor signature');
    }

    let accepted: boolean;

    try {
      accepted = await this.redis.setIfAbsent(
        `admin-actor:nonce:${actorId}:${nonce}`,
        signature,
        600,
      );
    } catch {
      throw new UnauthorizedException('Admin actor verification unavailable');
    }

    if (!accepted) {
      throw new UnauthorizedException('Admin actor request replayed');
    }

    request.adminActorId = parsedActorId;

    return true;
  }
}
