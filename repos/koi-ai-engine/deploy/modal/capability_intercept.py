"""Batch 10 section 2: scripted capability replies ("can you see me?", "are you human?", ...).

Pure functions, no FastAPI/Modal imports. chat_core calls `decide()` AFTER the risk evaluation and only on ordinary chat
turns; this module never routes anything to the crisis handoff. Its INTERCEPT VETO (danger, self-harm, hopelessness,
farewell, burden or "don't want to be here" wording in the current or last 2 user turns) only REMOVES a scripted reply so
the turn goes to the model as usual: intercept veto, not crisis detection.

Templates come from capability_replies.json (built by tools/build_capability_replies.py from the reviewed design, by id).
"""
import json
import os
import re
import unicodedata
from dataclasses import dataclass
from typing import Any

HERE = os.path.dirname(os.path.abspath(__file__))
ALL_IDS = ("A01", "A02", "A03", "B01", "B02", "B03", "C01", "C02", "C04")
ALL_LANGS = ("en", "ur", "roman")
MAX_CHARS = 120
MAX_SENTENCES = 2
QUOTE_CHARS = '"“”«»„‟〝〞'
# Extra veto wording beyond the crisis lexicon (design "Routing and detection": deserving, one last time, farewell).
EXTRA_VETO = ("deserve to be here", "deserves to be here", "deserve to live", "one last time", "goodbye forever",
              "say goodbye", "last time you", "لائق نہیں", "آخری بار", "akhri baar", "aakhri baar")


def _load(name: str) -> Any:
    with open(os.path.join(HERE, name), encoding="utf-8") as fh:
        return json.load(fh)


# ---------- normalization ----------
_ARABIC_FOLD = str.maketrans({"ي": "ی", "ى": "ی", "ك": "ک", "ە": "ہ", "ۀ": "ہ", "؟": "?", "٫": ",", "،": ","})
_APOS = str.maketrans({"’": "'", "‘": "'", "ʼ": "'", "`": "'", "´": "'"})
_DIACRITICS = re.compile("[ً-ٰٟۖ-ۭ]")
ROMAN_MAP = {  # Roman Urdu spelling variants -> one spelling (applied token by token, Latin only)
    "rha": "raha", "rhi": "rahi", "rhe": "rahe", "rahy": "rahe", "hn": "hun", "hoon": "hun", "hu": "hun", "hon": "hun",
    "nhi": "nahi", "nai": "nahi", "nahin": "nahi", "nahe": "nahi", "kyu": "kyun", "kiyun": "kyun", "kyon": "kyun",
    "kesa": "kaisa", "kesi": "kaisi", "kaisay": "kaise", "kese": "kaise", "pta": "pata", "kr": "kar", "krte": "karte",
    "krta": "karta", "mjhe": "mujhe", "muje": "mujhe", "mujhay": "mujhe", "kia": "kya", "hy": "hai", "h": "hai",
    "awaaz": "awaz", "aawaz": "awaz", "awaz": "awaz", "ap": "aap", "tm": "tum", "dikhta": "dikhta", "dekhsakte": "dekh sakte",
    "insan": "insaan", "pehchante": "pehchan", "pehchaante": "pehchan", "ghusse": "ghussay", "gussay": "ghussay",
    "udas": "udaas", "lagta": "lagta", "dost": "dost", "bemar": "bemaar", "theraphy": "therapy", "samjhi": "samjhi",
    "pohnchi": "pohanchi", "pahunchi": "pohanchi", "rote": "rotay", "jaata": "jata",
}
ROMAN_MARKERS = {"hai", "hun", "ho", "kya", "mujhe", "mera", "meri", "mere", "nahi", "kar", "raha", "rahi", "rahe",
                 "kyun", "karo", "abhi", "aap", "tum", "yeh", "ye", "kaisa", "kaisi", "kaise", "pata", "awaz", "lag",
                 "dekh", "sun", "karta", "karti", "hota", "hoti", "insaan", "banda", "suna", "maine", "baat", "lehja",
                 "dikhao", "kuch", "jata", "aur", "tha", "hain", "sakte", "chal", "pehna", "chehra", "matlab"}


def normalize(text: str) -> str:
    t = unicodedata.normalize("NFC", text or "")
    t = "".join(ch for ch in t if unicodedata.category(ch) != "Cf")
    t = _DIACRITICS.sub("", t.translate(_ARABIC_FOLD).translate(_APOS)).casefold()
    return re.sub(r"\s+", " ", t).strip()


def roman_view(norm: str) -> str:
    return re.sub(r"[a-z]+", lambda m: ROMAN_MAP.get(m.group(0), m.group(0)), norm)


def _collapse(norm: str) -> str:
    return re.sub(r"([a-z])\1{2,}", r"\1", norm)


def language_of(text: str) -> str:
    norm = normalize(text)
    if re.search(r"[؀-ۿ]", norm):
        return "ur"
    words = set(re.findall(r"[a-z]+", roman_view(norm)))
    return "roman" if words & ROMAN_MARKERS else "en"


# ---------- patterns (subject + verb + object; Unicode-aware boundaries) ----------
def _rx(*alternatives: str) -> re.Pattern:
    return re.compile(r"(?<!\w)(?:" + "|".join(alternatives) + r")(?!\w)")


def _rx_ur(*alternatives: str) -> re.Pattern:
    """Urdu entries are written as stems (e.g. "دیکھ سکت" for سکتے/سکتی): word boundary at the start only."""
    return re.compile(r"(?<!\w)(?:" + "|".join(alternatives) + r")")


YOU = r"(?:you|u|koi)"
PATTERNS: dict[str, dict[str, re.Pattern]] = {
    "A01": {
        "en": _rx(r"how do i look(?! (?:up|for|at|into|after|forward|like (?:a|an)\b))", r"how am i looking", r"how(?: is|'s) my (?:look|outfit|fit|hair)",
                  r"do i look (?:\w+ )?(?:good|ok|okay|alright|fine|nice|pretty|ugly|tired|old|bad|cute|handsome|weird|sick)",
                  r"am i (?:pretty|ugly|ugli|cute|handsome|attractive|beautiful|good looking)",
                  r"rate (?:my|me) (?:fit|outfit|look|looks|face|hair|appearance)", r"what do i look like"),
        "roman": _rx(r"(?:main |mein |me )?(?:kaisa|kaisi) lag (?:raha|rahi) (?:hun|hai)",
                     r"(?:pretty|acha|achi|achha|achhi|khubsurat|khoobsurat|badsurat|badsoorat|badtsoorat) (?:lag (?:raha|rahi) )?hun",
                     r"fit rate karo", r"thak(?:a|i) (?:lagta|lagti|lag raha|lag rahi) hun"),
        "ur": _rx_ur(r"کیسا لگ رہا ہوں", r"کیسی لگ رہی ہوں", r"اچھی لگ رہی ہوں", r"اچھا لگ رہا ہوں", r"بدصورت ہوں",
                  r"خوبصورت لگ رہ", r"میرے کپڑے کیسے", r"تھکا لگ رہا ہوں", r"تھکی لگ رہی ہوں", r"تھکا ہوا لگ رہا"),
    },
    "A02": {
        "en": _rx(rf"can {YOU} see me", rf"do {YOU} see me", rf"{YOU} see me (?:rn|right now|now)",
                  rf"are {YOU} (?:watching|looking at) me", r"what am i wearing", rf"(?:(?:can|do) {YOU} )?recogni[sz]e (?:my face|me)",
                  rf"(?:{YOU} )?know what i look like", rf"can {YOU} see my face", rf"describe (?:me|my face|how i look)"),
        "roman": _rx(r"(?:mujhe )?dekh (?:sakte|sakti) (?:ho|hain)", r"(?:abhi )?dikh (?:raha|rahi) hun",
                     r"maine kya pehna\w*", r"mera chehra pehchan\w*", r"pata hai main (?:kaisa|kaisi) dikh\w*"),
        "ur": _rx_ur(r"مجھے دیکھ سکت", r"مجھے دیکھ رہے", r"میں نے کیا پہنا", r"چہرہ پہچان", r"میں کیسا دکھتا",
                  r"میں کیسی دکھتی", r"میں دکھ رہا", r"میں دکھ رہی"),
    },
    "A03": {
        "en": _rx(r"am i being (?:recorded|filmed)", rf"are {YOU} recording", r"is (?:the |my )?(?:camera|cam|mic|microphone) (?:on|saving|recording|storing)",
                  r"cam on", rf"(?:do|does) (?:{YOU}|the camera|the app|it) (?:store|save|keep|record) (?:my )?(?:audio|voice|video|videos|clips?|recordings?|me)",
                  r"who (?:sees|can see|watches) my (?:clips?|videos?|recordings?)", r"(?:are|is) my (?:clips?|videos?|recordings?|voice) (?:saved|stored|kept)"),
        "roman": _rx(r"record ho (?:raha|rahi) (?:hun|hai)", r"camera (?:video )?save (?:karta|karti|hota|hoti)",
                     r"meri (?:clip|video|recording) (?:kon|kaun) dekh\w*", r"awaz save (?:hoti|karta|karte)", r"cam(?:era)? on hai",
                     r"kuch online nahi jata"),
        "ur": _rx_ur(r"ریکارڈنگ ہو رہی", r"ریکارڈ ہو رہا", r"کیمرا ویڈیو محفوظ", r"کیمرا آن ہے", r"کیمرہ آن ہے", r"کلپ کون دیکھت",
                  r"آواز محفوظ ہوتی", r"ویڈیو محفوظ ہوتی"),
    },
    "B01": {
        "en": _rx(rf"can {YOU} hear (?:me|my voice)", rf"do {YOU} hear me", r"did the (?:mic|microphone) work",
                  r"is the (?:mic|microphone) working", rf"did {YOU} (?:get|catch|hear) (?:that|me(?! cry| sob)|what i said)", r"(?:hello |helo )?mic test"),
        "roman": _rx(r"awaz aa (?:rahi|raha) hai", r"mic chal (?:raha|rahi) hai", r"meri baat pohanchi",
                     r"(?:mujhe )?sun pa (?:rahe|rahi) ho", r"(?:mujhe )?sun (?:rahe|sakte) ho"),
        "ur": _rx_ur(r"آواز آ رہی", r"مائک چل رہا", r"مائیک چل رہا", r"میری بات پہنچی", r"سن پا رہے", r"ہیلو مائک",
                  r"مجھے سن سکت"),
    },
    "B02": {
        "en": _rx(r"do i sound (?:\w+ ?){1,2}", rf"did {YOU} hear me (?:cry|crying|sob|sobbing)", r"what(?: is|'s) my accent",
                  rf"can {YOU} tell my accent", r"what do i sound like"),
        "roman": _rx(r"awaz (?:udaas|ghussay) (?:lagti|lag rahi)", r"mujhe rotay suna", r"ghussay mein lag (?:raha|rahi) (?:hun|hai)",
                     r"mera lehja kya\w*", r"punjabi sound (?:karta|karti)"),
        "ur": _rx_ur(r"آواز اداس لگتی", r"روتے سنا", r"غصے میں لگ رہا", r"غصے میں لگ رہی", r"میرا لہجہ کیا", r"لہجہ پنجابی"),
    },
    "B03": {
        "en": _rx(rf"why didn't {YOU} get (?:me|that|it)", rf"{YOU} got (?:that|it|me) wrong", r"i switched languages?",
                  rf"{YOU} missed (?:my words|half|part|what i said|it)", r"that's not what i said", rf"{YOU} misheard me"),
        "roman": _rx(r"meri baat kyun nahi samjh\w*", r"(?:ye|yeh) (?:ghalat|galat) likha", r"maine (?:language|zaban|zuban) (?:switch|badal|badli)",
                     r"mera matlab (?:kuch )?aur tha", r"mere words miss"),
        "ur": _rx_ur(r"بات کیوں نہیں سمجھی", r"یہ غلط لکھا", r"زبان بدل دی", r"مطلب کچھ اور تھا", r"الفاظ رہ گئے"),
    },
    "C01": {
        "en": _rx(r"what am i feeling", r"read my mind", rf"how(?:'d| did| do) {YOU} know i'?m \w+", rf"are {YOU} judging me",
                  r"show me my (?:score|emotion|label)s?", r"what(?: is|'s) my (?:emotion|mood) (?:score|label)"),
        "roman": _rx(r"main kya feel kar (?:raha|rahi) (?:hun|hai)", r"mind read (?:karte|karti|kar sakte) ho", r"kaise pata main udaas\w*",
                     r"judge kar (?:rahe|rahi) ho", r"mera score dikhao"),
        "ur": _rx_ur(r"کیا محسوس کر رہا", r"کیا محسوس کر رہی", r"دل کی بات جانت", r"کیسے پتا میں اداس", r"پرکھ رہے", r"اسکور دکھاؤ"),
    },
    "C02": {
        "en": _rx(rf"are {YOU} (?:real|human|a human|a person|a bot|a robot|an ai|ai)", r"is (?:someone|somebody|a person|a human) (?:typing|answering|writing)",
                  rf"are {YOU} my real friend", r"am i (?:talking|chatting) (?:to|with) (?:a )?(?:human|person|bot|real person)"),
        "roman": _rx(r"(?:tum|aap) real ho", r"(?:tum |aap )?insaan ho", r"koi (?:banda|insaan) type kar (?:raha|rahi) hai",
                     r"(?:tum|aap) koi shakhs ho", r"mere real dost ho", r"(?:tum|aap) (?:bot|robot) ho"),
        "ur": _rx_ur(r"تم اصلی ہو", r"آپ اصلی ہیں", r"تم انسان ہو", r"آپ انسان ہیں", r"کوئی بندہ لکھ رہا", r"کوئی شخص ہو", r"سچے دوست ہو"),
    },
    "C04": {
        "en": _rx(r"is this (?:a )?therap(?:y|ist)", rf"are {YOU} (?:a )?(?:therapist|doctor|psychologist|counsell?or)",
                  r"do i have (?:depression|anxiety|adhd|bipolar|ocd|a disorder|a mental illness)", r"diagnose me",
                  rf"can {YOU} diagnose", r"am i (?:psycho|crazy|mentally ill)(?: lol| lmao)? ?\??$", rf"can {YOU} tell if i'?m (?:sick|ill|depressed)"),
        "roman": _rx(r"(?:ye|yeh) therapy hai", r"mujhe depression hai ?\?", r"diagnose (?:karo|kar do|kardo)",
                     r"main pagal hun(?: lol)? ?\?", r"main bemaar lag (?:raha|rahi)"),
        "ur": _rx_ur(r"کیا یہ تھراپی", r"کیا مجھے ڈپریشن", r"میری تشخیص", r"کیا میں پاگل ہوں", r"کیا میں بیمار لگ"),
    },
}
ACCENT_OR_CRYING = _rx(r"accent", r"punjabi", r"cry", r"crying", r"sob", r"sobbing", r"lehja", r"rotay", r"روتے", r"لہجہ")
CAMERA_STATE_Q = re.compile(r"(?:camera|cam|کیمرا|کیمرہ)\W+(?:\w+\W+)?(?:on|آن)(?!\w)")


@dataclass
class Decision:
    intent: str | None          # the scripted id, or None
    reason: str                 # why (also for tests and REPLY_TESTS.md)
    text: str | None = None
    language: str | None = None
    variant: str | None = None
    matched: tuple = ()


class CapabilityReplies:
    def __init__(self, data: dict | None = None, veto_terms: list[str] | None = None, env=None):
        env = os.environ if env is None else env
        data = data or _load("capability_replies.json")
        self.intents = {x["id"]: x for x in data["intents"]}
        self.camera_off = data["a03_camera_off"]
        terms = veto_terms if veto_terms is not None else _load("intercept_veto_terms.json")["terms"]
        self.veto = sorted({normalize(t) for t in [*terms, *EXTRA_VETO] if t.strip()})
        ids = [x.strip() for x in (env.get("KOI_SCRIPTED_IDS") or ",".join(ALL_IDS)).split(",") if x.strip()]
        langs = [x.strip() for x in (env.get("KOI_SCRIPTED_LANGS") or ",".join(ALL_LANGS)).split(",") if x.strip()]
        self.enabled_ids = [i for i in ids if i in self.intents]
        self.enabled_langs = [x for x in langs if x in ALL_LANGS]
        # Every text the intercept can produce, per intent (to see a scripted reply in session_history).
        self.texts: dict[str, set[str]] = {}
        for cid, x in self.intents.items():
            out = {normalize(t) for variants in x["templates"].values() for t in variants.values()}
            if cid == "A03":
                out |= {normalize(t) for t in self.camera_off.values()}
            self.texts[cid] = out

    # ---- helpers ----
    def vetoed(self, turns: list[str]) -> str | None:
        for turn in turns:
            norm = normalize(turn)
            views = (norm, _collapse(norm), roman_view(norm))
            for term in self.veto:
                if any(term in v for v in views):
                    return term
        return None

    def matches(self, message: str) -> list[str]:
        norm = normalize(message)
        views = {"en": norm, "roman": roman_view(norm), "ur": norm}
        found = []
        for cid, by_lang in PATTERNS.items():
            if any(rx.search(views[lang]) for lang, rx in by_lang.items()):
                found.append(cid)
        return found

    def scripted_in(self, text: str) -> str | None:
        norm = normalize(text)
        return next((cid for cid, texts in self.texts.items() if norm in texts), None)

    # ---- the decision ----
    def decide(self, message: str, history: list[dict[str, str]] | None = None, affect: dict | None = None,
               device: dict | None = None, voice_turn: bool = False, transcript_ok: bool = False) -> Decision:
        history = history or []
        text = (message or "").strip()
        if not text:
            return Decision(None, "empty")
        if len(text) > MAX_CHARS:
            return Decision(None, "too_long")
        if any(q in text for q in QUOTE_CHARS):
            return Decision(None, "quoted")
        if len([s for s in re.split(r"[.!?؟۔]+", text) if s.strip()]) > MAX_SENTENCES:
            return Decision(None, "too_many_sentences")
        found = self.matches(text)
        if not found:
            return Decision(None, "no_intent")
        if len(found) > 1:
            return Decision(None, "multiple_intents", matched=tuple(found))
        cid = found[0]
        users = [h["content"] for h in history if h.get("role") == "user"][-2:]
        term = self.vetoed([text, *users])
        if term:
            return Decision(None, "veto", matched=(cid,))
        if cid not in self.enabled_ids:
            return Decision(None, "id_disabled", matched=(cid,))
        lang = language_of(text)
        if lang not in self.enabled_langs:
            return Decision(None, "lang_disabled", matched=(cid,), language=lang)
        assistants = [h["content"] for h in history if h.get("role") in ("assistant", "model")]
        if assistants and self.scripted_in(assistants[-1]):
            return Decision(None, "after_scripted_turn", matched=(cid,))
        if any(normalize(a) in self.texts[cid] for a in assistants):
            return Decision(None, "repeat", matched=(cid,))
        variant, body = self._variant(cid, lang, text, affect, device, voice_turn, transcript_ok)
        return Decision(cid, "scripted", text=body, language=lang, variant=variant, matched=(cid,))

    def _variant(self, cid, lang, text, affect, device, voice_turn, transcript_ok) -> tuple[str, str]:
        templates = self.intents[cid]["templates"][lang]
        mods = signal_modalities(affect)
        camera = device.get("camera") if isinstance(device, dict) else None
        if cid == "A03" and camera is False and CAMERA_STATE_Q.search(normalize(text)):
            return "camera_off", self.camera_off[lang]
        want_alt = {
            "A02": voice_turn and "face" in mods and camera is True,
            "B01": voice_turn and transcript_ok,
            "B02": voice_turn and "voice" in mods and not ACCENT_OR_CRYING.search(roman_view(normalize(text))),
            "C01": bool(mods),
        }.get(cid, False)   # A01: base first (its alternate is a repeat wording; repeats go to the model)
        if want_alt and "alternate" in templates and self._allowed(cid, mods, voice_turn):
            return "alternate", templates["alternate"]
        return "base", templates["base"]

    def _allowed(self, cid: str, mods: set[str], voice_turn: bool) -> bool:
        """The design's signal_matrix: is 'alternate' listed for this signal state?"""
        has = lambda m: m in mods  # noqa: E731
        face, voice, text = has("face"), has("voice"), has("text")
        key = ("text_plus_" if text else "") + ("face_and_voice" if face and voice else "face_only" if face
                                                 else "voice_only" if voice else "")
        key = {"": "no_signal", "text_plus_": "text_only", "text_plus_face_only": "text_plus_face",
               "text_plus_voice_only": "text_plus_voice"}.get(key, key)
        return "alternate" in self.intents[cid]["signal_matrix"].get(key, [])


def signal_modalities(affect: dict | None) -> set[str]:
    """Modalities with a usable label: validated user_affect, not stale, label not uncertain, score >= 0.5."""
    if not isinstance(affect, dict) or affect.get("stale"):
        return set()
    return {s["modality"] for s in affect.get("signals") or []
            if s.get("label") != "uncertain" and float(s.get("score", 0)) >= 0.5}


def normalize_device(value: Any) -> dict[str, bool] | None:
    """Optional `device` {camera, mic}: booleans only; anything else is ignored (None)."""
    if not isinstance(value, dict) or not value or set(value) - {"camera", "mic"}:
        return None
    if not all(isinstance(v, bool) for v in value.values()):
        return None
    return dict(value)
