# Conversion matrix

| Input | Supported operations | Processing |
| --- | --- | --- |
| PDF | Merge, split, select, reorder, duplicate or rotate pages. Export selected pages to PNG or JPEG, or extract the text layer. | pdf-lib and PDF.js in the browser |
| PNG, JPEG, WebP, GIF, BMP, AVIF | Convert to PNG, JPEG, or WebP where supported. Resize, adjust JPEG or WebP quality, and combine images into a PDF. | Browser image APIs, Canvas, pdf-lib |
| XLSX | Export the first or a named worksheet to CSV, TSV, or JSON. | Browser workbook parser |
| CSV and TSV | Export to XLSX or JSON, or switch delimiter formats. | Browser CSV and workbook libraries |
| JSON | Validate and format or minify. Export arrays of records as CSV, TSV, or XLSX. | Browser JSON and workbook libraries |
| TXT and Markdown | Sort lines and remove duplicate lines. | Browser text decoder |
| Any file | Create ZIP archives and compute SHA-256. | fflate and Web Crypto |
| WAV and MP3 | WAV to MP3 or MP3 to 16-bit WAV, first three minutes, 44.1 kHz stereo. | Optional FFmpeg server after consent |

## Fidelity and limits

- Browser batches accept up to 24 files, 48 MB per input and 96 MB combined. ZIP downloads support up to 128 result files within the same combined size limit. A per-file failure leaves successful results available.
- PDF operations accept up to 300 pages per input. Split and raster export cap individual outputs at 60 and 36 pages respectively. Page previews render one page at a time. PDF text extraction requires a text layer and can change reading order. Page manipulation may omit document-level bookmarks, forms, and metadata.
- The browser decodes supported raster formats. Animated input exports a still frame. Image conversions omit source metadata. JPEG uses a solid background. WebP is offered only if the browser can encode it. Large images are bounded by dimensions and pixel count.
- XLSX export preserves cell values supported by the parser. CSV and JSON exports omit workbook layout, formulas as formulas, and charts. Formula-like CSV cells receive a protective prefix. CSV headings must be unique for JSON output. Nested JSON values become serialized text cells. Workbook and table processing has separate size and cell limits.
- ZIP extraction, editing Office and presentation files, high-fidelity PDF-to-Office conversion, PDF encryption or compression, OCR, and video processing are outside the current tool catalog. The registry only exposes available engines and implemented paths.
- Workflows chain up to eight compatible local operations that produce one output per input. A failed step reports its position. A retry starts from the original input.
- Previews cover raster images, PDF pages, audio, and compact text or delimited data samples. No active HTML or SVG file is rendered. Larger text previews are truncated.
