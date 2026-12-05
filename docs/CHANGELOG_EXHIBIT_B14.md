# Exhibit changelog — batch 14 (2026-12-05)

Web only (koi-web). koi-ai, koi-emotion, koi-chat-api, koi-crisis, firestore.rules, functions and frozen contracts are unchanged.

## Track A — Chat activity suggestions (merge "B14: chat activity suggestions")
- After a completed, LOW-risk assistant turn, /chat may show one local activity card (title, step, duration) with **Save activity / Edit / Dismiss**. Data: `src/lib/activities/suggestions/{catalogue,cues}.json` (36 items, en/ur/roman Urdu); selector ported from mobile c6b9f3b (`selectSuggestion.ts`).
- No card when: the turn is pending/errored, a hosted `ui_action` is present, any handoff or crisis/safety state is open, risk is not `ok`+LOW, an exercise is running, or the latest message asks for a therapist/psychologist.
- Save writes the existing encrypted private activity (`savePrivateItem`, kind `task`) and shows "Activity saved. Find it in Progress → Activities." Dismiss hides that topic for 30 min in this conversation. No new network requests.
- "My activities" and "Plan a small activity" buttons in the chat controls. Completion is confirmed explicitly in chat (`explicit_chat_confirmation`).
- **Rewards (ADR-REWARDS, unchanged):** saving, editing, dismissing, messages and navigation award nothing. Only an explicit completion follows the existing rule (1 piece per source per Asia/Karachi day).
- Live fix (17913f4): the chat server sends an opaque `exercise_state` token on every turn (`{"ex":null,...}` when idle). It previously suppressed every card; now a card is blocked only when the token names an exercise (unreadable tokens still block).
- Removed: the Social Ladder flow and the in-chat low-mood referral offer. Kept: the Flow 4 crisis modal and helplines. Earlier ladder records still show in the report as "Social ladder (earlier records)".

## Track B — Care polish (merge "B14: care polish")
- **C1** Published-questionnaire dropdown: newest first by last-updated time (`published_at`; fallback created), client-side.
- **C2** Patient roster search: case-insensitive partial match on the loaded fields (patient account id, relationship id). Name/email matching is **not** possible: the frozen `PatientRelationshipRecord` contract (v0.5.2, `additionalProperties:false`) carries no name or email. Counts ("N active in loaded roster / M closed") unchanged.
- **C3** Notifications: tabs Appointments / Messages / Questionnaires / Applications with unread counts; defaults to the first tab with unread items; general users see Applications only. Same feed filtered client-side (no new listener, query or poller). **No new notification kinds**: `NotificationDTO.kind` is a frozen contract enum; Questionnaires shows the existing `assignment` and `submission` events.
- **C4** Reapply after **WITHDRAWN** only. A new application to the same practice reopens the same application id as `requested` with a fresh consent version and timestamp (`consented_at`), `revision+1`, `application_cycle+1`; the withdrawn cycle is kept in `history`; the psychologist sees one pending application; the demo step uses a per-cycle id. Rejected and accepted/ended applications stay as before. No firestore.rules change.
  - **This reverses KOI2_CARE_PLATFORM_STATE_v1 §6** (withdrawal was final; one application per account per practice, never reopened).
