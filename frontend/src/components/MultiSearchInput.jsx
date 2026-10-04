import React, { useRef, useState } from 'react';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import CloseIcon from '@mui/icons-material/Close';
import './MultiSearchInput.css';

/**
 * MultiSearchInput
 *
 * Props:
 *   terms      {string[]}  — current list of committed search terms (pills)
 *   onTerms    {fn}        — called with new terms array whenever it changes
 *   inputValue {string}    — live text in the input (for single-term debounce)
 *   onInput    {fn}        — called on every keystroke with the raw input value
 *   placeholder {string}   — input placeholder
 */
export default function MultiSearchInput({
  terms = [],
  onTerms,
  inputValue = '',
  onInput,
  placeholder = 'Search…',
}) {
  const inputRef = useRef(null);

  const commitTerm = (raw) => {
    const val = raw.trim();
    if (!val) return;
    // Avoid exact duplicates (case-insensitive)
    if (terms.some(t => t.toLowerCase() === val.toLowerCase())) {
      onInput('');
      return;
    }
    onTerms([...terms, val]);
    onInput('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commitTerm(inputValue);
    } else if (e.key === 'Backspace' && inputValue === '' && terms.length > 0) {
      // Remove last tag on backspace when input is empty
      onTerms(terms.slice(0, -1));
    }
  };

  const removeTerm = (idx) => {
    onTerms(terms.filter((_, i) => i !== idx));
    inputRef.current?.focus();
  };

  const clearAll = () => {
    onTerms([]);
    onInput('');
    inputRef.current?.focus();
  };

  const hasAny = terms.length > 0 || inputValue.length > 0;

  return (
    <div className="msi-wrapper" onClick={() => inputRef.current?.focus()}>
      <SearchOutlinedIcon sx={{ fontSize: 15, color: '#9ca3af', flexShrink: 0 }} />

      {/* Committed term pills */}
      {terms.map((t, i) => (
        <span key={i} className="msi-tag">
          {t}
          <button
            className="msi-tag-remove"
            onMouseDown={e => { e.preventDefault(); removeTerm(i); }}
            aria-label={`Remove "${t}"`}
          >
            <CloseIcon sx={{ fontSize: 10 }} />
          </button>
        </span>
      ))}

      {/* Live input */}
      <input
        ref={inputRef}
        className="msi-input"
        placeholder={terms.length === 0 ? placeholder : 'Add another…'}
        value={inputValue}
        onChange={e => onInput(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => commitTerm(inputValue)}
      />

      {/* Clear all */}
      {hasAny && (
        <button
          className="msi-clear"
          onMouseDown={e => { e.preventDefault(); clearAll(); }}
          title="Clear all"
          aria-label="Clear search"
        >
          <CloseIcon sx={{ fontSize: 13 }} />
        </button>
      )}

      {/* Hint shown when there are already pills */}
      {terms.length > 0 && (
        <span className="msi-hint" title="Press Enter or comma to add another term">
          {terms.length} term{terms.length !== 1 ? 's' : ''}
        </span>
      )}
    </div>
  );
}
