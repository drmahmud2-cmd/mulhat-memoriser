import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

from generate_audio import (
    load_overrides,
    normalize_arabic_orthography,
    strip_diacritics_keep_hamzah,
    to_arud_tts_text,
)

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

DATA_PATH = Path("src/data/mulhat_380.json")
OVERRIDES_PATH = Path("audio_overrides.json")

LEAD_PUNCT_RE = re.compile(r'^[:;؛.,،؟!"“”«»()\[\]—–\-]+')
TRAIL_PUNCT_RE = re.compile(r'[:;؛.,،؟!"“”«»()\[\]—–\-]+$')
PREFIX_VOWELS = {"و": "وَ", "ف": "فَ", "ب": "بِ", "ل": "لِ", "ك": "كَ"}

# Prefix-aware replacements (diacritic-stripped, Hamzah-preserved)
ROUND2_FIXES = {
    8: {"إلى": "إِلَى", "وإلى": "وَإِلَى"},
    73: {"منى": "مِنَى", "بمنى": "بِمِنَى", "ومنى": "وَمِنَى"},
    177: {"الله": "اللَّهُ"},
    330: {"ولا": "وَلَا", "تحاضر": "تُحَاضِرْ", "تخاصم": "تُخَاصِمْ"},
    332: {"ألا": "أَلَا"},
    335: {"الوعود": "الْوُعُودِ"},
    358: {"هؤلاء": "هَاؤُلَاءِ"},
    363: {"من": "مِنْ", "ومن": "وَمِنْ", "واستبن": "وَاسْتَبِنِ", "استبن": "اسْتَبِنِ"},
    365: {
        "أين": "أَيْنَ",
        "أيان": "أَيَّانَ",
        "كيف": "كَيْفَ",
        "شتان": "شَتَّانَ",
    },
    367: {"فإن": "فَإِنْ", "الفطن": "الْفَطِنِ"},
    374: {"ملحة": "مُلْحَتُ"},
    376: {"عيبا": "عَيْبَنْ"},
    377: {"المولى": "الْمَوْلَى", "للمولى": "لِلْمَوْلَى"},
    379: {"سنته": "سُنَّتِهِ", "وسنته": "وَسُنَّتِهِ"},
}

EXTRA_FLAGS = {
    177: {"wasl": True},
    363: {"no_ishba_sadr": True, "no_ishba_ajuz": True},
    367: {"wasl": True, "no_ishba_ajuz": True},
    379: {"no_ishba_ajuz": True},
}


def patch_tokens(text: str, fixes: dict) -> str:
    # Remove any leftover ZWNJ or Dagger Alif from earlier pass
    cleaned = normalize_arabic_orthography(text).replace("\u200C", "").replace("\u0670", "")
    tokens = cleaned.split(" ")
    for idx, raw_tok in enumerate(tokens):
        m_lead = LEAD_PUNCT_RE.match(raw_tok)
        lead = m_lead.group(0) if m_lead else ""
        rest = raw_tok[len(lead):]
        m_trail = TRAIL_PUNCT_RE.search(rest)
        trail = m_trail.group(0) if m_trail else ""
        core = rest[: len(rest) - len(trail)] if trail else rest

        k = strip_diacritics_keep_hamzah(core)
        if k in fixes:
            tokens[idx] = f"{lead}{fixes[k]}{trail}"
        elif len(k) > 2 and k[0] in PREFIX_VOWELS and k[1:] in fixes:
            tokens[idx] = f"{lead}{PREFIX_VOWELS[k[0]]}{fixes[k[1:]]}{trail}"
    return " ".join(tokens)


def main():
    parser = argparse.ArgumentParser(description="Apply Round 2 pronunciation fixes.")
    parser.add_argument("--generate", action="store_true", help="Regenerate all affected MP3s")
    args = parser.parse_args()

    book = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    verses = book.get("verses", [])
    by_num = {int(v["num"]): v for v in verses}

    overrides = json.loads(OVERRIDES_PATH.read_text(encoding="utf-8")) if OVERRIDES_PATH.exists() else {"global_words": {}, "verses": {}}
    v_overrides = overrides.setdefault("verses", {})

    # Patch the 14 targeted verses cleanly from fresh base text (preserving valid earlier fixes on 177)
    for num, fixes in sorted(ROUND2_FIXES.items()):
        v = by_num.get(num)
        if not v:
            continue
        num_str = str(num)
        existing = v_overrides.get(num_str, {})
        base_sadr = existing.get("sadr", v["sadr"])
        base_ajuz = existing.get("ajuz", v["ajuz"])

        entry = {
            "sadr": patch_tokens(base_sadr, fixes),
            "ajuz": patch_tokens(base_ajuz, fixes),
        }
        if num in EXTRA_FLAGS:
            entry.update(EXTRA_FLAGS[num])
        v_overrides[num_str] = entry

    # Also clean stale ZWNJ/Dagger Alif from any other verse containing منى / الحمى / فتى / المولى
    book_wide_nums = set(ROUND2_FIXES.keys())
    watch_keys = {"ألا", "ولا", "وإلى", "إلى", "منى", "بمنى", "ومنى", "هؤلاء", "الله", "والله", "فالله", "بالله", "فتى", "وفتى", "الحمى"}
    for v in verses:
        num = int(v["num"])
        toks = (v["sadr"] + " " + v["ajuz"]).split()
        for tok in toks:
            k = strip_diacritics_keep_hamzah(normalize_arabic_orthography(tok))
            if k in watch_keys:
                book_wide_nums.add(num)
                num_str = str(num)
                if num_str in v_overrides and num not in ROUND2_FIXES:
                    v_overrides[num_str]["sadr"] = v_overrides[num_str].get("sadr", v["sadr"]).replace("\u200C", "").replace("\u0670", "")
                    v_overrides[num_str]["ajuz"] = v_overrides[num_str].get("ajuz", v["ajuz"]).replace("\u200C", "").replace("\u0670", "")
                break

    OVERRIDES_PATH.write_text(json.dumps(overrides, ensure_ascii=False, indent=2), encoding="utf-8")

    # Print inspection lines for the 14 verses so we can verify exact TTS strings
    loaded = load_overrides()
    print("=" * 74)
    print("VERIFICATION — Exact TTS strings for Round 2 verses:")
    for num in sorted(ROUND2_FIXES.keys()):
        v = by_num.get(num)
        if v:
            print(f"({num:03d}) RAW: {v['sadr']}  ❖  {v['ajuz']}")
            print(f"({num:03d}) TTS: {to_arud_tts_text(v, loaded)}")
    print("=" * 74)

    nums_csv = ",".join(str(n) for n in sorted(book_wide_nums))
    print(f"\nUpdated {OVERRIDES_PATH}. Total verses queued for MP3 regeneration: {len(book_wide_nums)}")

    if args.generate:
        subprocess.run(
            [sys.executable, "generate_audio.py", "--verses", nums_csv, "--force"],
            check=False,
        )
    else:
        print(f"Run: python generate_audio.py --verses {nums_csv} --force")


if __name__ == "__main__":
    main()