import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  handleRequest(err: any, user: any) {
    if (err || !user) {
      throw err || new UnauthorizedException();
    }

    if (user.purpose === 'registration') {
      throw new UnauthorizedException(
        'توکن ثبت‌نام فقط برای تکمیل پروفایل معتبر است',
      );
    }

    if (
      user.accountStatus !== 'active' ||
      user.accountCompleted !== true
    ) {
      throw new UnauthorizedException(
        'حساب کاربری برای دسترسی عادی فعال نیست',
      );
    }

    return user;
  }
}
