import React from 'react';

/**
 * Modal confirmation dialog — replaces window.confirm.
 * Props:
 *   open      {bool}    show/hide
 *   title     {string}  dialog heading
 *   message   {string}  body text
 *   onConfirm {fn}      called when user clicks Confirm
 *   onCancel  {fn}      called when user clicks Cancel / closes
 *   danger    {bool}    red confirm button (default true)
 */
export default function ConfirmDialog({ open, title, message, onConfirm, onCancel, danger = true }) {
  if (!open) return null;
  return (
    <div className="cd-overlay" onClick={onCancel}>
      <div className="cd-box" onClick={e => e.stopPropagation()}>
        <div className="cd-title">{title || 'Confirm'}</div>
        {message && <div className="cd-message">{message}</div>}
        <div className="cd-actions">
          <button className="cd-btn cd-btn-cancel" onClick={onCancel}>Cancel</button>
          <button className={`cd-btn ${danger ? 'cd-btn-danger' : 'cd-btn-primary'}`} onClick={onConfirm}>
            {danger ? 'Delete' : 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}
