import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

from generate_audio import (
    DAGGER_ALIF,
    ZWNJ,
    load_overrides,
    normalize_arabic_orthography,
    to_arud_tts_text,
)

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

DATA_PATH = Path("src/data/mulhat_380.json")
OVERRIDES_PATH = Path("audio_overrides.json")

DIACRITICS_RE = re.compile(r"[\u064B-\u0652\u0670\u200C\u0640]")
LEAD_PUNCT_RE = re.compile(r'^[:;؛.,،؟!"“”«»()\[\]—–\-]+')
TRAIL_PUNCT_RE = re.compile(r'[:;؛.,،؟!"“”«»()\[\]—–\-]+$')


def norm_key(word: str) -> str:
    w = normalize_arabic_orthography(word)
    w = DIACRITICS_RE.sub("", w)
    w = w.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ى", "ي")
    return w


# Surgical token-level replacements keyed by diacritic-stripped Arabic
VERSE_TOKEN_FIXES = {
    15: {"والاخر": "وَالْآخَرُ"},
    20: {"الكبد": "الْكَبِدْ"},
    58: {"نصبا": f"نُ{ZWNJ}صِبَا"},
    60: {"وافزع": "وَافْزَعْ"},
    74: {"والنون": "وَالنُّونُ"},
    79: {"والابيات": "وَالْأَبْيَاتِ"},
    84: {"منه": "مِنْهُ"},
    92: {"منا": f"مَ{ZWNJ}نَى{DAGGER_ALIF}"},
    97: {"لقدره": f"لِقَدْرِ{ZWNJ}هِ"},
    99: {"مبتدا": f"مُبْتَدَى{DAGGER_ALIF}", "مبتدأ": f"مُبْتَدَى{DAGGER_ALIF}"},
    106: {"وفي": "وَفِي"},
    113: {"ووحد": "وَوَحِّدِ"},
    120: {"بيع": "بِيعَ", "زيت": "زَيْتُ"},
    126: {"خلت": "خِلْتُ", "وجدت": "وَجَدْتُ"},
    137: {"جلدة": "جَلْدَةً"},
    148: {"والمباني": "وَالْمَبَانِي"},
    151: {"جواب": "جَوَابَ"},
    156: {"تذكره": f"تَذْكُرَ{ZWNJ}هُ"},
    161: {"الدينا": "الدَّيْنَا"},
    162: {"وكم": "وَكَمْ"},
    163: {"ازمنه": "أَزْمِنَهْ", "ازمنة": "أَزْمِنَهْ"},
    164: {
        "اضمار": "إِضْمَارِ",
        "في": "فِي",
        "بهذا": "بِهَذَا",
        "واكتفي": "وَاكْتَفِي",
    },
    166: {"والفرس": f"وَالْفَرَ{ZWNJ}سُ"},
    170: {"واثره": f"وَإِثْرَ{ZWNJ}هُ"},
    177: {"الله": "اللَّهُ"},
    192: {"الثلاثي": "الثُّلَاثِي"},
    193: {"الدياجي": f"الدَّيَ{ZWNJ}اجِي"},
    195: {"خلا": "خِلًّا"},
    200: {"واللغة": "وَاللُّغَةُ"},
    202: {"بمعمولاتها": "بِمَعْمُولَاتِهَا"},
    205: {"تقدم": "تُقَدِّمْ"},
    209: {"العمل": "الْعَمَلْ"},
    223: {"ونون": "وَنَوِّنْ"},
    234: {"رخمت": f"رَخَّمْ{ZWNJ}تَ"},
    240: {"اخره": f"آخِرَ{ZWNJ}هُ", "هبة": "هِبَتِنْ"},
    245: {"تلحق": "تُلْحِقُ"},
    252: {"غزيل": "غُزَيِّلٍ"},
    253: {"الحمي": f"الْحِ{ZWNJ}مَى{DAGGER_ALIF}"},
    254: {"تغير": "تُغَيِّرْ", "سكيران": "سُكَيْرَانَ"},
    264: {"ذيا": f"ذَيَّى{DAGGER_ALIF}"},
    308: {"الصلف": f"الصَّلِ{ZWNJ}فْ"},
    313: {"فالحق": "فَأَلْحِقِ"},
    317: {"وحق": "وَحُقَّ"},
    324: {"باو": "بِأَوْ"},
    333: {"مثلتها": "مَثَّلْتُهَا"},
    339: {"نصبها": f"نَصْبِ{ZWNJ}هَا"},
    349: {"فسمه": "فَسِمْهُ"},
    355: {"فتي": f"فَ{ZWNJ}تَى{DAGGER_ALIF}"},
    358: {"هؤلاء": "هَؤُلَاءِ"},
    360: {"امليت": "أَمْلَيْتُ"},
    363: {"ومن": "وَمِنْ", "واستبن": f"وَاسْتَبِ{ZWNJ}نْ"},
    365: {
        "اين": "أَيْنَ",
        "وايان": "وَأَيَّانَ",
        "كيف": "كَيْفَ",
        "وشتان": "وَشَتَّانَ",
    },
    374: {"ملحة": "مُلْحَةُ"},
    376: {"عيبا": "عَيْبًا"},
    377: {"المولي": f"الْمَوْلَى{DAGGER_ALIF}"},
    379: {"وسنته": f"وَسُنَّتِ{ZWNJ}هْ"},
}

INSPECT_VERSES = (13, 367)


def patch_line(text: str, fixes: dict) -> tuple[str, list[str]]:
    normalized = normalize_arabic_orthography(text)
    tokens = normalized.split(" ")
    changed = []
    for idx, raw_tok in enumerate(tokens):
        m_lead = LEAD_PUNCT_RE.match(raw_tok)
        lead = m_lead.group(0) if m_lead else ""
        rest = raw_tok[len(lead):]
        m_trail = TRAIL_PUNCT_RE.search(rest)
        trail = m_trail.group(0) if m_trail else ""
        core = rest[: len(rest) - len(trail)] if trail else rest
        k = norm_key(core)
        if k in fixes:
            new_tok = f"{lead}{fixes[k]}{trail}"
            if new_tok != raw_tok:
                changed.append(f"{raw_tok} -> {new_tok}")
                tokens[idx] = new_tok
    return " ".join(tokens), changed


def main():
    parser = argparse.ArgumentParser(description="Apply all 58 audit pronunciation fixes.")
    parser.add_argument("--generate", action="store_true", help="Regenerate all patched & normalized verses")
    parser.add_argument("--patched-only", action="store_true", help="Regenerate only the explicitly listed verses")
    args = parser.parse_args()

    book = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    verses = book.get("verses", [])
    by_num = {int(v["num"]): v for v in verses}

    if OVERRIDES_PATH.exists():
        overrides = json.loads(OVERRIDES_PATH.read_text(encoding="utf-8"))
    else:
        overrides = {"_note": "", "global_words": {}, "verses": {}}

    v_overrides = overrides.setdefault("verses", {})

    patched_nums = set()
    for num, fixes in sorted(VERSE_TOKEN_FIXES.items()):
        v = by_num.get(num)
        if not v:
            print(f"[WARN] Verse #{num} not found in mulhat_380.json")
            continue

        num_str = str(num)
        existing = v_overrides.get(num_str, {})
        cur_sadr = existing.get("sadr", v["sadr"])
        cur_ajuz = existing.get("ajuz", v["ajuz"])

        new_sadr, ch_s = patch_line(cur_sadr, fixes)
        new_ajuz, ch_a = patch_line(cur_ajuz, fixes)
        all_ch = ch_s + ch_a

        if all_ch or new_sadr != cur_sadr or new_ajuz != cur_ajuz:
            existing["sadr"] = new_sadr
            existing["ajuz"] = new_ajuz
            v_overrides[num_str] = existing
            patched_nums.add(num)
            print(f"({num:03d}) Patched: {', '.join(all_ch) if all_ch else 'orthography normalized'}")
        else:
            # Still mark for regeneration so global normalizer updates its MP3
            patched_nums.add(num)
            print(f"({num:03d}) Already matched / queued for MP3 refresh")

    OVERRIDES_PATH.write_text(json.dumps(overrides, ensure_ascii=False, indent=2), encoding="utf-8")

    # Find every verse across all 380 touched by the universal normalizer or invariant words
    auto_normalized_nums = set()
    for v in verses:
        num = int(v["num"])
        raw_pair = f"{v['sadr']} | {v['ajuz']}"
        norm_pair = f"{normalize_arabic_orthography(v['sadr'])} | {normalize_arabic_orthography(v['ajuz'])}"
        if norm_pair != raw_pair:
            auto_normalized_nums.add(num)
            continue
        # Also include any verse containing invariant words like كقولهم, وفي, إلا, اللاتي, منى, فتى, الحمى, هؤلاء
        words = (v["sadr"] + " " + v["ajuz"]).split()
        for w in words:
            k = norm_key(w)
            if k in ("كقولهم", "وفي", "الا", "اللاتي", "هؤلاء", "مني", "بمني", "ومني", "فتي", "وفتي", "الحمي", "والحمي"):
                auto_normalized_nums.add(num)
                break

    # Print Verses 13 and 367 so we can inspect why both ends misfired
    loaded = load_overrides()
    print("\n" + "=" * 74)
    print("INSPECTION — Verses 13 & 367 (paste these two lines in chat to fix both ends):")
    for num in INSPECT_VERSES:
        v = by_num.get(num)
        if v:
            tts = to_arud_tts_text(v, loaded)
            print(f"  ({num:03d}) RAW : {v['sadr']}  ❖  {v['ajuz']}")
            print(f"  ({num:03d}) TTS : {tts}")
    print("=" * 74)

    target_nums = sorted(patched_nums if args.patched_only else (patched_nums | auto_normalized_nums | set(INSPECT_VERSES)))
    nums_csv = ",".join(str(n) for n in target_nums)
    print(f"\nSaved {len(patched_nums)} surgical verse patches -> {OVERRIDES_PATH}")
    print(f"Total verses improved (surgical + book-wide normalizer): {len(target_nums)}")

    if args.generate:
        print(f"Regenerating {len(target_nums)} MP3 files...")
        subprocess.run(
            [sys.executable, "generate_audio.py", "--verses", nums_csv, "--force"],
            check=False,
        )
    else:
        print("Run this command to regenerate all improved MP3s:")
        print(f"  python generate_audio.py --verses {nums_csv} --force")


if __name__ == "__main__":
    main()