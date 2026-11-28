import { useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, Grid2X2, Search, Star, Terminal, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { byId, categories, operations, toolAvailable, searchTools, type Category, type Operation } from '../registry';
import { usePreferences } from '../preferences';
import { categoryIcon, categoryTone, Modal } from './common';

const pageSize = 24;
const suggested = ['merge-pdf', 'image-compress', 'organize-pdf', 'pdf-text', 'ocr-image', 'table-csv', 'create-zip', 'text-json-yaml'];

export function ToolCatalog({ choose }: { choose: (tool: Operation) => void }) {
  const [params, setParams] = useSearchParams();
  const currentCategory = params.get('category') ?? 'All tools';
  const [query, setQuery] = useState('');
  const [more, setMore] = useState<{ key: string; limit: number }>();
  const { favorites, toggleFavorite } = usePreferences();
  const all = operations.filter(toolAvailable);
  const counts = new Map<string, number>();
  for (const tool of all) counts.set(tool.category, (counts.get(tool.category) ?? 0) + 1);
  counts.set('All tools', all.length);
  counts.set('Favorites', all.filter(tool => favorites.includes(tool.id)).length);
  const filters = ['All tools', 'Favorites', ...[...categories, 'Audio', 'Video'].filter(category => counts.has(category))];
  const matchesCategory = (tool: Operation) => currentCategory === 'All tools' ||
    (currentCategory === 'Favorites' ? favorites.includes(tool.id) : tool.category === currentCategory);
  const results = searchTools(query, all.filter(matchesCategory));
  const unavailable = query.trim() && currentCategory !== 'Favorites' ? searchTools(query, operations).filter(tool => !toolAvailable(tool) && matchesCategory(tool)).slice(0, 8) : [];
  const key = JSON.stringify([currentCategory, query]);
  const limit = more?.key === key ? more.limit : pageSize;

  return <section className="page catalog">
    <div className="page-intro workspace-intro"><div><h1>Tools</h1><p>Find the right tool for your files.</p></div><Link className="secondary" to="/text-editor"><Terminal size={16} /> Text editor <ArrowUpRight size={15} /></Link></div>
    <div className="catalog-layout">
      <nav className="catalog-filters" aria-label="Tool categories">
        {filters.map(filter => {
          const Icon = filter === 'All tools' ? Grid2X2 : filter === 'Favorites' ? Star : categoryIcon[filter as Category];
          return <button key={filter} className={filter === currentCategory ? 'selected' : ''} aria-pressed={filter === currentCategory} onClick={() => {
            setMore(undefined);
            setParams(filter === 'All tools' ? {} : { category: filter });
          }}><Icon size={17} /><span>{filter}</span><small>{counts.get(filter) ?? 0}</small></button>;
        })}
      </nav>
      <div className="catalog-results">
        <label className="inline-search catalog-search"><Search size={20} /><input type="search" aria-label="Search tools" placeholder="Search by tool, task, or format…" value={query} onChange={event => { setMore(undefined); setQuery(event.target.value); }} /></label>
        <div className="catalog-result-heading"><h2>{currentCategory}</h2><span aria-live="polite">{results.length} {results.length === 1 ? 'tool' : 'tools'}</span></div>
        <div className="tool-list">
          {results.slice(0, limit).map(tool => {
            const Icon = categoryIcon[tool.category];
            const favorite = favorites.includes(tool.id);
            return <div key={tool.id} className="tool-row catalog-card" data-tone={categoryTone[tool.category]}>
              <button className="tool-open" onClick={() => choose(tool)}>
                <span className="catalog-card-top"><span className="tool-icon"><Icon size={20} /></span><span className="extension" aria-hidden="true">{tool.output === 'file' ? tool.category : tool.output.toUpperCase()}</span></span>
                <span className="tool-title"><strong>{tool.title}</strong><span>{tool.description}</span>{tool.execution === 'server' && <small>Upload required</small>}</span>
                <ArrowUpRight size={17} className="catalog-card-arrow" />
              </button>
              <button className={`icon-button favorite ${favorite ? 'is-favorite' : ''}`} aria-pressed={favorite} aria-label={`Favorite ${tool.title}`} title={favorite ? 'Remove from favorites' : 'Add to favorites'} onClick={() => toggleFavorite(tool.id)}><Star size={17} /></button>
            </div>;
          })}
          {!results.length && <div className="surface empty-state">
            {currentCategory === 'Favorites' && !query ? <><Star size={25} /><strong>No favorites yet</strong><p>Star a tool to save it here and on Home.</p></> :
              <><Search size={24} /><strong>No tools match your search.</strong>{query && <button className="text-button" onClick={() => setQuery('')}>Clear search</button>}</>}
          </div>}
        </div>
        {results.length > limit && <div className="catalog-more"><button className="secondary" onClick={() => setMore({ key, limit: limit + pageSize })}>Show more tools <ArrowDown size={16} /></button><small>Showing {limit} of {results.length}</small></div>}
        {unavailable.length > 0 && <section className="unavailable-tools" aria-label="Unavailable tools"><h2>Unavailable in this deployment</h2><ul>{unavailable.map(tool => <li key={tool.id}><strong>{tool.title}</strong> <small>{tool.execution === 'server' ? 'Requires the optional processing server with ' + tool.engine + '.' : 'This device does not support the required encoder.'}</small></li>)}</ul></section>}
      </div>
    </div>
  </section>;
}

export function Palette({ close, choose }: { close: () => void; choose: (tool: Operation) => void }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const favorites = usePreferences(state => state.favorites);
  const pinned = [...new Set([...favorites, ...suggested])].map(id => byId.get(id)).filter((tool): tool is Operation => !!tool && toolAvailable(tool)).slice(0, 8);
  const searching = !!query.trim();
  const results = searching ? searchTools(query, operations.filter(toolAvailable)) : pinned;
  const active = results[Math.min(selected, results.length - 1)];
  function open(tool: Operation) { close(); choose(tool); }
  return <Modal title="Find a tool" close={close} className="palette">
    <div className="inline-search palette-search"><Search size={20} /><input autoFocus role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="command-options" aria-activedescendant={active ? `palette-${active.id}` : undefined} type="search" aria-label="Search commands" value={query} placeholder="Try “Excel to CSV” or “merge PDFs”" onChange={event => { setQuery(event.target.value); setSelected(0); }} onKeyDown={event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (!results.length) return;
        const current = Math.min(selected, results.length - 1);
        const index = (current + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
        setSelected(index);
        document.getElementById(`palette-${results[index].id}`)?.scrollIntoView({ block: 'nearest' });
      }
      if (event.key === 'Enter' && active) { event.preventDefault(); open(active); }
    }} />{query && <button className="icon-button" aria-label="Clear command search" onClick={() => { setQuery(''); setSelected(0); }}><X size={16} /></button>}</div>
    <p className="palette-label">{searching ? 'Search results' : favorites.length ? 'Favorites and suggestions' : 'Suggested tools'}</p>
    <div id="command-options" role="listbox" aria-label="Matching tools" className="palette-list">
      {results.map((tool, index) => {
        const Icon = categoryIcon[tool.category];
        return <button role="option" aria-selected={active?.id === tool.id} id={`palette-${tool.id}`} key={tool.id} data-tone={categoryTone[tool.category]} className={active?.id === tool.id ? 'selected' : ''} onClick={() => open(tool)} onMouseEnter={() => setSelected(index)}>
          <span className="tool-icon"><Icon size={17} /></span><span>{tool.title}</span><small>{tool.category}</small>{active?.id === tool.id && <ArrowRight size={14} />}
        </button>;
      })}
      {!results.length && <div className="empty-state" role="status">No tools match your search.</div>}
    </div>
    <div className="palette-footer"><span><kbd><ArrowUp size={10} /></kbd> <kbd><ArrowDown size={10} /></kbd> Move</span><span><kbd>Enter</kbd> Open</span><span><kbd>Esc</kbd> Close</span></div>
  </Modal>;
}
