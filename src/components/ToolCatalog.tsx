import { useState } from 'react';
import { ArrowUpRight, Search, Star } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { categories, operations, toolAvailable, searchTools, type Operation } from '../registry';
import { usePreferences } from '../preferences';
import { categoryIcon, Modal } from './common';

const toolList = () => searchTools('').filter(toolAvailable);
export function ToolCatalog({ choose }: { choose: (tool: Operation) => void }) {
  const [params, setParams] = useSearchParams();
  const currentCategory = params.get('category') ?? 'All tools';
  const [query, setQuery] = useState('');
  const { favorites, toggleFavorite } = usePreferences();
  const tools = toolList();
  const filters = ['All tools', 'Favorites', ...categories, ...(['Audio','Video'].filter(category => tools.some(tool => tool.category === category)))];
  const results = searchTools(query, tools).filter(tool => currentCategory === 'All tools' || (currentCategory === 'Favorites' ? favorites.includes(tool.id) : tool.category === currentCategory));
  const unavailable = query.trim() && currentCategory !== 'Favorites' ? searchTools(query,operations).filter(tool=>!toolAvailable(tool) && (currentCategory==='All tools'||tool.category===currentCategory)).slice(0,8) : [];
  return <section className="page">
    <div className="page-intro workspace-intro"><div><h1>Tools</h1><p>Choose what you want to do with your files.</p></div><Link className="secondary" to="/text-editor">Text editor</Link></div>
    <label className="inline-search"><Search size={19} /><input type="search" aria-label="Search tools" placeholder="Search tools" value={query} onChange={event => setQuery(event.target.value)} /></label>
    <div className="filter-list" aria-label="Filter tools">
      {filters.map(filter => <button key={filter} className={`chip ${filter === currentCategory ? 'selected' : ''}`} aria-pressed={filter === currentCategory} onClick={() => setParams(filter === 'All tools' ? {} : { category: filter })}>{filter}</button>)}
    </div>
    <div className="tool-list">
      {results.map(tool => {
        const Icon = categoryIcon[tool.category];
        const favorite = favorites.includes(tool.id);
        return <div key={tool.id} className="tool-row">
          <button className="tool-open" onClick={() => choose(tool)}><span className="tool-icon"><Icon size={21} /></span><span className="tool-title"><strong>{tool.title}</strong><span>{tool.description}{tool.execution === 'server' && ' · Upload required'}</span></span><ArrowUpRight size={17} /></button>
          <button className={`icon-button favorite ${favorite ? 'is-favorite' : ''}`} aria-pressed={favorite} aria-label={`Favorite ${tool.title}`} onClick={() => toggleFavorite(tool.id)}><Star size={18} /></button>
        </div>;
      })}
      {!results.length && <div className="empty-state">{currentCategory === 'Favorites' && !query ? 'Star a tool to save it here.' : 'No tools match your search.'}</div>}
    </div>
    {unavailable.length > 0 && <section className="unavailable-tools" aria-label="Unavailable tools"><h2>Unavailable in this deployment</h2><ul>{unavailable.map(tool=><li key={tool.id}><strong>{tool.title}</strong> <small>{tool.execution==='server'?'Requires the optional processing server with '+tool.engine+'.':'This device does not support the required encoder.'}</small></li>)}</ul></section>}
  </section>;
}

export function Palette({ close, choose }: { close: () => void; choose: (tool: Operation) => void }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const results = searchTools(query, toolList());
  const active = results[selected];
  function open(tool: Operation) { close(); choose(tool); }
  return <Modal title="Find a tool" close={close} className="palette" >
    <label className="inline-search"><Search size={20} /><input autoFocus type="search" aria-label="Search commands" value={query} placeholder="Try “Excel to CSV” or “merge PDFs”" onChange={event => { setQuery(event.target.value); setSelected(0); }} onKeyDown={event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (!results.length) return;
        const index = (selected + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
        setSelected(index);
        document.getElementById(`palette-${results[index].id}`)?.scrollIntoView({ block: 'nearest' });
      }
      if (event.key === 'Enter' && active) open(active);
    }} /></label>
    <div className="palette-list">
      {results.map((tool, index) => { const Icon = categoryIcon[tool.category]; return <button id={`palette-${tool.id}`} key={tool.id} className={index === selected ? 'selected' : ''} onClick={() => open(tool)} onMouseEnter={() => setSelected(index)}><Icon size={18} /><span>{tool.title}</span><small>{tool.category}</small></button>; })}
      {!results.length && <div className="empty-state">No tools match your search.</div>}
    </div>
  </Modal>;
}
