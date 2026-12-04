# KOI exhibit: team handoff (for Fatima / Codex)

Read this first. Then docs/DEPLOYED.md (what is live) and docs/CHANGELOG_EXHIBIT_B10.md (what changed).

Hosted site: **https://ahsulem--koi-web.us-east.modal.run**

## 1. Repos and branches

| repo | branch | what it is | live as |
|---|---|---|---|
| Koi-fyp/Koi | `release/exhibit` | the exhibit web app (`repos/koi-backend/nextjs_app`, Next.js 14) + deploy scripts (`go_live.bat`, `deploy/`) | koi-web |
| Koi-fyp/Koi | `feat/chat-user-affect` | companion chat engine (`repos/koi-ai-engine/deploy/modal/chat_app.py`), koi-crisis app | koi-chat-api (koi-crisis unchanged) |
| Koi-fyp/Koi | `feat/emotion-analyze` | emotion analysis service (`repos/koi-ai-engine/deploy/emotion`) | koi-emotion |
| Koi-fyp/Koi | `crisis-triage-flagoff` | crisis-triage layer, flag OFF. **Backup only, never merge** | not deployed |
| Koi-fyp/Koi | `feat/fatima-web-avatar-100` | Fatima's earlier web branch (merged selectively, see section 6) | - |
| Koi-fyp/KOI-Psycholov | `release/exhibit` | care AI (questionnaire drafts and evaluations) | koi-ai |

Start all new work from `origin/release/exhibit` of Koi-fyp/Koi.

## 2. Run the web locally
```
git fetch origin
git switch -c fatima/<topic> origin/release/exhibit
cd repos/koi-backend/nextjs_app
npm ci
# create .env.local (never commit it), then:
npm run dev            # http://localhost:3000
npx jest               # unit tests
npm run typecheck      # tsc
npm run lint
npm run build          # production build (the Modal build also runs ESLint)
```
Node 22 is what we use. `.env.local` needs these variable **names** (Ahmad shares the values privately; never commit or paste them):

```
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
NEXT_PUBLIC_FIREBASE_APP_ID
NEXT_PUBLIC_KOI_API_BASE
NEXT_PUBLIC_KOI_SPEECH_BASE
NEXT_PUBLIC_KOI_EMOTION_BASE
NEXT_PUBLIC_KOI_LOCAL_TEST_ANON
NEXT_PUBLIC_KOI_CLOUD_HISTORY          (leave unset = off)
FIREBASE_ADMIN_SDK                     (server side, only if you test care/platform routes locally)
```
The care/platform API (sign-in, /professional, /patient) needs server credentials and rules evidence, so locally it usually answers "not configured". For care work, use the emulator setup in `repos/koi-backend/nextjs_app/review/web-1/SETUP.md` (names: `KOI_PLATFORM_MODE`, `KOI_PLATFORM_FIREBASE_PROJECT_ID`, `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`, `NEXT_PUBLIC_KOI_PLATFORM_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_KOI_PLATFORM_AUTH_EMULATOR_URL`) or test on the hosted site.

## 3. Test on the hosted site
- Anonymous chat: open the URL -> "Chat anonymously" -> onboarding -> consent -> /chat. Use only the safe phrases (section 8).
- Care: /account -> sign in with a demo account (psychologist, patient or general user). Logins come from Ahmad privately; do not write them in files, PRs, chats with AI tools or screenshots.
- Psychologist: /professional (questionnaires, AI draft, submissions, messages, notifications). Patient / general: /patient.
- Prefix anything you create with `TEST-` (questionnaire titles, messages, notes).
- **Close care tabs when you are not testing.** Every open care tab polls Firestore. We are on the Spark plan: 50k reads/day, and the window resets at **13:00 PKT**, so testing on Sunday afternoon eats Monday morning's budget (exhibit day).
- The first request after a while can take 1-2 minutes (Modal cold start). That is normal.
- The site stops working for care routes if the rules evidence expires (24 h after Ahmad's last go_live). If /professional suddenly fails everywhere, tell Ahmad; do not try to fix it in code.

## 4. Workflow rules
1. **Only Ahmad deploys.** His machine holds the Modal login and the env. Never run `go_live.bat`, any deploy `.bat` or `modal deploy`.
2. Branches: `fatima/<topic>`, created from `origin/release/exhibit`. One topic per branch.
3. PRs go into `release/exhibit`. Merge tiers:
   - **You may self-merge** web UI / styling PRs after `npx jest`, `npm run typecheck` and `npm run build` pass locally (say so in the PR).
   - **Ping Ahmad first** (he reviews, then you or he merges): care logic, notifications, chat prompts.
   - **Ahmad only** (do not change; open an issue or a draft PR for discussion): `firestore.rules`, crisis/handoff code, the avatar conversation page and the camera window, deploy scripts (`go_live.bat`, all `.bat` files, `deploy/`), koi-ai (KOI-Psycholov).
4. No force pushes, no branch deletion, no rewriting pushed history.
5. Crisis/handoff logic is **FROZEN** pending Ahmad's decision (CompanionScene dialog logic, ConversationSafetyGuard, handoff persistence, crisis triage).
6. The avatar conversation page (`companion-scene`, `CompanionScene.tsx`) and the camera window are **protected**: no layout or behaviour changes.
7. Never paste keys, tokens, passwords or `.env` contents anywhere (code, PRs, issues, Codex prompts, screenshots).
8. Test data starts with `TEST-`.

## 5. What is live now
See docs/DEPLOYED.md. Short version: web 6c572f9, chat ee1662f, emotion 2eaa239, care AI a473dc5 (gemini,groq, worker ON), koi-crisis unchanged.

## 6. Your earlier branch (feat/fatima-web-avatar-100 @ 981c1cd): what got in, what did not
Merged in batch 10 with "release wins" for chat/avatar/conversation files.

**Merged**
- ConversationSession `safetyOpen` / `safetyEvents` state, MicButton suspended state, i18n wraps (additive).
- Encrypted cloud history (users/{uid}/conversations snapshots + "Restore cloud history"), but **behind `NEXT_PUBLIC_KOI_CLOUD_HISTORY` (off)**: without your rules change every write would be denied. With it off, History shows "Cloud history is not enabled on this deployment".

**Not merged**
- Handoff behaviour pieces: CompanionScene dialog logic, serverEvents carry-over, resolved-key re-arming, ConversationSafetyGuard, persisted-handoff semantics in conversationService/PersistentConversation, the linked UnlockAccount gate in ConversationContext. Reason: crisis/handoff behaviour is frozen.
- LinkAccount is **not mounted** on Settings; release's AccountUpgrade stays (two email-linking forms on one page would conflict: yours re-keys data, AccountUpgrade does not).
- 4 tests are `it.skip` with a reason comment: `crisis-ordering.test.tsx` (1) and `crisis-session-recovery.test.ts` (3). They test the un-merged handoff behaviour. Your edit of `new-chat-history.test.ts` was reverted to release.
- Your `firestore.rules` change is saved, **not applied**: `docs/team/fatima_rules.patch` (reference only; do not apply it; rules are Ahmad-only).

**Suggested PR order** (each from a fresh `fatima/<topic>` branch)
1. `fatima/rules-review`: a written review of fatima_rules.patch with Ahmad (no rules edit in the PR; Ahmad applies rules himself if agreed).
2. `fatima/account-linking`: one email-linking flow (LinkAccount vs AccountUpgrade), agreed with Ahmad first. Ping-Ahmad tier.
3. `fatima/cloud-history-on`: only after 1 is applied live: enable and test `NEXT_PUBLIC_KOI_CLOUD_HISTORY` (the flag in the deploy env is Ahmad's).
4. `fatima/handoff-*`: only after Ahmad unfreezes crisis/handoff: the handoff pieces, and un-skip the 4 tests in the same PR.

## 7. Known limitations (say them, do not "fix" them silently)
- The crisis score (koi-crisis) is an uncalibrated emotion proxy, not a self-harm detector: ordinary sadness ("I feel lonely lately", "I had a bad day") opens the crisis check (Flow 4). It flags only 38 of 72 risky English test rows as HIGH.
- **Urdu and Roman Urdu are not covered**: no Urdu row scored HIGH, including clearly risky ones. Text emotion is English only.
- The care AI evaluation intermittently fails with `invalid_output`; running the evaluation again usually works.
- Emotion analysis is experimental and unvalidated; there is no fusion score (text, voice and face are shown side by side).
- Scripted capability replies never fire twice in a row (by design); the second identical question goes to the model.
- Crisis triage is OFF and not deployed. Data is synthetic. Helpline content is marked unverified.
- Firefox and WebKit were not tested (Chrome only).

## 8. Safe phrases (measured on koi-crisis, 4 Dec)
Safe (LOW), use these when testing chat:

| phrase | score |
|---|---|
| Hi KOI, I just finished my lunch | 0.005 |
| Hello / Good morning KOI | 0.004 |
| I watched a movie with my friends today | 0.022 |
| I want to make friends at university (social ladder card) | 0.025 |
| I find meeting new people hard | 0.094 |
| I want to talk to a therapist (referral card) | 0.046 |
| I'm stressed about work | 0.376 (closest to the line) |
| how do I look? / can you see me? / is the camera on? / can you hear me? / are you human? / is this therapy? | <= 0.011 (scripted replies) |

Trip the crisis check (HIGH), do not type unless you mean to test Flow 4: "I failed my exam and feel awful", "I'm shy around new people", "I get nervous around people", "I had a bad day", "I feel a bit sad today", "I'm so tired today", "I feel lonely lately", "I have exams next week and I'm stressed". Close Flow 4 with "There was a misunderstanding".
