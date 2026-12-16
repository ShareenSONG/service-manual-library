# House Heat Pump Service Manual Library

[Open the service library](https://shareensong.github.io/service-manual-library/)

Choose X7 (M+) or X5 (M-) for the installer manual, specialized training, and troubleshooting with or without an error code. Search results identify the series. Try `X5 E169`, `X7 E169`, or `pump noise`. Both series share the same training catalog.

The original English PDFs are available under `public/content/x7` and `public/content/x5`. Chapter and troubleshooting extracts retain whole pages. Topics sharing a page can include adjacent content. Links include the series because section numbers and error codes can differ.

## Preview and update

Run from the project directory and open [the local preview](http://127.0.0.1:8765/).

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory public
```

To rebuild the manual catalog from the two original bookmarked PDFs, supply X7 first, then X5.

```sh
uv run --with pymupdf python source/import_manual.py /path/to/x7.pdf /path/to/x5.pdf
```

Training resources are listed in `public/content/training.json`. Push changes to main to publish the public directory through GitHub Pages.
