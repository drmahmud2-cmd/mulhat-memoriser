import argparse
import json
import subprocess
import sys
from pathlib import Path

OVERRIDES_PATH = Path("audio_overrides.json")

GLOBAL_TOUCHED = [
    13, 27, 49, 55, 62, 84, 87, 101, 102, 105, 112, 118, 120, 121, 131, 132,
    134, 138, 139, 141, 147, 148, 152, 155, 157, 159, 162, 172, 174, 183, 184,
    190, 195, 200, 206, 210, 211, 213, 221, 223, 238, 240, 248, 250, 253, 254,
    257, 263, 265, 273, 331, 332, 333, 334, 338, 344, 352, 353, 360, 378, 379,
]

VERSE_PATCHES = {
    "6": {
        "sadr": "حَدُّ الكَلَامِ مَا أَفَادَ الْمُسْتَمِعْ",
        "ajuz": "نَحْوَ سَعَى زَيْدٌ وَعَمْرُنْ مُتَّبِعْ",
    },
    "27": {
        "sadr": "وَإِنْ تَلَاهُ أَلِفٌ وَلَامُ",
        "ajuz": "فَاكْسِرْ وَقُلْ لِيَقُمِ الغُلَامُ",
    },
    "93": {
        "sadr": "وَفِي المُضَافِ مَا يَجُرُّ أَبَدَا",
        "ajuz": "مِثْلُ لَدُنْ زَيْدٍ وَإِنْ شِئْتَ لَدَى",
    },
    "119": {
        "sadr": "وَإِنْ يَكُنْ ثَانِي الثُّلَاثِيِّ أَلِفْ",
        "ajuz": "فَاكْسِرْهُ حِينَ تَبْتَدِي وَلَا تَقِفْ",
    },
    "136": {
        "sadr": "نَحْوَ ضَرَبْتُ العَبْدَ سَوْطًا فَهَرَبْ",
        "ajuz": "وَاضْرِبْ أَشَدَّ الضَّرْبِ مَنْ يَغْشَى الرِّيَبْ",
    },
    "139": {
        "sadr": "وَمِثْلُهُ سَقْيًا لَهُ وَرَعْيَا",
        "ajuz": "وَإِنْ تَشَأْ جَدْعًا لَهُ وَكَيَّا",
    },
    "141": {
        "sadr": "وَإِنْ جَرَى نُطْقُكَ فِي المَفْعُولِ لَهْ",
        "ajuz": "فَانْصِبْ بِالفِعْلِ الَّذِي قَدْ فَعَلَهْ",
    },
    "143": {
        "sadr": "وَغَالِبُ الأَحْوَالِ أَنْ تَرَاهُ",
        "ajuz": "جَوَابَ لِمَ فَعَلْتَ مَا تَهْوَاهُ",
    },
    "145": {
        "sadr": "وَإِنْ أَقَمْتَ الوَاوَ فِي الكَلَامِ",
        "ajuz": "مُقَامَ مَعْ فَانْصِبْ بِلَا مَلَامِ",
    },
    "154": {
        "sadr": "وَإِنْ تُرِدْ مَعْرِفَةَ التَّمْيِيزِ",
        "ajuz": "لِكَيْ تُعَدَّ مِنْ ذَوِي التَّمْيِيزِ",
    },
    "156": {
        "sadr": "وَمِنْ إِذَا فَكَّرْتَ فِيهِ مُضْمَرَهْ",
        "ajuz": "مِنْ قَبْلِ أَنْ تَذْكُرَهُ وَتُظْهِرَهْ",
    },
    "168": {
        "sadr": "وَقِيمَةُ الفِضَّةِ دُونَ الذَّهَبِ",
        "ajuz": "وَثَمَّ عَمْرُنْ فَادْنُ مِنْهُ وَاقْرُبِ",
    },
    "177": {
        "sadr": "وَإِنْ تَقُلْ لَا رَبَّ إِلَّا اللهُ",
        "ajuz": "فَارْفَعْهُ وَارْفَعْ مَا جَرَى مَجْرَاهُ",
    },
    "179": {
        "sadr": "وَإِنْ تَكُنْ مُسْتَثْنِيًا بِمَا عَدَا",
        "ajuz": "أَوْ مَا خَلَا أَوْ لَيْسَ فَانْصِبْ أَبَدَا",
    },
    "215": {
        "sadr": "وَمَنْ يُرِدْ أَنْ يَجْعَلَ الأَخْبَارَ",
        "ajuz": "مُقَدَّمَاتٍ فَلْيَقُلْ مَا اخْتَارَا",
    },
    "233": {
        "sadr": "وَإِنْ تَشَأِ التَّرْخِيمَ فِي حَالِ النِّدَا",
        "ajuz": "فَاخْصُصْ بِهِ المَعْرِفَةَ المُنْفَرِدَا",
    },
    "245": {
        "sadr": "وَإِنْ يَكُنْ مُؤَنَّثًا أَرْدَفْتَهُ",
        "ajuz": "هَاءً كَمَا تُلْحِقُ لَوْ وَصَفْتَهُ",
    },
    "298": {
        "sadr": "وَإِنْ عَدَلْتَ فَاعِلًا إِلَى فُعَلْ",
        "ajuz": "لَمْ يَنْصَرِفْ مُعَرَّفًا مِثْلُ زُحَلْ",
    },
    "331": {
        "sadr": "وَمَنْ يَقُلْ إِنِّي سَأَغْشَى حَرَمَكْ",
        "ajuz": "فَقُلْ لَهُ أَنْتَ إِذًا أَحْتَرِمَكْ",
    },
    "334": {
        "sadr": "وَإِنْ تَكُنْ خَاتِمَةُ الفِعْلِ أَلِفْ",
        "ajuz": "فَهْيَ عَلَى سُكُونِهَا لَا تَخْتَلِفْ",
    },
    "350": {
        "sadr": "تَقُولُ لَا تَأْسَ وَلَا تُؤْذِ وَلَا",
        "ajuz": "تَقُلْ بِلَا عِلْمٍ وَلَا تَحْسُ الطِّلَا",
    },
}


def main():
    parser = argparse.ArgumentParser(description="Merge verified verse patches into audio_overrides.json.")
    parser.add_argument("--generate", action="store_true", help="Immediately regenerate all touched MP3s")
    parser.add_argument("--patches-only", action="store_true", help="Regenerate only the 21 newly patched verses")
    args = parser.parse_args()

    if OVERRIDES_PATH.exists():
        data = json.loads(OVERRIDES_PATH.read_text(encoding="utf-8"))
    else:
        data = {"_note": "", "global_words": {}, "verses": {}}

    verses = data.setdefault("verses", {})
    for num_str, patch in VERSE_PATCHES.items():
        existing = verses.get(num_str, {})
        existing.update(patch)
        verses[num_str] = existing

    OVERRIDES_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    patched_nums = sorted(int(k) for k in VERSE_PATCHES)
    all_nums = sorted(set(patched_nums) | set(GLOBAL_TOUCHED))
    target_nums = patched_nums if args.patches_only else all_nums
    nums_csv = ",".join(str(n) for n in target_nums)

    print(f"Merged {len(patched_nums)} verse overrides into {OVERRIDES_PATH} (total verse overrides: {len(verses)}).")

    if args.generate:
        print(f"Regenerating {len(target_nums)} MP3 files...")
        subprocess.run(
            [sys.executable, "generate_audio.py", "--verses", nums_csv, "--force"],
            check=False,
        )
    else:
        print(f"Run this to regenerate all {len(target_nums)} improved MP3s:")
        print(f"  python generate_audio.py --verses {nums_csv} --force")


if __name__ == "__main__":
    main()