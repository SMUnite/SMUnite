import React, { useState, useRef, useEffect, useCallback } from 'react';
import { COUNTRIES } from '../utils/countries';
import './CountrySelect.css';

/**
 * Renders a circular flag image for a given ISO 3166-1 alpha-2 country code
 * using the flag-icons CSS library (fi fi-xx classes).
 */
const FlagIcon = ({ code }) => (
  <span
    className={`fi fi-${code.toLowerCase()} cs-flag`}
  />
);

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
  // searchVal holds the text the user is typing for filtering.
  const [searchVal, setSearchVal] = useState('');
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(0); // index in filtered list
  const wrapperRef = useRef(null);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  // Derive the currently selected country object from the external value prop.
  const selectedCountry = COUNTRIES.find((c) => c.name === value) || null;

  // When the dropdown opens, reset the search term so the full list shows.
  const openDropdown = () => {
    setSearchVal('');
    setFocused(0);
    setOpen(true);
  };

  const closeDropdown = () => {
    setOpen(false);
    setSearchVal('');
  };

  // Sync state if external value is cleared (e.g. form reset)
  useEffect(() => {
    if (!value) {
      setSearchVal('');
    }
  }, [value]);

  const searchTerm = searchVal.trim().toLowerCase();

  // Filter by name.
  const filtered = COUNTRIES.filter((c) =>
    c.name.toLowerCase().includes(searchTerm)
  );

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        closeDropdown();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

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
      closeDropdown();
      setFocused(0);
      if (onChange) onChange(country.name);
    },
    [onChange]
  );

  const handleInputChange = (e) => {
    setSearchVal(e.target.value);
    setFocused(0);
    if (!open) setOpen(true);
  };

  const handleKeyDown = (e) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        openDropdown();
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
      closeDropdown();
      e.preventDefault();
    }
  };

  return (
    <div className={`cs-wrapper${className ? ' ' + className : ''}`} ref={wrapperRef}>
      {/* Trigger area: shows flag + name when closed, search input when open */}
      <div
        className={`cs-trigger${disabled ? ' disabled' : ''}`}
        onClick={() => { if (!disabled) { openDropdown(); inputRef.current && inputRef.current.focus(); } }}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {open ? (
          <>
            {selectedCountry && <FlagIcon code={selectedCountry.code} />}
            <input
              ref={inputRef}
              type="text"
              className="cs-search-input"
              value={searchVal}
              placeholder={selectedCountry ? selectedCountry.name : placeholder}
              autoComplete="off"
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              onClick={(e) => e.stopPropagation()}
              autoFocus
            />
          </>
        ) : (
          <>
            {selectedCountry ? (
              <>
                <FlagIcon code={selectedCountry.code} />
                <span className="cs-trigger-label">{selectedCountry.name}</span>
              </>
            ) : (
              <span className="cs-trigger-placeholder">{placeholder}</span>
            )}
          </>
        )}
      </div>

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
                <FlagIcon code={c.code} />
                <span className="cs-option-name">{c.name}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
