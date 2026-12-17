import argparse
import asyncio
import json
import re
import shutil
import sys
from pathlib import Path
import edge_tts

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

DATA_PATH = Path("src/data/mulhat_380.json")
OVERRIDES_PATH = Path("audio_overrides.json")
AUDIO_DIR = Path("public/audio")
AUDITION_DIR = AUDIO_DIR / "audition"

VOICE = "ar-SA-HamedNeural"
RATE = "-8%"

DIACRITICS_RE = re.compile(r"[\u064B-\u0652\u0670\u200C\u0640]")
LEAD_PUNCT_RE = re.compile(r'^[:;؛.,،؟!"“”«»()\[\]—–\-]+')
TRAIL_PUNCT_RE = re.compile(r'[:;؛.,،؟!"“”«»()\[\]—–\-]+$')
PREFIX_VOWELS = {"و": "وَ", "ف": "فَ", "ب": "بِ", "ل": "لِ", "ك": "كَ"}


def strip_marks(word: str) -> str:
    return DIACRITICS_RE.sub("", word)


def replace_in_line(text: str, mapping: dict) -> str:
    tokens = text.replace("\u200C", "").replace("\u0670", "").split()
    for idx, raw_tok in enumerate(tokens):
        m_lead = LEAD_PUNCT_RE.match(raw_tok)
        lead = m_lead.group(0) if m_lead else ""
        rest = raw_tok[len(lead):]
        m_trail = TRAIL_PUNCT_RE.search(rest)
        trail = m_trail.group(0) if m_trail else ""
        core = rest[: len(rest) - len(trail)] if trail else rest

        k = strip_marks(core)
        if k in mapping:
            tokens[idx] = f"{lead}{mapping[k]}{trail}"
        elif len(k) > 2 and k[0] in PREFIX_VOWELS and k[1:] in mapping:
            tokens[idx] = f"{lead}{PREFIX_VOWELS[k[0]]}{mapping[k[1:]]}{trail}"
    return " ".join(tokens)


def build_candidates(v308: dict, v365: dict) -> dict:
    # --- Verse 308 candidates (patches BOTH Sadr and 'Ajuz) ---
    s308, a308 = v308["sadr"].strip(), v308["ajuz"].strip()

    def make_308(al_form: str, bare_form: str, li_form: str, end_dot: str) -> str:
        mp = {"الصلف": al_form, "صلف": bare_form, "للصلف": li_form}
        return f"{replace_in_line(s308, mp)}،  {replace_in_line(a308, mp)}{end_dot}"

    c308 = {
        # A: Kashida between لِ and فِ breaks MSA 'as-salf' dictionary lookup + natural Waqf
        "A": make_308("الصَّلِـفِ", "صَلِـفِ", "لِلصَّلِـفِ", "."),
        # B: Kashida + explicit Sukun (no period)
        "B": make_308("الصَّلِـفْ", "صَلِـفْ", "لِلصَّلِـفْ", ""),
        # C: Double Kashida + Dammah natural Waqf
        "C": make_308("الصَّـلِـفُ", "صَـلِـفُ", "لِلصَّـلِـفُ", "."),
        # D: Phonetic Ya' guide (guaranteed audible 'i')
        "D": make_308("الصَّلِيفْ", "صَلِيفْ", "لِلصَّلِيفْ", ""),
    }

    # --- Verse 365 candidates (patches BOTH Sadr and 'Ajuz) ---
    s365, a365 = v365["sadr"].strip(), v365["ajuz"].strip()

    def make_365(mp: dict, sep: str = "،  ", break_before_ayna: bool = False) -> str:
        s_out = replace_in_line(s365, mp)
        a_out = replace_in_line(a365, mp)
        if break_before_ayna:
            s_out = s_out.replace("كَأَيْنَ", "كَ. أَيْنَ").replace(" أَيْنَ", ". أَيْنَ")
            a_out = a_out.replace("كَأَيْنَ", "كَ. أَيْنَ").replace(" أَيْنَ", ". أَيْنَ")
        return f"{s_out}{sep}{a_out}"

    c365 = {
        # A: Break preposition/Mudaf syntax with '.' + Kashida inside each word + Ishba' on شَتَّانَا
        "A": make_365(
            {
                "أين": "أَيْـنَ",
                "أيان": "أَيَّـانَ",
                "وأيان": "وَ أَيَّـانَ",
                "كيف": "كَيْـفَ",
                "وكيف": "وَ كَيْـفَ",
                "شتان": "شَتَّـانَا",
                "وشتان": "وَ شَتَّـانَا",
            },
            sep=".  ",
            break_before_ayna=True,
        ),
        # B: Separate conjunctions + short pause after every Fathah word
        "B": make_365(
            {
                "أين": "أَيْنَ،",
                "كأين": "كَ: أَيْنَ،",
                "أيان": "أَيَّانَ،",
                "وأيان": "وَ أَيَّانَ،",
                "كيف": "كَيْفَ،",
                "وكيف": "وَ كَيْفَ،",
                "شتان": "شَتَّانَا",
                "وشتان": "وَ شَتَّانَا",
            },
            sep="  ",
        ),
        # C: Explicit Alif phonetic lock on all four (100% immune to -i / -u overrides)
        "C": make_365(
            {
                "أين": "أَيْنَا",
                "كأين": "كَأَيْنَا",
                "أيان": "أَيَّانَا",
                "وأيان": "وَأَيَّانَا",
                "كيف": "كَيْفَا",
                "وكيف": "وَكَيْفَا",
                "شتان": "شَتَّانَا",
                "وشتان": "وَشَتَّانَا",
            },
            sep="،  ",
        ),
        # D: Hybrid — fresh sentence break for أَيْنَ & كَيْفَ, explicit Alif on أَيَّانَا & شَتَّانَا
        "D": make_365(
            {
                "أين": "أَيْنَ",
                "كأين": "كَ. أَيْنَ",
                "أيان": "أَيَّانَا",
                "وأيان": "وَأَيَّانَا",
                "كيف": "كَيْفَ",
                "وكيف": "وَكَيْفَ",
                "شتان": "شَتَّانَا",
                "وشتان": "وَشَتَّانَا",
            },
            sep=".  ",
            break_before_ayna=True,
        ),
    }

    return {308: c308, 365: c365}


async def render_one(out_path: Path, text: str):
    comm = edge_tts.Communicate(text=text, voice=VOICE, rate=RATE)
    await comm.save(str(out_path))


async def main():
    parser = argparse.ArgumentParser(description="Audition & lock final fixes for Verses 308 and 365.")
    parser.add_argument(
        "--pick",
        nargs="+",
        default=[],
        help="Promote winning takes to live audio & clean audition folder, e.g. --pick 308=A 365=C",
    )
    args = parser.parse_args()

    book = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    by_num = {int(v["num"]): v for v in book.get("verses", [])}
    v308, v365 = by_num[308], by_num[365]
    candidates = build_candidates(v308, v365)

    print("=" * 74)
    print(f"(308) RAW v5: {v308['sadr']}  ❖  {v308['ajuz']}")
    print(f"(365) RAW v5: {v365['sadr']}  ❖  {v365['ajuz']}")
    print("=" * 74)

    if args.pick:
        overrides = json.loads(OVERRIDES_PATH.read_text(encoding="utf-8"))
        v_over = overrides.setdefault("verses", {})

        for item in args.pick:
            num_str, label = item.split("=", 1)
            num = int(num_str.strip())
            label = label.strip().upper()
            src = AUDITION_DIR / f"{num}_{label}.mp3"
            dst = AUDIO_DIR / f"{num:03d}.mp3"
            if not src.exists():
                raise FileNotFoundError(f"Missing {src}. Run 'python fix_308_365.py' first.")
            shutil.copy2(src, dst)
            v_over[str(num)] = {"raw_tts": candidates[num][label]}
            print(f"Promoted {src.name} -> {dst.name} and locked raw_tts in {OVERRIDES_PATH}")

        OVERRIDES_PATH.write_text(json.dumps(overrides, ensure_ascii=False, indent=2), encoding="utf-8")

        # Clean up temporary audition folder so it won't bloat final APK/.exe builds
        if AUDITION_DIR.exists():
            shutil.rmtree(AUDITION_DIR)
            print(f"Cleaned up temporary folder: {AUDITION_DIR}")
        print("\nAll done! Bump ?v=v5d in src/utils/audioPlayer.js and hard-refresh.")
        return

    AUDITION_DIR.mkdir(parents=True, exist_ok=True)
    tasks = []
    for num, takes in candidates.items():
        print(f"\nVerse {num} takes:")
        for label, text in takes.items():
            print(f"  [{label}] {text}")
            tasks.append(render_one(AUDITION_DIR / f"{num}_{label}.mp3", text))

    await asyncio.gather(*tasks)
    print("\nSaved 8 audition takes to public/audio/audition/ (308_A..D.mp3 & 365_A..D.mp3).")
    print("Listen to them, then lock your two winners with one command, e.g.:")
    print("  python fix_308_365.py --pick 308=A 365=C")


if __name__ == "__main__":
    asyncio.run(main())