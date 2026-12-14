import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { CardTransferProvider } from './wallet/providers/card-transfer.provider';
import { CryptoProvider } from './wallet/providers/crypto.provider';
import { EventType } from '../user-event/type/event-type.enum';

describe('QA-03 PAY-012 — Payment initiation', () => {
  const paymentRepo = {
    create: jest.fn((data: any) => ({ id: 501, ...data })),
    save: jest.fn(async (data: any) => data),
  };
  const events = { log: jest.fn(async () => undefined) };

  it('creates a pending card payment and records its event', async () => {
    const original = process.env.CARD_TRANSFER_NUMBER;
    process.env.CARD_TRANSFER_NUMBER = '1234567812345678';
    try {
      const provider = new CardTransferProvider(paymentRepo as any, events as any);
      const result = await provider.initiate(7001, 'wallet_charge', 100000);
      expect(result.paymentId).toBe(501);
      expect(result.currency).toBe('IRT');
      expect(paymentRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        userId: 7001, amount: 100000, method: 'manual_card', status: 'pending',
      }));
      expect(events.log).toHaveBeenCalledWith(expect.objectContaining({
        userId: 7001, type: EventType.PAYMENT_CREATED,
      }));
    } finally {
      if (original === undefined) delete process.env.CARD_TRANSFER_NUMBER;
      else process.env.CARD_TRANSFER_NUMBER = original;
    }
  });

  it('rejects invalid card amount before persistence', async () => {
    const original = process.env.CARD_TRANSFER_NUMBER;
    process.env.CARD_TRANSFER_NUMBER = '1234567812345678';
    try {
      const provider = new CardTransferProvider(paymentRepo as any, events as any);
      await expect(provider.initiate(7001, 'wallet_charge', 0))
        .rejects.toBeInstanceOf(BadRequestException);
    } finally {
      if (original === undefined) delete process.env.CARD_TRANSFER_NUMBER;
      else process.env.CARD_TRANSFER_NUMBER = original;
    }
  });

  it('fails closed when card destination is not configured', async () => {
    const original = process.env.CARD_TRANSFER_NUMBER;
    process.env.CARD_TRANSFER_NUMBER = '';
    try {
      const provider = new CardTransferProvider(paymentRepo as any, events as any);
      await expect(provider.initiate(7001, 'wallet_charge', 100000))
        .rejects.toBeInstanceOf(ServiceUnavailableException);
    } finally {
      if (original === undefined) delete process.env.CARD_TRANSFER_NUMBER;
      else process.env.CARD_TRANSFER_NUMBER = original;
    }
  });

  it('creates a pending TRC20 payment and records its event', async () => {
    const original = process.env.CRYPTO_WALLET_TRC20;
    process.env.CRYPTO_WALLET_TRC20 = 'T' + '1'.repeat(33);
    try {
      const provider = new CryptoProvider(paymentRepo as any, events as any);
      const result = await provider.initiate(7001, 'wallet_charge', 500);
      expect(result.paymentId).toBe(501);
      expect(result.currency).toBe('USDT');
      expect(result.network).toBe('TRC20');
      expect(paymentRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        userId: 7001, amount: 500, method: 'crypto_usdt', status: 'pending',
      }));
      expect(events.log).toHaveBeenCalledWith(expect.objectContaining({
        userId: 7001, type: EventType.PAYMENT_CREATED,
      }));
    } finally {
      if (original === undefined) delete process.env.CRYPTO_WALLET_TRC20;
      else process.env.CRYPTO_WALLET_TRC20 = original;
    }
  });

  it('rejects invalid crypto amount before persistence', async () => {
    const original = process.env.CRYPTO_WALLET_TRC20;
    process.env.CRYPTO_WALLET_TRC20 = 'T' + '1'.repeat(33);
    try {
      const provider = new CryptoProvider(paymentRepo as any, events as any);
      await expect(provider.initiate(7001, 'wallet_charge', 0))
        .rejects.toBeInstanceOf(BadRequestException);
    } finally {
      if (original === undefined) delete process.env.CRYPTO_WALLET_TRC20;
      else process.env.CRYPTO_WALLET_TRC20 = original;
    }
  });

  it('fails closed when crypto destination is not configured', async () => {
    const original = process.env.CRYPTO_WALLET_TRC20;
    process.env.CRYPTO_WALLET_TRC20 = '';
    try {
      const provider = new CryptoProvider(paymentRepo as any, events as any);
      await expect(provider.initiate(7001, 'wallet_charge', 500))
        .rejects.toBeInstanceOf(ServiceUnavailableException);
    } finally {
      if (original === undefined) delete process.env.CRYPTO_WALLET_TRC20;
      else process.env.CRYPTO_WALLET_TRC20 = original;
    }
  });
});
