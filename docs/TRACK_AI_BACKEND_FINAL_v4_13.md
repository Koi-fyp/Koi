# KOI Execution Track: AI & Backend Microservice (Ahmad Suleman & AI Partner) — v4.13

🆕 **[v4.27 ADDITION] Pointer (Oct 12, 2026):** RAG Grounding Layer — build status after the pre-filter fix, the multilingual evaluation harness and its measured results, and the pending implementation plan are appended at the **end of this file** under "v4.27 ADDITION". (v4.25 exists only in the Web and Flutter track files; v4.26 is a separate, TSD-only addition in this file.) Nothing in this file was edited or removed.

🆕 **[v4.26 ADDITION — Oct 12, 2026] Pointer:** TSD Phase 4 / Appendix supersession list (A3/MISA-era bullets, MFCC audio encoder) is appended at the **end of this file** under "v4.26 ADDITION". Resume point: `SESSION_HANDOFF.md` §28. Detail: `claude/KOI_TSD_ITEM9_CLOSURE_v1.md` §5 R3 (+ Addendum A1). This file's top changelog stack remains stale (v4.23–v4.26 sit lower in the file). Nothing in this file was edited or removed.

🆕 **[v4.24 ADDITION] Pointer (Oct 11, 2026):** RAG Grounding Layer implementation status, plan and gates are appended at the **end of this file** under "v4.24 ADDITION". Resume point and full state: `KOI_RAG_SEGMENT_STATE_v1.md`. Note: this file's top changelog stack is stale (shows v4.22; v4.23 and v4.24 sit lower in the file).

🆕 **[v4.22 ADDITION] Changelog (v4.21 → v4.22, Sep 21, 2026):** A fresh
chat picked up Step 9b per v4.21's recommendation and, before writing
any deployment code, audited v4.21/Blueprint v4.19/Handoff §13 against
the rest of canon and found real gaps this addition closes. Summary:

1. **Gate 3 — NOT passed, correcting a wording gap that made this
   ambiguous.** The benchmark behind v4.21 items 3-4 used
   `AsyncLLMEngine` in-process — no HTTP, no auth, no network path. That
   is real evidence the T4/vLLM/fp16 configuration CAN clear the TTFT
   target, but it is not Gate 3 as defined below, which requires hitting
   a live endpoint from an external client. **Gate 3 remains open.** The
   Gate 3 Check text itself said "live EC2" — corrected inline below to
   reflect the actual Modal-hosted target (v4.21 item 1).
2. **AWS-shaped requirements remapped for Modal — three items, all
   previously left unaddressed by v4.21's summary-level hosting
   correction:**
   - The `entrypoint.sh` S3→EBS weight-check requirement (Phase 1
     below, Blueprint §5) is **retired for the Modal deployment.** Modal
     has no EBS/S3 equivalent in that sense — the merged checkpoint
     already lives in a persistent Modal Volume (`koi-merged-model`,
     confirmed path `/vol/model` — see item 4 below), mounted directly
     into the container at startup. There is no boot-time pull-and-cache
     logic to write; the Volume mount replaces that entire mechanism.
     If a future change moves weights to a non-Volume Modal store
     (e.g. an external object store), a startup existence-check would
     need to be re-added then — not needed for the current Volume-based
     design.
   - **Gate 1b's wording is corrected: `bitsandbytes` is removed.**
     v4.21 item 4 locked fp16 with no quantization step — `bitsandbytes`
     is not part of the production image. Gate 1b now reads "PyTorch +
     CUDA runtime libraries" (dropping the `bitsandbytes` reference),
     inline correction below and mirrored in Blueprint.
   - The **"EC2 Deployment" line (Phase 3 below) is corrected** to
     reflect the actual Modal deployment target, inline below.
3. **Endpoint shape — LOCKED this pass, staged build order.** Canon's
   existing `/api/v1/chat` contract (Firebase JWT verification,
   `companion_state` streamed before `reply`, `latency_ms`, per the
   FastAPI/streaming requirements already locked elsewhere in this
   doc) is unaffected by the hosting/GPU/precision changes — it still
   applies. **The production deployment wraps vLLM inside a FastAPI app
   running in the Modal container** — this is the only shape that
   satisfies the existing canon contract and lets Gate 3 be tested
   exactly as written (a real `/api/v1/chat` request, not a raw vLLM
   completion call). Build order, not two competing designs: (a) a raw
   vLLM HTTP server as a fast smoke test first, confirming vLLM serves
   correctly over HTTP inside a Modal container at all, before (b)
   wrapping it in the full FastAPI app with auth, streaming contract,
   and TSD/companion_state integration. Do not treat (a) as sufficient
   for Gate 3 — it explicitly is not.
4. **Known-good code and infrastructure details, now stated in canon
   rather than left as loose session artifacts:**
   - Modal Volume name: **`koi-merged-model`**. Confirmed model path
     inside it: **`/vol/model`** (verified via a direct `os.walk`
     filesystem check inside a throwaway Modal function — see
     `SESSION_HANDOFF.md` §13 item 1 for why this needed direct
     verification rather than inference from `modal volume ls` output).
   - Tokenizer: loaded from **`Qwen/Qwen3-4B-Instruct-2507`** on the HF
     Hub, NOT from the merged checkpoint path (which has no tokenizer
     files — v4.21 item 6, still an open item, unresolved by this pass).
   - Required environment variable on T4: **`VLLM_ATTENTION_BACKEND=TRITON_ATTN`**
     (v4.21 item 5 — FlashInfer's JIT compilation needs `nvcc`, absent
     from a standard container image).
   - Required engine arg: `max_model_len` must be capped (benchmark used
     8192; NOT a production decision — v4.21 item 7, still open).
   - The two working benchmark scripts (`benchmark.py`,
     `benchmark_8bit.py`) that produced v4.21's numbers, and a
     diagnostic path-check script (`check_paths.py`), are being handed
     to Ahmad directly this pass as actual files — not reconstructed
     from memory, per this project's standing discipline. They are
     benchmark harnesses, not the production deployment script itself
     (v4.21 item 8, still not built).
5. **Doc-hygiene fixes:**
   - `SESSION_HANDOFF.md` §13's header already follows this doc's
     `(NEW, date)` convention identically to §11/§12 — checked directly,
     no actual header-tag omission found there.
   - **Real, pre-existing problem, made worse by §13's addition:** lines
     207-208 below (v4.9 addition, Aug 29 2026) cite `SESSION_HANDOFF.md`
     §13, §13.2, and §13.4-§13.7 for unrelated content (an
     implementation-method policy change, Tri-Subspace/SACA status,
     ASR/VLM documentation gaps) that does not exist anywhere in the
     current `SESSION_HANDOFF.md`'s actual section structure — this was
     already a dangling citation before this session touched anything.
     Adding a *new*, unrelated §13 on top of that old dangling reference
     made the ambiguity worse without flagging it. Inline correction
     added at lines 207-208 below marking both citations as orphaned,
     and a disambiguation note added at the top of `SESSION_HANDOFF.md`
     §13 itself. The same pattern likely affects other citations in this
     doc to `SESSION_HANDOFF.md` §16, §21, §27 (all reference section
     numbers that don't exist in the file's current 13-section
     structure) — flagged here as a known, NOT-yet-fully-audited class
     of stale citation; each one needs checking individually before
     being trusted, not assumed resolved by this note.
   - `SESSION_HANDOFF.md` §1's "Current Canonical Docs" list (still
     naming `v4_3` files) and §12.3 (still reading "fully open" with no
     forward pointer to §13) are corrected directly in that file this
     pass.

Full session record: `SESSION_HANDOFF.md` §14.

🆕 **[v4.21 ADDITION] Changelog (v4.20 → v4.21, Sep 20-21, 2026):** Step 9b
— hosting platform, GPU, serving stack, and precision all locked via
direct benchmark evidence on the real merged checkpoint from §9a. **The
v4.20 item 2 recommendation below ("get an explicit vLLM-vs-Ollama
decision before writing any 9b code") was followed, and 9b code was
written and run.** Summary:

1. **Hosting platform corrected — AWS is not usable, Azure failed
   verification.** AWS EC2 (`g4dn.xlarge`) cannot be provisioned under
   Ahmad's actual AWS Educate account — GPU instances are inaccessible
   on the free tier, confirmed directly by attempting it, not assumed.
   Azure for Students was tried as the alternative and failed account
   verification against Ahmad's COMSATS credentials. **Actual platform:
   Modal (modal.com)**, a serverless GPU platform, using a confirmed
   no-card $30 credit balance. GPU is a Tesla T4 provisioned through
   Modal — same GPU class as originally planned, different provider.
   This also corrects the Blueprint's Production Hosting line (item 4)
   and its "Funded by AWS Educate Student Credits" claim — see Blueprint
   v4.19 addition.
2. **Serving stack locked: vLLM.** Chosen over Ollama after a
   reliability/speed/time-constraint review (native HF checkpoint
   loading — no GGUF-conversion re-validation cost). Confirmed working
   end-to-end on Modal/T4 this session, not just decided on paper.
3. **GPU choice: T4, kept — not upgraded to a newer/pricier card.** A
   real research question (T4/Turing's lack of FlashAttention-2) was
   worth testing rather than assumed either way. Directly benchmarked:
   T4 p95 TTFT ranged **49.1ms (300-token prompt, concurrency 1) to
   273.8ms (3000-token prompt, concurrency 8)** — clearing the 500ms
   gate with 45-90% margin at every one of 9 tested cells. Per the
   research's own decision procedure (≥30% margin → don't pay the
   pricier card's premium), T4 was kept.
4. **Precision reversed: fp16, NOT 8-bit — supersedes the v4.9 addition
   below's "re-quantize to 8-bit" step.** Directly A/B tested on the
   real merged checkpoint: bitsandbytes 8-bit was **4-6x slower than
   fp16 at every cell tested**, and failed the 500ms TTFT gate at
   concurrency ≥4 in every prompt-length tier (553-793ms vs. fp16's
   49-274ms). **No quantization step exists in the production plan
   going forward.** The v4.9 addition's re-quantization instruction is
   left unedited below per this doc's no-silent-authorship rule, but is
   now superseded by this measurement.
5. **New build requirement found, previously unknown: attention
   backend must be forced on T4.** T4 (Turing, sm_75) cannot use
   FlashAttention-2 — confirmed via vLLM's own runtime log. vLLM's
   automatic fallback selects FlashInfer, which JIT-compiles kernels at
   runtime and requires `nvcc`, absent from a standard container image.
   Must explicitly set `VLLM_ATTENTION_BACKEND=TRITON_ATTN` (or build a
   container image with the full CUDA toolkit, not just the runtime) or
   engine initialization fails outright.
6. **Step 9a merge-verification gap found: the merged checkpoint has NO
   tokenizer files.** §9a/§12's verification checked `model.safetensors`
   byte count plus `config.json`/`generation_config.json`/
   `chat_template.jinja`/`MERGE_MANIFEST.json` — but never checked for
   `tokenizer.json`/`tokenizer_config.json`/vocab files, and none exist
   in the actual merge output (confirmed via direct volume listing).
   Since a LoRA merge doesn't alter the tokenizer, production loads it
   from the base repo (`Qwen/Qwen3-4B-Instruct-2507`) directly — works,
   but this was an unverified gap in Step 9a's own sign-off, not a
   documented design choice. **Still open: fix the merge/save script to
   include tokenizer files, or formally document the base-repo-tokenizer
   dependency as permanent — not yet decided which.**
7. **Benchmark's `max_model_len=8192` is NOT a production context-window
   decision.** The merged config declares `max_position_embeddings=262144`
   (Qwen3's native 256K); vLLM sizes KV cache against this by default,
   needing ~36GiB — fails on any GPU in this class. 8192 was a benchmark
   workaround only. **KOI's real production context/sliding-window size
   remains open**, per this doc's own existing note that it must be set
   empirically — not settled by this session.
8. **Not yet done: the actual production entrypoint/deployment script.**
   This session validated the platform, GPU, stack, and precision via a
   benchmark harness — it did not build the persistent serving
   deployment (scale-to-zero + pre-warm-before-demo pattern, per earlier
   research, is the intended direction, not yet implemented).

Full session narrative, complete benchmark data tables, and the
infrastructure debugging trail (path-mounting errors, tokenizer-loading
fix, KV-cache-sizing crash, attention-backend fix, an event-loop bug
that silently killed multi-cell benchmark runs): `SESSION_HANDOFF.md`
§13.

🆕 **[v4.20 ADDITION] Changelog (v4.19 → v4.20, Sep 16, 2026):** Step 9a
(LoRA merge) executed and verified complete. **Step 9 is no longer
"not started"** — the v4.19 line below is now partially superseded by
this entry; the v4.19 text itself is left unedited below per this
project's no-silent-authorship rule. Summary:

1. **Step 9a — merge — DONE, verified.** `peft.merge_and_unload()`
   applied to checkpoint-1000 (LoRA adapter) against
   `Qwen/Qwen3-4B-Instruct-2507`. Real, on-disk-verified result:
   `model.safetensors` = 8,044,981,680 bytes exactly, plus
   `config.json`, `generation_config.json`, `chat_template.jinja`,
   `MERGE_MANIFEST.json`. Committed on Kaggle (scriptVersionId
   349831123) as durable output, downloaded via browser (not the
   `kaggle kernels output` CLI — that CLI has no resume support and
   failed twice on this ~8GB transfer; browser per-file download with
   native resume succeeded). Full session record, real infrastructure
   findings (local 8GB GPU offload failure, `torchao` version conflict,
   stray 0-byte file cleanup): `SESSION_HANDOFF.md` §12.
2. **Step 9b — 8-bit requantization + `g4dn.xlarge` deployment — fully
   open.** vLLM-vs-Ollama serving-stack pick still has no default in
   canon; the exact 8-bit requantization mechanism likely depends on
   that pick (Ollama wants GGUF, vLLM doesn't). Production-hardware
   (`g4dn.xlarge`) VRAM/throughput is entirely unmeasured — Kaggle T4
   training-time numbers do not satisfy this. **Recommended first move
   for whoever picks this up: get an explicit vLLM-vs-Ollama decision
   before writing any 9b code.** Full detail: `SESSION_HANDOFF.md` §12.3.
3. **Standing citation-gap flag, found this session, not resolved by
   this addition:** this doc's own v4.19 entry below cites
   `SESSION_HANDOFF.md` §27 for full narrative — but that file's real
   content, as it existed before this session's own addition to it,
   stopped at §11. That gap is documented, not silently patched, in
   `SESSION_HANDOFF.md`'s own new §12. Treat any citation to that file
   at §13 or higher as unresolved until independently checked.

🆕 **[v4.19 ADDITION] Changelog (v4.18 → v4.19, Sep 6, 2026):** Bilingual dataset finalized at 426 examples (all 4 categories, up from 255/threat-only), joint-mixing pipeline built and executed, first real Companion LLM LoRA training run completed end-to-end (checkpoint-1000, ~4h17m on Kaggle T4), mandatory post-training diagnostic re-run twice with real results. Multiple locked technical decisions and real infrastructure findings — see new final section below (search "v4.19 ADDITION" at end of file) for full detail. Full session narrative: `SESSION_HANDOFF.md` §27. **Step 9 (merge/quantize/deploy) has NOT started** — next session's starting point.

🆕 **[v4.13 ADDITION] Changelog (v4.12 → v4.13, Sep 1, 2026):** Corrects the now-superseded "do not begin recording until synthetic fails" instruction in the Masking Dataset section below, per the Blueprint §8 item 8 gate revision (masking data now always incorporated, decoupled from Phase 6's pass/fail outcome). Full session record: `SESSION_HANDOFF.md` §20. No other change this pass.

**Target:** FastAPI, PyTorch, AWS EC2, S3/EBS Decoupling
**Reference:** `KOI_ULTIMATE_MASTER_BLUEPRINT_v4_13.md` (Strict adherence required)

🆕 **[v4.13 REFERENCE-LINE CORRECTION — Sep 1, 2026]** This file's own Reference line previously pointed to v4_12, now updated to v4_13 as part of this same version bump — both files were touched together this pass, so this is a same-version self-reference correction, not a staleness gap like the Web Avatar/UX Flows cases flagged earlier this session.

🆕 **[v4.12 ADDITION] Changelog (v4.11 → v4.12):** Same-day follow-on (Sep 1, 2026) closing the validation-split gap v4.11 flagged but left unspecified. Full session record: `SESSION_HANDOFF.md` §19. Summary, additive to Phase 3 only:
  1. **Validation split methodology locked** — conversation-level (not turn-level), stratified by source dataset (EmpatheticDialogues/ESConv independently), deterministic via fixed seed. Closes the dependency v4.11 §3 flagged as "not previously specified anywhere in canon."
  2. **Held-out test split added, same discipline as the Masking Dataset's existing 20% hold-out** — a third, permanently untouched split for final reported Companion LLM quality, never seen during training or early-stopping decisions. This was not requested by any prior version; added proactively while the split logic was already being built, per the project's own "cheap now vs. annoying to retrofit later" reasoning.
  3. **Trainer cadence-matching requirement locked** — `eval_strategy`/`save_strategy` must use identical step cadence for `load_best_model_at_end` (and therefore `EarlyStoppingCallback`) to function correctly; this is a real, silent-failure-shaped gotcha, not a stylistic note.
  4. **Reproducibility requirement added** — conversation-ID assignments for each split must be persisted to disk at generation time, not re-derived from the seed alone, since seed-determinism doesn't survive future edits to the split code itself.

🆕 **[v4.11 ADDITION] Changelog (v4.10 → v4.11):** Follow-on session (Sep 1, 2026) — Companion LLM base-model decision and a new training safeguard. Full session record: `SESSION_HANDOFF.md` §18. Summary, all additive to Phase 2 and Phase 3; nothing in Phases 0, 1a–1d, 4's existing bullets was removed or altered:
  1. **Companion LLM base model locked: `Qwen/Qwen3-4B-Instruct-2507`**, superseding the "Llama 3.1 / Gemma 2" candidate pair that stood as the working spec since early canon. Project-owner-authorized, conditional on a PoC gate before full commitment — see Phase 2 addition below for the gate criteria and Phase 2/3's superseded-text markers.
  2. **Early stopping locked as a required training-loop component** (Phase 3) — was not previously specified. Defaults to `transformers.EarlyStoppingCallback` (or TRL's equivalent), per the existing Coding-Agent Implementability principle — not hand-rolled loss-comparison logic.
  3. **New requirement surfaced by item 2:** a held-out validation split, separate from the EmpatheticDialogues/ESConv training data, is now needed to give early stopping something to monitor — not previously specified anywhere in canon.
  4. Reference line updated to point at the current Blueprint version.

🆕 **[v4.10 ADDITION] Changelog (v4.9 → v4.10):** Follow-on session (Aug 30, 2026) — avatar/bilingual-pipeline audit, Masking Dataset institute handoff, UMED corpus investigation. Full session record: `SESSION_HANDOFF.md` §17. Summary, all additive to Phase 0 and Phase 4:
  1. TTS/lip-sync sub-section (Phase 4) gets two new, previously undocumented requirements: bilingual voice routing (flagged open, not locked) and the Rhubarb-VRM viseme translation table (locked as a required build item).
  2. Phase 0's Masking Dataset status updated: filming outsourced, consent obtained, institute brief drafted but not yet sent.
  3. UMED corpus investigated as a candidate third pretraining corpus for the TSD shared trunk — status open, mirrors Blueprint §8 item 9.
  4. Reference line updated to point at the current Blueprint version.

🆕 **[v4.9 ADDITION] Changelog (v4.8 → v4.9):** Follow-on planning session (Aug 29, 2026) applying the project supervisor's coding-agent-implementability principle (see Blueprint §1 item 1, v4.9 correction) concretely across this track's phases. Full session record: `SESSION_HANDOFF.md` §16. Summary, all additive — nothing in Phases 0, 1a, 2, 3, 4's existing bullets was removed:
  1. **Phase 1:** JWKS auth verification now locked to `firebase-admin` (or equivalent vetted library) — was never specified as library-based before this pass.
  2. **Phase 1b:** streaming transport implementation locked to FastAPI-native `StreamingResponse`/`WebSocket`, not a hand-rolled framing protocol.
  3. **New Phase 1c:** Context Window & Session-History Management — implements Blueprint §4.1f (sliding window + rolling summary + retrieval recall).
  4. **New Phase 1d:** Daily Check-In Delivery — implements Blueprint §4.1g (FCM-only mobile, in-app banner web, explicitly descoped Web Push).
  5. **Phase 2:** LoRA/KV-cache correction sharpened from "may use a library" (v4.6) to a named default (`peft`, `transformers.generate()`).
  6. **Phase 3:** Training loop and model-merging script corrected — previously still specified as hand-rolled even after the v4.6 pass, missed at the time. Now default to `transformers.Trainer`/TRL `SFTTrainer` and `peft`'s `merge_and_unload()` respectively.
  7. **Phase 3:** Compute/serving stack locked toward `vLLM`/`Ollama` — closes `SESSION_HANDOFF.md` §12.3 item 5.
  8. **Phase 4:** Encoder backbone language upgraded from "pretrained backbones may be used" to "default to pretrained backbones," consistent with the new principle.
  9. **New Appendix:** Implementation-Method Defaults table, a single quick-reference surface for every default named this pass — intended as a direct reference for coding agents implementing this track, not just narrative documentation.
  10. **Explicitly unaffected this pass:** the TSD/Crisis Engine's architecture (already correctly on MISA/A3 pre-v4.9), ASR/TTS/lip-sync/RAG (already off-the-shelf pre-v4.9), and the RAG grounding layer's response schema/metadata/safety-tiering (already locked in v4.8, unaffected by this implementation-method pass).

🆕 **[v4.6 ADDITION] Target line correction:** "PyTorch (No Wrappers)" is superseded — see Blueprint §1 item 1 correction. Standard training frameworks/libraries are now permitted project-wide; PyTorch remains the base ML framework, but hand-rolling is no longer mandated. Reference doc updated to point at the actual current Blueprint version rather than a stale v4.4 pointer (a pre-existing drift found during this pass's re-audit).
**Changelog (v4.2 → v4.3):** Repo audit (Aug 2026) confirmed this track has no architectural conflicts with the VRM avatar pipeline — the `companion_state: {emotion, intensity}` response contract (§4.1) already matches exactly what both client tracks expect from `AvatarController.setEmotion(emotion, intensity)`. No content changes required in this doc; version bumped to stay aligned with the Blueprint and client tracks.

🆕 **[v4.4 ADDITION] Changelog (v4.3 → v4.4):** ML/dataset audit of the TSD Crisis Engine (Phase 4, stretch goal only). All changes below are additive: a new Phase 0 is inserted before the existing Phase 1, and new bullet points are appended within Phase 4. Phases 1–3 are unchanged from v4.3 and reproduced verbatim below.
  1. Added new **Phase 0: Repository, Firebase Init & Dataset Governance** — IEMOCAP data access request and Masking Dataset consent forms are now explicit, scheduled blockers.
  2. Phase 4: added multi-task pre-training architecture, training-time modality dropout as an ML requirement, DAIC-WOZ removal, Masking Dataset reclassification to hold-out evaluation, dual-annotation requirement, `modalities_used` + flag-omission response schema, and stratified/per-corpus evaluation reporting (in place of a domain-adversarial layer, explicitly rejected as out of scope).

🆕 **[v4.5 ADDITION] Changelog (v4.4 → v4.5):** Phase 4 is no longer a stretch goal — see Blueprint §8 item 6 for full rationale (committee defense history, supervisor rulings). This version's changes are additive only: Phase 4's framing is corrected (stretch → MVP-required), IEMOCAP sourcing guidance is updated in Phase 0, and a new RAG grounding sub-section is appended to Phase 4 for the crisis-intervention content-generation gap. Nothing in Phases 1–3 or the existing Phase 4 ML architecture (shared trunk, per-dataset heads, modality dropout, dual-annotation) changed.

---

🆕 **[v4.4 ADDITION] — new Phase, did not exist in v4.3, inserted before the original Phase 1:**

🆕 **[v4.8 ADDITION] Changelog (v4.7 → v4.8):** Full session record: `SESSION_HANDOFF.md` §15; architecture rationale: `KOI_ULTIMATE_MASTER_BLUEPRINT_v4_8.md` §1/§4.1d/§4.1e/§4.2/§8. Summary, all additive:
  1. Decision A (TSD architecture scaffolding) locked as A3 — no longer pending the PoC's A2-vs-A3 test.
  2. IEMOCAP: full official USC access obtained — Phase 0's dataset-access blocker is closed.
  3. TSD invocation model changed: automatic background check on every turn (all four modality combos, including Text-only), not only on-demand — new Phase 1 sub-requirement below.
  4. New Phase 1b: response-pipeline concurrency requirements (BLOCKING/BACKGROUND/STREAMED categorization, mandatory before implementation of any new pipeline stage).
  5. New peripheral-API allowance for ASR/TTS — **ASR model/vendor choice remains explicitly open, including self-hosted-vs-hosted-hybrid options** — do not treat this addition as a decision, only as a widened option set. TTS vendor also remains open.
  6. New TTS + lip-sync sub-section under Phase 4 (avatar two-mode support) — self-hosted lip-sync (Rhubarb) adopted; TTS vendor open.
  7. RAG grounding layer: response schema, metadata schema, and safety-tiering now locked (mirrors Blueprint §8 item 7 v4.8 additions).

---

🆕 **[v4.7 ADDITION] Changelog (v4.6 → v4.7):** Follow-on planning session (Aug 26, 2026), scoped to TSD dataset strategy and architecture-scaffolding approach. Full session record in `SESSION_HANDOFF.md` §14; full rationale in `KOI_ULTIMATE_MASTER_BLUEPRINT_v4_7.md` §4.2/§8 item 8. Summary of changes, all additive to Phase 0 and Phase 4 below:
  1. IRB/ethics sign-off removed from this track's tracked Gate 0 requirements — supervisor's responsibility, not a Phase 0 blocker for this repo going forward.
  2. Modality dropout restricted to the four locked valid combos (resolves the v4.6 open tension).
  3. TSD encoder scaffolding: MISA reference implementation adopted as a starting point (pending license check), two build variants to be tested via proof-of-concept before either is committed to.
  4. Crisis-training-data strategy: a synthetic mismatch-pair construction method (built from IEMOCAP+MELD) is now the primary candidate, tested via proof-of-concept before the self-recorded Masking Dataset is built. See new standalone document `KOI_TSD_POC_PLAN_v1.md` for the actual execution plan and pass/fail criteria — that document, not this changelog entry, is what to build against.
  5. RAG grounding layer evaluation methodology locked to VERA-MH (adapted).

## Phase 0: Repository, Firebase Init & Dataset Governance (NEW)
**Goal:** Stand up the shared prerequisites and start every externally-gated clock (data access approval, consent) before any track-specific Phase 1 work begins.
*   **Repo Setup:** Initialize the backend repo structure. Configure Firebase Auth and Firestore. Ensure the signup flow generates a 16-byte random salt at `users/{uid}.public_crypto_metadata.salt` (Blueprint §3.1 — canonical source, not Firebase Auth metadata).
*   **IEMOCAP Data Access Request (URGENT — start this week, not at Phase 4):** Draft and send the academic-use data access request to USC SAIL. Supervisor sponsor confirmed: **Dr. Rasool Bukhsh.** Given multi-week external approval timelines, this must run in parallel with Phases 1–3, not sequentially after them — it is the single largest schedule risk to the TSD stretch goal.
*   **Masking Dataset Consent Forms:** Draft a written consent form for every person recorded for the custom Masking Dataset — covering what's recorded, that it trains an ML model for this FYP, and the scope of use. Confirm with the supervisor whether COMSATS requires additional formal departmental ethics/IRB sign-off for human-subjects recording; do not assume either way.
*   **Annotation Rubric:** Before any Masking Dataset recording happens, define the dual-independent-annotation rubric (see Phase 4 below) so recording and labeling can proceed together, not as an afterthought.
*   **Gate 0 Check:** IEMOCAP request sent and consent form template approved by supervisor, before Phase 1 work is considered unblocked for the AI/Backend track.

🆕 **[v4.7 ADDITION] Correction to this Phase's blockers:** (1) The COMSATS IRB/ethics sign-off question is no longer tracked here — it is the project supervisor's responsibility to resolve, not a Gate 0 dependency for this repo. (2) The Masking Dataset consent-form and dual-annotation-rubric work below is now **conditional, not default** — see Phase 4's new dataset-strategy sub-section. A synthetic mismatch-pair construction method (built from already-licensed IEMOCAP + MELD data) is being tried first via proof-of-concept; consent forms and the annotation rubric are only actually needed if that proof-of-concept fails and the project falls back to the self-recorded Masking Dataset. Do not schedule recording sessions or consent-form distribution before that fallback is triggered.

🆕 **[v4.5 ADDITION] IEMOCAP sourcing update:** The official USC SAIL request (above) was sent and has not received a response as of this writing. Project supervisor (Dr. Rasool Bukhsh) has approved an alternate path: sourcing IEMOCAP from a validated third-party mirror (Kaggle, HuggingFace, or GitHub), with legal/licensing risk explicitly assumed by the supervisor/institution rather than the student team. **This does not remove the Gate 0 requirement — it changes what satisfies it.** Whichever source is ultimately used, before Phase 4 work depends on it: (a) document the specific source/mirror used, (b) verify it reflects the authentic IEMOCAP session/label structure (not a relabeled derivative), (c) verify it is complete — full text/audio/video modality set and full session count, not a pre-filtered subset. This promotion also means Phase 0's other three blockers (consent forms, IRB question, annotation rubric) are now MVP-blocking, not stretch-goal-only — see Blueprint §8 item 6.

🆕 **[v4.8 ADDITION] IEMOCAP status — superseded, resolved in full.** Full official access obtained directly from USC (~16GB complete dataset zip). The third-party-mirror plan above is moot — see Blueprint §8 item 6.

🆕 **[v4.10 ADDITION] Masking Dataset — filming outsourced, consent obtained, brief drafted but not yet sent.** Recording is outsourced to an external institute; consent forms are already signed via that institute's process. A recording brief (`KOI_MASKING_DATASET_INSTITUTE_BRIEF_v1.md`, covering a 2×2 congruent/incongruent × English/Urdu/code-switched design) and an internal annotation guide (`KOI_MASKING_DATASET_PREP_GUIDE_v1.md`) exist. **The brief has not yet been relayed to the institute — this is the actual next action.** Open compliance question, not yet resolved: whether the already-signed consent language covers the specific stressful-topic elicitation prompts in the brief — recommend a direct supervisor check before filming. Mirrors Blueprint §8 item 5 v4.10 addition.

🆕 **[v4.10 ADDITION] UMED corpus — candidate third pretraining corpus for the shared trunk, status open.** A real, peer-reviewed 17-hour Urdu multimodal emotion corpus (Majeed & Mujtaba, PeerJ 2025) was investigated as a potential third head alongside IEMOCAP and MELD (the existing Multi-Task Head Architecture, Blueprint §4.2, already supports this pattern without redesign). The authors' own official release does not currently contain the actual data (GitHub repo: "the complete dataset will be uploaded when the paper is published" — unfulfilled as of this writing); a third-party mirror found elsewhere is very likely unauthorized/unlicensed and should not be used. Author outreach requesting access is drafted, not yet sent. Non-blocking, not on any critical path — full detail: Blueprint §8 item 9, `SESSION_HANDOFF.md` §17.

---

🆕 **[v4.6 ADDITION] Changelog (v4.5 → v4.6):** Two things resolved in the same session, kept as one iteration by project-owner request.
  1. **Implementation-method policy change**, confirmed with project owner and supervisor — see Blueprint §1 (corrected) and `SESSION_HANDOFF.md` §13. Hand-rolled implementation is no longer required anywhere in this track, including the Companion LLM's LoRA fine-tuning and the Crisis Module's encoders/fusion layers. Standard training frameworks/libraries are permitted, provided every model stays self-hosted and self-trained. This version does **not** change the TSD architecture itself (shared trunk / S/P disentanglement / orthogonality / gated fusion, below) — that stays as locked in v4.4/v4.5; a separately-discussed alternative architecture (Tri-Subspace/SACA, from an external paper) remains unconfirmed — see `SESSION_HANDOFF.md` §13.2 for status.
  2. **Documentation-gap fix** — closes ASR/VLM/modality items actually resolved earlier in this same session but never written in until now. See Blueprint §4.1a/§4.1b/§4.1c (new) and `SESSION_HANDOFF.md` §13.4–§13.7. Modality combinations locked to four valid combos; ASR added as a scoped requirement (audio-containing combos only); VLM explicitly excluded; a pre-existing contradiction in the Modality Dropout Policy example was found and fixed (see Blueprint §4.1 for detail).

🆕 **[v4.22 ADDITION] Citation orphan flagged — the §13/§13.2/§13.4-§13.7 references in items 1-2 immediately above do NOT point to the current `SESSION_HANDOFF.md`'s actual §13 (Step 9b hosting/benchmark record, Sep 20-21 2026, or §14, doc-hygiene pass, Sep 21 2026).** This is a pre-existing dangling citation from the original Aug 29 2026 v4.9 session — whatever content originally lived at those section numbers is not locatable in the file's current structure, and this was already broken before this week's additions touched anything. Do not read the current §13/§14 as resolving what items 1-2 above cite. Status: unresolved, flagged not fixed — the original content these citations pointed to has not been located or reconstructed.

## Phase 1: Infrastructure & Authentication
**Goal:** Scaffold the secure API gateway and the optimized Docker deployment.
*   **FastAPI Boilerplate:** Set up the routing structure for `/api/v1/chat` and `/api/v1/crisis`.
*   **Firebase JWKS Auth (CRITICAL):** Implement middleware that explicitly verifies the JWT signature against Firebase's public keys. Extract identity STRICTLY from the `sub` claim. Reject JSON `user_id` payloads.

🆕 **[v4.9 ADDITION] Implementation method — locked, was never specified before this pass.** This verification MUST be implemented via the `firebase-admin` SDK (or an equivalent vetted, actively-maintained JWT/JWKS verification library) — never a hand-rolled signature check. Rationale (Blueprint §1 item 1, v4.9 correction): hand-rolled JWT verification is a classic silent-security-bug surface — algorithm-confusion attacks, expiry-check omissions, and key-rotation mishandling are all easy for a coding agent to get subtly wrong while a shallow test still passes. This is exactly the "would we actually notice" failure category the new principle exists to prevent. Use `firebase-admin`'s built-in token-verification call against Firebase's JWKS endpoint; do not manually fetch/cache/verify the JWKS keys or manually validate the JWT signature.

*   **Trust Boundary:** This backend is a **trusted plaintext-processing party**, not a blind relay. Clients decrypt `session_history` before sending it here for inference — the system is Client-Side Encryption (CSE) at rest, not E2EE. Do not build logging, error messages, or documentation that implies this service never sees message content.
*   **Docker Decoupling — Gate 1a only at this stage:** Write the `<1.5GB` Dockerfile and the `entrypoint.sh` script. The script MUST check the AWS EBS volume for existing base weights before initiating an S3 pull.

🆕 **[v4.22 ADDITION] AWS EBS/S3 mechanism retired for the actual Modal deployment.** This Phase 1 Dockerfile/Gate 1a check itself still stands (boilerplate image size). But the specific S3→EBS weight-pull mechanism does not apply to Modal — the merged checkpoint lives in a persistent Modal Volume (`koi-merged-model`, path `/vol/model`), mounted directly into the container; there is no boot-time pull-and-cache script to write for this design. See v4.22's changelog entry above (item 2) for full detail.
*   **Gate 1 Check:** Successfully authenticate a mock request using a real Firebase JWT, and build the Docker image verifying it sits under 1.5GB (Gate 1a — boilerplate only).

🆕 **[v4.8 ADDITION] Phase 1b: Response-Pipeline Concurrency & TSD Invocation Model (NEW)**
**Goal:** Establish the two locked architectural rules from Blueprint §4.1d/§4.1e before any pipeline stage (ASR, TSD, TTS, lip-sync) is implemented, so no stage gets built serially by default.
*   **TSD invocation (§4.1d):** the TSD forward pass fires automatically on every turn, using whichever of the four locked modality combos is present — including Text-only. Not gated behind an explicit client-initiated crisis-check call as the sole trigger.
*   **Concurrency categorization (§4.1e):** every pipeline stage must be explicitly labeled BLOCKING, BACKGROUND, or STREAMED before implementation. Locked table: ASR = BLOCKING (audio combos only); LLM reply = BLOCKING overall / STREAMED internally; TSD background check = BACKGROUND; RAG + intervention generation (HIGH/CRITICAL only) = BACKGROUND, own independent track; TTS = STREAMED per completed sentence; lip-sync = STREAMED/chunked, **feasibility and latency unverified — test before assuming**; Firestore/Hive sync = BACKGROUND.
*   **Structured-output ordering (CRITICAL, concrete):** in the `/api/v1/chat` structured JSON generation, `companion_state` MUST be emitted before `reply` in generation order — otherwise the avatar cannot react until the full reply text has streamed, silently defeating token-level streaming's purpose for anything the avatar visually does.
*   **Transport:** the chat endpoint must support a streamed response (SSE or WebSocket) once TTS/lip-sync chunking is implemented, not only the current atomic single-JSON-response shape.

🆕 **[v4.9 ADDITION] Transport implementation method — locked.** The streamed response above must be implemented via **FastAPI's native streaming support** — `StreamingResponse` for an SSE-style response, or FastAPI's native `WebSocket` support — not a hand-rolled chunk-framing or event-encoding protocol. Rationale (Blueprint §1 item 1, v4.9 correction / Blueprint §4.1e v4.9 addition): a hand-rolled framing layer is exactly the kind of code where a subtle bug (a malformed frame boundary, a race between partial writes) surfaces intermittently under real network conditions rather than in a local smoke test — hard for a coding agent's own quick verification to catch. A dedicated, well-maintained SSE helper library built for FastAPI/Starlette also satisfies this requirement; the constraint is "vetted transport primitive," not one specific API. This does not change the locked field-ordering requirement above (`companion_state` before `reply`) — only the transport mechanism carrying it.

*   **Gate 1b-concurrency Check (new):** verify via a mock streamed request that (a) `companion_state` arrives before `reply` completes, (b) a background TSD check does not add latency to a non-crisis turn, (c) a HIGH/CRISIS result surfaces as an independent event without delaying or rewriting the in-flight chat reply.

🆕 **[v4.9 ADDITION] Phase 1c: Context Window & Session-History Management (NEW)**
**Goal:** Implement Blueprint §4.1f — prevent `session_history` from silently exceeding the model's context budget over a long-running conversation, a real risk left unaddressed in every prior version of this document.
*   **Sliding window:** keep a bounded set of the most recent raw turns live in the per-call context. Exact turn-count/token budget is not fixed in canon — set empirically during Phase 3's latency/quality testing, per this project's PoC-first discipline (`KOI_TSD_POC_PLAN_v1.md`).
*   **Rolling summary:** when the raw-turn window nears its budget, fold the oldest turns due for eviction into a running LLM-generated summary (regenerated from the prior summary plus the evicted turns). Only the summary — not the evicted raw turns — remains in the live context going forward.
*   **Retrieval recall:** store rolling summary chunks as embeddings in the same self-hosted `sentence-transformers` index already built for the RAG grounding layer (Phase 4 below) — do not stand up a second embedding system. Retrieve an older summary chunk on demand when a user references something outside the live window.
*   **Explicitly not implemented:** self-directed, agentic memory-paging (the MemGPT pattern) — this assumes reliable multi-step tool-calling from the model itself, a heavier reliability assumption than this project's small, quantized, LoRA-adapted model should be expected to carry. Do not implement this pattern without a specific, separate decision to do so.
*   **Concurrency placement:** the summarization call is categorized **BACKGROUND** per Phase 1b's table above — it must never add latency to the reply the user is actively waiting on.
*   **Gate 1c Check (new):** run a long synthetic conversation (enough turns to force at least two summarization cycles) and confirm (a) the context sent per call never exceeds the chosen budget, (b) a fact from an early, since-evicted turn is still retrievable via the summary/embedding path, (c) summarization never blocks the visible reply. Flag any observed summary-of-summary drift for further investigation — this is an open empirical question, not assumed safe.

🆕 **[v4.9 ADDITION] Phase 1d: Daily Check-In Delivery (NEW)**
**Goal:** Implement Blueprint §4.1g — deliver `KOI_UX_FLOWS_LOCKED_v1.md` Flow 2's check-in content, which had no defined delivery mechanism in any prior canonical version.
*   **Scope, explicitly descoped for MVP:** Firebase Cloud Messaging (FCM) for the Flutter mobile client only. **No Web Push for the Web client in MVP** — Web instead shows an in-app "check-in due" indicator on next open, with content generated at that point. This is a stated, deliberate trade-off (avoids Web Push infrastructure — VAPID keys, service worker, browser-permission UX — for a feature that is UX-nice-to-have, not architecturally central), not a silent omission.
*   **Trigger mechanism:** a lightweight, managed scheduled function (e.g. a Firebase Cloud Scheduler–backed Cloud Function; do not hand-build a custom cron/polling daemon) runs at low frequency, queries for users whose stored preferred check-in hour (captured at onboarding, `KOI_UX_FLOWS_LOCKED_v1.md` Flow 1) matches the current hour in their local timezone and who have not yet been checked in today, generates the check-in message via the Companion LLM at that moment (not a pre-baked static string), and delivers via FCM.
*   **Resilience backstop only, not primary mechanism:** a client-scheduled local notification may supplement FCM delivery on mobile, but must not be relied on as the primary delivery path, given known platform-level unreliability of client-scheduled exact-time triggers across different device/OS battery-management behavior — this project has no control over that variability.
*   **Gate 1d Check (new):** confirm a scheduled check-in fires via FCM at the correct local time for a test user, confirm the Web client correctly shows the in-app indicator and generates content on next open with no push involved, and confirm no check-in fires twice in the same calendar day for the same user.

## Phase 2: Core Text LLM Engine (Local Dev)
**Goal:** Build the ML text architecture (LoRA-adapted base LLM) capable of running on the team's dev hardware (see Gate 2 note below — dev hardware is 8GB, not 6GB, as of v4.6).

🆕 **[v4.11 ADDITION] Base model — locked, superseding "Llama 3.1 / Gemma 2" below.** The Companion LLM base model is **`Qwen/Qwen3-4B-Instruct-2507`** (Apache 2.0, ~119-language multilingual coverage including Urdu, native long context). Selection rationale: strongest verified Urdu/multilingual positioning among evaluated candidates (Llama 3.1, Gemma 2, Gemma 4 E4B, Qwen3-4B) at this project's actual VRAM budget (8GB dev, T4 production), cleanest license (Apache 2.0, no custom-terms friction), and the most mature `peft`/`transformers`/TRL tooling support of the four. Gemma 4 E4B (also Apache 2.0 as of its April 2026 release) was the closest runner-up and remains the fallback candidate if Qwen3-4B fails its PoC gate below — not Llama 3.1/Gemma 2, which are now superseded for this role.
  - **Conditional, not unconditional:** this lock is contingent on the model clearing a PoC gate before full training commitment — (a) license check, (b) Urdu/Roman Urdu/code-switched reliability on the actual quantized+LoRA checkpoint (not the base model), (c) structured `companion_state`/`reply` output reliability under constrained decoding, (d) measured VRAM/throughput on the actual dev box and `g4dn.xlarge` target (not literature figures), (e) pipeline-architecture latency test against the locked sub-500ms TTFT contract if any guardrail/orchestration layer is added downstream. None of (b)–(e) have been run yet — this is a locked *candidate*, not a validated one.

🆕 **[v4.16 ADDITION — Sep 4, 2026] Real diagnostic progress on (b)/(c)/(d) this session — none formally passed; full detail in `SESSION_HANDOFF.md` §24.6.** Summary:

- **(b):** NOT run against the required LoRA-adapted checkpoint — Phase 3 hasn't happened. A RUAB-style diagnostic was run against the frozen base model instead (informative, not gate-qualifying). Real finding: threat/intimidation showed the worst, most safety-relevant degradation in Roman Urdu and code-switched conditions (pronoun/attribution confusion; one case inverted who was actually at risk) — confirmed present at both 4-bit and 8-bit precision, indicating the gap is in the model's training data, not inference config. 🆕 **Related open gap, also new this session:** Phase 3's locked SFT corpus (EmpatheticDialogues + ESConv, see this file's Phase 3 section) is English-only — completing Phase 3 as currently specified has no clear mechanism to close this gap. Needs an explicit decision (accept-and-disclose vs. add bilingual SFT data), not resolved this session.
- **(c):** a real, reproducible repetition-loop failure mode was found and root-caused (not a language-specific issue — it's a decoding-stability issue). A candidate fix (`repetition_penalty=1.15` alone, without `no_repeat_ngram_size` — the latter was found to collide mechanically with this project's own system-prompt JSON key names and was ruled out) showed clean results on a small sample at both precisions but is not yet confirmed at a sample size large enough to trust, given the original bug's own low (~11-20%) base rate.
- **(d):** measured on dev hardware (RTX 5060) at both target precisions — 4-bit: 2.58 GB peak allocated, ~14.0 tok/s; 8-bit: 4.22 GB peak allocated (throughput not fully swept). Production (`g4dn.xlarge`/T4) still entirely unmeasured — this criterion explicitly requires both.
- **(e):** still not run — no streaming implementation exists yet.

**None of (b)–(e) are formally passed by this update.** This remains a locked *candidate*, not a validated one — see `SESSION_HANDOFF.md` §24.6–24.8 for full findings and next steps.
  - **Escalation path if 4B proves insufficient on real data:** stay within the Qwen3 family (8B/14B share the same license, tokenizer, and tooling) rather than jumping to a different model family — this is a much smaller, lower-risk pivot than re-evaluating from scratch, and preserves everything already verified about Urdu coverage and licensing. Do not swap families based on unverified capability concerns alone; require the same evidence bar used to select Qwen3-4B in the first place.
  - **Original text below retained for historical traceability, per this document's append-only discipline — do not follow literally.**

*   **Memory Wrapper:** Use `bitsandbytes` strictly to load the frozen Llama 3.1 / Gemma 2 base weights in 4-bit precision.
*   **Custom LoRA:** Implement LoRA adaptation per the architecture in Blueprint §4.2: `Output = Base(X) + (X @ A @ B) * (alpha / rank)`. 🆕 **[v4.6]:** may be implemented via a standard training framework/library rather than hand-written from scratch — see Blueprint §1 item 1 (corrected). Either way, the resulting adapter weights are trained on this project's own data and served from this project's own infrastructure.

🆕 **[v4.9 ADDITION] Sharpened to a named default, superseding the "may be implemented via a standard library" framing above.** LoRA adaptation defaults to **`peft`** (`LoraConfig` + `get_peft_model`), not a hand-written `X @ A @ B` implementation. Per Blueprint §1 item 1's v4.9 correction, this is now the default target for a coding agent to implement against, not one option among several — a subtly wrong hand-written LoRA update is a silent failure mode (the model still trains, loss still looks plausible, but the adaptation is quietly wrong in a way that's very hard to catch without a trusted baseline to compare against). The mathematical specification in Blueprint §4.2 is unchanged; `peft` implements exactly this formulation.

*   **KV-Cache Inference:** Implement the causal generation loop with correct `attention_mask` concatenation to prevent drift. 🆕 **[v4.6]:** hand-rolling this loop is no longer required; a standard generation utility may be used if it correctly implements this behavior — verify explicitly rather than assuming, since drift bugs here are easy to miss either way.

🆕 **[v4.9 ADDITION] Sharpened to a named default.** Generation defaults to **`transformers`' built-in `generate()`**, not a hand-written causal generation loop. Attention-mask concatenation drift is exactly the kind of bug that passes a short smoke test and only surfaces at longer context lengths — a poor match for agent-authored code with no line-by-line human review of the tensor logic. `generate()`'s cache handling is battle-tested against this specific failure mode; use it as the default rather than reimplementing it.

*   **Emotion Mapping:** Implement the deterministic 32-to-5 dictionary to map the LLM's structured JSON output to VRoid blendshapes.
*   **Docker Gate 1b Check:** Once PyTorch, `bitsandbytes`, CUDA runtime libraries, and any additional training framework dependencies are added, re-measure image size against a realistic **<6GB** target (excluding model weights). Record this measurement explicitly — note this target may need re-verification if a heavier training framework is adopted; flag if so.

🆕 **[v4.22 ADDITION] `bitsandbytes` reference removed for the production inference image — this Gate 1b check as originally written applies to the training-time image (still accurate, training used quantized loading). The separate PRODUCTION inference image (Modal container) does NOT include `bitsandbytes` — v4.21 item 4 locked fp16 with no quantization step. Re-measure the production image against the same <6GB target using "PyTorch + CUDA runtime + vLLM" as its dependency set, not this training-image list.
*   **Gate 2 Check:** Run a 100-step micro-benchmark locally. Ensure gradients update correctly without OOM crashes on the dev GPU. 🆕 **[v4.6 ADDITION]:** dev hardware updated from the originally-planned 6GB RTX 3060 to an **8GB RTX 5060** — re-verify this benchmark against the actual current dev machine, don't assume the 6GB-era numbers still apply as a ceiling.

## Phase 3: Training & Production Deployment
**Goal:** Fine-tune the Companion LLM and deploy to the AWS EC2 production environment.
*   **Vast.ai Training:** Execute the custom Cross-Entropy training loop (masking prompt tokens to `-100`) on EmpatheticDialogues/ESConv datasets (4-bit base + 16-bit LoRA).

🆕 **[v4.9 ADDITION] Implementation method — corrected. This bullet was missed in the v4.6 pass and is still specified as hand-rolled above; that is now superseded.** The training loop defaults to **`transformers.Trainer`** or TRL's **`SFTTrainer`**, with a completion-only-loss data collator (equivalent to `DataCollatorForCompletionOnlyLM`) handling the prompt-token-masking-to-`-100` requirement — not a hand-written training loop with manually implemented loss masking. Rationale (Blueprint §1 item 1, v4.9 correction): a training loop is precisely the silent-failure-mode category this principle targets — an incorrectly masked prompt token, or a subtly wrong gradient-accumulation step, produces a model that trains, that has a loss curve that looks reasonable, and that is quietly worse than it should be, with no obvious signal pointing at the bug. The dataset target (EmpatheticDialogues/ESConv) and the 4-bit-base/16-bit-LoRA precision setup above are unchanged.

🆕 **[v4.11 ADDITION] Early stopping — locked, new requirement.** The training loop (above) must use **early stopping**, not a fixed epoch/step count run to completion regardless of validation performance. Defaults to `transformers.EarlyStoppingCallback` (or TRL `SFTTrainer`'s equivalent config), monitoring eval loss on a held-out validation split, with an explicit patience parameter — not a hand-written loss-comparison loop, consistent with the existing Coding-Agent Implementability principle (Blueprint §1 item 1) already governing every other piece of this training pipeline.
  - **New dependency this creates, not previously specified anywhere in canon:** a validation split, held out from the EmpatheticDialogues/ESConv training data (separate from the Masking Dataset's own already-locked 20% hold-out, which serves a different purpose — TSD crisis-head evaluation, not Companion LLM training). Split ratio and validation-set construction are not fixed in this document; set empirically during Phase 3 setup, consistent with this project's PoC-first discipline.
  - **Rationale:** without this, a small model on a bounded dataset is a real overfitting risk over enough epochs — early stopping is a standard, low-cost safeguard, not new scope; it was simply missing from every prior version of this Phase.

🆕 **[v4.12 ADDITION] Validation/test split methodology — locked, closes the v4.11 dependency above.**

**Three-way split, conversation-level, stratified by source, deterministic:**
- **Train / validation / test**, not just train/validation — a held-out test split is added proactively, same discipline as the Masking Dataset's existing 20% never-touched hold-out (Phase 4 above), for final reported Companion LLM quality independent of anything training or early-stopping ever saw.
- **Split at the conversation level, never the individual turn/utterance level.** Both EmpatheticDialogues and ESConv are multi-turn; splitting turns independently leaks context across train/val/test (a model that's seen earlier turns of a conversation during training has effectively already seen the conversation), producing an artificially optimistic eval loss. Whole conversations move together.
- **Stratify by source dataset**, pulling the split fraction from EmpatheticDialogues and ESConv independently rather than from the pooled total — ESConv is far smaller (~1.3K conversations vs. EmpatheticDialogues' ~25K) and is arguably the stronger signal for this project's emotional-support register specifically; a pure pooled-random split risks under/over-representing it in validation/test by chance.
- **Deterministic via a fixed seed**, but seed-determinism alone is not sufficient for reproducibility — see the persistence requirement below.

```python
def split_by_conversation_3way(dataset, conv_id_col, val_frac=0.08, test_frac=0.08, seed=42):
    conv_ids = list(set(dataset[conv_id_col]))
    conv_ids.sort()
    import random
    rng = random.Random(seed)
    rng.shuffle(conv_ids)
    n_val = int(len(conv_ids) * val_frac)
    n_test = int(len(conv_ids) * test_frac)
    val_ids = set(conv_ids[:n_val])
    test_ids = set(conv_ids[n_val:n_val + n_test])
    train_ids = set(conv_ids[n_val + n_test:])
    train_ds = dataset.filter(lambda x: x[conv_id_col] in train_ids)
    val_ds = dataset.filter(lambda x: x[conv_id_col] in val_ids)
    test_ds = dataset.filter(lambda x: x[conv_id_col] in test_ids)
    return train_ds, val_ds, test_ds
# Called independently per source (EmpatheticDialogues, ESConv), then concatenated —
# never a single pooled split across both.
```

**Test-set discipline (CRITICAL, same failure mode as the Masking Dataset hold-out):** no inference, evaluation, or metric computation against the test split until training and early stopping are fully complete and a final checkpoint is chosen. Looking at test performance mid-training — even "just to check" — converts it into a second validation set with a misleading name, and lets it silently influence hyperparameter or architecture decisions it was never supposed to touch.

**Reproducibility requirement:** the conversation-ID assignment for each split (train/val/test, per source) must be **persisted to disk at generation time** — e.g. a JSON dump of the ID sets — not re-derived from the seed alone on demand. Seed-determinism protects against reruns of *identical* code; it does not protect against a future edit to the split function itself silently reassigning conversations across splits.

**Trainer wiring — cadence-matching requirement (real gotcha, not a style note):** `EarlyStoppingCallback` depends on `load_best_model_at_end`, which requires `eval_strategy` and `save_strategy` to run on **identical step cadence** — mismatched cadence is a silent-failure-shaped bug (the callback simply won't have a valid best checkpoint to compare against at the right moments), exactly the category the Coding-Agent Implementability principle exists to catch. `eval_steps`/`save_steps` should be sized empirically against the final combined dataset size and batch/grad-accumulation configuration — target roughly 3–5 evaluations per epoch so `early_stopping_patience` corresponds to a sensible real-world window (e.g. patience=3 ≈ "no improvement for about one epoch"), not an arbitrarily twitchy or arbitrarily slow trigger.

*   **Model Merging:** Write the pre-production script to dequantize the base, merge the LoRA A/B matrices, and re-quantize the final artifact to 8-bit.

🆕 **[v4.9 ADDITION] Implementation method — corrected. Also missed in the v4.6 pass.** This script defaults to **`peft`'s `merge_and_unload()`** utility for the dequantize-merge step, not hand-written matrix-merge math. A hand-rolled merge is a silent-failure risk in exactly the same shape as the training loop above — the merged model still loads and runs, but a subtly incorrect merge produces a quietly degraded model with no obvious error to catch it. The re-quantization-to-8-bit step downstream of the merge is unaffected by this correction.

*   **EC2 Deployment:** Deploy the finalized container to the AWS `g4dn.xlarge` instance.

🆕 **[v4.22 ADDITION] Corrected — deploy to Modal (T4), not AWS EC2.** Same GPU class as originally planned; different provider, per v4.21 item 1. The container is a Modal `@app.function`/`@modal.web_server` deployment, not an EC2-hosted Docker container.

🆕 **[v4.9 ADDITION] Compute/serving stack — locked, closing `SESSION_HANDOFF.md` §12.3 item 5.** Production serving on the `g4dn.xlarge` instance defaults to **`vLLM`** or **`Ollama`** — both self-hosted (Blueprint §1 item 2 unaffected), both now favored specifically because they are off-the-shelf serving frameworks rather than a hand-rolled inference-serving loop (request batching, KV-cache management under concurrent load, queuing) — exactly the kind of infrastructure code where a subtle bug degrades throughput or correctness in ways this team does not have time to catch via dedicated load-testing. Final selection between the two is deferred to actual deployment testing on the `g4dn.xlarge` target — whichever proves simpler to stand up in practice. This closes the compute/serving-stack ambiguity that was left open through v4.5/v4.6/v4.7/v4.8. See Blueprint §5 for the mirrored addition.

*   **Latency Contract:** The "sub-500ms" target is achievable only for time-to-first-token (TTFT) under streaming, not full-generation wall-clock time (low single-digit seconds is realistic on a T4). Only TTFT is gated; full-generation time is measured and reported honestly.
*   **Gate 3 Check:** Successfully hit the live EC2 `/api/v1/chat` endpoint from a local Ngrok/Postman client and receive a sub-500ms TTFT using a streaming response; separately record and report full-generation wall-clock time as a measured (non-gating) metric.

🆕 **[v4.22 ADDITION] "live EC2" corrected — target is now the live Modal-hosted `/api/v1/chat` endpoint (FastAPI wrapping vLLM, per this addition's item 3 above), not EC2. The gate's substance (external HTTP client, sub-500ms TTFT, streaming, full-generation time recorded separately) is unchanged. STATUS: not yet passed — the in-process `AsyncLLMEngine` benchmark behind v4.21 does not satisfy this gate. See item 1 above.

🆕 **[v4.23 ADDITION] Changelog (v4.22 → v4.23, Sep 22-23, 2026):** The
FastAPI wrap called for in v4.22 was built and Gate 3 was run live.
Full session record: `SESSION_HANDOFF.md` §16. Summary:

1. **Gate 3 — measured three ways, status mixed, not cleanly closed.**
   Server-measured `latency_ms`: 42.5-50.8ms every run. Client near
   Modal's `us-east` region: 329-391ms every run. Client from Islamabad
   (the actual local-client reading Gate 3's text describes): highly
   inconsistent across two runs on identical code — 906-1546ms one run,
   453-468ms another — with Firebase auth and connection-reuse both
   directly ruled out as the cause. Best remaining explanation is
   Islamabad↔`us-east` route variance, not this application's code.
   Full numbers and the elimination trail: `SESSION_HANDOFF.md` §16
   item 3.
2. **Deployment script now exists: `chat_app.py`.** FastAPI wraps vLLM
   in-process inside a Modal `@app.cls`/`@modal.asgi_app()` container,
   per v4.22 item 3's locked shape. `companion_state`-before-`reply`
   ordering enforced via vLLM 0.13.0's `StructuredOutputsParams`.
3. **Chat-template risk (item 6 below, partial) — closed.** Merged
   checkpoint's `chat_template.jinja` confirmed byte-identical to the
   Hub tokenizer's; identical render output on a test conversation.
4. **Real, non-obvious infrastructure gotchas found this session** —
   Modal secret creation via CLI `@path` syntax does not exist and
   silently stores the literal string instead of file contents; Modal
   web endpoints cap any single request at 150s, which a cold container
   (~60-90s+ init) can approach and which breaks naive `urllib`-based
   polling clients. Full detail and fixes: `SESSION_HANDOFF.md` §16
   item 5.
5. **Still open, unchanged by this pass:** production system prompt
   (placeholder only), `session_history` window bound (item 7 below,
   still unset), the 32-class emotion taxonomy (never enumerated
   anywhere in canon), the v4.15 `chat.ts` response-shape contradiction,
   production context-window size (item 7 below). None of these are
   resolvable without Ahmad's input.

## Phase 4: Crisis Module (TSD Research Engine) — **[STRETCH GOAL — Master Phase 5, Tier 2 Research]**
**Goal:** Implement the Tri-Subspace Disentanglement architecture. Do not schedule this before Phases 1–3 are defense-ready; it is not required for MVP.

🆕 **[v4.5 ADDITION] Status correction:** The "STRETCH GOAL... not required for MVP" framing above is **superseded** — this phase is now MVP-required (Blueprint §8 item 6). The build-order guidance ("do not schedule before Phases 1–3 are defense-ready") still holds procedurally — sequencing is unchanged — but this is no longer optional scope, and its Phase 0 dependencies are now on the critical path to defense.
*   **Encoders:** Build the Text, Audio (Torchaudio MFCC), and Video (Torchvision ResNet) feature extractors. 🆕 **[v4.6]:** per Blueprint §1 item 1 (corrected), pretrained backbones and standard fine-tuning frameworks/libraries may be used for these encoders where they save development time or improve accuracy over a from-scratch implementation — not required to be hand-rolled or trained from random initialization.

🆕 **[v4.9 ADDITION] Language upgraded from "may be used" to "default."** Per Blueprint §1 item 1's v4.9 correction, pretrained backbones and standard fine-tuning libraries are now the **default** for these encoders, not merely a permitted option — consistent with the same principle already applied to the Companion LLM (Phase 2/3 above) and already implicit in the TSD module's A3/MISA scaffolding decision below. No architectural change from v4.6 — only the framing is sharpened.

🆕 **[v4.7 ADDITION] Subspace-encoder scaffolding:** the shared/private subspace split, orthogonality loss, and gated fusion layer (all unchanged, Blueprint §4.2) should be scaffolded using the MISA reference implementation (`declare-lab/MISA` / `MMSA` toolkit) rather than hand-built from a blank file — check the repo's license before writing or adapting any of its code (open item, tracked in `KOI_TSD_POC_PLAN_v1.md` Phase 0). Two variants to be tested via proof-of-concept before either is committed to full training: a hybrid (MISA's encoders + this doc's own orthogonality-only loss and gated fusion) and full-MISA (MISA's complete loss package and transformer fusion). See `KOI_TSD_POC_PLAN_v1.md` Phase 5 for the actual test.
*   **Tensor Shapes:** Enforce strict dimensionality `[B, D]` for Modality, `[B, D_s]` for Shared, and `[B, D_p]` for Private subspaces.
*   **Orthogonality Loss:** Implement the Frobenius norm constraint: `L_orth = || S^T P ||^2_F`.
*   **Gated Fusion:** Build the raw dot-product attention and sigmoid gating fusion layer.

🆕 **[v4.9 ADDITION] Cross-reference — see Blueprint §4.2 v4.9 correction.** This "Gated Fusion" bullet describes the hybrid (A2) variant's fusion mechanism, which was not selected — Decision A locked as A3 (full MISA) in v4.8. The actually-built fusion mechanism is MISA's own self-attention transformer fusion, supplied by the MISA scaffolding above, not this bullet's dot-product+sigmoid gate. This bullet is retained for historical traceability only, per this document's append-only discipline; do not implement it as the active fusion mechanism.

*   **Modality Dropout:** Ensure the forward pass handles missing binary uploads gracefully via zero-masking. Both client tracks must actually submit partial payloads on permission denial.
*   **Media Retention & Encryption:** Raw audio/video is protected by TLS-in-transit only. Delete the raw media from server storage/memory immediately after the TSD forward pass completes.
*   **Gate 4 Check:** Pass a mock multipart payload through the complete TSD pipeline, verifying the risk score outputs strictly between `[0.0 - 1.0]`. Also verify a payload with one modality zero-masked produces a valid score without crashing, and confirm no raw media persists on disk/in logs after the request completes.

🆕 **[v4.4 ADDITION] — the following items are new to Phase 4 and did not exist in v4.3:**

*   **Datasets (CRITICAL, NEW):**
    - **IEMOCAP (primary pretraining):** ~12.46 hours acted dyadic text/audio/video, USC SAIL gated access (Phase 0 blocker above). Trains the shared trunk + its own dataset-specific head.
    - **MELD (supplementary pretraining volume):** 13,709 scripted clips, ungated. Trains the shared trunk + its own dataset-specific head. Use for pipeline debugging while IEMOCAP access is pending. Weakest-evidence source of the two pretraining corpora — do not present with equal confidence to IEMOCAP results.
    - **DAIC-WOZ / E-DAIC: out of scope.** Not used. PHQ-8 clinical regression judged an unnecessary complication for this project's distress/contradiction construct (see Blueprint §4.2 for full rationale).
    - **Masking Dataset: hold-out evaluation set, not training data.** ~50–100 self-recorded clips targeting the "I'm fine" (verbal) vs. distressed tone/expression (acoustic/visual) mismatch scenario. Do NOT mix into shared-trunk pretraining batches.

🆕 **[v4.7 ADDITION] Status change — this dataset is now a conditional fallback, not the default plan.** A synthetic mismatch-pair construction method (engineered incongruent text/audio-video pairs built from IEMOCAP + MELD, requiring no new recording) is being tried first, via proof-of-concept. **Do not begin recording, consent-form distribution, or annotation-rubric drafting for this dataset until the synthetic approach has been tested and has failed to clear its evaluation bar.** Full rationale, the decision gate, and what "clears the bar" means precisely: Blueprint §8 item 8 (and its v4.7 continuation, item 8a/8b/8c), and `KOI_TSD_POC_PLAN_v1.md` (execution plan, Phase 3 and Phase 6 specifically). If the synthetic approach succeeds, this bullet — and the entire self-recorded Masking Dataset plan — is retired permanently.

🆕 **[v4.13 ADDITION — Sep 1, 2026] Superseded by a genuine architecture-gate revision — do not follow the "do not begin recording" instruction above.** Institute filming and consent were already completed ahead of Phase 6 running (institute-scheduling reasons); the gate above has been formally revised, not violated-and-ignored. Per `KOI_ULTIMATE_MASTER_BLUEPRINT_v4_13.md` §8 item 8 (v4.13 addition): **the Masking Dataset is now always incorporated as a supplementary real-data signal for the `crisis_score` head, regardless of Phase 6's outcome.** Dual-independent annotation (rubric already drafted in `KOI_MASKING_DATASET_PREP_GUIDE_v1.md`) is therefore required unconditionally, not only in the fail branch. Synthetic pairs remain the primary strategy and Phase 6 still runs as specified — what changes is only that a Phase 6 pass no longer retires the Masking Dataset plan. The original text above is retained for historical traceability only.

*   **Multi-Task Pre-training (CRITICAL, NEW):** Do not average or force-map labels across datasets. Build the model as a **shared trunk** (encoders + S/P disentanglement + gated fusion, as specified above) branching into **separate, dataset-specific classification heads** — one head trained only on IEMOCAP's native emotion labels, one trained only on MELD's native emotion labels. Each head's loss only backpropagates through batches from its own dataset.
*   **Training-Time Modality Dropout (CRITICAL, NEW):** During training, randomly zero out one or two modality tensors per batch and backpropagate through the same loss as normal. This is what actually makes the model robust to a real user denying camera/mic access — the inference-time zero-masking already specified above only prevents a crash, it does not teach the model what a zeroed input means. Both the pretraining stage and the crisis-head fine-tuning stage (below) must include this augmentation.

🆕 **[v4.6 ADDITION]** See Blueprint §4.2 for a flagged, unresolved tension between unrestricted dropout here and the locked modality-combination rules (§4.1a) — "one or two modality tensors" zeroed can produce a video-only training sample, which is an invalid inference-time combo. Not yet decided whether dropout should be restricted to the four valid combos; do not implement unrestricted dropout as if this were settled.

🆕 **[v4.7 ADDITION] Resolved.** Restrict dropout sampling to the four locked valid combos only (Text-only, Audio-only, Text+Video, Audio+Video) — do not zero out modality tensors in a way that produces Video-only or Text+Audio training samples. Implement as a fixed-set sampler; verify with a unit test asserting 100% of sampled combos fall within the locked set before this sampler feeds any real training run. See `KOI_TSD_POC_PLAN_v1.md` Phase 1 for the test spec.
*   **Crisis Head Fine-Tuning (NEW):** After shared-trunk pretraining on IEMOCAP + MELD, add a separate final `crisis_score` head. Fine-tune this head (not the shared trunk) using small-sample supervised learning on a subset of the Masking Dataset. **This head is where the "crisis" construct is actually learned** — be precise in documentation and defense material that this is small-sample fine-tuning on a bespoke dataset, not a term borrowed loosely from few-shot-learning literature. Reserve a strictly separate ~20% of the Masking Dataset that never receives a gradient update, for final evaluation only.
*   **Dual-Independent Annotation (NEW):** Every Masking Dataset clip's ground-truth crisis label must be independently assigned by at least two team members against an agreed rubric before reconciliation. This is the sole dataset the crisis construct is learned and evaluated from — its label reliability is the single point of failure for the module's headline metric.
*   **Stratified Splits & Per-Corpus Reporting (NEW — replaces a domain-adversarial layer):** Train/val/test splits must be stratified by source dataset, never randomly shuffled across corpora. Evaluation must report metrics per corpus (IEMOCAP, MELD, Masking Dataset) in addition to any aggregate figure — an aggregate-only number can hide the model learning to distinguish datasets instead of genuine affect. A gradient-reversal domain-adversarial layer was considered and explicitly rejected as out of scope for this FYP timeline; corpus bias is measured and disclosed honestly instead of engineered away.
*   **Dynamic Response Schema (NEW):** The API response MUST include `modalities_used: ["text", "audio"]`.
*   **Flag Omission (NEW):** If a modality is missing, any trigger flags dependent on it (e.g. `facial_distress` when video is absent) MUST be omitted from the JSON entirely, not defaulted to `false`.
*   **Confidence Disclosure (NEW):** Scores computed from a reduced modality set must be flagged/treated as lower-confidence than full trimodal scores — this must be reflected in any UI copy or defense material, not just internally understood.
*   **Gate 4 Check — amended:** in addition to the original Gate 4 Check above, also report evaluation results on the held-out Masking Dataset split specifically for the "verbal-affect mismatch" scenario, alongside per-corpus IEMOCAP/MELD metrics.

🆕 **[v4.5 ADDITION] — new sub-section, RAG Grounding Layer for Crisis-Intervention Content Generation:**

**Goal:** Close a previously undocumented gap — canon specifies that this module's endpoint produces `crisis_score`/`risk_category`/`trigger_flags` (a classification output), but nothing in v4.1–v4.4 specifies how the actual intervention-modal *content* shown to the user is generated. See Blueprint §8 item 7 for full rationale.
*   **Scope:** Applies only to the crisis-intervention response path (this module), not `/api/v1/chat`. When `risk_category` crosses the HIGH threshold, a retrieval step should run against a self-hosted, hand-selected corpus of clinically-sourced grounding/de-escalation/CBT-technique text, with retrieved passages injected as context into a generation step (may reuse the fine-tuned companion LLM with a distinct, crisis-specific prompt).
*   **Abstraction level:** the embedding and retrieval mechanism for this layer may use standard libraries — this was an explicit supervisor ruling, conditioned on the retrieval layer demonstrably improving output quality/latency and not destabilizing the primary system. Self-hosted-only still applies (no external embedding APIs).

🆕 **[v4.6 ADDITION] Correction to the line above:** the original framing ("unlike the primary generation engine, which must remain hand-rolled") is superseded — the primary generation engine is no longer required to be hand-rolled either, per Blueprint §1 item 1 (corrected). This module's two specific conditions remain in force regardless — (1) demonstrated improvement, not assumed benefit, and (2) self-hosted only — but they're no longer this module's *distinguishing* trait relative to the rest of the project; they're just good practice restated here for this specific layer.
*   **Candidate corpus sources (verified, not yet finalized):** AnnoMI (Public Domain, real MI sessions), CBT-Bench (CC BY-NC-4.0), MentalChat16K (MIT, real+synthetic clinical QA), WHO mhGAP / SAMHSA crisis-care guidelines (public domain). DiaCBT was checked and found not publicly downloadable — excluded unless direct author access is obtained.
*   **Open, not yet implemented:** exact response schema (new field on this endpoint vs. a separate follow-up call), and the evaluation methodology proving improvement — deferred until the retrieval mechanism exists to be tested against. See Blueprint §8 item 7 and `SESSION_HANDOFF.md` §12 for full open-item tracking.

🆕 **[v4.7 ADDITION] Resolved — evaluation methodology.** VERA-MH (open-source, clinician-built chatbot safety evaluation framework) is adopted, adapted to this project's crisis-intervention RAG scope, once the retrieval mechanism exists to evaluate. The response-schema-shape question remains open.
*   **Gate:** tracked under Gate 4-J (Blueprint §7) jointly with both client tracks' intervention-modal rendering and confidence-disclosure UI.

🆕 **[v4.8 ADDITION] RAG resolution — response schema, metadata, safety-tiering now locked (mirrors Blueprint §8 item 7 v4.8):** `intervention_content` is a new field on the crisis response, populated only above HIGH — not a separate endpoint. Retrieval chunks carry `technique`/`target_construct`/`stage`/`tone`/`source_corpus`/`safety_tier` metadata. CRITICAL-tier retrieval excludes MentalChat16K's synthetic portion, restricted to AnnoMI + WHO/SAMHSA. Brute-force cosine similarity over self-hosted `sentence-transformers` embeddings — no vector-DB infra needed at this corpus scale.

🆕 **[v4.8 ADDITION] ASR — model/vendor choice: OPEN. Do not treat anything below as a decision.**
Research this session found self-hosted Whisper's Urdu word-error-rate landing roughly in the high-20s to low-50s% range depending on code-switching, against a markedly lower figure for one tested hosted LLM-based transcriber on the same construct — but a separate study comparing self-hosted model families specifically (Whisper vs. MMS vs. Seamless-M4T) found Whisper-large the strongest performer on *conversational* Urdu specifically, which is KOI's actual use case — so the "self-hosted is clearly worse" framing is not uniformly supported across studies and needs your own PoC-style measurement, not literature alone. Candidate options, to be tested in this order:
  1. **Swap checkpoint only, no training** — try Whisper-large and/or MMS as-is against your own smoke-test audio.
  2. **Fine-tune Whisper-small/base on Urdu** — a directly relevant precedent (a related, similarly resource-constrained regional language) showed a fine-tune dropping WER from 159% zero-shot to ~27% after fine-tuning on ~17 hours of speech; Urdu starts from a much better zero-shot baseline, so the achievable improvement is plausibly larger, but unmeasured for Urdu specifically until tried.
  3. **Hybrid, narrow-scoped API fallback** — self-hosted as default, with a lightweight code-switch detector routing only genuinely mixed-language utterances to a hosted API (where the self-hosted accuracy gap is largest), keeping the trust-boundary disclosure narrower than a wholesale swap. Only relevant if options 1–2 don't clear whatever bar the team sets.
  - **If any hosted-API ASR option is ever adopted, even partially:** Blueprint §3.1a's trust-boundary disclosure must be extended to cover that specific data flow explicitly — user speech, including in exactly the crisis-adjacent moments the Masking construct targets, would be leaving KOI's own infrastructure. This must be a deliberate, disclosed decision, not an implicit one.
  - **Roman Urdu / Urdu-script text sentiment (separate from ASR):** existing public research and datasets exist for Roman Urdu sentiment classification specifically (distinct from native-script Urdu), with published accuracy in the mid-90s% range on benchmark data — but with a consistently reported caveat that inconsistent, non-standardized spelling is the real engineering obstacle, not the modeling. Recommended approach, itself open/untested against KOI's own users: a language/script detector (native Urdu vs. Roman Urdu vs. English) routing text through the appropriate normalization step before the text branch, rather than expecting the Companion LLM/TSD text encoder to absorb this variability unassisted.

🆕 **[v4.8 ADDITION] TTS + Lip-Sync (NEW sub-section) — supports the avatar's two output modes (Blueprint §3.2).**
*   **Scope:** reply text → TTS → audio; audio → lip-sync → VRM viseme timing. Both are peripheral components (Blueprint §1 item 2, corrected) — permitted to use standard tooling or a hosted API where justified, not required to be self-trained.
*   **TTS — vendor OPEN.** Piper (self-hosted, measured real-time factor ≈0.2, CPU-capable) is a strong self-hosted default on latency grounds alone; a hosted API (Azure/Google Cloud TTS/ElevenLabs-class) would need to be justified on voice quality/Urdu naturalness specifically, not speed — both land in comparable latency ranges. Run a smoke test (same shape as the existing ASR Phase 2a pattern in `KOI_TSD_POC_PLAN_v1.md`) across candidates before committing: Urdu voice quality, latency, and — if hosted — cost per character at expected demo volume (production hosting is currently $0-out-of-pocket via AWS Educate credits, which do not cover a hosted TTS bill; confirm budget coverage before committing to a paid vendor).
*   **Lip-sync — Rhubarb Lip Sync adopted** (offline, local, audio → viseme timing, no training, no GPU). Per-chunk latency and streaming feasibility are **unverified — test empirically once built**, per Blueprint §4.1e; Rhubarb's default recognizer analyzes a full audio buffer rather than a stream, so chunked/parallel operation with TTS may not be free — budget time to confirm this rather than assuming it.
*   **Streaming requirement:** TTS must synthesize per completed sentence, not wait for the full LLM reply — see Phase 1b above.

🆕 **[v4.10 ADDITION] TTS voice availability — Urdu confirmed, English pairing open.** Exactly one official Urdu Piper voice is confirmed to exist: `ur_PK-fasih-medium`, male, added to the official `rhasspy/piper-voices` repository in April 2026 — verified directly against the live repository. A previously-circulated claim of a second, female Urdu voice could not be confirmed after a direct, targeted search; treat as unconfirmed. This confirmed availability is why the male avatar ships as MVP default (Blueprint §3.2 v4.10 addition).
*   **Bilingual gap, NOT locked — flagged explicitly open:** `ur_PK-fasih-medium` is Urdu-only. KOI is an English+Urdu product, and full phrase-level TTS stitching (splitting a single sentence across two voice engines) is already out of MVP scope, deferred to the 2nd-defense cycle. A lighter-weight alternative was proposed but not confirmed: **message-level language routing** — detect whether a given reply is predominantly English or Urdu, and route the whole message to the matching Piper voice (an English voice for English replies, `ur_PK-fasih-medium` for Urdu replies), rather than mixing within one message. This does not solve genuine intra-sentence code-switching (a single mixed-language sentence still reads entirely in one voice) — that remains an accepted, disclosed MVP limitation either way. **Do not implement this as if it were locked architecture — confirm with the project owner first.**

🆕 **[v4.10 ADDITION] Lip-sync viseme-scheme mismatch — new required build item, previously undocumented.** Rhubarb's output uses the Preston Blair (Western-animation) mouth-shape scheme (labeled shapes A–H/X); VRM's standard viseme blendshapes use the five-vowel A/I/U/E/O scheme. These do not correspond 1:1 — a translation table mapping Rhubarb's output labels to whichever viseme blendshapes the target `.vrm` model exposes (check via Three-VRM's `expressionManager`) is required before lip-sync can function correctly. This is deterministic glue code, appropriately hand-rolled under the coding-agent-implementability principle (§1 item 1, v4.9) — not a risk category, just previously unaccounted-for scope. This is separate from the existing, still-open latency/chunking-feasibility flag above.
*   **Recognizer-mode language dependence:** Rhubarb's own documentation recommends its PocketSphinx recognizer for English audio and its phonetic recognizer for other languages. Reuse the same language-routing decision needed for TTS voice selection above to also drive this recognizer-mode selection — do not build a second, separate language-detection path for this.

---

🆕 **[v4.9 ADDITION] Appendix: Implementation-Method Defaults (NEW)**

A single quick-reference table for every implementation-method decision locked this pass, intended as a direct reference for a coding agent implementing this track — not just narrative documentation. This does not introduce any new architecture; every row cross-references the section where the underlying requirement is already specified.

| Component | Default implementation | Never implement as | Reference |
|---|---|---|---|
| Companion LLM LoRA adaptation | `peft` (`LoraConfig`, `get_peft_model`) | Hand-written `X @ A @ B` matrix math | Phase 2; Blueprint §4.2 |
| Companion LLM generation / KV-cache | `transformers.generate()` | Hand-written causal generation loop with manual `attention_mask` handling | Phase 2 |
| Companion LLM training loop | `transformers.Trainer` or TRL `SFTTrainer`, with a completion-only-loss collator | Hand-written training loop with manual `-100` masking | Phase 3 |
| Companion LLM early stopping | `transformers.EarlyStoppingCallback` (or TRL `SFTTrainer` equivalent), eval-loss-monitored | Hand-written loss-comparison/break logic | Phase 3, v4.11 addition |
| LoRA weight merging (pre-production) | `peft`'s `merge_and_unload()` | Hand-written dequantize/merge/re-quantize script | Phase 3 |
| Firebase JWT/JWKS verification | `firebase-admin` SDK (or equivalent vetted library) | Hand-rolled signature verification against manually-fetched JWKS keys | Phase 1 |
| Production model serving | `vLLM` or `Ollama` | Hand-rolled inference-serving loop (custom batching/queuing/cache management) | Phase 3; Blueprint §5 |
| Response-pipeline streaming transport | FastAPI native `StreamingResponse` / `WebSocket` (or a vetted SSE helper library) | Hand-rolled chunk-framing/event-encoding protocol | Phase 1b; Blueprint §4.1e |
| TSD/Crisis Engine (encoders, subspace split, losses, fusion) | Full MISA (`declare-lab/MISA` / `MMSA` toolkit), A3 | Hand-rolled subspace encoders/fusion from a blank file | Phase 4; Blueprint §4.2 |
| Video/Audio feature-extractor backbones | Pretrained Torchvision ResNet / Torchaudio MFCC pipelines | From-scratch-initialized custom feature extractors | Phase 4 |
| RAG embedding/retrieval | `sentence-transformers`, brute-force cosine similarity | Hand-rolled embedding model or custom similarity search | Phase 4 |
| ASR | Whisper (frozen, self-hosted; specific size still open) | A custom-trained transcription model | Phase 4 |
| TTS | Piper (self-hosted) or a justified hosted API (vendor open) | A custom-trained speech-synthesis model | Phase 4 |
| Lip-sync | Rhubarb Lip Sync | A hand-rolled viseme-timing algorithm | Phase 4 |
| Context-window management | Sliding window + periodic LLM-generated rolling summary + retrieval recall via existing `sentence-transformers` index | Self-directed agentic memory-paging (MemGPT-style) | Phase 1c; Blueprint §4.1f |
| Orchestration / mode-routing logic | Hand-rolled deterministic state machine | — (this is the correctly-hand-rolled category; not a coding-agent risk) | Open item — not yet locked, see `SESSION_HANDOFF.md` §16 |

**How to use this table:** if a coding agent's output for any row on the left does not match the "Default implementation" column, treat that as a finding requiring review before merging — not a stylistic preference. The "Never implement as" column names the specific failure pattern this project has explicitly rejected for that component, so a review pass can check against it directly rather than relying on general code-review judgment alone.

🆕 **[v4.15 ADDITION — Sep 3-4, 2026]** `koi-ai-engine` fully audited and rebuilt against this document's Phase 2 spec (see `SESSION_HANDOFF.md` §23.3 for full detail). Key findings: the existing codebase was built for an incompatible free-tier-hosting architecture (wrong routes, wrong model default, no real inference, no `/api/v1/` prefix at all) — not usable as a head start beyond one salvaged file (`security.py`'s JWKS auth, already correct). Rebuilt to Phase 2 scope only (not full Phase 1-3), Blueprint's locked `/api/v1/chat` schema, real Qwen3-4B-Instruct-2507 loading via `transformers`/`bitsandbytes`. Real-machine testing on Ahmad's RTX 5060 (Blackwell/`sm_120`) confirmed `torch==2.11.0+cu128` works correctly; `transformers==5.16.1` correctly recognizes the Qwen3 architecture via a live `AutoConfig` check. Tier 1 (routing/auth) and Tier 2 (tiny-model pipeline smoke test) both passed on the real machine. **PoC gate criteria (b)-(e) on the Qwen3-4B lock (line 137 above) remain entirely unrun** — the real ~8GB model has never fully downloaded; nothing this session validates real-model output quality, Urdu handling, or real throughput. 🆕 **Flagged, unresolved contradiction:** this doc's own Blueprint-sourced `/api/v1/chat` schema does not match `SESSION_HANDOFF.md` §22.4's description of the deployed `chat.ts`'s expected contract — needs `chat.ts`'s real contents to reconcile, not yet done.
🆕 [v4.17 ADDITION — Sep 5, 2026]

DECISION: Bilingual synthetic data integration method — single-stage joint
mixing (oversampled), not two-stage sequential fine-tuning.

Phase 3 SFT training will mix the locked English corpus (EmpatheticDialogues
+ ESConv, per v4.x) together with the risk-triaged Roman Urdu/code-switched
synthetic attribution dataset in ONE joint training run, with the bilingual
set oversampled to an initial target of ~5-15% of the total training mix
(exact ratio to be tuned empirically against the diagnostic re-run below,
not treated as final).

REJECTED ALTERNATIVE: two-stage sequential fine-tuning (English base to
convergence, then a second dedicated stage on the bilingual set alone).
Rejected specifically because continued narrow-task training after a model
has converged on a broader task is the documented risk condition for
emergent misalignment (Betley et al., ICML 2025) and for LoRA-specific
forgetting effects on unrelated tasks — a second isolated stage on a small,
narrow, out-of-distribution-relative-to-base dataset reproduces this
condition more closely than joint mixing does. Joint mixing was also
assessed as comparably or more effective for injecting a minority pattern,
and meaningfully faster (one training run + one eval cycle vs. two).

STANDING REQUIREMENT (applies regardless of mixing method, not new): a
held-out test split of the bilingual set, kept separate from whatever
portion is used in training, is required to measure whether the fix
actually worked post-training.

MANDATORY POST-TRAINING EVALUATION (both required, not optional):
  (a) Re-run of the §24.6-style Roman Urdu/code-switched attribution
      diagnostic against the held-out bilingual test split.
  (b) A broad, unrelated general-capability spot-check (fixed set of
      ordinary prompts outside the target domain) run before AND after
      training, as the direct mitigation for the emergent-misalignment
      risk noted above.

Data verification method for the underlying bilingual dataset itself
(separately decided, verbal-only per supervisor instruction, not yet
written to canon): base-model disagreement triage against all generated
examples, followed by a second independent model opinion (stronger
multilingual reasoning than the 4B base) on the disagreement subset only,
with three-way disagreement among base model / dataset-claimed answer /
second-model answer treated as high-risk and excluded from training.
Formal human dual-independent annotation was NOT used for this dataset,
a deviation from the dual-annotation discipline applied elsewhere in this
project (Masking Dataset). Recorded here as fact of what was decided and
by whom (Ahmad, per supervisor direction, Sep 2026 planning), not as an
endorsement of equivalence to human verification.

🆕 [v4.18 ADDITION — Sep 6, 2026]

FINAL BILINGUAL DATASET ARTIFACT: the v4.17 verification method above was
executed against the full 200-example pilot (real results: 94 confirmed-
trustworthy examples — 52 via base-model-disagreement triage, 42 via the
second-model opinion). A follow-on regeneration round, seeded on these 94
as few-shot exemplars, produced 161 additional Claude-generated examples
independently verified via a second model (Gemini) blind identification
check. Final trusted dataset: 94 + 161 = 255 examples, written to
`out/phase3_bilingual_final.jsonl` in the dataset-pipeline working
directory (not yet copied into any repo, not yet mixed into the English
corpus per the joint-mixing method above). Full derivation, real
terminal-confirmed counts, and infrastructure history: `SESSION_HANDOFF.md`
§26.1-26.6.

DEVIATION, DISCLOSED (applies to the 161-example regeneration subset only,
NOT the original 94): the base-model-disagreement triage leg (comparing
against the actual deployed Qwen3-4B-Instruct-2507) was SKIPPED for this
regeneration round, per an explicit time-priority decision (Ahmad, this
session). These 161 examples are verified only via cross-model agreement
(generated by one model, independently checked by a different model),
never confirmed against whether the actual production model also fails on
them specifically. Recorded as a real, scoped deviation for this
regeneration round — not a redefinition of the base v4.17 method for any
future dataset work, which should still include the base-model leg unless
explicitly re-decided.

STANDING METHODOLOGICAL REQUIREMENT, NEW THIS PASS: any cross-model
verification scheme used on this project must confirm the checking model
is NOT the same model (or closely related family) that generated the
claim under review. Real finding this session: an initial regeneration
batch showed a 91.4% cross-model "agreement" rate that looked like strong
validation, but broke down by source to reveal a same-model self-check
(one generator's output checked by itself) scoring a suspicious 100.0%
(255/255) — not genuine signal — versus a genuinely independent check
scoring a believable 80.5% (161/200) with real disagreement present. The
255 self-checked examples were excluded from the trusted set entirely
(shelved, not deleted — `new_batches/` in the dataset-pipeline directory —
pending a future genuinely-independent re-verification round if more data
is needed). This requirement applies to any future verification design on
this project, not only the instance that surfaced it — same underlying
reasoning as this document's existing Qalb-over-same-family-Qwen choice
for the original second-model opinion.

🆕 [v4.19 ADDITION — Sep 6, 2026]

FINAL BILINGUAL DATASET, CORRECTED AND EXPANDED: v4.18's 255-example
figure is superseded. Real final count: **426 examples across all 4
§24.6 categories** — 306 threat_intimidation (255 original + 51 new
Roman-Urdu-weighted supplement), 44 passive_si, 37 psych_distress, 39
coercion_manipulation. Split 361 train / 65 test, held out, stratified
by category, seed=42, index assignment persisted to disk
(`bilingual_split_assignment.json`) per the v4.12 reproducibility
requirement. Full derivation: `SESSION_HANDOFF.md` §27.1-27.3.

CATEGORY-BUG-STATUS CORRECTION, IMPORTANT: an earlier working assumption
this session (that all 4 categories were bugged per §24.6) was WRONG and
is corrected here. The real §24.6 diagnostic text states coercion_
manipulation showed "no degradation found across all three language
conditions; only category where this held." Only 3 of 4 categories are
actually confirmed-bugged: threat_intimidation (worst, confirmed
attribution inversion), passive_si (subtler, engagement-quality
failure), psych_distress (Roman-Urdu-specific thinness). The 39
coercion_manipulation examples were generated and kept anyway (Ahmad's
explicit call) for broader mix coverage, not because the category needed
fixing — do not cite coercion_manipulation as a "fixed bug" in defense
material.

ENGLISH CORPUS — REAL VERIFIED COUNTS, CORRECTING THE ~25K APPROXIMATION:
ESConv: 1,300 conversations (official `thu-coai/Emotional-Support-
Conversation` repo, git-verified, not a mirror). EmpatheticDialogues:
**24,850 conversations** (17,844 train / 2,770 valid / 2,547 test — the
original authors' pre-existing split, kept as-is, see decision below) —
this is the corrected count AFTER fixing a real CSV parsing bug (below);
the pre-fix buggy parse undercounted at 23,149, which is what made the
canon's "~25K" figure look ~7% off until the bug was found.

REAL BUG FOUND AND FIXED — EmpatheticDialogues CSV parsing: the released
CSV pre-escapes literal commas as `_comma_` specifically so a naive
comma-split is safe, but crowdworker-written utterance text still
contains unpaired literal double-quote characters (natural writing, e.g.
mid-sentence quotation marks). Python's default `csv.reader` treats a
bare `"` as "enter quoted-field mode," and an unmatched one causes it to
swallow everything — including real row/field boundaries — until the
next stray `"` appears, sometimes many rows later (observed: one
"utterance" field ballooning to 107,465 characters). Fix: disable quote
interpretation entirely since real commas are already safe —
`csv.reader(f, quoting=csv.QUOTE_NONE)`. Reusable finding for any future
CSV ingestion on this project or others using the same `_comma_`-escaping
convention.

LOCKED DECISION — split-methodology divergence between the two English
sources, deliberate, not an inconsistency: EmpatheticDialogues keeps its
**original authors' pre-existing train/valid/test split** as-is.
ESConv — which has no native split — gets the v4.12-locked custom
conversation-level stratified split. Rationale: reusing a previously
published, benchmarked, leak-tested split is the "off-the-shelf"
choice under this document's own Coding-Agent Implementability
Principle (§1 item 1); re-splitting a large, already-good split from
scratch is the kind of silent-failure-risk hand-rolling that principle
exists to discourage. `build_training_mix.py` implements both accordingly.

CONVERSATION-TO-TRAINING-EXAMPLE METHOD, NOW EXPLICIT (previously only
implied by the completion-only-loss collator, v4.9): **whole conversation
= one training example.** Every turn of a multi-turn ESConv/
EmpatheticDialogues conversation stays in a single `{"messages": [...]}`
example; the completion-only-loss mechanism masks non-assistant tokens
and computes loss across ALL assistant turns in that one sequence
simultaneously. NOT per-turn-exploded examples (rejected: would multiply
ESConv's up-to-120-turn conversations ~30x with heavily redundant
re-encoded context, no signal gain). Real finding requiring a fix before
this worked correctly: raw conversations don't always alternate cleanly
(ESConv sometimes opens with the supporter's greeting before the
seeker's first real turn) — `normalize_alternation()` in
`build_training_mix.py` merges consecutive same-role turns and drops a
leading assistant-only greeting (carries no completion-loss signal
without a preceding user turn) before this method is applied.

`max_seq_length` LOCKED AT 512, NOT 2048 — real, disclosed tradeoff, not
an oversight. Real percentile data (own tokenizer/word-count-based,
this session): EmpatheticDialogues p99 ≈148 words (~192 rough tokens),
p100 ≈373 words — trivially short, 100% covered at either length.
ESConv p99 ≈1,084 words (~1,409 rough tokens), p100 ≈1,895 words
(~2,463 rough tokens) — 2048 would have covered ESConv at ~99%+; **512
was chosen instead purely for training-speed reasons discovered this
session** (see loss_type finding below — the full-vocabulary softmax
cost scales with sequence length and dominated wall-clock time once
`chunked_nll` had to be disabled). Truncation policy: drop the OLDEST
(user, assistant) turn-pair first, repeatedly, until the conversation
fits — preserves the most recent context, never breaks role
alternation. Real cost: a meaningful minority of ESConv's longer
conversations lose early context under 512 that they'd have kept under
2048 — acceptable given the actual constraint (compute time), not zero-cost.

REAL INFRASTRUCTURE FINDINGS, TRL/transformers VERSION CHURN (Kaggle
T4, `trl==1.12.0` as installed this session — pin your own version and
re-verify rather than trusting these as permanent):
- `DataCollatorForCompletionOnlyLM` no longer exists in this TRL
  version. Replaced by `SFTConfig(assistant_only_loss=True)`, which
  infers assistant-turn boundaries from the tokenizer's own chat
  template automatically when the dataset has a `messages` column.
  Verified working via a direct label-mask check (51/117 tokens
  loss-contributing on a real sample) before trusting it for a full run.
- `SFTConfig`'s `max_seq_length` parameter was renamed `max_length` in
  this version. `logging_dir` was silently dropped as an unsupported
  parameter (TensorBoard logs fall back to nesting inside `output_dir`).
- **`SFTTrainer`'s default `loss_type="chunked_nll"` is broken for
  4-bit-quantized PEFT/QLoRA models in this version** —
  `_patch_chunked_ce_lm_head` throws `AttributeError:
  'functools.partial' object has no attribute '__func__'` at trainer
  construction. Fix, confirmed by reading TRL's own current docs:
  `loss_type="nll"` falls back to the standard (unchunked) path. Cost:
  losing the chunked path's memory/speed optimization is the direct
  cause of the max_seq_length=512 tradeoff above.
- Kaggle's `GPU T4 x2` accelerator + `device_map="auto"` (which already
  does model-parallel layer sharding across both GPUs) conflicts with
  `Trainer`'s automatic `DataParallel` wrapping (a different, competing
  parallelism strategy) — produces a device-mismatch `RuntimeError` on
  the first backward pass. Fix: force single-GPU visibility,
  `os.environ["CUDA_VISIBLE_DEVICES"] = "0"`, set before any other
  import touches `torch`/CUDA.
- **Most load-bearing fix of the session, root cause never fully
  isolated:** `fp16=True` in `SFTConfig` (matching
  `bnb_4bit_compute_dtype=torch.float16`, the textbook-correct QLoRA
  setting per multiple real reference implementations) reliably threw
  `NotImplementedError: "_amp_foreach_non_finite_check_and_unscale_cuda"
  not implemented for 'BFloat16'` during gradient clipping — even after
  confirming zero bf16 parameters existed anywhere in the model and
  `trainer.accelerator.mixed_precision` printed `'fp16'` correctly. Real
  fix, confirmed working end-to-end: **`fp16=False` AND `bf16=False`
  together** — this fully disables `Trainer`'s own AMP/`GradScaler`
  wrapper, relying only on the quantization config's
  `bnb_4bit_compute_dtype` for reduced-precision compute. Treat as an
  environment/version-specific QLoRA gotcha to re-check on any future
  TRL/transformers upgrade, not a settled fact about fp16 in general.
- Kaggle interactive-session data-loss incident: a fully completed
  training run's saved adapter was lost because the interactive
  session's `/kaggle/working` filesystem is ephemeral and was never
  downloaded or persisted before the session lapsed — a printed `"DONE"`
  statement is NOT proof of a durable save. **Standing practice going
  forward for any Kaggle run whose output must survive: run via "Save
  Version → Save & Run All (Commit)", not the interactive session, and
  verify the save explicitly** (`os.listdir(OUTPUT_DIR)` + an assert
  checking for `adapter_model.safetensors`, not just trusting a print
  statement) immediately after `trainer.save_model()`.

FIRST REAL COMPANION LLM TRAINING RUN — COMPLETED, real results, not
projected. Config: `max_steps=1000`, eval/save every 200 steps,
effective batch size 16 (`per_device_train_batch_size=4`,
`gradient_accumulation_steps=4`), `gradient_checkpointing=True`,
`fp16=False`/`bf16=False` (per finding above), `loss_type="nll"`,
`assistant_only_loss=True`, `max_length=512`,
`bilingual_oversample_frac=0.08` (~1,793 oversampled bilingual rows in
a 22,416-example total training mix — 0.08 is a placeholder within the
locked 5-15% range, NOT re-tuned/optimized this session, a disclosed
judgment call weighing repetition-driven memorization risk against
bug-fix signal strength given only 361 unique bilingual examples). Real
wall-clock: 4h17m43s, Kaggle T4 (single-GPU forced). Real loss
trajectory: validation loss improved monotonically at every logged
checkpoint (step 200: 2.138 → step 1000: 2.086), early stopping never
triggered, some train/val gap widening by the end (early shape of
overfitting, not yet realized — a real reason not to chase a 3rd,
longer run without diagnostic evidence it's needed).

`best_model_checkpoint` SELECTION ANOMALY, UNRESOLVED, FLAGGED NOT
EXPLAINED: `trainer_state.json` recorded checkpoint-400 (val_loss
2.115) as best, despite checkpoint-1000 (val_loss 2.086) being lower in
the same run's own printed loss table. Root cause not diagnosed this
session — worked around pragmatically by manually pointing the
diagnostic harness at checkpoint-1000 directly rather than trusting the
auto-selected "best" checkpoint. Anyone re-running this pipeline should
NOT assume `best_model_checkpoint` is reliable without a manual
cross-check against the full loss table.

MANDATORY POST-TRAINING DIAGNOSTIC — RUN, TWICE, REAL RESULTS (not a
formality — this is the locked v4.17 requirement (a) actually
executed). Custom eval harness built (`step8_diagnostic_harness.py`):
base-vs-fine-tuned comparison across all 65 held-out bilingual test
examples plus a 5-prompt general-capability spot-check, side-by-side
text output for manual review (matching how the original §24.6
diagnostic was itself conducted — a human judgment call on attribution
correctness, not an automated score).

- **checkpoint-400 run:** real, meaningful improvement in several
  categories, BUT surfaced a genuine regression not present in the base
  model — degenerate token-repetition-loop generation on 3 of the
  hardest Roman-Urdu threat_intimidation examples (e.g. one word
  repeated 20+ times instead of a real answer). Base model never did
  this on the same prompts (rambling/wrong, but never degenerate).
- **checkpoint-1000 + `repetition_penalty=1.15` at inference** (the
  documented candidate fix already flagged open in §26.9 item 5,
  applied together with the checkpoint switch — root cause not
  separately isolated, but the combination is confirmed working):
  repetition-loop failures eliminated in every example checked. Real
  per-category read (manual review): passive_si 7/7 correct,
  coercion_manipulation 5/6 (both step-8/checkpoint-400 inversions now
  correct), threat_intimidation hard Roman-Urdu subset ~8/10 (up from
  4/10 at checkpoint-400), threat_intimidation easier English-templated
  subset ~34/36 (unchanged, was already strong), psych_distress 4/6
  (unchanged — no improvement, one inversion and one non-answer remain).
- **New problem found, not resolved:** one hallucinated entity ("Tara,"
  not present anywhere in the source scenario) appeared in a
  psych_distress response at checkpoint-1000 — a different, arguably
  worse failure mode than misattribution between real entities in the
  scenario. Not chased further this session given the 14-day timeline.
- General-capability spot-check: base and fine-tuned gave IDENTICAL
  word-for-word output on all 5 ordinary prompts — reassuring re: no
  gross capability loss, but a thin test (5 simple factual prompts,
  greedy decoding) and should not be over-cited as proof of preserved
  capability without a broader check later.

LOCKED, THIS SESSION — production inference config going forward:
**checkpoint-1000 + `repetition_penalty=1.15`.** Known, disclosed
limitations carried forward rather than chased further: occasional
hallucinated entities, inconsistent reasoning coherence even where the
final attribution answer is correct, the unresolved
`best_model_checkpoint` selection anomaly above. State these plainly in
defense material — this is a real, demonstrable improvement over base,
not a claim of a fully-solved bug.

`repetition_penalty=1.15` STATUS UPDATE: §26.9 item 5 ("needs a real,
larger-sample confirmation run") is now partially addressed — confirmed
effective against the full 65-example held-out set in this session's
diagnostic, real evidence rather than a candidate guess. Not yet an
independently-designed large-N ablation isolating this parameter alone
from the checkpoint-1000 switch — do not over-claim full resolution.

NOT STARTED, explicit next-session starting point (Step 9): merge LoRA
(checkpoint-1000) into the base model via `peft.merge_and_unload()`,
requantize the merged model to 8-bit for production, deploy to the
locked AWS EC2 `g4dn.xlarge` (Docker, vLLM or Ollama — final pick still
open, entrypoint script, sub-500ms TTFT streaming gate test per this
doc's locked deployment gate). Production-hardware VRAM/throughput
measurement on `g4dn.xlarge` (carried from §26.9 item 6) remains
entirely open — this session's Kaggle-T4-based training does not
satisfy it. Full narrative, real terminal-verified specifics, and
standing instructions for the next chat: `SESSION_HANDOFF.md` §27.


---

🆕 **[v4.24 ADDITION — Oct 11, 2026] Changelog (v4.23 → v4.24): RAG Grounding Layer (Phase 4 sub-section) — implementation status, plan and gates.** **Nothing above was edited or removed.** Full state and resume point: `KOI_RAG_SEGMENT_STATE_v1.md`. Architectural flags and contradictions: `KOI_ULTIMATE_MASTER_BLUEPRINT_v4_13.md` v4.24 addition. Session record: `SESSION_HANDOFF.md` §18.

**Label note:** v4.23 is used twice across canon for different content (this file: Gate 3 live measurement; Blueprint: TSD test-cache fix). v4.24 is used in both files for this RAG addition. This file's top changelog stack is stale (shows v4.22).

**Status key:** LOCKED = Ahmad confirmed; PROPOSED = recommendation, unconfirmed; OPEN = undecided.

**1. Where the RAG prototype stands (partly built, not finished).**
- Built: BM25 + dense (`sentence-transformers/all-MiniLM-L6-v2`) + RRF (k=60) hybrid retriever, exact cosine, no vector DB; chunked corpus of 6,852 chunks (AnnoMI 6,826, WHO mhGAP 5, SAMHSA 14, mhGAP-HIG-PK 7); `language_detector.py`; 29-query dev set, 10-query holdout (2 negatives), gate-calibration script with an explicit "not validated" verdict. Delivered as `koi_rag_bilingual.zip`; real path on the dev machine `E:\Koi\Koi-App\repos\koi-ai-engine\rag_prototype\`.
- **Known defect:** eligibility is applied after top-k retrieval; move it before ranking (including the Urdu review gate).
- **Not built:** multilingual embedding comparison, ablation harness, framework wrapper, diagnosis/grounding validator, offline egress audit, run manifest, CRITICAL response bank.

**2. Locked behavior (confirmed in session).** RAG runs only on the crisis path at `risk_category` >= HIGH, never after every chat turn; extractive-first output; sufficiency gate on cosine + margin; deterministic code-level fallback; claim verification; HIGH = gate may operate, labeled conservative-not-calibrated; **CRITICAL = always fail closed to the deterministic fallback (gate in shadow mode)**; Urdu chunks `pending-native-review` ineligible at CRITICAL; diagnosis control is enforcement (clinician-only tagging for criteria/dosing chunks + output validator, fail-closed), not retrieval.

**3. PROPOSED (not confirmed).**
- Haystack for the pipeline; gates and validator as plain tested Python wrapped as custom components; regression test against the frozen current pipeline. Rationale and caveats (no head-to-head evidence; convention-and-testability choice): Blueprint v4.24 item 8.
- Agentic scope: hybrid + gated + **one bounded corrective retry** (rewrite query once, retrieve again, else fallback); no Self-RAG; no open-ended agent loop. Keep the retry only if it measurably helps on the dev set; otherwise report that it did not and drop it.
- Appendix row "RAG embedding/retrieval" (default `sentence-transformers`, brute-force cosine; never hand-rolled): a Haystack-wrapped implementation using the same self-hosted `sentence-transformers` model and exact cosine would be consistent with that row's intent. Not changed here.

**4. Week plan (Claude's estimate, unsourced).** D1 contract draft + mock endpoint, pre-filter fix, reference freeze; D2 multilingual embedding comparison (**run locally by Ahmad** — the sandbox cannot download models); D3 ablation harness; D4 Haystack components + regression; D5 validator, egress audit, run manifest; D6 swap mock → real pipeline, integration with client builds; D7 decision record, limitations, mock defense. Cut order if late: remaining mhGAP modules → NLI half of the validator → reranker ablation. Never cut: pre-filter, multilingual test, fail-closed CRITICAL.

**5. Gates for this sub-section (proposed additions to Gate 4-J's backend half).**
- Regression: Haystack pipeline top-k and gate outcomes match the frozen reference on the dev set (documented, justified differences only).
- A CRITICAL mock request returns the deterministic fallback with `source: "fallback"` and never a retrieved span.
- A sub-HIGH request returns **no** `intervention_content` (flag-omission philosophy).
- Offline egress audit passes with telemetry disabled in the launching process.
- VERA-MH adapted evaluation (LOCKED v4.7) is still **not run**; "demonstrated improvement" (Blueprint §8 item 7 condition (b)) is therefore **not yet demonstrated**.

**6. Cross-track dependency not yet propagated.** If the DRAFT `intervention_content` contract (`KOI_RAG_SEGMENT_STATE_v1.md` §8) is adopted, both client tracks need a tagged addition (render `source: grounded|fallback` through the Confidence Disclosure treatment; handle `language`; omit-when-below-HIGH). Not done — contract unconfirmed.

**7. Honest limitations to carry into defense material.** Gate not statistically validated (0/6 false accepts → one-sided 95% upper bound 39.3%; ≥ 29 independent negatives needed to certify ≤ 10%); MiniLM is English-oriented and Urdu / Roman Urdu / code-switched retrieval quality is **unmeasured**; Urdu chunks lack native-speaker verification; corpus differs from the four-corpus set locked in the Blueprint; AnnoMI declares no license (supervisor-approved, non-commercial).

---

🆕 **[v4.26 ADDITION — Oct 12, 2026] Changelog (v4.24 → v4.26): Phase 4 (TSD Crisis Module) and Appendix — superseded-text list after Phase 5 item 9 closure.** **Nothing above was edited or removed.** Chat-generated; **unverified until Ahmad confirms this file was swapped into the Project.** Detail: `claude/KOI_TSD_ITEM9_CLOSURE_v1.md` §5 R3 and Addendum A1; Blueprint v4.26 addition; `KOI_TSD_POC_PLAN_v1.md` v1.10 addition; `SESSION_HANDOFF.md` §28. Label note: v4.25 is skipped (already used in the Web and Flutter track files for different content).

**1. R3 — text in this file that the real Phase 5 results supersede (redaction by supersession).**

| Location | Original says | Controls now |
|---|---|---|
| Appendix: Implementation-Method Defaults, row "TSD/Crisis Engine (encoders, subspace split, losses, fusion)" | "Full MISA (`declare-lab/MISA` / `MMSA` toolkit), A3" | A3 and A2 failed real held-out validation (PoC v1.7 item 3). Working architecture: TFN (outer-product fusion) + self-paced curriculum + multi-seed ensemble (Blueprint v4.18; PoC v1.7 items 4–5) |
| Phase 4 Goal | "Implement the Tri-Subspace Disentanglement architecture." | There is no shared/private disentanglement in the working architecture (Blueprint v4.18: TFN has "no shared/private disentanglement at all") |
| Phase 4 bullet "Encoders" | "Audio (Torchaudio MFCC)" | Audio = `speechbrain/emotion-recognition-wav2vec2-IEMOCAP` (Apache-2.0, 768-d); text = `michellejieli/emotion_text_classifier` (768-d, no verified license — used under supervisor-assumed risk); video = ResNet-50 frozen (2048-d). PoC v1.7 item 2 |
| Phase 4 bullets "Tensor Shapes", "Orthogonality Loss", "Gated Fusion", and the v4.7 "Subspace-encoder scaffolding" note (MISA reference implementation) | `[B, D_s]` / `[B, D_p]` shapes; `L_orth = \|\| S^T P \|\|^2_F`; dot-product + sigmoid gate (already marked superseded by the v4.9 cross-reference in favour of MISA self-attention); scaffold on MISA | Superseded by TFN: plain cross-entropy, no CMD / difference / reconstruction term. **TFN's projection sizes are not recorded in any Project file** (scripts live outside the Project) |

**2. NOT superseded — stated so this list is not over-read [PROPOSED reading, needs Ahmad].** PoC v1.7 records TFN as trained and evaluated on **MELD only, 7-class, with all three modalities together**. Nothing in the Project records TFN being trained under this track's other Phase 4 requirements: shared-trunk pretraining on IEMOCAP + MELD with per-dataset heads, training-time modality dropout restricted to the four locked combos, the final `crisis_score` head, or fine-tuning on the Masking Dataset. Those bullets remain the specification; they are **unexecuted on the TFN architecture**, not retired.

**3. Unaffected.** Phases 0–3 and 1b–1d (Companion LLM, auth, streaming, deployment), the RAG sub-section, and the v4.22–v4.24 additions above are not touched by this entry.

**4. Phase 4 gate.** Gate 4 Check and the PoC plan's Phases 3, 4 and 6 are still the path to a `crisis_score`; none is recorded as started (closure O9). Phase 6 is estimated "~1 week+" by the PoC plan's own Summary Table; the defense is Oct 17, 2026 — it will not complete before then and must be disclosed as not run.

---

🆕 **[v4.27 ADDITION — Oct 12, 2026] Changelog (v4.26 → v4.27): RAG Grounding Layer — build status, evaluation results, plan to the 16 Oct deadline.** **Nothing above was edited or removed.** Full state: `KOI_RAG_SEGMENT_STATE_v1.md` v4.27 addition. Architectural conflicts: Blueprint v4.27 addition. Session record: `SESSION_HANDOFF.md` §29. Chat-generated; unverified until Ahmad confirms it was saved.

**Label note:** v4.25 is used only in the Web and Flutter tracks (Oct 12). v4.26 is already used further up in this file for a different subsystem (Phase 4 / TSD). This addition uses **v4.27**, checked against the live file on Oct 12 (no prior use).

**1. Status updates to the v4.24 RAG addition above (retained as written).**
- §1 "Known defect" (eligibility after top-k) — **fixed**; `test_prefilter.py` passes.
- §3 Haystack — **approved by Ahmad**; not built. Agentic scope (one bounded retry) — not confirmed, not built.
- §6 cross-track dependency — **contract confirmed and propagated** to Web/Flutter (v4.25). New dependency: **items ≤ 3** per response (Ahmad's selection) — noted in the Web/Flutter tracks' v4.27 additions (if swapped in).
- §7 limitations — "Urdu / Roman Urdu / code-switched retrieval quality is **unmeasured**" is superseded: now measured on LLM-labelled synthetic queries (item 3 below). Still not measured on real users.

**2. Built (delivered to Ahmad as zips; on his machine under `rag_prototype\`, not in this Project).**
- `scripts/retrieval_pipeline.py`: pre-filter; `tokenize_unicode` + empty-token guard; **default `bm25_tokenizer="unicode"` — measured to hurt Latin-script queries, change pending** (item 4).
- `eval/load_labels.py` → generated `eval/multilingual_queries.py` (133 positives, 83 negatives, 8 ambiguous; dev only). Labels: two blind ChatGPT runs + Claude adjudication under Ahmad's delegation. Holdout (96 rows) untouched.
- Harnesses: `embedder_comparison.py`, `ablation.py`, `diagnose_handlabelled.py`, `super_run.py` (all pools × systems × metrics, pre-registered rules A–G, scenario-cluster bootstrap + exact McNemar, Hit@k and true Recall@k reported separately), `aliases.py`. Unit/plumbing tests pass with a stand-in encoder; real runs are local only (the build sandbox cannot download models).
- Earlier reports' "R@k" was **Hit@k** (any gold in top-k); `super_run.py` now reports both.

**3. Measured (Ahmad's machine, `eval/results/super_run_20261012_072513.json`; dev split; numbers in the state file §3).** Full-pool multilingual retrieval: Hit@3 0–4% (AnnoMI crowding). Guideline-only dense: Hit@3 38–60%. Fixed 3-chunk bundle: 92% Hit@3. kNN router: Hit@1 55–62%, Hit@3 83–86%, AUC 0.70–0.82, FAR at 80% coverage 31–55%. Unicode-word BM25 vs dense, Roman Urdu Hit@3: −29 to −53 points. Embedders not separable on this data; pre-registered tie-break = multilingual-e5-small.

**4. Implementation plan — items marked * were decided by Claude under Ahmad's delegation (Oct 12: "choose the best for each… i trust and back") [DELEGATED].**
1. ~~Run v2 sweep~~ done (me5-small): rule F — fusion worse than kNN, dropped; rule G — 40% coverage, accepted Hit@1 64% / Hit@3 91%, FAR 6% [2–14], threshold 0.5709 (dev-fitted).
2. \* HIGH eligibility = 22 guideline chunks (drop `EXPERT_SUPPORT_STRATEGY` from `ELIGIBLE_ROLES_BY_TIER["HIGH"]`; exclude US-988 chunks). Conflicts with Blueprint §8 item 7 v4.8 — needs explicit sign-off.
3. \* Embedder: multilingual-e5-small (`passage: ` / `query: ` prefixes).
4. \* BM25 only when the query contains Arabic script; dense otherwise.
5. kNN router (labelled dev queries as the example store; negatives vote "no match") + gate threshold from rule G; items ≤ 3; tests.
6. One-shot holdout run (rule E) with a re-run lock; report whatever it says.
7. Haystack components wrapping the above + regression test vs the plain pipeline; `HAYSTACK_TELEMETRY_ENABLED=False` in the launching process + offline egress audit.
8. Lexical-veto validator; ADR; swap the mock endpoint for the real pipeline.
Cut order if late: Haystack wrapper's extras → validator NLI half. Never cut: fail-closed CRITICAL, pre-filter, holdout run, honest limitations.

**5. Gates (adds to v4.24 §5; still proposed, not in Blueprint §7).** Regression: Haystack output = plain pipeline output on the dev set. Holdout: one run, reported with CIs. Gate: false-accept rate on negatives reported with an exact CI at the chosen operating point — **not** described as validated unless its upper bound supports it.
