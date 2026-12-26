import { Global, Module } from '@nestjs/common';
import { TraceContextMiddleware } from './trace-context.middleware';
import { TraceContextService } from './trace-context.service';

@Global()
@Module({
  providers: [TraceContextService, TraceContextMiddleware],
  exports: [TraceContextService, TraceContextMiddleware],
})
export class TraceContextModule {}
