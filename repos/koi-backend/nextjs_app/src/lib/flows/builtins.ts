import { flowEngine } from './index';
import type { FlowDef } from './types';
import { referralFlow } from './defs/referral';
import { ladderFlow } from './defs/ladder';
import { cbtFlow } from './defs/cbt';

/** Every built-in flow. Add a definition here to make it available in the chat exercises row. */
export const BUILT_IN_FLOWS: FlowDef<any>[] = [referralFlow, ladderFlow, cbtFlow];

let registered = false;
export function registerBuiltInFlows(): void {
  if (registered) return;
  registered = true;
  for (const def of BUILT_IN_FLOWS) flowEngine.registerFlow(def);
}
