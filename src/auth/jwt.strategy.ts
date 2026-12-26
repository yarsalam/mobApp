import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { Repository } from 'typeorm';
import { TokenRevocationService } from './token-revocation.service';
import { AdminUserBlockService } from '../admin-user-block/admin-user-block.service';
import { User } from '../users/entities/user.entity';

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error(
      'JWT_SECRET is not set. Refusing to start with an insecure default.',
    );
  }
  return secret;
}

export interface JwtPayload {
  sub: number;
  phone?: string;
  purpose?: string;
  phoneVerified?: boolean;
  phoneVerificationBasis?: string;
  exp?: number;
  accountStatus?: string | null;
  accountCompleted?: boolean;
  [key: string]: unknown;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly tokenRevocation: TokenRevocationService,
    private readonly adminUserBlockService: AdminUserBlockService,
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
      passReqToCallback: true,
    });
  }

  async validate(req: Request, payload: JwtPayload): Promise<JwtPayload> {
    const token = ExtractJwt.fromAuthHeaderAsBearerToken()(req);
    if (!token || await this.tokenRevocation.isRevoked(token)) {
      throw new UnauthorizedException('JWT is invalid or has been revoked');
    }

    if (!Number.isSafeInteger(payload.sub) || payload.sub <= 0) {
      throw new UnauthorizedException('JWT subject is invalid');
    }

    const user = await this.users.findOne({
      where: { id: payload.sub },
    });

    if (!user) {
      throw new UnauthorizedException('JWT account was not found');
    }

    if (
      user.status === 'suspended' ||
      user.status === 'resigned' ||
      user.status === 'admin_blocked'
    ) {
      throw new UnauthorizedException('Account access is restricted');
    }

    if (await this.adminUserBlockService.hasActiveBlock(payload.sub)) {
      throw new UnauthorizedException('Account is administratively blocked');
    }

    return {
      ...payload,
      accountStatus: user.status ?? null,
      accountCompleted: user.isCompleted === true,
    };
  }
}
