import { useState } from 'react';
import { ArrowRight, Check, Search } from 'lucide-react';
import { formatNames, searchTools, type Operation } from '../registry';
import { categoryIcon, categoryTone, Modal } from './common';

export function OutputPicker({ filename, options, value, close, choose }: {
  filename: string;
  options: Operation[];
  value: string;
  close: () => void;
  choose: (operation: Operation) => void;
}) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const results = searchTools(query, options);
  const active = results[index];
  return <Modal title="Choose an output tool" close={close} className="output-picker">
    <p className="picker-filename" title={filename}>{filename}</p>
    <label className="inline-search"><Search size={19} /><input
      aria-label="Search compatible output tools"
      placeholder="Try “PNG” or “extract text”"
      autoFocus
      role="combobox"
      aria-expanded="true"
      aria-autocomplete="list"
      aria-controls="output-options"
      aria-activedescendant={active ? `output-${active.id}` : undefined}
      type="search"
      value={query}
      onChange={event => { setQuery(event.target.value); setIndex(0); }}
      onKeyDown={event => {
        if (event.key === 'Enter' && active) { event.preventDefault(); choose(active); return; }
        if (!results.length || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
        event.preventDefault();
        const next = (index + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
        setIndex(next);
        document.getElementById(`output-${results[next].id}`)?.scrollIntoView({ block: 'nearest' });
      }}
    /></label>
    <div className="palette-list" id="output-options" role="listbox" aria-label="Compatible output tools">
      {results.map((tool, row) => {
        const Icon = categoryIcon[tool.category];
        return <button key={tool.id} id={`output-${tool.id}`} role="option" aria-selected={index === row} className={index === row ? 'selected' : ''} data-tone={categoryTone[tool.category]} onMouseEnter={() => setIndex(row)} onClick={() => choose(tool)}>
          <span className="tool-icon"><Icon size={17} /></span>
          <span className="picker-label"><strong>{tool.title}</strong><small>{formatNames[tool.output]}{tool.execution === 'server' ? ' · Upload required' : ''}</small></span>
          {tool.id === value ? <Check size={17} /> : <ArrowRight size={14} />}
        </button>;
      })}
      {!results.length && <p className="empty-state" role="status">No compatible tools match your search.</p>}
    </div>
  </Modal>;
}
