import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { VerificationController } from './verification.controller';

describe('VerificationController', () => {
  const service = {
    getVerificationStatus: jest.fn(async () => ({ verified: false })),
    requestVerification: jest.fn(async () => ({ success: true, verified: false })),
  };
  const controller = new VerificationController(service as any);

  it('derives status ownership from the authenticated JWT subject', async () => {
    await controller.getStatus({ user: { sub: 42 } });
    expect(service.getVerificationStatus).toHaveBeenCalledWith(42);
  });

  it('rejects invalid authenticated identities', async () => {
    await expect(
      controller.getStatus({ user: { sub: 'not-an-id' } }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('requires explicit consent before invoking verification', () => {
    expect(() =>
      controller.requestVerification(
        { user: { sub: 42 } },
        { buffer: Buffer.from('selfie') } as Express.Multer.File,
        'false',
      ),
    ).toThrow(BadRequestException);
    expect(service.requestVerification).not.toHaveBeenCalled();
  });

  it('binds the selfie request to the authenticated user and explicit consent', () => {
    const selfie = { buffer: Buffer.from('selfie') } as Express.Multer.File;
    controller.requestVerification(
      { user: { sub: 42 } },
      selfie,
      'true',
    );
    expect(service.requestVerification).toHaveBeenCalledWith(42, selfie, true);
  });
});
