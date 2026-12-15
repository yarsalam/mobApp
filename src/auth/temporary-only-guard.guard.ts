import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class TemporaryOnlyGuard extends AuthGuard('jwt') {
  handleRequest(err, user, info) {
    if (err || !user) throw err || new UnauthorizedException();
    if (user.temporary !== true) {
      throw new UnauthorizedException('این توکن موقت نیست');
    }

    // فقط حساب ثبت‌نامیِ هنوز تکمیل‌نشده مجاز به استفاده از این توکن است.
    if (
      user.accountStatus !== null ||
      user.accountCompleted === true
    ) {
      throw new UnauthorizedException('مرحله ثبت‌نام معتبر نیست');
    }

    return user;
  }
}
