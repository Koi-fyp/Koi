# Exhibit release notes: batch 10 (live 4-5 Dec 2026)

Live versions: see docs/DEPLOYED.md.

## What changed
- **Fatima's web branch merged** (feat/fatima-web-avatar-100 @ 981c1cd), with a conservative policy: her additive state (ConversationSession safetyOpen/safetyEvents, MicButton suspended state, i18n wraps) is in; her handoff-behaviour changes, LinkAccount mount and firestore.rules change are not (details in docs/TEAM_HANDOFF_EXHIBIT.md).
- **Scripted capability replies** in the companion chat: "how do I look?", "can you see me?", "is the camera on?", "can you hear me?", "are you human?", "is this therapy?" get a fixed, honest reply (KOI cannot see you, does not store clips, is not therapy). Decided after the risk score and never on HIGH/CRITICAL; never twice in a row. Since batch 11 (chat ee1662f) they work on any turn, not only the first message.
- Capability-rules block in the companion prompt, device field, consent and footer disclosures, fixed capture indicator.
- **Consent copy** now names the live care AI: "hosted AI services (Google Gemini or Groq)" (was AgentRouter).
- **Care performance**: access checks once per relationship and in parallel; assignment list built in parallel (the "stuck" pages).
- **Care notifications**: submission notice written in the submit transaction; count and read-all endpoints; one leader poller per user (12 s visible, 60 s hidden, paused after 5 min idle); toast on any route; mark-all-read. Message threads poll every 4 s while focused, otherwise 20 s.
- **UI**: nav fixed for phones/tablets (390/768 px), 100dvh, focus ring, 44 px touch targets, view fade (off under reduced motion), /chat reply-input gap, shared "voice not supported" message. Avatar conversation page proven unchanged (DOM and pixel comparison).
- **Care AI** (koi-ai): hosted chain gemini,groq with the Modal evaluation worker ON.
- ESLint errors that broke the Modal build fixed (3922160).

## Off by default / not shipped
- **Crisis triage** (hosted second opinion on HIGH turns): branch `crisis-triage-flagoff`, flag OFF, not merged, not deployed. Its model evaluation could not run (no koi-triage secret); recommendation was option A.
- **Fatima's encrypted cloud history**: behind `NEXT_PUBLIC_KOI_CLOUD_HISTORY` (off). It needs her firestore.rules change, which is saved for review only (docs/team/fatima_rules.patch).
- 4 of her tests are skipped with a reason (they test the un-merged handoff behaviour).

## Tests at release
web jest 1127 pass / 4 skipped, tsc 0, next build 0, ESLint 0 errors; chat 419; triage branch 452; emotion 32; care AI 830 pass / 6 skipped.

## Known limitations
See the list in docs/TEAM_HANDOFF_EXHIBIT.md ("Known limitations").
