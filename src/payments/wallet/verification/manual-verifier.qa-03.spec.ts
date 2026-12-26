import { BadRequestException } from '@nestjs/common';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { ManualVerifierService } from './manual-verifier.service';

describe('QA-03 PAY-014 — Manual payment confirmation and recovery', () => {
  let service: ManualVerifierService;
  let paymentRepo: {
    update: jest.Mock;
    findOne: jest.Mock;
  };
  let walletService: {
    creditOnce: jest.Mock;
  };
  let userEventService: {
    log: jest.Mock;
  };

  const payment = {
    id: 501,
    userId: 9001,
    amount: 250000,
    method: 'manual_card',
    status: 'processing',
    metadata: { source: 'qa-synthetic' },
  };

  beforeEach(() => {
    paymentRepo = {
      update: jest.fn(async (..._args: any[]) => ({ affected: 1 })),
      findOne: jest.fn(async (..._args: any[]) => payment),
    };
    walletService = {
      creditOnce: jest.fn(async (..._args: any[]) => undefined),
    };
    userEventService = {
      log: jest.fn(async (..._args: any[]) => undefined),
    };

    service = new ManualVerifierService(
      paymentRepo as any,
      walletService as any,
      userEventService as any,
    );
  });

  it('claims a pending payment, credits wallet once and settles it as paid', async () => {

    await expect(service.confirm(501, 'synthetic approval')).resolves.toBeUndefined();

    expect(paymentRepo.update).toHaveBeenNthCalledWith(
      1,
      { id: 501, status: 'pending', method: 'manual_card' },
      { status: 'processing' },
    );

    expect(walletService.creditOnce).toHaveBeenCalledWith(
      9001,
      250000,
      'payment:501',
      'payment:501:wallet-credit',
    );

    expect(userEventService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 9001,
        idempotencyKey: 'payment:501:confirmed',
      }),
    );

    expect(paymentRepo.update).toHaveBeenLastCalledWith(
      { id: 501, status: 'processing' },
      expect.objectContaining({
        status: 'paid',
        metadata: expect.objectContaining({
          confirmedBy: 'admin',
          adminNote: 'synthetic approval',
        }),
      }),
    );
  });

  it('restores processing payment to pending when wallet credit fails', async () => {
    walletService.creditOnce.mockImplementationOnce(async () => {
      throw new Error('synthetic wallet failure');
    });

    await expect(service.confirm(501)).rejects.toThrow(
      'synthetic wallet failure',
    );

    expect(paymentRepo.update).toHaveBeenLastCalledWith(
      { id: 501, status: 'processing' },
      { status: 'pending' },
    );
    expect(userEventService.log).not.toHaveBeenCalled();
  });

  it('does not credit again when payment is no longer pending', async () => {
    paymentRepo.update.mockImplementationOnce(async () => ({ affected: 0 }));
    paymentRepo.findOne.mockImplementationOnce(async () => ({
      ...payment,
      status: 'paid',
    }));

    await expect(service.confirm(501)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(walletService.creditOnce).not.toHaveBeenCalled();
    expect(userEventService.log).not.toHaveBeenCalled();
  });

  it('releases stale processing claims back to pending', async () => {
    paymentRepo.update.mockImplementationOnce(async () => ({ affected: 2 }));

    await expect(
      service.recoverStaleManualClaims(),
    ).resolves.toBeUndefined();

    expect(paymentRepo.update).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'manual_card',
        status: 'processing',
        updatedAt: expect.anything(),
      }),
      { status: 'pending' },
    );
  });
});
