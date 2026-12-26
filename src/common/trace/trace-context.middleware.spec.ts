import { describe, expect, it, jest } from '@jest/globals';
import { TraceContextMiddleware } from './trace-context.middleware';
import { TraceContextService } from './trace-context.service';

describe('TraceContextMiddleware', () => {
  it('preserves a valid incoming trace ID', () => {
    const context = new TraceContextService();
    const middleware = new TraceContextMiddleware(context);
    const next = jest.fn();
    let capturedTraceId: string | undefined;

    middleware.use(
      { headers: { 'x-trace-id': 'client-trace-42' } } as any,
      {} as any,
      () => {
        capturedTraceId = context.getTraceId();
        next();
      },
    );

    expect(next).toHaveBeenCalledTimes(1);
    expect(capturedTraceId).toBe('client-trace-42');
    expect(context.getTraceId()).toBeUndefined();
  });

  it('replaces an invalid incoming trace ID with a UUID', () => {
    const context = new TraceContextService();
    const middleware = new TraceContextMiddleware(context);
    const next = jest.fn();
    let capturedTraceId: string | undefined;

    middleware.use(
      { headers: { 'x-trace-id': 'invalid trace id with spaces' } } as any,
      {} as any,
      () => {
        capturedTraceId = context.getTraceId();
        next();
      },
    );

    expect(next).toHaveBeenCalledTimes(1);
    expect(capturedTraceId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it('replaces an incoming trace ID longer than 100 characters', () => {
    const context = new TraceContextService();
    const middleware = new TraceContextMiddleware(context);
    let capturedTraceId: string | undefined;

    middleware.use(
      { headers: { 'x-trace-id': 'a'.repeat(101) } } as any,
      {} as any,
      () => {
        capturedTraceId = context.getTraceId();
      },
    );

    expect(capturedTraceId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });
});
