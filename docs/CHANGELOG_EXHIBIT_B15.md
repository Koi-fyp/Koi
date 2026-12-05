# Exhibit changelog — batch 15 (2026-12-05): live analytics in the companion

Web only (koi-web). koi-ai, koi-emotion, koi-chat-api, koi-crisis, firestore.rules, functions, frozen contracts and the `ui_action` shape are unchanged. No new inference, emotion or crisis request per turn. No new Firestore listener, query or poller: every surface reads the local Dexie stores through the existing `liveQuery` hooks.

## Changes
- **Progress board is real.** The expanded puzzle grid and "Completion Progress %" used a hardcoded 25-item sample array (2 sample pieces filled). They now fill one slot per *recorded* piece (`src/lib/progress/recordedBoardPieces.ts`). The labels changed from "of 25 sample pieces · Preview" to "of 25 pieces recorded on this device", and from "Puzzle preview" to "Recorded puzzle board".
- **Sample-data previews are development-only.** Mood Trends (Preview), Activity Heatmap (Preview), Emotional Growth (Preview) and the Progress Card Preview (Download/Share disabled) moved to `src/components/progress/DesignPreviews.tsx`. The Progress page imports it only when `NODE_ENV !== 'production'`. The production bundle was checked: it contains no preview code; only the Urdu dictionary keeps the old label strings. The real equivalents (check-in chart, activity calendar, recorded counts) were already live.
- **Same-day visibility.** The check-in chart shows "Latest check-in: Mood x · Connection y · Energy z, <time>", taken from the newest saved check-in by time. A second check-in on the same day changes it immediately. This applies on /progress and in the wellness report.
- **Emotion chip label.** When a real koi-emotion result is shown in chat, a visible caption appears: "Experimental · English text only" for text-only results, or "Experimental · not a diagnosis" when voice or camera is included. Nothing is shown without a real result.
- **Live fix (found in rehearsal).** Guest sessions on the live site are signed in as non-anonymous Firebase users with no password provider. Chat, private activities and history already treat these as device-key users. The check-in service did not: it treated them as linked, so **check-in stayed locked for every guest**. `checkInService` now uses the same shared rule, and a regression test was added.
- **Live fix (found in rehearsal): Progress hero was stale.** "Recorded puzzle pieces" and the "Recorded Milestones" tile read the legacy `jigsawProgress` total. Nothing writes that total any more, so it showed 0 next to "Earned pieces 1 of 25". The hero, expanded board, completion % and milestone tile now read the activity ledger (`useActivityData`, an existing local liveQuery hook): the same source as the recorded board. The legacy breakdown section stays, labelled as legacy.
- Urdu labels were added for the new copy. The web UI has `en` and `ur` locales only; there is no Roman Urdu UI locale (Roman Urdu exists only in activity content).

## Rewards (ADR-REWARDS, unchanged)
No new reward source and no rule change. A check-in earns at most one piece per Asia/Karachi day; breathing and activity completion follow the existing rule; duplicates add nothing. These rules are covered by tests.

## Tests
`src/__tests__/b15-live-analytics.test.tsx` runs against real local stores (Dexie, AES-GCM, ledger) with no network. It asserts that no `fetch` call is made and no `onSnapshot` listener is created. It covers:
- the empty state;
- one check-in appearing live;
- a second check-in on the same day changing the readout;
- a check-in on the next day adding a point;
- breathing and duplicate breathing;
- activity completion and duplicate completion;
- restart persistence;
- the board derived from the recorded count;
- no previews in production;
- the emotion label;
- Urdu.

The check-in service has a regression test for guest sessions.
