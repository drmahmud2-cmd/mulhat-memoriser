import argparse
import asyncio
import json
import re
import unicodedata
from pathlib import Path
import edge_tts

DATA_PATH = Path("src/data/mulhat_380.json")
OVERRIDES_PATH = Path("audio_overrides.json")
AUDIO_DIR = Path("public/audio")

DEFAULT_VOICE = "ar-SA-HamedNeural"
DEFAULT_RATE = "-8%"
CONCURRENCY = 4
MAX_RETRIES = 3

FATHATAN = "\u064B"
DAMMATAN = "\u064C"
KASRATAN = "\u064D"
FATHAH = "\u064E"
DAMMAH = "\u064F"
KASRAH = "\u0650"
SHADDAH = "\u0651"
SUKUN = "\u0652"
ZWNJ = "\u200C"

TRAILING_MARKS_RE = re.compile(r"[\u064B-\u0652\u0670]+$")
DIACRITICS_RE = re.compile(r"[\u064B-\u0652\u0670\u200C\u0640]")
INTERNAL_PUNCT_RE = re.compile(r'[:;؛"“”«»()\[\]—–\-]+')
VOWEL_MARKS = (FATHAH, DAMMAH, KASRAH, FATHATAN, DAMMATAN, KASRATAN)

# Exact-Hamzah invariant fixes (never collapses أ / إ / آ)
INVARIANT_EXACT_HAMZAH = {
    "كقولهم": f"كَقَوْلِ{ZWNJ}هِمْ",
    "كقولك": f"كَقَوْلِ{ZWNJ}كَ",
    "كقوله": f"كَقَوْلِ{ZWNJ}هِ",
    "وفي": "وَفِي",
    "ولا": "وَلَا",
    "إلا": "إِلَّا",
    "ألا": "أَلَا",
    "إلى": "إِلَى",
    "وإلى": "وَإِلَى",
    "فإلى": "فَإِلَى",
    "على": "عَلَى",
    "وعلى": "وَعَلَى",
    "اللاتي": "اللَّاتِي",
    "هؤلاء": "هَاؤُلَاءِ",
    "منى": "مِنَى",
    "بمنى": "بِمِنَى",
    "ومنى": "وَمِنَى",
    "فتى": "فَتَى",
    "وفتى": "وَفَتَى",
    "الحمى": "الْحِمَى",
    "والحمى": "وَالْحِمَى",
}

# Words ending in ى that must NEVER be converted to ا (prevents إلى->إلا & منى->منّا)
KEEP_MAQSURAH_WORDS = {
    "إلى", "وإلى", "فإلى", "على", "وعلى", "فعلى",
    "منى", "بمنى", "ومنى", "فمنى",
    "فتى", "وفتى", "الحمى", "والحمى",
    "المولى", "والمولى", "بالمولى", "للمولى",
}

ALLAH_FORMS = {"الله", "والله", "فالله", "بالله", "لله", "تالله"}


def load_overrides():
    if not OVERRIDES_PATH.exists():
        return {"global_words": {}, "verses": {}}
    raw = json.loads(OVERRIDES_PATH.read_text(encoding="utf-8"))
    return {
        "global_words": raw.get("global_words", {}),
        "verses": raw.get("verses", {}),
    }


def strip_diacritics_keep_hamzah(word: str) -> str:
    return DIACRITICS_RE.sub("", word)


def normalize_arabic_orthography(text: str) -> str:
    """Fix Word RTL diacritic-order bugs, presentation forms, and Hamzat al-Wasl typos."""
    s = text or ""

    # 1. Fuse isolated presentation-form Waw + space (e.g. Verse 60: 'ﻭ افْزَعْ' -> 'وَافْزَعْ')
    s = re.sub(r"[\uFEED\uFEEE]\s+", "وَ", s)
    s = "".join(
        unicodedata.normalize("NFKC", ch) if ("\uFB50" <= ch <= "\uFDFF" or "\uFE70" <= ch <= "\uFEFF") else ch
        for ch in s
    )

    # 2. Fix standalone Hamzah + Alif ('ءاخِرَهُ' -> 'آخِرَهُ')
    s = s.replace("ءا", "آ")

    # 3. Fix Kasrah + Alif Maqsurah typo ('وَاكْتَفِى' -> 'وَاكْتَفِي')
    s = s.replace(KASRAH + "ى", KASRAH + "ي")

    # 4. Fix Hamzat al-Wasl with stray vowel after prefix ('واَلنُّونُ' -> 'وَالنُّونُ')
    s = re.sub(r"(^|\s)([وفك])[\u064E-\u0650]?ا[\u064E-\u0652]+ل", r"\1\2َال", s)
    s = re.sub(r"(^|\s)ب[\u064E-\u0650]?ا[\u064E-\u0652]+ل", r"\1بِال", s)
    s = re.sub(r"(^|\s)ا[\u064E-\u0652]+ل", r"\1ال", s)

    # 5. Fix 'لا' ligature diacritic-order bug ('غُلاَمُ'->'غُلَامُ', 'إلاَّ'->'إلَّا', 'خِلاًّ'->'خِلًّا')
    def fix_la_ligature(m):
        combined = m.group(1) + m.group(2)
        sh = SHADDAH if SHADDAH in combined else ""
        vw = FATHATAN if FATHATAN in combined else FATHAH
        return f"ل{sh}{vw}ا"

    s = re.sub(r"ل([\u064B\u064E\u0651]*)ا([\u064B\u064E\u0651]+)", fix_la_ligature, s)

    # 6. Fix consonant + bare Alif + Fathah/Fathatan typed backwards
    s = re.sub(r"([\u0628-\u064A])ا([\u064B\u064E])", r"\1\2ا", s)

    # 7. Ensure Alif with Hamzah below (إ) carries Kasrah
    s = re.sub(r"إ(?!\u0650)", "إِ", s)

    # 8. Unvocalized double-Waw start ('ووحِّدِ' -> 'وَوَحِّدِ')
    s = re.sub(r"(^|\s)وو(?!\u0652)", r"\1وَو", s)

    return s


def apply_word_fixes(text: str, global_words: dict) -> str:
    tokens = text.split(" ")
    out = []
    for tok in tokens:
        if tok in global_words:
            out.append(global_words[tok])
            continue
        key = strip_diacritics_keep_hamzah(tok)
        if key in INVARIANT_EXACT_HAMZAH:
            out.append(INVARIANT_EXACT_HAMZAH[key])
            continue
        out.append(tok)
    return " ".join(out)


def clean_hemistich_for_tts(text: str) -> str:
    s = normalize_arabic_orthography(text)
    s = INTERNAL_PUNCT_RE.sub(" ", s)
    s = re.sub(r"[.,،؟!]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def split_ending(s: str):
    m = TRAILING_MARKS_RE.search(s)
    if m:
        stem = s[: m.start()]
        marks = m.group(0)
    else:
        stem = s
        marks = ""

    if not stem:
        return stem, marks, "none"

    last_ch = stem[-1]
    has_vowel = any(v in marks for v in VOWEL_MARKS)

    if SUKUN in marks:
        kind = "sukun"
    elif last_ch in ("ا", "ى", "آ"):
        kind = "long_a"
    elif last_ch == "و" and not has_vowel:
        kind = "long_u"
    elif last_ch == "ي" and not has_vowel:
        kind = "long_i"
    elif KASRAH in marks or KASRATAN in marks:
        kind = "i"
    elif DAMMAH in marks or DAMMATAN in marks:
        kind = "u"
    elif FATHAH in marks or FATHATAN in marks:
        kind = "a"
    else:
        kind = "none"

    return stem, marks, kind


def apply_ishba(stem: str, marks: str, kind: str, stretch_a: bool = False) -> str:
    if not stem:
        return stem

    last_word = stem.split(" ")[-1]
    last_key = strip_diacritics_keep_hamzah(last_word)

    # Protect Lafz al-Jalalah & collision-prone Alif Maqsurah words
    if last_key in ALLAH_FORMS or last_key in KEEP_MAQSURAH_WORDS:
        return stem + marks

    last_ch = stem[-1]
    shaddah = SHADDAH if SHADDAH in marks else ""

    if kind == "sukun":
        if last_ch == "ة":
            return stem[:-1] + "ه" + SUKUN
        return stem + shaddah + SUKUN

    if kind == "long_a":
        if last_ch in ("ا", "ى") and len(stem) >= 2:
            prefix = stem[:-1]
            pm = TRAILING_MARKS_RE.search(prefix)
            if pm:
                p_base = prefix[: pm.start()]
                p_marks = pm.group(0)
            else:
                p_base = prefix
                p_marks = ""

            # Guard plural Alif al-Fariqah (قَالُوا / رَأَوْا)
            if last_ch == "ا" and p_base.endswith("و") and (FATHAH not in p_marks and FATHATAN not in p_marks):
                return stem

            p_marks = p_marks.replace(FATHATAN, FATHAH)
            if FATHAH not in p_marks:
                p_marks += FATHAH
            if SHADDAH in p_marks:
                p_marks = SHADDAH + FATHAH

            tail = "اا" if stretch_a else "ا"
            return p_base + p_marks + tail
        return stem

    if kind in ("long_u", "long_i"):
        return stem

    if kind == "i":
        if last_ch == "ء":
            return stem[:-1] + "ئ" + KASRAH + "ي"
        if last_ch == "ة":
            return stem[:-1] + "ت" + KASRAH + "ي"
        return stem + shaddah + KASRAH + "ي"

    if kind == "u":
        if last_ch == "ء":
            return stem[:-1] + "ؤ" + DAMMAH + "و"
        if last_ch == "ة":
            return stem[:-1] + "ت" + DAMMAH + "و"
        return stem + shaddah + DAMMAH + "و"

    if kind == "a":
        tail = "اا" if stretch_a else "ا"
        if last_ch == "ة":
            return stem[:-1] + "ت" + FATHAH + tail
        return stem + shaddah + FATHAH + tail

    return stem + marks


def to_arud_tts_text(verse: dict, overrides: dict, mode: str = "ishba", stretch_a: bool = False) -> str:
    v_override = overrides["verses"].get(str(verse["num"]), {})
    if "raw_tts" in v_override and v_override["raw_tts"].strip():
        return v_override["raw_tts"].strip()

    sadr = v_override.get("sadr", verse["sadr"])
    ajuz = v_override.get("ajuz", verse["ajuz"])

    s_clean = apply_word_fixes(clean_hemistich_for_tts(sadr), overrides["global_words"])
    a_clean = apply_word_fixes(clean_hemistich_for_tts(ajuz), overrides["global_words"])

    s_stem, s_marks, s_kind = split_ending(s_clean)
    a_stem, a_marks, a_kind = split_ending(a_clean)

    if a_kind == "sukun" and a_stem.endswith("ه") and s_stem.endswith("ة"):
        s_kind = "sukun"
    elif s_kind == "sukun" and s_stem.endswith("ه") and a_stem.endswith("ة"):
        a_kind = "sukun"

    if a_kind == "sukun" and (DAMMATAN in s_marks or KASRATAN in s_marks):
        s_kind = "sukun"
    elif s_kind == "sukun" and (DAMMATAN in a_marks or KASRATAN in a_marks):
        a_kind = "sukun"

    base_vowel = {
        "i": "i", "long_i": "i",
        "u": "u", "long_u": "u",
        "a": "a", "long_a": "a",
        "sukun": "sukun",
    }
    if s_kind == "none" and a_kind in base_vowel:
        s_kind = base_vowel[a_kind]
    elif a_kind == "none" and s_kind in base_vowel:
        a_kind = base_vowel[s_kind]

    no_ishba_s = bool(v_override.get("no_ishba_sadr"))
    no_ishba_a = bool(v_override.get("no_ishba_ajuz"))

    a_out = a_clean if no_ishba_a else apply_ishba(a_stem, a_marks, a_kind, stretch_a=stretch_a)
    end_punct = "" if a_kind in ("long_a", "a") else "."

    # Avoid Waqf comma when Sadr ends in Lafz al-Jalalah (keeps full Dammah/Kasrah)
    s_last_key = strip_diacritics_keep_hamzah(s_clean.split(" ")[-1]) if s_clean else ""
    if mode == "wasl" or v_override.get("wasl") or s_last_key in ALLAH_FORMS:
        return f"{s_clean} {a_out}{end_punct}"

    s_out = s_clean if no_ishba_s else apply_ishba(s_stem, s_marks, s_kind, stretch_a=stretch_a)
    return f"{s_out}،  {a_out}{end_punct}"


def parse_verse_selection(spec: str) -> set:
    selected = set()
    for part in spec.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            lo, hi = part.split("-", 1)
            selected.update(range(int(lo), int(hi) + 1))
        else:
            selected.add(int(part))
    return selected


async def generate_one(sem, verse, overrides, voice, rate, mode, stretch_a=False, force=False):
    num = int(verse["num"])
    out_file = AUDIO_DIR / f"{num:03d}.mp3"

    if not force and out_file.exists() and out_file.stat().st_size > 1024:
        return ("skipped", num)

    text = to_arud_tts_text(verse, overrides, mode=mode, stretch_a=stretch_a)

    async with sem:
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)
                await communicate.save(str(out_file))
                return ("generated", num)
            except Exception as exc:
                if attempt == MAX_RETRIES:
                    return ("failed", f"{num}: {exc}")
                await asyncio.sleep(1.5 * attempt)


async def main():
    parser = argparse.ArgumentParser(description="Generate 'Arud-accurate Arabic MP3s.")
    parser.add_argument("--voice", default=DEFAULT_VOICE)
    parser.add_argument("--rate", default=DEFAULT_RATE)
    parser.add_argument("--mode", choices=["ishba", "wasl"], default="ishba")
    parser.add_argument("--stretch-a", action="store_true")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--verses", default="", help="Regenerate specific verses, e.g. 8,73,177")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    overrides = load_overrides()
    verses = data.get("verses", [])

    if args.verses:
        wanted = parse_verse_selection(args.verses)
        verses = [v for v in verses if int(v["num"]) in wanted]
    elif args.limit > 0:
        verses = verses[: args.limit]

    if args.dry_run:
        for v in verses:
            print(f"({v['num']:03d}) {to_arud_tts_text(v, overrides, mode=args.mode, stretch_a=args.stretch_a)}")
        return

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(CONCURRENCY)
    tasks = [
        generate_one(sem, v, overrides, args.voice, args.rate, args.mode, args.stretch_a, args.force)
        for v in verses
    ]

    generated = skipped = failed = 0
    for coro in asyncio.as_completed(tasks):
        status, info = await coro
        if status == "generated":
            generated += 1
            print(f"[{generated + skipped}/{len(verses)}] Generated {info:03d}.mp3")
        elif status == "skipped":
            skipped += 1
        else:
            failed += 1
            print(f"FAILED verse {info}")

    print(f"\nDone -> Generated: {generated} | Skipped: {skipped} | Failed: {failed}")


if __name__ == "__main__":
    asyncio.run(main())