import json
import re
from collections import Counter
from pathlib import Path

DATA_PATH = Path("src/data/mulhat_380.json")
REPORT_PATH = Path("tashkeel_audit_report.txt")
OVERRIDES_PATH = Path("audio_overrides.json")

DIACRITICS = set("\u064B\u064C\u064D\u064E\u064F\u0650\u0651\u0652\u0670")
ARABIC_LETTER_RE = re.compile(r"[\u0621-\u063A\u0641-\u064A]")
ALWAYS_UNVOWELLED = set("اآى")


def tokenize_with_marks(word: str):
    """Group each Arabic base letter with its trailing diacritics."""
    groups = []
    for ch in word:
        if ch in DIACRITICS:
            if groups:
                groups[-1][1] += ch
        elif ARABIC_LETTER_RE.match(ch):
            groups.append([ch, ""])
    return groups


def has_missing_tashkeel(word: str) -> bool:
    groups = tokenize_with_marks(word)
    if len(groups) <= 1:
        return False

    for idx, (letter, marks) in enumerate(groups):
        if marks:
            continue
        if letter in ALWAYS_UNVOWELLED:
            continue

        # Ignore Lam of definite article ال at start of word (or after و/ف/ب/ل/ك)
        if letter == "ل" and idx >= 1 and groups[idx - 1][0] == "ا":
            continue

        # Ignore Madd Waw after Dammah, or Madd Ya' after Kasrah
        if idx > 0:
            prev_marks = groups[idx - 1][1]
            if letter == "و" and "\u064F" in prev_marks:
                continue
            if letter == "ي" and "\u0650" in prev_marks:
                continue

        # Ignore orthographic silent Waw in عَمْرٌو / عَمْرٍو
        if letter == "و" and idx == len(groups) - 1 and "".join(g[0] for g in groups) == "عمرو":
            continue

        return True

    return False


def main():
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    verses = data.get("verses", [])

    word_counts = Counter()
    flagged_lines = []

    for v in verses:
        bad_words = []
        for part in (v["sadr"], v["ajuz"]):
            for raw_w in re.split(r"\s+", part):
                w = re.sub(r'[:;؛.,،؟!"“”«»()\[\]]', "", raw_w)
                if w and has_missing_tashkeel(w):
                    bad_words.append(w)
                    word_counts[w] += 1

        if bad_words:
            flagged_lines.append(
                f"({v['num']:03d}) {v['sadr']}  ❖  {v['ajuz']}\n"
                f"      Missing Tashkeel -> {' | '.join(bad_words)}"
            )

    summary = [
        f"Tashkeel Audit Report — {len(flagged_lines)} / {len(verses)} verses have unvocalized consonants",
        "=" * 78,
        "\nTop 30 Most Frequent Partially-Vocalized Words (best candidates for global_words):",
    ]
    for w, cnt in word_counts.most_common(30):
        summary.append(f"  {cnt:3d}x  {w}")

    summary.append("\n" + "=" * 78 + "\nFlagged Verses:\n")
    summary.extend(flagged_lines)

    REPORT_PATH.write_text("\n".join(summary), encoding="utf-8")
    print(f"Audit complete: {len(flagged_lines)} verses flagged -> {REPORT_PATH}")
    print("Top 10 recurring words:")
    for w, cnt in word_counts.most_common(10):
        print(f"  {cnt:3d}x  {w}")

    # Create a starter audio_overrides.json only if one does not exist yet
    if not OVERRIDES_PATH.exists():
        starter = {
            "_note": "global_words fixes invariant words across all 380 verses. verses fixes specific couplets (or use raw_tts for exact phonetic control).",
            "global_words": {
                "على": "عَلَى",
                "إلى": "إِلَى",
                "الذي": "الَّذِي",
                "التي": "الَّتِي",
                "الذين": "الَّذِينَ",
                "هذا": "هَذَا",
                "هذه": "هَذِهِ",
                "تقول": "تَقُولُ",
                "كقولهم": "كَقَوْلِهِمْ",
                "كقولِهم": "كَقَوْلِهِمْ",
                "مثالُه": "مِثَالُهُ",
                "ومثلُه": "وَمِثْلُهُ",
                "أيضًا": "أَيْضًا",
                "ثمّ": "ثُمَّ",
                "فإن": "فَإِنَّ",
                "وإن": "وَإِنْ"
            },
            "verses": {
                "1": {
                    "sadr": "أَقُولُ مِنْ بَعْدِ افْتِتَاحِ القَوْلِ",
                    "ajuz": "بِحَمْدِ ذِي الطَّوْلِ الشَّدِيدِ الحَوْلِ"
                },
                "2": {
                    "sadr": "وَبَعْدَهُ فَأَفْضَلُ السَّلَامِ",
                    "ajuz": "عَلَى النَّبِيِّ سَيِّدِ الأَنَامِ"
                }
            }
        }
        OVERRIDES_PATH.write_text(json.dumps(starter, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Created starter overrides file -> {OVERRIDES_PATH}")


if __name__ == "__main__":
    main()