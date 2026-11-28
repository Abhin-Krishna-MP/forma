import { useEffect, useState } from 'react';
import { ArrowDown, ArrowLeftRight, ArrowRight, ArrowUp, Check, CloudUpload, Download, Eye, FilePlus2, LockKeyhole, Plus, RotateCcw, X } from 'lucide-react';
import { accepts, basename, byId, formatBytes, formatNames, imageFormats, operations, type Format, type Operation, type Settings } from '../registry';
import { convert, download, type Input, type Output } from '../processing';
import { availableOperations, type WorkspaceModel } from '../use-workspace';
import { usePreferences } from '../preferences';
import { FileGlyph, Modal } from './common';

function canPreview(format: Format) {
  return imageFormats.includes(format) || ['pdf', 'wav', 'mp3', 'txt', 'md', 'csv', 'tsv', 'json', 'xlsx'].includes(format);
}

export function SettingsFields({ tool, settings, quality, update, worksheet = true }: { tool: Operation; settings: Settings; quality: number; update: (settings: Settings) => void; worksheet?: boolean }) {
  return <div className="settings-grid">
    {tool.settings?.includes('quality') && <label>Quality · {settings.quality ?? quality}%<input type="range" min="1" max="100" value={settings.quality ?? quality} onChange={event => update({ ...settings, quality: Number(event.target.value) })} /></label>}
    {tool.settings?.includes('width') && <label>Width in pixels<input type="number" min="1" max="12000" placeholder="Original width" value={settings.width ?? ''} onChange={event => update({ ...settings, width: event.target.value ? Number(event.target.value) : undefined })} /></label>}
    {tool.settings?.includes('background') && tool.output === 'jpg' && <label>Background color<input type="color" value={settings.background ?? '#ffffff'} onChange={event => update({ ...settings, background: event.target.value })} /></label>}
    {tool.settings?.includes('paper') && <label>Page size<select value={settings.paper ?? 'fit'} onChange={event => update({ ...settings, paper: event.target.value === 'a4' ? 'a4' : 'fit' })}><option value="fit">Fit to image</option><option value="a4">A4</option></select></label>}
    {tool.settings?.includes('pages') && <label>Pages<input placeholder="All pages, or e.g. 2, 1, 4-6" value={settings.pages ?? ''} onChange={event => update({ ...settings, pages: event.target.value })} /></label>}
    {tool.settings?.includes('rotation') && <label>Rotate pages<select value={settings.rotation ?? 0} onChange={event => update({ ...settings, rotation: Number(event.target.value) })}>{[0, 90, 180, 270].map(value => <option key={value} value={value}>{value}°</option>)}</select></label>}
    {tool.settings?.includes('zoom') && <label>Render scale<select value={settings.zoom ?? 1.5} onChange={event => update({ ...settings, zoom: Number(event.target.value) })}>{[0.5, 1, 1.5, 2, 3].map(value => <option key={value} value={value}>{value}×</option>)}</select></label>}
    {worksheet && tool.settings?.includes('sheet') && <label>Worksheet<input placeholder="First worksheet" value={settings.sheet ?? ''} onChange={event => update({ ...settings, sheet: event.target.value })} /></label>}
  </div>;
}

function Preview({ input, close }: { input: Input; close: () => void }) {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ page: number; url?: string; text?: string; error?: string }>();
  const [zoom, setZoom] = useState(1);
  const format = input.format;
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
        }
        if (disposed) return;
        if (imageFormats.includes(format) || format === 'pdf') {
          url = URL.createObjectURL(source);
          setResult({ page, url });
        } else if (format === 'wav' || format === 'mp3') {
          url = URL.createObjectURL(source.slice(0, source.size, format === 'wav' ? 'audio/wav' : 'audio/mpeg'));
          setResult({ page, url });
        } else if (['txt', 'md', 'csv', 'tsv', 'json'].includes(format)) {
          const text = await source.slice(0, 36_000).text();
          if (!disposed) setResult({ page, text: text + (source.size > 36_000 ? '\n\n… Preview truncated' : '') });
        } else if (format === 'xlsx') {
          const [output] = await convert({ operation: 'table-csv', inputs: [input], settings: {} }, abort.signal, () => {});
          const text = await output.blob.slice(0, 36_000).text();
          if (!disposed) setResult({ page, text });
        } else setResult({ page, error: 'A preview is unavailable for this format.' });
      } catch (error) {
        if (!disposed) setResult({ page, error: error instanceof Error ? error.message : 'This file could not be previewed.' });
      }
    }
    void load();
    return () => { disposed = true; abort.abort(); if (url) URL.revokeObjectURL(url); };
  }, [input, format, page]);

  const current = result?.page === page ? result : undefined;
  return <Modal title={input.file.name} close={close} className="preview-modal">
    <div className="preview-body" aria-live="polite">
      {!current && <p>Preparing preview…</p>}
      {current?.error && <p role="alert">{current.error}</p>}
      {current?.url && (format === 'wav' || format === 'mp3' ? <audio controls src={current.url} /> : <img src={current.url} alt={format === 'pdf' ? `Page ${page} preview` : 'Image preview'} style={{ width: `${zoom * 100}%`, maxWidth: 'none' }} />)}
      {current?.text !== undefined && <pre>{current.text}</pre>}
    </div>
    {(format === 'pdf' || current?.url && imageFormats.includes(format)) && <div className="preview-controls">
      {format === 'pdf' && <><button className="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page}</span><button className="secondary" disabled={!current?.url} onClick={() => setPage(page + 1)}>Next</button></>}
      <label>Zoom <select value={zoom} onChange={event => setZoom(Number(event.target.value))}><option value={0.75}>75%</option><option value={1}>100%</option><option value={1.5}>150%</option><option value={2}>200%</option></select></label>
    </div>}
  </Modal>;
}

export function Workspace({ model, browse }: { model: WorkspaceModel; browse: () => void }) {
  const { items, operation, workflow, running, adding, notice } = model;
  const quality = usePreferences(state => state.quality);
  const [selection, setSelection] = useState('');
  const [apply, setApply] = useState('');
  const [preview, setPreview] = useState<Input>();
  const [consent, setConsent] = useState<{ filenames: string[]; id?: string }>();
  const [zipping, setZipping] = useState(false);
  const selected = items.find(item => item.id === selection) ?? items[0];
  const group = operation?.batch ? operation : undefined;
  const inspectorTool = group ?? byId.get(selected?.operation);
  const outputs = items.flatMap(item => item.outputs ?? []);
  const active = running || adding || zipping;
  const waiting = items.filter(item => item.status !== 'done').length;
  const hasTarget = Boolean(group || workflow || items.some(item => item.operation && item.status !== 'done'));
  const canRun = Boolean(items.length && waiting && hasTarget && !active);

  function start(id?: string) {
    const filenames = items.filter(item => (id ? item.id === id : item.status !== 'done') && byId.get(item.operation)?.execution === 'server').map(item => item.file.name);
    if (!group && !workflow && filenames.length) setConsent({ filenames, id });
    else void model.run(quality, id);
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
    {notice && <div className="notice" role="status">{notice}<button className="icon-button" onClick={() => model.setNotice('')} aria-label="Dismiss notice"><X size={16} /></button></div>}
    {!items.length ? <button className="workspace-drop" disabled={adding} onClick={browse}>
      <CloudUpload size={43} strokeWidth={1.4} /><strong>{adding ? 'Checking files…' : 'Drop your files here'}</strong><span>or click to browse</span>
      {inspectorTool && <small>{inspectorTool.accepts === 'any' ? 'Any file format' : inspectorTool.accepts.map(item => item.toUpperCase()).join(' · ')}</small>}
    </button> : <div className="work-grid">
      <div className="file-panel surface">
        <div className="panel-heading"><h2>Files <span>{items.length}</span></h2><button className="secondary" disabled={active} onClick={browse}><Plus size={16} /> Add files</button></div>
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
            const incompatible = Boolean(target && !accepts(target, item.format)) || Boolean((operation || workflow) && !target);
            return <li key={item.id} className={selected?.id === item.id ? 'is-selected' : ''}>
              <div className="file-row">
                <button className="file-select" onClick={() => setSelection(item.id)} aria-pressed={selected?.id === item.id} title={item.file.name}><FileGlyph format={item.format} /><span><strong>{item.file.name}</strong><small>{item.format === 'file' ? 'File' : item.format.toUpperCase()} · {formatBytes(item.file.size)}</small></span></button>
                <div className="file-actions">
                  {canPreview(item.format) && <button className="icon-button" aria-label={`Preview ${item.file.name}`} onClick={() => setPreview(item)}><Eye size={17} /></button>}
                  {items.length > 1 && <><button className="icon-button" aria-label={`Move ${item.file.name} up`} disabled={active || index === 0} onClick={() => model.move(item.id, -1)}><ArrowUp size={16} /></button><button className="icon-button" aria-label={`Move ${item.file.name} down`} disabled={active || index === items.length - 1} onClick={() => model.move(item.id, 1)}><ArrowDown size={16} /></button></>}
                  <button className="icon-button" aria-label={`Remove ${item.file.name}`} disabled={active} onClick={() => model.remove(item.id)}><X size={17} /></button>
                </div>
              </div>
              {!group && !workflow && <label className="format-label"><ArrowRight size={15} /><span className="sr-only">Output for {item.file.name}</span><select disabled={active} value={item.operation} onChange={event => selectOperation(item.id, event.target.value)}><option value="">Choose output format</option>{availableOperations(item.format).map(tool => <option key={tool.id} value={tool.id}>{formatNames[tool.output]} · {tool.title}</option>)}</select></label>}
              {(item.status !== 'ready' || incompatible) && <div className={`file-state state-${incompatible ? 'failed' : item.status}`} role="status">
                {item.status === 'processing' && <span className="spinner" />}
                {item.status === 'done' && <Check size={15} />}
                {incompatible ? 'This file is incompatible with the selected operation.' : item.message ?? (item.status === 'done' ? 'Completed' : item.status)}
                {(item.status === 'failed' || item.status === 'cancelled') && !group && !incompatible && target && <button className="text-button" disabled={active} onClick={() => start(item.id)}><RotateCcw size={13} /> Retry</button>}
              </div>}
              {item.outputs?.map(output => <div className="result-row" key={output.name}>
                <span><strong>{output.name}</strong><small>{formatBytes(output.blob.size)} · {target?.execution === 'server' ? 'Server processed' : 'On your device'}</small></span>
                {target && canPreview(target.output) && !workflow && <button className="icon-button" aria-label={`Preview ${output.name}`} onClick={() => setPreview({ file: new File([output.blob], output.name, { type: output.blob.type }), format: target.output })}><Eye size={16} /></button>}
                <button className="icon-button" aria-label={`Continue with ${output.name}`} disabled={active} onClick={() => continueWith(output)}><ArrowLeftRight size={16} /></button>
                <button className="icon-button" aria-label={`Download ${output.name}`} onClick={() => download(output)}><Download size={17} /></button>
              </div>)}
            </li>;
          })}
        </ul>
      </div>
      <aside className="inspector surface">
        <h2>{workflow ? 'Steps' : 'Output settings'}</h2>
        {workflow ? <ol>{workflow.steps.map((step, index) => <li key={index}>{byId.get(step.operation)?.title}</li>)}</ol> :
          inspectorTool && selected ? <fieldset disabled={active}>
            <label>Output filename<input value={group ? model.groupName : selected.name} placeholder={group && items.length > 1 ? group.id : basename(selected.file.name)} onChange={event => group ? model.setGroupName(event.target.value) : model.update(selected.id, { name: event.target.value })} /></label>
            {!!inspectorTool.settings?.length && <details><summary>Advanced settings</summary><SettingsFields tool={inspectorTool} settings={group ? model.groupSettings : selected.settings} quality={quality} worksheet={selected.format === 'xlsx'} update={settings => group ? model.setGroupSettings(settings) : model.update(selected.id, { settings })} /></details>}
            {inspectorTool.warning && <p className="inspector-note">{inspectorTool.warning}</p>}
          </fieldset> : <p className="inspector-note">Choose an output format to see its settings.</p>}
        <div className="inspector-local"><LockKeyhole size={15} /> {inspectorTool?.execution === 'server' ? 'Server upload required' : 'On-device processing'}</div>
      </aside>
    </div>}
    {items.length > 0 && <div className="action-bar surface"><button className="secondary clear-session" disabled={active} onClick={model.clear}><FilePlus2 size={16} /> New session</button>
      <div className="action-buttons">
        {outputs.length > 1 && <button className="secondary" disabled={active} onClick={() => void downloadZip()}><Download size={17} />{zipping ? 'Packing…' : 'Download ZIP'}</button>}
        {running ? <button className="primary" onClick={model.cancel}>Cancel conversion</button> : outputs.length === 1 && !waiting ? <button className="primary" onClick={() => download(outputs[0])}><Download size={17} /> Download result</button> : waiting > 0 && <button className="primary" disabled={!canRun} onClick={() => start()}>{workflow ? 'Run workflow' : `Convert ${waiting} ${waiting === 1 ? 'file' : 'files'}`}<ArrowRight size={16} /></button>}
      </div>
    </div>}
    {consent && <Modal title="Upload audio for conversion?" close={() => setConsent(undefined)}>
      <p>Forma will send {consent.filenames.join(', ')} to this deployment’s audio server. The worker deletes input after processing. Forma requests deletion of the server result after downloading it. Results expire within one hour.</p>
      <div className="dialog-actions"><button className="secondary" onClick={() => setConsent(undefined)}>Cancel</button><button className="primary" onClick={() => { void model.run(quality, consent.id, true); setConsent(undefined); }}>Upload and convert</button></div>
    </Modal>}
    {preview && <Preview input={preview} close={() => setPreview(undefined)} />}
  </section>;
}
