import { createHandler, scheduled } from './http.ts';
import type { Env } from './env.ts';
export default { fetch:createHandler(), async scheduled(_controller:ScheduledController,env:Env,ctx:ExecutionContext){ctx.waitUntil(scheduled(env));} } satisfies ExportedHandler<Env>;
