import { ArrowDownToLine, ArrowRight, ArrowUpRight, Check, Clock3, FileText, FolderOpen, ShieldCheck, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePreferences, type HistoryEntry } from '../preferences';
import { byId, toolAvailable, type Category, type Operation } from '../registry';
import { download, type Output } from '../processing';
import { categoryIcon, categoryTone } from './common';

const browseCategories: Category[] = ['PDF', 'Images', 'Documents', 'Spreadsheets', 'Text & data', 'Archives'];
const quickIds = ['merge-pdf', 'image-compress', 'pdf-text', 'table-csv'];
const quickDescriptions: Record<string, string> = {
  'merge-pdf': 'Join PDFs in the order you choose.',
  'image-compress': 'Adjust quality and compare the file size.',
  'pdf-text': 'Save selectable PDF text as a TXT file.',
  'table-csv': 'Export worksheet values as CSV.',
};

export function Home({ browse, choose, entries, results, adding, dragging }: {
  browse: () => void;
  choose: (tool: Operation) => void;
  entries: HistoryEntry[];
  results: ReadonlyMap<string, Output[]>;
  adding: boolean;
  dragging: boolean;
}) {
  const favorites = usePreferences(state => state.favorites);
  const pinned = favorites.slice(0, 4).map(id => byId.get(id)).filter((tool): tool is Operation => !!tool && toolAvailable(tool));
  const quick = [...pinned, ...quickIds.map(id => byId.get(id)).filter((tool): tool is Operation => !!tool && toolAvailable(tool) && !pinned.includes(tool))].slice(0, 4);

  return <div className="home-layout">
    <section className={`studio-hero ${dragging ? 'is-dragging' : ''}`} aria-label="File conversion">
      <div className="studio-copy">
        <div className="studio-local"><ShieldCheck size={15} /> On-device tools</div>
        <h1>Transform Your <em>Files</em></h1>
        <p>Convert, edit, and organize your files in one workspace.</p>
        <button className="studio-upload" disabled={adding} onClick={browse} type="button" aria-label="Drop your files here or click to browse">
          <span className="studio-upload-icon"><Upload size={23} strokeWidth={1.8} /></span>
          <span className="studio-upload-text"><strong>{adding ? 'Checking files…' : dragging ? 'Release to add files' : 'Drop your files here'}</strong><small>Multiple files supported</small></span>
          <span className="studio-browse">Browse files <ArrowRight size={17} /></span>
        </button>
      </div>
    </section>
    <section className="quick-section" aria-labelledby="quick-title">
      <div className="section-heading"><h2 id="quick-title">{pinned.length ? 'Your shortcuts' : 'Quick actions'}</h2><Link className="section-link" to="/tools">All tools <ArrowUpRight size={16} /></Link></div>
      <div className="quick-actions">{quick.map(tool => {
        const Icon = categoryIcon[tool.category];
        return <button className="quick-action" data-tone={categoryTone[tool.category]} key={tool.id} onClick={() => choose(tool)} aria-label={tool.title}>
          <span className="quick-top"><span className="tool-icon"><Icon size={21} strokeWidth={1.8} /></span><ArrowUpRight size={17} className="quick-arrow" /></span>
          <strong>{tool.title}</strong>
          <span>{quickDescriptions[tool.id] ?? tool.description}</span>
        </button>;
      })}</div>
    </section>
    <div className="home-bottom">
      <section className="home-panel surface" aria-labelledby="browse-title">
        <div className="section-heading"><h2 id="browse-title">Browse by format</h2></div>
        <div className="format-shortcuts">{browseCategories.map(category => {
          const Icon = categoryIcon[category];
          return <Link key={category} data-tone={categoryTone[category]} to={`/tools?category=${encodeURIComponent(category)}`}>
            <span className="tool-icon"><Icon size={17} /></span><span>{category}</span><ArrowRight size={14} />
          </Link>;
        })}</div>
      </section>
      <section className="home-panel surface" aria-labelledby="recent-title">
        <div className="section-heading"><h2 id="recent-title">Recent activity</h2><Link className="section-link" to="/history">View history <ArrowUpRight size={15} /></Link></div>
        {!entries.length ? <div className="recent-empty"><span className="tool-icon"><Clock3 size={20} /></span><div><strong>No recent conversions</strong><p>Completed files will appear here.</p></div></div> :
          <ul className="recent-list">{entries.slice(0, 3).map(entry => {
            const files = results.get(entry.id);
            return <li key={entry.id}>
              <span className="tool-icon"><FileText size={17} /></span>
              <div className="recent-text"><strong title={entry.filename}>{entry.filename}</strong><small>{entry.tool}</small></div>
              {files?.length === 1 ? <button className="icon-button" aria-label={`Download ${files[0].name}`} title="Download result" onClick={() => download(files[0])}><ArrowDownToLine size={17} /></button> :
                files?.length ? <Link className="icon-button" aria-label={`View results for ${entry.filename}`} to="/history"><FolderOpen size={17} /></Link> : <span className="recent-status" aria-label="Completed"><Check size={15} /></span>}
            </li>;
          })}</ul>}
      </section>
    </div>
  </div>;
}
