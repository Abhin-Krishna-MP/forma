# Conversion capability matrix

This expansion starts from 22 registered tools (20 browser tools and 2 optional audio tools). The registry now contains **176 tools** (154 additions), **113 browser tools**, **63 optional native tools**, and **247 distinct explicit cross-format paths**. The path count excludes wildcard inputs, unchanged extensions, and outputs with a dynamic extension. There are 113 offline-capable registrations once their required assets are cached.

The **Fixture** column marks 176 registry entries with a representative output check in Vitest, Playwright or an isolated Docker smoke. These checks cover each registered tool with representative inputs. They do not cover every supported format pair, browser, version, or document layout.

Standard Vercel serves the browser tools. Some encoders and previews depend on browser support. OCR models and large codecs are fetched as same-origin static assets on first use, and the service worker caches the assets without storing input or output files. The optional HTTPS processor is described in the [deployment guide](../README.md#vercel).

## PDF

| Tool | Input | Output | Engine | Standard Vercel | Offline | Fixture |
| --- | --- | --- | --- | --- | --- | --- |
| Images to PDF | png, jpg, webp, gif, bmp, avif, tiff, heic | pdf | Canvas + pdf-lib | Browser | Cached engine | Yes |
| Merge PDF | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| Split PDF | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| Organize PDF pages | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| PDF to PNG | pdf | png | PDF.js | Browser | Cached app | Yes |
| PDF to JPG | pdf | jpg | PDF.js | Browser | Cached app | Yes |
| Extract PDF text | pdf | txt | PDF.js | Browser | Cached app | Yes |
| PDF to WebP | pdf | webp | PDF.js | Browser WebP encoder | Cached app | Yes |
| Extract PDF tables to Excel | pdf | xlsx | PDF.js + XLSX | Browser | Cached app | Yes |
| Add PDF image watermark | pdf, png, jpg | pdf | pdf-lib | Browser | Cached app | Yes |
| Add PDF text watermark | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| Add PDF page numbers | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| Add PDF header and footer | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| Crop PDF pages | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| Change PDF page dimensions | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| Add blank PDF pages | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| Reverse PDF page order | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| Combine selected pages from PDFs | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| Split PDF into page groups | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| Inspect PDF metadata | pdf | json | pdf-lib | Browser | Cached app | Yes |
| Remove PDF metadata | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| Fill PDF forms | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| List PDF form fields | pdf | json | pdf-lib | Browser | Cached app | Yes |
| Flatten PDF forms | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| Flatten PDF page appearances | pdf | pdf | PDF.js + pdf-lib | Browser | Cached app | Yes |
| Compact PDF structure | pdf | pdf | pdf-lib | Browser | Cached app | Yes |
| Text to PDF | txt | pdf | pdf-lib | Browser | Cached app | Yes |
| Markdown to PDF | md | pdf | pdf-lib | Browser | Cached app | Yes |
| HTML to PDF | html | pdf | pdf-lib | Browser | Cached app | Yes |
| PDF to Word | pdf | docx | pdf2docx (optional reconstruction build) | Requires processor | No | Yes |
| Word to PDF | doc, docx, odt, rtf | pdf | libreoffice | Requires processor | No | Yes |
| Excel to PDF | xls, xlsx, ods | pdf | libreoffice | Requires processor | No | Yes |
| Compress PDF images | pdf | pdf | ghostscript | Requires processor | No | Yes |
| Password-protect PDF | pdf | pdf | qpdf | Requires processor | No | Yes |
| Unlock PDF with password | pdf | pdf | qpdf | Requires processor | No | Yes |
| Extract embedded PDF images | pdf | zip | poppler | Requires processor | No | Yes |

## Images

| Tool | Input | Output | Engine | Standard Vercel | Offline | Fixture |
| --- | --- | --- | --- | --- | --- | --- |
| Image to WebP | png, jpg, webp, gif, bmp, avif, tiff, heic | webp | Canvas | Browser WebP encoder | Cached engine | Yes |
| Image to JPG | png, jpg, webp, gif, bmp, avif, tiff, heic | jpg | Canvas | Browser | Cached engine | Yes |
| Image to PNG | png, jpg, webp, gif, bmp, avif, tiff, heic | png | Canvas | Browser | Cached engine | Yes |
| Compress image | png, jpg, webp, gif, bmp, avif, tiff, heic | jpg | Canvas | Browser | Cached engine | Yes |
| Resize image | png, jpg, webp, gif, bmp, avif, tiff, heic | png | Canvas | Browser | Cached engine | Yes |
| Inspect image properties | png, jpg, webp, gif, bmp, avif, tiff, heic | json | Canvas | Browser | Cached engine | Yes |
| Crop image | png, jpg, webp, gif, bmp, avif, tiff, heic | png | Canvas | Browser | Cached engine | Yes |
| SVG to PNG | svg | png | Canvas | Browser | Cached app | Yes |
| Rotate image | png, jpg, webp, gif, bmp, avif, tiff, heic | png | Canvas | Browser | Cached engine | Yes |
| Flip image | png, jpg, webp, gif, bmp, avif, tiff, heic | png | Canvas | Browser | Cached engine | Yes |
| Change image background | png, jpg, webp, gif, bmp, avif, tiff, heic | png | Canvas | Browser | Cached engine | Yes |
| Create contact sheet | png, jpg, webp, gif, bmp, avif, tiff, heic | png | Canvas | Browser | Cached engine | Yes |
| Generate favicon | png, jpg, webp, gif, bmp, avif, tiff, heic | ico | Canvas | Browser | Cached engine | Yes |
| Image to AVIF | png, jpg, webp, gif, bmp, avif, tiff, heic | avif | Canvas | Browser | Cached engine | Yes |
| Image to TIFF | png, jpg, webp, gif, bmp, avif, tiff, heic | tiff | Canvas | Browser | Cached engine | Yes |
| Image to BMP | png, jpg, webp, gif, bmp, avif, tiff, heic | bmp | Canvas | Browser | Cached engine | Yes |
| Create animated GIF | png, jpg, webp, gif, bmp, avif, tiff, heic | gif | Canvas | Browser | Cached engine | Yes |
| Extract GIF frames | gif | png | Canvas | Browser | Cached app | Yes |

## Documents

| Tool | Input | Output | Engine | Standard Vercel | Offline | Fixture |
| --- | --- | --- | --- | --- | --- | --- |
| Word to text | docx | txt | OOXML / Markdown | Browser | Cached app | Yes |
| Text to Word | txt | docx | OOXML / Markdown | Browser | Cached app | Yes |
| Markdown to Word | md | docx | OOXML / Markdown | Browser | Cached app | Yes |
| Markdown to HTML | md | html | OOXML / Markdown | Browser | Cached app | Yes |
| Extract Word images | docx | zip | OOXML / Markdown | Browser | Cached app | Yes |
| Inspect Office metadata | docx, pptx, xlsx | json | OOXML / Markdown | Browser | Cached app | Yes |
| Remove Office metadata | docx, pptx, xlsx | Original or detected type | OOXML / Markdown | Browser | Cached app | Yes |
| DOC to DOCX | doc | docx | libreoffice | Requires processor | No | Yes |
| ODT to DOCX | odt | docx | libreoffice | Requires processor | No | Yes |
| RTF to DOCX | rtf | docx | libreoffice | Requires processor | No | Yes |
| DOCX to ODT | docx | odt | libreoffice | Requires processor | No | Yes |

## Spreadsheets

| Tool | Input | Output | Engine | Standard Vercel | Offline | Fixture |
| --- | --- | --- | --- | --- | --- | --- |
| Export to CSV | xlsx, tsv, json | csv | Papa Parse + read-excel-file | Browser | Cached app | Yes |
| Export to Excel | csv, tsv, json | xlsx | Papa Parse + write-excel-file | Browser | Cached app | Yes |
| Spreadsheet to JSON | csv, tsv, xlsx | json | Papa Parse + read-excel-file | Browser | Cached app | Yes |
| Export to TSV | csv, json, xlsx | tsv | Papa Parse + read-excel-file | Browser | Cached app | Yes |
| Remove duplicate spreadsheet rows | csv, tsv, xlsx, json | xlsx | Workbook and CSV parsers | Browser | Cached app | Yes |
| Combine spreadsheets | csv, tsv, xlsx, json | xlsx | Workbook and CSV parsers | Browser | Cached app | Yes |
| Extract worksheet | xlsx | xlsx | Workbook and CSV parsers | Browser | Cached app | Yes |
| Export all worksheets to CSV | xlsx | zip | Workbook and CSV parsers | Browser | Cached app | Yes |
| Remove empty rows and columns | csv, tsv, xlsx, json | xlsx | Workbook and CSV parsers | Browser | Cached app | Yes |
| Transpose table | csv, tsv, xlsx, json | xlsx | Workbook and CSV parsers | Browser | Cached app | Yes |
| Select spreadsheet columns | csv, tsv, xlsx, json | xlsx | Workbook and CSV parsers | Browser | Cached app | Yes |
| Rename spreadsheet columns | csv, tsv, xlsx, json | xlsx | Workbook and CSV parsers | Browser | Cached app | Yes |
| Export spreadsheet range | csv, tsv, xlsx, json | xlsx | Workbook and CSV parsers | Browser | Cached app | Yes |
| Sort spreadsheet rows | csv, tsv, xlsx, json | xlsx | Workbook and CSV parsers | Browser | Cached app | Yes |
| Map XML records to CSV | xml | csv | Workbook and CSV parsers | Browser | Cached app | Yes |
| XLS to XLSX | xls | xlsx | libreoffice | Requires processor | No | Yes |
| XLSX to XLS | xlsx | xls | libreoffice | Requires processor | No | Yes |
| ODS to XLSX | ods | xlsx | libreoffice | Requires processor | No | Yes |
| XLSX to ODS | xlsx | ods | libreoffice | Requires processor | No | Yes |

## Text & data

| Tool | Input | Output | Engine | Standard Vercel | Offline | Fixture |
| --- | --- | --- | --- | --- | --- | --- |
| Format JSON | json | json | JSON | Browser | Cached app | Yes |
| Minify JSON | json | json | JSON | Browser | Cached app | Yes |
| Remove duplicate lines | txt, md | txt | TextDecoder | Browser | Cached app | Yes |
| Sort lines | txt, md | txt | TextDecoder | Browser | Cached app | Yes |
| Format XML | xml | xml | Text codecs and structured data parsers | Browser | Cached app | Yes |
| Minify XML | xml | xml | Text codecs and structured data parsers | Browser | Cached app | Yes |
| Validate structured data | json, xml, yaml | txt | Text codecs and structured data parsers | Browser | Cached app | Yes |
| JSON to YAML | json | yaml | Text codecs and structured data parsers | Browser | Cached app | Yes |
| YAML to JSON | yaml | json | Text codecs and structured data parsers | Browser | Cached app | Yes |
| Format YAML | yaml | yaml | Text codecs and structured data parsers | Browser | Cached app | Yes |
| XML to JSON | xml | json | Text codecs and structured data parsers | Browser | Cached app | Yes |
| JSON to XML | json | xml | Text codecs and structured data parsers | Browser | Cached app | Yes |
| HTML to Markdown | html | md | Text codecs and structured data parsers | Browser | Cached app | Yes |
| Text to Markdown | txt | md | Text codecs and structured data parsers | Browser | Cached app | Yes |
| Convert character encoding | Any file | txt | Text codecs and structured data parsers | Browser | Cached app | Yes |
| Encode Base64 | Any file | txt | Text codecs and structured data parsers | Browser | Cached app | Yes |
| Decode Base64 | txt | Original or detected type | Text codecs and structured data parsers | Browser | Cached app | Yes |
| URL encode text | txt, md, json, xml, yaml, html, csv, tsv | txt | Text codecs and structured data parsers | Browser | Cached app | Yes |
| URL decode text | txt, md, json, xml, yaml, html, csv, tsv | txt | Text codecs and structured data parsers | Browser | Cached app | Yes |
| Change text case | txt, md, json, xml, yaml, html, csv, tsv | txt | Text codecs and structured data parsers | Browser | Cached app | Yes |
| Normalize whitespace | txt, md, json, xml, yaml, html, csv, tsv | txt | Text codecs and structured data parsers | Browser | Cached app | Yes |
| Remove empty lines | txt, md, json, xml, yaml, html, csv, tsv | txt | Text codecs and structured data parsers | Browser | Cached app | Yes |
| Reverse line order | txt, md, json, xml, yaml, html, csv, tsv | txt | Text codecs and structured data parsers | Browser | Cached app | Yes |
| Find and replace text | txt, md, json, xml, yaml, html, csv, tsv | txt | Text codecs and structured data parsers | Browser | Cached app | Yes |
| Count words, characters and lines | txt, md, json, xml, yaml, html, csv, tsv | txt | Text codecs and structured data parsers | Browser | Cached app | Yes |
| Compare two text files | txt, md, json, xml, yaml, html, csv, tsv | txt | Text codecs and structured data parsers | Browser | Cached app | Yes |

## Presentations

| Tool | Input | Output | Engine | Standard Vercel | Offline | Fixture |
| --- | --- | --- | --- | --- | --- | --- |
| Extract presentation text | pptx | txt | OOXML | Browser | Cached app | Yes |
| Extract presentation images | pptx | zip | OOXML | Browser | Cached app | Yes |
| PowerPoint to PDF | ppt, pptx, odp | pdf | libreoffice | Requires processor | No | Yes |
| PPT to PPTX | ppt | pptx | libreoffice | Requires processor | No | Yes |
| ODP to PPTX | odp | pptx | libreoffice | Requires processor | No | Yes |
| PPTX to ODP | pptx | odp | libreoffice | Requires processor | No | Yes |
| PowerPoint to PNG | ppt, pptx, odp | zip | libreoffice | Requires processor | No | Yes |
| PowerPoint to JPG | ppt, pptx, odp | zip | libreoffice | Requires processor | No | Yes |

## OCR & scanning

| Tool | Input | Output | Engine | Standard Vercel | Offline | Fixture |
| --- | --- | --- | --- | --- | --- | --- |
| Image to text with OCR | png, jpg, webp, gif, bmp, avif, tiff, heic | txt | Tesseract.js | Browser | Cached engine | Yes |
| Make scanned PDF searchable | pdf | pdf | Tesseract.js | Browser | Cached engine | Yes |
| Scanned PDF to text | pdf | txt | Tesseract.js | Browser | Cached engine | Yes |

## Audio

| Tool | Input | Output | Engine | Standard Vercel | Offline | Fixture |
| --- | --- | --- | --- | --- | --- | --- |
| WAV to MP3 | wav | mp3 | FFmpeg | Requires processor | No | Yes |
| MP3 to WAV | mp3 | wav | FFmpeg | Requires processor | No | Yes |
| Audio to AAC | mp3, wav, aac, m4a, ogg, opus, flac | aac | ffmpeg | Requires processor | No | Yes |
| Audio to M4A | mp3, wav, aac, m4a, ogg, opus, flac | m4a | ffmpeg | Requires processor | No | Yes |
| Audio to OGG | mp3, wav, aac, m4a, ogg, opus, flac | ogg | ffmpeg | Requires processor | No | Yes |
| Audio to OPUS | mp3, wav, aac, m4a, ogg, opus, flac | opus | ffmpeg | Requires processor | No | Yes |
| Audio to FLAC | mp3, wav, aac, m4a, ogg, opus, flac | flac | ffmpeg | Requires processor | No | Yes |
| Audio to MP3 | aac, m4a, ogg, opus, flac | mp3 | ffmpeg | Requires processor | No | Yes |
| Audio to WAV | aac, m4a, ogg, opus, flac | wav | ffmpeg | Requires processor | No | Yes |
| Compress audio | mp3, wav, aac, m4a, ogg, opus, flac | mp3 | ffmpeg | Requires processor | No | Yes |
| Merge audio | mp3, wav, aac, m4a, ogg, opus, flac | wav | ffmpeg | Requires processor | No | Yes |
| Split audio | mp3, wav, aac, m4a, ogg, opus, flac | zip | ffmpeg | Requires processor | No | Yes |
| Trim audio | mp3, wav, aac, m4a, ogg, opus, flac | wav | ffmpeg | Requires processor | No | Yes |
| Change audio channels | mp3, wav, aac, m4a, ogg, opus, flac | wav | ffmpeg | Requires processor | No | Yes |
| Change audio sample rate | mp3, wav, aac, m4a, ogg, opus, flac | wav | ffmpeg | Requires processor | No | Yes |
| Change audio bitrate | mp3, wav, aac, m4a, ogg, opus, flac | mp3 | ffmpeg | Requires processor | No | Yes |
| Adjust audio volume | mp3, wav, aac, m4a, ogg, opus, flac | wav | ffmpeg | Requires processor | No | Yes |
| Normalize audio | mp3, wav, aac, m4a, ogg, opus, flac | wav | ffmpeg | Requires processor | No | Yes |
| Remove audio metadata | mp3, wav, aac, m4a, ogg, opus, flac | wav | ffmpeg | Requires processor | No | Yes |

## Video

| Tool | Input | Output | Engine | Standard Vercel | Offline | Fixture |
| --- | --- | --- | --- | --- | --- | --- |
| Video to MP4 | mp4, mov, mkv, avi, webm | mp4 | ffmpeg | Requires processor | No | Yes |
| Video to MOV | mp4, mov, mkv, avi, webm | mov | ffmpeg | Requires processor | No | Yes |
| Video to MKV | mp4, mov, mkv, avi, webm | mkv | ffmpeg | Requires processor | No | Yes |
| Video to AVI | mp4, mov, mkv, avi, webm | avi | ffmpeg | Requires processor | No | Yes |
| Video to WEBM | mp4, mov, mkv, avi, webm | webm | ffmpeg | Requires processor | No | Yes |
| Compress video | mp4, mov, mkv, avi, webm | mp4 | ffmpeg | Requires processor | No | Yes |
| Merge video clips | mp4, mov, mkv, avi, webm | mp4 | ffmpeg | Requires processor | No | Yes |
| Trim video | mp4, mov, mkv, avi, webm | mp4 | ffmpeg | Requires processor | No | Yes |
| Change video resolution | mp4, mov, mkv, avi, webm | mp4 | ffmpeg | Requires processor | No | Yes |
| Change video frame rate | mp4, mov, mkv, avi, webm | mp4 | ffmpeg | Requires processor | No | Yes |
| Change video bitrate | mp4, mov, mkv, avi, webm | mp4 | ffmpeg | Requires processor | No | Yes |
| Remove video audio | mp4, mov, mkv, avi, webm | mp4 | ffmpeg | Requires processor | No | Yes |
| Video to GIF | mp4, mov, mkv, avi, webm | gif | ffmpeg | Requires processor | No | Yes |
| Extract video frame | mp4, mov, mkv, avi, webm | png | ffmpeg | Requires processor | No | Yes |
| Generate video thumbnail | mp4, mov, mkv, avi, webm | jpg | ffmpeg | Requires processor | No | Yes |
| Crop video | mp4, mov, mkv, avi, webm | mp4 | ffmpeg | Requires processor | No | Yes |
| Rotate video | mp4, mov, mkv, avi, webm | mp4 | ffmpeg | Requires processor | No | Yes |
| Change video playback speed | mp4, mov, mkv, avi, webm | mp4 | ffmpeg | Requires processor | No | Yes |
| Remove video metadata | mp4, mov, mkv, avi, webm | mp4 | ffmpeg | Requires processor | No | Yes |
| Extract audio from video | mp4, mov, mkv, avi, webm | mp3 | ffmpeg | Requires processor | No | Yes |

## Archives

| Tool | Input | Output | Engine | Standard Vercel | Offline | Fixture |
| --- | --- | --- | --- | --- | --- | --- |
| Create ZIP | Any file | zip | fflate | Browser | Cached app | Yes |
| Extract ZIP | zip | Original or detected type | fflate | Browser | Cached app | Yes |
| Inspect archive contents | zip, tar | json | fflate | Browser | Cached app | Yes |
| Compress with GZIP | Any file | gz | fflate | Browser | Cached app | Yes |
| Decompress GZIP | gz | Original or detected type | fflate | Browser | Cached app | Yes |
| Create TAR | Any file | tar | fflate | Browser | Cached app | Yes |
| Extract TAR | tar | Original or detected type | fflate | Browser | Cached app | Yes |
| Extract 7Z archive | 7z | zip | 7zip | Requires processor | No | Yes |
| Extract RAR archive | rar | zip | 7zip | Requires processor | No | Yes |
| Inspect RAR or 7Z archive | rar, 7z | json | 7zip | Requires processor | No | Yes |

## Utilities

| Tool | Input | Output | Engine | Standard Vercel | Offline | Fixture |
| --- | --- | --- | --- | --- | --- | --- |
| Batch rename files | Any file | zip | Web Crypto / Blob | Browser | Cached app | Yes |
| Find duplicate files | Any file | json | Web Crypto / Blob | Browser | Cached app | Yes |
| Inspect file types and sizes | Any file | json | Web Crypto / Blob | Browser | Cached app | Yes |
| SHA-512 checksum | Any file | txt | Web Crypto / Blob | Browser | Cached app | Yes |
| Verify file integrity | Any file | txt | Web Crypto / Blob | Browser | Cached app | Yes |
| SHA-256 checksum | Any file | txt | Web Crypto | Browser | Cached app | Yes |

## Limits and fidelity

- Browser conversions allow up to 24 inputs, 48 MB per file and 96 MB per batch unless a tool has a lower limit. Single PDF inputs are limited to 300 pages. Raster exports cap page count and pixel area. OCR accepts up to 12 PDF pages per run and recreates searchable pages as raster images with recognized text.
- Text-to-PDF uses built-in PDF fonts with Western European coverage. Use DOCX output for unsupported alphabets. Markdown and HTML PDF export are text-first. DOCX/PPTX extraction reads supported OOXML content rather than recreating formatting. PDF table extraction uses manually specified column boundaries and needs a text layer.
- The PDF organizer can select, duplicate, remove, reorder and rotate pages before export. Import pages from multiple PDFs using the range-based combine operation. Crop boxes and page-size changes do not redact content. AcroForm flattening retains vector content. The separate page-appearance operation rasterizes the visible page and removes interactive elements.
- Image tools export still frames unless an operation explicitly creates or extracts GIF frames. SVG rasterization accepts a limited set of geometry and text elements and rejects active or external resources. Canvas conversion omits image source metadata. Image codecs and preview support vary by browser.
- Spreadsheet export uses values. Charts, layout, and formulas as formulas are omitted in CSV and JSON. Excel exports guard formula-like delimited cells. Worksheet and row limits apply.
- ZIP and USTAR extraction limit entry count and expanded bytes, reject traversal and linked entries, and never execute extracted content. RAR and 7Z depend on the installed archive engine. Some encrypted, linked, or uncommon archive variants remain unsupported.
- The processor accepts uploads up to 20 MB. Media must have a readable duration no longer than three minutes. A video GIF is capped at 15 seconds. Merge accepts at most six files. Native input is temporary and results expire within an hour if automatic cleanup fails.
- Office rendering depends on installed fonts and the capabilities of LibreOffice. The optional pdf2docx build reconstructs editable paragraphs and tables from text-layer PDFs. High-fidelity PDF-to-PowerPoint remains unavailable because it requires a verified reconstruction engine. Local alternatives include text extraction, PDF rasterization, and editable DOCX generation from extracted text.
- Metadata removal is limited to the documented properties and should not be used as redaction. Advanced PDF compression can alter interactive features and may increase size on already optimized files.

See [expansion notes](expansion.md) for the remaining workflow and UX gaps.
