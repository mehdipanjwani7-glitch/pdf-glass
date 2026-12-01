# Contributing

Useful changes start with a specific document behavior that is currently missed or confusing. Submit the smallest synthetic PDF that demonstrates the problem, the expected inventory/diagnostic, and a test that would fail without the change. Do not submit private documents or real personal information.

Keep the shared inspector independent from UI and file access. Preserve per-check errors and explicit partial results. Never turn an empty extraction into a safety verdict. Do not execute document actions, open embedded links, upload files, or add telemetry. PDF.js upgrades require rebuilding all matching worker and parser assets and checking the real fixtures in Node and browser.

Run `npm run check`, review generated `docs/` changes, and check desktop/phone layout and keyboard access for UI changes. Scope descriptions and privacy behavior are part of the product and must remain accurate. Do not fabricate tests, user counts, endorsements, or security claims.
