/**
 * Flow engine public API (see docs/flow-engine.md).
 *   registerFlow(def)        add a scripted flow definition
 *   startFlow(id)            start (or resume a parked run of) a flow; refused while a crisis is open
 *   cancelAllFlows(reason)   stop every active flow ("crisis" parks resumable flows instead of discarding them)
 *   isCrisisOpen()           true from an open handoff / HIGH-CRITICAL risk until crisis_resolved completes
 *   onCrisisChange(cb)       cb(open) on every open/close transition; returns an unsubscribe function
 */
import { FlowEngine } from './engine';
import { encryptedFlowStore } from './store';
import type { FlowDef, FlowData, StartResult } from './types';

export const flowEngine = new FlowEngine(encryptedFlowStore);

export function registerFlow<D extends FlowData>(def: FlowDef<D>): void { flowEngine.registerFlow(def); }
export function startFlow(id: string, init?: Record<string, unknown>): StartResult { return flowEngine.startFlow(id, init); }
export function cancelAllFlows(reason: string): void { flowEngine.cancelAllFlows(reason); }
export function isCrisisOpen(): boolean { return flowEngine.isCrisisOpen(); }
export function onCrisisChange(cb: (open: boolean) => void): () => void { return flowEngine.onCrisisChange(cb); }

export { FlowEngine } from './engine';
export type { FlowStore } from './engine';
export * from './types';
