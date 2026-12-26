import { describe, expect, it, jest } from '@jest/globals';
import { AuthController } from './auth.controller';

describe('AuthController logout revocation', () => {
  function setup() {
    const eventLog = jest.fn(async () => undefined);
    const revoke = jest.fn(async () => undefined);
    const decode = jest.fn(() => ({
      exp: Math.floor(Date.now() / 1000) + 600,
    }));
    const response = {
      clearCookie: jest.fn(),
      json: jest.fn((body) => body),
    };
    const request = {
      headers: { authorization: 'Bearer synthetic.logout.jwt' },
    };
    const controller = new AuthController(
      {} as any,
      {} as any,
      { log: eventLog } as any,
      { decode } as any,
      {} as any,
      { revoke } as any,
    );
    return { controller, eventLog, revoke, decode, response, request };
  }

  it('revokes the exact bearer token before logging logout and responding', async () => {
    const ctx = setup();
    const result = await ctx.controller.logout(
      { platform: 'mobile' },
      987654,
      ctx.response as any,
      ctx.request as any,
    );

    expect(ctx.decode).toHaveBeenCalledWith('synthetic.logout.jwt');
    expect(ctx.revoke).toHaveBeenCalledWith(
      'synthetic.logout.jwt',
      expect.any(Number),
    );
    expect(ctx.eventLog).toHaveBeenCalled();
    expect(ctx.revoke.mock.invocationCallOrder[0])
      .toBeLessThan(ctx.eventLog.mock.invocationCallOrder[0]);
    expect(result).toEqual({ message: 'با موفقیت خارج شدید' });
  });

  it('does not report logout success if Redis revocation fails', async () => {
    const ctx = setup();
    ctx.revoke.mockRejectedValue(new Error('synthetic Redis outage'));

    await expect(
      ctx.controller.logout(
        { platform: 'mobile' },
        987654,
        ctx.response as any,
        ctx.request as any,
      ),
    ).rejects.toThrow('synthetic Redis outage');

    expect(ctx.eventLog).not.toHaveBeenCalled();
    expect(ctx.response.json).not.toHaveBeenCalled();
  });

  it('clears the web cookie after successful revocation', async () => {
    const ctx = setup();
    await ctx.controller.logout(
      { platform: 'web' },
      987654,
      ctx.response as any,
      ctx.request as any,
    );
    expect(ctx.response.clearCookie).toHaveBeenCalledWith(
      'auth_token',
      expect.any(Object),
    );
  });
});
