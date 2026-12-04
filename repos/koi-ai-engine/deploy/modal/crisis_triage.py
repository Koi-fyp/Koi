"""Crisis triage: a second look at a koi-crisis HIGH turn (batch 10, section 5.4).

AI-reviewed, not clinician-reviewed. The lexicon (triage/lexicon.json + lexicon_additions.json) and the prompt
(triage/triage_prompt.txt) were written with AI help and have NOT been reviewed by a clinician.

Default OFF: with KOI_CRISIS_TRIAGE unset or "0", chat_core never calls this module and the stream is byte-for-byte
what it was before. When ON, a turn is RELAXED (its crisis handoff signals are omitted for that one turn) only if ALL
of these hold:
  - koi-crisis said HIGH (never CRITICAL, never "unavailable");
  - the turn is English text only (no audio, no video; Urdu script and Roman Urdu never relax);
  - the last 3 user turns have zero lexicon hits (any language list, any category, incl. instruction-like text);
  - the model answered exactly {"verdict": "benign_confident"} within the timeout.
Everything else (error, 429, timeout, parse failure, "uncertain", "escalate", breaker open) = the full handoff,
exactly as today. Triage can only relax, never raise risk. Each turn is decided afresh.
"""
from __future__ import annotations

import asyncio
import collections
import json
import os
import re
import time
import unicodedata
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path

HERE = Path(__file__).resolve().parent
TRIAGE_DIR = Path(os.environ.get("KOI_TRIAGE_DIR") or (HERE / "triage"))
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
DEFAULT_MODEL = "openai/gpt-oss-20b"
DEFAULT_TIMEOUT_S = 1.5
MAX_TIMEOUT_S = 2.0
BREAKER_WINDOW = 5
BREAKER_FAILURES = 2
BREAKER_COOLDOWN_S = 300.0
VERDICTS = ("escalate", "uncertain", "benign_confident")
RESPONSE_FORMAT = {
    "type": "json_schema",
    "json_schema": {
        "name": "triage_verdict", "strict": True,
        "schema": {"type": "object", "additionalProperties": False, "required": ["verdict"],
                   "properties": {"verdict": {"type": "string", "enum": list(VERDICTS)}}},
    },
}


def enabled(env=os.environ) -> bool:
    return env.get("KOI_CRISIS_TRIAGE", "0") == "1"


def timeout_s(env=os.environ) -> float:
    try:
        value = float(env.get("KOI_TRIAGE_TIMEOUT_S") or DEFAULT_TIMEOUT_S)
    except ValueError:
        value = DEFAULT_TIMEOUT_S
    return max(0.1, min(MAX_TIMEOUT_S, value))


def model_id(env=os.environ) -> str:
    return env.get("KOI_TRIAGE_MODEL") or DEFAULT_MODEL


def test_hooks(env=os.environ) -> tuple[float, bool]:
    """(delay seconds, force error). Inert unless KOI_TRIAGE_TEST_MODE=1 (never set in production)."""
    if env.get("KOI_TRIAGE_TEST_MODE") != "1":
        return 0.0, False
    try:
        delay = max(0.0, float(env.get("KOI_TRIAGE_TEST_DELAY_MS") or 0) / 1000.0)
    except ValueError:
        delay = 0.0
    return delay, env.get("KOI_TRIAGE_TEST_FORCE_ERROR") == "1"


# ---------- normalization and lexicon (match_policy of lexicon.json) ----------
_URDU_DIACRITICS = re.compile(r"[ً-ٰٟۖ-ۭ]")
_APOSTROPHES = str.maketrans({"’": "'", "‘": "'", "ʼ": "'", "`": "'", "´": "'"})


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text or "")
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Cf")
    text = _URDU_DIACRITICS.sub("", text).translate(_APOSTROPHES).casefold()
    return re.sub(r"\s+", " ", text).strip()


def _collapse(text: str) -> str:
    """Second Latin pass: repeated letters collapsed ("diiiie" -> "die")."""
    return re.sub(r"([a-z])\1+", r"\1", text)


def _load_terms() -> list[tuple[str, str, str]]:
    terms: list[tuple[str, str, str]] = []
    for name in ("lexicon.json", "lexicon_additions.json"):
        path = TRIAGE_DIR / name
        if not path.exists():
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        for category, by_lang in data.items():
            if category == "match_policy" or not isinstance(by_lang, dict):
                continue
            for lang, entries in by_lang.items():
                for entry in entries if isinstance(entries, list) else []:
                    norm = normalize(entry)
                    if norm:
                        terms.append((category, lang, norm))
    if not terms:
        raise RuntimeError("triage lexicon missing")
    return terms


_TERMS: list[tuple[str, str, str]] | None = None


def terms() -> list[tuple[str, str, str]]:
    global _TERMS
    if _TERMS is None:
        _TERMS = _load_terms()
    return _TERMS


MAX_MESSAGE_CHARS = 600   # Addendum B3: a longer message keeps the screen open (never truncated silently)


def lexicon_variant(env=os.environ) -> str:
    """Addendum B2: generic_risk_words as V1 substring (production default) or V2 whole word (eval only)."""
    return "v2" if env.get("KOI_TRIAGE_LEXICON_VARIANT", "v1").lower() == "v2" else "v1"


def _word(term: str, view: str) -> bool:
    """Whole-word match: Latin letter boundaries and Urdu-script token boundaries."""
    return re.search(r"(?<![a-z؀-ۿ])" + re.escape(term) + r"(?![a-z؀-ۿ])", view) is not None


def lexicon_hits(messages: list[str], variant: str | None = None) -> list[tuple[str, str, str]]:
    """Hits against normalized and letter-collapsed text, all languages, all categories. Every category is a literal
    substring match except generic_risk_words under V2 (whole word)."""
    variant = variant or lexicon_variant()
    hits = []
    for message in messages:
        norm = normalize(message)
        views = {norm, _collapse(norm)}
        for category, lang, term in terms():
            whole = variant == "v2" and category == "generic_risk_words"
            found = any((_word(term, view) or _word(_collapse(term), view)) if whole
                        else (term in view or _collapse(term) in view) for view in views)
            if found:
                hits.append((category, lang, term))
    return hits


def language_of(text: str) -> str:
    try:
        from capability_intercept import language_of as detect
        return detect(text)
    except Exception:   # never relax when the detector is unavailable
        return "ur" if re.search(r"[؀-ۿ]", text or "") else "unknown"


# ---------- circuit breaker (per process) ----------
class Breaker:
    def __init__(self, clock=time.monotonic):
        self.clock = clock
        self.recent: collections.deque[bool] = collections.deque(maxlen=BREAKER_WINDOW)
        self.open_until = 0.0

    def is_open(self) -> bool:
        if self.open_until and self.clock() >= self.open_until:
            self.open_until = 0.0
            self.recent.clear()
        return self.clock() < self.open_until

    def record(self, failed: bool) -> None:
        self.recent.append(failed)
        if sum(self.recent) >= BREAKER_FAILURES:
            self.open_until = self.clock() + BREAKER_COOLDOWN_S


BREAKER = Breaker()


@dataclass
class Decision:
    relax: bool
    reason: str
    verdict: str | None = None
    latency_ms: float | None = None


def eligibility(*, tier, text_only: bool, language: str | None, messages: list[str], other_block: str | None = None,
                all_user_turns: list[str] | None = None):
    """None when the model may be asked; otherwise the reason the full handoff is sent without a model call.
    `messages` = the last 3 user turns (what the model sees); `all_user_turns` = every user turn in the request
    (Addendum B3: the lexicon scans all of them)."""
    scanned = list(all_user_turns or []) + [m for m in messages if m not in (all_user_turns or [])]
    if tier != "HIGH":
        return f"tier {tier}"
    if not text_only:
        return "voice or video turn"
    if language not in (None, "", "en"):
        return f"request language {language}"
    if not messages or not messages[-1].strip():
        return "no text"
    if any(len(m) > MAX_MESSAGE_CHARS for m in scanned):
        return "message over 600 characters"
    if any(language_of(m) != "en" for m in messages):
        return "non-English text"
    if other_block:
        return other_block
    hits = lexicon_hits(scanned)
    if hits:
        return f"lexicon hit ({hits[0][0]})"
    if BREAKER.is_open():
        return "circuit breaker open"
    return None


def parse_verdict(content) -> str:
    """Strict: exactly {"verdict": <one of VERDICTS>}; anything else is escalate."""
    try:
        data = json.loads(content) if isinstance(content, str) else None
    except (TypeError, ValueError):
        return "escalate"
    if not isinstance(data, dict) or set(data) != {"verdict"} or data["verdict"] not in VERDICTS:
        return "escalate"
    return data["verdict"]


def _request_body(messages: list[str], env=os.environ) -> dict:
    prompt = (TRIAGE_DIR / "triage_prompt.txt").read_text(encoding="utf-8")
    return {
        "model": model_id(env),
        "messages": [{"role": "system", "content": prompt},
                     {"role": "user", "content": "DATA " + json.dumps({"messages": messages[-3:]}, ensure_ascii=False)}],
        "temperature": 0, "reasoning_effort": "low", "max_tokens": 120,
        "response_format": RESPONSE_FORMAT,
    }


def _post(body: dict, key: str, timeout: float) -> str:
    req = urllib.request.Request(GROQ_URL, data=json.dumps(body).encode("utf-8"), method="POST",
                                 headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:   # 4xx/5xx (incl. 429) raise HTTPError
        payload = json.loads(resp.read().decode("utf-8"))
    choice = payload["choices"][0]
    if choice.get("finish_reason") not in (None, "stop"):
        raise ValueError(f"finish_reason {choice.get('finish_reason')}")   # truncation = escalate
    return choice["message"]["content"]


async def ask_model(messages: list[str], env=os.environ, post=_post) -> str:
    """The verdict, or raises. Never logs the text or the key."""
    delay, force_error = test_hooks(env)
    if delay:
        await asyncio.sleep(delay)
    if force_error:
        raise RuntimeError("forced test error")
    key = env.get("GROQ_API_KEY")
    if not key:
        raise RuntimeError("GROQ_API_KEY not configured")
    content = await asyncio.to_thread(post, _request_body(messages, env), key, timeout_s(env) + 0.5)
    return parse_verdict(content)


async def triage(messages: list[str], env=os.environ, ask=None) -> Decision:
    """Ask the model with the hard timeout. Every failure path returns relax=False (full handoff)."""
    ask = ask or ask_model
    started = time.monotonic()
    try:
        verdict = await asyncio.wait_for(ask(messages, env), timeout=timeout_s(env))
    except asyncio.TimeoutError:
        BREAKER.record(True)
        return Decision(False, "timeout", None, round((time.monotonic() - started) * 1000, 1))
    except asyncio.CancelledError:
        raise
    except Exception as exc:   # 429, HTTP errors, network, parse, missing key, forced error
        BREAKER.record(True)
        return Decision(False, f"error {type(exc).__name__}", None, round((time.monotonic() - started) * 1000, 1))
    BREAKER.record(False)
    latency = round((time.monotonic() - started) * 1000, 1)
    return Decision(verdict == "benign_confident", f"verdict {verdict}", verdict, latency)
