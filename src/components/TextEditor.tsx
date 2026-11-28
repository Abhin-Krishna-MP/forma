import { useRef, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { json } from '@codemirror/lang-json';
import { convert, download } from '../processing';
import { accepts, operations, type Format } from '../registry';

const readable = new Set<Format>(['txt','json','xml','yaml','html','md','csv','tsv']);
const types:Format[] = ['txt','json','xml','yaml','md','html','csv','tsv'];
const jsonMode = [json()];

export default function TextEditor() {
  const [source,setSource] = useState('');
  const [format,setFormat] = useState<Format>('txt');
  const [result,setResult] = useState('');
  const [outputName,setFilename] = useState('output.txt');
  const [operation,setOperation] = useState('text-count');
  const [status,setStatus] = useState('');
  const [running,setRunning] = useState(false);
  const task = useRef<AbortController>(null);
  const tools = operations.filter(tool => !tool.batch && !tool.execution && readable.has(tool.output) && accepts(tool,format) && ['Text & data','Documents'].includes(tool.category) && !tool.settings?.length);
  const active = tools.find(tool=>tool.id===operation) ?? tools[0];
  const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  async function transform() {
    if (!source.trim() || !active) { setStatus('Enter source text first.'); return; }
    const controller = new AbortController();
    task.current = controller;
    setRunning(true);
    try {
      const [output] = await convert({operation:active.id,inputs:[{file:new File([source],'source.'+format),format}],settings:{},name:'output'},controller.signal,setStatus);
      setResult(await output.blob.text());
      setFilename(output.name);
      setStatus('Conversion finished.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Conversion failed.'); }
    finally { task.current = null; setRunning(false); }
  }
  return <section className="page">
    <div className="page-intro"><h1>Text editor</h1><p>Edit, transform, and export text locally.</p></div>
    <div className="surface inspector editor-controls">
      <label>Input format<select value={format} onChange={event=>setFormat(event.target.value as Format)}>{types.map(item=><option key={item} value={item}>{item.toUpperCase()}</option>)}</select></label>
      <label>Operation<select value={active?.id ?? ''} onChange={event=>setOperation(event.target.value)}>{tools.map(tool=><option key={tool.id} value={tool.id}>{tool.title}</option>)}</select></label>
      {running ? <button className="secondary" onClick={()=>task.current?.abort()}>Cancel</button> : <button className="primary" onClick={()=>void transform()}>Transform</button>}
    </div>
    <div className="editor-panes">
      <div className="surface inspector"><h2>Input</h2><CodeMirror aria-label="Source text" value={source} theme={theme} extensions={format==='json'?jsonMode:[]} height="320px" onChange={setSource} /></div>
      <div className="surface inspector"><h2>Output</h2><CodeMirror aria-label="Result text" value={result} theme={theme} extensions={outputName.endsWith('.json')?jsonMode:[]} height="320px" onChange={setResult} />
        <div className="dialog-actions"><button className="secondary" disabled={!result} onClick={()=>void navigator.clipboard.writeText(result).then(()=>setStatus('Copied output.'),()=>setStatus('Clipboard access was declined.'))}>Copy</button><button className="secondary" disabled={!result} onClick={()=>download({name:outputName,blob:new Blob([result],{type:'text/plain'})})}>Download</button></div>
      </div>
    </div>
    <p role="status">{status}</p>
  </section>;
}
