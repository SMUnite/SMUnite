import React, { useEffect, useRef, useState } from 'react';
import './MultiSelect.css';

/**
 * MultiSelect — checkbox dropdown
 * Props:
 *   options      string[]          list of options
 *   selected     string[]          currently selected values
 *   onChange     (string[]) => void
 *   placeholder  string
 *   allowOther   boolean           if true, show "Other" + custom text input
 *   otherValue   string            current custom value
 *   onOtherChange (string) => void
 */
export default function MultiSelect({
  options = [],
  selected = [],
  onChange,
  placeholder = 'Select…',
  allowOther = false,
  otherValue = '',
  onOtherChange,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const toggle = (val) => {
    if (selected.includes(val)) {
      onChange(selected.filter(v => v !== val));
    } else {
      onChange([...selected, val]);
    }
  };

  const label = selected.length === 0
    ? placeholder
    : selected.length === 1
      ? selected[0]
      : `${selected.length} selected`;

  return (
    <div className="ms-root" ref={ref}>
      <button type="button" className="ms-trigger" onClick={() => setOpen(o => !o)}>
        <span className="ms-label">{label}</span>
        <span className="ms-arrow">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="ms-dropdown">
          {options.map(opt => (
            <label key={opt} className="ms-option">
              <input
                type="checkbox"
                checked={selected.includes(opt)}
                onChange={() => toggle(opt)}
              />
              <span>{opt}</span>
            </label>
          ))}

          {allowOther && selected.includes('Other') && (
            <div className="ms-other-input">
              <input
                type="text"
                placeholder="Specify other…"
                value={otherValue}
                onChange={e => onOtherChange?.(e.target.value)}
                onClick={e => e.stopPropagation()}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
