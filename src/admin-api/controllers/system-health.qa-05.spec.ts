import { describe, expect, it, jest } from '@jest/globals';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { AdminApiGuard } from '../guards/api-key.guard';
import { SystemHealthController } from './system-health/system-health.controller';

describe('QA-05 ADM-008 Backend System Health security', () => {
  it('requires AdminApiGuard on the system health controller', () => {
    const guards =
      Reflect.getMetadata(GUARDS_METADATA, SystemHealthController) || [];

    expect(guards).toContain(AdminApiGuard);
  });
});


import { HttpService } from '@nestjs/axios';
import { of, throwError } from 'rxjs';

describe('QA-05 ADM-008 Backend health data availability', () => {
  const metricsPayload = {
    data: {
      system: {
        system: {
          cpu: { average: 20, count: 4, percent_per_core: [20] },
          memory: { total_gb: 16, used_gb: 8, percent: 50 },
          disk: { total_gb: 100, used_gb: 40, percent: 40 },
        },
        app: {
          avg_response_time: 100,
          error_rate: 0,
          is_available: true,
        },
        timestamp: '2026-12-08T15:00:00.000Z',
      },
    },
  };

  function createController(metricsObservable: any, issuesObservable: any) {
    const http = {
      get: jest.fn((url: string) => {
        if (url.endsWith('/metrics/latest')) return metricsObservable;
        if (url.endsWith('/issues')) return issuesObservable;
        throw new Error('unexpected URL');
      }),
    };

    return new SystemHealthController(http as unknown as HttpService);
  }

  it('marks issues available only when a valid issues array is received', async () => {
    const controller = createController(
      of(metricsPayload),
      of({ data: { issues: [] } }),
    );

    await expect(controller.getOverview()).resolves.toMatchObject({
      dataAvailable: true,
      issuesAvailable: true,
      issues: [],
    });
  });

  it('does not interpret an issues endpoint failure as a healthy empty list', async () => {
    const controller = createController(
      of(metricsPayload),
      throwError(() => new Error('issues unavailable')),
    );

    await expect(controller.getOverview()).resolves.toMatchObject({
      dataAvailable: true,
      issuesAvailable: false,
      issues: [],
    });
  });

  it('marks metrics unavailable when the metrics endpoint fails', async () => {
    const controller = createController(
      throwError(() => new Error('metrics unavailable')),
      of({ data: { issues: [] } }),
    );

    await expect(controller.getOverview()).resolves.toMatchObject({
      dataAvailable: false,
      issuesAvailable: true,
      system: null,
    });
  });

  it('marks malformed issues payload as unavailable', async () => {
    const controller = createController(
      of(metricsPayload),
      of({ data: { issues: null } }),
    );

    await expect(controller.getOverview()).resolves.toMatchObject({
      dataAvailable: true,
      issuesAvailable: false,
      issues: [],
    });
  });
});
