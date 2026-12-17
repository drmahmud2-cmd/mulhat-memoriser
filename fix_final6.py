import asyncio
import json
import re
import subprocess
import sys
from pathlib import Path
import edge_tts

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

DATA_PATH = Path("src/data/mulhat_380.json")
OVERRIDES_PATH = Path("audio_overrides.json")
AUDITION_DIR = Path("public/audio/audition")

VOICE = "ar-SA-HamedNeural"
RATE = "-8%"

DIACRITICS_RE = re.compile(r"[\u064B-\u0652\u0670\u200C\u0640]")
LEAD_PUNCT_RE = re.compile(r'^[:;؛.,،؟!"“”«»()\[\]—–\-]+')
TRAIL_PUNCT_RE = re.compile(r'[:;؛.,،؟!"“”«»()\[\]—–\-]+$')
PREFIX_VOWELS = {"و": "وَ", "ف": "فَ", "ب": "بِ", "ل": "لِ", "ك": "كَ"}


def strip_marks(word: str) -> str:
    return DIACRITICS_RE.sub("", word)


def replace_tokens(text: str, mapping: dict) -> str:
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


async def render_audition(filename: str, text: str):
    AUDITION_DIR.mkdir(parents=True, exist_ok=True)
    out = AUDITION_DIR / filename
    comm = edge_tts.Communicate(text=text, voice=VOICE, rate=RATE)
    await comm.save(str(out))


async def build_and_generate():
    book = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    by_num = {int(v["num"]): v for v in book.get("verses", [])}

    overrides = (
        json.loads(OVERRIDES_PATH.read_text(encoding="utf-8"))
        if OVERRIDES_PATH.exists()
        else {"_note": "", "global_words": {}, "verses": {}}
    )
    v_over = overrides.setdefault("verses", {})

    # 1. Verse 8: keep وَإِلَى in Wasl and switch final وَعَلَى -> وَعَلَا (real verb 'alā -> full long ā)
    v8 = by_num[8]
    s8 = replace_tokens(v8["sadr"], {"إلى": "إِلَى", "وإلى": "وَإِلَى"})
    a8 = replace_tokens(v8["ajuz"], {"على": "عَلَا", "وعلى": "وَعَلَا"})
    v_over["8"] = {"raw_tts": f"{s8}  {a8}"}

    # 2. Verse 308: الصَّلِفُ. -> natural Waqf on ف while keeping Kasrah on لِ (aṣ-ṣalif)
    v308 = by_num[308]
    s308 = v308["sadr"].strip()
    a308_A = replace_tokens(v308["ajuz"], {"الصلف": "الصَّلِفُ", "صلف": "صَلِفُ"})
    a308_B = replace_tokens(v308["ajuz"], {"الصلف": "الصَّلِيفْ", "صلف": "صَلِيفْ"})
    v_over["308"] = {"raw_tts": f"{s308}،  {a308_A}."}

    # 3. Verse 363: keep وَ مِنْ fix + وَاسْتَبِنِ. (natural Waqf on ن while preserving Kasrah on بِ)
    v363 = by_num[363]
    s363 = replace_tokens(v363["sadr"], {"من": "مِنْ", "ومن": "وَ مِنْ"})
    a363_A = replace_tokens(v363["ajuz"], {"واستبن": "وَاسْتَبِنِ", "استبن": "اسْتَبِنِ"})
    a363_B = replace_tokens(v363["ajuz"], {"واستبن": "وَاسْتَبِينْ", "استبن": "اسْتَبِينْ"})
    v_over["363"] = {"raw_tts": f"{s363}  {a363_A}."}

    # 4. Verse 365: break syntactic case override using preserved ':' and '،' inside raw_tts
    v365 = by_num[365]
    map365 = {"أين": "أَيْنَ", "أيان": "أَيَّانَ", "كيف": "كَيْفَ", "شتان": "شَتَّانَ"}
    s365 = replace_tokens(v365["sadr"], map365)
    a365 = replace_tokens(v365["ajuz"], map365)
    # Break preposition/Mudaf attachment before أَيْنَ and كَيْفَ
    s365_A = s365.replace("كَأَيْنَ", "كَ، أَيْنَ").replace(" أَيْنَ", ": أَيْنَ")
    a365_A = a365.replace("كَيْفَ", "، كَيْفَ").replace("، ، ", "، ")
    raw365_A = f"{s365_A}،  {a365_A}"
    # Backup B: isolate each of the four Fathah words with explicit punctuation & Ishba' on end if شَتَّانَ
    s365_B = s365.replace("كَأَيْنَ", "كَ: «أَيْنَ»").replace(" أَيْنَ", ": «أَيْنَ»").replace("وَأَيَّانَ", "، وَ«أَيَّانَ»")
    a365_B = a365.replace("كَيْفَ", "«كَيْفَ»").replace("وَشَتَّانَ", "، وَ«شَتَّانَا»")
    raw365_B = f"{s365_B}،  {a365_B}"
    v_over["365"] = {"raw_tts": raw365_A}

    # 5. Verse 367: keep فَإِنْ in Wasl + الْفَطِنُ. (natural Waqf on ن while preserving Kasrah on طِ)
    v367 = by_num[367]
    s367 = replace_tokens(v367["sadr"], {"فإن": "فَإِنْ", "إن": "إِنْ"})
    a367_A = replace_tokens(v367["ajuz"], {"الفطن": "الْفَطِنُ", "فطن": "فَطِنُ"})
    a367_B = replace_tokens(v367["ajuz"], {"الفطن": "الْفَطِينْ", "فطن": "فَطِينْ"})
    v_over["367"] = {"raw_tts": f"{s367}  {a367_A}."}

    # 6. Verse 379: force clear 't' and 'ih' in وَسُنَّتِهْ (no trailing period that triggers feminine 'sunnah')
    v379 = by_num[379]
    s379 = v379["sadr"].strip()
    a379_A = replace_tokens(v379["ajuz"], {"سنته": "سُنَّتِهِ", "وسنته": "وَسُنَّتِهِ"})
    a379_B = replace_tokens(v379["ajuz"], {"سنته": "سُنَّتِيهْ", "وسنته": "وَسُنَّتِيهْ"})
    a379_C = replace_tokens(v379["ajuz"], {"سنته": "سُنَّتِهِي", "وسنته": "وَسُنَّتِهِي"})
    v_over["379"] = {"raw_tts": f"{s379}،  {a379_A}"}

    OVERRIDES_PATH.write_text(json.dumps(overrides, ensure_ascii=False, indent=2), encoding="utf-8")

    # Print exact RAW & LIVE raw_tts strings for all 6 verses
    print("=" * 74)
    print("FINAL 6 VERSES — RAW (from v5) vs LIVE raw_tts:")
    for num in (8, 308, 363, 365, 367, 379):
        v = by_num[num]
        print(f"({num:03d}) RAW : {v['sadr']}  ❖  {v['ajuz']}")
        print(f"({num:03d}) LIVE: {v_over[str(num)]['raw_tts']}")
    print("=" * 74)

    # Regenerate the 6 live MP3s in public/audio/
    print("\nRegenerating live MP3s for verses 8, 308, 363, 365, 367, 379...")
    subprocess.run(
        [sys.executable, "generate_audio.py", "--verses", "8,308,363,365,367,379", "--force"],
        check=False,
    )

    # Also generate quick backup audition takes in public/audio/audition/
    print("\nGenerating backup audition takes in public/audio/audition/ ...")
    await asyncio.gather(
        render_audition("308_B.mp3", f"{s308}،  {a308_B}"),
        render_audition("363_B.mp3", f"{s363}  {a363_B}"),
        render_audition("365_B.mp3", raw365_B),
        render_audition("367_B.mp3", f"{s367}  {a367_B}"),
        render_audition("379_B.mp3", f"{s379}،  {a379_B}"),
        render_audition("379_C.mp3", f"{s379}،  {a379_C}"),
    )
    print("Done! Live MP3s updated & backup takes saved to public/audio/audition/.")


if __name__ == "__main__":
    asyncio.run(build_and_generate())