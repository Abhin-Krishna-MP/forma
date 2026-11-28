import { Archive, ArrowLeftRight, ArrowRight, Braces, ChevronRight, Clock3, CloudUpload, FileText, Grid2X2, Image, LockKeyhole, Maximize, ScanText, Scissors, Search, Sheet, Text, Workflow } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { HistoryEntry } from '../preferences';
import { byId, type Operation } from '../registry';

const shortcuts = [
  { label: 'PDF', category: 'PDF', Icon: FileText },
  { label: 'Images', category: 'Images', Icon: Image },
  { label: 'Excel', category: 'Spreadsheets', Icon: Sheet },
  { label: 'Utilities', category: 'Utilities', Icon: ScanText },
  { label: 'Text', category: 'Text & data', Icon: Text },
  { label: 'Data', category: 'Spreadsheets', Icon: Braces },
  { label: 'Archives', category: 'Archives', Icon: Archive },
  { label: 'All tools', category: '', Icon: Grid2X2 },
];
const actions = [
  { label: 'Convert', id: '', Icon: ArrowLeftRight },
  { label: 'Merge PDF', id: 'merge-pdf', Icon: Workflow },
  { label: 'Split PDF', id: 'split-pdf', Icon: Scissors },
  { label: 'Compress', id: 'image-compress', Icon: Maximize },
  { label: 'Extract text', id: 'pdf-text', Icon: ScanText },
  { label: 'Organize PDF', id: 'organize-pdf', Icon: FileText },
];

export function RecentActivity({ entries }: { entries: HistoryEntry[] }) {
  return <aside className="recent glass">
    <div className="recent-heading"><h2><Clock3 size={20} /> Recent Activity</h2><Link to="/history">View all <ChevronRight size={13} /></Link></div>
    {entries.length === 0 ? <div className="recent-empty"><span className="recent-empty-icon"><Clock3 size={20} /></span><strong>No recent conversions</strong><p>Completed conversions will show up here.</p></div> :
      <ul className="recent-list">{entries.slice(0, 3).map(entry => <li key={entry.id}><span className="recent-file"><FileText size={19} /></span><div><strong>{entry.filename}</strong><span><ArrowRight size={13} />{entry.tool}</span></div><span className="recent-status" aria-label="Completed">✓</span></li>)}</ul>}
  </aside>;
}

export function Home({ browse, onSearch, choose, entries, adding, dragging }: { browse: () => void; onSearch: () => void; choose: (tool: Operation) => void; entries: HistoryEntry[]; adding: boolean; dragging: boolean }) {
  return <div className="home-layout">
    <section className="home-main" aria-label="File conversion">
      <header className="hero-copy">
        <h1>Transform Your <em>Files</em></h1>
        <p>Convert, edit, and manage files — simply and beautifully.</p>
      </header>
      <div className={`orbit ${dragging ? 'orbit-dragging' : ''}`}>
        <span className="orbit-track" aria-hidden="true" />
        {shortcuts.map(({ label, category, Icon }, index) =>
          <Link key={label} to={category ? `/tools?category=${encodeURIComponent(category)}` : '/tools'} className={`orbit-tool orbit-tool-${index}`}><Icon size={25} strokeWidth={1.65} /><span>{label}</span></Link>)}
        <button className="upload-orb" disabled={adding} onClick={browse} type="button">
          <span className="orb-art" aria-hidden="true" />
          <CloudUpload size={56} strokeWidth={1.25} />
          <strong>{adding ? 'Checking files…' : dragging ? 'Release to add files' : 'Drop your files here'}</strong>
          <span>or click to <b>browse</b></span>
        </button>
      </div>
      <button className="search-launch glass" onClick={onSearch}><Search size={22} /><span>Search a tool… <span className="search-example">(e.g., Merge PDF, Excel to CSV)</span></span><kbd>⌘ K</kbd></button>
      <div className="quick-heading"><span /> <h2>Quick Actions</h2> <span /></div>
      <div className="quick-actions">{actions.map(({ label, id, Icon }) =>
        <button className={`quick-action glass ${id ? '' : 'quick-primary'}`} key={label} onClick={() => { const tool = byId.get(id); if (tool) choose(tool); else browse(); }}><Icon size={27} strokeWidth={1.55} /><span>{label}</span></button>)}</div>
      <div className="local-note"><LockKeyhole size={13} /> Processed on your device</div>
    </section>
    <RecentActivity entries={entries} />
  </div>;
}
