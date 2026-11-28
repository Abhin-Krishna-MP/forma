import type { Category, Format, Operation, Setting } from './registry';

type Options = Pick<Operation, 'batch' | 'multipleOutputs' | 'defaults' | 'warning' | 'execution' | 'keywords'>;
function define(category: Category, engine: string) {
  return (id: string, title: string, description: string, accepts: Operation['accepts'], output: Format, settings: Setting[] = [], options: Options = {}): Operation => ({ id, title, description, category, accepts, output, engine, settings, ...options });
}
const pdf = define('PDF', 'pdf-lib');
const img = define('Images', 'Canvas');
const docs = define('Documents', 'OOXML / Markdown');
const table = define('Spreadsheets', 'Workbook and CSV parsers');
const txt = define('Text & data', 'Text codecs and structured data parsers');
const arc = define('Archives', 'fflate');
const util = define('Utilities', 'Web Crypto / Blob');
const ppt = define('Presentations', 'OOXML');
const ocr = define('OCR & scanning', 'Tesseract.js');
const images: Format[] = ['png', 'jpg', 'webp', 'gif', 'bmp', 'avif', 'tiff', 'heic'];
const text: Format[] = ['txt', 'md', 'json', 'xml', 'yaml', 'html', 'csv', 'tsv'];
const tables: Format[] = ['csv', 'tsv', 'xlsx', 'json'];
const valueWarning = { warning: 'Exports cell values. Formatting, charts and formulas are omitted.' };
const approximate = { warning: 'Exports a text-first layout. Original styling, links, and external images are omitted.' };

export const expandedOperations: Operation[] = [
  { ...pdf('pdf-webp', 'PDF to WebP', 'Render selected pages as WebP.', ['pdf'], 'webp', ['pages', 'zoom'], {multipleOutputs: true}), engine: 'PDF.js' },
  { ...pdf('pdf-excel','Extract PDF tables to Excel','Group positioned text into table columns using X-coordinate boundaries.',['pdf'],'xlsx',['pages','selection'],{warning:'Text-layer PDFs only. Check the extracted rows against the original layout.'}), engine:'PDF.js + XLSX' },
  pdf('pdf-image-mark','Add PDF image watermark','Overlay one transparent PNG or JPEG on selected PDF pages.',['pdf','png','jpg'],'pdf',['pages','quality'],{batch:true,defaults:{quality:30}}),
  pdf('pdf-watermark', 'Add PDF text watermark', 'Overlay a translucent text watermark.', ['pdf'], 'pdf', ['text', 'pages', 'quality'], {defaults:{quality:24}}),
  pdf('pdf-number', 'Add PDF page numbers', 'Number pages in the footer.', ['pdf'], 'pdf', ['pages']),
  pdf('pdf-header', 'Add PDF header and footer', 'Place text above and below the contents.', ['pdf'], 'pdf', ['text', 'replacement', 'pages']),
  pdf('pdf-crop', 'Crop PDF pages', 'Trim margins by a number of PDF points per edge.', ['pdf'], 'pdf', ['width', 'pages']),
  pdf('pdf-size','Change PDF page dimensions','Set a new page width and height without scaling contents.',['pdf'],'pdf',['width','height','pages'],{warning:'Content outside the new page boundaries can be clipped.'}),
  pdf('pdf-blank', 'Add blank PDF pages', 'Append A4 blank pages.', ['pdf'], 'pdf', ['count']),
  pdf('pdf-reverse', 'Reverse PDF page order', 'Move the last page to the front.', ['pdf'], 'pdf'),
  pdf('pdf-combine', 'Combine selected pages from PDFs', 'Set ranges in file order, for example 1:1-2; 2:3.', ['pdf'], 'pdf', ['selection'], { batch: true }),
  pdf('pdf-group', 'Split PDF into page groups', 'Download fixed-size groups as separate PDFs.', ['pdf'], 'pdf', ['count'], { multipleOutputs: true }),
  pdf('pdf-metadata', 'Inspect PDF metadata', 'Report standard document properties.', ['pdf'], 'json'),
  pdf('pdf-strip', 'Remove PDF metadata', 'Remove document information and catalog-level XMP metadata.', ['pdf'], 'pdf', [], {warning: 'This removes standard document metadata. It is not a redaction or sanitization tool.'}),
  pdf('pdf-fill', 'Fill PDF forms', 'Enter a JSON object mapping field names to values.', ['pdf'], 'pdf', ['text']),
  pdf('pdf-fields', 'List PDF form fields', 'Report supported AcroForm field names and types.', ['pdf'], 'json'),
  pdf('pdf-flatten', 'Flatten PDF forms', 'Render existing form field appearances into the pages.', ['pdf'], 'pdf', [], {warning: 'Applies to AcroForm fields. Other annotations remain interactive.'}),
  { ...pdf('pdf-raster-flatten','Flatten PDF page appearances','Render PDF pages and visible annotations into a static PDF.', ['pdf'],'pdf',['pages','zoom'],{warning:'Recreates up to 36 selected pages as images. Text selection, links, vectors, and interactive annotations are removed.'}), engine:'PDF.js + pdf-lib' },
  pdf('pdf-pack', 'Compact PDF structure', 'Rewrite PDF objects using object streams.', ['pdf'], 'pdf', [], {warning: 'Only rewrites structure. Existing image quality is unchanged and the output can be larger.'}),
  pdf('text-pdf', 'Text to PDF', 'Lay out plain text on printable pages.', ['txt'], 'pdf', [], approximate),
  pdf('markdown-pdf', 'Markdown to PDF', 'Lay out Markdown content as printable text.', ['md'], 'pdf', [], approximate),
  pdf('html-pdf', 'HTML to PDF', 'Lay out visible HTML text as printable pages.', ['html'], 'pdf', [], approximate),

  img('image-compress', 'Compress image', 'Encode using adjustable JPEG quality with a size comparison.', images, 'jpg', ['quality', 'width', 'background']),
  img('image-resize','Resize image','Set width or height, with optional aspect ratio preservation.',images,'png',['width','height','mode']),
  img('image-inspect','Inspect image properties','Report decodable image dimensions, detected format and file size.',images,'json'),
  img('image-crop', 'Crop image', 'Select a rectangle using pixel coordinates.', images, 'png', ['selection']),
  img('image-svg-png','SVG to PNG','Rasterize SVG shapes, text and local gradients.',['svg'],'png',['width'],{warning:'Externally referenced images, scripts, filters, and unsupported SVG elements are rejected.'}),
  img('image-rotate', 'Rotate image', 'Rotate by a quarter turn, half turn, or three quarter turns.', images, 'png', ['rotation'], {defaults:{rotation:90}}),
  img('image-flip', 'Flip image', 'Mirror horizontally or vertically.', images, 'png', ['mode']),
  img('image-background', 'Change image background', 'Fill transparent pixels with a chosen color.', images, 'png', ['background'], {defaults:{background:'#ffffff'}}),
  img('image-contact', 'Create contact sheet', 'Arrange uploaded images in a thumbnail grid.', images, 'png', ['count'], {batch:true}),
  img('image-ico', 'Generate favicon', 'Package a 32-pixel PNG in an ICO container.', images, 'ico'),
  img('image-avif', 'Image to AVIF', 'Encode a still image as AVIF with adjustable quality.', images, 'avif', ['quality','width']),
  img('image-tiff', 'Image to TIFF', 'Export a still image as an uncompressed TIFF.', images, 'tiff', ['width']),
  img('image-bmp', 'Image to BMP', 'Export a 24-bit Windows bitmap.', images, 'bmp', ['background']),
  img('image-gif', 'Create animated GIF', 'Turn images into looping animation frames.', images, 'gif', ['count'], {batch:true}),
  img('image-frames', 'Extract GIF frames', 'Export composited GIF frames as PNG images.', ['gif'], 'png', ['pages'], {multipleOutputs:true}),

  docs('document-txt', 'Word to text', 'Extract editable text from DOCX paragraphs.', ['docx'], 'txt', [], approximate),
  docs('document-docx', 'Text to Word', 'Create a DOCX with editable paragraphs.', ['txt'], 'docx'),
  docs('document-md-docx', 'Markdown to Word', 'Create editable DOCX text from Markdown.', ['md'], 'docx', [], approximate),
  docs('document-md-html', 'Markdown to HTML', 'Generate sanitized HTML markup.', ['md'], 'html'),
  docs('document-images', 'Extract Word images', 'Save embedded raster images in a ZIP archive.', ['docx'], 'zip'),
  docs('document-metadata', 'Inspect Office metadata', 'Read core Office document properties.', ['docx','pptx','xlsx'], 'json'),
  docs('document-strip', 'Remove Office metadata', 'Clear core and custom property parts in supported Office files.', ['docx','pptx','xlsx'], 'file', [], {warning:'Does not remove tracked changes, comments, or identifying content.'}),
  ppt('slides-text', 'Extract presentation text', 'Read editable text from PPTX slides.', ['pptx'], 'txt', ['pages']),
  ppt('slides-images', 'Extract presentation images', 'Save embedded raster images in a ZIP archive.', ['pptx'], 'zip'),

  table('table-dedupe', 'Remove duplicate spreadsheet rows', 'Keep the first occurrence of each row.', tables, 'xlsx', ['sheet'], valueWarning),
  table('table-combine', 'Combine spreadsheets', 'Append rows from sheets with matching headers.', tables, 'xlsx', ['sheet'], {...valueWarning,batch:true}),
  table('table-sheet', 'Extract worksheet', 'Save one worksheet as a standalone workbook.', ['xlsx'], 'xlsx', ['sheet'], valueWarning),
  table('table-all-csv', 'Export all worksheets to CSV', 'Download one CSV per worksheet in a ZIP.', ['xlsx'], 'zip', [], valueWarning),
  table('table-clean', 'Remove empty rows and columns', 'Trim rows and columns without values.', tables, 'xlsx', ['sheet'], valueWarning),
  table('table-transpose', 'Transpose table', 'Swap rows and columns.', tables, 'xlsx', ['sheet'], valueWarning),
  table('table-columns', 'Select spreadsheet columns', 'Keep and order columns by name, separated by commas.', tables, 'xlsx', ['sheet','selection'], valueWarning),
  table('table-rename','Rename spreadsheet columns','Replace headers using a JSON map from old names to new names.',tables,'xlsx',['sheet','text'],valueWarning),
  table('table-range','Export spreadsheet range','Export a rectangular range such as A1:D20.',tables,'xlsx',['sheet','selection'],valueWarning),
  table('table-sort', 'Sort spreadsheet rows', 'Sort rows by a named column, with the header preserved.', tables, 'xlsx', ['sheet','selection'], valueWarning),
  table('table-xml', 'Map XML records to CSV', 'Set a dot-separated record path and comma-separated fields.', ['xml'], 'csv', ['selection','text']),

  txt('text-xml', 'Format XML', 'Validate and indent XML markup.', ['xml'], 'xml'),
  txt('text-xml-min', 'Minify XML', 'Remove formatting whitespace between elements.', ['xml'], 'xml', [], {warning:'Use for element-only data. Whitespace can be meaningful in mixed-content XML.'}),
  txt('text-validate', 'Validate structured data', 'Check JSON, XML, or YAML and produce a validation report.', ['json','xml','yaml'], 'txt'),
  txt('text-json-yaml', 'JSON to YAML', 'Serialize JSON values to YAML.', ['json'], 'yaml'),
  txt('text-yaml-json', 'YAML to JSON', 'Serialize YAML values to JSON with bounded alias expansion.', ['yaml'], 'json'),
  txt('text-yaml', 'Format YAML', 'Parse and format YAML data.', ['yaml'], 'yaml'),
  txt('text-xml-json', 'XML to JSON', 'Map XML elements and attributes to JSON.', ['xml'], 'json'),
  txt('text-json-xml', 'JSON to XML', 'Encode JSON values under a named root element.', ['json'], 'xml'),
  txt('text-html-md', 'HTML to Markdown', 'Convert sanitized markup to Markdown.', ['html'], 'md'),
  txt('text-markdown','Text to Markdown','Escape Markdown syntax so the plain text is preserved.',['txt'],'md'),
  txt('text-encoding', 'Convert character encoding', 'Decode a selected source encoding and export UTF-8 text.', 'any', 'txt', ['mode']),
  txt('text-base64', 'Encode Base64', 'Encode file bytes as Base64 text.', 'any', 'txt'),
  txt('text-unbase64', 'Decode Base64', 'Decode Base64 into a binary file.', ['txt'], 'file'),
  txt('text-url', 'URL encode text', 'Percent-encode text for use as a URL component.', text, 'txt'),
  txt('text-unurl', 'URL decode text', 'Decode percent escapes in a URL component.', text, 'txt'),
  txt('text-case', 'Change text case', 'Convert text to uppercase or lowercase.', text, 'txt', ['mode']),
  txt('text-whitespace', 'Normalize whitespace', 'Trim and collapse whitespace within each line.', text, 'txt'),
  txt('text-nonempty', 'Remove empty lines', 'Drop blank and whitespace-only lines.', text, 'txt'),
  txt('text-reverse', 'Reverse line order', 'Reverse text lines.', text, 'txt'),
  txt('text-replace', 'Find and replace text', 'Replace all literal matches in the text.', text, 'txt', ['text','replacement']),
  txt('text-count', 'Count words, characters and lines', 'Count Unicode words, code points, and lines.', text, 'txt'),
  txt('text-compare', 'Compare two text files', 'Report differing lines at matching positions.', text, 'txt', [], {batch:true}),

  arc('archive-unzip', 'Extract ZIP', 'Extract bounded entries, optionally by exact path.', ['zip'], 'file', ['selection'], {multipleOutputs:true}),
  arc('archive-list', 'Inspect archive contents', 'Report the paths and sizes recorded in a ZIP or TAR.', ['zip','tar'], 'json'),
  arc('archive-gzip', 'Compress with GZIP', 'Compress one file as a GZIP stream.', 'any', 'gz'),
  arc('archive-gunzip', 'Decompress GZIP', 'Recover the original bytes from a GZIP stream.', ['gz'], 'file'),
  arc('archive-tar', 'Create TAR', 'Pack files into a portable USTAR archive.', 'any', 'tar', [], {batch:true}),
  arc('archive-untar', 'Extract TAR', 'Extract regular files from USTAR archives.', ['tar'], 'file', ['selection'], {multipleOutputs:true}),

  util('utility-rename', 'Batch rename files', 'Find and replace in names, or add a numbered prefix.', 'any', 'zip', ['text','replacement','mode'], {batch:true}),
  util('utility-dupes', 'Find duplicate files', 'Group byte-identical files by size and SHA-256.', 'any', 'json', [], {batch:true}),
  util('utility-info', 'Inspect file types and sizes', 'Report detected formats, relative sizes and totals.', 'any', 'json', [], {batch:true}),
  util('utility-sha512', 'SHA-512 checksum', 'Generate a SHA-512 digest for any file.', 'any', 'txt'),
  util('utility-verify', 'Verify file integrity', 'Match the file against a SHA-256 or SHA-512 checksum.', 'any', 'txt', ['text']),
  ocr('ocr-image', 'Image to text with OCR', 'Recognize English or Malayalam text in an image.', images, 'txt', ['mode','rotation','grayscale','contrast'], {warning:'Downloads the selected language model. Recognition accuracy depends on the image.'}),
  ocr('ocr-searchable', 'Make scanned PDF searchable', 'Rasterize selected pages and add a recognized text layer.', ['pdf'], 'pdf', ['mode','pages','rotation','grayscale','contrast'], {warning:'Recreates selected pages as images with a text layer. Existing links and original vector content are omitted. Limit 12 pages.'}),
  ocr('ocr-pdf', 'Scanned PDF to text', 'Recognize text on selected scanned PDF pages.', ['pdf'], 'txt', ['mode','pages','rotation','grayscale','contrast'], {warning:'Downloads the selected language model. Limit each request to 12 pages.'}),
];
