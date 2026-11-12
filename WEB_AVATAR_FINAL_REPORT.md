# Web / Avatar implementation report

Updated 2026-11-13. Implementation **28/30 groups (93.3%)**; local capability verification **28/30 (93.3%)**; production integration gates executed **0/6**. The fixed equally weighted matrix is in `WEB_AVATAR_IMPLEMENTATION_TRACKER.md`. These percentages are checklist completion, not code coverage or production acceptance.

## Progress preserved and completed

Previous verified work was reviewed for accidental files/secrets and saved in local checkpoint **43f6b23**. Ahmad's integrated onboarding, chat/SSE, encrypted persistence, history, progress, VRMs and voice architecture were preserved. Previous safety dialogs/order, account unlock, bridge race handling, archived exports and check-in reminders remain covered.

This continuation completed:

- Client-SDK anonymous account linking with password-encrypted recovery journal, owner checks, preflight decryption, atomic seven-store rekey and stale cloud-queue replacement. Prepared/applied phases recover after interruption. Passwords remain in the existing memory-only vault; no legacy server password-link call.
- Explicit encrypted cloud parent-snapshot restoration using real Firebase integration code, bounded reads, owner/key validation and atomic archive merge. Existing active conversations remain active; restored history resumes without inference. Network, cancellation, wrong-key, corrupt-data and owner-change failures have local coverage.
- Version-2 authenticated encrypted backup manifest, bounded seven-store dataset, consent preview, atomic insert-only import, duplicates/conflict handling and actual encryption/IndexedDB roundtrip. View refresh cancels old media and retains the import receipt. Legacy ciphertext copies/draft previews retain their limited original semantics.
- Backend-guided grounding, editable plan/task/go-to review, explicit encrypted save and restorable private activity completion. Safety/navigation interruption is covered; no fabricated reward receipts.
- Companion-owned English/Urdu public welcome/help, sign-in, onboarding, chat/avatar controls, settings, history, progress, activities, imports and safety UI. Persisted RTL, English switching and mixed-language user text are covered. User/backend content remains unchanged. Unrelated professional workspaces are outside this scope.
- Both inherited freeze failures traced to byte serialization. Eight artifacts restored to exact approved digests with original CRLF/Python JSON representation. Semantics and expected hashes are unchanged; proof: `review/fatima-web-avatar-100/contract-freeze-recovery.json`.

## Actual verification

| Check | Actual result / scope |
|---|---|
| `npm run test:local -- --silent --json --outputFile=artifacts/zero-credit/jest.json` | **974/974 tests; 122/122 suites PASS**, 230.357 s. All previous 951 tests retained; sockets disabled. |
| `npm run typecheck`; `npm run typecheck:avatar` | PASS |
| `npm run lint`; ESLint JSON | **0 errors, 44 warnings**; existing warnings retained |
| `npm run build` with no-network preload, telemetry disabled | PASS; **25/25 static entries**; exact BUILD_ID in verification.json |
| `node scripts/verify-local-contracts.cjs` | **16/16 PASS**, aggregate success. Loopback SSE/redirect fixture, no hosted inference. |
| `node scripts/verify-zero-credit-browser.cjs` | PASS against guarded production server: both real VRMs, five emotions/intensity, late bridge exactly once, resize/reload/default allowlist, unavailable WebGL, mobile public routes, persisted Urdu RTL and English switch. No page errors; external requests intercepted. Renderer host has zero external requests. |
| `KOI_SYNTHETIC_SPEECH=true node scripts/verify-speech.cjs` | PASS: real browser PCM tone/authored visemes, pause/seek/stop/end, expressions, model change, error cleanup and route exit. Not generated speech or phonetic accuracy. |
| `git -c core.whitespace=cr-at-eol diff --check` | PASS; frozen approved bytes intentionally use CRLF |

Speech check: **96 samples**, maximum observed frame/audio-clock difference **17.862 ms**, p95 **14.682 ms**. Cleanup: zero active audio, pending frames, observers or WebGL contexts; zero media calls, external requests or page errors. First attempt timed out during a 34-second first compilation of sandbox home; complete rerun passed. An early full run exposed a Node-only localStorage guard regression, fixed before final verification. Failed attempts are not counted as passes.

Real WebCrypto/Dexie tests cover interrupted migration across all owned stores, applied-journal queue recovery, foreign/corrupt/wrong-key data, new-device history resume, atomic backup conflict rollback and post-import UI refresh. Firebase adapters, risk events and media use controlled doubles. No emulator/deployed Firebase acceptance was run. Urdu mobile screenshot was visually inspected. Authenticated component tests do not establish a live authenticated backend session.

## Remaining dependencies and limits

Two matrix groups remain **BLOCKED BY EXTERNAL DEPENDENCY**: personalized scheduled check-in generation/delivery lacks an accepted Web contract; trimodal crisis submission lacks an approved current media adapter. Local camera self-view is not trimodal submission. Web Push remains outside MVP. No speculative endpoint or permanent production mock was added.

Cloud restoration supports new encrypted parent snapshots, not legacy message-only documents. Cross-device writes remain last-writer snapshots, not collaborative merging. Added Firestore rules require deployment and acceptance. Backup requires original owner/key; anonymous backups require that device secret. Its seven-store dataset excludes profile/preferences. Active state wins; conflicting backups abort rather than overwrite. Lost-key recovery is not promised.

Production verification: **0/6 gate groups**. Hosted chat/SSE/avatar events, ASR/TTS/Rhubarb and actual crisis inference are **BLOCKED BY NO-CLOUD-CREDIT POLICY**. Real Firebase linking/sync/new-device recovery remains untested. Flutter ciphertext interoperability and actual WebView/crisis behavior require joint Mobile-owner/device checks. Mock risk events verify UI transitions, not detector accuracy.

## Files and boundaries

Exact continuation inventory: `review/fatima-web-avatar-100/continuation-changed-files.txt`; original checkpoint inventory: `changed-files.txt`; portable results: `verification.json` in that directory. Changes cover auth/migration, DB v5, sync/snapshots, cloud history, backup/import, therapeutic actions, localization and eight new test suites. Logs/screenshots/raw results remain ignored application artifacts and are not staged.

No Modal, paid AI/GPU service, billable infrastructure, deployed health/inference call, Firebase deployment, merge or push was performed. Original checkout `C:/Users/PMYLS/Koi` remains untouched. CSE is encryption at rest, not E2EE. Local checkpoint commits are user-authorized and exclude environment/build artifacts.
