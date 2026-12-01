# Synthetic PDF examples

No real personal data is present. Generate with `scripts/make-fixtures.py` using ReportLab and pypdf.

- `covered-text.pdf`: ORCHID-742 remains in page text under a black rectangle. Includes metadata CEDAR-291, a form, comment, link, attachment and inert example JavaScript action.
- `removed-text.pdf`: the same layout with the ORCHID-742 page text omitted. Other example document values are intentionally retained. This is not a sanitized or certified-safe document.
- `no-text.pdf`: vector content with no text. An empty extraction is not a safety verdict.
- `password-protected.pdf`: encrypted version of the first example. Synthetic password: `example-password`.
- `two-pages.pdf`: multiple pages and rotated text.
- `hostile-metadata.pdf`: HTML-looking strings in metadata for verifying inert display. These are test strings, not instructions.

The PDFs deliberately include features that should be inventoried, not activated. The app never executes their action scripts or opens their links/attachments. Do not distribute fixture values as if they were real secrets or user records.
