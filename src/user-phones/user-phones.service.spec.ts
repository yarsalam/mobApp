import { BadRequestException } from '@nestjs/common';
import { UserPhonesService } from './user-phones.service';
import { describe, expect, it, jest } from '@jest/globals';

describe('UserPhonesService.verifyCode ownership', () => {
  it('rejects a phone number that belongs to another user', async () => {
    const userPhonesRepo = {
      findOne: jest.fn<() => Promise<any>>().mockResolvedValue(null),
      save: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    };

    const service = new UserPhonesService(
      userPhonesRepo as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect(
      service.verifyCode(10, {
        phone: '09123456789',
        code: '123456',
        channel: 'telegram',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(userPhonesRepo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          phone: '09123456789',
          user: { id: 10 },
        }),
      }),
    );
  });
});
