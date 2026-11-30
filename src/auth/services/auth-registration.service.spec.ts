import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { AuthRegistrationService } from './auth-registration.service';

const asyncMock = (value: any) =>
  jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue(value);

function makeService() {
  const user = { id: 901, phone: 'synthetic-test-phone', status: 'active' };
  const device = { id: 701, clientDeviceId: 'synthetic-device-123' };
  const updatedUser = {
    ...user,
    nickname: 'Test User',
    isCompleted: true,
  };

  const usersService = {
    findByPhone: asyncMock(user),
    findById: asyncMock(user),
    update: asyncMock(updatedUser),
  };
  const jwtService = {
    sign: jest.fn<(...args: any[]) => string>().mockReturnValue('synthetic-test-jwt'),
  };
  const userPhonesService = {
    markAsVerified: asyncMock(undefined),
    markAsActived: asyncMock(undefined),
  };
  const userDeviceService = {
    findByClientDeviceId: asyncMock(null),
  };
  const telegramService = { isVerified: asyncMock(false) };
  const whatsappService = { isVerified: asyncMock(true) };
  const redis = { del: asyncMock(1) };
  const devicePhoneService = { logEvent: asyncMock(undefined) };
  const userEventService = { log: asyncMock(undefined) };
  const phaseService = { learnFromFeedback: asyncMock(undefined) };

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
    phaseService,
  };
}

describe('AuthRegistrationService acceptance tests', () => {
  it('AUTH-011-A: does not mark the phone verified when the device is missing', async () => {
    const ctx = makeService();
    ctx.userDeviceService.findByClientDeviceId.mockResolvedValue(null);

    await expect(
      ctx.service.completeVerification(
        'synthetic-test-phone',
        'synthetic-device-123',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(ctx.userPhonesService.markAsVerified).not.toHaveBeenCalled();
  });

  it('AUTH-011-B: verifies the phone and issues a temporary token for a valid device', async () => {
    const ctx = makeService();
    ctx.userDeviceService.findByClientDeviceId.mockResolvedValue(ctx.device);

    const result = await ctx.service.completeVerification(
      'synthetic-test-phone',
      'synthetic-device-123',
    );

    expect(ctx.userPhonesService.markAsVerified).toHaveBeenCalledWith(
      ctx.user.id,
      'synthetic-test-phone',
    );
    expect(ctx.jwtService.sign).toHaveBeenCalledWith(
      {
        sub: ctx.user.id,
        phone: 'synthetic-test-phone',
        temporary: true,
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
      temporary: true,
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

  it('AUTH-012-NEGATIVE: rejects a non-temporary token before updating the profile', async () => {
    const ctx = makeService();
    const dto = {
      birthDate: { day: '10', month: '05', year: '1370' },
    };

    await expect(
      ctx.service.completeProfile(dto as any, {
        sub: ctx.user.id,
        phone: ctx.user.phone,
        temporary: false,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(ctx.usersService.update).not.toHaveBeenCalled();
    expect(ctx.jwtService.sign).not.toHaveBeenCalled();
  });
});
