/**
 * Skeleton loading components
 *
 * <Skeleton />              — single shimmer bar (default: full width, 14px tall)
 * <SkeletonTableRows />     — N rows × cols shimmer cells inside <tbody>
 * <SkeletonCards />         — N card-shaped shimmer blocks
 * <SkeletonText lines={3} />— stacked text line shimmers
 */
import React from 'react';
import './Skeleton.css';

// Single shimmer bar
export function Skeleton({ width = '100%', height = 14, borderRadius = 6, style = {} }) {
  return (
    <div
      className="sk-bar"
      style={{ width, height, borderRadius, ...style }}
    />
  );
}

// Table rows: renders `rows` <tr> each with `cols` shimmer cells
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

// Card grid skeletons (used by Events, Memberships)
export function SkeletonCards({ count = 6, minWidth = 280 }) {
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

// Stacked text lines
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

// Single detail row shimmer (used in modals/detail panels)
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
