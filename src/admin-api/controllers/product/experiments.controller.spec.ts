import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { of, throwError } from 'rxjs';
import { ExperimentsController } from './experiments.controller';

function createController(options: {
  user?: any;
  features?: Record<string, number>;
  featureError?: boolean;
  providerError?: boolean;
} = {}) {
  const http: any = {
    post: jest.fn(() =>
      options.providerError
        ? throwError(() => new Error('provider unavailable'))
        : of({ data: { variant: 'vip', score: 0.8, all_scores: [] } }),
    ),
  };
  const config: any = {
    get: jest.fn(() => 'http://ai-monetization.test/'),
  };
  const featureService: any = {
    getUserFeatures: jest.fn(async () => {
      if (options.featureError) throw new Error('feature store unavailable');
      return options.features ?? {
        engagement_score: 0.7,
        days_since_signup: 30,
        dismiss_rate: 0.1,
      };
    }),
  };
  const userRepo: any = {
    findOne: jest.fn(async () => Object.prototype.hasOwnProperty.call(options, 'user') ? options.user : { id: 42 }),
  };

  return {
    controller: new ExperimentsController(http, config, featureService, userRepo),
    http,
    featureService,
    userRepo,
  };
}

describe('ExperimentsController — populated and fail-visible experiment contract', () => {
  it('loads the requested user features instead of sending an empty feature object', async () => {
    const h = createController();
    const result = await h.controller.runAB({
      userId: 42,
      variantA: 'vip',
      variantB: 'boost',
    });

    expect(result.variant).toBe('vip');
    expect(h.featureService.getUserFeatures).toHaveBeenCalledWith(42);
    expect(h.http.post).toHaveBeenCalledWith(
      'http://ai-monetization.test/api/predict-promotion',
      {
        user_id: 42,
        features: {
          engagement_score: 0.7,
          days_since_signup: 30,
          dismiss_rate: 0.1,
        },
        candidates: ['vip', 'boost'],
      },
    );
  });

  it('rejects unsupported or duplicate variants before loading features', async () => {
    const h = createController();

    await expect(
      h.controller.runAB({ userId: 42, variantA: 'vip', variantB: 'vip' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      h.controller.runAB({ userId: 42, variantA: 'off1', variantB: 'off2' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(h.featureService.getUserFeatures).not.toHaveBeenCalled();
    expect(h.http.post).not.toHaveBeenCalled();
  });

  it('does not run an experiment for an unknown user', async () => {
    const h = createController({ user: null });

    await expect(
      h.controller.runAB({ userId: 404, variantA: 'vip', variantB: 'boost' }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(h.http.post).not.toHaveBeenCalled();
  });

  it('surfaces missing feature data instead of sending fabricated defaults', async () => {
    const h = createController({ features: {} });

    await expect(
      h.controller.runAB({ userId: 42, variantA: 'vip', variantB: 'boost' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(h.http.post).not.toHaveBeenCalled();
  });

  it('surfaces feature-store failures', async () => {
    const h = createController({ featureError: true });

    await expect(
      h.controller.runAB({ userId: 42, variantA: 'vip', variantB: 'boost' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(h.http.post).not.toHaveBeenCalled();
  });

  it('surfaces provider failures instead of returning null', async () => {
    const h = createController({ providerError: true });

    await expect(
      h.controller.runAB({ userId: 42, variantA: 'vip', variantB: 'boost' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
