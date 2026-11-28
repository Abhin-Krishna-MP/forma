import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { nativeProfiles, type NativeProfile } from '../src/native-profiles.ts';
import { detectFormat } from '../src/detect.ts';
import { zipEntries } from '../src/archive.ts';
import { pageNumbers } from '../src/pdf-pages.ts';
import { zipSync } from 'fflate';
import type { Format, Settings } from '../src/registry.ts';

const exec = promisify(execFile);
const outputLimit = 32 * 1024 * 1024;
export const profiles = new Map(nativeProfiles.map(profile => [profile.id,profile]));
const encoder: Partial<Record<Format,string>> = {mp3:'libmp3lame',wav:'pcm_s16le',aac:'aac',m4a:'aac',ogg:'libvorbis',opus:'libopus',flac:'flac',mp4:'libx264',mov:'libx264',mkv:'libx264',avi:'mpeg4',webm:'libvpx-vp9',gif:'gif',jpg:'mjpeg',png:'png'};
const containers: Partial<Record<Format,string>> = {mp3:'mp3',wav:'wav',aac:'adts',m4a:'ipod',ogg:'ogg',opus:'opus',flac:'flac',mp4:'mp4',mov:'mov',mkv:'matroska',avi:'avi',webm:'webm',gif:'gif',jpg:'image2',png:'image2'};
async function sevenZipBinary() {
  for (const binary of ['7zz','7z']) if (await command(binary,['i']) !== undefined) return binary;
}

const officeParts: Partial<Record<Format,string>> = {docx:'word/document.xml',xlsx:'xl/workbook.xml',pptx:'ppt/presentation.xml',odt:'content.xml',odp:'content.xml',ods:'content.xml'};

async function command(program:string,args:string[]) {
  try { return (await exec(program,args,{timeout:4000})).stdout; } catch { return undefined; }
}
export async function availableNativeProfiles() {
  const [ffmpeg, ffprobe, office, gs, qpdf, images, pages, info] = await Promise.all([
    command('ffmpeg',['-hide_banner','-encoders']),command('ffprobe',['-version']),command('libreoffice',['--version']),
    command('gs',['--version']),command('qpdf',['--version']),command('pdfimages',['-v']).then(value=>value ?? command('pdfimages',['-h'])),
    command('pdftoppm',['-v']),command('pdfinfo',['-v']),
  ]);
  // Poppler prints version text to stderr on many distributions.
  const seven = await sevenZipBinary();
  const reconstruction = await command('pdf2docx',['--help']);
  const bsdtar = await command('bsdtar',['--version']);
  const rar = !!bsdtar || !!(seven && /\bRar5?\s+/i.test(await command(seven,['i']) ?? ''));
  const poppler = await Promise.all(['pdfimages','pdftoppm','pdfinfo'].map(binary => exec(binary,['-v'],{timeout:4000}).then(()=>true,()=>false)));
  return nativeProfiles.filter(profile => {
    if (profile.native === 'pdf2docx') return reconstruction !== undefined;
    if (profile.native === '7zip') return profile.id === 'native-rar-extract' ? rar
      : profile.id === 'native-archive-list' ? !!seven && rar : !!seven;
    if (profile.id === 'audio-split') return !!(ffprobe && ffmpeg?.includes('pcm_s16le'));
    if (profile.native === 'ffmpeg') return !!(ffprobe && ffmpeg?.includes(encoder[profile.output] ?? 'INVALID') && (profile.category !== 'Video' || ['gif','png','jpg','mp3','avi'].includes(profile.output) || ffmpeg.includes(profile.output === 'webm' ? 'libopus' : 'aac')));
    if (profile.native === 'libreoffice') return !!(office && (profile.output !== 'zip' || (pages !== undefined && info !== undefined) || (poppler[1] && poppler[2])));
    if (profile.native === 'ghostscript') return !!gs;
    if (profile.native === 'qpdf') return !!qpdf;
    return images !== undefined || poppler[0];
  }).map(profile => profile.id);
}

export function validateNativeInput(profile:NativeProfile, data:Buffer, format:Format) {
  if (profile.batch) {
    try {
      if (format !== 'zip' || profile.accepts === 'any') return false;
      const entries = zipEntries(data);
      const supported = profile.accepts;
      return entries.length >= 2 && entries.length <= 6 && entries.reduce((size,entry)=>size+entry.size,0) <= 20*1024**2 &&
        entries.every(entry=>supported.includes(detectFormat(entry.unpack().subarray(0,65_536),entry.path)));
    } catch { return false; }
  }
  if (profile.accepts === 'any' || !profile.accepts.includes(format) || detectFormat(data.subarray(0,65_536),'input.'+format) !== format) return false;
  const part = officeParts[format];
  if (!part) return true;
  try {
    const entries = zipEntries(data);
    const content = entries.some(entry => entry.path === part);
    const marker = ['odt','ods','odp'].includes(format) ? entries.find(entry => entry.path === 'mimetype') : entries.find(entry => entry.path === '[Content_Types].xml');
    return !!(content && marker && (['odt','ods','odp'].includes(format) ? Buffer.from(marker.unpack()).toString() === ({odt:'application/vnd.oasis.opendocument.text',ods:'application/vnd.oasis.opendocument.spreadsheet',odp:'application/vnd.oasis.opendocument.presentation'} as const)[format as 'odt'|'ods'|'odp'] : marker.size > 0));
  } catch {
    return false;
  }
}

export function nativeSettings(header: string | undefined, profile:NativeProfile):Settings {
  if (!header) return {};
  if (header.length > 3800 || !/^[a-zA-Z0-9_-]+$/.test(header)) throw new Error('Invalid conversion settings.');
  const data: unknown = JSON.parse(Buffer.from(header,'base64url').toString('utf8'));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid conversion settings.');
  const result: Record<string,unknown> = {};
  for (const setting of profile.settings ?? []) {
    if (!Object.hasOwn(data,setting)) continue;
    const value = (data as Record<string,unknown>)[setting];
    if (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 100_000) result[setting] = value;
    else if (typeof value === 'string' && value.length <= (setting === 'password' ? 100 : 500) && !/[\r\n]/.test(value) && !value.includes('\0')) result[setting] = value;
    else throw new Error('Invalid conversion setting.');
  }
  return result as Settings;
}

function number(value:number|undefined,fallback:number,min:number,max:number) {
  const result = value ?? fallback;
  if (typeof result !== 'number' || !Number.isFinite(result) || result<min || result>max) throw new Error('A numeric media setting is outside the supported range.');
  return result;
}

export async function processNative(data:Buffer,profile:NativeProfile,format:Format,settings:Settings,signal:AbortSignal) {
  const dir = await mkdtemp(join(tmpdir(),'forma-process-'));
  const source = join(dir,'input.'+format);
  const output = join(dir,'output.'+profile.output);
  async function run(program:string,args:string[]) {
    return (await exec(program,args,{cwd:dir,env:{PATH:process.env.PATH,HOME:dir,TMPDIR:dir,LANG:'C.UTF-8'},signal,timeout:75_000,killSignal:'SIGKILL',maxBuffer:256*1024})).stdout;
  }
  async function result(path:string) {
    const size = (await stat(path)).size;
    if (!size || size > outputLimit) throw new Error('The conversion output is empty or exceeds 32 MB.');
    return readFile(path);
  }
  async function packageOutputs(prefix:string, extension:RegExp) {
    const names = (await readdir(dir)).filter(name => name.startsWith(prefix) && extension.test(name));
    if (!names.length || names.length > 100) throw new Error('No images were exported or the result exceeds 100 images.');
    const files:Record<string,Uint8Array> = Object.create(null);
    let total = 0;
    for (const name of names) {
      const buffer = await result(join(dir,name));
      total += buffer.length;
      if (total>outputLimit) throw new Error('Image exports exceed 32 MB.');
      files[name]=buffer;
    }
    return Buffer.from(zipSync(files));
  }
  async function inspect(path:string) {
    const probe = JSON.parse(await run('ffprobe',['-v','error','-protocol_whitelist','file','-show_entries','format=duration:stream=codec_type,width,height','-of','json',path]));
    const duration = Number(probe.format?.duration);
    if (!Number.isFinite(duration) || duration <= 0 || duration > 180) throw new Error('This worker supports media with a readable duration of up to three minutes.');
    if (probe.streams?.some((stream:{width?:number;height?:number}) => (stream.width ?? 0) > 4096 || (stream.height ?? 0) > 4096)) throw new Error('The video dimensions exceed this worker’s limit.');
    return duration;
  }
  try {
    if (profile.batch) {
      const entries = zipEntries(data);
      const video = profile.category === 'Video';
      const files: string[] = [];
      let totalDuration = 0;
      for (const [index,entry] of entries.entries()) {
        signal.throwIfAborted();
        const bytes = entry.unpack();
        const ext = detectFormat(bytes.subarray(0,65_536),entry.path);
        const clip = join(dir,`source-${index}.${ext}`);
        const part = `part-${index}.${video?'mp4':'wav'}`;
        await writeFile(clip,bytes,{mode:0o600});
        totalDuration += await inspect(clip);
        if (totalDuration > 180) throw new Error('Merged media is limited to three minutes.');
        await run('ffmpeg',['-nostdin','-v','error','-xerror','-protocol_whitelist','file','-threads','1','-filter_threads','1','-i',clip,
          ...(video ? ['-an','-map','0:v:0','-vf','scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2,fps=25','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p'] : ['-vn','-map','0:a:0','-c:a','pcm_s16le','-ar','44100','-ac','2']),
          '-threads','1',join(dir,part)]);
        await rm(clip,{force:true});
        files.push(part);
      }
      const list = join(dir,'clips.txt');
      await writeFile(list,files.map(file=>`file '${file}'`).join('\n')+'\n',{mode:0o600});
      await run('ffmpeg',['-nostdin','-v','error','-xerror','-protocol_whitelist','file','-f','concat','-safe','1','-i',list,'-c','copy',output]);
      return result(output);
    }
    await writeFile(source,data,{mode:0o600});
    if (profile.native === 'ffmpeg') {
      const duration = await inspect(source);
      if (profile.id === 'audio-split') {
        const clipLength = number(settings.count,30,1,180);
        if (Math.ceil(duration/clipLength)>32) throw new Error('Choose at most 32 audio segments.');
        await run('ffmpeg',['-nostdin','-v','error','-xerror','-protocol_whitelist','file','-threads','1','-i',source,
          '-map','0:a:0','-map_metadata','-1','-c:a','pcm_s16le','-ar','44100','-ac','2','-f','segment','-segment_time',String(clipLength),join(dir,'segment-%03d.wav')]);
        return packageOutputs('segment-',/\.wav$/);
      }
      const id = profile.id;
      const start = number(settings.start,0,0,duration);
      const end = number(settings.end,id === 'video-gif' ? Math.min(duration,start+8) : duration,start,duration);
      if (end <= start || id === 'video-gif' && end-start>15) throw new Error('Select a valid time range. GIF export is limited to 15 seconds.');
      const still = profile.output === 'png' || profile.output === 'jpg';
      const gif = profile.output === 'gif';
      const video = profile.category === 'Video' && id !== 'video-audio';
      const filters: string[] = [];
      const audioFilters: string[] = [];
      if (settings.width || id === 'video-resolution' || gif || still && id === 'video-thumbnail') {
        const width = Math.floor(number(settings.width,gif ? 480 : still ? 640 : 1280,16,1920)/2)*2;
        filters.push(`scale=${width}:-2`);
      }
      if (settings.fps || id === 'video-fps' || gif) filters.push(`fps=${number(settings.fps,gif ? 12 : 30,1,60)}`);
      if (id === 'video-crop') {
        const crop = settings.selection?.trim().split(',').map(item => item.trim()) ?? [];
        if (crop.length !== 4 || crop.some(item => !/^\d{1,4}$/.test(item)) || !Number(crop[2]) || !Number(crop[3])) throw new Error('Use x, y, width, height for the crop.');
        filters.push(`crop=${crop[2]}:${crop[3]}:${crop[0]}:${crop[1]}`);
      }
      if (id === 'video-rotate') {
        const rotation = settings.rotation ?? 90;
        if (![90,180,270].includes(rotation)) throw new Error('Choose a supported rotation.');
        filters.push(rotation === 90 ? 'transpose=clock' : rotation === 270 ? 'transpose=cclock' : 'hflip,vflip');
      }
      if (id === 'video-speed') {
        const rate = number(settings.rate,1.5,0.5,2);
        filters.push(`setpts=PTS/${rate}`);
        audioFilters.push(`atempo=${rate}`);
      }
      if (id === 'audio-volume') audioFilters.push(`volume=${number(settings.rate,1.5,0.1,4)}`);
      if (id === 'audio-normalize') audioFilters.push('loudnorm=I=-16:TP=-1.5:LRA=11');
      const args = ['-nostdin','-hide_banner','-loglevel','error','-xerror','-protocol_whitelist','file','-threads','1','-filter_threads','1',...(start>0 ? ['-ss',String(start)] : []),'-i',source];
      if (end<duration && !still) args.push('-t',String(end-start));
      args.push('-map_metadata','-1','-map_chapters','-1','-sn','-dn');
      if (video) {
        args.push('-map','0:v:0','-c:v',encoder[profile.output]!);
        if (filters.length) args.push('-vf',filters.join(','));
        if (still) args.push('-frames:v','1','-update','1');
        if (still || gif || id === 'video-mute') args.push('-an');
        else args.push('-map','0:a:0?','-c:a',profile.output === 'webm' ? 'libopus' : profile.output === 'avi' ? 'pcm_s16le' : 'aac');
        if (audioFilters.length) args.push('-af',audioFilters.join(','));
        if (['mp4','mov','mkv','webm'].includes(profile.output)) args.push('-pix_fmt','yuv420p');
        if (encoder[profile.output] === 'libx264') {
          args.push('-preset','veryfast');
          if (id === 'video-bitrate') args.push('-b:v',`${number(settings.bitrate,1000,100,5000)}k`);
          else args.push('-crf',String(Math.round(42-number(settings.quality,75,1,100)*0.28)));
        }
      } else {
        args.push('-map','0:a:0','-vn','-c:a',encoder[profile.output]!);
        if (audioFilters.length) args.push('-af',audioFilters.join(','));
        args.push('-ac',String(Math.round(number(settings.channels,2,1,2))),'-ar',String(Math.round(number(settings.sampleRate,profile.output === 'opus' ? 48000 : 44100,8000,48000))));
        if (['mp3','aac','m4a','ogg','opus'].includes(profile.output)) args.push('-b:a',`${number(settings.bitrate,id === 'audio-compress' ? 96 : 160,32,320)}k`);
      }
      await run('ffmpeg',[...args,'-threads','1','-f',containers[profile.output]!,output]);
      return result(output);
    }
    if (profile.native === '7zip') {
      const useLibarchive = format === 'rar' && await command('bsdtar',['--version']) !== undefined;
      const binary = useLibarchive ? 'bsdtar' : await sevenZipBinary();
      if (!binary) throw new Error('The archive engine is unavailable.');
      const listing = await run(binary,useLibarchive ? ['-tvf',source] : ['l','-slt','-ba','-p-','--',source]);
      const records = useLibarchive ? listing.trimEnd().split('\n').filter(Boolean).flatMap(row=>{
        if (row.startsWith('d')) return [];
        const match = /^-\S+\s+\d+\s+\S+\s+\S+\s+(\d+)\s+[A-Za-z]{3}\s+\d+\s+[\d:]{4,5}\s+(.+)$/.exec(row);
        if (!match) throw new Error('Unsupported RAR listing or linked file.');
        const [,size,path] = match;
        return [`Path = ${path}\nSize = ${size}`];
      }) : listing.split(/\r?\n\r?\n/);
      const entries = records.flatMap(record => {
        const path = /^Path = (.*)$/m.exec(record)?.[1]?.trim();
        const size = Number(/^Size = (\d+)$/m.exec(record)?.[1]);
        if (!path || /^Folder = \+$/m.test(record) || /^Attributes = D/m.test(record)) return [];
        if (!Number.isSafeInteger(size) || path.length>350 || path.split(/[\\/]/).some(part=>part==='..') || /^(?:[a-z]:|[\\/@-])/i.test(path)
          || /^Encrypted = \+$/m.test(record) || /^(?:Symbolic Link|Hard Link) = /m.test(record) || /[\r\n\0*?[\]]/.test(path)) throw new Error('Unsupported, encrypted, or unsafe archive entry.');
        return [{path,size}];
      });
      if (entries.length>128 || new Set(entries.map(item=>item.path)).size!==entries.length) throw new Error('The archive exceeds the supported entry count or contains duplicate paths.');
      if (profile.output === 'json') return Buffer.from(JSON.stringify(entries,null,2));
      const selected = settings.selection?.split(',').map(path=>path.trim()).filter(Boolean);
      const matches = selected?.length ? entries.filter(entry=>selected.includes(entry.path)) : entries;
      if (!matches.length || matches.reduce((total,item)=>total+item.size,0)>outputLimit) throw new Error('Select entries totalling at most 32 MB.');
      const packageFiles:Record<string,Uint8Array> = Object.create(null);
      for (const [index,entry] of matches.entries()) {
        const {stdout} = await exec(binary,useLibarchive ? ['-xOf',source,'--',entry.path] : ['x','-so','-spd','-p-','--',source,entry.path],{cwd:dir,encoding:'buffer',signal,timeout:30_000,maxBuffer:Math.min(outputLimit,entry.size+32_768)});
        if (stdout.length!==entry.size) throw new Error('Archive entry has an inconsistent length.');
        packageFiles[`${index+1}-${entry.path.split(/[\\/]/).pop()}`] = stdout;
      }
      return Buffer.from(zipSync(packageFiles));
    }
    if (profile.native === 'pdf2docx') {
      const info = await run('pdfinfo',[source]);
      const pages = Number(/^Pages:\s+(\d+)/m.exec(info)?.[1]);
      if (!pages || pages>60) throw new Error('PDF to Word currently supports up to 60 pages.');
      const text = await run('pdftotext',['-f','1','-l',String(Math.min(pages,3)),source,'-']);
      if (text.trim().length < 2) throw new Error('This PDF has no detectable text at the beginning. Run OCR on scanned documents first.');
      await run('pdf2docx',['convert',source,output]);
      return result(output);
    }
    if (profile.native === 'qpdf') {
      if (typeof settings.password !== 'string' || !settings.password || !/^[^\r\n\0]{1,100}$/.test(settings.password)) throw new Error('Enter a PDF password.');
      const argsFile = join(dir,'qpdf-arguments');
      const args = profile.id === 'native-pdf-unlock'
        ? [`--password=${settings.password}`,'--decrypt',source,output]
        : [source,'--encrypt',settings.password,settings.password,'256','--',output];
      if (settings.password.startsWith('@')) throw new Error('Passwords beginning with @ cannot be used with this processor.');
      await writeFile(argsFile,args.join('\n')+'\n',{mode:0o600});
      await run('qpdf',[`@${argsFile}`]);
      return result(output);
    }
    if (profile.native === 'ghostscript') {
      const quality = number(settings.quality,55,1,100);
      const presets = ['/printer','/ebook','/screen'];
      const start = quality < 40 ? 2 : quality < 75 ? 1 : 0;
      const target = settings.count===undefined ? undefined : number(settings.count,500,1,2000)*1024;
      let best: Buffer | undefined;
      for (const preset of target===undefined ? [presets[start]] : presets.slice(start)) {
        await run('gs',['-dSAFER','-dBATCH','-dNOPAUSE','-sDEVICE=pdfwrite',`-dPDFSETTINGS=${preset}`,`-sOutputFile=${output}`,'-f',source]);
        const current = await result(output);
        if (target===undefined || current.length<=target) return current;
        if (!best || current.length<best.length) best=current;
      }
      return best!;
    }
    if (profile.native === 'poppler') {
      await run('pdfimages',['-l','100','-png',source,'embedded']);
      return packageOutputs('embedded-',/\.(?:png|jpe?g)$/);
    }
    const profileDir = join(dir,'profile');
    await mkdir(join(profileDir,'user'),{recursive:true,mode:0o700});
    await writeFile(join(profileDir,'user','registrymodifications.xcu'),'<oor:items xmlns:oor="http://openoffice.org/2001/registry"><item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item></oor:items>');
    const to = profile.output === 'zip' ? 'pdf' : profile.output;
    await run('libreoffice',[`-env:UserInstallation=${pathToFileURL(profileDir).href}`,'--headless','--nologo','--nodefault','--norestore','--convert-to',to,'--outdir',dir,source]);
    const converted = join(dir,'input.'+to);
    if (profile.output !== 'zip') return result(converted);
    const information = await run('pdfinfo',[converted]);
    const count = Number(/^Pages:\s+(\d+)/m.exec(information)?.[1]);
    if (!count) throw new Error('The slide count could not be read.');
    const pages = pageNumbers(settings.pages,count,24);
    const asJpg = profile.id === 'office-slides-jpg';
    for (const page of new Set(pages)) {
      await run('pdftoppm',['-f',String(page),'-l',String(page),'-singlefile','-scale-to','1920',asJpg ? '-jpeg' : '-png',converted,`slide-${page}`]);
    }
    return packageOutputs('slide-',/\.(?:png|jpe?g)$/);
  } finally {
    await rm(dir,{recursive:true,force:true});
  }
}
