import {
  Controller,
  Post,
  Body,
  Res,
  Req,
  Get,
  UseGuards,
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
  Query,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { CreateAuthDto } from './dto/create-auth.dto';
import { Response, Request } from 'express';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RecaptchaService } from 'src/recaptcha/recaptcha.service';
import { CompleteProfileDto } from './dto/complete-profile.dto';
import { authCookieOptions } from 'src/helpers/cookieOptions';
import { ChangePasswordDto } from './dto/change-password.dto';
import { TemporaryOnlyGuard } from './temporary-only-guard.guard';
import { CurrentUser } from 'src/current-user/current-user.decorator';
import { RequestHelper } from 'src/helpers/RequestHelper';
import { UserEventService } from 'src/user-event/user-event.service';
import { GetUser } from './decorator/get-user/get-user.decorator';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { EventType } from 'src/user-event/type/event-type.enum';
import { TokenRevocationService } from './token-revocation.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly recaptchaService: RecaptchaService,
    private readonly userEventService: UserEventService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly tokenRevocation: TokenRevocationService,
  ) {}

  /**
   * مرحله ۱ ثبت‌نام: ارسال OTP
   * reCAPTCHA در DTO فعلاً optional است (برای تست)؛
   * برای production روی ValidateIf برمی‌گردانیم.
   */
  @Post('register/step1')
  async step1(@Body() registerDto: CreateAuthDto, @Req() req: Request) {
    return this.authService.step1(registerDto, req);
  }

  /**
   * تکمیل پروفایل — TemporaryOnlyGuard اجرا می‌شود:
   * فقط توکن‌های دارای purpose: 'registration' مجاز هستند.
   */
  @UseGuards(TemporaryOnlyGuard)
  @Post('register/completeProfile')
  async completeProfile(
    @Body() completeProfileDto: CompleteProfileDto,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const { user, token } = await this.authService.completeProfile(
      completeProfileDto,
      req.user,
    );
    res.cookie('auth_token', token, authCookieOptions);
    return res.send({ message: 'پروفایل با موفقیت کامل شد', token });
  }

  @Post('login')
  async login(
    @Body()
    body: { phone: string; password: string; platform: 'web' | 'mobile' },
    @Res() res: Response,
  ) {
    const { token } = await this.authService.login(body.phone, body.password);
    if (body.platform === 'web') {
      res.cookie('auth_token', token, authCookieOptions);
    }
    return res.send({ message: 'ورود موفق', token });
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  async logout(
    @Body() body: { platform: 'web' | 'mobile' },
    @GetUser('id') userId: number,
    @Res() res: Response,
    @Req() req: Request,
  ) {
    const authorization = req.headers.authorization;
    const token =
      typeof authorization === 'string' && authorization.startsWith('Bearer ')
        ? authorization.slice(7).trim()
        : '';

    const decoded = token
      ? (this.jwtService.decode(token) as { exp?: number } | null)
      : null;

    if (!token || !decoded || typeof decoded.exp !== 'number') {
      throw new UnauthorizedException('A valid bearer token is required');
    }

    // Revoke first. If Redis is unavailable, logout must not report success.
    await this.tokenRevocation.revoke(token, decoded.exp);

    if (body.platform === 'web') {
      res.clearCookie('auth_token', authCookieOptions);
    }

    await this.userEventService.log({
      userId,
      type: EventType.LOGOUT,
      metadata: { platform: body.platform },
    });
    return res.json({ message: 'با موفقیت خارج شدید' });
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getProfile(@CurrentUser() user) {
    return this.authService.getProfile(user);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  async changePassword(@CurrentUser() user, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(user.sub, dto.password);
  }

  @Get('mobile/register-status')
  async getMobileRegisterStatus(
    @Query('phone') phone: string,
    @Req() req: Request,
  ) {
    if (!phone) throw new BadRequestException('Phone is required');
    return this.authService.getRegisterStatus(phone);
  }

  @Post('register/complete-verification')
  async completeVerification(
    @Body()
    body: {
      phone: string;
      channel: 'whatsapp' | 'telegram';
      deliveryAttempted?: boolean;
    },
    @Req() req: Request,
  ) {
    const deviceId = RequestHelper.requireDeviceId(req);

    return this.authService.completeVerification(
      body.phone,
      body.channel,
      deviceId,
      body.deliveryAttempted === true,
    );
  }

  /**
   * Staging-only synthetic account helper.
   * Disabled by default and unconditionally unavailable in production.
   */
  @Post('sim-login')
  async simLogin(@Body() body: { phone?: unknown; gender?: unknown }) {
    const nodeEnv = this.configService.get<string>('NODE_ENV');
    const enabled = this.configService.get<string>('ENABLE_SIM_LOGIN');

    if (
      !['development', 'test'].includes(nodeEnv ?? '') ||
      enabled !== 'true'
    ) {
      throw new NotFoundException();
    }

    if (
      typeof body?.phone !== 'string' ||
      !/^(09|۰۹)[0-9۰-۹]{9}$/.test(body.phone)
    ) {
      throw new BadRequestException('A valid Iranian staging phone number is required');
    }

    const gender = body.gender === undefined ? 'men' : body.gender;
    if (typeof gender !== 'string' || !['men', 'women'].includes(gender)) {
      throw new BadRequestException('gender must be men or women');
    }

    const user = await this.authService.simLogin(body.phone, gender);
    const token = this.jwtService.sign(
      { sub: user.id, phone: user.phone },
      { expiresIn: '30d' },
    );
    return { token };
  }
}
