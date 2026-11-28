import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Modal } from './common';
import { convert, type Input } from '../processing';

type Point = {x:number;y:number};
type Rect = Point & {width:number;height:number};
export function ImageCrop({input,initial,apply,close}:{input:Input;initial?:string;apply:(selection:string)=>void;close:()=>void}) {
  const [url,setUrl]=useState('');
  const [size,setSize]=useState({width:0,height:0});
  const [rect,setRect]=useState<Rect>();
  const [error,setError]=useState('');
  const start=useRef<Point>(null);
  const picture=useRef<HTMLImageElement>(null);
  useEffect(()=>{
    const controller=new AbortController();
    let blobUrl='';
    async function load() {
      const unsupportedPreview=['heic','tiff'].includes(input.format);
      const blob=unsupportedPreview
        ? (await convert({operation:'image-png',inputs:[input],settings:{}},controller.signal,()=>{}))[0].blob
        : input.file;
      if (controller.signal.aborted) return;
      blobUrl=URL.createObjectURL(blob);
      setUrl(blobUrl);
    }
    void load().catch((reason:unknown)=>{if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:'Image preview unavailable.');});
    return ()=>{controller.abort();if(blobUrl)URL.revokeObjectURL(blobUrl);};
  },[input]);
  function coordinates(event:PointerEvent<HTMLDivElement>) {
    const bounds=picture.current?.getBoundingClientRect();
    if (!bounds || !bounds.width || !bounds.height) return null;
    const x=Math.max(0,Math.min(size.width,Math.round((event.clientX-bounds.left)*size.width/bounds.width)));
    const y=Math.max(0,Math.min(size.height,Math.round((event.clientY-bounds.top)*size.height/bounds.height)));
    return {x,y};
  }
  function draw(event:PointerEvent<HTMLDivElement>) {
    const current=coordinates(event), origin=start.current;
    if (!current || !origin) return;
    setRect({x:Math.min(current.x,origin.x),y:Math.min(current.y,origin.y),width:Math.abs(current.x-origin.x),height:Math.abs(current.y-origin.y)});
  }
  const valid=rect && rect.x>=0 && rect.y>=0 && rect.width>0 && rect.height>0 && rect.x+rect.width<=size.width && rect.y+rect.height<=size.height;
  return <Modal title="Crop image" close={close} className="preview-modal">
    <p>Drag over the image or enter a rectangle in source pixels.</p>
    {error && <p role="alert">{error}</p>}
    <div className="crop-stage">
      {url&&<div className="crop-frame" onPointerDown={event=>{start.current=coordinates(event);event.currentTarget.setPointerCapture(event.pointerId);}} onPointerMove={draw} onPointerUp={event=>{draw(event);start.current=null;}} onPointerCancel={()=>{start.current=null;}}>
        <img ref={picture} draggable={false} alt="Source crop preview" src={url} onError={()=>setError('This browser could not render the source preview.')} onLoad={event=>{
          const width=event.currentTarget.naturalWidth,height=event.currentTarget.naturalHeight;
          setSize({width,height});
          const parts=initial?.split(',').map(Number) ?? [];
          setRect(parts.length===4 && parts.every(Number.isFinite)?{x:parts[0],y:parts[1],width:parts[2],height:parts[3]}:{x:0,y:0,width,height});
        }}/>
        {valid && <div className="crop-selection" style={{left:`${rect.x*100/size.width}%`,top:`${rect.y*100/size.height}%`,width:`${rect.width*100/size.width}%`,height:`${rect.height*100/size.height}%`}}/>}
      </div>}
    </div>
    {rect&&<div className="editor-controls">
      {(['x','y','width','height'] as const).map(key=><label key={key} className="field">{key}<input type="number" min={0} aria-label={`Crop ${key}`} value={rect[key]} onChange={event=>setRect({...rect,[key]:Math.round(Number(event.target.value))})}/></label>)}
    </div>}
    <div className="dialog-actions"><button className="secondary" onClick={close}>Cancel</button><button className="primary" disabled={!valid} onClick={()=>{if(rect)apply([rect.x,rect.y,rect.width,rect.height].join(','));}}>Use crop rectangle</button></div>
  </Modal>;
}
