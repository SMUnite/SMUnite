import React, { useState, useRef, useEffect, useCallback } from 'react';
import { COUNTRIES } from '../utils/countries';
import './CountrySelect.css';

/**
 * DialCodeSelect — compact searchable dropdown for selecting a phone country dial code.
 *
 * Props:
 *   value    {string}   — current dial code, e.g. '+63'
 *   onChange {function} — called with the dial code string when user selects
 *   className {string}
 *   disabled {boolean}
 */
export default function DialCodeSelect({
  value = '+63',
  onChange,
  className = '',
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [focusedIdx, setFocusedIdx] = useState(0);
  const wrapperRef = useRef(null);
  const searchRef = useRef(null);
  const listRef = useRef(null);

  // Filtered list: match on country name or dial code
  const filtered = COUNTRIES.filter((c) => {
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.dialCode.includes(q)
    );
  });

  // The currently selected country (for display in trigger button)
  const selected = COUNTRIES.find((c) => c.dialCode === value) || null;
  const triggerLabel = selected
    ? `${selected.dialCode}`
    : value || '+?';

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
        setSearch('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Focus search box when panel opens
  useEffect(() => {
    if (open && searchRef.current) {
      searchRef.current.focus();
      setFocusedIdx(0);
    }
  }, [open]);

  // Scroll focused item into view
  useEffect(() => {
    if (!listRef.current) return;
    const items = listRef.current.querySelectorAll('.cs-option');
    if (items[focusedIdx]) {
      items[focusedIdx].scrollIntoView({ block: 'nearest' });
    }
  }, [focusedIdx]);

  const select = useCallback(
    (country) => {
      setOpen(false);
      setSearch('');
      if (onChange) onChange(country.dialCode);
    },
    [onChange]
  );

  const handleSearchKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      setFocusedIdx((f) => Math.min(f + 1, filtered.length - 1));
      e.preventDefault();
    } else if (e.key === 'ArrowUp') {
      setFocusedIdx((f) => Math.max(f - 1, 0));
      e.preventDefault();
    } else if (e.key === 'Enter') {
      if (filtered[focusedIdx]) select(filtered[focusedIdx]);
      e.preventDefault();
    } else if (e.key === 'Escape') {
      setOpen(false);
      setSearch('');
      e.preventDefault();
    }
  };

  return (
    <div className={`dcs-wrapper${className ? ' ' + className : ''}`} ref={wrapperRef}>
      <button
        type="button"
        className="dcs-trigger"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={selected ? `${selected.name} ${selected.dialCode}` : 'Select dial code'}
      >
        {triggerLabel}
        <span className="dcs-chevron">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="dcs-panel" role="dialog">
          <input
            ref={searchRef}
            type="text"
            className="dcs-search"
            placeholder="Search country or +code"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setFocusedIdx(0); }}
            onKeyDown={handleSearchKeyDown}
            autoComplete="off"
          />
          <ul className="dcs-list" ref={listRef} role="listbox">
            {filtered.length === 0 ? (
              <li className="cs-empty">No results</li>
            ) : (
              filtered.map((c, i) => (
                <li key={`${c.code}-${c.dialCode}`} role="option" aria-selected={c.dialCode === value}>
                  <button
                    type="button"
                    className={`cs-option${i === focusedIdx ? ' focused' : ''}${c.dialCode === value ? ' selected' : ''}`}
                    onMouseDown={() => select(c)}
                  >
                    <span className="cs-option-name">{c.name}</span>
                    <span className="cs-option-dial">{c.dialCode}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
