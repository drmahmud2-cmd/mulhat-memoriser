import json
import re
from collections import defaultdict
from pathlib import Path

DATA_PATH = Path("src/data/mulhat_380.json")
OVERRIDES_PATH = Path("audio_overrides.json")
REPORT_PATH = Path("pronunciation_traps_report.txt")

DIACRITICS_RE = re.compile(r"[\u064B-\u0652\u0670]")
INTERNAL_PUNCT_RE = re.compile(r'[:;؛"“”«»()\[\]—–\-]+')
ARABIC_LETTER_RE = re.compile(r"[\u0621-\u063A\u0641-\u064A]")

FATHAH = "\u064E"
DAMMAH = "\u064F"
KASRAH = "\u0650"
SHADDAH = "\u0651"
SUKUN = "\u0652"

# Remove ambiguous homographs from global_words if present from earlier starter
UNSAFE_GLOBAL_KEYS = ["فإن", "وإن", "رب", "من", "ان", "أن", "إن", "نعم", "فعل", "علم"]

# 100% invariant words + phonetic spellings for vocalized silent letters
SAFE_GLOBAL_WORDS = {
    # Silent Waw al-Fariqah in 'Amr (vocalized Raf' & Jarr -> phonetic Tanween)
    "عَمْرٌو": "عَمْرُنْ",
    "وَعَمْرٌو": "وَعَمْرُنْ",
    "فَعَمْرٌو": "فَعَمْرُنْ",
    "عَمْرٍو": "عَمْرِنْ",
    "وَعَمْرٍو": "وَعَمْرِنْ",
    "بِعَمْرٍو": "بِعَمْرِنْ",
    "لِعَمْرٍو": "لِعَمْرِنْ",
    "كَـعَمْرٍو": "كَعَمْرِنْ",
    "كَعَمْرٍو": "كَعَمْرِنْ",

    # Orthographic silent Waw / Alif in Ulu / Ula'ika / Mi'ah
    "أُولُو": "أُلُو",
    "وأولو": "وَأُلُو",
    "وَأُولُو": "وَأُلُو",
    "أُولِي": "أُلِي",
    "وأولي": "وَأُلِي",
    "وَأُولِي": "وَأُلِي",
    "أُولَئِكَ": "أُلَائِكَ",
    "أولئك": "أُلَائِكَ",
    "مِائَةٌ": "مِئَةٌ",
    "مِائَةٍ": "مِئَةٍ",
    "مِائَةً": "مِئَةً",

    # Invariant particles, relatives & demonstratives
    "على": "عَلَى",
    "إلى": "إِلَى",
    "حتى": "حَتَّى",
    "متى": "مَتَى",
    "لدى": "لَدَى",
    "الذي": "الَّذِي",
    "التي": "الَّتِي",
    "الذين": "الَّذِينَ",
    "اللذان": "اللَّذَانِ",
    "اللتان": "اللَّتَانِ",
    "هذا": "هَذَا",
    "هذه": "هَذِهِ",
    "هؤلاء": "هَؤُلَاءِ",
    "ذلك": "ذَلِكَ",
    "تلك": "تِلْكَ",
    "حيث": "حَيْثُ",
    "منذ": "مُنْذُ",
    "لعل": "لَعَلَّ",
    "ليت": "لَيْتَ",
    "سوف": "سَوْفَ",
    "كلا": "كَلَّا",
    "بئس": "بِئْسَ",
    "ليس": "لَيْسَ",
    "أيضا": "أَيْضًا",
    "أيضًا": "أَيْضًا",
    "ثمّ": "ثُمَّ",

    # Recurring Mulhah phrases & Qul variants
    "تقول": "تَقُولُ",
    "تقُولُ": "تَقُولُ",
    "تَقولُ": "تَقُولُ",
    "وتقول": "وَتَقُولُ",
    "فتقول": "فَتَقُولُ",
    "كقولهم": "كَقَوْلِهِمْ",
    "كقولِهم": "كَقَوْلِهِمْ",
    "كقولِهِم": "كَقَوْلِهِمْ",
    "كقولك": "كَقَوْلِكَ",
    "كقوله": "كَقَوْلِهِ",
    "مثالُه": "مِثَالُهُ",
    "مثاله": "مِثَالُهُ",
    "ومثلُه": "وَمِثْلُهُ",
    "ومثله": "وَمِثْلُهُ",
    "قل": "قُلْ",
    "قُل": "قُلْ",
    "قلْ": "قُلْ",
    "وقل": "وَقُلْ",
    "وقُل": "وَقُلْ",
    "وقُلْ": "وَقُلْ",
    "وَقل": "وَقُلْ",
    "فقل": "فَقُلْ",
    "فقُل": "فَقُلْ",
    "فقُلْ": "فَقُلْ",
    "فَقل": "فَقُلْ",
}


def clean_for_tokens(text: str) -> list[str]:
    s = INTERNAL_PUNCT_RE.sub(" ", text or "")
    s = re.sub(r"[.,،؟!]+", " ", s)
    return [tok for tok in re.split(r"\s+", s.strip()) if tok]


def strip_marks(word: str) -> str:
    return DIACRITICS_RE.sub("", word)


def letter_marks(word: str):
    """Return list of (letter, diacritics_string) pairs."""
    pairs = []
    for ch in word:
        if DIACRITICS_RE.match(ch):
            if pairs:
                pairs[-1][1] += ch
        elif ARABIC_LETTER_RE.match(ch):
            pairs.append([ch, ""])
    return pairs


def classify_trap(word: str):
    """Return trap category name if word is a high-risk ambiguous/under-vocalized form."""
    bare = strip_marks(word)
    pairs = letter_marks(word)
    if not pairs:
        return None

    # 1. Any form of 'Amr (check all occurrences so silent Waw is verified)
    if bare in ("عمرو", "وعمرو", "فعمرو", "بعمرو", "لعمرو", "كعمرو"):
        if word not in SAFE_GLOBAL_WORDS:
            return "1_AMR_UNVOCALIZED (check Raf'/Jarr -> عَمْرُنْ / عَمْرِنْ)"

    # 2. Rubba vs Rabb
    if bare in ("رب", "ورب", "فرب", "برب"):
        # Find the ر
        r_marks = next((m for l, m in pairs if l == "ر"), "")
        b_marks = pairs[-1][1] if pairs[-1][0] == "ب" else ""
        if (FATHAH not in r_marks and DAMMAH not in r_marks) or SHADDAH not in b_marks:
            return "2_RUBBA_VS_RABB (رُبَّ vs رَبّ)"

    # 3. Man vs Min
    if bare in ("من", "ومن", "فمن", "لمن", "بمن", "كمن", "أمن"):
        m_marks = next((m for l, m in pairs if l == "م"), "")
        if FATHAH not in m_marks and KASRAH not in m_marks:
            return "3_MAN_VS_MIN (مَنْ vs مِنْ)"

    # 4. In / Inna / An / Anna / Lakin
    if bare in ("ان", "أن", "إن", "فإن", "وإن", "فأن", "وأن", "بأن", "لأن", "كأن", "لكن", "ولكن"):
        n_marks = pairs[-1][1] if pairs[-1][0] == "ن" else ""
        if SUKUN not in n_marks and SHADDAH not in n_marks:
            return "4_IN_ANNA_LAKIN (إِنْ/إِنَّ/أَنْ/أَنَّ/لَكِنْ/لَكِنَّ)"

    # 5. Nahw homographs: fi'l vs fa'ala, 'alam vs 'ilm, buniya vs bani, ni'ma vs na'am
    if bare in ("فعل", "وفعل", "ففعل", "الفعل", "بالفعل", "للفعل"):
        f_marks = next((m for l, m in pairs if l == "ف"), "")
        if FATHAH not in f_marks and KASRAH not in f_marks:
            return "5_NAHW_HOMOGRAPHS (فِعْل/فَعَلَ, عَلَم/عِلْم, بُنِيَ/بَنِي, نِعْمَ/نَعَمْ)"

    if bare in ("علم", "وعلم", "العلم", "لعلم", "بعلم"):
        a_marks = next((m for l, m in pairs if l == "ع"), "")
        l_marks = next((m for l, m in pairs if l == "ل"), "")
        if (FATHAH not in a_marks and KASRAH not in a_marks) or not l_marks:
            return "5_NAHW_HOMOGRAPHS (فِعْل/فَعَلَ, عَلَم/عِلْم, بُنِيَ/بَنِي, نِعْمَ/نَعَمْ)"

    if bare in ("بني", "بنى", "وبني", "وبنى", "فبني"):
        b_marks = next((m for l, m in pairs if l == "ب"), "")
        if not b_marks:
            return "5_NAHW_HOMOGRAPHS (فِعْل/فَعَلَ, عَلَم/عِلْم, بُنِيَ/بَنِي, نِعْمَ/نَعَمْ)"

    if bare in ("نعم", "ونعم", "فنعم"):
        n_marks = next((m for l, m in pairs if l == "ن"), "")
        if FATHAH not in n_marks and KASRAH not in n_marks:
            return "5_NAHW_HOMOGRAPHS (فِعْل/فَعَلَ, عَلَم/عِلْم, بُنِيَ/بَنِي, نِعْمَ/نَعَمْ)"

    # 6. Passive grammatical verbs missing initial Dammah (يرفع/ينصب/يجر/يجزم/يبنى/يعرب/يحذف/ينون)
    passive_stems = (
        "يرفع", "ينصب", "يجر", "يجزم", "يبنى", "يبني", "يعرب", "يحذف", "ينون",
        "ترفع", "تنصب", "تجر", "تجزم", "تبنى", "تعرب", "تحذف", "تنون",
        "ويرفع", "وينصب", "ويجر", "ويجزم", "ويبنى", "ويعرب", "ويحذف",
        "فيرفع", "فينصب", "فيجر", "فيجزم", "فيبنى", "فيعرب", "فيحذف",
    )
    if bare in passive_stems:
        # Check vowel on the imperfect prefix (ي or ت)
        prefix_idx = 1 if bare[0] in ("و", "ف") else 0
        if prefix_idx < len(pairs) and not pairs[prefix_idx][1]:
            return "6_PASSIVE_GRAMMAR_VERBS (يُرْفَعُ / يُنْصَبُ / يُجَرُّ / يُبْنَى)"

    # 7. Silent-letter words if unvocalized
    if bare in ("أولو", "أولي", "أولئك", "مائة", "مئة") and word not in SAFE_GLOBAL_WORDS:
        return "7_SILENT_LETTER_WORDS (أُولُو / أُولِي / مِائَة)"

    return None


def main():
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Missing {DATA_PATH}.")

    # 1. Load & safely upgrade audio_overrides.json
    if OVERRIDES_PATH.exists():
        overrides = json.loads(OVERRIDES_PATH.read_text(encoding="utf-8"))
    else:
        overrides = {"_note": "", "global_words": {}, "verses": {}}

    gw = overrides.get("global_words", {})
    removed = []
    for bad_key in UNSAFE_GLOBAL_KEYS:
        if bad_key in gw:
            del gw[bad_key]
            removed.append(bad_key)

    gw.update(SAFE_GLOBAL_WORDS)
    overrides["global_words"] = gw
    overrides.setdefault("verses", {})
    OVERRIDES_PATH.write_text(json.dumps(overrides, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"Updated {OVERRIDES_PATH} -> {len(gw)} safe global_words")
    if removed:
        print(f"Removed ambiguous keys from global_words: {', '.join(removed)}")

    # 2. Scan all 380 verses
    book = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    verses = book.get("verses", [])

    traps_by_cat = defaultdict(list)
    global_touched = set()
    amr_all = []

    for v in verses:
        num = int(v["num"])
        tokens = clean_for_tokens(v["sadr"]) + clean_for_tokens(v["ajuz"])

        for tok in tokens:
            if tok in gw:
                global_touched.add(num)
            if strip_marks(tok) in ("عمرو", "وعمرو", "فعمرو", "بعمرو", "لعمرو", "كعمرو"):
                amr_all.append((num, tok, v["sadr"], v["ajuz"]))
            cat = classify_trap(tok)
            if cat:
                traps_by_cat[cat].append((num, tok, v["sadr"], v["ajuz"]))

    # 3. Write grouped report
    lines = [
        "Mulhat al-I'rab — High-Risk Pronunciation Traps Report",
        "=" * 74,
        f"Verses touched by safe global_words ({len(global_touched)}):",
        ",".join(str(n) for n in sorted(global_touched)),
        "",
        f"All 'Amr (عمرو) verses found ({len(amr_all)}) — auto-fixed if vocalized, verify unvocalized:",
    ]
    for num, tok, sadr, ajuz in amr_all:
        status = f"AUTO -> {gw[tok]}" if tok in gw else "NEEDS VERSE OVERRIDE"
        lines.append(f"  ({num:03d}) [{tok} | {status}]  {sadr}  ❖  {ajuz}")

    lines.append("\n" + "=" * 74)
    total_flags = 0
    for cat in sorted(traps_by_cat.keys()):
        items = traps_by_cat[cat]
        total_flags += len(items)
        lines.append(f"\n[{cat}] — {len(items)} occurrence(s)")
        lines.append("-" * 74)
        for num, tok, sadr, ajuz in items:
            lines.append(f"  ({num:03d}) word='{tok}'  |  {sadr}  ❖  {ajuz}")

    REPORT_PATH.write_text("\n".join(lines), encoding="utf-8")

    print(f"\nScan complete -> {total_flags} context-dependent trap(s) written to {REPORT_PATH}")
    print(f"Verses improved immediately by safe global_words: {len(global_touched)}")
    if global_touched:
        nums_str = ",".join(str(n) for n in sorted(global_touched))
        print("\nRun this command to regenerate ONLY the global-word-improved verses:")
        print(f"  python generate_audio.py --verses {nums_str} --force")


if __name__ == "__main__":
    main()