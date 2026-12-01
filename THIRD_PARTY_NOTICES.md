# Third-party notices

The application is MIT licensed. The PDF engine is **Mozilla PDF.js 6.5.438**, distributed through the official `pdfjs-dist` npm package, under Apache License 2.0. Source: https://github.com/mozilla/pdf.js . A copy of the license is shipped at `docs/vendor/LICENSE.pdfjs`.

The static build includes version-matched parser/worker code and the package's CMaps, standard fonts, ICC profiles and WASM decoders. Asset license files are retained in their respective vendor directories. See, in particular, the standard font licenses and the PDF.js source repository for third-party decoder notices. Do not remove them when redistributing the offline bundle.

The synthetic example PDFs are generated with ReportLab and pypdf and contain no real personal information. The project does not bundle those Python libraries with the browser application.
