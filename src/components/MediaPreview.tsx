import { useEffect, useState, type ReactNode } from 'react';
import { Modal } from './common';
import type { Input, Output } from '../processing';
import { formatBytes, imageFormats, type Settings } from '../registry';

export const videoFormats = ['mp4','mov','mkv','avi','webm'];
export const audioFormats = ['mp3','wav','ogg','opus','flac','aac','m4a'];
const mime:Record<string,string>={wav:'audio/wav',mp3:'audio/mpeg',ogg:'audio/ogg',opus:'audio/ogg',flac:'audio/flac',aac:'audio/aac',m4a:'audio/mp4',mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm',avi:'video/x-msvideo',mkv:'video/x-matroska'};
function useBlobUrl(blob: Blob) {
  const [url,setUrl]=useState('');
  useEffect(()=>{
    const value=URL.createObjectURL(blob);
    setUrl(value);
    return ()=>URL.revokeObjectURL(value);
  },[blob]);
  return url;
}
export function MediaPreview({input,settings,apply,close}:{input:Input;settings?:Settings;apply?:(settings:Settings)=>void;close:()=>void}) {
  const [source] = useState(()=>input.file.slice(0,input.file.size,mime[input.format]));
  const url=useBlobUrl(source);
  const [current,setCurrent]=useState(0);
  const [duration,setDuration]=useState(0);
  const [start,setStart]=useState(settings?.start);
  const [end,setEnd]=useState(settings?.end);
  const [wave,setWave]=useState<number[]>([]);
  const [error,setError]=useState('');
  const video=videoFormats.includes(input.format);
  useEffect(()=>{
    if (video || !duration || duration>180 || source.size > 12*1024**2 || !('OfflineAudioContext' in window)) return;
    let disposed=false;
    async function sample() {
      const audio=new OfflineAudioContext(1,1,44100);
      const buffer=await audio.decodeAudioData(await source.arrayBuffer());
      const channel=buffer.getChannelData(0);
      const bins=Array.from({length:80},(_,index)=>{
        const from=Math.floor(channel.length*index/80),to=Math.floor(channel.length*(index+1)/80);
        let max=0;
        for(let i=from;i<to;i+=Math.max(1,Math.floor((to-from)/1024))) max=Math.max(max,Math.abs(channel[i]));
        return max;
      });
      if (!disposed)setWave(bins);
    }
    void sample().catch(()=>{});
    return ()=>{disposed=true;};
  },[source,video,duration]);
  const props={
    controls:true,src:url||undefined,preload:'metadata',
    onLoadedMetadata:(event:React.SyntheticEvent<HTMLMediaElement>)=>setDuration(event.currentTarget.duration),
    onTimeUpdate:(event:React.SyntheticEvent<HTMLMediaElement>)=>setCurrent(event.currentTarget.currentTime),
    onError:()=>setError('Your browser cannot preview this media format. The processing tool can still use compatible files.'),
  };
  return <Modal title={input.file.name} close={close} className="preview-modal">
    {video?<video className="media-player" {...props}/>:<audio className="media-player" {...props}/>}
    {wave.length>0 && <div className="media-waveform" role="img" aria-label="Audio peak waveform">{wave.map((value,index)=><span key={index} style={{height:`${4+value*96}%`}}/>)}</div>}
    {!!duration && <p>Position {current.toFixed(2)} s of {duration.toFixed(2)} s</p>}
    {error && <p role="status">{error}</p>}
    {apply && <div className="dialog-actions">
      <button className="secondary" disabled={!duration} onClick={()=>setStart(Number(current.toFixed(2)))}>Set start{start!==undefined?` · ${start}s`:''}</button>
      <button className="secondary" disabled={!duration} onClick={()=>setEnd(Number(current.toFixed(2)))}>Set end{end!==undefined?` · ${end}s`:''}</button>
      <button className="primary" disabled={start===undefined&&end===undefined || start!==undefined&&end!==undefined&&end<=start} onClick={()=>apply({...settings,start,end})}>Use trim range</button>
    </div>}
  </Modal>;
}

export function CompareImages({input,output,close}:{input:Input;output:Output;close:()=>void}) {
  const url=useBlobUrl(input.file);
  const result=useBlobUrl(output.blob);
  function picture(heading:string,src:string,size:number,fallback?:ReactNode) {
    return <figure className="compare-image"><figcaption>{heading} · {formatBytes(size)}</figcaption>{src?<img alt={heading} src={src}/>:fallback}</figure>;
  }
  return <Modal title="Compare image results" close={close} className="preview-modal">
    <div className="editor-panes">
      {picture('Original',imageFormats.includes(input.format)?url:'',input.file.size)}
      {picture('Converted',result,output.blob.size)}
    </div>
  </Modal>;
}
