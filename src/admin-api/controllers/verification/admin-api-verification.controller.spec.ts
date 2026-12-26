import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AdminApiVerificationController } from './admin-api-verification.controller';

describe('AdminApiVerificationController', () => {
  let controller: AdminApiVerificationController;
  const service = {
    getVerificationStatus: jest.fn(async () => ({ verified: false })),
    hasConsent: jest.fn(async () => true),
    requestVerification: jest.fn(async () => ({ success: true, verified: false })),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service.hasConsent.mockResolvedValue(true);
    service.requestVerification.mockResolvedValue({ success: true, verified: false });
    controller = new AdminApiVerificationController(service as any);
  });

  it('requires a verified Admin actor before re-verification', async () => {
    await expect(
      controller.reVerify(
        12,
        { selfie: [{ buffer: Buffer.from('selfie') }] } as any,
        {} as any,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(service.hasConsent).not.toHaveBeenCalled();
  });

  it('requires previously recorded user consent', async () => {
    service.hasConsent.mockResolvedValue(false);
    await expect(
      controller.reVerify(
        12,
        { selfie: [{ buffer: Buffer.from('selfie') }] } as any,
        { adminActorId: 7 } as any,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(service.requestVerification).not.toHaveBeenCalled();
  });

  it('rejects missing selfie uploads', async () => {
    await expect(
      controller.reVerify(12, {} as any, { adminActorId: 7 } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(service.requestVerification).not.toHaveBeenCalled();
  });

  it('records an Admin-attributed recheck only after consent validation', async () => {
    const selfie = { buffer: Buffer.from('selfie') } as Express.Multer.File;
    await controller.reVerify(
      12,
      { selfie: [selfie] },
      { adminActorId: 7 } as any,
    );

    expect(service.hasConsent).toHaveBeenCalledWith(12);
    expect(service.requestVerification).toHaveBeenCalledWith(
      12,
      selfie,
      true,
      'admin',
      7,
    );
  });
});
