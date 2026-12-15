import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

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
  temporary?: boolean;
  [key: string]: unknown;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
    });
  }

  async validate(payload: JwtPayload): Promise<JwtPayload> {
    const userId = Number(payload?.sub);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new UnauthorizedException('توکن معتبر نیست');
    }

    // وضعیت حساب از دیتابیس خوانده می‌شود؛ claimهای JWT مرجع وضعیت نیستند.
    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: ['id', 'status', 'isCompleted'],
    });

    if (!user) {
      throw new UnauthorizedException('حساب کاربری یافت نشد');
    }

    return {
      ...payload,
      accountStatus: user.status ?? null,
      accountCompleted: user.isCompleted === true,
    };
  }
}
