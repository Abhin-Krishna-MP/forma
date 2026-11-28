import { nativeProfiles } from './native-profiles.ts';
import { expandedOperations } from './expanded-registry.ts';
export type Format = 'pdf' | 'png' | 'jpg' | 'webp' | 'gif' | 'bmp' | 'avif' | 'csv' | 'tsv' | 'json' | 'xlsx' | 'txt' | 'md' | 'zip' | 'wav' | 'mp3' | 'file' | 'xml' | 'yaml' | 'html' | 'docx' | 'pptx' | 'gz' | 'tar' | 'ico' | 'tiff' | 'heic' | 'aac' | 'm4a' | 'opus' | 'ogg' | 'flac' | 'mp4' | 'mov' | 'mkv' | 'avi' | 'webm' | 'doc' | 'rtf' | 'odt' | 'xls' | 'ods' | 'ppt' | 'odp' | 'svg' | '7z' | 'rar';
export type Category = 'PDF' | 'Images' | 'Spreadsheets' | 'Text & data' | 'Archives' | 'Utilities' | 'Audio' | 'Documents' | 'Presentations' | 'OCR & scanning' | 'Video';
export type Settings = {
  quality?: number;
  width?: number;
  height?: number;
  background?: string;
  pages?: string;
  rotation?: number;
  zoom?: number;
  sheet?: string;
  paper?: 'fit' | 'a4';
  text?: string;
  replacement?: string;
  selection?: string;
  mode?: string;
  count?: number;
  bitrate?: number;
  sampleRate?: number;
  channels?: number;
  start?: number;
  end?: number;
  fps?: number;
  rate?: number;
  password?: string;
  grayscale?: boolean;
  contrast?: number;
};
export type Setting = keyof Settings;
export type Operation = {
  id: string;
  title: string;
  description: string;
  category: Category;
  accepts: readonly Format[] | 'any';
  output: Format;
  engine: string;
  execution?: 'server';
  settings?: readonly Setting[];
  defaults?: Settings;
  batch?: boolean;
  multipleOutputs?: boolean;
  keywords?: string;
  warning?: string;
};

export const categories: Category[] = ['PDF', 'Images', 'Spreadsheets', 'Text & data', 'Documents', 'Presentations', 'OCR & scanning', 'Archives', 'Utilities'];
export const imageFormats: Format[] = ['png', 'jpg', 'webp', 'gif', 'bmp', 'avif', 'tiff', 'heic'];
export const maxFileSize = 48 * 1024 * 1024;
export const maxBatchSize = 96 * 1024 * 1024;
export const maxBatchFiles = 24;
export const formatNames: Record<Format, string> = {
  pdf: 'PDF document', png: 'PNG image', jpg: 'JPEG image', webp: 'WebP image',
  gif: 'GIF image', bmp: 'BMP image', avif: 'AVIF image', csv: 'CSV spreadsheet',
  tsv: 'TSV spreadsheet', json: 'JSON data', xlsx: 'Excel workbook', txt: 'Plain text',
  '7z':'7Z archive', rar:'RAR archive', svg:'SVG drawing', aac:'AAC audio', m4a:'M4A audio', opus:'Opus audio', ogg:'Ogg audio', flac:'FLAC audio',
  mp4:'MP4 video', mov:'QuickTime video', mkv:'Matroska video', avi:'AVI video', webm:'WebM video',
  doc:'Legacy Word document', rtf:'Rich text document', odt:'OpenDocument text',
  xls:'Legacy Excel workbook', ods:'OpenDocument spreadsheet', ppt:'Legacy PowerPoint', odp:'OpenDocument presentation',
  xml: 'XML data', yaml: 'YAML data', html: 'HTML document', docx: 'Word document', pptx: 'PowerPoint presentation', gz: 'GZIP stream', tar: 'TAR archive', ico: 'Windows icon', tiff: 'TIFF image', heic: 'HEIF image',
  md: 'Markdown', zip: 'ZIP archive', wav: 'WAV audio', mp3: 'MP3 audio', file: 'Original file',
};

const imageOptions = { accepts: imageFormats, category: 'Images', engine: 'Canvas', settings: ['quality', 'width', 'background'], defaults: { quality: 88 }, warning: 'Exports a still image. Source metadata is omitted.' } as const;
const pdfExport = { accepts: ['pdf'], category: 'PDF', engine: 'PDF.js', settings: ['pages', 'zoom'], defaults: { zoom: 1.5 }, multipleOutputs: true } as const;
const pdfPages = { accepts: ['pdf'], output: 'pdf', category: 'PDF', engine: 'pdf-lib' } as const;

export const operations: Operation[] = [
  { id: 'image-pdf', title: 'Images to PDF', description: 'Combine images in the order you choose.', category: 'PDF', accepts: imageFormats, output: 'pdf', engine: 'Canvas + pdf-lib', batch: true, settings: ['paper'], keywords: 'join photos pictures print', warning: 'Animated images are exported as stills.' },
  { id: 'merge-pdf', title: 'Merge PDF', description: 'Join PDF documents into one file.', ...pdfPages, batch: true, keywords: 'combine join' },
  { id: 'split-pdf', title: 'Split PDF', description: 'Save selected pages as individual PDFs.', ...pdfPages, settings: ['pages'], multipleOutputs: true },
  { id: 'organize-pdf', title: 'Organize PDF pages', description: 'Select, remove, reorder, duplicate, or rotate pages.', ...pdfPages, settings: ['pages', 'rotation'], keywords: 'extract delete remove pages duplicate rotate' },
  { id: 'pdf-png', title: 'PDF to PNG', description: 'Render selected pages as PNG images.', ...pdfExport, output: 'png', keywords: 'pdf to images' },
  { id: 'pdf-jpg', title: 'PDF to JPG', description: 'Render selected pages as JPEG images.', ...pdfExport, output: 'jpg', keywords: 'pdf to images jpeg' },
  { id: 'pdf-text', title: 'Extract PDF text', description: 'Extract readable text from a PDF.', category: 'PDF', accepts: ['pdf'], output: 'txt', engine: 'PDF.js', settings: ['pages'], warning: 'Scanned pages require OCR. Text reading order may differ from the source.' },
  { id: 'image-webp', title: 'Image to WebP', description: 'Resize or compress images for the web.', ...imageOptions, output: 'webp', keywords: 'shrink optimize picture resize compress' },
  { id: 'image-jpg', title: 'Image to JPG', description: 'Convert, resize, or compress to JPEG.', ...imageOptions, output: 'jpg', keywords: 'jpeg shrink optimize resize compress' },
  { id: 'image-png', title: 'Image to PNG', description: 'Export a PNG with transparency support.', ...imageOptions, settings: ['width'], output: 'png', keywords: 'resize transparent remove ignore EXIF metadata strip metadata' },
  { id: 'table-csv', title: 'Export to CSV', description: 'Export tabular data or an Excel worksheet.', category: 'Spreadsheets', accepts: ['xlsx', 'tsv', 'json'], output: 'csv', engine: 'Papa Parse + read-excel-file', settings: ['sheet'], keywords: 'excel xlsx to csv', warning: 'CSV omits workbook formatting and formulas.' },
  { id: 'table-xlsx', title: 'Export to Excel', description: 'Create an Excel workbook from tabular data.', category: 'Spreadsheets', accepts: ['csv', 'tsv', 'json'], output: 'xlsx', engine: 'Papa Parse + write-excel-file', keywords: 'csv to excel xlsx' },
  { id: 'table-json', title: 'Spreadsheet to JSON', description: 'Use the first row as object keys.', category: 'Spreadsheets', accepts: ['csv', 'tsv', 'xlsx'], output: 'json', engine: 'Papa Parse + read-excel-file', settings: ['sheet'], keywords: 'csv to json excel' },
  { id: 'table-tsv', title: 'Export to TSV', description: 'Save data as tab-separated values.', category: 'Spreadsheets', accepts: ['csv', 'json', 'xlsx'], output: 'tsv', engine: 'Papa Parse + read-excel-file', settings: ['sheet'] },
  { id: 'format-json', title: 'Format JSON', description: 'Validate and indent a JSON document.', category: 'Text & data', accepts: ['json'], output: 'json', engine: 'JSON' },
  { id: 'minify-json', title: 'Minify JSON', description: 'Remove unnecessary whitespace from JSON.', category: 'Text & data', accepts: ['json'], output: 'json', engine: 'JSON' },
  { id: 'unique-lines', title: 'Remove duplicate lines', description: 'Keep the first occurrence of each line.', category: 'Text & data', accepts: ['txt', 'md'], output: 'txt', engine: 'TextDecoder' },
  { id: 'sort-lines', title: 'Sort lines', description: 'Sort text lines by their Unicode values.', category: 'Text & data', accepts: ['txt', 'md'], output: 'txt', engine: 'TextDecoder' },
  { id: 'create-zip', title: 'Create ZIP', description: 'Pack one or more files into a ZIP archive.', category: 'Archives', accepts: 'any', output: 'zip', batch: true, engine: 'fflate', keywords: 'archive zip compress pack' },
  { id: 'wav-mp3', title: 'WAV to MP3', description: 'Encode WAV audio as a 160 kbps MP3.', category: 'Audio', accepts: ['wav'], output: 'mp3', engine: 'FFmpeg', execution: 'server', warning: 'Accepts audio up to three minutes and exports 44.1 kHz stereo.' },
  { id: 'mp3-wav', title: 'MP3 to WAV', description: 'Decode MP3 audio to 16-bit PCM.', category: 'Audio', accepts: ['mp3'], output: 'wav', engine: 'FFmpeg', execution: 'server', warning: 'Accepts audio up to three minutes and exports 44.1 kHz stereo.' },
  ...expandedOperations,
  ...nativeProfiles,
  { id: 'sha256', title: 'SHA-256 checksum', description: 'Generate a SHA-256 digest for any file.', category: 'Utilities', accepts: 'any', output: 'txt', engine: 'Web Crypto', keywords: 'hash integrity checksum' },
];

export const byId = new Map(operations.map(operation => [operation.id, operation]));
export function accepts(operation: Operation, format: Format) {
  return operation.accepts === 'any' || operation.accepts.includes(format);
}
export function formatBytes(bytes: number) {
  return bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}
export function basename(name: string) {
  return name.replace(/\.[^.]+$/, '') || 'output';
}
let webpOutput: boolean | undefined;
export function imageOutputSupported(format: Format) {
  if (format !== 'webp' || typeof document === 'undefined') return true;
  return webpOutput ??= document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp');
}
let serverTools = new Set<string>();
export function setServerTools(ids: string[]) {
  serverTools = new Set(ids);
}
export function toolAvailable(tool: Operation) {
  if (tool.execution === 'server') return serverTools.has(tool.id);
  if (typeof document !== 'undefined') {
    if (tool.category === 'Images' && (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined')) return false;
    if (tool.id === 'archive-gunzip' && typeof DecompressionStream === 'undefined') return false;
    if (tool.category === 'OCR & scanning' && (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined' || typeof OffscreenCanvas === 'undefined')) return false;
    if ((tool.id==='sha256'||tool.id.startsWith('utility-')&&['utility-sha512','utility-verify','utility-dupes'].includes(tool.id)) && !globalThis.crypto?.subtle) return false;
  }
  return imageOutputSupported(tool.output);
}
function matchesTerm(text: string, term: string) {
  if (text.includes(term)) return true;
  if (term.length < 4) return false;
  if (term.endsWith('s') && text.includes(term.slice(0, -1))) return true;
  return text.split(/[^a-z0-9]+/).some(word => {
    if (Math.abs(word.length - term.length) > 1) return false;
    let start = 0;
    while (start < word.length && word[start] === term[start]) start++;
    if (word.length === term.length) return word.slice(start + 1) === term.slice(start + 1);
    return word.length > term.length ? word.slice(start + 1) === term.slice(start) : word.slice(start) === term.slice(start + 1);
  });
}

export function searchTools(query: string, list = operations) {
  const clean = query.toLowerCase().trim().replace(/[^a-z0-9 -]/g, ' ');
  const terms = clean.split(/\s+/).filter(term => term && !['to', 'a', 'the', 'my', 'as', 'make', 'into', 'from'].includes(term));
  if (!terms.length) return list;
  return list.map(tool => {
    const title = tool.title.toLowerCase();
    const text = `${title} ${tool.description} ${tool.keywords ?? ''} ${tool.category} ${tool.output}`.toLowerCase();
    const matches = terms.filter(term => matchesTerm(text, term)).length;
    return { tool, matches, score: terms.filter(term => text.includes(term)).length * 10 + (title.includes(clean) ? 8 : 0) + terms.filter(term => title.includes(term)).length };
  }).filter(item => item.matches === terms.length).sort((a, b) => b.score - a.score).map(item => item.tool);
}
