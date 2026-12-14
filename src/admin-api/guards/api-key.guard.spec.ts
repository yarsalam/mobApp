import { afterEach, describe, expect, it } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { AdminApiGuard } from './api-key.guard';

describe('AdminApiGuard', () => {
  const previousKey = process.env.INTERNAL_API_KEY;

  afterEach(() => {
    if (previousKey === undefined) {
      delete process.env.INTERNAL_API_KEY;
    } else {
      process.env.INTERNAL_API_KEY = previousKey;
    }
  });

  function execute(header: string | string[] | undefined): boolean {
    const request = {
      headers: {
        'x-api-key': header,
      },
    };

    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as any;

    return new AdminApiGuard().canActivate(context);
  }

  it('accepts the exact configured API key', () => {
    process.env.INTERNAL_API_KEY = 'qa-admin-api-key';
    expect(execute('qa-admin-api-key')).toBe(true);
  });

  it('rejects when both configured key and request header are absent', () => {
    delete process.env.INTERNAL_API_KEY;
    expect(() => execute(undefined)).toThrow(UnauthorizedException);
  });

  it('rejects when the configured key is absent', () => {
    delete process.env.INTERNAL_API_KEY;
    expect(() => execute('qa-admin-api-key')).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a missing or incorrect request header', () => {
    process.env.INTERNAL_API_KEY = 'qa-admin-api-key';

    expect(() => execute(undefined)).toThrow(UnauthorizedException);
    expect(() => execute('wrong-key')).toThrow(UnauthorizedException);
  });

  it('rejects array-valued headers', () => {
    process.env.INTERNAL_API_KEY = 'qa-admin-api-key';
    expect(() => execute(['qa-admin-api-key'])).toThrow(
      UnauthorizedException,
    );
  });
});
