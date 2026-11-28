import type { Input, Output } from './processing';
import type { Settings } from './registry';
import { safeFile, zipOutput } from './archive';

async function digest(file: File, algorithm: 'SHA-256' | 'SHA-512') {
  return Array.from(new Uint8Array(await crypto.subtle.digest(algorithm, await file.arrayBuffer())), byte => byte.toString(16).padStart(2,'0')).join('');
}

export async function fileUtility(id: string, inputs: Input[], settings: Settings, name: string): Promise<Output> {
  const report = (value: unknown): Output => ({name, blob:new Blob([JSON.stringify(value,null,2)],{type:'application/json'})});
  if (id === 'utility-info') {
    const totalBytes = inputs.reduce((sum,input) => sum + input.file.size, 0);
    return report({totalBytes, files:inputs.map(({file,format}) => ({name:file.name, bytes:file.size, format, reportedMime:file.type || null, lastModified:new Date(file.lastModified).toISOString(), fraction:file.size / totalBytes}))});
  }
  if (id === 'utility-dupes') {
    const groups = new Map<string, string[]>();
    for (const {file} of inputs) {
      const hash = await digest(file, 'SHA-256');
      const key = file.size + ':' + hash;
      groups.set(key, [...(groups.get(key) ?? []),file.name]);
    }
    return report({duplicates:[...groups].filter(([,names]) => names.length > 1).map(([key,files]) => ({sha256:key.split(':')[1],files}))});
  }
  if (id === 'utility-rename') {
    const files: [string, Uint8Array][] = [];
    for (const [index,{file}] of inputs.entries()) {
      const ext = file.name.lastIndexOf('.');
      const stem = ext > 0 ? file.name.slice(0,ext) : file.name;
      const suffix = ext > 0 ? file.name.slice(ext) : '';
      const newName = settings.mode === 'replace'
        ? stem.replaceAll(settings.text || stem, () => settings.replacement ?? '')
        : settings.mode === 'prefix-suffix' ? (settings.text ?? '') + stem + (settings.replacement ?? '')
          : `${settings.text || 'file'}-${String(index+1).padStart(3,'0')}`;
      files.push([safeFile(newName + suffix),new Uint8Array(await file.arrayBuffer())]);
    }
    return zipOutput(name,files);
  }
  const expected = settings.text?.trim().toLowerCase() ?? '';
  if (id === 'utility-verify' && !/^(?:[0-9a-f]{64}|[0-9a-f]{128})$/.test(expected)) throw new Error('Enter a hexadecimal SHA-256 or SHA-512 checksum.');
  const hash = await digest(inputs[0].file, id === 'utility-sha512' || expected.length === 128 ? 'SHA-512' : 'SHA-256');
  return {name,blob:new Blob([id === 'utility-verify' ? `${hash === expected ? 'Checksum matches' : 'Checksum differs'}\nActual: ${hash}\nExpected: ${expected}\n` : hash + '\n'],{type:'text/plain'})};
}
