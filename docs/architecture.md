# Architecture, privacy, and dependencies

## Architecture

React and Vite provide the workspace. The TypeScript registry supplies compatible formats, tool categories, engine requirements, settings and fidelity notes to the catalog, the file tray and the processors. Zustand stores theme, favorites and workflow preferences. IndexedDB stores history metadata.

Local conversions use a dedicated browser worker with lazy-loaded engines. PDF.js uses its parser and renderer workers for page export and text extraction. Browser jobs are sequential within a batch to bound memory. Cancelling a job aborts its worker or PDF task and skips pending files. Blobs stay in memory, and object URLs used for previews and downloads are revoked.

The service worker precaches static application assets, conversion modules and PDF support files. It excludes the API and uploaded or generated blobs. Offline operation is available once the production service worker has completed installation.

## Optional native processing service

The Express service discovers installed encoders and executables at startup. Native profiles cover FFmpeg/FFprobe media, LibreOffice rendering, Ghostscript PDF optimization, qpdf encryption and decryption, Poppler image extraction, 7-Zip/libarchive processing, and optional pdf2docx layout reconstruction. It uses an anonymous bearer token per browser session and ownership checks for status, results and deletion. Cross-origin requests are allowed only from the configured frontend origin. Browser conversions work when native capability discovery fails. Requests have size limits, idempotency identifiers, a per-IP request limit and bounded job capacity. The client polls the job and requests cleanup after it retrieves the result.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/v1/health` | Service health |
| `GET /api/v1/capabilities` | Available processor profiles, input size and retention |
| `POST /api/v1/conversions/:operation` | Enqueue a raw input or a bounded merge bundle |
| `GET /api/v1/conversions/:id` | Read status |
| `GET /api/v1/results/:id/download` | Fetch the result |
| `DELETE /api/v1/conversions/:id` | Cancel or delete a job |
| `DELETE /api/v1/conversions` | Cancel a request by idempotency key before the client has a job ID |

The queue uses single-instance memory and is bounded to two concurrent native conversion jobs. Jobs are lost on process restart. This deployment does not require Redis, MongoDB, BullMQ or object storage. The native output expires one hour after processing if cleanup was not confirmed. Worker inputs and intermediates are deleted when the native process finishes. The Compose worker uses an internal network, a non-root user, a read-only root, temporary memory-backed files, and CPU, memory and process limits. Native commands use allowlisted profiles and argument arrays. FFmpeg accepts file input only and verifies duration before processing. Office jobs use a disposable profile with macro protection. Password options remain in a private temporary argument file during qpdf jobs. Do not configure reverse proxies to log conversion headers.

## Data and security

Local conversion bytes do not leave the browser. On-device history contains filenames, operation metadata, sizes and timestamps. Users can disable new history records and delete entries or clear history. Actual file contents and downloads live in memory only. Native tools upload after explicit confirmation. Serve remote deployments over HTTPS and keep availability of the optional API limited to intended users.

The app checks known file signatures and validates operation compatibility and sizes. Excel and extracted archive directories are bounded before parsing. ZIP extraction rejects traversal, links, duplicate entries, unsafe formats and inconsistent checksums. SVG export reconstructs a limited local-only element and attribute set. XML rejects document type and entity declarations, and YAML bounds alias expansion. Active markup and embedded scripts are not executed as part of the workspace. Preview rendering is limited to local blob URLs, escaped text, or PDF rasterization. Server jobs use generated paths, one temporary directory per job and arguments passed directly to FFmpeg. Static serving includes response security headers. See the lockfile for exact dependency versions and run `npm audit` when updating.

## Dependency licenses

Runtime dependency metadata and bundled notices govern distribution. Key dependencies include:

| Dependency | License |
| --- | --- |
| React, React Router, Zustand, Vite, Express, pdf-lib, fflate, Papa Parse, read-excel-file, write-excel-file | MIT |
| PDF.js and Dexie | Apache-2.0 |
| Lucide and yaml | ISC |
| docx, fast-xml-parser, marked, parse5, node-html-markdown, UTIF, gifenc, gifuct-js and CodeMirror integrations | MIT |
| jSquash AVIF, Tesseract.js and Tesseract.js core | Apache-2.0 |
| Tesseract.js English and Malayalam data packages | MIT package metadata; check the included upstream model notices |
| heic-to | LGPL-3.0 |
| Instrument Serif and Plus Jakarta Sans | SIL Open Font License 1.1 |

The native container uses Debian packages for FFmpeg, LibreOffice, Ghostscript, qpdf, Poppler, 7-Zip and libarchive. Review Debian's package copyright notices, linked-codec terms and the LGPL conditions for distributing the HEIF decoder before redistribution.

The optional reconstruction target adds the pinned pdf2docx package. Its dependencies include PyMuPDF and PyMuPDF Layout. Review their AGPL and commercial licensing terms for the intended deployment.
