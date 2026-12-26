import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { ForbiddenException, HttpException } from '@nestjs/common';
import { AuthRegistrationService } from './auth-registration.service';

describe('AuthRegistrationService account access', () => {
  let service: AuthRegistrationService;
  let usersService: any;
  let whatsappService: any;
  let telegramService: any;

  beforeEach(() => {
    usersService = {
      findByPhone: jest.fn(async () => ({
        id: 42,
        phone: '09120000000',
        status: null,
        isCompleted: false,
      })),
    };

    whatsappService = {
      isVerified: jest.fn(async () => true),
    };

    telegramService = {
      isVerified: jest.fn(async () => false),
    };

    service = new AuthRegistrationService(
      usersService,
      {} as any,
      {} as any,
      {} as any,
      telegramService,
      whatsappService,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['unexpected value', 'unknown'],
  ])(
    'step1 rejects invalid isCompleted=%s for an existing account',
    async (_label, isCompleted) => {
      usersService.findByPhone.mockImplementation(async () => ({
        id: 42,
        status: null,
        isCompleted,
      }));

      await expect(
        service.step1(
          { phone: '09120000000' } as any,
          { headers: {} } as any,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    },
  );

  it('returns HTTP 409 when step1 receives an already completed account', async () => {
    usersService.findByPhone.mockImplementation(async () => ({
      id: 42,
      status: null,
      isCompleted: true,
    }));

    const error = await service.step1(
      { phone: '09120000000' } as any,
      { headers: {} } as any,
    ).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(409);
  });

  it.each([
    ['undefined', undefined],
    ['active', 'active'],
    ['suspended', 'suspended'],
    ['resigned', 'resigned'],
  ])(
    'step1 rejects account status=%s',
    async (_label, status) => {
      usersService.findByPhone.mockImplementation(async () => ({
        id: 42,
        status,
        isCompleted: false,
      }));

      await expect(
        service.step1(
          { phone: '09120000000' } as any,
          { headers: {} } as any,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    },
  );

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['true', true],
    ['unexpected value', 'unknown'],
  ])(
    'completeVerification rejects isCompleted=%s',
    async (_label, isCompleted) => {
      usersService.findByPhone.mockImplementation(async () => ({
        id: 42,
        phone: '09120000000',
        status: null,
        isCompleted,
      }));

      await expect(
        service.completeVerification('09120000000', 'whatsapp', 'device-1'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    },
  );

  it.each([
    ['undefined', undefined],
    ['active', 'active'],
    ['suspended', 'suspended'],
    ['resigned', 'resigned'],
  ])(
    'completeVerification rejects account status=%s',
    async (_label, status) => {
      usersService.findByPhone.mockImplementation(async () => ({
        id: 42,
        phone: '09120000000',
        status,
        isCompleted: false,
      }));

      await expect(
        service.completeVerification('09120000000', 'whatsapp', 'device-1'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    },
  );

  it('does not continue step1 side effects for an invalid account', async () => {
    usersService.findByPhone.mockImplementation(async () => ({
      id: 42,
      status: null,
      isCompleted: null,
    }));

    await expect(
      service.step1(
        { phone: '09120000000' } as any,
        { headers: {} } as any,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(usersService.create).toBeUndefined();
    expect(usersService.update).toBeUndefined();
  });

  it('does not issue a temporary token for an invalid account', async () => {
    usersService.findByPhone.mockImplementation(async () => ({
      id: 42,
      phone: '09120000000',
      status: null,
      isCompleted: null,
    }));

    await expect(
      service.completeVerification('09120000000', 'whatsapp', 'device-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
