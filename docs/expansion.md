# Functional expansion checklist

The baseline uses a React/Vite workspace with a central registry, on-device workers, PDF.js rendering, an optional FFmpeg queue and IndexedDB history. The Vercel deployment serves the static build; server-backed tools are discovered at runtime. File validation, cancellation, downloads, presets, history and offline caching are shared by the existing operations.

| Area | Baseline | Expansion target |
| --- | --- | --- |
| PDF | Images, text layer, page raster export and page organization work locally. | Browser page editing, export and forms. Native encryption, image optimization and Office import. Higher-fidelity PDF-to-Office requires a reconstruction engine. |
| Images | Browser still-image conversion and resizing. | Browser editor transforms, optimization, contact sheets and additional verified codecs. |
| Documents | No document tools. | Browser text and OOXML extraction and generation. Native layout-preserving Office conversions. |
| Spreadsheets | CSV, TSV, JSON and XLSX value conversion. | Browser deduplication, table editing, worksheet export and XML mapping. Native legacy workbook conversion. |
| Text and data | JSON formatting and basic line operations. | Browser formats, encoding, counters, text editing. |
| Presentations | No presentation tools. | Browser Open XML content extraction and native rendering. |
| OCR | PDF text layer extraction only. | Browser OCR with language models. Searchable PDF generation needs a verified engine. |
| Audio and video | Optional native WAV/MP3 only. | Native media profile discovery and controls. Browser capabilities vary. |
| Archives | Browser ZIP creation. | Bounded extraction and inspection. Legacy formats require additional engines. |
| File utilities | Browser SHA-256. | Browser identification, hashes, duplicate detection, filename transforms and size analysis. |

See [capabilities](capabilities.md) for implemented operations and the validation matrix after the expansion.

## Implemented milestones

- [x] Registry-driven local expansion with file-first and tool-first selection.
- [x] Browser PDF editing and form operations, image codecs, DOCX generation and extraction, spreadsheet value transforms, text tools and bounded archives.
- [x] Visual PDF organizer, visual image cropping and comparison, spreadsheet table preview, archive explorer, text editor, editable recognized text and media range selection.
- [x] Browser OCR with English and Malayalam models and genuine searchable PDF output.
- [x] Optional processor with executable detection, authenticated anonymous job ownership, explicit upload consent, PDF passwords and compression, Office rendering, selected slide exports, media and archive processing.
- [x] Workflow branching for multi-file outputs, subsequent batch operations, and configured native tools with explicit consent.
- [x] Optional PDF-to-Word reconstruction with an editable text-and-table fixture.
- [ ] Verified high-fidelity PDF-to-PowerPoint. A reconstruction engine is still needed.
- [x] Best-effort native PDF size targeting, plus separate AcroForm and raster appearance flattening.
- [ ] Multi-document thumbnail import and vector-preserving flattening of arbitrary annotation types. Multi-document combining currently uses explicit ranges.
- [ ] Additional OCR models and automatic orientation detection. English and Malayalam, manual rotation, grayscale, and contrast controls are included.
- [ ] Full spreadsheet editing and virtualized large ranges, multi-scale video timeline editing, and resuming workflows from retained intermediate files. The current previews are bounded, time ranges can be selected from browser-playable content, and retries restart the chain.
- [ ] Verify every codec and native-format combination individually and run against a public Vercel instance. See the fixture column in the conversion matrix.

## Tests

- `npm run check`, `npm run lint`, `npm test` and `npm run build`.
- `FORMA_E2E_AUDIO=1 PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:e2e -- --workers=1` tests the production build, local OCR, uploads with consent, mobile navigation and offline use.
- Set `FORMA_TEST_HEIC` to a local HEIC fixture to verify actual HEIF decoding. The Malayalam test uses a generated raster fixture.
- Qpdf and reconstruction tests depend on installed executables. Saved workflows omit password tools to avoid persisting PDF passwords. Verify the full set of optional executables inside the Docker image.
