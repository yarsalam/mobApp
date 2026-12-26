import { describe, expect, it } from '@jest/globals';
import { TraceContextService } from './trace-context.service';

describe('TraceContextService', () => {
  it('isolates trace IDs across concurrent asynchronous operations', async () => {
    const context = new TraceContextService();

    const run = (traceId: string) =>
      context.run(traceId, async () => {
        await new Promise<void>((resolve) => setTimeout(resolve, 10));
        return context.getTraceId();
      });

    const results = await Promise.all([
      run('trace-request-A'),
      run('trace-request-B'),
      run('trace-request-C'),
    ]);

    expect(results).toEqual([
      'trace-request-A',
      'trace-request-B',
      'trace-request-C',
    ]);
    expect(context.getTraceId()).toBeUndefined();
  });
});
