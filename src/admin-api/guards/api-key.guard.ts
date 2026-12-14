import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { timingSafeEqual } from 'crypto';

@Injectable()
export class AdminApiGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const configuredKey = process.env.INTERNAL_API_KEY;
    const suppliedKey = request.headers['x-api-key'];

    if (
      typeof configuredKey !== 'string' ||
      configuredKey.length === 0 ||
      typeof suppliedKey !== 'string' ||
      suppliedKey.length === 0
    ) {
      throw new UnauthorizedException('Invalid API key');
    }

    const expected = Buffer.from(configuredKey, 'utf8');
    const actual = Buffer.from(suppliedKey, 'utf8');

    if (
      expected.length !== actual.length ||
      !timingSafeEqual(expected, actual)
    ) {
      throw new UnauthorizedException('Invalid API key');
    }

    return true;
  }
}
