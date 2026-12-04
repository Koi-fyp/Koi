"""Batch 10 section 2.1: build deploy/modal/capability_replies.json and intercept_veto_terms.json from the reviewed
design files, BY ID (no template text is retyped here).

    python tools/build_capability_replies.py --templates <KOI_Reply_Templates.json> --design <KOI_Exhibit_Reply_Design.md>
        --lexicon <crisis_ai/lexicon.json> --lexicon-extra <crisis_ai/lexicon_additions.json>
        [--web-out <nextjs_app/src/lib/chat/capabilityCopy.json>]

Overrides applied (batch 10 2.2a): in Urdu script the name KOI stays in Latin letters. "کوئی" is replaced ONLY in the
strings listed in KOI_NAME_FIXES, where it is the name; elsewhere it is the Urdu word "any/no" (e.g. B04 "کوئی الفاظ
نہیں آئے" = "no words came") and is left alone. Every changed string is printed and listed in NATIVE_REVIEW.md.
"""
import argparse
import json
import re
from pathlib import Path

SCRIPTED_IDS = ["A01", "A02", "A03", "B01", "B02", "B03", "C01", "C02", "C04"]   # 2.2b; B07 == C02 deduped by not scripting B07
UI_COPY_IDS = ["B04", "B05", "B06"]
URDU_KOI = "کوئی"
# (id, language, variant) -> number of "کوئی" that are the name KOI in that string
KOI_NAME_FIXES = {("A02", "ur", "alternate"): 1, ("A03", "ur", "base"): 1, ("C01", "ur", "alternate"): 1,
                  ("C02", "ur", "base"): 1, ("C04", "ur", "base"): 1}


def fix_koi(text: str, expected: int, where: str, changed: list) -> str:
    if text.count(URDU_KOI) != expected:
        raise SystemExit(f"{where}: expected {expected} x KOI-as-name, found {text.count(URDU_KOI)}; review by hand")
    new = text.replace(URDU_KOI, "KOI")
    changed.append({"where": where, "before": text, "after": new})
    return new


def quoted(line: str) -> list[str]:
    return re.findall(r"“([^”]+)”", line)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--templates", required=True)
    ap.add_argument("--design", required=True)
    ap.add_argument("--lexicon", required=True)
    ap.add_argument("--lexicon-extra", required=True)
    ap.add_argument("--web-out")
    a = ap.parse_args()
    here = Path(__file__).resolve().parents[1]
    src = {x["id"]: x for x in json.loads(Path(a.templates).read_text(encoding="utf-8"))}
    design = Path(a.design).read_text(encoding="utf-8").splitlines()
    changed: list = []

    intents = []
    for cid in SCRIPTED_IDS:
        x = src[cid]
        templates = {}
        for lang, variants in x["templates"].items():
            templates[lang] = {}
            for variant, text in variants.items():
                key = (cid, lang, variant)
                templates[lang][variant] = fix_koi(text, KOI_NAME_FIXES[key], "/".join(key), changed) \
                    if key in KOI_NAME_FIXES else text
        c = x["conditions"]
        intents.append({"id": cid, "family": x["family"], "handling": x["handling"], "templates": templates,
                        "signal_matrix": c["signal_matrix"], "display": c["display"], "extra_guard": c["extra_guard"]})

    # A03 verified camera-off copy: the design's "Routing and detection" item 3 (quoted, three languages).
    off_line = next(line for line in design if line.startswith("3. Gate current camera"))
    off = quoted(off_line)
    if len(off) != 3:
        raise SystemExit("A03 camera-off copy: expected 3 quoted strings in routing item 3")
    camera_off = {"en": off[0], "ur": off[1], "roman": off[2]}

    out = {"source": "KOI_Reply_Templates.json + KOI_Exhibit_Reply_Design.md (reports/reply_designs), built by "
                     "tools/build_capability_replies.py; Urdu and Roman Urdu need native review (NATIVE_REVIEW.md)",
           "scripted_ids": SCRIPTED_IDS, "intents": intents, "a03_camera_off": camera_off}
    (here / "capability_replies.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    # Intercept veto terms: the generous crisis lexicon (all languages, all list keys). Used ONLY to remove intercepts.
    terms = set()
    for p in (a.lexicon, a.lexicon_extra):
        for key, value in json.loads(Path(p).read_text(encoding="utf-8")).items():
            # Danger wording only (self-harm, death, hopelessness, farewell, burden, absence); instruction_like is not danger.
            if key == "match_policy" or key.startswith("instruction_like") or not isinstance(value, dict):
                continue
            for items in value.values():
                if isinstance(items, list):
                    terms.update(t for t in items if isinstance(t, str) and t.strip())
    (here / "intercept_veto_terms.json").write_text(json.dumps(
        {"note": "Intercept veto, not crisis detection: a hit only suppresses a scripted capability reply. Built from "
                 "crisis_ai/lexicon.json + lexicon_additions.json (AI-reviewed, not clinician-reviewed).",
         "terms": sorted(terms)}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    if a.web_out:
        # Web copy: B04/B05/B06 event notices and the three disclosures, from the same sources.
        ui = {cid: {lang: v["base"] for lang, v in src[cid]["templates"].items()} for cid in UI_COPY_IDS}
        start = design.index(next(line for line in design if line.startswith("## Three disclosures")))
        rows = [line for line in design[start:start + 8] if line.startswith("| ") and "---" not in line][1:4]
        disclosures = []
        for i, row in enumerate(rows):
            en, ur, roman = [cell.strip() for cell in row.strip("|").split("|")]
            disclosures.append({"en": en, "ur": fix_koi(ur, 1, f"disclosure{i + 1}/ur", changed), "roman": roman})
        Path(a.web_out).write_text(json.dumps({"source": out["source"], "events": ui, "disclosures": disclosures},
                                              ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for c in changed:
        print("KOI-name fix:", c["where"])
    print("intents", len(intents), "veto terms", len(terms))


if __name__ == "__main__":
    main()
