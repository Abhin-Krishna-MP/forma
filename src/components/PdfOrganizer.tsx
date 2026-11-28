import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Redo2, RotateCw, Trash2, Undo2 } from 'lucide-react';
import { Modal } from './common';
import { convert, type Input } from '../processing';
import type { Settings } from '../registry';

type Page = {id:string;page:number;rotation:number};
const perView = 12;

export function PdfOrganizer({input,previous,apply,close}:{input:Input;previous:Settings;apply:(settings:Settings)=>void;close:()=>void}) {
  const [pages,setPages] = useState<Page[]>([]);
  const [past,setPast] = useState<Page[][]>([]);
  const [future,setFuture] = useState<Page[][]>([]);
  const [selected,setSelected] = useState<string[]>([]);
  const [view,setView] = useState(0);
  const [thumbs,setThumbs] = useState<Map<number,string>>(new Map());
  const [error,setError] = useState('');
  const [loaded,setLoaded] = useState(false);
  const [size,setSize] = useState(100);
  const sourceRange = useMemo(()=>[...new Set(pages.slice(view*perView,(view+1)*perView).map(page=>page.page))].join(','),[pages,view]);
  useEffect(()=>{
    const controller=new AbortController();
    async function load() {
      const { pdfPageCount }=await import('../pdf-render');
      const count=await pdfPageCount(input,controller.signal);
      let initial = Array.from({length:count},(_,i)=>({page:i+1,rotation:0}));
      if (previous.selection) {
        try {
          const values = JSON.parse(previous.selection) as {page:number;rotation:number}[];
          if (values.length && values.every(item=>Number.isInteger(item.page) && item.page>=1 && item.page<=count && [0,90,180,270].includes(item.rotation))) initial=values;
        } catch { /* Opening the PDF remains available when a prior draft is invalid. */ }
      } else if (previous.pages || previous.rotation) {
        const { pageNumbers } = await import('../pdf-pages');
        initial = pageNumbers(previous.pages,count,300).map(page=>({page,rotation:previous.rotation ?? 0}));
      }
      if (!controller.signal.aborted) {
        setPages(initial.map(item=>({...item,id:crypto.randomUUID()})));
        setLoaded(true);
      }
    }
    void load().catch((reason:unknown)=>{
      if (!controller.signal.aborted) {setLoaded(true);setError(reason instanceof Error?reason.message:'The PDF could not be loaded.');}
    });
    return ()=>controller.abort();
  },[input,previous]);
  useEffect(()=>{
    if (!sourceRange) return;
    const controller = new AbortController();
    const urls:string[] = [];
    void convert({operation:'pdf-png',inputs:[input],settings:{pages:sourceRange,zoom:0.5},name:'thumbnail'},controller.signal,()=>{}).then(outputs=>{
      if (controller.signal.aborted) return;
      setThumbs(new Map(outputs.map((output,index)=>{
        const url=URL.createObjectURL(output.blob); urls.push(url);
        return [Number(sourceRange.split(',')[index]),url];
      })));
    }).catch(()=>{ if (!controller.signal.aborted) setThumbs(new Map()); });
    return ()=>{controller.abort();urls.forEach(url=>URL.revokeObjectURL(url));};
  },[input,sourceRange]);

  function change(next:Page[]) {
    if (!next.length || next.length>300) {setError('Keep between 1 and 300 pages.');return;}
    setPast([...past.slice(-29),pages]); setFuture([]); setPages(next);
    setView(Math.min(view,Math.floor((next.length-1)/perView))); setError('');
  }
  function goBack() {
    const value=past.at(-1);
    if (!value) return;
    setFuture([pages,...future]);setPages(value);setPast(past.slice(0,-1));setView(Math.min(view,Math.floor((value.length-1)/perView)));setSelected([]);
  }
  function goForward() {
    const [value,...rest]=future;
    if (!value) return;
    setPast([...past,pages]);setPages(value);setFuture(rest);setView(Math.min(view,Math.floor((value.length-1)/perView)));setSelected([]);
  }
  function move(id:string,other:string) {
    const from=pages.findIndex(page=>page.id===id), to=pages.findIndex(page=>page.id===other);
    if (from<0 || to<0 || from===to) return;
    const next=pages.slice();
    next.splice(to,0,next.splice(from,1)[0]); change(next);
  }
  function toggle(id:string,range:boolean) {
    const anchor=selected.at(-1);
    if (range && anchor) {
      const start=pages.findIndex(page=>page.id===anchor), end=pages.findIndex(page=>page.id===id);
      setSelected(pages.slice(Math.min(start,end),Math.max(start,end)+1).map(page=>page.id));
    } else setSelected(selected.includes(id)?selected.filter(item=>item!==id):[...selected,id]);
  }
  const visible=pages.slice(view*perView,(view+1)*perView);
  return <Modal title="Organize PDF pages" close={close} className="preview-modal">
    {error && <p role="alert" className="state-failed">{error}</p>}
    {!loaded && <p role="status">Reading PDF pages…</p>}
    {!!pages.length && <>
      <div className="organizer-actions">
        <button className="secondary" onClick={()=>setSelected(pages.map(page=>page.id))}>Select all</button>
        <button className="secondary" disabled={!selected.length} onClick={()=>{change(pages.map(page=>selected.includes(page.id)?{...page,rotation:(page.rotation+90)%360}:page));}}><RotateCw size={16}/> Rotate</button>
        <button className="secondary" disabled={!selected.length} onClick={()=>change(pages.flatMap(page=>selected.includes(page.id)?[page,{...page,id:crypto.randomUUID()}]:[page]))}><Copy size={16}/> Duplicate</button>
        <button className="secondary" disabled={!selected.length || selected.length===pages.length} onClick={()=>{change(pages.filter(page=>!selected.includes(page.id)));setSelected([]);}}><Trash2 size={16}/> Remove</button>
        <button className="secondary" onClick={()=>change([...pages].reverse())}>Reverse</button>
        <button className="icon-button" aria-label="Undo page change" disabled={!past.length} onClick={goBack}><Undo2 size={18}/></button>
        <button className="icon-button" aria-label="Redo page change" disabled={!future.length} onClick={goForward}><Redo2 size={18}/></button>
      </div>
      <label className="organizer-size">Thumbnail size<input type="range" min="75" max="160" value={size} onChange={event=>setSize(Number(event.target.value))}/></label>
      <ol className="organizer-grid" style={{gridTemplateColumns:`repeat(auto-fit, minmax(${size}px,1fr))`}}>
        {visible.map((page,index)=>{
          const position=view*perView+index;
          return <li key={page.id} draggable onDragStart={event=>event.dataTransfer.setData('text/plain',page.id)} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();event.stopPropagation();move(event.dataTransfer.getData('text/plain'),page.id);}}>
            <button className="organizer-thumbnail" aria-pressed={selected.includes(page.id)} aria-label={`Select source page ${page.page}, position ${position+1}`} onClick={event=>toggle(page.id,event.shiftKey)}>
              {thumbs.get(page.page) && <img src={thumbs.get(page.page)} alt="" style={{transform:`rotate(${page.rotation}deg)`}}/>}
              <span>Page {page.page}</span>
            </button>
            <div><button className="icon-button" aria-label={`Move position ${position+1} earlier`} disabled={position===0} onClick={()=>move(page.id,pages[position-1].id)}><ArrowUp size={13}/></button>
              <button className="icon-button" aria-label={`Move position ${position+1} later`} disabled={position===pages.length-1} onClick={()=>move(page.id,pages[position+1].id)}><ArrowDown size={13}/></button></div>
          </li>;
        })}
      </ol>
      <div className="organizer-actions">
        <button className="secondary" disabled={!view} onClick={()=>setView(view-1)}>Previous</button><span>{view*perView+1}–{Math.min((view+1)*perView,pages.length)} of {pages.length}</span>
        <button className="secondary" disabled={(view+1)*perView>=pages.length} onClick={()=>setView(view+1)}>Next</button>
      </div>
    </>}
    <div className="dialog-actions"><button className="secondary" onClick={close}>Cancel</button><button className="primary" disabled={!pages.length} onClick={()=>apply({selection:JSON.stringify(pages.map(({page,rotation})=>({page,rotation})) )})}>Use page layout</button></div>
  </Modal>;
}
