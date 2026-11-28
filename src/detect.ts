import { maxFileSize, type Format } from './registry';

const decoder = new TextDecoder();
const starts = (bytes: Uint8Array, signature: number[]) => signature.every((value, index) => bytes[index] === value);

export function detectFormat(bytes: Uint8Array, name: string): Format {
  const header = decoder.decode(bytes.subarray(0, 24));
  if (header.startsWith('%PDF-')) return 'pdf';
  if (starts(bytes, [137, 80, 78, 71, 13, 10, 26, 10])) return 'png';
  if (starts(bytes, [255, 216, 255])) return 'jpg';
  if (header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP') return 'webp';
  if (header.startsWith('RIFF') && header.slice(8, 12) === 'WAVE') return 'wav';
  if (header.startsWith('ID3') || bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 && (bytes[1] & 0x06) !== 0) return 'mp3';
  if (header.startsWith('GIF87a') || header.startsWith('GIF89a')) return 'gif';
  if (header.slice(4, 12) === 'ftypavif' || header.slice(4, 12) === 'ftypavis') return 'avif';
  const extension = name.split('.').pop()?.toLowerCase();
  if (header.startsWith('BM') && extension === 'bmp') return 'bmp';
  if (starts(bytes, [80, 75, 3, 4]) || starts(bytes, [80, 75, 5, 6])) return extension === 'xlsx' ? 'xlsx' : 'zip';
  const sample = decoder.decode(bytes);
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/u.test(sample.slice(0, -1))) return 'file';
  if (extension === 'json' || /^\s*(?:\[|\{)/.test(sample) && !extension?.match(/^(txt|md|csv|tsv)$/)) return 'json';
  if (extension === 'csv' || extension === 'tsv' || extension === 'md' || extension === 'txt') return extension;
  return 'file';
}

export async function identify(file: File) {
  if (!file.size) throw new Error(`${file.name} is empty.`);
  if (file.size > maxFileSize) throw new Error(`${file.name} exceeds the 48 MB per-file limit.`);
  return detectFormat(new Uint8Array(await file.slice(0, 65_536).arrayBuffer()), file.name);
}
