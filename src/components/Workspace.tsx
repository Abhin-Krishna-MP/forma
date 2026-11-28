import { useEffect, useState } from 'react';
import { ArrowDown, ArrowLeftRight, ArrowRight, ArrowUp, Check, CloudUpload, Download, Eye, FilePlus2, LockKeyhole, Plus, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { accepts, basename, byId, formatBytes, formatNames, imageFormats, operations, type Format, type Operation, type Settings } from '../registry';
import { convert, download, type Input, type Output } from '../processing';
import { availableOperations, type Item, type WorkspaceModel } from '../use-workspace';
import { usePreferences } from '../preferences';
import { FilePreviewCard } from './FilePreviewCard';
import { ImageCrop } from './ImageCrop';
import { ArchiveExplorer } from './ArchiveExplorer';
import { audioFormats, CompareImages, MediaPreview, videoFormats } from './MediaPreview';
import { OutputPicker } from './OutputPicker';
import { PdfOrganizer } from './PdfOrganizer';
import { categoryIcon, categoryTone, FileGlyph, Modal } from './common';

function canPreview(format: Format) {
  return imageFormats.includes(format) || audioFormats.includes(format) || videoFormats.includes(format) || ['pdf', 'wav', 'mp3', 'txt', 'md', 'csv', 'tsv', 'json', 'xlsx','xml','yaml','html'].includes(format);
}

export function SettingsFields({ tool, settings, quality, update, worksheet = true }: { tool: Operation; settings: Settings; quality: number; update: (settings: Settings) => void; worksheet?: boolean }) {
  const textLabel = ({'pdf-fill':'Field values (JSON)','pdf-watermark':'Watermark text','pdf-header':'Header','text-replace':'Find text','table-rename':'Rename map (JSON)','table-xml':'Field paths','utility-verify':'Expected checksum','utility-rename':'Prefix or text to find'} as Record<string,string>)[tool.id] ?? 'Text';
  const replacementLabel = tool.id === 'pdf-header' ? 'Footer' : tool.id === 'utility-rename' ? 'Suffix or replacement' : 'Replace with';
  const selectionLabel = ({'video-crop':'Crop rectangle (x, y, width, height)','image-crop':'Crop rectangle (x, y, width, height)','pdf-combine':'File ranges (1:1-2; 2:3)','archive-unzip':'Entry paths, comma separated','archive-untar':'Entry paths, comma separated','native-rar-extract':'Entry paths, comma separated','native-7z-extract':'Entry paths, comma separated','table-columns':'Column names, comma separated','table-sort':'Column name','table-range':'Range, e.g. A1:D20','pdf-excel':'Column boundaries in PDF points, comma separated','table-xml':'Record path (root.rows.row)'} as Record<string,string>)[tool.id] ?? 'Selection';
  const countLabel = ({'native-pdf-compress':'Target size in KB (optional)','audio-split':'Seconds per segment','pdf-blank':'Blank pages','pdf-group':'Pages per group','image-contact':'Columns','image-gif':'Frame duration in milliseconds'} as Record<string,string>)[tool.id] ?? 'Count';
  const modes = tool.id.startsWith('ocr-') ? [['eng','English'],['mal','Malayalam']] : ({'image-resize':[['fit','Preserve aspect ratio'],['stretch','Stretch to exact dimensions']], 'image-flip':[['horizontal','Horizontal'],['vertical','Vertical']], 'text-case':[['uppercase','Uppercase'],['lowercase','Lowercase']], 'text-encoding':[['utf-8','UTF-8'],['windows-1252','Windows-1252'],['utf-16le','UTF-16 LE'],['utf-16be','UTF-16 BE'],['shift_jis','Shift JIS'],['gb18030','GB18030']], 'utility-rename':[['numbered','Numbered names'],['prefix-suffix','Add prefix and suffix'],['replace','Find and replace']]} as Record<string,string[][]>)[tool.id] ?? [];
  const numeric = [
    ['bitrate','Bitrate (kbps)',32,5000,1],['sampleRate','Sample rate (Hz)',8000,48000,1],
    ['channels','Channels (1 mono, 2 stereo)',1,2,1],['start','Start (seconds)',0,180,0.01],
    ['end','End (seconds)',0,180,0.01],['fps','Frames per second',1,60,1],
    ['rate','Playback or volume multiplier',0.1,4,0.1],['contrast','Image contrast (%)',50,200,1],
  ] as const;
  return <div className="settings-grid">
    {tool.settings?.includes('grayscale') && <label><span>Convert scan to grayscale</span><input type="checkbox" checked={settings.grayscale??false} onChange={event=>update({...settings,grayscale:event.target.checked})}/></label>}
    {tool.settings?.includes('password') && <label>PDF password<input type="password" autoComplete="off" value={settings.password ?? ''} maxLength={100} onChange={event=>update({...settings,password:event.target.value})} /></label>}
    {numeric.filter(([key]) => tool.settings?.includes(key)).map(([key,label,min,max,step]) => <label key={key}>{label}<input type="number" min={min} max={max} step={step} value={settings[key] ?? ''} onChange={event => update({...settings,[key]:event.target.value ? Number(event.target.value) : undefined})} /></label>)}

    {tool.settings?.includes('text') && <label>{textLabel}<input value={settings.text ?? ''} maxLength={16000} onChange={event => update({...settings,text:event.target.value})} /></label>}
    {tool.settings?.includes('replacement') && <label>{replacementLabel}<input value={settings.replacement ?? ''} maxLength={16000} onChange={event => update({...settings,replacement:event.target.value})} /></label>}
    {tool.settings?.includes('selection') && <label>{selectionLabel}<input value={settings.selection ?? ''} maxLength={16000} onChange={event => update({...settings,selection:event.target.value})} /></label>}
    {tool.settings?.includes('count') && <label>{countLabel}<input type="number" min="1" max="2000" value={settings.count ?? ''} onChange={event => update({...settings,count:event.target.value ? Number(event.target.value) : undefined})} /></label>}
    {tool.settings?.includes('mode') && !!modes.length && <label>{tool.id.startsWith('ocr-') ? 'Recognition language' : 'Mode'}<select value={settings.mode ?? modes[0][0]} onChange={event => update({...settings,mode:event.target.value})}>{modes.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>}

    {tool.settings?.includes('quality') && <label>Quality · {settings.quality ?? quality}%<input type="range" min="1" max="100" value={settings.quality ?? quality} onChange={event => update({ ...settings, quality: Number(event.target.value) })} /></label>}
    {tool.settings?.includes('width') && <label>{tool.id === 'pdf-crop' ? 'Margin (PDF points)' : tool.id === 'pdf-size' ? 'Width (PDF points)' : 'Width in pixels'}<input type="number" min="1" max="12000" placeholder="Original width" value={settings.width ?? ''} onChange={event => update({ ...settings, width: event.target.value ? Number(event.target.value) : undefined })} /></label>}
    {tool.settings?.includes('height') && <label>{tool.id==='pdf-size'?'Height (PDF points)':'Height in pixels'}<input type="number" min="1" max="12000" value={settings.height ?? ''} onChange={event=>update({...settings,height:event.target.value?Number(event.target.value):undefined})}/></label>}
    {tool.settings?.includes('background') && <label>Background color<input type="color" value={settings.background ?? '#ffffff'} onChange={event => update({ ...settings, background: event.target.value })} /></label>}
    {tool.settings?.includes('paper') && <label>Page size<select value={settings.paper ?? 'fit'} onChange={event => update({ ...settings, paper: event.target.value === 'a4' ? 'a4' : 'fit' })}><option value="fit">Fit to image</option><option value="a4">A4</option></select></label>}
    {tool.settings?.includes('pages') && <label>Pages<input placeholder="All pages, or e.g. 2, 1, 4-6" value={settings.pages ?? ''} onChange={event => update({ ...settings, pages: event.target.value, ...(tool.id === 'organize-pdf' && {selection:undefined}) })} /></label>}
    {tool.settings?.includes('rotation') && <label>Rotate pages<select value={settings.rotation ?? tool.defaults?.rotation ?? 0} onChange={event => update({ ...settings, rotation: Number(event.target.value), ...(tool.id === 'organize-pdf' && {selection:undefined}) })}>{[0, 90, 180, 270].map(value => <option key={value} value={value}>{value}°</option>)}</select></label>}
    {tool.settings?.includes('zoom') && <label>Render scale<select value={settings.zoom ?? 1.5} onChange={event => update({ ...settings, zoom: Number(event.target.value) })}>{[0.5, 1, 1.5, 2, 3].map(value => <option key={value} value={value}>{value}×</option>)}</select></label>}
    {worksheet && tool.settings?.includes('sheet') && <label>Worksheet<input placeholder="First worksheet" value={settings.sheet ?? ''} onChange={event => update({ ...settings, sheet: event.target.value })} /></label>}
  </div>;
}

function Preview({ input, close }: { input: Input & {editable?:boolean}; close: () => void }) {
  const [page, setPage] = useState(1);
  const [pageLimit, setPageLimit] = useState<number>();
  const [result, setResult] = useState<{ page: number; url?: string; text?: string; error?: string; rows?: string[][] }>();
  const [sheet,setSheet] = useState('');
  const [worksheet,setWorksheet] = useState('');
  const [zoom, setZoom] = useState(1);
  const [edited,setEdited] = useState<string>();
  const format = input.format;
  useEffect(() => {
    if (format !== 'pdf') return;
    const controller = new AbortController();
    void import('../pdf-render').then(module => module.pdfPageCount(input, controller.signal)).then(count => {
      if (!controller.signal.aborted) setPageLimit(count);
    }).catch(() => {});
    return () => controller.abort();
  }, [format, input]);
  useEffect(() => {
    let url: string | undefined;
    let disposed = false;
    const abort = new AbortController();
    async function load() {
      try {
        let source: Blob = input.file;
        if (format === 'pdf') {
          const [output] = await convert({ operation: 'pdf-png', inputs: [input], settings: { pages: String(page), zoom: 1.25 } }, abort.signal, () => {});
          source = output.blob;
        } else if (format === 'heic' || format === 'tiff') {
          const [output] = await convert({ operation: 'image-png', inputs: [input], settings: { width: 1000 } }, abort.signal, () => {});
          source = output.blob;
        }
        if (disposed) return;
        if (imageFormats.includes(format) || format === 'pdf') {
          url = URL.createObjectURL(source);
          setResult({ page, url });
        } else if (format === 'wav' || format === 'mp3') {
          url = URL.createObjectURL(source.slice(0, source.size, format === 'wav' ? 'audio/wav' : 'audio/mpeg'));
          setResult({ page, url });
        } else if (['csv','tsv','xlsx'].includes(format)) {
          if (format === 'xlsx') {
            const [output] = await convert({operation:'table-csv',inputs:[input],settings:{sheet:worksheet},name:'preview.csv'},abort.signal,()=>{});
            source=output.blob;
          }
          const {default:Papa}=await import('papaparse');
          const previewText=await source.slice(0,256_000).text();
          const parsed=Papa.parse<string[]>(previewText,{delimiter:format==='tsv'?'\t':',',preview:101,skipEmptyLines:true});
          if (!disposed) setResult({page,rows:parsed.data.map(row=>row.slice(0,50))});
        } else if (['txt', 'md', 'json','xml','yaml','html'].includes(format)) {
          const text = await source.slice(0, 36_000).text();
          if (!disposed) setResult({ page, text: text + (source.size > 36_000 ? '\n\n… Preview truncated' : '') });
        } else setResult({ page, error: 'A preview is unavailable for this format.' });
      } catch (error) {
        if (!disposed) setResult({ page, error: error instanceof Error ? error.message : 'This file could not be previewed.' });
      }
    }
    void load();
    return () => { disposed = true; abort.abort(); if (url) URL.revokeObjectURL(url); };
  }, [input, format, page, worksheet]);

  const current = result?.page === page ? result : undefined;
  return <Modal title={input.file.name} close={close} className="preview-modal">
    {format==='xlsx' && <form className="organizer-actions" onSubmit={event=>{event.preventDefault();setWorksheet(sheet.trim());}}><label className="field">Worksheet name<input value={sheet} placeholder="First worksheet" onChange={event=>setSheet(event.target.value)}/></label><button className="secondary">Preview worksheet</button></form>}
    <div className="preview-body" aria-live="polite">
      {!current && <p>Preparing preview…</p>}
      {current?.error && <p role="alert">{current.error}</p>}
      {current?.url && (format === 'wav' || format === 'mp3' ? <audio controls src={current.url} /> : <img src={current.url} alt={format === 'pdf' ? `Page ${page} preview` : 'Image preview'} style={{ width: `${zoom * 100}%`, maxWidth: 'none' }} />)}
      {current?.rows && <table className="sheet-preview"><caption>Preview · up to 101 rows and 50 columns</caption><tbody>{current.rows.map((row,index)=><tr key={index}>{row.map((cell,col)=><td key={col}>{cell}</td>)}</tr>)}</tbody></table>}
      {current?.text !== undefined && (input.editable
        ? <label className="field">Recognized text<textarea rows={14} className="ocr-text-editor" value={edited ?? current.text} onChange={event=>setEdited(event.target.value)}/></label>
        : <pre>{current.text}</pre>)}
    </div>
    {input.editable && current?.text !== undefined && <div className="dialog-actions"><button className="secondary" onClick={()=>void navigator.clipboard.writeText(edited ?? current.text ?? '').catch(()=>{})}>Copy recognized text</button><button className="primary" onClick={()=>download({name:input.file.name,blob:new Blob([edited ?? current.text ?? ''],{type:'text/plain'})})}>Download text</button></div>}
    {(format === 'pdf' || current?.url && imageFormats.includes(format)) && <div className="preview-controls">
      {format === 'pdf' && <><button className="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page}{pageLimit ? ` of ${pageLimit}` : ''}</span><button className="secondary" disabled={!current?.url || (pageLimit !== undefined && page >= pageLimit)} onClick={() => setPage(page + 1)}>Next</button></>}
      <label>Zoom <select value={zoom} onChange={event => setZoom(Number(event.target.value))}><option value={0.75}>75%</option><option value={1}>100%</option><option value={1.5}>150%</option><option value={2}>200%</option></select></label>
    </div>}
  </Modal>;
}

export function Workspace({ model, browse }: { model: WorkspaceModel; browse: () => void }) {
  const { items, operation, workflow, running, adding, notice } = model;
  const quality = usePreferences(state => state.quality);
  const [selection, setSelection] = useState('');
  const [outputPicker, setOutputPicker] = useState<Item>();
  const [apply, setApply] = useState('');
  const [preview, setPreview] = useState<Input & {editable?:boolean}>();
  const [organizer,setOrganizer] = useState<Item>();
  const [archive,setArchive] = useState<Item>();
  const [trimming,setTrimming] = useState<Item>();
  const [cropping,setCropping] = useState<Item>();
  const [comparison,setComparison] = useState<{input:Item;output:Output}>();
  const mediaPreview = preview && (audioFormats.includes(preview.format)||videoFormats.includes(preview.format));
  const [consent, setConsent] = useState<{ filenames: string[]; id?: string; audio:boolean; workflow:boolean }>();
  const [zipping, setZipping] = useState(false);
  const selected = items.find(item => item.id === selection) ?? items[0];
  const group = operation?.batch ? operation : workflow ? [byId.get(workflow.steps[0]?.operation)].find(tool=>tool?.batch) : undefined;
  const inspectorTool = group ?? byId.get(selected?.operation);
  const InspectorIcon = inspectorTool ? categoryIcon[inspectorTool.category] : SlidersHorizontal;
  const totalSize = items.reduce((sum, item) => sum + item.file.size, 0);
  const stepIndex = !items.length ? 0 : running || items.some(item => item.status === 'done') ? 2 : 1;
  const outputs = items.flatMap(item => item.outputs ?? []);
  const active = running || adding || zipping;
  const waiting = items.filter(item => item.status !== 'done').length;
  const hasTarget = Boolean(group || workflow || items.some(item => item.operation && item.status !== 'done'));
  const canRun = Boolean(items.length && waiting && hasTarget && !active);

  function start(id?: string) {
    const workflowUpload = workflow?.steps.some(step=>byId.get(step.operation)?.execution==='server') ?? false;
    const uploads = items.filter(item => (id ? item.id === id : item.status !== 'done') && (workflowUpload || (group ?? byId.get(item.operation))?.execution === 'server'));
    const filenames = uploads.map(item => item.file.name);
    if (filenames.length) setConsent({filenames,id,workflow:workflowUpload,audio:!workflowUpload && uploads.every(item=>(group ?? byId.get(item.operation))?.category==='Audio')});
    else void model.run(quality,id);
  }

  function selectOperation(id: string, value: string) {
    model.update(id, { operation: value, settings: {}, status: 'ready', message: undefined, outputs: undefined });
  }

  async function downloadZip() {
    setZipping(true);
    try {
      const inputs = outputs.map(output => ({ file: new File([output.blob], output.name, { type: output.blob.type }), format: 'file' as const }));
      const [result] = await convert({ operation: 'create-zip', inputs, settings: {}, name: 'forma-results' }, new AbortController().signal, () => {});
      download(result);
    } catch (error) {
      model.setNotice(error instanceof Error ? error.message : 'The ZIP could not be created.');
    } finally {
      setZipping(false);
    }
  }

  function continueWith(output: Output) {
    model.choose();
    void model.addFiles([new File([output.blob], output.name, { type: output.blob.type })], null);
  }

  return <section className="page workspace">
    <div className="page-intro workspace-intro"><div><h1>{workflow?.name ?? operation?.title ?? 'Convert files'}</h1><p>{operation?.description ?? (workflow ? 'Apply your saved steps to each compatible file.' : 'Choose an output for each file, then start converting.')}</p></div>
      {(operation || workflow) && <button className="secondary" disabled={active} onClick={() => { model.choose(); if (group || workflow) items.forEach(item => selectOperation(item.id, availableOperations(item.format).find(tool => tool.accepts !== 'any')?.id ?? '')); }}>Universal convert</button>}
    </div>
    <ol className="workspace-steps" aria-label="Conversion stages">
      {['Add files', 'Choose output', 'Get results'].map((step,index) => <li key={step} aria-current={index === stepIndex ? 'step' : undefined} className={index < stepIndex ? 'step-completed' : ''}><span aria-hidden="true">{index < stepIndex ? <Check size={13} /> : index + 1}</span>{step}</li>)}
    </ol>
    {notice && <div className="notice" role="status">{notice}<button className="icon-button" onClick={() => model.setNotice('')} aria-label="Dismiss notice"><X size={16} /></button></div>}
    {!items.length ? <button className="workspace-drop" disabled={adding} onClick={browse}>
      <span className="workspace-drop-icon"><CloudUpload size={30} strokeWidth={1.65} /></span><strong>{adding ? 'Checking files…' : 'Drop your files here'}</strong><span>{inspectorTool && inspectorTool.accepts !== 'any' ? inspectorTool.accepts.map(item => item.toUpperCase()).join(' · ') : 'Add one or more files to get started'}</span><span className="primary">Browse files <ArrowRight size={16} /></span>
    </button> : <div className="work-grid">
      <div className="file-panel surface">
        <div className="panel-heading"><div><h2>Files <span className="count-badge">{items.length}</span></h2><small>{formatBytes(totalSize)} total</small></div><button className="secondary" disabled={active} onClick={browse}><Plus size={16} /> Add files</button></div>
        {items.length > 1 && !group && !workflow && <div className="apply-row">
          <label>Apply to compatible files<select value={apply} disabled={active} onChange={event => setApply(event.target.value)}><option value="">Choose an operation</option>{operations.filter(tool => !tool.batch && items.some(item => availableOperations(item.format).includes(tool))).map(tool => <option key={tool.id} value={tool.id}>{tool.title}</option>)}</select></label>
          <button className="secondary" disabled={!apply || active} onClick={() => {
            const tool = byId.get(apply);
            if (!tool) return;
            const matches = items.filter(item => availableOperations(item.format).includes(tool));
            matches.forEach(item => selectOperation(item.id, tool.id));
            model.setNotice(matches.length === items.length ? `Applied to ${matches.length} files.` : `Applied to ${matches.length} files. Incompatible: ${items.filter(item => !matches.includes(item)).map(item => item.file.name).join(', ')}.`);
          }}>Apply</button>
        </div>}
        <ul className="file-list">
          {items.map((item, index) => {
            const target = group ?? byId.get(workflow?.steps[0]?.operation ?? item.operation);
            const resultTool = workflow ? byId.get(workflow.steps.at(-1)?.operation ?? '') : target;
            const uploaded = workflow ? workflow.steps.some(step => byId.get(step.operation)?.execution === 'server') : target?.execution === 'server';
            const sourceSize = group ? totalSize : item.file.size;
            const incompatible = Boolean(target && !accepts(target, item.format)) || Boolean((operation || workflow) && !target);
            return <li key={item.id} className={selected?.id === item.id ? 'is-selected' : ''}>
              <div className="file-row">
                <button className="file-select" onClick={() => setSelection(item.id)} aria-pressed={selected?.id === item.id} title={item.file.name}><FileGlyph format={item.format} /><span><strong>{item.file.name}</strong><small>{item.format === 'file' ? 'File' : item.format.toUpperCase()} · {formatBytes(item.file.size)}</small></span></button>
                <div className="file-actions">
                  {(item.format==='zip'||item.format==='tar') && !active && <button className="icon-button" aria-label={`Explore ${item.file.name}`} onClick={()=>setArchive(item)}><Eye size={17}/></button>}
                  {canPreview(item.format) && <button className="icon-button" aria-label={`Preview ${item.file.name}`} onClick={() => setPreview(item)}><Eye size={17} /></button>}
                  {items.length > 1 && <><button className="icon-button" aria-label={`Move ${item.file.name} up`} disabled={active || index === 0} onClick={() => model.move(item.id, -1)}><ArrowUp size={16} /></button><button className="icon-button" aria-label={`Move ${item.file.name} down`} disabled={active || index === items.length - 1} onClick={() => model.move(item.id, 1)}><ArrowDown size={16} /></button></>}
                  <button className="icon-button" aria-label={`Remove ${item.file.name}`} disabled={active} onClick={() => model.remove(item.id)}><X size={17} /></button>
                </div>
              </div>
              {!group && !workflow && <div className="output-select"><label className="format-label"><ArrowRight size={15} /><span className="sr-only">Output for {item.file.name}</span><select disabled={active} value={item.operation} onChange={event => selectOperation(item.id, event.target.value)}><option value="">Choose output format</option>{availableOperations(item.format).map(tool => <option key={tool.id} value={tool.id}>{formatNames[tool.output]} · {tool.title}</option>)}</select></label>
                <button className="icon-button output-search" aria-label={`Search output tools for ${item.file.name}`} title="Search compatible tools" disabled={active} onClick={() => setOutputPicker(item)}><Search size={16} /></button>
              </div>}
              {(item.status !== 'ready' || incompatible) && <div className={`file-state state-${incompatible ? 'failed' : item.status}`} role="status">
                {item.status === 'processing' && <span className="spinner" />}
                {item.status === 'done' && <Check size={15} />}
                {incompatible ? 'This file is incompatible with the selected operation.' : item.message ?? (item.status === 'done' ? 'Completed' : item.status)}
                {(item.status === 'failed' || item.status === 'cancelled') && !group && !incompatible && target && <button className="text-button" disabled={active} onClick={() => start(item.id)}><RotateCcw size={13} /> Retry</button>}
              </div>}
              {item.outputs?.map(output => {
                const saving = Math.round((1 - output.blob.size / sourceSize) * 100);
                return <div className="result-row" key={output.name}>
                  <span className="result-mark" aria-hidden="true"><Check size={16} /></span>
                  <span className="result-details"><strong>{output.name}</strong><small>{formatBytes(output.blob.size)} from {formatBytes(sourceSize)} · {uploaded ? 'Server processed' : 'On your device'}</small>{saving > 0 && <span className="result-savings">{saving}% smaller</span>}</span>
                  {!group && resultTool && imageFormats.includes(item.format) && imageFormats.includes(resultTool.output) && <button className="icon-button" aria-label={`Compare ${output.name} with original`} title="Compare with original" onClick={() => setComparison({ input: item, output })}><ArrowLeftRight size={16} /></button>}
                  {resultTool && canPreview(resultTool.output) && <button className="icon-button" aria-label={`Preview ${output.name}`} title="Preview result" onClick={() => setPreview({ file: new File([output.blob], output.name, { type: output.blob.type }), format: resultTool.output, editable: resultTool.category === 'OCR & scanning' && resultTool.output === 'txt' })}><Eye size={16} /></button>}
                  <button className="icon-button" aria-label={`Continue with ${output.name}`} title="Use result as input" disabled={active} onClick={() => continueWith(output)}><ArrowLeftRight size={16} /></button>
                  <button className="icon-button result-download" aria-label={`Download ${output.name}`} title="Download result" onClick={() => download(output)}><Download size={17} /></button>
                </div>;
              })}
            </li>;
          })}
        </ul>
      </div>
      <aside className="inspector surface workspace-inspector">
        <div className="inspector-heading" data-tone={inspectorTool ? categoryTone[inspectorTool.category] : 'blue'}><span className="tool-icon"><InspectorIcon size={19} /></span><div><h2>{workflow ? 'Steps' : 'Output settings'}</h2>{inspectorTool && !workflow && <small>{inspectorTool.title}</small>}</div></div>
        {workflow ? <ol>{workflow.steps.map((step, index) => <li key={index}>{byId.get(step.operation)?.title}</li>)}</ol> :
          inspectorTool && selected ? <fieldset disabled={active}>
            <label>Output filename<input value={group ? model.groupName : selected.name} placeholder={group && items.length > 1 ? group.id : basename(selected.file.name)} onChange={event => group ? model.setGroupName(event.target.value) : model.update(selected.id, { name: event.target.value })} /></label>
            {!group && !workflow && inspectorTool.settings?.includes('start') && inspectorTool.settings.includes('end') && <div className="dialog-actions"><button className="secondary" onClick={()=>setTrimming(selected)}>Choose time range</button></div>}
            {!group && !workflow && inspectorTool.id === 'image-crop' && <div className="dialog-actions"><button className="secondary" onClick={()=>setCropping(selected)}>Select crop on image</button></div>}
            {!group && !workflow && inspectorTool.id === 'organize-pdf' && <div className="dialog-actions"><button className="secondary" onClick={()=>setOrganizer(selected)}>Visual page organizer</button></div>}
            {!!inspectorTool.settings?.length && <details><summary>Advanced settings</summary><SettingsFields tool={inspectorTool} settings={group ? model.groupSettings : selected.settings} quality={quality} worksheet={selected.format === 'xlsx'} update={settings => group ? model.setGroupSettings(settings) : model.update(selected.id, { settings })} /></details>}
            {inspectorTool.warning && <p className="inspector-note">{inspectorTool.warning}</p>}
          </fieldset> : <p className="inspector-note">Choose an output format to see its settings.</p>}
        {selected && canPreview(selected.format) && !running && <FilePreviewCard key={selected.id} input={selected} open={() => setPreview(selected)} />}
        <div className="inspector-local"><LockKeyhole size={15} /> {inspectorTool?.execution === 'server' ? 'Server upload required' : 'On-device processing'}</div>
      </aside>
    </div>}
    {items.length > 0 && <div className="action-bar surface"><button className="secondary clear-session" disabled={active} onClick={model.clear}><FilePlus2 size={16} /> New session</button>
      <div className="action-buttons">
        {outputs.length > 1 && <button className="secondary" disabled={active} onClick={() => void downloadZip()}><Download size={17} />{zipping ? 'Packing…' : 'Download ZIP'}</button>}
        {running ? <button className="primary" onClick={model.cancel}>Cancel conversion</button> : outputs.length === 1 && !waiting ? <button className="primary" onClick={() => download(outputs[0])}><Download size={17} /> Download result</button> : waiting > 0 && <button className="primary" disabled={!canRun} onClick={() => start()}>{workflow ? 'Run workflow' : `Convert ${waiting} ${waiting === 1 ? 'file' : 'files'}`}<ArrowRight size={16} /></button>}
      </div>
    </div>}
    {consent && <Modal title={consent.audio ? "Upload audio for conversion?" : "Upload files for conversion?"} close={() => setConsent(undefined)}>
      <p>{consent.workflow ? 'This workflow sends input or intermediate files to the configured processing server. The workflow input is ' + consent.filenames.join(', ') + '.' : 'Forma will send ' + consent.filenames.join(', ') + ' to this deployment’s processing server.'} The worker deletes input after processing. Forma requests deletion of the server result after downloading it. Results expire within one hour.</p>
      <div className="dialog-actions"><button className="secondary" onClick={() => setConsent(undefined)}>Cancel</button><button className="primary" onClick={() => { void model.run(quality, consent.id, true); setConsent(undefined); }}>Upload and convert</button></div>
    </Modal>}
    {outputPicker && <OutputPicker filename={outputPicker.file.name} options={availableOperations(outputPicker.format)} value={outputPicker.operation} close={() => setOutputPicker(undefined)} choose={tool => { selectOperation(outputPicker.id, tool.id); setSelection(outputPicker.id); setOutputPicker(undefined); }} />}
    {organizer && <PdfOrganizer input={organizer} previous={organizer.operation === 'organize-pdf' ? organizer.settings : {}} close={()=>setOrganizer(undefined)} apply={settings=>{model.update(organizer.id,{operation:'organize-pdf',settings,status:'ready',outputs:undefined});setOrganizer(undefined);}} />}
    {archive && <ArchiveExplorer input={archive} close={()=>setArchive(undefined)} select={selection=>{model.choose();model.update(archive.id,{operation:archive.format==='tar'?'archive-untar':'archive-unzip',settings:{selection},status:'ready',outputs:undefined});setArchive(undefined);}} />}
    {trimming && <MediaPreview input={trimming} settings={trimming.settings} close={()=>setTrimming(undefined)} apply={settings=>{model.update(trimming.id,{settings,status:'ready',outputs:undefined});setTrimming(undefined);}} />}
    {cropping && <ImageCrop input={cropping} initial={cropping.settings.selection} close={()=>setCropping(undefined)} apply={selection=>{model.update(cropping.id,{settings:{...cropping.settings,selection},status:'ready',outputs:undefined});setCropping(undefined);}}/>}
    {comparison && <CompareImages {...comparison} close={()=>setComparison(undefined)}/>}
    {preview && (mediaPreview ? <MediaPreview input={preview} close={()=>setPreview(undefined)} /> : <Preview input={preview} close={()=>setPreview(undefined)} />)}
  </section>;
}
