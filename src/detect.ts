import { maxFileSize, type Format } from './registry.ts';

const decoder = new TextDecoder();
const starts = (bytes: Uint8Array, signature: number[]) => signature.every((value, index) => bytes[index] === value);

export function detectFormat(bytes: Uint8Array, name: string): Format {
  const header = String.fromCharCode(...bytes.subarray(0, 24));
  if (header.startsWith('%PDF-')) return 'pdf';
  if (starts(bytes, [137, 80, 78, 71, 13, 10, 26, 10])) return 'png';
  if (starts(bytes, [255, 216, 255])) return 'jpg';
  if (header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP') return 'webp';
  const extension = name.split('.').pop()?.toLowerCase();
  if (header.startsWith('RIFF') && header.slice(8, 12) === 'AVI ') return 'avi';
  if (header.startsWith('fLaC')) return 'flac';
  if (header.startsWith('OggS')) return extension === 'opus' ? 'opus' : 'ogg';
  if (starts(bytes,[0x1a,0x45,0xdf,0xa3])) return extension === 'webm' ? 'webm' : 'mkv';
  if (header.startsWith('{\\rtf')) return 'rtf';
  if (starts(bytes,[0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]) && (extension === 'doc' || extension === 'xls' || extension === 'ppt')) return extension;
  if (extension === 'aac' && bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0) return 'aac';
  if (header.startsWith('RIFF') && header.slice(8, 12) === 'WAVE') return 'wav';
  if (header.startsWith('ID3') || bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 && (bytes[1] & 0x06) !== 0) return 'mp3';
  if (header.startsWith('GIF87a') || header.startsWith('GIF89a')) return 'gif';
  if (header.slice(4, 12) === 'ftypavif' || header.slice(4, 12) === 'ftypavis') return 'avif';
  if (starts(bytes,[0x37,0x7a,0xbc,0xaf,0x27,0x1c])) return '7z';
  if (starts(bytes,[0x52,0x61,0x72,0x21,0x1a,0x07])) return 'rar';
  if (starts(bytes, [31, 139, 8])) return 'gz';
  if (decoder.decode(bytes.subarray(257, 262)) === 'ustar') return 'tar';
  if (starts(bytes, [73,73,42,0]) || starts(bytes, [77,77,0,42])) return 'tiff';
  if (/^ftyp(?:hei[cxs]|mif1|msf1)/.test(header.slice(4))) return 'heic';
  if (header.slice(4,8) === 'ftyp' || header.slice(4,8) === 'moov' || header.slice(4,8) === 'mdat') {
    return extension === 'm4a' || extension === 'mov' ? extension : 'mp4';
  }
  if (starts(bytes, [0,0,1,0])) return 'ico';
  if (header.startsWith('BM') && extension === 'bmp') return 'bmp';
  if (starts(bytes, [80, 75, 3, 4]) || starts(bytes, [80, 75, 5, 6])) return extension === 'xlsx' || extension === 'docx' || extension === 'pptx' || extension === 'odt' || extension === 'ods' || extension === 'odp' ? extension : 'zip';
  const sample = decoder.decode(bytes);
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/u.test(sample.slice(0, -1))) return 'file';
  if (extension === 'json' || /^\s*(?:\[|\{)/.test(sample) && !extension?.match(/^(txt|md|csv|tsv)$/)) return 'json';
  if (extension === 'yml' || extension === 'yaml') return 'yaml';
  if (extension === 'html' || extension === 'htm') return 'html';
  if (extension === 'svg') return 'svg';
  if (extension === 'xml') return 'xml';
  if (extension === 'csv' || extension === 'tsv' || extension === 'md' || extension === 'txt') return extension;
  return 'file';
}

export async function identify(file: File) {
  if (!file.size) throw new Error(`${file.name} is empty.`);
  if (file.size > maxFileSize) throw new Error(`${file.name} exceeds the 48 MB per-file limit.`);
  return detectFormat(new Uint8Array(await file.slice(0, 65_536).arrayBuffer()), file.name);
}
