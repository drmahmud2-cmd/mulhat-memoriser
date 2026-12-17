import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

from generate_audio import load_overrides, to_arud_tts_text

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

DATA_PATH = Path("src/data/mulhat_380.json")
OVERRIDES_PATH = Path("audio_overrides.json")
GEN_AUDIO_PATH = Path("generate_audio.py")
BACKUP_PATH = Path("audio_overrides_pre_v5_backup.json")
AUDIO_DIR = Path("public/audio")
ZWNJ = "\u200C"

DIACRITICS_RE = re.compile(r"[\u064B-\u0652\u0670\u200C\u0640]")
LEAD_PUNCT_RE = re.compile(r'^[:;؛.,،؟!"“”«»()\[\]—–\-]+')
TRAIL_PUNCT_RE = re.compile(r'[:;؛.,،؟!"“”«»()\[\]—–\-]+$')
PREFIX_VOWELS = {"و": "وَ", "ف": "فَ", "ب": "بِ", "ل": "لِ", "ك": "كَ"}

# Book-wide safe phonetic fixes for ar-SA-HamedNeural on clean v5 text
V5_GLOBAL_WORDS = {
    "عَمْرٌو": "عَمْرُنْ",
    "وَعَمْرٌو": "وَعَمْرُنْ",
    "فَعَمْرٌو": "فَعَمْرُنْ",
    "عَمْرٍو": "عَمْرِنْ",
    "وَعَمْرٍو": "وَعَمْرِنْ",
    "بِعَمْرٍو": "بِعَمْرِنْ",
    "لِعَمْرٍو": "لِعَمْرِنْ",
    "كَعَمْرٍو": "كَعَمْرِنْ",
    "أُولُو": "أُلُو",
    "وَأُولُو": "وَأُلُو",
    "أُولِي": "أُلِي",
    "وَأُولِي": "وَأُلِي",
    "أُولَئِكَ": "أُلَائِكَ",
    "هَؤُلَاءِ": "هَاؤُلَاءِ",
    "مِائَةٌ": "مِئَةٌ",
    "مِائَةٍ": "مِئَةٍ",
    "مِائَةً": "مِئَةً",
    "كَقَوْلِهِمْ": f"كَقَوْلِ{ZWNJ}هِمْ",
    "مُلْحَةُ": "مُلْحَتُ",
    "مُلْحَةَ": "مُلْحَتَ",
    "مُلْحَةِ": "مُلْحَتِ",
    "عَيْبًا": "عَيْبَنْ",
    "هِبَةٍ": "هِبَتِنْ",
    "الْمَوْلَى": "الْمَوْلَا",
    "المَوْلَى": "الْمَوْلَا",
    "لِلْمَوْلَى": "لِلْمَوْلَا",
    "وَالْمَوْلَى": "وَالْمَوْلَا",
}

# Targeted per-verse token fixes for all 14 reported items
TARGETED_TOKEN_FIXES = {
    8: {"إلى": "إِلَى", "وإلى": "وَإِلَى"},
    73: {"منى": "مِنَى", "بمنى": "بِمِنَى", "ومنى": "وَمِنَى"},
    177: {"الله": "اللَّهُ"},
    197: {"الله": "اللَّهِي"},
    330: {"ولا": "وَ لَا", "تحاضر": "تُحَاضِرْ", "تخاصم": "تُخَاصِمْ"},
    332: {"ألا": "أَلَا"},
    335: {"الوعود": "الْوُعُودِ"},
    358: {"هؤلاء": "هَاؤُلَاءِ"},
    363: {"من": "مِنْ", "ومن": "وَ مِنْ", "واستبن": "وَاسْتَبِنْ", "استبن": "اسْتَبِنْ"},
    365: {"أين": "أَيْنَ", "أيان": "أَيَّانَ", "كيف": "كَيْفَ", "شتان": "شَتَّانَ"},
    367: {"فإن": "فَإِنْ", "الفطن": "الْفَطِنْ"},
    374: {"ملحة": "مُلْحَتُ"},
    376: {"عيبا": "عَيْبَنْ"},
    377: {"المولى": "الْمَوْلَا", "للمولى": "لِلْمَوْلَا"},
    379: {"سنته": "سُنَّتِهِ", "وسنته": "وَسُنَّتِهِ"},
}


def strip_marks(word: str) -> str:
    return DIACRITICS_RE.sub("", word)


def patch_line(text: str, fixes: dict, verse_num: int) -> str:
    cleaned = text.replace("\u200C", "").replace("\u0670", "")
    tokens = cleaned.split()
    for idx, raw_tok in enumerate(tokens):
        m_lead = LEAD_PUNCT_RE.match(raw_tok)
        lead = m_lead.group(0) if m_lead else ""
        rest = raw_tok[len(lead):]
        m_trail = TRAIL_PUNCT_RE.search(rest)
        trail = m_trail.group(0) if m_trail else ""
        core = rest[: len(rest) - len(trail)] if trail else rest

        k = strip_marks(core)
        # Verse 197 has اللَّهَ اللَّهَ (Nasb) at start and عِبَادَ اللَّهِ (Jarr) at end
        if verse_num == 197 and k == "الله":
            if idx == len(tokens) - 1:
                tokens[idx] = f"{lead}اللَّهِي{trail}"
            continue

        if k in fixes:
            tokens[idx] = f"{lead}{fixes[k]}{trail}"
        elif len(k) > 2 and k[0] in PREFIX_VOWELS and k[1:] in fixes:
            tokens[idx] = f"{lead}{PREFIX_VOWELS[k[0]]}{fixes[k[1:]]}{trail}"

    result = " ".join(tokens)
    # Verse 365: insert a gentle pause before أَيْنَ so TTS doesn't impose Mudaf-genitive case
    if verse_num == 365 and " أَيْنَ" in result and "، أَيْنَ" not in result:
        result = result.replace(" أَيْنَ", "، أَيْنَ", 1)
    return result


def verify_audio_files(total_expected=380):
    missing, corrupt = [], []
    total_bytes = 0
    for n in range(1, total_expected + 1):
        f = AUDIO_DIR / f"{n:03d}.mp3"
        if not f.exists():
            missing.append(n)
        else:
            sz = f.stat().st_size
            total_bytes += sz
            if sz < 2048:
                corrupt.append((n, sz))
    print("\n" + "=" * 72)
    print(f"MP3 Audit: {total_expected - len(missing)} / {total_expected} present | Total size: {total_bytes / (1024 * 1024):.2f} MB")
    if missing:
        print(f"Missing ({len(missing)}): {missing[:20]}")
    if corrupt:
        print(f"Suspiciously small (<2KB): {corrupt[:20]}")
    if not missing and not corrupt:
        print("All 380 MP3 files verified healthy!")
    print("=" * 72)


def main():
    parser = argparse.ArgumentParser(description="Sync v5 text & lock all 14 pronunciation fixes.")
    parser.add_argument("--targeted-only", action="store_true", help="Regenerate ONLY the targeted & منى/الله verses (~10s)")
    parser.add_argument("--rebuild-all", action="store_true", help="Regenerate ALL 380 MP3s cleanly from v5")
    args = parser.parse_args()

    if not DATA_PATH.exists():
        raise FileNotFoundError("Missing src/data/mulhat_380.json. Run python extract_mulhat.py first.")

    # Sanity-check generate_audio.py so the old ألا->إلا collision cannot return
    gen_src = GEN_AUDIO_PATH.read_text(encoding="utf-8")
    if "strip_for_invariant_key" in gen_src and "strip_diacritics_keep_hamzah" not in gen_src:
        print("[ERROR] Your generate_audio.py is still on the older Hamzah-collapsing version!")
        print("Please replace generate_audio.py with the Hamzah-safe version first.")
        sys.exit(1)

    book = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    verses = book.get("verses", [])
    by_num = {int(v["num"]): v for v in verses}

    if OVERRIDES_PATH.exists() and not BACKUP_PATH.exists():
        BACKUP_PATH.write_text(OVERRIDES_PATH.read_text(encoding="utf-8"), encoding="utf-8")
        print(f"Backed up previous overrides -> {BACKUP_PATH}")

    verse_overrides = {}
    affected_nums = set(TARGETED_TOKEN_FIXES.keys())

    # 1. Auto-detect EVERY verse in the book containing مِنَى or ending a hemistich in الله
    mina_verses = []
    allah_end_verses = []
    for v in verses:
        num = int(v["num"])
        s_toks = v["sadr"].split()
        a_toks = v["ajuz"].split()
        all_keys = [strip_marks(LEAD_PUNCT_RE.sub("", TRAIL_PUNCT_RE.sub("", w))) for w in s_toks + a_toks]

        if any(k in ("منى", "بمنى", "ومنى", "فمنى") for k in all_keys):
            mina_verses.append(num)
            affected_nums.add(num)
            entry = verse_overrides.setdefault(str(num), {})
            entry["wasl"] = True  # Keeps مِنَى flowing cleanly without clipping or doubling

        s_last = strip_marks(TRAIL_PUNCT_RE.sub("", s_toks[-1])) if s_toks else ""
        a_last = strip_marks(TRAIL_PUNCT_RE.sub("", a_toks[-1])) if a_toks else ""
        if s_last in ("الله", "والله", "فالله", "بالله", "لله"):
            allah_end_verses.append((num, "sadr", s_toks[-1]))
            affected_nums.add(num)
            verse_overrides.setdefault(str(num), {})["wasl"] = True
        if a_last in ("الله", "والله", "فالله", "بالله", "لله"):
            allah_end_verses.append((num, "ajuz", a_toks[-1]))
            affected_nums.add(num)

    # 2. Apply all 14 explicit fixes dynamically on top of v5's text
    for num, fixes in sorted(TARGETED_TOKEN_FIXES.items()):
        v = by_num.get(num)
        if not v:
            continue
        entry = verse_overrides.setdefault(str(num), {})
        s_patched = patch_line(v["sadr"], fixes, num)
        a_patched = patch_line(v["ajuz"], fixes, num)
        entry["sadr"] = s_patched
        entry["ajuz"] = a_patched

        if num == 8:
            entry["wasl"] = True
            entry["no_ishba_sadr"] = True
        elif num == 177:
            entry["wasl"] = True
        elif num == 197:
            entry["no_ishba_ajuz"] = True
        elif num in (363, 367):
            # Build verbatim raw_tts with Wasl on Sadr and NO trailing period so -in isn't clipped
            entry["raw_tts"] = f"{s_patched}  {a_patched}"
        elif num == 379:
            # Explicit trailing period with no Ishba' so وَسُنَّتِهِ. reads crisply as 'wa sunnatih'
            entry["no_ishba_ajuz"] = True

    clean_overrides = {
        "_note": "v5-native phonetic & prosody overrides (includes all 14 reported pronunciation fixes).",
        "global_words": V5_GLOBAL_WORDS,
        "verses": verse_overrides,
    }
    OVERRIDES_PATH.write_text(json.dumps(clean_overrides, ensure_ascii=False, indent=2), encoding="utf-8")

    # 3. Print full verification of all targeted verses
    loaded = load_overrides()
    print(f"Found مِنَى in verse(s): {mina_verses}")
    print(f"Found hemistich-end الله in verse(s): {allah_end_verses}")
    print("\n" + "=" * 72)
    print("EXACT TTS STRINGS FOR ALL TARGETED VERSES:")
    for n in sorted(affected_nums):
        v = by_num.get(n)
        if v:
            print(f"  ({n:03d}) {to_arud_tts_text(v, loaded)}")
    print("=" * 72)

    if args.rebuild_all:
        print("\nRegenerating ALL 380 MP3s cleanly from v5...")
        subprocess.run([sys.executable, "generate_audio.py", "--force"], check=False)
    elif args.targeted_only:
        nums_csv = ",".join(str(n) for n in sorted(affected_nums))
        print(f"\nRegenerating {len(affected_nums)} targeted MP3s: {nums_csv}")
        subprocess.run([sys.executable, "generate_audio.py", "--verses", nums_csv, "--force"], check=False)

    verify_audio_files(len(verses))


if __name__ == "__main__":
    main()
