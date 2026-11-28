# Architecture, privacy, and dependencies

## Architecture

React and Vite provide the workspace. The TypeScript registry supplies compatible formats, tool categories, engine requirements, settings and fidelity notes to the catalog, the file tray and the processors. Zustand stores theme, favorites and workflow preferences. IndexedDB stores history metadata.

Local conversions use a dedicated browser worker with lazy-loaded engines. PDF.js uses its parser and renderer workers for page export and text extraction. Browser jobs are sequential within a batch to bound memory. Cancelling a job aborts its worker or PDF task and skips pending files. Blobs stay in memory, and object URLs used for previews and downloads are revoked.

The service worker precaches static application assets, conversion modules and PDF support files. It excludes the API and uploaded or generated blobs. Offline operation is available once the production service worker has completed installation.

## Optional audio service

The Express service discovers FFmpeg's installed encoders at startup. It uses an anonymous bearer token per browser session and ownership checks for status, results and deletion. Requests have size limits, idempotency identifiers, a per-IP request limit and bounded job capacity. The client polls the job and requests cleanup after it retrieves the result.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/v1/health` | Service health |
| `GET /api/v1/capabilities` | Available encoders, input size, and retention |
| `POST /api/v1/conversions/:operation` | Enqueue one raw audio file |
| `GET /api/v1/conversions/:id` | Read status |
| `GET /api/v1/results/:id/download` | Fetch the result |
| `DELETE /api/v1/conversions/:id` | Cancel or delete a job |
| `DELETE /api/v1/conversions` | Cancel a request by idempotency key before the client has a job ID |

The queue uses single-instance memory and is bounded to two concurrent FFmpeg processes. Jobs are lost on process restart. This deployment does not require Redis, MongoDB, BullMQ or object storage. The audio output expires one hour after processing if cleanup was not confirmed. Worker inputs and intermediates are deleted when the native process finishes. The Compose worker uses an internal network, a non-root user, a read-only root, temporary memory-backed files, and CPU, memory and process limits. Native FFmpeg uses allowlisted codecs, file-only protocol access, fixed arguments, and a timeout.

## Data and security

Local conversion bytes do not leave the browser. On-device history contains filenames, operation metadata, sizes and timestamps. Users can disable new history records and delete entries or clear history. Actual file contents and downloads live in memory only. Supported audio tools upload after an explicit confirmation. Serve remote deployments over HTTPS and keep availability of the optional API limited to intended users.

The app checks known file signatures and validates operation compatibility and sizes. Excel's archive directory is bounded before parsing. Active markup and embedded scripts are not executed as part of the workspace. Preview rendering is limited to local blob URLs, escaped text, or PDF rasterization. Server jobs use generated paths, one temporary directory per job and arguments passed directly to FFmpeg. Static serving includes response security headers. See the lockfile for exact dependency versions and run `npm audit` when updating.

## Dependency licenses

| Dependency | License |
| --- | --- |
| React, React Router, Zustand, Vite, Express, pdf-lib, fflate, Papa Parse, read-excel-file, write-excel-file | MIT |
| PDF.js and Dexie | Apache-2.0 |
| Lucide | ISC |
| Instrument Serif and Plus Jakarta Sans | SIL Open Font License 1.1 |
| FFmpeg, optional native install | LGPL or GPL according to the installed build and libraries |

Installed package metadata and the notices shipped alongside PDF.js resources govern third-party components. The Docker audio image uses Debian's FFmpeg build. Review its package copyright and linked-codec terms before redistributing that image.
