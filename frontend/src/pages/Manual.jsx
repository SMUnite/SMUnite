import React, { useState } from 'react';
import { MANUAL_PARTS } from './ManualContent';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import ExpandMoreOutlinedIcon from '@mui/icons-material/ExpandMoreOutlined';
import ChevronRightOutlinedIcon from '@mui/icons-material/ChevronRightOutlined';
import TipOutlinedIcon from '@mui/icons-material/LightbulbOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import NotesOutlinedIcon from '@mui/icons-material/NotesOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import './Manual.css';

// ── Block renderers ───────────────────────────────────────────────────────────

function Figure({ caption, src }) {
  return (
    <div className="man-figure">
      {src ? (
        <img src={src} alt={caption} className="man-figure-img" />
      ) : (
        <div className="man-figure-placeholder">
          <ImageOutlinedIcon sx={{ fontSize: 32, color: '#9ca3af' }} />
          <span>Screenshot placeholder</span>
        </div>
      )}
      <div className="man-figure-caption">Figure: {caption}</div>
    </div>
  );
}

function ManTable({ headers, rows }) {
  return (
    <div className="man-table-wrap">
      <table className="man-table">
        <thead>
          <tr>{headers.map(h => <th key={h}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Steps({ items }) {
  return (
    <ol className="man-steps">
      {items.map(({ step, text }) => (
        <li key={step} className="man-step">
          <span className="man-step-num">{step}</span>
          <span className="man-step-text">{text}</span>
        </li>
      ))}
    </ol>
  );
}

function Callout({ type, text }) {
  const map = {
    tip:     { icon: <TipOutlinedIcon sx={{ fontSize: 16 }} />,          label: 'TIP',     cls: 'man-callout-tip' },
    note:    { icon: <NotesOutlinedIcon sx={{ fontSize: 16 }} />,        label: 'NOTE',    cls: 'man-callout-note' },
    info:    { icon: <InfoOutlinedIcon sx={{ fontSize: 16 }} />,         label: 'INFO',    cls: 'man-callout-info' },
    warning: { icon: <WarningAmberOutlinedIcon sx={{ fontSize: 16 }} />, label: 'WARNING', cls: 'man-callout-warning' },
  };
  const { icon, label, cls } = map[type] || map.info;
  return (
    <div className={`man-callout ${cls}`}>
      <span className="man-callout-label">{icon} {label}</span>
      <span className="man-callout-text">{text}</span>
    </div>
  );
}

function Block({ block }) {
  switch (block.type) {
    case 'heading':   return <h3 className="man-heading">{block.text}</h3>;
    case 'paragraph': return <p className="man-paragraph">{block.text}</p>;
    case 'figure':    return <Figure caption={block.caption} src={block.src} />;
    case 'table':     return <ManTable headers={block.headers} rows={block.rows} />;
    case 'steps':     return <Steps items={block.items} />;
    case 'tip':       return <Callout type="tip"     text={block.text} />;
    case 'note':      return <Callout type="note"    text={block.text} />;
    case 'info':      return <Callout type="info"    text={block.text} />;
    case 'warning':   return <Callout type="warning" text={block.text} />;
    case 'list':
      return (
        <ul className="man-list">
          {block.items.map((item, i) => <li key={i}>{item}</li>)}
        </ul>
      );
    default: return null;
  }
}

// Determine if a page is "image-only" — first block is a figure with src
// and there are no other non-figure blocks (or only a paragraph intro before it)
function isImagePage(page) {
  const figureBlock = page.content.find(b => b.type === 'figure');
  return !!figureBlock?.src;
}

// ── Prev / Next helper ────────────────────────────────────────────────────────
function PageNav({ activePage, selectPage }) {
  const allPages = MANUAL_PARTS.flatMap(p => p.pages.map(pg => ({ ...pg, partId: p.id })));
  const idx  = allPages.findIndex(pg => pg.id === activePage.id);
  const prev = allPages[idx - 1];
  const next = allPages[idx + 1];
  return (
    <div className="man-page-nav">
      {prev ? (
        <button className="man-nav-prev" onClick={() => selectPage(prev, prev.partId)}>
          ← {prev.title}
        </button>
      ) : <span />}
      {next ? (
        <button className="man-nav-next" onClick={() => selectPage(next, next.partId)}>
          {next.title} →
        </button>
      ) : <span />}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function Manual() {
  const [expandedParts, setExpandedParts] = useState({ [MANUAL_PARTS[0].id]: true });
  const [activePage,    setActivePage]    = useState(MANUAL_PARTS[0].pages[0]);

  const togglePart = (partId) =>
    setExpandedParts(prev => ({ ...prev, [partId]: !prev[partId] }));

  const selectPage = (page, partId) => {
    setActivePage(page);
    setExpandedParts(prev => ({ ...prev, [partId]: true }));
  };

  const imgPage = activePage && isImagePage(activePage);
  const figure  = imgPage && activePage.content.find(b => b.type === 'figure');

  return (
    <div className="man-root">

      {/* ── Left nav ── */}
      <aside className="man-nav">
        <div className="man-nav-header">
          <div className="man-nav-title">User Manual</div>
          <div className="man-nav-version">v5.0 · November 2026</div>
        </div>

        <nav className="man-nav-list">
          {MANUAL_PARTS.map(part => {
            const isExpanded = !!expandedParts[part.id];
            return (
              <div key={part.id} className="man-part">
                <button
                  className={`man-part-btn${isExpanded ? ' expanded' : ''}`}
                  onClick={() => togglePart(part.id)}
                >
                  <span className="man-part-arrow">
                    {isExpanded
                      ? <ExpandMoreOutlinedIcon sx={{ fontSize: 16 }} />
                      : <ChevronRightOutlinedIcon sx={{ fontSize: 16 }} />}
                  </span>
                  <span className="man-part-label">{part.title}</span>
                </button>

                {isExpanded && (
                  <div className="man-pages">
                    {part.pages.map(page => (
                      <button
                        key={page.id}
                        className={`man-page-btn${activePage?.id === page.id ? ' active' : ''}`}
                        onClick={() => selectPage(page, part.id)}
                      >
                        {page.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </aside>

      {/* ── Content area ── */}
      <main className="man-content">

        {/* Top bar */}
        <div className="man-topbar">
          <div className="man-breadcrumb">
            {MANUAL_PARTS.find(p => p.pages.some(pg => pg.id === activePage?.id))?.title}
            {activePage && <><span className="man-breadcrumb-sep">›</span>{activePage.title}</>}
          </div>
          <a
            href="/SMUnite_User_Manual_v5.pdf"
            download="SMUnite_User_Manual_v5.pdf"
            className="man-download-btn"
          >
            <FileDownloadOutlinedIcon sx={{ fontSize: 16 }} />
            Download PDF
          </a>
        </div>

        {/* ── Image-fit view — no scroll, image fills the panel ── */}
        {imgPage && figure ? (
          <div className="man-imgview">
            <div className="man-imgview-frame">
              <img src={figure.src} alt={figure.caption} className="man-imgview-img" />
            </div>
            <div className="man-imgview-footer">
              <div className="man-imgview-caption">{figure.caption}</div>
              <PageNav activePage={activePage} selectPage={selectPage} />
            </div>
          </div>
        ) : (
          /* ── Scrollable text article ── */
          activePage && (
            <article className="man-article">
              <h2 className="man-page-title">{activePage.title}</h2>
              {activePage.content.map((block, i) => (
                <Block key={i} block={block} />
              ))}
              <PageNav activePage={activePage} selectPage={selectPage} />
            </article>
          )
        )}
      </main>
    </div>
  );
}
