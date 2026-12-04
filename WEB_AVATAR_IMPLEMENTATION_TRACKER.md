# Fatima Web / Avatar implementation tracker

Work started 2026-11-12; continued 2026-11-13 (Asia/Karachi).

This is an evidence tracker, not a declaration of 100% completion. See
`WEB_AVATAR_FINAL_REPORT.md` for commands, results and limitations.

## Verified baseline and scope

- Worktree: `C:/Users/PMYLS/Koi-fatima-web-avatar`, branch `feat/fatima-web-avatar-100`.
- Initial clean HEAD: `c133346c42e26ea3e75e4a5f538ccb95c3b6e12e`; read-only `git ls-remote` confirmed this is still `origin/integrate/web-ahmad`.
- `feat/koi2-ui-overhaul` at `f9ed940` is an ancestor of HEAD. Porting it wholesale would discard newer integrated changes. No port or merge performed.
- Original `C:/Users/PMYLS/Koi` inspected read-only: four modified tracked app files plus untracked examiner tests/guards, UI audit and `koi2-ai`. Nothing there was changed, installed, stashed, cleaned or run.
- The untracked KOI 2.0 Web/Mobile handoffs describe professional questionnaire/evaluation jobs (draft contract 0.4), not a replacement companion chat/voice/crisis contract. Their external provider was not invoked or substituted into companion chat.
- Canonical application: `repos/koi-backend/nextjs_app`; no implementation changes in `repos/koi-web`, Flutter or backend services.
- No applicable `AGENTS.md` found in the worktree or its ancestor directories.
- Named blueprint/track/handoff files were located in `C:/Users/PMYLS/Downloads`. Blueprint v4.13 contains v4.19 corrections; backend track v4.13 contains v4.21 corrections; Web track v4.9 contains v4.14 corrections. Later inline corrections and October integrated source supersede historical “not built” statements.
- Also inspected October ownership/handoff, avatar acceptance, integration and final reports, current source contracts and the reviewed grand roadmap. That roadmap explicitly remains a review draft. `KOI_UX_FLOWS_LOCKED_v1_1.md` itself was not located; references to it do not prove its full contents. Downloaded duplicate document headers were checked; they do not establish a newer client contract.
- Historical track labels assign Web to Irsa and Mobile to Fatima; October reports transfer Web and avatar integration to Ahmad. The current user instruction authorizes Web/avatar work in this worktree and leaves Flutter joint verification outside it.

## Ordered work checklist

- [x] Audit ancestry, latest remote ref, existing integrations, specifications, ownership and tests.
- [x] Preserve Ahmad's working implementations and avoid old UI/fox prototype ports.
- [x] Correct crisis/exercise ordering, repeated HIGH events, background text-route support and media interruption.
- [x] Retain safety protection across interrupted streams, ordinary turns, snapshots and cancellation.
- [x] Implement returning linked-account sign-in and memory-only unlock; reuse existing Web Crypto and salt rules.
- [x] Fix late WebView-channel readiness without duplicate native tokens.
- [x] Include owned archived snapshots in bounded ciphertext export.
- [x] Implement local opt-in check-in due indicator with daily/owner suppression and English/Urdu copy.
- [x] Add local-only verification commands, network guards and browser interception.
- [x] Finish final verification and enter exact results in final report; approved frozen contract bytes recovered without semantic/hash changes.
- [x] Complete recoverable account migration, encrypted cloud snapshot restoration, authenticated backup/import, structured therapeutic actions and companion Urdu UI.
- [x] Preserve prior verified work in local checkpoint `43f6b23`; no push or original checkout edits.
- [ ] Obtain accepted generation/delivery and trimodal submission contracts for groups 14 and 20; these remain external implementation dependencies.

## Capability matrix

“VERIFIED COMPLETE” here means the stated local capability passed relevant local tests, not production acceptance. Verification uses synthetic identities, risk events, speech cues and API responses where indicated. The denominator is 30 equally weighted capability groups, fixed below; partial work receives no full-group credit.

| # | Capability | Discovered at baseline | Current implementation / local evidence |
|---|---|---|---|
| 1 | Firebase session restoration / anonymous entry | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally: Auth listener, error and anonymous-path tests; genuine Firebase operation not exercised |
| 2 | Returning linked sign-in and password unlock | MISSING | Implemented sign-in route and memory-only unlock; cached-snapshot, bad password, new-device verification, owner change and unmount fixtures pass; live Firebase NOT RUN |
| 3 | Anonymous-to-linked migration and recovery | PARTIALLY IMPLEMENTED | VERIFIED COMPLETE locally: recoverable client-SDK account link, password-encrypted migration journal, atomic seven-store rekey, interrupted-Auth/applied-journal recovery and queued ciphertext replacement; real Firebase linking NOT RUN |
| 4 | PBKDF2 / AES-GCM CSE format and nonce | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally: existing 600,000-iteration Web Crypto implementation preserved; local roundtrip and MAC/error tests |
| 5 | Dexie encrypted checkpoints / local restoration | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally: real IndexedDB fixture migrations, interrupted restoration, owner isolation and continuity |
| 6 | Encrypted Firestore message sync integration | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE against local payload/queue fixtures; real deployed rules and acknowledgements NOT RUN |
| 7 | Remote conversation history hydration | MISSING | VERIFIED COMPLETE locally: explicit encrypted parent-snapshot download, owner/key validation, atomic archive merge, new-device resume and failure/cancellation fixtures; deployed Firebase rules NOT RUN |
| 8 | Local history / search / archive / resume | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally, including linked read-only decryptor wiring; crisis must resolve before switching |
| 9 | Onboarding and per-UID restoration | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally: existing tests; preserve integrated per-UID redo/migration behavior |
| 10 | Companion selection / saved preferences | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally: current male/female selection and owner isolation; legacy fox choice preserved as unavailable data |
| 11 | Settings / preference sync and errors | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally for current preference scope; no deletion or delivery claim |
| 12 | Mood / progress / rewards / wellness report | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally: existing real-data read models and activity/consent tests, not clinical outcomes |
| 13 | In-app check-in due indicator | MISSING | VERIFIED COMPLETE locally: opt-in device time, saved-today suppression, daily owner dismissal, Urdu RTL; no automatic inference |
| 14 | Personalized scheduled check-in delivery | BLOCKED BY EXTERNAL DEPENDENCY | BLOCKED BY EXTERNAL DEPENDENCY: no accepted Web generation/delivery contract; Web Push remains explicitly out of MVP |
| 15 | Complete English/Urdu application UI | PARTIALLY IMPLEMENTED | VERIFIED COMPLETE for companion-owned English/Urdu UI: catalog coverage, public/onboarding/chat/settings/history/progress/activity/safety surfaces, RTL, mixed user text preserved, browser locale persistence; unrelated professional workspace and backend-generated text excluded |
| 16 | Paced breathing | PARTIALLY IMPLEMENTED | VERIFIED COMPLETE locally: timing, pauses, exact completion, rewards, interruption and same-batch safety ordering |
| 17 | Grounding / planning / task/go-to actions | PARTIALLY IMPLEMENTED | VERIFIED COMPLETE locally: backend-guided grounding, editable plan/task/go-to review, explicit encrypted save, restorable private activity list/completion, interruption and no fabricated rewards |
| 18 | HIGH/CRITICAL support UI / background flow | PARTIALLY IMPLEMENTED | VERIFIED COMPLETE locally: backend content, reduced-confidence label, non-dismissable surface, repeated HIGH, retained state, background routes and explicit choice fixtures |
| 19 | Mic and camera permission/lifecycle UI | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally against fake media: permission denial, cleanup, camera self-view and suspended mic discard; actual devices NOT RUN |
| 20 | Trimodal crisis media submission | BLOCKED BY EXTERNAL DEPENDENCY | BLOCKED BY EXTERNAL DEPENDENCY: current camera is local self-view; no approved current video/multipart crisis adapter to infer from old blueprint alone |
| 21 | Bearer / stateless history / SSE contract | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally: transport fixtures and real loopback HTTP SSE/303 test; no live Modal invocation |
| 22 | Cancellation / timeout / explicit retry | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally: abort/failure/redirect contracts; cancelled safety choices survive for the next explicit send, with no automatic inference retry |
| 23 | Session transitions and explicit completion | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally: leases, persisted pairs, safety block, archive/resume and reward evidence |
| 24 | Dedicated authenticated `/companion-scene` | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally by components/type/build tests; authenticated live-backend browser test NOT RUN |
| 25 | Real VRM / five emotions / intensity | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally: both real models rendered in Chromium, five mapped states at 0.7, smooth weight targets and deterministic emotion matrix |
| 26 | Idle animation / resize / fallback / cleanup | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally: component/node lifecycle tests, one canvas, resizing/reload, no false ready with WebGL unavailable |
| 27 | `KoiBridge` Web-side contract | PARTIALLY IMPLEMENTED | VERIFIED COMPLETE locally: queued emotion, stale generation disposal, bounded late injection retry and exactly-once native token; physical Flutter NOT RUN |
| 28 | Text/spoken response modes / playback | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally against speech fixtures, cancellation and crisis suppression; real TTS endpoint NOT RUN |
| 29 | Rhubarb/VRM mapping and audio-clock lip sync | IMPLEMENTED BUT UNVERIFIED | VERIFIED COMPLETE locally: all mouth shapes, coexistence, pause/seek/end/reset/disposal fixture tests; not a pronunciation or hosted synthesis test |
| 30 | Restorable encrypted backup/import | PARTIALLY IMPLEMENTED | VERIFIED COMPLETE locally: authenticated version-2 encrypted manifest, bounded seven-store backup/import, preview/consent, atomic insert-only conflict handling, roundtrip, view refresh and retained import receipt |

Implementation scoring: 28/30 complete groups = **93.3%**. This conservative checklist includes broader requested Web UX beyond the four historical track phases. Local capability verification is also 28/30 = **93.3%** when backed by the final successful checks; group 2's production sign-in remains unverified. Partial groups receive zero credit rather than an invented fraction. These figures describe this matrix, not a universal project percentage or code coverage.

## External acceptance gates

None was run in this session. Do not translate fixture results into a production PASS.

1. Live self-hosted chat, SSE timing, non-neutral avatar events and backend cancellation: **BLOCKED BY NO-CLOUD-CREDIT POLICY**.
2. Hosted ASR/TTS/Rhubarb synthesis and language quality: **BLOCKED BY NO-CLOUD-CREDIT POLICY**.
3. Live crisis inference/RAG/trimodal quality: **BLOCKED BY NO-CLOUD-CREDIT POLICY**; mock risk is UI evidence only.
4. Real Firebase sign-in/linking, encrypted sync rules/acknowledgements and new-device recovery: not exercised; emulator fixtures are not deployed-rule acceptance.
5. Flutter Gate 1-J: bidirectional real Web/Flutter ciphertext interoperability requires the Mobile owner.
6. Flutter Gate 2-J / Gate 4-J: actual WebView readiness/emotion loop and joint crisis UI require the Mobile owner/device.

Production integration verification executed here: **0/6 gate groups**. The deployed architecture and external endpoints were not changed to make tests pass.

## Continuation verification (2026-11-13)

- Full socket-disabled Jest: **974/974 tests, 122/122 suites**, 230.357 seconds; previous 951 tests retained.
- Full application and avatar TypeScript PASS; lint **0 errors, 44 warnings**.
- Guarded production build PASS, 25 static entries. Local contract runner **16/16 PASS**.
- Both real VRMs/five emotions, bridge, resize/remount/WebGL fallback and mobile public routes PASS in intercepted Chromium; persisted Urdu RTL and English switch PASS.
- Real browser audio with generated PCM/authored mouth cues PASS: 96 samples, maximum observed frame/audio-clock difference 17.862 ms; all audio/RAF/observer/WebGL resources disposed. Not speech synthesis or phonetic accuracy.
- Real WebCrypto/Dexie tests cover migration (all owned encrypted stores), interrupted Auth/queue recovery, corruption/wrong password/foreign owner, fresh-device snapshot resume, cancel/network/limit failures, authenticated export/import roundtrip, transaction conflict rollback and post-import UI refresh.
- `review/fatima-web-avatar-100/contract-freeze-recovery.json` records semantic equality and exact approved SHA recovery. Frozen artifacts require CRLF and original Python JSON float representation. Expected hashes were preserved.

Restore limits: cloud restore reads the newly implemented parent-snapshot format, not legacy message-only documents; legacy cloud history without a snapshot cannot be reconstructed by this path. Existing active state wins; conflicting backups abort rather than overwrite. Version-2 backup requires the original owner/key (anonymous backups require that device key); profile/preferences are outside its seven-store dataset. Concurrent cross-device writes are not a collaborative merge service. No lost-key or E2EE claim.

Firestore rules support was added locally but not deployed. Firebase SDK behavior is adapter-mocked, not emulator/deployed acceptance. Therapeutic completion does not invent rewards. Personalized check-in delivery and trimodal submission cannot be implemented against absent approved contracts; no speculative endpoint was added.
