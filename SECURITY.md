# Security and privacy scope

PDF Glass is an inspection aid, not a PDF sanitizer, antivirus, secure-redaction verifier, or parser sandbox guarantee. It uses a locally hosted PDF.js worker with JavaScript evaluation disabled. It never instantiates a PDF scripting sandbox or interactive annotation links. Document metadata and values are escaped before insertion into HTML. There is no upload backend, telemetry, external font service, or persistent document storage.

A PDF parser handles complex untrusted binary data. Keep PDF.js current and use an up-to-date browser. Extremely large, compressed, or malformed files may still consume memory or fail despite app limits. The Node CLI inherits the permissions of the invoking process. Only explicitly saved exports persist outside browser memory; exports may include sensitive document values even when page text is omitted.

Please report vulnerabilities privately through GitHub's security reporting feature when available. Otherwise open a minimal issue requesting a private reporting route without including exploit details, private documents, credentials, or personal data.
