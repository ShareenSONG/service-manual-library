"""Split a bookmarked ATW installer PDF and index the original DOCX fault table."""

import argparse
import json
from pathlib import Path
import re
import shutil
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import pymupdf

ROOT = Path(__file__).resolve().parents[1]
WORD = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
def word_text(element):
    return " ".join("".join(node.text or "" for node in element.iter(WORD + "t")).split())


def fault_codes(docx, sections):
    routes = {}
    for section in sections:
        if section["id"].startswith("16.4."):
            for code in re.findall(r"\bE\d+\b", section["title"]):
                routes[code] = section["id"]

    with ZipFile(docx) as archive:
        body = ET.fromstring(archive.read("word/document.xml")).find(WORD + "body")
        table = next(
            table for table in body.findall(WORD + "tbl")
            if word_text(table).startswith("Error code table")
        )

    group = ""
    records = []
    for row in table.findall(WORD + "tr"):
        cells = [word_text(cell) for cell in row.findall(WORD + "tc")]
        if len(cells) == 1 and cells[0] != "Error code table":
            group = cells[0]
        if len(cells) < 2 or not re.match(r"^(?:E\d+\b|Er\.)", cells[0]):
            continue
        code, title, *notes = cells
        records.append({
            "id": f"fault-{len(records) + 1}",
            "code": code,
            "title": title,
            "group": group,
            "note": " ".join(note for note in notes if note),
            "section": routes.get(code),
        })

    indexed = {record["code"] for record in records}
    if not indexed or routes.keys() - indexed:
        raise ValueError(f"Fault table and service sections disagree: {routes.keys() - indexed}")
    return records


def section_starts(pdf):
    starts = []
    for level, title, _, item in pdf.get_toc(simple=False):
        title = " ".join(title.split())
        key = re.match(r"^\d+(?:\.\d+)*", title)
        section_id = key[0] if key else title.lower()
        point = item["to"]
        page = item["page"]
        if page < 0 or section_id in {entry["id"] for entry in starts}:
            raise ValueError(f"Invalid or repeated PDF bookmark: {title}")
        # The bookmark points at the top of the heading. Snap to the
        # corresponding text boundary to avoid clipping glyphs.
        heading = next((
            line for block in pdf[page].get_text("dict", flags=pymupdf.TEXTFLAGS_DICT & ~pymupdf.TEXT_PRESERVE_IMAGES)["blocks"]
            for line in block.get("lines", [])
            if abs(line["bbox"][1] - point.y) < 20
            and " ".join("".join(span["text"] for span in line["spans"]).split()).startswith(title[:22])
        ), None)
        y = (heading["bbox"][1] if heading else point.y) - 3
        starts.append({
            "id": section_id, "title": title,
            "level": level, "page": page, "y": max(0, y),
            "file": f"content/sections/{section_id}.pdf",
        })

    expected = [str(i) for i in range(1, 19)] + ["annex"]
    if [s["id"] for s in starts if s["level"] == 1] != expected:
        raise ValueError("PDF bookmarks do not match the 18 chapters and annex")
    if any((a["page"], a["y"]) >= (b["page"], b["y"]) for a, b in zip(starts, starts[1:])):
        raise ValueError("PDF bookmark locations must be strictly increasing")
    return starts


def save_section(source, info, next_info, folder):
    first_page, first_y = info["page"], info["y"]
    last_page, last_y = next_info["page"], next_info["y"]
    last_page = min(len(source) - 1, last_page - (last_y < 12))
    if last_page < first_page:
        raise ValueError(f"Empty section: {info['title']}")

    with pymupdf.open() as chapter:
        chapter.insert_pdf(source, from_page=first_page, to_page=last_page, links=False)
        for page in chapter:
            source_index = first_page + page.number
            top = first_y if source_index == first_page else 0
            bottom = next_info["y"] if source_index == next_info["page"] else page.rect.height
            page.clean_contents(sanitize=True)
            if top or bottom < page.rect.height:
                page.set_cropbox(pymupdf.Rect(0, top, page.rect.width, bottom))
        chapter.set_metadata({"title": info["title"]})
        chapter.save(folder / f"{info['id']}.pdf", garbage=4, deflate=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("docx", type=Path)
    parser.add_argument("pdf", type=Path, help="PDF exported with the original headings as bookmarks")
    args = parser.parse_args()

    public = ROOT / "public" / "content"
    full_pdf = public / "atw-installer.pdf"
    folder = public / "sections"
    folder.mkdir(parents=True, exist_ok=True)
    if args.pdf.resolve() != full_pdf.resolve():
        shutil.copyfile(args.pdf, full_pdf)

    with pymupdf.open(full_pdf) as pdf:
        sections = section_starts(pdf)
        faults = fault_codes(args.docx, sections)
        final = {"page": len(pdf), "y": 0}
        stack = {}
        for index, section in enumerate(sections):
            level = section["level"]
            section["parent"] = stack.get(level - 1) if level > 1 else None
            stack[level] = section["id"]
            stop = next((following for following in sections[index + 1:] if following["level"] <= level), final)
            save_section(pdf, section, stop, folder)
        manifest = {
            "version": "2026.12.10",
            "full": "content/atw-installer.pdf",
            "sections": [
                {key: val for key, val in item.items() if key not in {"y", "page", "level"}}
                for item in sections
            ],
            "faults": faults,
        }
        print(f"{len(pdf)} pages, {len(sections)} sections, {len(faults)} fault codes")
    (public / "library.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
