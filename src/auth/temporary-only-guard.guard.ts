import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class TemporaryOnlyGuard extends AuthGuard('jwt') {
  handleRequest(err: any, user: any) {
    if (err || !user) {
      throw err || new UnauthorizedException();
    }

    if (user.purpose !== 'registration') {
      throw new UnauthorizedException(
        'توکن مخصوص تکمیل ثبت‌نام معتبر نیست',
      );
    }

    if (
      user.accountStatus !== null ||
      user.accountCompleted !== false
    ) {
      throw new UnauthorizedException('مرحله ثبت‌نام معتبر نیست');
    }

    return user;
  }
}
