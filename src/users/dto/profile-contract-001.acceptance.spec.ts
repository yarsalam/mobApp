import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from '@jest/globals';
import { CreateUserDto } from './create-user.dto';

describe('PROFILE-CONTRACT-001: CreateUserDto validation', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    transform: true,
    forbidNonWhitelisted: true,
  });

  const metadata = {
    type: 'body' as const,
    metatype: CreateUserDto,
    data: undefined,
  };

  it('accepts a valid create-user payload', async () => {
    const payload = {
      phone: '09120000000',
      gender: 'female',
    };

    await expect(
      pipe.transform(payload, metadata),
    ).resolves.toMatchObject(payload);
  });

  it('rejects an unknown property', async () => {
    const payload = {
      acquisitionSource: 'acceptance-test',
      unexpectedProfileField: 'must-be-rejected',
    };

    await expect(
      pipe.transform(payload, metadata),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
