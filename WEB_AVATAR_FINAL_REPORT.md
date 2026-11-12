# Web / Avatar implementation report

Status: local implementation pass and verification completed; broader requested scope is not 100% complete. Baseline, capability matrix and remaining work are in `WEB_AVATAR_IMPLEMENTATION_TRACKER.md`. Implementation: **23/30 groups (76.7%)**. Local capability verification: **23/30 groups (76.7%)**. Remote/joint production gates exercised in this session: **0/6**. Counts are an explicit conservative checklist, not code coverage.

## Existing progress preserved

Ahmad's October integration already supplied per-UID onboarding, durable completed-turn evidence, explicit conversation completion, Dexie v4 archive/resume, exact encrypted message sync paths, dashboard/reporting, both VRM models, SSE transport, speech/voice and the presentation-only `/avatar-host`. Historical October handoffs that call New Chat or History “disabled” are superseded by integrated source. No rewrite or branch port was necessary.

## Changes in this session

- Safety events take priority over every exercise action in a batch; HIGH/CRITICAL without a handoff also interrupts breathing. Invalid replacement patterns terminate the prior run without issuing a reward.
- Unanswered crisis content remains visible across ordinary event resets; a fresh high-risk event re-arms repeated handoffs. Text chat and background authenticated routes receive the same support surface, without duplicating the avatar scene's dialog.
- Safety state/events are preserved inside the existing encrypted session snapshot. Interrupted streams cannot bypass New Chat/completion protection. Resolution selections survive failure/cancellation and are sent only on the next explicit user send. Disposed sessions clear retained support state.
- Microphone suspension discards an active/late-ready clip; the camera retains its existing suspension behavior. No media is silently submitted for a safety test.
- Returning linked accounts have `/sign-in` and a password unlock form. Existing cached snapshots authenticate the password locally; empty devices require Firebase credential verification. Passwords remain in UID-scoped tab memory, cleared on owner change/sign-out/provider teardown/reload. History/report reads and check-ins can reuse the unlocked context. AES/PBKDF2 code and ciphertext format were not altered.
- The native avatar channel can arrive after model readiness. Readiness retries are bounded, explicit `KOI_BRIDGE_READY` supports later attachment, successful native notification remains once per generation, and disposal clears retries/listeners.
- Ciphertext export includes owned archived conversation snapshots in the same read-only transaction and existing size/count bounds. It remains explicitly non-restorable and unauthenticated as a manifest.
- Check-in due indicator uses opted-in preferences and device time, suppresses today's existing check-in, offers owner/day dismissal and English/Urdu copy, and never calls AI automatically.
- Added pinned lint tooling, repeatable local test/typecheck scripts, guarded contract runner and intercepted browser verifier. JSX apostrophes were escaped to satisfy the new lint configuration without changing displayed copy. Historical exercise/speech source assertions were updated for already-existing callbacks and bounded network/playback timers.

## Verification evidence

Local diagnostics are under `repos/koi-backend/nextjs_app/local-*.log`; machine-readable outputs and screenshots are under `artifacts/zero-credit/` in that application (ignored local artifacts). Speech-browser samples/results are in `dev/avatar-sandbox/.next/verification/increment-6a/`. A portable summary and changed-file list are in `review/fatima-web-avatar-100/` at repository root.

| Check | Actual result | Scope |
|---|---|---|
| `npm run test:local -- --silent --json --outputFile=artifacts/zero-credit/jest.json` | **951/951 tests PASS; 114/114 suites**, 70.139s | Entire Jest suite with sockets disabled; Firebase/AI/media adapters use local doubles as appropriate |
| `npm run typecheck` | PASS | Full application TypeScript |
| `npm run typecheck:avatar` | PASS | Development avatar sandbox TypeScript |
| `npm run lint` / ESLint JSON | **0 errors, 44 warnings** | Existing hook/image warnings are retained and not globally disabled |
| `npm run build` with `NEXT_TELEMETRY_DISABLED=1`, `NODE_OPTIONS=--require=./test/no-network.cjs` | PASS; 24/24 static entries; BUILD_ID `rs1uvqXLRIrgFdvUpMA9n` | Next.js 14.2.35; no external build network or inference |
| `node scripts/verify-local-contracts.cjs` | **14/16 PASS**, aggregate exit 1 | Current v0.5.2 passes; inherited v0.5.0/v0.5.1 frozen manifests fail |
| `node scripts/verify-zero-credit-browser.cjs` | PASS | Real male/female VRM, five emotions at 0.7, late native channel once, mobile/desktop resize, reload, default allowlist, unavailable WebGL; no host external requests/media calls/page errors |
| Same production-browser run | PASS | `/`, `/about`, `/how-it-works`, `/sign-in` mobile rendering without horizontal overflow; external fonts/images intercepted and blocked |
| `KOI_SYNTHETIC_SPEECH=true node scripts/verify-speech.cjs` with installed Chromium executable | PASS | Generated PCM tone and authored cues through actual browser audio and real VRM; no TTS, Rhubarb generation, phonetic accuracy, hosted speech or actual microphone |
| `git diff --check` | PASS | No whitespace errors; Git may print a package.json LF/CRLF notice |

Speech browser measured 85 frames: maximum observed audio-clock/last-avatar-frame difference **18.713 ms**, p95 **17.994 ms**. These are frame-clock observations, not acoustic/phoneme alignment latency. Pause/resume/seek/stop/end, all five expressions, model change, failure cleanup and route exit passed. Cleanup: zero active audio, pending animation frames, observers and live WebGL contexts; zero media calls, external requests or page errors. The sandbox Back button label was corrected to match its actual destination.

An initial full run found the new same-batch button disabled-state issue; targeted tests exposed a stale safety-evidence race after resolution. Both were fixed. The history fixture was strengthened to require resolution before switching, rather than allowing a queued choice to bypass safety. An initial speech-browser attempt hit Chromium `ERR_NETWORK_IO_SUSPENDED`; a retry exposed the stale sandbox Back label; the final complete run passed. None of the failed attempts is presented as a successful test.

The two legacy freeze failures are inherited: their validator and contract paths are unchanged from `c133346`. Neither frozen files nor expected hashes were rewritten. LF normalization was investigated and does not explain all mismatches. The current v0.5.2 validator and all transport, speech, microphone, avatar, recovery and crypto scripts pass.

The contract runner is intentionally nonzero while either legacy freeze check fails. No failure is hidden or converted into PASS. The loopback HTTP chat fixture is allowed only by a loopback guard; Jest and other deterministic scripts disable network sockets entirely. Browser requests outside the local origin are intercepted and aborted, and the local server has an external socket/fetch guard.

## Remaining implementation work

The tracker deliberately records incomplete implementation, separate from prohibited remote testing:

- Recoverable anonymous-to-linked key migration across messages, snapshots, archives, check-ins and pending cloud writes. The old server email-link endpoint plus array re-encryption helper are not a complete lifecycle.
- Cloud history read/reconciliation and genuine new-device recovery; current Firestore write queues are not sufficient.
- Full application Urdu UI (the reminder/subtitles/preferences do not prove full localization).
- Complete grounding/planning and task/go-to action UX against accepted payload/persistence contracts.
- Personalized check-in service contract and full trimodal crisis/media submission adapter.
- Approved restorable backup/import semantics; the current export is a ciphertext copy and preview is not restore.
- Legacy v0.5.0/v0.5.1 contract freeze reconciliation by the contract owner; preserve evidence instead of regenerating expected hashes.

These are not all explained by the no-credit policy. They must remain visible as actual implementation gaps. Hosted chat/speech/crisis acceptance separately remains **BLOCKED BY NO-CLOUD-CREDIT POLICY**, and the Flutter gates require joint verification.

## Boundaries

No Modal CLI, hosted inference/health/warm-up request, paid API, infrastructure provisioning, deployment, merge, push, commit, or original-worktree modification was performed. Dependency downloads are local tool setup, not cloud inference. Tests use synthetic fixtures and no personal conversations. CSE is encryption at rest; inference receives plaintext by the existing approved architecture. No E2EE or production-verification claim is made.

Both local verification servers were stopped. All edits remain uncommitted in this worktree. The exact changed-file inventory is `review/fatima-web-avatar-100/changed-files.txt` (54 paths); machine-readable evidence summary is `review/fatima-web-avatar-100/verification.json`.
