import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
export const audioLimit = 20 * 1024 * 1024;
export const audioOperations = {
  'wav-mp3': { input: 'wav', output: 'mp3', mime: 'audio/mpeg', codec: 'libmp3lame' },
  'mp3-wav': { input: 'mp3', output: 'wav', mime: 'audio/wav', codec: 'pcm_s16le' },
} as const;
export type AudioOperation = keyof typeof audioOperations;

export function isAudioOperation(value: string): value is AudioOperation {
  return Object.hasOwn(audioOperations, value);
}

export function matchesAudio(bytes: Buffer, operation: AudioOperation) {
  if (operation === 'wav-mp3') return bytes.length >= 44 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE';
  return bytes.length >= 10 && (bytes.toString('ascii', 0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 && (bytes[1] & 0x06) !== 0));
}

export async function codecsAvailable() {
  try {
    await exec('ffprobe',['-version'],{timeout:3000});
    const { stdout } = await exec('ffmpeg', ['-hide_banner', '-encoders'], { timeout: 3000 });
    return (Object.keys(audioOperations) as AudioOperation[]).filter(operation => stdout.includes(audioOperations[operation].codec));
  } catch {
    return [];
  }
}

export async function processAudio(input: Buffer, operation: AudioOperation, signal: AbortSignal) {
  const directory = await mkdtemp(join(tmpdir(), 'forma-audio-'));
  try {
    const { input: inputFormat, output, codec } = audioOperations[operation];
    const inputPath = join(directory, 'source.' + inputFormat);
    const outputPath = join(directory, 'result.' + output);
    await writeFile(inputPath, input, { mode: 0o600 });
    const probe = await exec('ffprobe',['-v','error','-protocol_whitelist','file','-show_entries','format=duration','-of','csv=p=0',inputPath],{signal,timeout:8000});
    const duration = Number(probe.stdout.trim());
    if (!Number.isFinite(duration) || duration<=0 || duration>180) throw new Error('Audio input must have a readable duration of up to three minutes.');
    await exec('ffmpeg', [
      '-nostdin', '-hide_banner', '-loglevel', 'error', '-xerror',
      '-protocol_whitelist', 'file', '-threads', '1', '-f', inputFormat, '-i', inputPath,
      '-map', '0:a:0', '-vn', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1',
      '-ac', '2', '-ar', '44100', '-c:a', codec,
      ...(output === 'mp3' ? ['-b:a', '160k'] : []),
      '-threads', '1', '-f', output, outputPath,
    ], { signal, timeout: 45_000, maxBuffer: 128 * 1024, killSignal: 'SIGKILL' });
    const bytes = await readFile(outputPath);
    if (bytes.length < 64) throw new Error('Empty audio result');
    return bytes;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
