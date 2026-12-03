KOI ADR-001 — Crisis-Intervention Retrieval: Design, Framework, Evidence (v1)

Written: Oct 12, 2026 (Ahmad Suleman + Claude). Status: chat-generated; unverified until Ahmad confirms it was saved. Scope: intervention_content on /api/v1/crisis at risk_category ≥ HIGH only. Source of every fact below: KOI_RAG_SEGMENT_STATE_v1.md (v4.27 and v4.28 additions) unless stated. Tags: [LOCKED] Ahmad confirmed; [DELEGATED] Claude decided under Ahmad's explicit delegation, not separately reviewed; [RUN] measured on Ahmad's machine.

1. Context
The crisis endpoint scores risk but canon did not say how the content shown to the user is produced; ungrounded generated text is a safety and defensibility risk (Blueprint §8 item 7).
The committee called the earlier plain-Python pipeline "too simple" and "not standard"; the supervisor asked for low latency, no hallucination, no self-diagnosis, and grounding (state file §2).
Constraints: self-hosted only (Blueprint §1 item 2); bilingual users who also type Roman Urdu and code-switched text; the RAG corpus is frozen after the defense [LOCKED]; deadline 16 Oct 2026 [LOCKED].
2. Decision
Extractive, gated, fail-closed [LOCKED]: return vetted guideline passages (≤ 3, [LOCKED]) or a pre-written fallback; never free-generated text. CRITICAL always returns the fallback. Below HIGH the field is omitted.
Pool = 22 guideline chunks (WHO mhGAP, SAMHSA, mhGAP-HIG-PK, minus four US-only 988 chunks); AnnoMI transcripts excluded from user-facing content [DELEGATED].
Matching = kNN routing over 216 labelled example queries with multilingual-e5-small; the gate is the top chunk's vote share ≥ 0.5709 (largest coverage with ≤ 10% false accepts on dev) [DELEGATED].
Framework = Haystack 3.3.0 as orchestration only [LOCKED approval; build DELEGATED]: three plain-Python components (tier check → kNN route → content builder). All safety logic is plain, unit-tested Python. No Haystack retriever, document store or generator is used.
3. Why these, and what was rejected (evidence)
Full pool rejected: with ~6,178 AnnoMI transcripts in the pool, multilingual embedders ranked the correct guideline chunk at median 961–4,562; Hit@3 0–4%.
Dense retrieval alone rejected: Hit@3 38–60% in the guideline pool, versus 92% for a fixed 3-chunk bundle.
Unicode BM25 hybrid rejected for Latin-script text: it lowered Roman Urdu Hit@3 by 29–53 points.
kNN + dense fusion rejected: worse than kNN (ΔHit@3 −35, CI −47 to −24).
Reranker, aliases, query translation, HyDE, fine-tuning not adopted: not run or not better within the time available (state file v4.27 §5 item 7).
Embedder: no embedder was clearly better; the pre-registered tie-break chose the smallest multilingual model (rule D).
Haystack vs LangGraph / LlamaIndex / LangChain / plain Python: no head-to-head evidence exists. Haystack was chosen as a recognisable, typed pipeline convention that keeps safety logic in plain components and is easy to regression-test. LangGraph's strength (durable multi-session state) is not needed because follow-up state lives outside the engine (Option A, [LOCKED]). This is a convention-and-testability choice, not a performance claim.
4. Results the decision rests on
	Dev (fitted)	Holdout (one run) [RUN]
Messages (in-scope / out-of-scope)	133 / 83	57 / 32
Shown retrieved content (coverage)	41%	47%
Relevant passage at top-1 / in top-3, when shown	65% / 91%	78% / 89%
Out-of-scope messages wrongly answered	6% [2–14]	9% [2–25]
Router minus fixed bundle, top-1	+15 [+0, +30]	+28 [+9, +49]
Router minus fixed bundle, top-3	−5 [−11, +1]	+7 [−8, +22]
Labels: two ChatGPT runs, adjudicated by Claude under delegation; not human- or clinician-verified. Rule E (one holdout run) is spent.	
5. Consequences
About half of in-scope HIGH messages receive the fallback; the client must design the fallback state as a first-class screen.
The false-accept rate is not shown to be ≤ 10% (upper bound 25%). The gate must not be described as validated.
Top-3 quality equals a fixed bundle; the router's measured value is choosing the top passage and being able to abstain.
Most of the 22 passages are written for clinicians or service designers; user-fitness is unreviewed.
Operations: set HAYSTACK_TELEMETRY_ENABLED=False and HF_HUB_OFFLINE=1 in the launching process; the router needs the fallback text and helpline injected; the example store and threshold must be re-fitted together if the labelled queries change (holdout cannot be reused).
6. Status and open items

Built and sandbox-tested; dev point reproduced on the real encoder; holdout run once. Pending: Haystack tests and egress audit on Ahmad's machine; FastAPI wiring; fallback text; lexical-veto validator; helpline 1166 [UNVERIFIED]; enum strings; audience review; VERA-MH (not run).

7. Defense lines
Say: "We tested the obvious alternatives on the same labelled data with rules fixed in advance, then ran the chosen design once on held-out data. It picks the right passage more often than a fixed list and can decline, but it still answers about one out-of-scope message in ten, so critical cases never depend on it."
Do not say: that retrieval is clinically validated, that the gate is calibrated, that Haystack improves accuracy or latency, or that the router beats a fixed list at top-3.

🆕 [v4.29 ADDITION — Oct 12, 2026] Two decisions by Ahmad after the holdout ("1 keep and disclose, 2 drop") [LOCKED]. Nothing above was edited. Detail: state file v4.29 addition.

BM25 (disclosure): BM25 was evaluated and is not used in the shipped crisis path. Unicode-word BM25 lowered Roman Urdu Hit@3 by 29–53 points; script-conditional BM25 was no better than dense and was never tested on the adopted router, so it was not added after the one-time holdout run.
Zero-vote chunks: the router now shows only passages that at least one labelled example voted for (1–3 items; none → fallback). Gate and ranking are unchanged, so the top-1, coverage and false-accept figures in §4 still hold. The §4 top-3 figures were measured before this change; for the shipped behaviour the holdout 89% is an upper bound.
Defense line, added: "We only show a passage if similar labelled messages pointed to it; otherwise we show fewer passages or the fallback."