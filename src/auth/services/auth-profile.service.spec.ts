import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { AuthProfileService } from './auth-profile.service';

describe('AuthProfileService getProfile security', () => {
  function makeService(user: any) {
    const usersService = {
      findById: jest.fn<(id: number) => Promise<any>>().mockResolvedValue(user),
    };

    const service = new AuthProfileService(
      usersService as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    return { service, usersService };
  }

  it('does not expose password and preserves profile fields and images', async () => {
    const user = {
      id: 901,
      nickname: 'Synthetic QA User',
      isCompleted: true,
      password: 'synthetic-hash-not-for-output',
      userImages: [{ id: 12, imageUrl: 'synthetic-image-reference' }],
    };

    const { service, usersService } = makeService(user);

    const result = await service.getProfile({ sub: '901' });

    expect(usersService.findById).toHaveBeenCalledWith(901);
    expect(result).toEqual({
      id: 901,
      nickname: 'Synthetic QA User',
      isCompleted: true,
      userImages: [{ id: 12, imageUrl: 'synthetic-image-reference' }],
    });
    expect(result).not.toHaveProperty('password');

    // The entity returned by the repository must not be mutated.
    expect(user).toHaveProperty('password');
  });

  it('preserves null when the user does not exist', async () => {
    const { service } = makeService(null);

    await expect(service.getProfile({ sub: 901 })).resolves.toBeNull();
  });

  it('rejects a missing or invalid user id', async () => {
    const { service, usersService } = makeService(null);

    await expect(service.getProfile({ sub: 'invalid' }))
      .rejects.toBeInstanceOf(UnauthorizedException);

    expect(usersService.findById).not.toHaveBeenCalled();
  });
});
