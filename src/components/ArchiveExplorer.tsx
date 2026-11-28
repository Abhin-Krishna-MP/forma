import { useEffect, useState } from 'react';
import { convert, download, type Input } from '../processing';
import { formatBytes } from '../registry';
import { Modal } from './common';

type Entry = {path:string;size:number;compressed:number};
export function ArchiveExplorer({input,close,select}:{input:Input;close:()=>void;select:(paths:string)=>void}) {
  const [entries,setEntries]=useState<Entry[]>([]);
  const [selected,setSelected]=useState<string[]>([]);
  const [status,setStatus]=useState('Reading archive…');
  const [query,setQuery]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    void convert({operation:'archive-list',inputs:[input],settings:{}},controller.signal,()=>{})
      .then(async ([output])=>JSON.parse(await output.blob.text()) as Entry[])
      .then(files=>{if(!controller.signal.aborted){setEntries(files);setStatus(files.length?'' :'The archive contains no regular files.');}})
      .catch((error:unknown)=>{if(!controller.signal.aborted)setStatus(error instanceof Error?error.message:'The archive could not be opened.');});
    return ()=>controller.abort();
  },[input]);
  const operation=input.format==='zip'?'archive-unzip':'archive-untar';
  const visible=entries.filter(entry=>entry.path.toLowerCase().includes(query.toLowerCase()));
  async function fetchEntry(path:string) {
    setStatus('Extracting entry…');
    try {
      const [output]=await convert({operation,inputs:[input],settings:{selection:JSON.stringify([path])}},AbortSignal.timeout(60_000),()=>{});
      download(output);
      setStatus('Download ready.');
    } catch(error) { setStatus(error instanceof Error?error.message:'Extraction failed.'); }
  }
  return <Modal title="Archive contents" close={close} className="preview-modal">
    <label className="field">Filter entries<input value={query} onChange={event=>setQuery(event.target.value)} /></label>
    <p role="status">{status || `${visible.length} of ${entries.length} entries · ${selected.length} selected`}</p>
    <ul className="surface archive-list">{visible.map(entry=><li key={entry.path}>
      <label><input type="checkbox" checked={selected.includes(entry.path)} onChange={event=>setSelected(event.target.checked?[...selected,entry.path]:selected.filter(path=>path!==entry.path))} /><span>{entry.path}</span></label>
      <small>{formatBytes(entry.size)}</small><button className="secondary" onClick={()=>void fetchEntry(entry.path)}>Download</button>
    </li>)}</ul>
    <div className="dialog-actions"><button className="secondary" onClick={close}>Close</button><button className="primary" disabled={!selected.length || selected.length>128} onClick={()=>select(JSON.stringify(selected))}>Use selected files</button></div>
  </Modal>;
}
