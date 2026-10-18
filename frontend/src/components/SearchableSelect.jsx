import React, { useEffect, useState, useRef } from 'react';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';

/**
 * Searchable dropdown select.
 * Props:
 *   value       {string}   current selected value (id)
 *   onChange    {fn}       called with (value, label) on selection
 *   options     {array}    [{ value, label }]
 *   placeholder {string}
 */
export default function SearchableSelect({ value, onChange, options, placeholder }) {
  const [query, setQuery] = useState('');
  const [open,  setOpen]  = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const filtered = options.filter(o =>
    o.label.toLowerCase().includes(query.toLowerCase())
  );
  const selected = options.find(o => o.value === value);

  return (
    <div className="ss-wrap" ref={ref}>
      <div
        className={`ss-control${open ? ' ss-open' : ''}`}
        onClick={() => { setOpen(o => !o); setQuery(''); }}
      >
        <span className={selected ? 'ss-value' : 'ss-placeholder'}>
          {selected ? selected.label : placeholder}
        </span>
        <span className="ss-arrow">{open ? '▲' : '▼'}</span>
      </div>
      {open && (
        <div className="ss-dropdown">
          <div className="ss-search">
            <SearchOutlinedIcon sx={{ fontSize: 13, color: '#9ca3af' }} />
            <input
              autoFocus
              placeholder="Search…"
              value={query}
              onChange={e => setQuery(e.target.value)}
              onClick={e => e.stopPropagation()}
            />
          </div>
          <ul className="ss-list">
            <li
              className={`ss-item${!value ? ' ss-item-active' : ''}`}
              onMouseDown={() => { onChange('', ''); setOpen(false); }}
            >
              — None —
            </li>
            {filtered.length === 0
              ? <li className="ss-item ss-no-results">No results</li>
              : filtered.map(o => (
                  <li
                    key={o.value}
                    className={`ss-item${o.value === value ? ' ss-item-active' : ''}`}
                    onMouseDown={() => { onChange(o.value, o.label); setOpen(false); setQuery(''); }}
                  >
                    {o.label}
                  </li>
                ))
            }
          </ul>
        </div>
      )}
    </div>
  );
}
