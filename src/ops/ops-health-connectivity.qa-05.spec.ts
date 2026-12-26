import { describe, expect, it, jest, afterEach } from '@jest/globals';
import { OpsHealthService } from './ops.health.service';

describe('QA-05 ADM-010 Redis / Qdrant connectivity', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function makeService(redis: any) {
    return new OpsHealthService(
      { query: jest.fn() } as any,
      redis,
      {} as any,
      {} as any,
      {} as any,
    );
  }

  it('reports Redis healthy only when ping returns PONG', async () => {
    const service = makeService({
      ping: jest.fn<() => Promise<string>>().mockResolvedValue('PONG'),
    });

    await expect(service.checkRedis()).resolves.toMatchObject({
      status: 'healthy',
      latencyMs: expect.any(Number),
    });
  });

  it('reports Redis down for an unexpected ping response', async () => {
    const service = makeService({
      ping: jest.fn<() => Promise<string>>().mockResolvedValue('NOT_PONG'),
    });

    await expect(service.checkRedis()).resolves.toMatchObject({
      status: 'down',
      error: expect.stringContaining('unexpected response'),
    });
  });

  it('reports Redis down when ping rejects', async () => {
    const service = makeService({
      ping: jest.fn<() => Promise<string>>().mockRejectedValue(new Error('redis unavailable')),
    });

    await expect(service.checkRedis()).resolves.toMatchObject({
      status: 'down',
      error: 'redis unavailable',
    });
  });

  it('performs Qdrant upsert, search and delete using the temporary point', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
    } as Response);

    const service = makeService({ ping: jest.fn() });

    await expect(service.checkQdrant()).resolves.toMatchObject({
      status: 'healthy',
      detail: {
        collection: 'user_vectors',
        roundTrip: 'upsert+search+delete',
      },
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0][0]).toContain('/collections/user_vectors/points');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT');
    expect(fetchMock.mock.calls[1][0]).toContain('/points/search');
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST');
    expect(fetchMock.mock.calls[2][0]).toContain('/points/delete');
    expect(fetchMock.mock.calls[2][1]?.method).toBe('POST');

    const upsertBody = JSON.parse(fetchMock.mock.calls[0][1]?.body as string);
    expect(upsertBody.points[0].id).toBe(999999999);
    expect(upsertBody.points[0].payload._ops_test).toBe(true);
  });

  it('reports Qdrant down when upsert fails', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 503,
    } as Response);

    const service = makeService({ ping: jest.fn() });

    await expect(service.checkQdrant()).resolves.toMatchObject({
      status: 'down',
      error: 'upsert HTTP 503',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports Qdrant down when search fails', async () => {
    jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: true, status: 200 } as Response)
      .mockResolvedValueOnce({ ok: false, status: 500 } as Response);

    const service = makeService({ ping: jest.fn() });

    await expect(service.checkQdrant()).resolves.toMatchObject({
      status: 'down',
      error: 'search HTTP 500',
    });
  });

  it('reports Qdrant down when cleanup returns an unsuccessful HTTP status', async () => {
    jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: true, status: 200 } as Response)
      .mockResolvedValueOnce({ ok: true, status: 200 } as Response)
      .mockResolvedValueOnce({ ok: false, status: 500 } as Response);

    const service = makeService({ ping: jest.fn() });

    await expect(service.checkQdrant()).resolves.toMatchObject({
      status: 'down',
      error: 'delete HTTP 500',
    });
  });
});
