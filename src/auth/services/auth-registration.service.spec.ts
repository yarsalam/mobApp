import { BadRequestException, HttpException, UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { AuthRegistrationService } from './auth-registration.service';

const asyncMock = <T>() =>
  jest.fn<(...args: any[]) => Promise<T>>();

function makeService() {
  const user = { id: 901, phone: 'synthetic-test-phone', status: 'active' };
  const device = { id: 701, clientDeviceId: 'synthetic-device-123' };
  const updatedUser = {
    ...user,
    nickname: 'Test User',
    isCompleted: true,
  };

  const usersService = {
    findByPhone: asyncMock<typeof user>().mockResolvedValue(user),
    findById: asyncMock<typeof user>().mockResolvedValue(user),
    create: asyncMock<typeof user>(),
    update: asyncMock<typeof updatedUser>().mockResolvedValue(updatedUser),
  };

  const jwtService = {
    sign: jest.fn().mockReturnValue('synthetic-test-jwt'),
  };

  const userPhonesService = {
    getOwnedPhoneStatus: asyncMock<{ isVerified: boolean }>()
      .mockResolvedValue({ isVerified: false }),
    markAsVerified: asyncMock<void>().mockResolvedValue(undefined),
    markAsActived: asyncMock<void>().mockResolvedValue(undefined),
  };

  const userDeviceService = {
    findByClientDeviceId: asyncMock<typeof device | null>().mockResolvedValue(null),
  };

  const telegramService = {
    isVerified: asyncMock<boolean>().mockResolvedValue(false),
  };

  const whatsappService = {
    isVerified: asyncMock<boolean>().mockResolvedValue(true),
  };

  const redis = {
    del: asyncMock<number>().mockResolvedValue(1),
  };

  const devicePhoneService = {
    logEvent: asyncMock<void>().mockResolvedValue(undefined),
  };

  const userEventService = {
    log: asyncMock<void>().mockResolvedValue(undefined),
  };

  const phaseService = {
    learnFromFeedback: asyncMock<void>().mockResolvedValue(undefined),
  };

  const service = new AuthRegistrationService(
    usersService as any,
    jwtService as any,
    userPhonesService as any,
    userDeviceService as any,
    telegramService as any,
    whatsappService as any,
    redis as any,
    devicePhoneService as any,
    userEventService as any,
    phaseService as any,
  );

  return {
    service,
    user,
    device,
    updatedUser,
    usersService,
    jwtService,
    userPhonesService,
    userDeviceService,
    whatsappService,
    telegramService,
    redis,
    devicePhoneService,
    userEventService,
    phaseService,
  };
}

describe('AuthRegistrationService acceptance tests', () => {
  it('AUTH-005-RACE-UNIT: maps a concurrent duplicate phone insert to HTTP 409', async () => {
    const ctx = makeService();
    const existingOwner = {
      id: 902,
      phone: 'synthetic-race-phone',
      status: 'active',
    };

    ctx.usersService.findByPhone
      .mockImplementationOnce(async () => null as any)
      .mockResolvedValueOnce(existingOwner);

    ctx.usersService.create.mockRejectedValue({
      driverError: { code: 'ER_DUP_ENTRY', errno: 1062 },
    });

    const req = {
      headers: { 'user-agent': 'synthetic-test-agent' },
      clientInfo: { platform: 'mobile' },
    } as any;

    let thrown: unknown;
    try {
      await ctx.service.step1(
        { phone: 'synthetic-race-phone', platform: 'mobile' } as any,
        req,
      );
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(HttpException);
    expect((thrown as HttpException).getStatus()).toBe(409);
    expect((thrown as HttpException).getResponse()).toEqual({
      message: 'ثبت‌نام این شماره هم‌زمان در حال انجام است. لطفاً دوباره تلاش کنید.',
      code: 'REGISTRATION_CONFLICT',
    });
    expect(ctx.usersService.create).toHaveBeenCalledTimes(1);
    expect(ctx.usersService.findByPhone).toHaveBeenCalledTimes(2);
    expect(ctx.userDeviceService.findByClientDeviceId).not.toHaveBeenCalled();
  });

  it('AUTH-010: rejects completion when the selected WhatsApp channel is not verified', async () => {
    const ctx = makeService();
    ctx.whatsappService.isVerified.mockResolvedValue(false);
    ctx.telegramService.isVerified.mockResolvedValue(false);

    await expect(
      ctx.service.completeVerification(
        'synthetic-test-phone',
        'whatsapp',
        'synthetic-device-123',
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(ctx.whatsappService.isVerified).toHaveBeenCalledWith(
      'synthetic-test-phone',
    );
    expect(ctx.telegramService.isVerified).not.toHaveBeenCalled();
    expect(ctx.usersService.findByPhone).toHaveBeenCalledWith(
      'synthetic-test-phone',
    );
    expect(ctx.userDeviceService.findByClientDeviceId).not.toHaveBeenCalled();
    expect(ctx.userPhonesService.markAsVerified).not.toHaveBeenCalled();
    expect(ctx.jwtService.sign).not.toHaveBeenCalled();
  });

  it('AUTH-011-A: does not mark the phone verified when the device is missing', async () => {
    const ctx = makeService();
    ctx.userDeviceService.findByClientDeviceId.mockResolvedValue(null);

    await expect(
      ctx.service.completeVerification(
        'synthetic-test-phone',
        'whatsapp',
        'synthetic-device-123',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(ctx.userPhonesService.markAsVerified).not.toHaveBeenCalled();
    expect(ctx.jwtService.sign).not.toHaveBeenCalled();
  });

  it('AUTH-011-B: verifies the phone and issues a temporary token for a valid device', async () => {
    const ctx = makeService();
    ctx.userDeviceService.findByClientDeviceId.mockResolvedValue(ctx.device);

    const result = await ctx.service.completeVerification(
      'synthetic-test-phone',
      'whatsapp',
        'synthetic-device-123',
    );

    expect(ctx.userDeviceService.findByClientDeviceId).toHaveBeenCalledWith(
      ctx.user.id,
      'synthetic-device-123',
    );
    expect(ctx.userPhonesService.markAsVerified).toHaveBeenCalledWith(
      ctx.user.id,
      'synthetic-test-phone',
    );
    expect(
      ctx.userDeviceService.findByClientDeviceId.mock.invocationCallOrder[0],
    ).toBeLessThan(
      ctx.userPhonesService.markAsVerified.mock.invocationCallOrder[0],
    );
    expect(ctx.jwtService.sign).toHaveBeenCalledWith(
      {
        sub: ctx.user.id,
        phone: 'synthetic-test-phone',
        purpose: 'registration',
        phoneVerified: true,
      },
      { expiresIn: '30m' },
    );
    expect(result.token).toBe('synthetic-test-jwt');
  });

  it('AUTH-012: completes the profile using a temporary token and issues a final JWT', async () => {
    const ctx = makeService();

    const dto = {
      nickname: 'Test User',
      birthDate: { day: '10', month: '05', year: '1370' },
      marital: 'single',
      province: 'test-province',
      city: 'test-city',
      nationality: 'Iranian',
      employment: 'test-employment',
      education: 'test-education',
      weight: '70',
      height: '175',
      religion: 'test-religion',
      health: 'test-health',
      values_partner: ['value-1'],
      partner_about: 'test-partner-about',
      hobbies_partner: ['hobby-1'],
      aboutme: 'test-about-me',
      values_self: ['value-1'],
      hobbies_self: ['hobby-1'],
    };

    const result = await ctx.service.completeProfile(dto as any, {
      sub: ctx.user.id,
      phone: ctx.user.phone,
      purpose: 'registration',
      phoneVerified: true,
    });

    expect(ctx.usersService.update).toHaveBeenCalledWith(
      ctx.user.id,
      expect.objectContaining({
        isCompleted: true,
        birth_day: '10',
        birth_month: '05',
        birth_year: '1370',
      }),
    );

    expect(ctx.phaseService.learnFromFeedback).toHaveBeenCalledWith(
      ctx.user.id,
      'profile_completed',
    );

    expect(ctx.userPhonesService.markAsActived).toHaveBeenCalledWith(
      ctx.user.id,
      ctx.updatedUser.phone,
    );

    expect(ctx.jwtService.sign).toHaveBeenCalledWith(
      { sub: ctx.updatedUser.id, phone: ctx.updatedUser.phone },
      { expiresIn: '30d' },
    );

    expect(result.token).toBe('synthetic-test-jwt');
    expect(result.user.isCompleted).toBe(true);
  });
});
