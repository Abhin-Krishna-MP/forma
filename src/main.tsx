import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeftRight, CircleHelp, Clock3, Grid2X2, House, Menu, Moon, Search, Settings, ShieldCheck, Sun, Workflow as WorkflowIcon, X } from 'lucide-react';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import { Home } from './components/Home';
import { ToolCatalog, Palette } from './components/ToolCatalog';
import { Workspace } from './components/Workspace';
import { HistoryPage, PreferencesPage, WorkflowsPage } from './components/OtherPages';
import { Brand, commandShortcut, Modal } from './components/common';
import { db, usePreferences, type HistoryEntry, type Workflow } from './preferences';
import { byId, type Operation } from './registry';
import { useWorkspace, type Completion } from './use-workspace';
import type { Output } from './processing';
import { discoverServer } from './server-client';
import './style.css';

const TextEditor = lazy(() => import('./components/TextEditor'));

const links = [
  { to: '/', label: 'Home', Icon: House },
  { to: '/convert', label: 'Convert', Icon: ArrowLeftRight },
  { to: '/tools', label: 'Tools', Icon: Grid2X2 },
  { to: '/workflows', label: 'Workflows', Icon: WorkflowIcon },
  { to: '/history', label: 'History', Icon: Clock3 },
  { to: '/settings', label: 'Settings', Icon: Settings },
];

function colorTheme(theme: ReturnType<typeof usePreferences.getState>['theme']): 'dark' | 'light' {
  return theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;
}

function applyColorTheme(theme: 'dark' | 'light') {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#171a1b' : '#f7f7f5');
}

function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const prefs = usePreferences();
  const [resolvedTheme, setResolvedTheme] = useState<'dark' | 'light'>(() => colorTheme(prefs.theme));
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const results = useRef(new Map<string, Output[]>());
  const [palette, setPalette] = useState(false);
  const [menu, setMenu] = useState(false);
  const [information, setInformation] = useState<'help' | 'privacy'>();
  const [storageError, setStorageError] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [, setAudioAvailable] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const input = useRef<HTMLInputElement>(null);
  const dropCounter = useRef(0);

  function complete({ inputs, operation, outputs }: Completion) {
    if (!usePreferences.getState().historyEnabled) return;
    const first = inputs[0].file.name;
    const entry = {
      id: crypto.randomUUID(), filename: inputs.length === 1 ? first : `${first} + ${inputs.length - 1} more`,
      tool: operation, output: outputs.length === 1 ? outputs[0].name : `${outputs.length} results`,
      inputSize: inputs.reduce((size, item) => size + item.file.size, 0),
      outputSize: outputs.reduce((size, item) => size + item.blob.size, 0), time: Date.now(),
    };
    results.current.set(entry.id, outputs);
    while (results.current.size > 6) {
      const oldest = results.current.keys().next().value;
      if (oldest) results.current.delete(oldest);
    }
    setEntries(current => [entry, ...current]);
    void db.history.put(entry).catch(() => setStorageError(true));
  }
  const model = useWorkspace(complete);
  const home = location.pathname === '/';
  const currentPage = links.find(link => link.to === location.pathname)?.label ?? (location.pathname === '/text-editor' ? 'Text editor' : 'Page unavailable');
  const acceptsFiles = home || location.pathname === '/convert';

  useEffect(() => {
    let current = true;
    void db.history.orderBy('time').reverse().toArray().then(data => {
      if (current) setEntries(items => [...items, ...data.filter(entry => !items.some(item => item.id === entry.id))]);
    }).catch(() => { if (current) setStorageError(true); });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    function applyTheme() {
      const theme = colorTheme(prefs.theme);
      applyColorTheme(theme);
      setResolvedTheme(theme);
    }
    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [prefs.theme]);

  useEffect(() => {
    const controller = new AbortController();
    function connection() {
      setOnline(navigator.onLine);
      if (navigator.onLine) void discoverServer(controller.signal).then(available => { if (!controller.signal.aborted) setAudioAvailable(available); });
    }
    connection();
    function keys(event: KeyboardEvent) {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setPalette(value => !value);
      }
    }
    window.addEventListener('online', connection);
    window.addEventListener('offline', connection);
    window.addEventListener('keydown', keys);
    return () => {
      controller.abort();
      window.removeEventListener('online', connection);
      window.removeEventListener('offline', connection);
      window.removeEventListener('keydown', keys);
    };
  }, []);

  async function add(files: Iterable<File>) {
    const received = Array.from(files);
    if (model.running || model.adding || !received.length) return;
    if (home) model.choose();
    await model.addFiles(received, home ? null : model.operation ?? byId.get(model.workflow?.steps[0]?.operation ?? ''));
    navigate('/convert');
  }

  useEffect(() => {
    function pasted(event: ClipboardEvent) {
      if (!acceptsFiles || event.target instanceof HTMLElement && (event.target.matches('input, textarea, [contenteditable]'))) return;
      const files = event.clipboardData?.files;
      if (files?.length) {
        event.preventDefault();
        void add(Array.from(files));
      }
    }
    window.addEventListener('paste', pasted);
    return () => window.removeEventListener('paste', pasted);
  });

  const browse = () => input.current?.click();
  function choose(tool?: Operation, flow?: Workflow) {
    if (model.running || model.adding) {
      navigate('/convert');
      model.setNotice('Finish or cancel the active operation before choosing a new tool.');
      return;
    }
    model.choose(tool, flow);
    navigate('/convert');
  }

  return <div className={`app ${home ? 'home-app' : 'inner-app'}`}>
    <a className="skip-link" href="#main-content" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus(); }}>Skip to content</a>
    <aside className={`sidebar ${menu ? 'menu-open' : ''}`}>
      <Link to="/" className="brand" aria-label="Forma home" onClick={() => setMenu(false)}><Brand /></Link>
      <button className="icon-button mobile-menu" aria-expanded={menu} aria-label={menu ? 'Close navigation' : 'Open navigation'} onClick={() => setMenu(!menu)}>{menu ? <X size={23} /> : <Menu size={23} />}</button>
      <nav aria-label="Main navigation">{links.map(({ to, label, Icon }) => <NavLink key={to} to={to} end={to === '/'} onClick={() => setMenu(false)}><Icon size={21} strokeWidth={1.7} /><span>{label}</span>{to === '/convert' && model.items.length > 0 && <small>{model.items.length}</small>}</NavLink>)}</nav>
      <div className="sidebar-bottom"><button className="sidebar-help" onClick={() => { setInformation('help'); setMenu(false); }}><CircleHelp size={18} /> Help and shortcuts</button></div>
    </aside>
    <div className="app-content">
      <header className="app-header">
        <div className="app-location"><span>Workspace</span><span aria-hidden="true">/</span><strong>{currentPage}</strong></div>
        <div className="utility" aria-label="Workspace controls">
          <button className="command-trigger" aria-label="Find a tool" onClick={() => setPalette(true)}><Search size={17} /><span>Find a tool…</span><kbd>{commandShortcut()}</kbd></button>
          <button className="icon-button theme-trigger" aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => prefs.setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>{resolvedTheme === 'dark' ? <Sun size={20} strokeWidth={1.7} /> : <Moon size={19} strokeWidth={1.7} />}</button>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className={dragging ? 'dragging' : ''} onDragEnter={event => {
        if (!acceptsFiles || !event.dataTransfer.types.includes('Files')) return;
        event.preventDefault(); dropCounter.current++; setDragging(true);
      }} onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }} onDragLeave={event => {
        if (!acceptsFiles || !event.dataTransfer.types.includes('Files')) return;
        dropCounter.current = Math.max(0, dropCounter.current - 1); if (!dropCounter.current) setDragging(false);
      }} onDrop={event => {
        event.preventDefault(); dropCounter.current = 0; setDragging(false);
        if (acceptsFiles) void add(Array.from(event.dataTransfer.files));
      }}>
        <input type="file" hidden multiple ref={input} aria-label="Add files" onChange={event => { const files = Array.from(event.target.files ?? []); event.target.value = ''; if (files.length) void add(files); }} />
        {!online && <div className="connection" role="status">Offline · Cached conversion tools are available.</div>}
        <Routes>
          <Route path="/" element={<Home browse={browse} choose={tool => choose(tool)} entries={entries} results={results.current} adding={model.adding} dragging={dragging} />} />
          <Route path="/convert" element={<Workspace model={model} browse={browse} />} />
          <Route path="/text-editor" element={<Suspense fallback={<section className="page">Loading editor…</section>}><TextEditor /></Suspense>} />
          <Route path="/tools" element={<ToolCatalog choose={tool => choose(tool)} />} />
          <Route path="/workflows" element={<WorkflowsPage run={flow => choose(undefined, flow)} />} />
          <Route path="/history" element={<HistoryPage entries={entries} available={results.current} remove={id => {
            setEntries(current => current.filter(entry => entry.id !== id)); results.current.delete(id); void db.history.delete(id).catch(() => setStorageError(true));
          }} clear={() => { setEntries([]); results.current.clear(); void db.history.clear().catch(() => setStorageError(true)); }} />} />
          <Route path="/settings" element={<PreferencesPage />} />
          <Route path="*" element={<section className="page"><h1>Page unavailable</h1><Link className="secondary" to="/">Open Forma</Link></section>} />
        </Routes>
      </main>
      {storageError && <div className="connection" role="status">Browser storage is unavailable. History changes may only last for this session.</div>}
      <footer><span>Forma <span className="footer-dot">·</span> Every file. Every form.</span><div><button onClick={() => setInformation('privacy')}><ShieldCheck size={14} /> Privacy</button><button onClick={() => setInformation('help')}>Help</button></div></footer>
    </div>
    {palette && <Palette close={() => setPalette(false)} choose={tool => choose(tool)} />}
    {information && <Modal title={information === 'privacy' ? 'Privacy' : 'Using Forma'} close={() => setInformation(undefined)}>
      {information === 'privacy' ? <><p>Forma uses on-device processing by default. Local tools keep file contents in browser memory. Optional server tools send files to the configured server only after you confirm. The worker deletes its input after processing. Results are requested for deletion after download and expire on the server after one hour.</p><p>History stores filenames and conversion details in this browser. You can turn it off in Settings or clear entries in History. Closing or reloading Forma releases session files and results.</p></> : <><p>Drop or browse for files, then choose an output per file. You can also choose a tool first and add compatible files.</p><p>Press <kbd>Ctrl K</kbd> or <kbd>⌘ K</kbd> to find a tool. For PDFs, specify pages as a comma-separated list or range, such as <code>2, 1, 4-6</code>.</p></>}
      <div className="dialog-actions"><button className="primary" onClick={() => setInformation(undefined)}>Done</button></div>
    </Modal>}
  </div>;
}

applyColorTheme(colorTheme(usePreferences.getState().theme));
createRoot(document.getElementById('root')!).render(<HashRouter><App /></HashRouter>);
