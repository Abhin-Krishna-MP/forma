import { gzipSync, inflateSync, zipSync } from 'fflate';
import type { Input, Output } from './processing';
import type { Settings } from './registry';

const limit = 64 * 1024 ** 2;
const maxEntries = 512;
const decoder = new TextDecoder();
const encoder = new TextEncoder();
export const bytesBlob = (bytes: Uint8Array, type: string) => new Blob([new Uint8Array(bytes).buffer], { type });

export function safeFile(name: string) {
  const cleaned = [...name].map(char => char.charCodeAt(0) < 32 || /[\\/:*?"<>|]/.test(char) ? '_' : char).join('').trim().slice(0, 140);
  return cleaned.replace(/^\.+$/, '') || 'file';
}

type Entry = { path: string; size: number; compressed: number; unpack: () => Uint8Array };
function checkPath(path: string) {
  if (!path || path.length > 512 || /^(?:[a-z]:|[\\/])/i.test(path) || path.split(/[\\/]/).some(segment => segment === '..' || segment.includes('\0'))) throw new Error('Archive contains an unsafe path.');
}
function crc32(data: Uint8Array) {
  let result = -1;
  for (const byte of data) {
    result ^= byte;
    for (let bit = 0; bit < 8; bit++) result = result >>> 1 ^ (result & 1 ? 0xedb88320 : 0);
  }
  return (result ^ -1) >>> 0;
}

export function zipEntries(bytes: Uint8Array): Entry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (offset: number) => view.getUint16(offset, true);
  const u32 = (offset: number) => view.getUint32(offset, true);
  let end = bytes.length - 22;
  const first = Math.max(0, bytes.length - 65_557);
  while (end >= first && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--;
  if (end < first) throw new Error('The ZIP directory is missing or damaged.');
  const count = u16(end + 10);
  if (u16(end + 4) || u16(end + 6) || u16(end + 8) !== count || count > maxEntries) throw new Error('Multi-volume, ZIP64, or oversized ZIP archives are unsupported.');
  let position = u32(end + 16);
  const directoryStart = position;
  if (position + u32(end + 12) !== end) throw new Error('Invalid ZIP directory length.');
  let total = 0;
  const entries: Entry[] = [];
  const names = new Set<string>();
  for (let index = 0; index < count; index++) {
    if (position + 46 > end || u32(position) !== 0x02014b50) throw new Error('Invalid ZIP directory entry.');
    const length = u16(position + 28);
    const next = position + 46 + length + u16(position + 30) + u16(position + 32);
    if (next > end) throw new Error('Truncated ZIP entry.');
    const path = decoder.decode(bytes.subarray(position + 46, position + 46 + length));
    checkPath(path);
    const method = u16(position + 10);
    const size = u32(position + 24);
    const compressed = u32(position + 20);
    const crc = u32(position + 16);
    const local = u32(position + 42);
    const type = (u32(position + 38) >>> 16) & 0xf000;
    if (u16(position + 8) & 1 || ![0, 8].includes(method) || type === 0xa000) throw new Error('Encrypted, linked, or unsupported ZIP entries cannot be opened.');
    if (local + 30 > directoryStart || u32(local) !== 0x04034b50) throw new Error('Invalid ZIP local header.');
    const start = local + 30 + u16(local + 26) + u16(local + 28);
    if (start + compressed > directoryStart || names.has(path)) throw new Error('Invalid or duplicate ZIP entry.');
    names.add(path);
    total += size;
    if (total > limit) throw new Error('Archive expands beyond the 64 MB limit.');
    if (!path.endsWith('/')) entries.push({ path, size, compressed, unpack: () => {
      const raw = bytes.subarray(start, start + compressed);
      const contents = method ? inflateSync(raw, { out: new Uint8Array(size) }) : raw;
      if (contents.length !== size || crc32(contents) !== crc) throw new Error(`Corrupt or oversized entry: ${path}`);
      return contents;
    } });
    position = next;
  }
  if (position !== end) throw new Error('Invalid trailing ZIP directory data.');
  return entries;
}

export function zipOutput(name: string, entries: Iterable<readonly [string, Uint8Array]>): Output {
  const files: Record<string, Uint8Array> = Object.create(null);
  let total = 0;
  for (const [label, contents] of entries) {
    total += contents.length;
    if (total > limit) throw new Error('The generated ZIP exceeds the 64 MB input limit.');
    const original = safeFile(label);
    let candidate = original;
    let index = 2;
    while (Object.hasOwn(files, candidate)) candidate = `${index++}-${original}`;
    files[candidate] = contents;
  }
  if (!Object.keys(files).length) throw new Error('No matching files were found.');
  return { name, blob: bytesBlob(zipSync(files), 'application/zip') };
}

function tarEntries(bytes: Uint8Array) {
  const files: Entry[] = [];
  const read = (start: number, length: number) => decoder.decode(bytes.subarray(start, start + length)).split('\0')[0];
  for (let offset = 0; offset + 512 <= bytes.length;) {
    if (bytes.subarray(offset, offset + 512).every(value => value === 0)) return files;
    if (read(offset + 257, 6).trim() !== 'ustar' || files.length >= maxEntries) throw new Error('Only bounded USTAR archives are supported.');
    const prefix = read(offset + 345, 155);
    const path = (prefix ? prefix + '/' : '') + read(offset, 100);
    checkPath(path);
    const field = read(offset + 124, 12).trim();
    const recorded = Number.parseInt(read(offset + 148, 8).trim(), 8);
    const checksum = bytes.subarray(offset, offset + 512).reduce((sum, value, i) => sum + (i >= 148 && i < 156 ? 32 : value), 0);
    if (!/^[0-7]+$/.test(field) || recorded !== checksum) throw new Error('Invalid TAR header checksum or size.');
    const size = Number.parseInt(field, 8);
    const start = offset + 512;
    const end = start + size;
    const type = bytes[offset + 156];
    if (size > limit || end > bytes.length || ![0, 48, 53].includes(type)) throw new Error('Unsupported or damaged TAR entry.');
    if (type !== 53) files.push({ path, size, compressed: size, unpack: () => bytes.subarray(start, end) });
    offset = start + Math.ceil(size / 512) * 512;
  }
  throw new Error('The TAR archive is truncated.');
}

async function createTar(inputs: Input[]) {
  const entries: Uint8Array[] = [];
  let size = 0;
  const seen = new Set<string>();
  for (const { file } of inputs) {
    const label = safeFile(file.name);
    if (encoder.encode(label).length > 100 || seen.has(label)) throw new Error('Use unique TAR filenames of at most 100 UTF-8 bytes.');
    seen.add(label);
    const contents = new Uint8Array(await file.arrayBuffer());
    const block = new Uint8Array(512 + Math.ceil(contents.length / 512) * 512);
    const write = (text: string, offset: number) => block.set(encoder.encode(text), offset);
    write(label, 0); write('0000644', 100); write('0000000',108); write('0000000',116);
    write(contents.length.toString(8).padStart(11, '0'), 124);
    write('00000000000', 136); write('        ', 148); write('0', 156); write('ustar\0' + '00', 257);
    const checksum = block.subarray(0, 512).reduce((sum, value) => sum + value, 0);
    write(checksum.toString(8).padStart(6, '0') + '\0 ', 148);
    block.set(contents, 512);
    size += block.length;
    if (size > limit) throw new Error('TAR creation supports up to 64 MB.');
    entries.push(block);
  }
  const result = new Uint8Array(size + 1024);
  let offset = 0;
  for (const entry of entries) { result.set(entry, offset); offset += entry.length; }
  return result;
}

export async function archiveOperation(id: string, inputs: Input[], settings: Settings, name: string): Promise<Output[]> {
  if (id === 'archive-tar') return [{ name, blob: bytesBlob(await createTar(inputs), 'application/x-tar') }];
  const file = inputs[0].file;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (id === 'archive-gzip') return [{ name, blob: bytesBlob(gzipSync(bytes), 'application/gzip') }];
  if (id === 'archive-gunzip') {
    const chunks: ArrayBuffer[] = [];
    let total = 0;
    const stream = file.stream().pipeThrough(new DecompressionStream('gzip'));
    const reader = stream.getReader();
    try {
      while (true) {
        const {value,done} = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > limit) {
          await reader.cancel();
          throw new Error('GZIP expands beyond the 64 MB limit.');
        }
        chunks.push(new Uint8Array(value).buffer);
      }
    } finally {
      reader.releaseLock();
    }
    return [{ name: safeFile(file.name.replace(/\.(gz|gzip)$/i, '')), blob: new Blob(chunks) }];
  }
  const entries = inputs[0].format === 'tar' ? tarEntries(bytes) : zipEntries(bytes);
  if (id === 'archive-list') return [{ name, blob: new Blob([JSON.stringify(entries.map(({path,size,compressed}) => ({path,size,compressed})), null, 2)], {type:'application/json'}) }];
  const spec = settings.selection?.trim();
  const parsed: unknown = spec?.startsWith('[') ? JSON.parse(spec) : spec?.split(',').map(value=>value.trim()).filter(Boolean);
  if (parsed !== undefined && (!Array.isArray(parsed) || parsed.some(value=>typeof value!=='string'))) throw new Error('Enter valid archive paths.');
  const selected = parsed as string[] | undefined;
  const matches = selected?.length ? entries.filter(entry => selected.includes(entry.path)) : entries;
  if (!matches.length || matches.length > 128) throw new Error('Select between one and 128 archive entries.');
  const names = new Set<string>();
  return matches.map(entry => {
    const label = safeFile(entry.path.split(/[\\/]/).pop() ?? '');
    let filename = label;
    let index = 2;
    while (names.has(filename)) filename = `${index++}-${label}`;
    names.add(filename);
    return { name: filename, blob: bytesBlob(entry.unpack(), 'application/octet-stream') };
  });
}
