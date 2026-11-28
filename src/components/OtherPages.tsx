import { ArrowDown, ArrowRight, ArrowUp, Clock3, Download, FileText, Image, Plus, Search, Sheet, Trash2, Workflow as WorkflowIcon } from 'lucide-react';
import { useState } from 'react';
import { usePreferences, type HistoryEntry, type Workflow } from '../preferences';
import { download, type Output } from '../processing';
import { accepts, byId, formatBytes, operations, toolAvailable, type Format } from '../registry';
import { SettingsFields } from './Workspace';
import { Modal } from './common';

export function HistoryPage({ entries, available, remove, clear }: { entries: HistoryEntry[]; available: Map<string, Output[]>; remove: (id: string) => void; clear: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [query, setQuery] = useState('');
  const normalized = query.trim().toLowerCase();
  const visible = entries.filter(entry => [entry.filename, entry.tool, entry.output].some(value => value.toLowerCase().includes(normalized)));
  return <section className="page">
    <div className="page-intro workspace-intro"><div><h1>History</h1><p>Conversion details stored in this browser.</p></div>{entries.length > 0 && <button className="secondary" onClick={() => setConfirm(true)}><Trash2 size={16} /> Clear history</button>}</div>
    {!!entries.length && <label className="inline-search history-search"><Search size={18} /><input type="search" aria-label="Search conversion history" placeholder="Search filename or tool…" value={query} onChange={event => setQuery(event.target.value)} /></label>}
    {visible.length ? <ul className="history-list surface history-entries">{visible.map(entry => <li key={entry.id}>
      <span className="tool-icon"><FileText size={19}/></span>
      <div><strong>{entry.filename}</strong><span>{entry.tool} <ArrowRight size={13} /> {entry.output}</span><small>{new Date(entry.time).toLocaleString()} · {formatBytes(entry.inputSize)} → {formatBytes(entry.outputSize)}</small></div>
      <div className="history-actions">{available.has(entry.id) ? available.get(entry.id)!.map(output => <button key={output.name} className="icon-button" title={output.name} aria-label={`Download ${output.name}`} onClick={() => download(output)}><Download size={17} /></button>) : <small>Result expired</small>}<button className="icon-button" aria-label={`Delete history for ${entry.filename}`} onClick={() => remove(entry.id)}><Trash2 size={17} /></button></div>
    </li>)}</ul> : <div className="empty-state surface"><Clock3 size={26} /><strong>{normalized ? 'No matching conversions' : 'No conversion history'}</strong>{normalized ? <button className="text-button" onClick={() => setQuery('')}>Clear search</button> : <p>Completed operations appear here when history is enabled.</p>}</div>}
    {confirm && <Modal title="Clear conversion history?" close={() => setConfirm(false)}><p>This removes saved filenames and conversion details from this browser.</p><div className="dialog-actions"><button className="secondary" onClick={() => setConfirm(false)}>Cancel</button><button className="primary" onClick={() => { clear(); setConfirm(false); }}>Clear history</button></div></Modal>}
  </section>;
}

export function PreferencesPage() {
  const options = usePreferences();
  return <section className="page">
    <div className="page-intro"><h1>Settings</h1><p>Preferences are saved in this browser.</p></div>
    <div className="surface preferences">
      <label><span><strong>Color theme</strong><small>Choose how Forma looks.</small></span><select value={options.theme} onChange={event => options.setTheme(event.target.value as typeof options.theme)}><option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option></select></label>
      <label><span><strong>Keep conversion history</strong><small>Save filenames and conversion details on this device.</small></span><input type="checkbox" checked={options.historyEnabled} onChange={event => options.setHistory(event.target.checked)} /></label>
      <label><span><strong>Default image quality</strong><small>Used for JPEG and WebP. Current value {options.quality}%.</small></span><input type="range" min="1" max="100" value={options.quality} onChange={event => options.setQuality(Number(event.target.value))} /></label>
    </div>
  </section>;
}

const chainTools = operations.filter(tool => !tool.settings?.includes('password'));
const newFlow = (): Workflow => ({ id: crypto.randomUUID(), name: '', steps: [{ operation: 'image-webp', settings: {} }] });

const templates: { name: string; description: string; icon: typeof FileText; tone: string; steps: Workflow['steps'] }[] = [
  { name: 'Web-ready images', description: 'Resize to 1,600 px wide and export to WebP.', icon: Image, tone: 'iris', steps: [{ operation: 'image-resize', settings: { width: 1600 } }, { operation: 'image-webp', settings: { quality: 80 } }] },
  { name: 'Package PDF pages', description: 'Split a PDF and bundle the pages in a ZIP.', icon: FileText, tone: 'rose', steps: [{ operation: 'split-pdf', settings: {} }, { operation: 'create-zip', settings: {} }] },
  { name: 'Clean spreadsheet rows', description: 'Remove duplicate rows and export CSV.', icon: Sheet, tone: 'mint', steps: [{ operation: 'table-dedupe', settings: {} }, { operation: 'table-csv', settings: {} }] },
];

export function WorkflowsPage({ run }: { run: (flow: Workflow) => void }) {
  const { workflows, saveWorkflow, deleteWorkflow, quality } = usePreferences();
  const [draft, setDraft] = useState<Workflow>();
  const [error, setError] = useState('');
  const available = (previous?: Format) => chainTools.filter(tool => toolAvailable(tool) && (!previous || previous==='file' || accepts(tool,previous)));
  const valid = (flow: Workflow) => flow.steps.every((step, i) => {
    const tool = byId.get(step.operation);
    const prior = i ? byId.get(flow.steps[i - 1].operation) : undefined;
    return !!tool && available(prior?.output).includes(tool);
  });
  function save() {
    if (!draft?.name.trim()) { setError('Enter a workflow name.'); return; }
    if (!valid(draft)) { setError('Choose a compatible operation for each step.'); return; }
    saveWorkflow({ ...draft, name: draft.name.trim() });
    setDraft(undefined);
  }
  function move(index: number, offset: number) {
    if (!draft) return;
    const steps = [...draft.steps];
    [steps[index], steps[index + offset]] = [steps[index + offset], steps[index]];
    setDraft({ ...draft, steps });
    setError('');
  }
  return <section className="page workflows-page">
    <div className="page-intro workspace-intro"><div><h1>Workflows</h1><p>Save a sequence of operations and reuse it on a batch.</p></div><button className="primary" onClick={() => { setDraft(newFlow()); setError(''); }}><Plus size={16} /> New workflow</button></div>
    <ul className="history-list surface">{workflows.map(flow => <li key={flow.id}>
      <div><strong>{flow.name}</strong><span>{flow.steps.map(step => byId.get(step.operation)?.title).join(' → ')}</span></div>
      <div className="history-actions"><button className="secondary" onClick={() => { setDraft(flow); setError(''); }}>Edit</button><button className="primary" disabled={!valid(flow)} onClick={() => run(flow)}>Run <ArrowRight size={15} /></button><button className="icon-button" aria-label={`Delete ${flow.name}`} onClick={() => deleteWorkflow(flow.id)}><Trash2 size={16} /></button></div>
    </li>)}</ul>
    {!workflows.length && <div className="empty-state surface"><WorkflowIcon size={26} /><strong>No saved workflows</strong><p>Create a workflow to combine compatible steps.</p></div>}
    <section className="workflow-templates" aria-labelledby="template-title">
      <div className="section-heading"><h2 id="template-title">Workflow templates</h2></div>
      <div className="template-grid">{templates.map(({ name, description, icon: Icon, tone, steps }) => {
        const flow = { id: '', name, steps };
        return <button className="template-card surface" key={name} data-tone={tone} disabled={!valid(flow)} onClick={() => { setDraft({ ...flow, id: crypto.randomUUID() }); setError(''); }}>
          <span className="tool-icon"><Icon size={19} /></span><span><strong>{name}</strong><small>{description}</small></span><ArrowRight size={16} />
        </button>;
      })}</div>
    </section>
    {draft && <Modal title="Workflow builder" close={() => setDraft(undefined)}>
      <label className="field">Name<input autoFocus value={draft.name} maxLength={65} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
      <ol className="workflow-steps">{draft.steps.map((step, index) => {
        const previous = index ? byId.get(draft.steps[index - 1].operation)?.output : undefined;
        const options = available(previous);
        const tool = byId.get(step.operation);
        return <li key={index}>
          <div className="flow-step"><label>Step {index + 1}<select value={tool && options.includes(tool) ? tool.id : ''} onChange={event => setDraft({ ...draft, steps: draft.steps.map((item, i) => i === index ? { operation: event.target.value, settings: {} } : item) })}><option value="">Choose a compatible operation</option>{options.map(item => <option key={item.id} value={item.id}>{item.title}{item.execution==='server'?' · Upload required':''}</option>)}</select></label><button className="icon-button" aria-label="Move step up" disabled={!index} onClick={() => move(index, -1)}><ArrowUp size={16} /></button><button className="icon-button" aria-label="Move step down" disabled={index === draft.steps.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16} /></button><button className="icon-button" aria-label="Remove step" disabled={draft.steps.length === 1} onClick={() => setDraft({ ...draft, steps: draft.steps.filter((_, i) => i !== index) })}><Trash2 size={16} /></button></div>
          {!!tool?.settings?.length && <details><summary>Step settings</summary><SettingsFields tool={tool} settings={step.settings} quality={quality} worksheet={previous === 'xlsx' || index === 0} update={settings => setDraft({ ...draft, steps: draft.steps.map((item, i) => i === index ? { ...item, settings } : item) })} /></details>}
        </li>;
      })}</ol>
      {error && <p className="state-failed" role="alert">{error}</p>}
      <div className="dialog-actions"><button className="secondary" disabled={draft.steps.length >= 8} onClick={() => setDraft({ ...draft, steps: [...draft.steps, { operation: '', settings: {} }] })}><Plus size={16} /> Add step</button><button className="primary" onClick={save}>Save workflow</button></div>
    </Modal>}
  </section>;
}
