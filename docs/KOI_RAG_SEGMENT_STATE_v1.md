# KOI — RAG Segment: State, Decisions & Resume Point (v1)

🆕 **[v4.27 ADDITION — Oct 12, 2026] Pointer:** the current resume point for the RAG segment is the **v4.27 addition at the END of this file** (its §9 "RESUME HERE"); §0 and §15 above are retained as written and are superseded where they differ. Nothing below was edited. Chat-generated; unverified until Ahmad confirms this file was swapped into the Project.

**Written:** Oct 11, 2026 (end of a long working session, Ahmad Suleman + Claude)
**Purpose:** Let a fresh chat resume the RAG segment *without re-aligning*. Read §0 and §15 first; the rest is reference.
**Scope:** Crisis-intervention RAG only (`intervention_content` on `/api/v1/crisis`, risk >= HIGH). The Companion LLM and the TSD model are out of scope here and are consumed as interfaces/mocks.

---

## 0. Trust levels — read before relying on anything below

This document is **chat-generated**. Per project rules it is an *unverified draft* until Ahmad confirms it was saved into the Project. Every item carries one of four tags:

| Tag | Meaning |
|---|---|
| **[LOCKED]** | Ahmad explicitly confirmed in chat ("Great lock it", supervisor ruling, or an explicit instruction). |
| **[PROPOSED]** | Claude's recommendation. Ahmad has **not** confirmed it. Do not treat as decided. |
| **[OPEN]** | Undecided; needs Ahmad, the supervisor, or a measurement. |
| **[UNVERIFIED]** | A factual claim not traced to a Project file or a re-run test. |

Anything about the RAG *build* (corpus counts, scripts, test results) comes from the working sessions and the delivered `koi_rag_bilingual.zip`, **not from a Project doc**. Verify against the zip before quoting in the defense.

**Project-doc claims in this file were checked against the files** (Blueprint v4.13 file with inline additions up to v4.23, Track AI Backend v4.13 file with additions up to v4.23, UX Flows v1.1, SESSION_HANDOFF through §17, AGENTS_TEMPLATE).

---

## 1. What the RAG segment is for

- Canon gap it fills: the crisis endpoint produced `crisis_score` / `risk_category` / `trigger_flags` but nothing said how the intervention content shown to the user is produced (Blueprint §8 item 7; Track v4.5 addition). Ungrounded LLM text there is a defensibility risk.
- **[LOCKED] (Blueprint §8 item 7, v4.8)** `intervention_content` is a field on the crisis response, populated only at `risk_category` >= HIGH. Not a separate endpoint. Not on `/api/v1/chat`.
- **[LOCKED] (Ahmad: "Great lock it")** RAG does **not** fire after every chat response. It fires only on the crisis path at HIGH or above.
- Risk bands (Blueprint §4.1): 0.00–0.39 LOW, 0.40–0.69 MODERATE, 0.70–0.89 HIGH, 0.90–1.00 CRITICAL. Note the example `risk_category` string in canon is `"HIGH_CRISIS"`; the RAG code uses the short tier names HIGH / CRITICAL. **[OPEN]** confirm the exact enum strings with the TSD owner before wiring.
- Evaluation methodology: **[LOCKED]** VERA-MH, adapted (Blueprint §8 item 7, v4.7). **Not yet run.**
- Self-hosted only; no external AI APIs (Blueprint §1 item 2). Embeddings are `sentence-transformers`, local.

## 2. Why this session happened (the pressure)

- **Committee** called the pipeline "too simple and boring" and "not standard", questioned not using LlamaIndex / Haystack / LangGraph / LangChain. Ahmad confirmed both objections matter: *too simple to be rigorous* and *convention*. Plain Python "didnt impress them".
- **Supervisor's stated concerns:** low latency and humane conversational flow; the LLM must not hallucinate or self-diagnose; "grounding each response with RAG again"; prospects of agentic RAG.
- Ahmad has about a week, is "willing to learn and let go" of the current code, and wants it defensible.
- **[OPEN]** Supervisor's "ground each response" scope: crisis-only (locked) vs every chat turn. Needs a direct answer from the supervisor.
- Supporting canon for adopting a framework: Blueprint §1 item 1 originally banned `Langchain`; the **v4.6 correction supersedes that**, and Blueprint §8 item 7 (supervisor ruling) lets the RAG layer use "whatever levels of abstraction" if (a) benefit is *demonstrated* and (b) it is self-hosted. So a framework is permitted; it must be justified by measurement, not by fashion.

## 3. The design (built/decided across the sessions)

**[LOCKED]** unless tagged otherwise.

1. **Hybrid retrieval.** BM25 (`rank_bm25`) + dense embeddings (`sentence-transformers/all-MiniLM-L6-v2`, 384-d), fused by Reciprocal Rank Fusion (k=60). Exact brute-force cosine; no vector DB (matches Blueprint §8 item 7 "retrieval mechanism confirmed").
2. **Extractive-first output.** Return vetted passages, not freely generated text. (Canon says passages are "injected as context into a generation step" — see contradictions in §4. Extractive-first is the more conservative design.)
3. **Sufficiency gate** on cosine score and margin; if the evidence is not good enough, do not answer from it.
4. **Deterministic code-level fallback** (fixed, pre-written text, not LLM-generated).
5. **Claim verification** on anything that is shown.
6. **Risk-tier handling:**
   - HIGH: gate may operate. Label it honestly: *conservative, not statistically calibrated*.
   - CRITICAL: always fails closed to the deterministic fallback. The gate runs in **shadow mode** (logged, not acted on).
7. **Review gate:** Urdu chunks with `review_status: pending-native-review` are not eligible at CRITICAL.
8. **Diagnosis control is enforcement, not retrieval.** Clinician-only tagging for diagnostic-criteria and dosing chunks, plus an output validator (lexical veto + NLI), all fail-closed. **Not built yet.**
9. **Latency:** distinguish time-to-first-token from time-to-first-*safe*-response. The deterministic fallback can be served immediately.
10. **Agentic scope [PROPOSED — Ahmad did not answer "do you want that?"]:** hybrid retrieval, gated, **one bounded corrective retry** (rewrite query once, retrieve again, else abstain to fallback), **no Self-RAG** (needs a specially trained model; evidence is on QA tasks, not crisis safety), **no open-ended agent loop**, no Adaptive-RAG router (the risk tier already routes). Fully agentic RAG is out for the crisis path. The retry is an experiment: keep only if it measurably helps on the dev set; otherwise report that and drop it.

### The eligibility pre-filter bug (confirmed, not yet fixed)
Eligibility is currently applied **after** top-k retrieval, so ineligible chunks can crowd eligible ones out. Evidence from the dev eval: query q2 had 1 eligible chunk and q3 had 2 in the top 10. `eligibility_mask()` returns all True for HIGH and CRITICAL; the real filtering happens in `answer_stage_filter()`. Fix: apply the mask **before** ranking (including the Urdu review gate).

## 4. Corpus — and where it contradicts canon

Built corpus: **6,852 chunks**

| Source | Chunks | License / status as found in session |
|---|---|---|
| AnnoMI | 6,826 | **No license declared**; supervisor-approved for non-commercial FYP use |
| WHO mhGAP 2023 | 5 | CC BY-NC-SA 3.0 IGO |
| SAMHSA 2025 | 14 | Public domain |
| mhGAP-HIG-PK (Government of Pakistan) | 7 | Government of Pakistan; 4 bilingual (English+Urdu), 3 English-only; Urdu chunks `pending-native-review` |

**Contradictions with canon (stated, not resolved — Ahmad must decide; canon was not edited):**

1. **Corpus set.** Blueprint §8 item 7 (v4.13 addition): *"the RAG corpus set is locked as these four sources — AnnoMI, CBT-Bench, MentalChat16K, and WHO/SAMHSA… no new corpus is being introduced… none is under consideration."* The built corpus has **no CBT-Bench and no MentalChat16K**, and **adds mhGAP-HIG-PK**.
2. **AnnoMI license.** Blueprint §8 item 7: *"AnnoMI (Public Domain license…)"*. Session finding: no license declared (supervisor approval is the basis for use). **[UNVERIFIED]** — re-check the AnnoMI repository.
3. **WHO mhGAP license.** Blueprint: *"WHO mhGAP and SAMHSA… public-domain"*. Session finding: mhGAP 2023 is CC BY-NC-SA 3.0 IGO (non-commercial, share-alike). Fine for a non-commercial FYP, but not "public domain". **[UNVERIFIED]**.
4. **CRITICAL tier.** Canon: restrict the pool to non-synthetic clinical sources (AnnoMI, WHO/SAMHSA). Built: CRITICAL always fails closed to the deterministic fallback — **stricter than canon**.
5. **Generation vs extraction.** Canon: passages "injected as context into a generation step". Built: extractive-first.
6. **Metadata schema.** Canon (v4.8): six fields — `technique`, `target_construct`, `stage`, `tone`, `source_corpus`, `safety_tier`. Built adds: `authority_level`, `provenance_type`, `jurisdiction`, `population`, `quality_label`, `evidence_role`, `contraindication`, `validity_date`, `superseded_by`, `language`, `review_status`. Whether the canon six are all still populated was **not checked**. **[UNVERIFIED]**.
7. **Language.** Canon's RAG sections never mention Urdu. The product is bilingual (UX Flow 1: English/Urdu; Blueprint §3.2 bilingual TTS). The corpus now carries Urdu and the review gate.

**Corpus facts worth keeping**
- AnnoMI is chunked exchange-level (client turn + therapist turn). High-quality → `EXPERT_SUPPORT_STRATEGY`; low-quality → `NEGATIVE_EXAMPLE`.
- Text-layer PDF extraction **corrupts RTL Urdu**. Rasterize pages (`pdftoppm -png -r 200`) and read the images; that gave clean Urdu. Raw transcription lives at `data/raw/mhgap_hig_pk_bilingual.txt` with provenance in its header.
- Deferred Urdu pages: pp.14–15 and p.18. English modules not yet chunked: ACU, GRI, DEP, PTSD, PSY, EPI, ID, SUB, SUI, OTH.
- An `is_988` mistag (`samhsa_c744348b34`) was fixed (checks header and title for "988"/"Hotline").
- Pakistani helpline in the fallback text: **1166 (Humraaz)** — from earlier session research, **[UNVERIFIED]** against a Project file. Verify before it ships. (UX Flow 4 requires "real local helpline numbers".)

## 5. Statistics — the honest verdict on the gate

- 0 false accepts in 6 negatives → one-sided 95% exact upper bound on false-accept rate = **39.3%** (`1 − 0.05^(1/n)`). (An earlier two-sided 45.9% figure was wrong and was corrected.)
- Certifying ≤10% at zero failures needs **≥ 29 independent negatives**.
- A 10-query holdout with only 2 negatives gives 77.6%.
- No method (conformal risk control, bootstrap, Bayesian without an external prior) manufactures the missing information. A CI computed on the same data used to pick the threshold is invalid.
- Consequence: the gate is **not validated**. It must be described as "conservative, not statistically calibrated", and CRITICAL must not rely on it. `eval/calibrate_gate.py` prints a VERDICT block saying so.

## 6. Framework decision

**[PROPOSED] — not confirmed by Ahmad.** Haystack for the retrieval pipeline; eligibility, review gate, sufficiency gate, fallback and diagnosis validator written as **plain, tested Python wrapped as custom Haystack components**; regression-test the Haystack pipeline against the frozen current pipeline.

Why this and not the others:
- Neither Haystack nor LangGraph prevents hallucination or diagnosis; safety lives in the gates/validator either way.
- LangGraph's real strength is durable multi-session state (checkpointing). The only candidate for that is the UX Flow 4 "24-hour follow-up" — see below. Loops/retries *within one request* do not need persistence; Haystack supports loops.
- **No head-to-head benchmark exists** and no evidence was found on what regulated mental-health deployments use. The reports compared are documentation-level and single-source; their effort estimates are unsourced; their matrix rated four options "Strong". Choosing Haystack is a **convention-and-testability call, not a performance claim**. Say exactly that if asked "why Haystack?".
- A retraction made in-session: an earlier note counted the reports' "T4/fp16" assumption as a mismatch with "8GB at 8-bit". That was wrong. Canon's production target **is** a Modal T4 at fp16 (Handoff §13/§16). Dev hardware is **not** a constraint on the RAG segment (Ahmad: not locked; can move to cloud). Retrieval at this corpus size runs on CPU regardless.
- Telemetry: Haystack anonymous telemetry is on by default; opt out with `HAYSTACK_TELEMETRY_ENABLED=False` **in the process that launches FastAPI** (not just a PowerShell session), then confirm with an offline egress test. Content tracing is off by default. The in-memory store is documented as experimentation-oriented — acceptable at 6.8k chunks; say so in the ADR.

### The 24-hour follow-up (what the files say)
- UX Flows §4 (Crisis Safety Protocol) ends: "…anonymized logging → 24-hour follow-up." **No document assigns an owner or a mechanism.** This is a gap in canon.
- Nearest locked pattern: Blueprint §4.1g / Track Phase 1d (daily check-in) = a **managed scheduled function (Firebase Cloud Scheduler-backed Cloud Function) + FCM**, explicitly "not a custom-built scheduler"; Web gets an in-app indicator, no push.
- The AI engine is **stateless by design** (Web track: "Stateless History… `session_history` pulled from local Dexie.js… sent to the API").
- **Option A [PROPOSED]:** state lives outside the engine (Firestore row + scheduled function + FCM); the engine is only called to produce the message. **Option B:** the engine owns durable state (LangGraph-style checkpointing). A beats B on scalability (Modal scale-to-zero and its 150s request cap), architecture fit, complexity (B still needs an external trigger, so B ⊇ A), privacy (B holds user-linked crisis state server-side), reliability and testability. B wins only on "wow factor". **Recommendation: A.** If Ahmad says the engine must hold the state, the Haystack pick should be revisited for LangGraph.
- **[OPEN]** Ahmad has not yet answered: (1) A or B; (2) will the corpus keep growing after the defense (new guideline PDFs/formats) or freeze? Default if he just says "go": **A, Haystack**.

## 7. The "ideal" vs current (for the committee conversation)

Unconstrained ideal differs from the current design mainly in **data and validation**, not in framework or agent autonomy:
- CRITICAL tier would use a clinician-written, human-translated **response bank** where retrieval only *selects* a vetted response (no span extraction). Current extractive+fallback is the cheap version of that. **[PROPOSED]** build a small English+Urdu response bank this week.
- A multilingual embedder (BGE-M3 is the strongest candidate known) + cross-encoder reranker. MiniLM is English-oriented and is the weakest part for Urdu / Roman Urdu / code-switching. **The multilingual comparison has not been run.**
- Every Urdu / code-switched chunk reviewed by native-speaking clinicians; validator calibrated on hundreds of clinician-labelled cases; red-teaming; clinician-rated gold set with inter-rater agreement; ethics-approved study. Out of FYP scope → disclose as limitations.

## 8. Proposed `intervention_content` contract (DRAFT — do not treat as canon)

Canon fixes only that the field exists and is populated at >= HIGH. Nothing specifies its inside; both client tracks say "render whatever the backend returns". Proposal, so the Flutter and Web teams can build against a mock **now**:

```json
{
  "crisis_score": 0.93,
  "risk_category": "CRITICAL",
  "modalities_used": ["text"],
  "trigger_flags": ["..."],
  "intervention_content": {
    "source": "fallback",
    "language": "en",
    "items": [
      { "text": "…", "chunk_id": "…", "source_corpus": "…", "evidence_role": "…", "review_status": "not-required" }
    ],
    "helpline": { "name": "Humraaz", "number": "1166" }
  }
}
```

- `source`: `"grounded"` | `"fallback"` — feeds the existing Confidence Disclosure UI (carried in both client tracks since v4.5) so a fallback response is visually distinct. **This is a client-visible change**, so it must be propagated to Web and Flutter tracks and Gate 4-J once confirmed.
- `language`: `"en"` | `"ur"` | `"ur-roman"` | `"mixed"` (from `language_detector.py`).
- Omit `intervention_content` entirely when `risk_category` < HIGH (matches canon's flag-omission philosophy).
- **Propagation status: NOT done.** `TRACK_WEB_AVATAR_PATCHED_v4_9.md` and `TRACK_FLUTTER_MOBILE_PATCHED_v4_8.md` were deliberately **not** edited this session because the contract is unconfirmed. When Ahmad confirms it, append a tagged addition to both.

## 9. What exists (code and data)

Delivered as `koi_rag_bilingual.zip` (24 files). Real project path on Ahmad's machine: `E:\Koi\Koi-App\repos\koi-ai-engine\rag_prototype\`. The sandbox copy no longer exists; **the zip is the source of truth** (unzip it; re-verify the files below).

```
koi_rag/
  scripts/
    retier_annomi.py          # AnnoMI → chunks (exchange-level, quality tiers)
    retier_authoritative.py   # WHO + SAMHSA → chunks (is_988 fix)
    retier_mhgap_pk.py        # mhGAP-HIG-PK → 7 chunks, Urdu review_status
    retrieval_pipeline.py     # HybridRetriever, eligibility_mask, answer_stage_filter, load_corpus
    language_detector.py      # en / native Urdu / Roman Urdu / code-switched routing
  data/raw/                   # AnnoMI-full.csv, who_mhgap_sui.txt, samhsa_2025_guidelines.txt,
                              # mhgap_hig_pk_bilingual.txt, README.md
  data/processed/             # annomi_chunks.jsonl, authoritative_chunks.jsonl, mhgap_pk_chunks.jsonl
  eval/
    phase2b_smoke_test.py  dev_set.py (29 queries)  run_dev_eval.py
    dev_holdout.py (10 queries, 2 negatives)  calibrate_gate.py
```

- All paths in the scripts are `Path(__file__).resolve().parent.parent`-relative. Earlier hardcoded `/home/claude` paths broke on Windows; after any edit, grep for `/home/claude` and `python3` (use `python` on Windows).
- Known weakness: `language_detector.py` under-detects content-word English.
- Real-embedding runs happened **only on Ahmad's machine** (the sandbox blocked huggingface.co and used TF-IDF as a disclosed stand-in). The sandbox could not download models, so Ahmad must run the multilingual comparison locally.
- Known result: a11 reaches rank 8 with real embeddings (an earlier prediction that it would be fixed was wrong).

## 10. Open items (single list)

Build / test
1. Move the eligibility mask before ranking (incl. Urdu review gate); regression-test.
2. Freeze the current pipeline as a reference.
3. Run the multilingual embedding comparison **locally**: MiniLM vs `multilingual-e5-small`/`base` vs `BAAI/bge-m3`, split into English / Urdu script / Roman Urdu / code-switched; optionally `BAAI/bge-reranker-v2-m3`.
4. Ablation harness: pre-filter, embedder, BM25 tokenization (incl. char n-grams), reranker, one bounded retry.
5. Haystack build with plain-Python custom components + regression test.
6. Diagnosis/grounding validator (lexical veto + NLI, fail-closed), offline egress audit, run manifest (pin model revisions + corpus hashes).
7. Small English+Urdu CRITICAL response bank.
8. ADR (architecture decision record) and a mock defense.

Corpus
9. Native-speaker verification of the 4 Urdu chunks (outreach email to `mhpsspk@gmail.com` **not yet sent**).
10. Deferred Urdu pages (pp.14–15, p.18); chunk the remaining English modules (tag dosing/criteria clinician-only).
11. `audience` split (`clinician` | `user-facing`) — undecided.
12. Update corpus registry and limitations L1–L6 for the new content; reconcile with canon (§4 contradictions).

Decisions needed from Ahmad / supervisor
13. Follow-up ownership (A or B) and corpus-growth answer (§6).
14. Confirm "hybrid + gated + one bounded retry + no Self-RAG" (§3.10).
15. Confirm the draft contract (§8) → then propagate to Web/Flutter tracks.
16. Supervisor: scope of "ground every response".
17. Canon reconciliation: corpus set, licenses, CRITICAL tier, extractive vs generation, metadata schema.

Integration (parked UX items): shadow-mode logging via the §4 anonymized logging pipeline; Confidence Disclosure UI extension (`source: grounded|fallback`); Gate 4-J test with a fail-closed CRITICAL mock case; 1166 helpline.

## 11. Realistic timeline (Claude's estimate, not sourced)

Assumes about a week and that Ahmad runs the local steps promptly.

| Day | Work | Depends on |
|---|---|---|
| 1 | Contract draft + mock endpoint (unblocks the app teams); eligibility pre-filter; frozen reference + regression test | Ahmad confirms contract |
| 2 | Multilingual embedding comparison; rerun dev set on the winner | **Ahmad runs it locally** |
| 3 | Ablation harness; record results as they come out | Day 2 |
| 4 | Haystack components behind the same endpoint; regression vs reference | Day 3 |
| 5 | Validator, egress audit, run manifest | Day 4 |
| 6 | Swap mock → real pipeline; integration test with Flutter/Web builds | Teams' mock-based UI ready |
| 7 | ADR, limitations, mock defense | All |

Risks: integration (day 6) is the likeliest to slip; the validator (day 5) is the hardest. **Cut order if late:** remaining mhGAP modules → NLI part of the validator → reranker ablation. **Never cut:** the pre-filter, the multilingual test, fail-closed CRITICAL.

## 12. Errors made in the sessions (do not repeat)

- Shipped hardcoded `/home/claude` paths (twice, once as a regression from a stale copy). Always re-grep before delivering.
- Missing imports in `phase2b_smoke_test.py` (`Path`, `load_corpus`).
- Reported a two-sided CI where one-sided was correct; a selection-biased CI on threshold-selection data. Fixed.
- Passed along a claim ("MentalChat16K counts reversed") from three reports; it was wrong (the paper's own Table 1 was internally inconsistent). Canon's original counts stand.
- First neutral research-prompt set leaked a preference (extractive/fail-closed as "hard constraints"). Research prompts must be neutral.
- Asked Ahmad to answer decision quizzes (D1–D7) instead of deciding. **Do not hand decisions back as quizzes; recommend and proceed unless it is genuinely his call.**
- Assumed "8GB at 8-bit" as a hardware constraint. It was never locked for this segment.
- Tried to `cd /mnt/project` — project docs are read through the Projects tool, not the filesystem.

## 13. How Ahmad wants to be worked with

Direct, concise, honest over validating; plain chat (not documents) for answers; flags over-engineering; pushes back when answers are not grounded in his situation; wants decisions made and recommended, not menus. Project rules: ground claims in the files, append-only tagged additions to canon (no rewriting), flag contradictions plainly, don't bump a version label already used, don't declare "done" from chat content alone.

## 14. Pre-existing canon issues noticed (not caused by this session)

- Version label **v4.23** is used for two different things: Blueprint (TSD test-cache fix, Oct 11) and Track AI Backend (Gate 3 live measurement, Sep 22–23). New RAG additions use **v4.24** in both files.
- Top-of-file changelog stacks are stale: Blueprint's top shows v4.20 though v4.21–v4.23 exist lower; Track's top shows v4.22 though v4.23 exists lower.
- Many SESSION_HANDOFF citations (§16, §21, §27 in older text; §13/§13.2 etc. in Track v4.9) were dangling; Handoff now has real content through §17 (this session adds §18).
- Blueprint v4.15 `chat.ts` flat-vs-nested response-shape contradiction remains unresolved.

## 15. RESUME HERE (for the fresh chat)

**Current state:** design settled; build partial (retrieval + corpus + language routing + dev eval exist; pre-filter fix, multilingual benchmark, Haystack wrapper, validator, egress audit not done). Ahmad said "We stop here" and will continue in a new chat.

**Do not re-litigate:** extractive-first, sufficiency gate, fail-closed CRITICAL, review gate, no Self-RAG, RAG-only-at->=HIGH, the stats verdict, why Option A beats Option B for the follow-up.

**Defaults to use if Ahmad just says "go" (do not ask a dozen questions):** Option A for follow-up; Haystack with plain-Python custom components; the §8 draft contract; the §11 timeline starting at Day 1 (contract + mock endpoint, then pre-filter + reference freeze).

**Ask at most once, in one message, only these (they change the build):**
1. Follow-up: A or B? (default A)
2. Will the corpus keep growing after the defense? (default: frozen)
3. Confirm the draft `intervention_content` contract so the app teams can build against the mock?

**First tool actions:** unzip `koi_rag_bilingual.zip`; read this file; if touching canon, `project_read` the relevant doc first and append a tagged addition (never rewrite). Ask for his committee deadline if the validator tier is in doubt.

---

🆕 **[v4.27 ADDITION — Oct 12, 2026] Session record: multilingual evaluation, super run, decisions, new resume point.** Nothing above was edited or removed. Where this addition and §15 differ, this addition is the current resume point; §15 is retained as written. Chat-generated (Ahmad Suleman + Claude); unverified until Ahmad confirms it was saved into the Project.

**Label check.** Re-read from the live Project on Oct 12, 2026 (all 12 docs) before choosing labels. In use: v4.26 = another session's additions in `KOI_ULTIMATE_MASTER_BLUEPRINT_v4_13.md`, `TRACK_AI_BACKEND_FINAL_v4_13.md`, `SESSION_HANDOFF.md` (pointer + §28), `AGENTS_TEMPLATE.md` and `KOI_TSD_POC_PLAN_v1.md` (v1.10) — a different subsystem; v4.25 = `TRACK_WEB_AVATAR_PATCHED_v4_9.md` and `TRACK_FLUTTER_MOBILE_PATCHED_v4_8.md` (contract propagation); v4.24 = the earlier RAG additions. `v4.27` and Handoff `§29` appear in the live files only as a suggested non-colliding label (Handoff §28, "one-writer warning"), never as content; UX Flows `v1.4` is unused. This addition therefore uses **v4.27**, **Handoff §29** and **UX Flows v1.4**. Handoff §19–§27 are cited elsewhere in canon but do not exist; §29 is used instead of §19 so no orphaned citation silently resolves here.

**Status tags.** As §0, plus two:
- **[DELEGATED]** — Claude decided under Ahmad's explicit delegation in this session ("I ahmad suleman, hereby trust your verified labels in my stead. proceed"; "Make informed decisions backed by research"). Ahmad has not separately reviewed the outcome.
- **[PENDING]** — waiting on a local run or on Ahmad's word.

### 1. Confirmed by Ahmad this session [LOCKED]
- **Follow-up: Option A** — state outside the AI engine (Firestore row + scheduled function + FCM). Closes the A/B question in §6 / §10 item 13.
- **Corpus frozen after the defense.** Closes the corpus-growth question in §6 / §10 item 13.
- **§8 `intervention_content` contract confirmed as drafted.** Propagated to the Web and Flutter tracks as v4.25. Blueprint v4.24 item 7 and Backend v4.24 §6 still call it DRAFT/PROPOSED; this addition does not edit them (see their v4.27 additions).
- **Haystack with plain-Python custom components** — approved ("go"). **Not built.**
- **Committee deadline: 16 Oct 2026.**
- **Scope statement (verbatim):** "ground every response was for people above the normal state. for critical/suicidal we would do hardcoded sequences as in UX flows locked." Whether "above the normal state" means MODERATE+ or ≥HIGH is **OPEN** (contract unchanged: ≥HIGH).
- **Urdu review:** Ahmad reported the email to `mhpsspk@gmail.com` as "sent and approved". No reply text has been seen; which chunks it covers is unrecorded. All 4 bilingual chunks stay `pending-native-review` (ineligible at CRITICAL).
- **Display:** Ahmad selected "show top-3" (option 1 of 4 offered) — `items` capped at 3, Hit@3 reported as the headline metric. Not yet propagated to the client tracks (cross-track dependency, see §6 below).
- Ahmad selected options **2** (test kNN+dense fusion) and **4** (pick gate strictness from a coverage sweep). Built and **run** (me5-small, `eval/results/super_run_20261012_080701.json`); results in §3b.
- **Design decisions delegated (Oct 12, 08:12 Karachi), Ahmad's words: "choose the best for each, best for the system and longer run. i trust and back"** — Claude chose pool, embedder and BM25 policy (§5). **[DELEGATED]**, not separately reviewed by Ahmad.

### 2. What was built (code delivered to Ahmad as zips; lives on his machine, not in this Project)
- **Pre-filter fix done** — eligibility mask applied before ranking, incl. the Urdu review gate (§3 "pre-filter bug" closed; `test_prefilter.py` passes).
- **BM25 tokenizer:** `retrieval_pipeline.py` gains `tokenize_unicode` (`[\w']+`) and an empty-token guard (zero-token query → BM25 leg skipped). **Pipeline default is now `bm25_tokenizer="unicode"`** — see §3 finding (c): this default hurts Latin-script queries and is to be replaced by script-conditional BM25 [DELEGATED, §5 item 3; not yet implemented in code].
- **Labelled multilingual dev/holdout set:** 320 ChatGPT-generated queries (224 dev / 96 holdout, 220 scenario families; strata in_corpus / in_corpus_new / ooc_hard / ooc_easy / noisy). Gold labels: two blind ChatGPT labelling runs, disagreements adjudicated by Claude **[DELEGATED]**. Negatives are defined by design (ooc strata), not by LLM label, because the two runs disagreed on `NONE` (run 1 said NONE on 34/70 hard negatives, run 2 on 0). `eval/multilingual_queries.py` (generated): **133 positives, 83 negatives, 8 ambiguous, dev split only.** Label sources among positives: chatgpt-draft-2run-agree 86, claude-delegated-accepted-draft 42, claude-delegated 5. **None human-verified; none clinician-verified.**
- **Harnesses (all with tests passing in the sandbox using a stand-in encoder; real runs only on Ahmad's machine):** `embedder_comparison.py`, `ablation.py`, `diagnose_handlabelled.py`, `load_labels.py`, `super_run.py`, `aliases.py` (104 user-voice aliases, 4 per chunk, Claude-written, unreviewed).
- **Zips:** `koi_rag_code_update_20261012_v2.zip`, `koi_rag_diagnose_20261012.zip`, `koi_rag_superrun_20261012.zip`, `koi_rag_superrun_v2_20261012.zip` (the last adds the fusion arm, strictness sweep and rules F/G; run by Ahmad Oct 12 — §3b).

### 3. Measured results — super run, dev split (Ahmad's machine, `eval/results/super_run_20261012_072513.json`)
Pools: FULL = 6,204 HIGH-eligible chunks (~6,178 AnnoMI); AUTH = the 26 guideline chunks; AUTH_noUS = AUTH minus the 4 chunks naming the US-only 988 Lifeline (`samhsa_e5b108d46d`, `samhsa_068757d34a`, `samhsa_0a88eb2fc9`, `samhsa_c744348b34`). **No positive row's gold is only US-only chunks (0 rows lost).** Hub chunks (4 most frequent gold): `mhgappk_bfba6f6671`, `samhsa_983fdc952b`, `mhgappk_11f0557fbc`, `mhgappk_480c27df26`. Non-hub rows: **9 of 133**.

Metric names: **Hit@k** = any gold chunk in the top k (what earlier reports called "R@k" — they were Hit@k, confirmed in code and by the analytic random baseline 7%/20% in the 26-chunk pool). Rec@k = fraction of gold retrieved. FAR80 = share of the 83 negatives accepted at the threshold that keeps 80% of positives (exact 95% CI).

| Model | FULL dense Hit@3 (AnnoMI share of top-10; gold median rank) | AUTH dense Hit@1 / Hit@3 | AUTH kNN Hit@1 / Hit@3 | kNN AUC | kNN FAR80 [95% CI] |
|---|---|---|---|---|---|
| MiniLM | 34% (75%; 22) | 27% / 60% | 57% / 83% | 0.70 | 55% [44–66] |
| me5-small | 1% (99%; 3,598) | 24% / 39% | 55% / 86% | 0.82 | 31% [22–42] |
| me5-base | 4% (99%; 961) | 35% / 58% | 62% / 86% | 0.76 | 46% [35–57] |
| bge-m3 | 0% (100%; 4,562) | 13% / 38% | 60% / 86% | 0.78 | 42% [31–54] |
| *Fixed bundle (constant, leave-scenario-out)* | — | *40% / 92%* | — | *0.50* | *100%* |

Findings:
- **(a) AnnoMI crowding is the dominant failure in the FULL pool.** Note: 26/6,204 ≈ 0.4%, so a random top-10 is ~99.6% AnnoMI anyway; the decisive evidence is the gold median rank (961–4,562 for the multilingual models).
- **(b) A fixed bundle is hard to beat.** Constant top-3 = 92% Hit@3. Every retrieval system loses to it at top-3 (kNN 83–86%). kNN beats it at top-1: paired ΔHit@1 vs bundle (scenario-cluster bootstrap 95% CI) MiniLM +17 [+2, +32], **me5-small +15 [0.0, +30]**, me5-base +22 [+6, +37], bge-m3 +20 [+5, +35]. kNN also beats it on MRR (0.71–0.75 vs 0.64) and Rec@3 (68–74% vs 65%), and the bundle cannot abstain (FAR 100%).
- **(c) Unicode-word BM25 (the current pipeline default) hurts Latin-script queries.** AUTH Roman Urdu Hit@3, dense → hybrid_unicode: MiniLM 60→27%, me5-small 36→4%, me5-base 60→7%, bge-m3 38→9%. It helps Urdu script slightly. Script-conditional BM25 (BM25 only when the query contains Arabic script) ≈ dense (+0–3 points, not significant).
- **(d) Aliases:** hurt on 3 of 4 models; bge-m3 alias-only +12 [+2, +21] Hit@3 over dense but still below the bundle at Hit@1. `orig_plus_alias` ≈ `alias_only` — the chunk's own text almost never wins, consistent with the user-voice vs guideline-text style gap.
- **(e) The gate is weak.** Best FAR80 is 31% (me5-small kNN). At no tested operating point of the first super run is the false-accept rate low enough to call the gate validated.
- **(f) The labelled set cannot separate embedders.** kNN Hit@3 is 83–86% for all four; non-hub n = 9.
- **(g) The 26 chunks are mostly provider-directed.** E.g. hub chunk `samhsa_983fdc952b` is "[Crisis Services Should Prioritize Safety]", written for service designers; several mhGAP chunks instruct the clinician ("interview the person in a private space", "talk immediately with your supervisor"). Fitness for showing to a user is unassessed (§10 item 11 `audience` split still undecided).

### 3b. Measured results — fusion + strictness sweep (me5-small only; Ahmad's machine, `eval/results/super_run_20261012_080701.json`; dev split)
Output pasted by Ahmad Oct 12 08:09; numbers below are from that paste, not from the JSON file itself (JSON not opened by Claude). The run reproduced the first run's me5-small numbers (kNN Hit@1 55%, Hit@3 86%, AUC 0.82, FAR80 31% [22–42]; bundle 40% / 92%), as expected for the same data.
- **Fusion (kNN + dense by RRF) is worse than kNN.** AUTH_noUS: Hit@1 36% / Hit@3 51% vs kNN 55% / 86%. Paired fusion − kNN: ΔHit@1 −19 [−32, −5], ΔHit@3 −35 [−47, −24]. Its gate is the same as kNN's, so its FAR curve is identical.
- **Strictness sweep (kNN, AUTH_noUS; gate = top vote share; coverage = share of positives shown):**

| Coverage | accepted Hit@1 | accepted Hit@3 | FAR on 83 negatives [95% CI] |
|---|---|---|---|
| 100% | 55% | 86% | 100% [96–100] |
| 90% | 56% | 88% | 48% [37–59] |
| 80% | 58% | 89% | 31% [22–42] |
| 70% | 60% | 90% | 19% [11–29] |
| 60% | 65% | 91% | 17% [10–27] |
| 50% | 66% | 91% | 11% [5–20] |
| 40% | 64% | 91% | 6% [2–14] |
| 30% | 70% | 98% | 2% [0–8] |

- **Per-language Hit@3 (AUTH), kNN:** Urdu script 86%, Roman Urdu 80%, code-switched 92% (bundle: 91 / 91 / 92). Dense: 49 / 36 / 36. hybrid_unicode: 54 / 4 / 17. script_cond: 54 / 36 / 36.
- **Paired, me5-small AUTH:** kNN − bundle ΔHit@1 +15 [+0, +30], p = 0.015 (the script's rule C reports "NONE" because the lower bound is not strictly above 0). kNN − dense ΔHit@3 +47 [+36, +59].
- **Non-hub rows (9 of 133):** kNN Hit@1 0%, Hit@3 44%. Most of kNN's accuracy plausibly comes from predicting the common chunks; with n = 9 this cannot be shown either way. "The router reads the query" is NOT established.
- **Caveats:** the threshold in rule G (vote share 0.571) is chosen on the same dev data it is scored on, so FAR 6% is optimistic; the 83 negatives are by-design out-of-scope messages, not real user traffic. Aliases and AUTH vs AUTH_noUS differences are within noise except as noted.

### 4. Pre-registered decision rules and verdicts
Rules A–E were written in `super_run.py` before any super-run number existed; F–G were added after the first run (A–E unchanged).
- **A (pool):** AUTH replaces FULL at HIGH → **AUTH, all four models.**
- **B (adopt over dense):** kNN adopted on all four; bge-m3 also aliases.
- **C (beats fixed bundle on Hit@1, CI lower bound > 0):** kNN on MiniLM, me5-base, bge-m3; **NOT on me5-small** (lower bound exactly 0.0).
- **D (embedder):** no clear winner → pre-registered tie-break **me5-small**.
- **E (final):** one run on the untouched holdout — **[PENDING]**, the holdout script is not built. Holdout labels are unreviewed ChatGPT two-run drafts.
- **F (fusion replaces kNN):** **not adopted** — fusion is significantly worse than kNN (§3b).
- **G (strictness: largest coverage with FAR ≤ 10%, else ≤ 20% "weak", else none):** **40% coverage**, status "ok": accepted Hit@1 64% / Hit@3 91%, FAR 6% [2–14], vote-share threshold 0.5709 (kNN, AUTH_noUS, me5-small). Dev-fitted; clean only on holdout (rule E).
- **Flaws in the rules, stated (found by Claude after the run):** C tested Hit@1 only, though the bundle wins at Hit@3; B compared against `dense`, not against the current default `hybrid_unicode`; D was evaluated on `dense`, not on the adopted kNN system. None of these changed a verdict after the fact; they are reported, not corrected.

### 5. Design decisions — [DELEGATED] to Claude by Ahmad Oct 12 ("choose the best for each, best for the system and longer run. i trust and back"); not separately reviewed. They change locked text (§6 a–c) and rest on that delegation.
1. **HIGH pool = AUTH_noUS (22 chunks).** AnnoMI out of user-facing HIGH responses; US 988 chunks out (jurisdiction). Changes locked text — see §6 (b). Reason: AnnoMI crowding (§3a) and a jurisdiction error otherwise; 0 labelled queries lost.
2. **Matching = kNN routing** over the labelled dev queries (leave-scenario-out evaluated), on **multilingual-e5-small**. Reason: pre-registered tie-break (rule D); best gate in the first run (AUC 0.82, FAR80 31% vs 42–55% for the others — the gate is the safety-relevant property); smallest of the multilingual models (local-first app). e5-base has higher kNN Hit@1 (62% vs 55%) but a worse gate and would be a post-hoc choice. Consequence: rule C is not met for this embedder (lower bound 0.0), so no strict "beats a fixed bundle" claim.
3. **BM25 policy:** replace `hybrid_unicode` with script-conditional (BM25 only when the query contains Arabic script; dense otherwise). Measured: script_cond ≈ dense, hybrid_unicode −17 points Hit@3 vs dense (§3b).
4. **Items ≤ 3** per response [LOCKED by Ahmad's selection]; headline metrics Hit@3 + FAR; Hit@1 secondary.
5. **Gate operating point:** rule G result — 40% coverage, threshold 0.5709 (dev-fitted). Below the threshold the response is the deterministic fallback (`source: "fallback"`), the same as CRITICAL. Re-fit on the final example store; report on holdout. **Consequence, stated plainly:** coverage 40% means that on the dev positives about 60% of in-scope messages would receive the deterministic fallback instead of retrieved content; the 6% false-accept figure is bought with that, and is dev-fitted.
6. **Fusion arm dropped** (rule F).
7. **Cut:** aliases (as a retrieval method), cross-encoder reranker (not run; kNN already covers its role; 2 GB + CPU latency), runtime query translation, HyDE, fine-tuning, learned sparse, late interaction. Reasoning and an external LLM opinion (ChatGPT, unverified, treated as draft) agreed on cutting translation/HyDE.

### 6. Contradictions — new or still open (quoted, not resolved here)
- **(a) Embedder.** §3 item 1: "**[LOCKED]** … dense embeddings (`sentence-transformers/all-MiniLM-L6-v2`, 384-d)". §5 item 2: me5-small, chosen under Ahmad's delegation [DELEGATED]; the locked MiniLM text is not edited here.
- **(b) HIGH pool.** Blueprint §8 item 7 (v4.8): "At `risk_category == HIGH`, the retrieval pool includes all four verified corpora." Code: `ELIGIBLE_ROLES_BY_TIER["HIGH"]` includes `EXPERT_SUPPORT_STRATEGY` (the AnnoMI role). §5 item 1 removes AnnoMI from HIGH [DELEGATED]. Changing this changes locked canon; Ahmad has not separately reviewed it.
- **(c) Hybrid retrieval.** §3 item 1 locks "BM25 … + dense … fused by RRF". Measured: Unicode-word BM25 lowers Hit@3 by 29–53 points on Roman Urdu and 19–43 points on code-switched queries (AUTH pool, all four models). §5 item 3 changes the locked design for Latin-script input [DELEGATED].
- **(d) Gate.** §3 item 6: "HIGH: gate may operate." §5 and Blueprint v4.24 item 3: "0 false accepts in 6 negatives → one-sided 95% upper bound 39.3%". Now measured on 83 by-design negatives: FAR80 31–55% (kNN), 48–73% (dense); best case FAR 6% [2–14] only at 40% coverage (dev-fitted, §3b). The 6-negative statement is superseded as evidence; the gate as built should not be described as protective at 80% coverage.
- **(e) Carried from earlier in this session, still open:** `calibrate_gate.py` hardcodes "23 positive, 6 negative" while the script's own computation gives 20/9; a static "0 observed false-accepts" line vs a cross-validated fold FAR of 50%; §12 says the CI issue was "Fixed" while the script still prints the in-sample bound; §9 says 24 files while the delivered zip had 18. (§3's "q2 had 1 eligible" was a pre-fix observation; after the pre-filter fix q2 has 6 eligible — expected, not a contradiction.)
- **(f) Carried, cross-track:** enum strings (`HIGH_CRISIS`/`CRITICAL` vs `HIGH`/`CRITICAL`); "hardcoded sequences" vs "render whatever the backend returns" (Web/Flutter v4.25 item 3a/3b).
- **(g) Cross-track dependency not propagated:** "items ≤ 3" is client-visible (modal layout). Not added to the Web/Flutter tracks.

### 7. Limitations paragraph (draft for the defense; adapted from an external LLM's draft, reviewed by Claude)
> KOI's crisis retrieval module is a research prototype evaluated on synthetic multilingual messages (English, Urdu script, Roman Urdu, code-switched) with LLM-adjudicated relevance labels. The evaluation is concentrated in a few guideline chunks (9 of 133 positive queries fall outside the four most common), so it does not establish clinical safety, real-user effectiveness or reliable performance on rare needs. A fixed set of three passages matches or beats every retrieval method at top-3; the selected router improves top-1 selection and allows abstention, but its false-accept rate on out-of-scope messages remains high. Extractive output limits unsupported wording but does not prevent inappropriate selection, provider-directed text, language mismatch or upstream risk-classification errors; CRITICAL never depends on retrieval. Deployment would require clinician and native-speaker review of the content, verified local helplines and prospective evaluation.

### 8. Open items (replaces §10 where they overlap; §10 retained)
1. ~~Run v2 sweep~~ — done (§3b).
2. Design decisions §5 are [DELEGATED]; Ahmad may reverse them.
3. Build: wire AUTH_noUS + script-conditional BM25 + kNN router into `retrieval_pipeline.py` with tests; one-shot holdout script (rule E) with a lock against re-runs.
4. Haystack wrapper + regression test against the plain pipeline; `HAYSTACK_TELEMETRY_ENABLED=False` + offline egress audit.
5. Diagnosis validator (lexical veto first; NLI half is cut-first), ADR, mock endpoint → real pipeline.
6. Verify helpline 1166 (UNVERIFIED); confirm enum strings; confirm `/api/v1/crisis` request shape.
7. `audience` split (user-facing vs clinician) for the 22–26 chunks — unassessed; biggest content risk.
8. Canon: Blueprint/Backend still describe the contract as DRAFT and the corpus/pool rules as before (see their v4.27 additions); the client tracks carry the items ≤ 3 note only if their v4.27 additions are swapped in.

### 9. RESUME HERE (Oct 12, 2026)
**State:** evaluation done on dev (incl. fusion + sweep); design decided under delegation (§5); holdout not run; integration not started. **Deadline 16 Oct.**
**Do not re-litigate:** extractive-first, fail-closed CRITICAL, review gate, Option A, corpus frozen, contract, rules A–G as written, the numbers above.
**First actions:** implement §8 item 3 (pool, script-conditional BM25, kNN router on me5-small, rule-G gate, items ≤ 3, tests) → holdout once → Haystack wrapper.
