import { describe, expect, it, jest } from '@jest/globals';
import { of, throwError } from 'rxjs';
import { CryptoWatcherProcessor } from './crypto-watcher.processor';

function createHarness(options: {
  tx?: Record<string, unknown>;
  existingPayment?: any;
  apiError?: boolean;
} = {}) {
  const previousMock = process.env.CRYPTO_WATCHER_MOCK;
  process.env.CRYPTO_WATCHER_MOCK = 'false';

  const now = Date.now();

  const payment: any = {
    id: 501,
    userId: 9001,
    productCode: 'wallet_charge',
    method: 'crypto_usdt',
    status: 'processing',
    currency: 'USDT',
    amount: 500,
    walletAddress: 'TWalletSynthetic',
    createdAt: new Date(now - 60_000),
  };

  const tx = {
    transaction_id: 'synthetic-tron-tx-501',
    value: '5000000',
    block_timestamp: now,
    to: payment.walletAddress,
    ...(options.tx ?? {}),
  };

  let findOneCall = 0;

  const paymentRepo: any = {
    update: jest.fn(async (..._args: any[]) => ({ affected: 1 })),
    findOne: jest.fn(async (..._args: any[]) => {
      findOneCall += 1;
      if (findOneCall === 1) return payment;
      if (findOneCall === 2) return options.existingPayment ?? null;
      return null;
    }),
  };

  const walletService: any = {
    creditOnce: jest.fn(async (..._args: any[]) => undefined),
  };

  const entitlementService: any = {
    grantFromPayment: jest.fn(async (..._args: any[]) => undefined),
  };

  const httpService: any = {
    get: jest.fn(() =>
      options.apiError
        ? throwError(() => new Error('synthetic TronGrid unavailable'))
        : of({ data: { data: [tx] } }),
    ),
  };

  const processor = new CryptoWatcherProcessor(
    paymentRepo,
    entitlementService,
    walletService,
    httpService,
  );

  return {
    processor,
    payment,
    paymentRepo,
    walletService,
    entitlementService,
    restore: () => {
      if (previousMock === undefined) {
        delete process.env.CRYPTO_WATCHER_MOCK;
      } else {
        process.env.CRYPTO_WATCHER_MOCK = previousMock;
      }
    },
  };
}

async function processPayment(h: ReturnType<typeof createHarness>) {
  await h.processor.process({
    name: 'check-payment',
    data: { paymentId: 501 },
  } as any);
}

describe('QA-03 PAY-013 — Crypto transaction replay and verification', () => {
  it('does not credit a transaction already linked to another payment', async () => {
    const h = createHarness({
      existingPayment: { id: 777, txHash: 'synthetic-tron-tx-501' },
    });

    try {
      await processPayment(h);

      expect(h.walletService.creditOnce).not.toHaveBeenCalled();
      expect(h.entitlementService.grantFromPayment).not.toHaveBeenCalled();
      expect(h.paymentRepo.update).toHaveBeenLastCalledWith(
        { id: 501, status: 'processing' },
        { status: 'pending' },
      );
    } finally {
      h.restore();
    }
  });

  it('does not settle a transfer sent to a different wallet address', async () => {
    const h = createHarness({
      tx: { to: 'TWrongSyntheticAddress' },
    });

    try {
      await processPayment(h);

      expect(h.walletService.creditOnce).not.toHaveBeenCalled();
      expect(h.paymentRepo.update).toHaveBeenLastCalledWith(
        { id: 501, status: 'processing' },
        { status: 'pending' },
      );
    } finally {
      h.restore();
    }
  });

  it('does not settle a transfer timestamped before payment creation', async () => {
    const h = createHarness({
      tx: { block_timestamp: hTimestampBeforePayment() },
    });

    try {
      await processPayment(h);

      expect(h.walletService.creditOnce).not.toHaveBeenCalled();
      expect(h.paymentRepo.update).toHaveBeenLastCalledWith(
        { id: 501, status: 'processing' },
        { status: 'pending' },
      );
    } finally {
      h.restore();
    }
  });

  it('does not settle an underpaid or overpaid transfer automatically', async () => {
    const h = createHarness({
      tx: { value: '4999999' },
    });

    try {
      await processPayment(h);

      expect(h.walletService.creditOnce).not.toHaveBeenCalled();
      expect(h.paymentRepo.update).toHaveBeenLastCalledWith(
        { id: 501, status: 'processing' },
        { status: 'pending' },
      );
    } finally {
      h.restore();
    }
  });

  it('leaves payment retryable when TronGrid is unavailable', async () => {
    const h = createHarness({ apiError: true });

    try {
      await processPayment(h);

      expect(h.walletService.creditOnce).not.toHaveBeenCalled();
      expect(h.entitlementService.grantFromPayment).not.toHaveBeenCalled();
      expect(h.paymentRepo.update).toHaveBeenLastCalledWith(
        { id: 501, status: 'processing' },
        { status: 'pending' },
      );
    } finally {
      h.restore();
    }
  });
});

function hTimestampBeforePayment(): number {
  return Date.now() - 120_000;
}
