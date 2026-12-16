"""Rebuild model-specific, whole-page PDF extracts and the search catalog."""
import argparse
import json
import re
import shutil
import unicodedata
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parents[1] / "public" / "content"


def headings(pdf):
    sections = {}
    for _, title, page, dest in pdf.get_toc(simple=False):
        number = title.split()[0].lower()
        if number in sections:
            number += "-mixing"  # X5 has two entries numbered 13.9.2.
        if number == "5.1" and "5" not in sections:
            heading = next(line for line in pdf[page-1].get_text().splitlines() if line.startswith("5 "))
            sections["5"] = dict(id="5", title=heading, page=page, y=0)
        if len(title) >= 49:
            lines = pdf[page-1].get_text().splitlines()
            title = next((line for line in lines if line.startswith(title.strip())), title)
        if number.startswith("16.4.") and "Troubleshooting" not in title and " E" in title:
            title = title.rsplit(" ", 1)[0] + " Troubleshooting"
        sections[number] = dict(id=number, title=title.strip(), page=page, y=round(dest["to"].y))
        if number == "annex":
            break  # The X7 export repeats the outline after ANNEX.
    return sections


def errors(pdf, sections):
    records = []
    for page in range(sections["16.4"]["page"], sections["16.4.1"]["page"]):
        table = max(pdf[page-1].find_tables().tables, key=lambda t: t.row_count)
        for row in table.extract():
            code, title, *_ = [" ".join((cell or "").split()) for cell in row]
            if re.fullmatch(r"E\d+|Er\..+", code):
                records.append(dict(code=unicodedata.normalize("NFKC", code), title=title, page=page))
    for item in records:
        item["routes"] = [s["id"] for s in sections.values()
                          if s["id"].startswith("16.4.") and item["code"] in re.findall(r"\bE\d+\b", s["title"])]
    return records


def build(model, path):
    folder = ROOT / model
    folder.mkdir(exist_ok=True)
    shutil.copyfile(path, folder / "manual.pdf")
    with pymupdf.open(path) as pdf:
        sections = headings(pdf)
        faults = errors(pdf, sections)
        # Subsections open at the original heading inside the chapter.
        # Adjacent symptoms can share a complete source page.
        groups = [s for key, s in sections.items() if "." not in key or key.startswith(("16.3.", "16.4.")) or key == "16.4"]
        for index, item in enumerate(groups):
            key = item["id"]
            start = item["page"]
            stop = len(pdf)
            if key == "16":
                stop = sections["17"]["page"] - 1
            elif index + 1 < len(groups):
                following = groups[index+1]
                stop = following["page"] - int(following["y"] < 80)
            with pymupdf.open() as out:
                out.insert_pdf(pdf, from_page=start-1, to_page=max(start, stop)-1, links=False)
                for page in out:
                    page.clean_contents()
                out.save(folder / f"{key}.pdf", garbage=4, deflate=True)
        starts = {item["id"]: item["page"] for item in groups}
        for key, section in sections.items():
            group = key if key in starts else key.split(".")[0]
            section["file"] = f"content/{model}/{group}.pdf"
            section["page"] -= starts[group] - 1
        for fault in faults:
            fault["page"] -= starts["16.4"] - 1
        print(model, len(sections), len(faults), [x for x in faults if not x["title"]])
        return dict(id=model, full=f"content/{model}/manual.pdf", sections=list(sections.values()), faults=faults)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("x7", type=Path)
    parser.add_argument("x5", type=Path)
    args = parser.parse_args()
    data = [build("x7", args.x7), build("x5", args.x5)]
    (ROOT / "library.json").write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
