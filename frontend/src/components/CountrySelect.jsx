import React, { useState, useRef, useEffect, useCallback } from 'react';
import { COUNTRIES } from '../utils/countries';
import './CountrySelect.css';

/**
 * CountrySelect — searchable dropdown for selecting a country by name.
 *
 * Props:
 *   value       {string}   — currently selected country name
 *   onChange    {function} — called with the country name string when user selects
 *   placeholder {string}
 *   className   {string}
 *   disabled    {boolean}
 */
export default function CountrySelect({
  value = '',
  onChange,
  placeholder = 'Select a country',
  className = '',
  disabled = false,
}) {
  const [inputVal, setInputVal] = useState(value || '');
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(0); // index in filtered list
  const wrapperRef = useRef(null);
  const listRef = useRef(null);

  // Sync input when external value changes (e.g. form reset)
  useEffect(() => {
    setInputVal(value || '');
  }, [value]);

  // Filter: if the typed value exactly matches a country name, show all (so list stays open after selection).
  // Otherwise filter by substring match on name.
  const filtered = COUNTRIES.filter((c) =>
    c.name.toLowerCase().includes((inputVal || '').toLowerCase())
  );

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
        // If the input doesn't match any country exactly, revert to the last valid value
        const exact = COUNTRIES.find(
          (c) => c.name.toLowerCase() === (inputVal || '').toLowerCase()
        );
        if (!exact) {
          setInputVal(value || '');
        }
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [inputVal, value]);

  // Scroll focused item into view
  useEffect(() => {
    if (!listRef.current) return;
    const items = listRef.current.querySelectorAll('.cs-option');
    if (items[focused]) {
      items[focused].scrollIntoView({ block: 'nearest' });
    }
  }, [focused, open]);

  const select = useCallback(
    (country) => {
      setInputVal(country.name);
      setOpen(false);
      setFocused(0);
      if (onChange) onChange(country.name);
    },
    [onChange]
  );

  const handleInputChange = (e) => {
    setInputVal(e.target.value);
    setOpen(true);
    setFocused(0);
  };

  const handleKeyDown = (e) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        setOpen(true);
        setFocused(0);
        e.preventDefault();
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      setFocused((f) => Math.min(f + 1, filtered.length - 1));
      e.preventDefault();
    } else if (e.key === 'ArrowUp') {
      setFocused((f) => Math.max(f - 1, 0));
      e.preventDefault();
    } else if (e.key === 'Enter') {
      if (filtered[focused]) select(filtered[focused]);
      e.preventDefault();
    } else if (e.key === 'Escape') {
      setOpen(false);
      setInputVal(value || '');
      e.preventDefault();
    }
  };

  return (
    <div className={`cs-wrapper${className ? ' ' + className : ''}`} ref={wrapperRef}>
      <input
        type="text"
        className="cs-input"
        value={inputVal}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="off"
        onChange={handleInputChange}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
      />
      {open && (
        <div className="cs-dropdown" role="listbox" ref={listRef}>
          {filtered.length === 0 ? (
            <div className="cs-empty">No countries found</div>
          ) : (
            filtered.map((c, i) => (
              <button
                key={c.code}
                type="button"
                className={`cs-option${i === focused ? ' focused' : ''}${c.name === value ? ' selected' : ''}`}
                onMouseDown={() => select(c)}
                role="option"
                aria-selected={c.name === value}
              >
                <span className="cs-option-name">{c.name}</span>
                <span className="cs-option-dial">{c.dialCode}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
