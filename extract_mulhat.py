import json
import re
from pathlib import Path
from docx import Document
from docx.document import Document as _Document
from docx.oxml.table import CT_Tbl
from docx.oxml.text.paragraph import CT_P
from docx.table import Table
from docx.text.paragraph import Paragraph

# Update this filename if your .docx has a different name in the folder
DOCX_PATH = "Mulhat_al_Irab_Made_Easy_2nd_Edition_B5_Press_Master_v5.docx"
OUTPUT_PATH = Path("src/data/mulhat_380.json")


def iter_block_items(parent):
    """Yield paragraphs and tables in exact document order."""
    parent_elm = parent.element.body if isinstance(parent, _Document) else parent._tc
    for child in parent_elm.iterchildren():
        if isinstance(child, CT_P):
            yield Paragraph(child, parent)
        elif isinstance(child, CT_Tbl):
            yield Table(child, parent)


def clean_inline(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").replace("\n", " ")).strip()


def extract_unique_table_lines(table: Table):
    """Extract all lines from unique cells of a Word table in reading order."""
    lines = []
    seen_tcs = set()
    for row in table.rows:
        for cell in row.cells:
            if cell._tc in seen_tcs:
                continue
            seen_tcs.add(cell._tc)
            for p in cell.paragraphs:
                for ln in (p.text or "").splitlines():
                    cleaned = clean_inline(ln)
                    if cleaned:
                        lines.append(cleaned)
    return lines


def parse_callout_lines(lines, current_chapter, state):
    """Parse Study Guide bullets and Brain Teaser Q&As from paragraphs or callout tables."""
    for raw_line in lines:
        line = clean_inline(raw_line)
        if not line:
            continue

        upper = line.upper()

        if "STUDY GUIDE" in upper or "KEY CONCEPTS SUMMARY" in upper:
            state["in_study_guide"] = True
            state["in_brain_teaser"] = False
            continue

        if "BRAIN TEASER" in upper:
            state["in_study_guide"] = False
            state["in_brain_teaser"] = True
            if current_chapter is not None and current_chapter["brainTeaser"] is None:
                current_chapter["brainTeaser"] = {"question": "", "answer": ""}
            continue

        if line.startswith("[ Illustrator Note"):
            state["in_study_guide"] = False
            continue

        if state["in_study_guide"] and current_chapter is not None:
            if re.match(r"^(?:\d+[\.\)]\s+|[•\-–]\s+)", line):
                bullet = re.sub(r"^(?:\d+[\.\)]\s+|[•\-–]\s+)", "", line).strip()
                if bullet:
                    current_chapter["studyGuide"].append(bullet)
            elif re.match(r"^(Commentary|Texts and Translations)", line, re.I):
                state["in_study_guide"] = False
            elif current_chapter["studyGuide"]:
                current_chapter["studyGuide"][-1] += " " + line
            continue

        if state["in_brain_teaser"] and current_chapter is not None:
            if current_chapter["brainTeaser"] is None:
                current_chapter["brainTeaser"] = {"question": "", "answer": ""}
            bt = current_chapter["brainTeaser"]

            q_match = re.match(r"^(?:Question|Q)\s*:\s*(.*)$", line, re.I)
            a_match = re.match(r"^(?:Answer|A)\s*:\s*(.*)$", line, re.I)

            if q_match:
                rest = q_match.group(1).strip()
                parts = re.split(r"\b(?:Answer|A)\s*:\s*", rest, maxsplit=1, flags=re.I)
                bt["question"] = parts[0].strip()
                if len(parts) > 1:
                    bt["answer"] = parts[1].strip()
                    state["in_brain_teaser"] = False
            elif a_match:
                bt["answer"] = a_match.group(1).strip()
            else:
                if bt["answer"]:
                    bt["answer"] += " " + line
                elif bt["question"]:
                    bt["question"] += " " + line


def extract_book(docx_path: str):
    doc = Document(docx_path)
    blocks = list(iter_block_items(doc))

    chapters = []
    verses = []
    seen_verses = set()

    current_chapter = None
    pending_verse = None
    state = {"in_study_guide": False, "in_brain_teaser": False}

    i = 0
    while i < len(blocks):
        block = blocks[i]

        if isinstance(block, Paragraph):
            raw_text = block.text or ""
            text = clean_inline(raw_text)
            if not text:
                i += 1
                continue

            # Stop only after main verses are parsed so TOC references never trigger early exit
            if len(verses) >= 350 and re.match(
                r"^(Bibliography|المَرَاجِعُ|App\.\s*A|Appendix\s*A|مَتْنُ المُلْحَةِ كَامِلًا)",
                text,
                re.I,
            ):
                break

            # Detect Prologue
            if text.lower() == "prologue":
                current_chapter = {
                    "id": "prologue",
                    "number": 0,
                    "title": "Prologue",
                    "arabicTitle": "مُقَدِّمَةُ المُؤَلِّفِ",
                    "studyGuide": [],
                    "brainTeaser": None,
                }
                chapters.append(current_chapter)
                state["in_study_guide"] = False
                state["in_brain_teaser"] = False
                pending_verse = None
                i += 1
                continue

            # Detect Epilogue
            if text.lower() == "epilogue":
                current_chapter = {
                    "id": "epilogue",
                    "number": 59,
                    "title": "Epilogue",
                    "arabicTitle": "خَاتِمَةٌ",
                    "studyGuide": [],
                    "brainTeaser": None,
                }
                chapters.append(current_chapter)
                state["in_study_guide"] = False
                state["in_brain_teaser"] = False
                pending_verse = None
                i += 1
                continue

            # Detect CHAPTER N
            chap_match = re.match(r"^CHAPTER\s+(\d+)$", text, re.I)
            if chap_match:
                chap_num = int(chap_match.group(1))
                ar_title = ""
                en_title = f"Ch. {chap_num}"

                peek = []
                j = i + 1
                while j < len(blocks) and len(peek) < 2:
                    if isinstance(blocks[j], Paragraph):
                        t = clean_inline(blocks[j].text)
                        if t:
                            peek.append((j, t))
                    j += 1

                if len(peek) >= 2:
                    ar_title = peek[0][1]
                    en_title = f"Ch. {chap_num}: {peek[1][1]}"
                    i = peek[1][0]

                current_chapter = {
                    "id": f"ch-{chap_num}",
                    "number": chap_num,
                    "title": en_title,
                    "arabicTitle": ar_title,
                    "studyGuide": [],
                    "brainTeaser": None,
                }
                chapters.append(current_chapter)
                state["in_study_guide"] = False
                state["in_brain_teaser"] = False
                pending_verse = None
                i += 1
                continue

            # Capture English translation right after a couplet table
            if pending_verse is not None:
                lines = [clean_inline(ln) for ln in raw_text.splitlines() if clean_inline(ln)]
                joined = " ".join(lines)
                joined = re.sub(r"([,;:])([A-Za-z])", r"\1 \2", joined)
                pending_verse["translation"] = joined
                pending_verse = None
                i += 1
                continue

            # Parse Study Guide & Brain Teaser paragraphs
            lines = [ln for ln in raw_text.splitlines() if clean_inline(ln)]
            parse_callout_lines(lines, current_chapter, state)

        elif isinstance(block, Table):
            # 1) Check if this table holds 4-column couplets: (num) | Sadr | ❖ | 'Ajuz
            found_verse_in_table = False
            for row in block.rows:
                cells = [clean_inline(c.text) for c in row.cells]
                if len(cells) >= 4:
                    num_match = re.match(r"^\(\s*(\d+)\s*\)$", cells[0])
                    if num_match:
                        found_verse_in_table = True
                        v_num = int(num_match.group(1))
                        if v_num not in seen_verses:
                            seen_verses.add(v_num)
                            sadr = cells[1]
                            ajuz = cells[3]
                            verse_obj = {
                                "num": v_num,
                                "chapterId": current_chapter["id"] if current_chapter else "prologue",
                                "chapter": current_chapter["title"] if current_chapter else "Prologue",
                                "arabicChapter": current_chapter["arabicTitle"] if current_chapter else "",
                                "sadr": sadr,
                                "ajuz": ajuz,
                                "arabic": f"{sadr} {ajuz}",
                                "translation": "",
                            }
                            verses.append(verse_obj)
                            pending_verse = verse_obj
                            state["in_study_guide"] = False
                            state["in_brain_teaser"] = False

            # 2) Otherwise check if this table is a shaded Study Guide or Brain Teaser box
            if not found_verse_in_table and current_chapter is not None:
                table_lines = extract_unique_table_lines(block)
                combined_upper = " ".join(table_lines).upper()
                if (
                    "BRAIN TEASER" in combined_upper
                    or "STUDY GUIDE" in combined_upper
                    or "KEY CONCEPTS SUMMARY" in combined_upper
                ):
                    pending_verse = None
                    parse_callout_lines(table_lines, current_chapter, state)
                    state["in_study_guide"] = False
                    state["in_brain_teaser"] = False

        i += 1

    verses.sort(key=lambda v: v["num"])
    missing_verses = [n for n in range(1, 381) if n not in seen_verses]
    guides_found = sum(1 for c in chapters if c["studyGuide"])
    teasers_found = sum(
        1 for c in chapters if c["brainTeaser"] and c["brainTeaser"].get("question")
    )
    missing_teasers = [
        c["title"]
        for c in chapters
        if not (c["brainTeaser"] and c["brainTeaser"].get("question"))
    ]

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "edition": "Second Edition (Revised & Expanded, 2026)",
        "author": "Dr. Muhammad Abdullahi Mahmud",
        "totalVerses": len(verses),
        "chapters": chapters,
        "verses": verses,
    }
    OUTPUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"Verses extracted:        {len(verses)} / 380 across {len(chapters)} sections")
    print(f"Study Guides extracted:  {guides_found} / {len(chapters)}")
    print(f"Brain Teasers extracted: {teasers_found} / {len(chapters)}")
    if missing_verses:
        print(f"Missing verses ({len(missing_verses)}): {missing_verses}")
    if missing_teasers:
        print(f"Sections without Brain Teaser ({len(missing_teasers)}): {missing_teasers[:10]}")


if __name__ == "__main__":
    extract_book(DOCX_PATH)