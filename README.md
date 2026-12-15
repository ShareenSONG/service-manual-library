# Heat Pump Service Manual Library

The [public GitHub Pages site](https://shareensong.github.io/service-manual-library/) is published from `public/` on pushes to `main`.

Run the site from this directory and open [the local preview](http://127.0.0.1:8765/).

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory public
```

The site has four sections. The **Installer Technical Manual** groups chapters 1–15, and **Specialized Training** includes the 15 slide decks and the English version of the training FAQ. The two solution sections show error-code procedures and symptom-based procedures, respectively. Existing direct links to manual subsections remain available.

Search suggests matches from indexed titles, error code records, and selected topic keywords. Start with an exact code such as `E169`, a symptom such as `compressor won't start`, or a training topic such as `defrost`. Use the category buttons to narrow the results. Procedure results come first. An **Error Code** result links to an entry in the manual's error code table.

## Update content

- `public/content/library.json` holds manual chapter and subsection titles, PDF links, and mappings from error codes to procedures. The current manual is the ATW Heat Pump installer reference dated 2026.12.10.
- `public/content/training.json` lists each training resource. Add a stable `id`, an English `title`, a relative `file`, and relevant search `keywords`. Training resources can be PDFs or local HTML pages marked with `"format": "html"`.
- `public/content/training/` contains published training resources. Export new slide decks to PDF before adding them. The English training FAQ is maintained as an HTML article in this folder.
- For a full manual refresh, export the source DOCX to PDF with bookmarks for headings. Run the importer with both files to refresh the original PDF, the sections, and the fault index.

```sh
uv run --with pymupdf python source/import_manual.py /path/to/manual.docx /path/to/bookmarked-manual.pdf
```

The `public/` folder is a self-contained static site.
