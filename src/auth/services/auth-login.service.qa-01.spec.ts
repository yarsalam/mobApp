import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { HttpException, UnauthorizedException, ForbiddenException } from '@nestjs/common';

jest.mock('bcrypt', () => ({
  compare: jest.fn(async () => true),
}));

import * as bcrypt from 'bcrypt';
import { AuthLoginService } from './auth-login.service';

describe('AuthLoginService account access', () => {
  let service: AuthLoginService;
  let usersService: { findByPhone: jest.Mock<any> };
  let jwtService: { sign: jest.Mock<any> };
  let userEventService: { log: jest.Mock<any> };

  const compareMock = bcrypt.compare as unknown as jest.Mock;

  const activeUser = {
    id: 42,
    phone: '09120000000',
    password: 'hashed-password',
    status: 'active',
    isCompleted: true,
  };

  beforeEach(() => {
    compareMock.mockReset();
    compareMock.mockImplementation(async () => true);

    usersService = {
      findByPhone: jest.fn(async () => ({ ...activeUser })),
    };
    jwtService = {
      sign: jest.fn(() => 'test-jwt-token'),
    };
    userEventService = {
      log: jest.fn(async () => undefined),
    };

    service = new AuthLoginService(
      usersService as any,
      jwtService as any,
      userEventService as any,
    );
  });

  it('issues a token for an active completed account with a valid password', async () => {
    const result = await service.login('09120000000', 'correct-password');

    expect(compareMock).toHaveBeenCalled();
    expect(jwtService.sign).toHaveBeenCalledTimes(1);
    expect(result).toBeDefined();
  });

  it.each([
    ['admin_blocked', true],
    ['suspended', true],
    ['resigned', true],
    ['unknown_status', true],
    [null, true],
    ['active', false],
  ])('does not issue a token for status=%s completed=%s', async (status, completed) => {
    usersService.findByPhone.mockResolvedValueOnce({
      ...activeUser,
      status,
      isCompleted: completed,
    });

    const expectedError =
      status === 'admin_blocked' ? ForbiddenException : UnauthorizedException;

    await expect(
      service.login('09120000000', 'correct-password'),
    ).rejects.toBeInstanceOf(expectedError);

    expect(jwtService.sign).not.toHaveBeenCalled();
  });

  it('checks password before rejecting an inactive account', async () => {
    usersService.findByPhone.mockResolvedValueOnce({
      ...activeUser,
      status: 'suspended',
    });
    compareMock.mockImplementationOnce(async () => false);

    await expect(
      service.login('09120000000', 'wrong-password'),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(compareMock).toHaveBeenCalled();
    expect(jwtService.sign).not.toHaveBeenCalled();
  });

  it('does not issue a token when the user does not exist', async () => {
    usersService.findByPhone.mockResolvedValueOnce(null);

    await expect(
      service.login('09120000000', 'correct-password'),
    ).rejects.toBeInstanceOf(HttpException);

    expect(compareMock).not.toHaveBeenCalled();
    expect(jwtService.sign).not.toHaveBeenCalled();
  });
});
