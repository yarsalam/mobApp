import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { AuthController } from './auth.controller';

function makeController(options?: {
  nodeEnv?: string;
  enabled?: string;
}) {
  const authService = {
    simLogin: jest
      .fn<() => Promise<{ id: number; phone: string }>>()
      .mockResolvedValue({ id: 42, phone: '09123456789' }),
  };
  const jwtService = {
    sign: jest.fn().mockReturnValue('staging-only-test-token'),
  };
  const configService = {
    get: jest.fn((key: string) => {
      if (key === 'NODE_ENV') {
        return options && Object.prototype.hasOwnProperty.call(options, 'nodeEnv')
          ? options.nodeEnv
          : 'development';
      }
      if (key === 'ENABLE_SIM_LOGIN') return options?.enabled;
      return undefined;
    }),
  };

  const controller = new AuthController(
    authService as any,
    {} as any,
    {} as any,
    jwtService as any,
    configService as any,
    { revoke: jest.fn() } as any,
  );

  return { controller, authService, jwtService };
}


describe('AuthController completeProfile acceptance', () => {
  function makeCompleteProfileController() {
    const authService = {
      completeProfile: jest.fn<
        (...args: any[]) => Promise<{ user: any; token: string }>
      >(),
    };
    const res = {
      cookie: jest.fn(),
      send: jest.fn().mockImplementation(function (body) { return body; }),
    };

    const controller = new AuthController(
      authService as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { revoke: jest.fn() } as any,
    );

    return { controller, authService, res };
  }

  it('AUTH-016: returns final JWT and sets auth cookie after successful profile completion', async () => {
    const ctx = makeCompleteProfileController();
    const dto = { nickname: 'Synthetic QA User' };
    const temporaryUser = {
      sub: 901,
      phone: 'synthetic-test-phone',
      temporary: true,
    };
    const finalUser = { id: 901, isCompleted: true };
    const finalToken = 'synthetic-final-jwt';

    ctx.authService.completeProfile.mockResolvedValue({
      user: finalUser,
      token: finalToken,
    });

    const result = await ctx.controller.completeProfile(
      dto as any,
      { user: temporaryUser },
      ctx.res as any,
    );

    expect(ctx.authService.completeProfile).toHaveBeenCalledWith(
      dto,
      temporaryUser,
    );
    expect(ctx.res.cookie).toHaveBeenCalledWith(
      'auth_token',
      finalToken,
      expect.any(Object),
    );
    expect(ctx.res.send).toHaveBeenCalledWith({
      message: 'پروفایل با موفقیت کامل شد',
      token: finalToken,
    });
    expect(result).toEqual({
      message: 'پروفایل با موفقیت کامل شد',
      token: finalToken,
    });
  });

  it('AUTH-016-ERROR: does not set cookie or send success when profile completion fails', async () => {
    const ctx = makeCompleteProfileController();
    const failure = new Error('synthetic profile completion failure');

    ctx.authService.completeProfile.mockRejectedValue(failure);

    await expect(
      ctx.controller.completeProfile(
        { nickname: 'Synthetic QA User' } as any,
        {
          user: {
            sub: 901,
            phone: 'synthetic-test-phone',
            temporary: true,
          },
        },
        ctx.res as any,
      ),
    ).rejects.toBe(failure);

    expect(ctx.res.cookie).not.toHaveBeenCalled();
    expect(ctx.res.send).not.toHaveBeenCalled();
  });
});

describe('AuthController sim-login security gate', () => {
  it('is disabled by default in non-production environments', async () => {
    const { controller, authService } = makeController();

    await expect(
      controller.simLogin({ phone: '09123456789' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(authService.simLogin).not.toHaveBeenCalled();
  });

  it('remains unavailable in production even when the opt-in flag is true', async () => {
    const { controller, authService } = makeController({
      nodeEnv: 'production',
      enabled: 'true',
    });

    await expect(
      controller.simLogin({ phone: '09123456789' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(authService.simLogin).not.toHaveBeenCalled();
  });

  it('rejects staging or undefined runtime modes even when the flag is set', async () => {
    for (const nodeEnv of ['staging', undefined]) {
      const { controller, authService } = makeController({
        nodeEnv,
        enabled: 'true',
      });

      await expect(
        controller.simLogin({ phone: '09123456789' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(authService.simLogin).not.toHaveBeenCalled();
    }
  });

  it('rejects invalid phone numbers before creating or looking up a user', async () => {
    const { controller, authService } = makeController({ enabled: 'true' });

    await expect(
      controller.simLogin({ phone: 'not-a-phone' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(authService.simLogin).not.toHaveBeenCalled();
  });

  it('rejects unsupported gender values', async () => {
    const { controller, authService } = makeController({ enabled: 'true' });

    await expect(
      controller.simLogin({ phone: '09123456789', gender: 'admin' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(authService.simLogin).not.toHaveBeenCalled();
  });

  it('issues a synthetic token only with explicit non-production opt-in', async () => {
    const { controller, authService, jwtService } = makeController({
      nodeEnv: 'development',
      enabled: 'true',
    });

    await expect(
      controller.simLogin({ phone: '09123456789', gender: 'women' }),
    ).resolves.toEqual({ token: 'staging-only-test-token' });
    expect(authService.simLogin).toHaveBeenCalledWith('09123456789', 'women');
    expect(jwtService.sign).toHaveBeenCalledWith(
      { sub: 42, phone: '09123456789' },
      { expiresIn: '30d' },
    );
  });
});
