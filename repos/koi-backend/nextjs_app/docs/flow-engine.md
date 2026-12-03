# Flow engine (scripted chat exercises)

Code: `src/lib/flows/` (engine, store, lines, crisis bridge, rules, definitions) and `src/components/flows/FlowHost.tsx`.
Mounted in the chat view by one JSX line in `src/app/(authenticated)/chat/page.tsx`:

```tsx
<FlowHost companion={preference?.status === 'selected' ? preference.companion : null} />
```

## Public API (`@/lib/flows`)

```ts
registerFlow<D extends FlowData>(def: FlowDef<D>): void
startFlow(id: string): StartResult
  // { ok: true, resumed: boolean }
  // { ok: false, reason: 'crisis' | 'unknown-flow' | 'busy' | 'not-ready' }
cancelAllFlows(reason: string): void      // reason 'crisis' parks resumable flows instead of discarding them
isCrisisOpen(): boolean
onCrisisChange(cb: (open: boolean) => void): () => void   // returns unsubscribe
```

`flowEngine` (the singleton `FlowEngine`) also exposes `answer(value)`, `pauseActive()`, `cancelActive()`,
`offerFlow(id, reason, line?)`, `offerForText(text)`, `dismissOffer(id)`, `getMeta()/updateMeta(meta)`,
`subscribe/getSnapshot` (for `useSyncExternalStore`) and, for the chat bridge only, `openCrisis(fresh?)`,
`markCrisisPathQueued()`, `resolveCrisis()`.

## Definitions

```ts
interface FlowDef<D> {
  id: string; title: string; start: string;
  nodes: Record<string, FlowNode<D>>;
  initialData: () => D;
  completeLine: (data: D) => string;
  hidden?: boolean;            // not in the exercises row (rule-offered only)
  resumable?: boolean;         // pause / crisis park the run instead of discarding it
  keywords?: RegExp[];         // offers (never starts) when the user's own new message matches
  offerLine?: string;
  canOffer?: (ctx: { now: Date; meta: FlowMeta }) => boolean;   // e.g. once per 24 h
  record?: (data: D) => Record<string, unknown> | null;          // encrypted history summary
}
interface FlowNode<D> {
  say: (data: D) => string;                      // KOI's line, from lines.ts
  input: FlowInput | ((data: D) => FlowInput);   // continue | choice | text | scale | links
  validate?: (value, data) => string | null;
  echo?: (value, data) => string;                // how the answer appears as the user's bubble
  reduce?: (data, value) => D;
  next: (data, value) => string | null;          // null completes the flow
}
```

### Example

```ts
import { registerFlow, startFlow } from '@/lib/flows';
import { LINES } from '@/lib/flows/lines';      // add the new sentences to lines.ts first

registerFlow<{ feeling?: number }>({
  id: 'mini-check', title: 'Mini check', start: 'rate', initialData: () => ({}),
  nodes: {
    rate: { say: () => LINES.example.ask, input: { kind: 'scale', min: 0, max: 10 },
            reduce: (d, v) => ({ ...d, feeling: Number(v) }), next: () => null },
  },
  completeLine: d => LINES.example.thanks(d.feeling!),
  record: d => ({ feeling: d.feeling }),
});

const r = startFlow('mini-check');
if (!r.ok && r.reason === 'crisis') { /* show LINES.engine.blockedByCrisis */ }
```

Built-in flows are listed in `src/lib/flows/builtins.ts`; rule-based offers in `src/lib/flows/rules.ts`.

## Reviewed lines

Every fixed KOI sentence is in `src/lib/flows/lines.ts` (review rules at the top of that file). Definitions only
combine those lines with the user's own words.

## Persistence

Same client-side encryption path as check-ins: the existing anonymous secret and cached salt
(`getActiveCryptoContext(uid, { isLinked: false })`), never a new key. Encrypted: the active run, parked runs and
history (`localStorage koi_flows_v1_<uid>`). Plaintext and non-sensitive only: the crisis flag
(`koi_flows_crisis_<uid>`) and timestamps/counters (`koi_flows_meta_<uid>`). If the crypto context is unavailable
(e.g. a linked account on a device without its unlock) flows run in memory and the UI says they will be lost on
reload. A run in progress resumes after a reload.

## Crisis precedence

`CrisisBridge` (`crisisBridge.ts`) observes the shared conversation on every change:

1. An open handoff (persisted `hasUnresolvedHandoff`) or a `risk` event with status ok and HIGH/CRITICAL
   opens the crisis: the active flow stops (resumable flows are parked, not lost), offers disappear and every
   `startFlow` returns `{ ok: false, reason: 'crisis' }`. `onCrisisChange(true)` fires.
2. In the chat view FlowHost shows the existing `CrisisHandoffDialog`. A choice calls
   `session.queueCrisisPath(...)` (sent as `policy_event: crisis_resolved` with the next message) and the state
   becomes `path-queued` (still blocked).
3. Only when that request was actually sent and its turn finished with no handoff and no HIGH/CRITICAL result does
   the bridge call `resolveCrisis()`; `onCrisisChange(false)` fires and flows may start or resume.
4. A new crisis event in the resolving turn re-opens it for a new choice. The flag is persisted, so a reload keeps
   flows blocked.

Tests: `src/__tests__/flow-engine.test.ts`, `src/__tests__/flow-host.test.tsx`.

## Speech

`speak.ts` uses the existing speech client (`createSpeechClient`), which accepts arbitrary text (up to 450
characters per chunk; longer lines are chunked like replies) with the companion's voice (aisha/raza only). Lines are
spoken only when the user taps "Read aloud" under a KOI bubble; nothing plays automatically.
