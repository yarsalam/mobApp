import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { TraceContextService } from './trace-context.service';

@Injectable()
export class TraceContextMiddleware implements NestMiddleware {
  constructor(private readonly traceContext: TraceContextService) {}

  use(_req: Request, _res: Response, next: NextFunction): void {
    const incoming = _req.headers['x-trace-id'];
    const traceId =
      typeof incoming === 'string' &&
      /^[A-Za-z0-9._:-]{1,100}$/.test(incoming)
        ? incoming
        : randomUUID();

    this.traceContext.run(traceId, next);
  }
}
