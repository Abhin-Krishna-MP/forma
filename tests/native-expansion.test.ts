import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { unzipSync, zipSync } from 'fflate';
import { availableNativeProfiles, processNative, profiles, validateNativeInput } from '../server/native';
import { sampleWav } from './wav';

function duration(buffer:Buffer,ext:string) {
  const dir=mkdtempSync(join(tmpdir(),'forma-test-duration-'));
  try {
    const file=join(dir,'sample.'+ext);
    writeFileSync(file,buffer);
    return Number(execFileSync('ffprobe',['-v','error','-of','csv=p=0','-show_entries','format=duration',file]).toString().trim());
  } finally {rmSync(dir,{recursive:true,force:true});}
}

describe('native processing expansion',()=>{
  it('encodes audio outputs and trims, merges, splits, and rejects a bad signature',async context=>{
    const enabled=await availableNativeProfiles();
    if (!enabled.includes('audio-trim')) context.skip('FFmpeg and FFprobe are required.');
    const signal=new AbortController().signal;
    const sample=sampleWav();
    for (const [id,magic] of [['audio-to-flac','fLaC'],['audio-to-m4a','ftyp'],['audio-to-ogg','OggS'],['audio-to-opus','OggS'],['audio-compress','ID3'],['audio-to-aac',null]] as const) {
      if (!enabled.includes(id)) continue;
      const profile=profiles.get(id)!;
      const result=await processNative(sample,profile,'wav',{},signal);
      if (magic) expect(result.includes(Buffer.from(magic)),id).toBe(true);
      else expect(result[0],id).toBe(255);
      expect(duration(result,profile.output),id).toBeGreaterThan(0);
    }
    const trim=profiles.get('audio-trim')!;
    expect(validateNativeInput(trim,Buffer.from('fake'),'wav')).toBe(false);
    const trimmed=await processNative(sample,trim,'wav',{start:0.01,end:0.035},signal);
    expect(duration(trimmed,'wav')).toBeCloseTo(0.025,2);
    const merge=profiles.get('audio-merge')!;
    const input=Buffer.from(zipSync({'one.wav':sample,'two.wav':sample}));
    expect(validateNativeInput(merge,input,'zip')).toBe(true);
    const merged=await processNative(input,merge,'zip',{},signal);
    expect(duration(merged,'wav')).toBeCloseTo(0.1,2);
    const split=await processNative(merged,profiles.get('audio-split')!,'wav',{count:1},signal);
    const bytes=Object.values(unzipSync(split));
    expect(bytes).toHaveLength(1);
    expect(duration(Buffer.from(bytes[0]),'wav')).toBeCloseTo(0.1,2);
    const flac=await processNative(sample,profiles.get('audio-to-flac')!,'wav',{},signal);
    const settings = [
      ['audio-to-mp3','flac',flac,{bitrate:128}],['audio-to-wav','flac',flac,{}],
      ['audio-channels','wav',sample,{channels:1}],['audio-resample','wav',sample,{sampleRate:22050}],
      ['audio-bitrate','wav',sample,{bitrate:64}],['audio-volume','wav',sample,{rate:1.1}],
      ['audio-normalize','wav',sample,{}],['audio-strip','wav',sample,{}],
    ] as const;
    for (const [id,format,bytes,options] of settings) {
      const profile=profiles.get(id)!;
      if (!enabled.includes(id)) continue;
      expect(validateNativeInput(profile,bytes,format),id).toBe(true);
      const output=await processNative(bytes,profile,format,options,signal);
      expect(duration(output,profile.output),id).toBeGreaterThan(0);
      if (id==='audio-channels') expect(output.readUInt16LE(22)).toBe(1);
      if (id==='audio-resample') expect(output.readUInt32LE(24)).toBe(22050);
    }
  },30_000);
  it('exports real video, still images and audio from a synthetic clip',async context=>{
    const enabled=await availableNativeProfiles();
    if (!enabled.includes('video-frame') || !enabled.includes('video-mute')) context.skip('FFmpeg and FFprobe are required.');
    const signal=new AbortController().signal;
    const dir=mkdtempSync(join(tmpdir(),'forma-test-video-'));
    try {
      const file=join(dir,'clip.mp4');
      execFileSync('ffmpeg',['-y','-hide_banner','-v','error','-f','lavfi','-i','color=c=green:s=160x120:r=15','-f','lavfi','-i','sine=frequency=440:sample_rate=44100','-t','0.6','-c:v','libx264','-c:a','aac','-threads','1',file]);
      const clip=readFileSync(file);
      const frame=await processNative(clip,profiles.get('video-frame')!,'mp4',{start:0.1},signal);
      expect(frame.subarray(0,8)).toEqual(Buffer.from([137,80,78,71,13,10,26,10]));
      expect(frame.readUInt32BE(16)).toBe(160);
      const gif=await processNative(clip,profiles.get('video-gif')!,'mp4',{width:160},signal);
      expect(gif.toString('ascii',0,6)).toBe('GIF89a');
      const mp3=await processNative(clip,profiles.get('video-audio')!,'mp4',{},signal);
      expect(mp3.toString('ascii',0,3)).toBe('ID3');
      const muted=await processNative(clip,profiles.get('video-mute')!,'mp4',{},signal);
      const output=join(dir,'muted.mp4');
      writeFileSync(output,muted);
      expect(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type','-of','csv=p=0',output]).toString().trim()).toBe('video');
      for (const [id,settings] of [['video-trim',{start:0.1,end:0.4}],['video-fps',{fps:12}],['video-rotate',{rotation:90}],['video-crop',{selection:'0,0,80,80'}],['video-speed',{rate:1.5}],['video-resolution',{width:128}]] as const) {
        const result=await processNative(clip,profiles.get(id)!,'mp4',settings,signal);
        expect(result.toString('ascii',4,8),id).toBe('ftyp');
      }
      for (const id of ['video-to-mp4','video-to-mov','video-to-mkv','video-to-avi','video-to-webm','video-compress','video-bitrate','video-strip']) {
        if (!enabled.includes(id)) continue;
        const profile=profiles.get(id)!;
        const output=await processNative(clip,profile,'mp4',{},signal);
        expect(duration(output,profile.output),id).toBeGreaterThan(0.2);
      }
      const thumb=await processNative(clip,profiles.get('video-thumbnail')!,'mp4',{start:0.15,width:80},signal);
      expect(thumb.subarray(0,3).toString('hex')).toBe('ffd8ff');
      const profile=profiles.get('video-merge')!;
      const bundle=Buffer.from(zipSync({'one.mp4':clip,'two.mp4':clip}));
      expect(validateNativeInput(profile,bundle,'zip')).toBe(true);
      const merged=await processNative(bundle,profile,'zip',{},signal);
      expect(duration(merged,'mp4')).toBeGreaterThan(1);
    } finally {rmSync(dir,{recursive:true,force:true});}
  },30_000);
  it('extracts an original raster image from a PDF instead of rendering its page',async context=>{
    if (!(await availableNativeProfiles()).includes('native-pdf-images')) context.skip('Poppler is required.');
    const source=await readFile(new URL('./fixtures/malayalam.png',import.meta.url));
    const doc=await PDFDocument.create();
    const image=await doc.embedPng(source);
    doc.addPage([120,160]).drawImage(image,{x:5,y:5,width:30,height:20});
    const archive=await processNative(Buffer.from(await doc.save()),profiles.get('native-pdf-images')!,'pdf',{},new AbortController().signal);
    const output=Buffer.from(Object.values(unzipSync(archive))[0]);
    expect([output.readUInt32BE(16),output.readUInt32BE(20)]).toEqual([780,250]);
  });
  it('decrypts only with the supplied password when qpdf exists',async context=>{
    const enabled=await availableNativeProfiles();
    if (!enabled.includes('native-pdf-protect')) context.skip('qpdf is required.');
    const signal=new AbortController().signal;
    const pdf=await PDFDocument.create();pdf.addPage();
    const source=Buffer.from(await pdf.save());
    const encrypted=await processNative(source,profiles.get('native-pdf-protect')!,'pdf',{password:'private example'},signal);
    await expect(PDFDocument.load(encrypted)).rejects.toThrow();
    const unlocked=await processNative(encrypted,profiles.get('native-pdf-unlock')!,'pdf',{password:'private example'},signal);
    expect((await PDFDocument.load(unlocked)).getPageCount()).toBe(1);
  });
});
