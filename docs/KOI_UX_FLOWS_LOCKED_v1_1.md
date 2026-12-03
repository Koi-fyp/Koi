# KOI — Locked Product/UX Flows (v1.1)

**Status:** New standalone canonical document, sibling to `KOI_ULTIMATE_MASTER_BLUEPRINT_v4_10.md` — not a replacement for it. References the Blueprint and both track docs for all technical/architectural specifics; this document owns product/UX flow structure only. 🆕 **[v1.2 REFERENCE-LINE CORRECTION — Sep 1, 2026]** Blueprint reference above is stale — current is `KOI_ULTIMATE_MASTER_BLUEPRINT_v4_13.md`. Reference-only; no change to this document's own flow content.
**Source:** Extracted from `COMPLETE_UPDATED_KOI_SYSTEM_FLOWS.docx` (Ahmad's own document — team-approved, supervisor-recommended). That source blended genuine, agreed-upon UX with technical implementation detail that conflicts with locked KOI architecture. This document keeps the former, axes the latter — see §0 for the full axe-list and reasoning.
**Written:** Aug 28, 2026 (session record: `SESSION_HANDOFF.md` §15.2)
**Locking status, stated in Ahmad's own words:** "only the UX is locked, but even that can change, however all of us were on board with the UX flows... the items can be argued over." Treat every flow below as team-approved *structure*, not immutable — specific steps remain open to argument, same as any other part of this project.

🆕 **[v1.1 ADDITION] Changelog (v1 → v1.1, Aug 30, 2026):** Follow-on session closing an avatar-selection specification gap in Flow 1 — the technical avatar count was never pinned to this document's own "avatar selection" UX step until now. Full session record: `SESSION_HANDOFF.md` §17. Additive only; nothing in Flows 1–14 below was altered beyond the single tagged addition in Flow 1.

---

## 0. What was axed from the source document, and why

Full reasoning trail in `SESSION_HANDOFF.md` §15.2. Summary:

- **Every external AI API call** (Gemini for STT/sentiment/generation/TTS throughout the source's Flows 1–3, 5, 7) — conflicts with Blueprint §1 item 2, the exact failure mode the prior KOI architecture was rejected for. Peripheral components (ASR/TTS) may now use an external API under the narrowed v4.8 policy (Blueprint §1 item 2, corrected) — but that's a deliberate, tracked, open decision (see Backend track Phase 4), not the source document's blanket default.
- **MediaPipe Face Mesh, librosa prosody, ARKit blendshapes, Unity + SALSA lip-sync** — none of this is KOI's actual stack. Video branch is ResNet-based (Blueprint §4.2); avatar is VRM via `@pixiv/three-vrm` (Blueprint §3.2); lip-sync is Rhubarb (Backend track Phase 4, v4.8).
- **Fixed-percentage fusion formula** (40/35/25% text/audio/video weighted average) — conflicts with the locked shared/private-subspace + orthogonality loss + gated (learned) fusion design (Blueprint §4.2, A3-locked). A hand-coded weight is not a substitute for a trained gate.
- **Rigid clinical-scale profiling** (UCLA-3/HQ-25/DJG/AMS scores driving fixed behavioral buckets — "Withdrawn," "Disconnected," "Invisible," "Ashamed" — that then hardcode AI tone, check-in cadence, and crisis thresholds per bucket) — axed as a *mechanism*. The validated instruments themselves are not rejected; see §10 below for the recommended narrower role they can still play.
- **Four-factor hand-weighted crisis-scoring formula** (keyword/pattern/mood-drop/audio-distress with fixed coefficients and severity multipliers) — this is the exact job the TSD `crisis_score` head is supposed to learn, not a rule engine's job to hardcode.
- **New unvetted infrastructure** (Supabase, jsPDF/pdf-lib, SendGrid/AWS SES) — not rejected outright, but not adopted either; flagged open wherever the source document's feature genuinely needs new infra (Clinical Report Generation, §9 below).
- **One flagged as a straightforward security bug, independent of KOI alignment:** the source's clinical-report-sharing flow places the decryption password in the same email as the encrypted attachment, defeating the encryption. If built, the password needs a separate delivery channel.

---

## 1. Onboarding

Welcome screen → privacy explanation → AI-disclosure consent (explicit checkboxes, not a buried ToS) → avatar selection → language selection (English / Urdu) → notification-time picker → avatar greets the user → conversational intake (not a form — the system learns initial context through dialogue, not a survey) → soft acknowledgment (no clinical label spoken back to the user) → first task assigned → gamification piece awarded.

🆕 **[v1.1 ADDITION] Avatar selection, specified.** "Avatar selection" above means a choice between exactly two avatars — male and female. A previously-considered third character (fox) has been axed and is not part of this flow. For MVP, the male avatar is the confirmed default (driven by TTS voice availability — see `TRACK_WEB_AVATAR_PATCHED_v4_9.md` Phase 2 and Blueprint §3.2 v4.10 addition); whether this onboarding step presents a real functional choice between both avatars or a single default with the second avatar deferred to the 2nd-defense cycle is an explicit, undecided scope call for whoever owns this build — see the Web track doc's configuration steps for the two options.

*Open, per §10 below:* whether any validated self-report instrument (UCLA-3 or similar) is folded into the conversational intake, and if so, in what role.

## 2. Periodic Check-In

Scheduled notification → conversational mood/connection/energy questions → pending-task follow-up, branching on completed/not-completed → on refusal, Socratic barrier-finding, task softened (never penalized) → close, next check-in scheduled.

## 3. Multimodal Conversation

Text-default; user may enable video and/or push-to-talk audio. Modes actually used — Text+Video, Audio+Video — match the locked four-combo rule (Blueprint §4.1a); no conflict found here on review, contrary to an initial assumption during analysis. Avatar shows a listening/reacting state during input, updates expression on reply (via `companion_state`, now generated before `reply` per Blueprint §4.1e), optionally speaks the reply (TTS + lip-sync, Blueprint §3.2/§15.6) if spoken mode is active, then syncs in the background.

## 4. Crisis Safety Protocol

Score crosses a risk threshold (now computed automatically per-turn via the TSD background check, Blueprint §4.1d — not only on explicit request) → full-screen, non-dismissible safety modal with real local helpline numbers → user selects one of three paths: reached out / claims to but didn't / this was a misunderstanding → each path branches into a short verification conversation, not a single checkbox → anonymized logging → 24-hour follow-up.

## 5. Grounding / Breathing Exercises

Offered conversationally → user may decline, triggering a Socratic "why not" that offers an alternate technique instead of just closing → animated guided-breathing UI with pause/resume → post-session mood check → "save as my go-to" option.

## 6. Progress Dashboard

Pending-tasks list, jigsaw-puzzle progress visual broken down by activity type, milestone timeline with badges.

## 7. Offline Sync

Priority-tiered queue: crisis/mood data > chat messages > settings. Last-write-wins for settings; merge (never silently overwrite) for messages. Extends the already-locked Hive/Dexie → Firestore sync design (Web/Flutter Phase 3) with an explicit priority field.

## 8. Account Upgrade

Anonymous → email via standard Firebase account linking, email verification, cross-device sign-in.

## 9. Clinical Report Generation

**New feature, no prior canonical presence — needs an infra decision, flagged open.** Configurable time window; multi-section PDF (mood trend, loneliness trend, activity log, CBT progress, emotional-pattern summary, privacy-redacted crisis timeline, gamification progress, a plain-language notes section); three delivery paths (encrypted email, expiring secure link, local download).
- **Open infra decision:** self-hosted PDF generation (e.g. a Python library such as `reportlab`/`weasyprint` on the FastAPI backend) is the recommended default, consistent with the project's self-hosted-by-default posture — over the source document's client-side `jsPDF`/`pdf-lib` suggestion. Not yet decided.
- **Security requirement, not optional if this ships:** the decryption password for an encrypted report must travel through a channel separate from the encrypted file itself (e.g. in-app reveal, SMS) — never the same email as the attachment. See §0.

## 10. CBT Module Delivery

Trigger detection (including a text/video conflict signal mid-conversation, per Flow 3/Blueprint §4.1d — this is the flow that originally motivated moving the TSD check to a per-turn background invocation) → cooldown-gated offer, so the system doesn't repeatedly re-offer → accept / decline / "what is it" branching → fully conversational, step-by-step Socratic execution (not a form) → reflection → save. Already well-designed in the source material; nothing needed correcting here structurally.

**Validated-scale note (open, not yet explicitly confirmed by Ahmad — see `SESSION_HANDOFF.md` §15.8):** the recommended role for UCLA-3 or similar validated instruments is as a periodic, optional, self-report contribution to the Clinical Report's trend data (§9 above) — never as a mechanism that reassigns the user's AI-personality/tone/crisis-threshold. The instrument is legitimate; a rule-engine built on top of it to override the TSD model's job is not.

## 11. Social Ladder (Graded Exposure Hierarchy)

A real CBT technique (systematic desensitization) under an approachable name: 10-step ladder, tailored per user, SUDs (subjective distress) rating collected before/after each step, step-splitting if a step proves too large, full-ladder-completion celebration.

## 12. Task Management

In-conversation assignment with a self-rated commitment score → follow-up at next check-in → Socratic barrier identification on failure → task softened, not penalized → expiration handling.

## 13. Therapist Referral

Triggered by sustained lack of improvement over time → conversational offer with localized real resources (named local services/hospitals) → branches on open / resistant / already-in-therapy → follow-up on booking.

## 14. Silence-Based Proactive Outreach

Silence-duration-triggered gentle re-engagement → tiered escalation for higher-severity users → hard anti-annoyance cutoff after repeated ignores → tone varies by user context. Independently convergent with a similar proactivity principle in the ChatGPT cross-analysis document (§15.2) — a good sign this is a sound instinct, not an artifact of one flawed draft.

---

## Summary: what's locked, what's open

| Flow | Structural status |
|---|---|
| 1 | UX structure locked; **avatar count now specified (v1.1)** — male/female, fox axed; whether MVP ships functional dual-selection or single-default remains an explicit build-time call |
| 2–8, 11–14 | UX structure locked (per Ahmad's framing — approved, but individual steps remain arguable) |
| 9 (Clinical Report) | UX structure locked; **implementation infra open** (self-hosted PDF gen recommended, not decided) |
| 10 (CBT delivery) | UX structure locked; **validated-scale role open**, recommended not yet confirmed |

All flows assume the underlying TSD/RAG/avatar architecture as locked in `KOI_ULTIMATE_MASTER_BLUEPRINT_v4_10.md` and `TRACK_AI_BACKEND_FINAL_v4_10.md` — this document does not re-specify any of that, only the product-level sequencing built on top of it. 🆕 **[v1.2 REFERENCE-LINE CORRECTION — Sep 1, 2026]** Both references above are stale — current versions are `KOI_ULTIMATE_MASTER_BLUEPRINT_v4_13.md` and `TRACK_AI_BACKEND_FINAL_v4_13.md`. Reference-only; no change to this document's own flow content.


---

🆕 **[v1.3 ADDITION — Oct 11, 2026] RAG-driven implications for Flows 1, 4 and 5 (flagged, not decided).** Nothing above was edited. Source: `KOI_RAG_SEGMENT_STATE_v1.md`; architecture flags: Blueprint v4.24 addition. (Reference-line correction tags above are labeled "v1.2" twice for the same content — pre-existing; this addition uses v1.3.)

- **Flow 4 (Crisis Safety Protocol) — 24-hour follow-up has no owner or mechanism in any canon file.** Nearest locked pattern is Blueprint §4.1g (managed scheduled function + FCM; Web gets an in-app indicator, no push). PROPOSED: follow-up state is held outside the AI engine (Firestore row + scheduled function + FCM); the engine is only called to write the message. OPEN until Ahmad confirms.
- **Flow 4 — safety-modal content source.** The modal's body comes from the backend `intervention_content` field. PROPOSED: it carries `source: "grounded"|"fallback"`, so a deterministic fallback is visually distinguishable (extends the existing Confidence Disclosure treatment). A CRITICAL-risk response is always the deterministic fallback by design. The "real local helpline numbers" this flow requires: session research gave **1166 (Humraaz)** — UNVERIFIED against a Project file; confirm before shipping.
- **Flow 1 (language selection: English / Urdu) vs. actual input.** Users will also type Roman Urdu and code-switched text. The RAG layer routes on message content (`language_detector.py`), not on the onboarding language setting. Whether the UI should expose or follow that routing is OPEN.
- **Urdu content not yet native-reviewed.** RAG chunks tagged `pending-native-review` are not eligible at CRITICAL. Any Urdu text shown in the crisis modal is therefore limited until a native speaker verifies it.
- **Flow 5 (Grounding / Breathing Exercises) is outside the RAG scope** as currently locked (RAG is crisis-path only). Whether the supervisor's "ground each response" wish extends to Flow 5 or to general chat is OPEN (needs the supervisor).
- **Clinician-only content.** Diagnostic-criteria and dosing chunks are tagged clinician-only and must never be rendered to the user in any flow (Clinical Report, Flow 9, is the only place clinician-facing material could legitimately appear, and no such use is designed).

---

🆕 **[v1.4 ADDITION — Oct 12, 2026] Flow 4 status updates from the RAG segment.** Nothing above was edited. This file uses its own v1.x scheme; v1.3 is the latest existing label (the "v1.2" tag appears twice above — pre-existing, untouched). Source: `KOI_RAG_SEGMENT_STATE_v1.md` v4.27 addition. Chat-generated; unverified until Ahmad confirms it was saved.

- **Flow 4 — 24-hour follow-up: owner now decided (was PROPOSED/OPEN in v1.3).** Ahmad confirmed Option A: follow-up state lives outside the AI engine (Firestore row + scheduled function + FCM for Flutter; in-app indicator on next open for Web, no push — same pattern as Blueprint §4.1g). **Not built.**
- **Flow 4 — safety-modal content.** The `intervention_content` contract (with `source: "grounded"|"fallback"`) is confirmed and propagated to both client tracks (v4.25). New this session: **at most 3 content items** per modal (Ahmad's selection) — noted in the Web/Flutter tracks' v4.27 additions (if swapped in). A CRITICAL response is always the deterministic fallback.
- **Flow 4 — still OPEN, carried:** Ahmad's statement "for critical/suicidal we would do hardcoded sequences as in UX flows locked" vs the client tracks' "render whatever the backend returns". This file's Flow 4 specifies the modal, the three user paths and a verification conversation per path, but contains **no sequence text**. Where the hardcoded sequence lives (client, backend fallback payload, or both) is unresolved. Helpline 1166 (Humraaz) remains **UNVERIFIED**.
- **Flow 1 (language selection) vs actual input — now measured, still OPEN for the UI.** On synthetic test messages, retrieval quality differs sharply by script: keyword (BM25) matching helps Urdu script but hurts Roman Urdu and code-switched text, so the RAG layer will route on the script of each message, not on the onboarding language setting. Whether the UI exposes this is still OPEN.
- **Content fitness (affects Flow 4).** Most guideline passages available to the crisis modal are written for clinicians or service designers, not users. Their fitness to be shown in the modal is **unassessed**; until reviewed, the modal's grounded content should be treated as a prototype, not clinician-approved copy.
