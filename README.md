<p align="center"><img src="media/hero.svg" alt="PDF Glass: compare what the page shows with what the file keeps." width="960"></p>

# PDF Glass — a local PDF privacy inspector

**See what your PDF still says before you share it.**

[**Open PDF Glass →**](https://mehdipanjwani7-glitch.github.io/pdf-glass/) · [Try the example](https://mehdipanjwani7-glitch.github.io/pdf-glass/) · [Run locally](#run-locally) · [CLI](#command-line) · [Scope](#what-this-can-and-cannot-tell-you)

A black rectangle can cover a sentence while leaving the text inside the file. PDF Glass puts the rendered page beside the text and document values that PDF.js can extract. Click a sentence to locate it on the page, or drag a region to inspect overlapping text. It works in your browser without uploading the document.

![Real inspection: a sentence retained beneath the visible black rectangle](media/inspection.jpg)

## Try the black-box example

1. [Open the app](https://mehdipanjwani7-glitch.github.io/pdf-glass/) and click **Try the black-box example**.
2. Search for `ORCHID-742`.
3. Click the retained sentence. It is positioned underneath the black rectangle.
4. Open the **removal comparison**. That file omits the sentence from its page content, although it still contains the same example metadata, form value, and attachment.

Both PDFs are synthetic and included in [`fixtures/`](fixtures/). The comparison demonstrates retained text, **not certification that either document is safe to share**.

## What you can inspect

| Surface | What PDF Glass shows |
| --- | --- |
| Page text | Extracted text, approximate positions, page navigation, region inspection |
| Metadata | Author, creator, software, dates, raw XMP, and other values PDF.js returns |
| Forms | Current and default field values returned by the parser |
| Annotations | Comments, author labels, widget values, and link destinations |
| Embedded files | Document-level attachment names and descriptions; contents are not opened |
| JavaScript | Document/page action inventory and source-size counts; scripts never execute |
| Layers | Optional content group names and their initial visibility |
| Inspection evidence | Per-check completion/error status and the input file's SHA-256 |

Literal, case-insensitive search spans extracted page text, metadata, form values, annotations, link destinations, and attachment/layer names. It does not search script source or embedded file contents. JSON exports omit page text by default; an explicit option adds it. Other values in the report can still be sensitive.

## Privacy and execution

- Files are read in browser memory and processed by a locally served PDF.js worker.
- No upload endpoint, analytics, telemetry, API key, remote fonts, or CDN scripts.
- PDF.js, its matching worker, CMaps, standard fonts, profiles, and decoders are served with the app.
- Document links and attachments are listed as inert text. JavaScript actions are inventoried without running a PDF scripting sandbox.
- The app does not store files, passwords, inspection results, or search terms in local storage, IndexedDB, URLs, or cookies.
- Close the document to discard the app's inspection state. This is not a claim of forensic memory erasure. Exported files remain wherever you save them.

Visiting the hosted app requests its static files from GitHub Pages. Your PDF is not part of those requests. For independent local use, download the release bundle or clone the source and serve it yourself. Browser extensions, your browser, and your operating system remain outside this app's control.

## Run locally

Requires **Node.js 22.13 or later** for source development and CLI use.

```sh
git clone https://github.com/mehdipanjwani7-glitch/pdf-glass.git
cd pdf-glass
npm ci --ignore-scripts
npm run build
npm start
# http://127.0.0.1:4180
```

The committed `docs/` directory already contains the complete browser app and its parser assets. You can serve it without npm:

```sh
cd docs
python3 -m http.server 4180 --bind 127.0.0.1
```

Open `http://127.0.0.1:4180` in a modern browser. After you have downloaded the files, the local app needs no internet connection. Opening `index.html` directly with a `file://` URL is not supported because browser modules/workers require an HTTP origin. Browser checks were performed in current Chromium. Firefox and Safari have not yet been verified.

A portable static-site ZIP is available in [Releases](https://github.com/mehdipanjwani7-glitch/pdf-glass/releases). Extract it and use the Python command above from the extracted directory. There is no service worker or persistent document cache.

## Command line

```sh
node bin/pdf-glass.mjs fixtures/covered-text.pdf --find ORCHID-742
node bin/pdf-glass.mjs document.pdf --json inspection.json
node bin/pdf-glass.mjs document.pdf --json inspection.json --include-text
```

```text
Inspection COMPLETE · 1/1 pages · 518 text characters
1 form fields · 1 embedded files · 1 JavaScript action groups
FOUND in 1 section(s):
  Page 1: ... Internal project codename: ORCHID-742: launch in October ...
```

Existing output files are protected unless `--force` is supplied. Exit `0` means the inventory completed; it is **not** a privacy or redaction verdict. Exit `2` means an error or partial inventory. A missing search match does not change that meaning. Encrypted documents can be opened with the browser's local password prompt; the CLI intentionally does not take passwords as command-line arguments.

The package is not published on npm. These commands run from the source clone.

## What this can and cannot tell you

A matching phrase demonstrates retained, extractable content in a section that was inspected. An empty result does **not** establish that the phrase or information was removed. Text extraction can fail, normalize spacing, reorder characters, or omit content due to fonts, encoding, clipping, layers, or document structure.

This is a read-only inspection aid. It does not edit or sanitize a PDF, perform OCR, inspect image pixels or attachment contents, recover earlier incremental revisions, verify signatures, find every secret, assess maliciousness, or prove secure redaction. Region bounds are approximate text-item boxes, not exact glyph geometry. Large or unusual pages may fail preview rendering even when text extraction succeeds.

The app caps input at 25 MiB, inspection at 200 pages, extracted text at 1,000,000 characters / 50,000 text items, and page rendering at 16 megapixels / 8,192 pixels per dimension. A limit or failed API call is shown as partial; the Checks tab lists the affected operation. The text pane displays 500 chunks at a time, while search and export cover all inspected chunks. PDF parsing can still use substantial memory; these limits do not make the parser a security boundary.

If you need to remove information, use a tool that actually removes the content, then review the resulting file using multiple methods appropriate to your needs. PDF Glass supplies a useful view of retained content, not a substitute for that review.

## Development and verification

```sh
npm run check
npm audit
```

The tests open real synthetic PDFs. They verify the covered/omitted sentence pair, metadata/forms/comments/links/attachments, inert scripts, textless pages, encrypted documents, page/text limits, failed API calls, cancellation, hostile metadata, and CLI export protection. Browser checks cover rendering, text location, phrase search, comparison, local password retry, multiple pages, inert metadata, and narrow screens.

- `src/inspect.mjs`: shared browser/Node inspection and report logic.
- `src/node.mjs`, `bin/`: trusted local file access and CLI.
- `web/`: UI source. `scripts/build.mjs` generates `docs/`, including version-matched vendor assets.
- `fixtures/`: synthetic examples, with no real personal data.

To regenerate fixtures, use `uv run --with reportlab --with pypdf python scripts/make-fixtures.py`. Their script-action IDs and encryption bytes can vary; commit the regenerated PDFs and rebuild the demo. Fixture generation is not required to run the app or tests.

## Related work and attribution

[Mozilla PDF.js](https://github.com/mozilla/pdf.js) does the PDF parsing, extraction, and rendering. Its [API documentation](https://mozilla.github.io/pdf.js/api/) defines what is available to this inspector. PDF Glass adds the focused comparison workflow, local inventories, search, explicit check statuses, and portable reports.

If you need editing or content removal, see projects such as [PDF_Redact](https://github.com/robertklee/PDF_Redact) or [inkognitopdf](https://github.com/damofer/inkognitopdf); those are different tools with their own scope and verification requirements. This project makes no novelty or superiority claims over existing PDF software.

## License

PDF Glass application code: MIT © Muhammad Mehdi. PDF.js and its bundled assets retain their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and `docs/vendor/`. Synthetic fixtures were generated with ReportLab and pypdf.
