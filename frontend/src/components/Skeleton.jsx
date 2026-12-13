/**
 * Skeleton loading components
 *
 * <Skeleton />                  — single shimmer bar
 * <SkeletonTableRows />         — N rows × cols shimmer cells inside <tbody>
 * <SkeletonCards />             — N card-shaped shimmer blocks
 * <SkeletonText lines={3} />    — stacked text line shimmers
 * <SkeletonDetailRows rows={5}/>— label/value grid shimmers
 * <SkeletonDashboard />         — full dashboard layout shimmer
 * <SkeletonPartnerHistory />    — partner history card grid shimmer
 * <SkeletonTimeline rows={4} /> — timeline shimmer inside the modal
 */
import React from 'react';
import './Skeleton.css';

// ── Single shimmer bar ────────────────────────────────────────────────────
export function Skeleton({ width = '100%', height = 14, borderRadius = 6, style = {} }) {
  return (
    <div
      className="sk-bar"
      style={{ width, height, borderRadius, ...style }}
    />
  );
}

// ── Table rows ────────────────────────────────────────────────────────────
export function SkeletonTableRows({ rows = 6, cols = 5 }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r} className="sk-row">
          {Array.from({ length: cols }).map((_, c) => (
            <td key={c} style={{ padding: '12px 14px' }}>
              <Skeleton height={13} width={c === 0 ? '70%' : c === cols - 1 ? '40%' : '85%'} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

// ── Card grid (Events, Memberships) ───────────────────────────────────────
export function SkeletonCards({ count = 6 }) {
  return (
    <div className="sk-cards">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="sk-card">
          <Skeleton height={16} width="60%" style={{ marginBottom: 10 }} />
          <Skeleton height={12} width="90%" style={{ marginBottom: 6 }} />
          <Skeleton height={12} width="75%" style={{ marginBottom: 6 }} />
          <Skeleton height={12} width="50%" style={{ marginBottom: 14 }} />
          <div style={{ display: 'flex', gap: 8 }}>
            <Skeleton height={26} width={70} borderRadius={20} />
            <Skeleton height={26} width={70} borderRadius={20} />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Stacked text lines ────────────────────────────────────────────────────
export function SkeletonText({ lines = 3, gap = 8 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap }}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          height={13}
          width={i === lines - 1 ? '55%' : i % 2 === 0 ? '100%' : '85%'}
        />
      ))}
    </div>
  );
}

// ── Detail row grid (modals / panels) ─────────────────────────────────────
export function SkeletonDetailRows({ rows = 5 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12 }}>
          <Skeleton height={12} width="80%" />
          <Skeleton height={12} width={i % 2 === 0 ? '90%' : '60%'} />
        </div>
      ))}
    </div>
  );
}

// ── Dashboard full-page skeleton ──────────────────────────────────────────
export function SkeletonDashboard() {
  return (
    <div className="sk-dashboard">
      {/* Header */}
      <div className="sk-dash-header">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Skeleton height={22} width={220} />
          <Skeleton height={13} width={300} />
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Skeleton height={36} width={220} borderRadius={8} />
          <Skeleton height={36} width={130} borderRadius={8} />
        </div>
      </div>

      {/* Stat cards */}
      <div className="sk-stat-grid">
        {[80, 90, 100, 75, 70, 70, 80, 80].map((w, i) => (
          <div key={i} className="sk-stat-card">
            <Skeleton height={18} width={18} borderRadius={4} style={{ marginBottom: 6 }} />
            <Skeleton height={10} width={w} style={{ marginBottom: 6 }} />
            <Skeleton height={22} width={35} />
          </div>
        ))}
      </div>

      {/* Mid: globe + right column */}
      <div className="sk-dash-mid">
        {/* Globe card */}
        <div className="sk-card sk-globe-card">
          <Skeleton height={14} width={180} style={{ marginBottom: 14 }} />
          <Skeleton height="100%" width="100%" borderRadius={10} style={{ minHeight: 300 }} />
        </div>

        {/* Right column */}
        <div className="sk-dash-right">
          {/* Region chart */}
          <div className="sk-card">
            <Skeleton height={14} width={170} style={{ marginBottom: 16 }} />
            <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
              <Skeleton height={130} width={130} borderRadius="50%" />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 9 }}>
                {[90, 110, 75, 100].map((w, i) => (
                  <Skeleton key={i} height={12} width={w} />
                ))}
              </div>
            </div>
          </div>

          {/* Activity + quick actions */}
          <div style={{ display: 'flex', gap: 14, flex: 1 }}>
            <div className="sk-card" style={{ flex: 2 }}>
              <Skeleton height={14} width={130} style={{ marginBottom: 14 }} />
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} style={{ display: 'flex', gap: 10, marginBottom: 12, alignItems: 'flex-start' }}>
                  <Skeleton height={10} width={10} borderRadius="50%" style={{ marginTop: 2, flexShrink: 0 }} />
                  <div style={{ flex: 1 }}>
                    <Skeleton height={12} width="70%" style={{ marginBottom: 5 }} />
                    <Skeleton height={11} width="90%" />
                  </div>
                  <Skeleton height={11} width={50} style={{ flexShrink: 0 }} />
                </div>
              ))}
            </div>
            <div className="sk-card" style={{ flex: 1 }}>
              <Skeleton height={14} width={100} style={{ marginBottom: 14 }} />
              {[1,2,3].map(i => (
                <Skeleton key={i} height={34} width="100%" borderRadius={8} style={{ marginBottom: 8 }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Partner history card grid skeleton ────────────────────────────────────
export function SkeletonPartnerHistory({ count = 8 }) {
  return (
    <div className="sk-cards">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="sk-card">
          {/* top: name + renewal badge */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
            <div style={{ flex: 1 }}>
              <Skeleton height={15} width="75%" style={{ marginBottom: 6 }} />
              <Skeleton height={11} width="50%" />
            </div>
            <Skeleton height={22} width={70} borderRadius={20} style={{ flexShrink: 0 }} />
          </div>
          {/* meta rows */}
          {['55%', '45%', '55%'].map((w, j) => (
            <div key={j} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 7 }}>
              <Skeleton height={11} width={60} />
              <Skeleton height={11} width={w} />
            </div>
          ))}
          {/* footer */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12 }}>
            <Skeleton height={11} width={90} />
            <Skeleton height={11} width={50} />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Timeline shimmer (inside the modal) ───────────────────────────────────
export function SkeletonTimeline({ rows = 4 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="sk-timeline-item">
          <div className="sk-timeline-dot" />
          <div className="sk-timeline-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <Skeleton height={14} width="55%" />
              <Skeleton height={20} width={65} borderRadius={20} />
            </div>
            <Skeleton height={11} width="80%" style={{ marginBottom: 6 }} />
            <Skeleton height={11} width="60%" style={{ marginBottom: 6 }} />
            <Skeleton height={11} width="40%" />
          </div>
        </div>
      ))}
    </div>
  );
}
