import React, { useEffect, useRef, useState, useCallback } from 'react';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import { useTour, tourSteps } from '../context/TourContext';
import './Tour.css';

const PADDING = 6;
const TIP_WIDTH = 320;
const TIP_EST_HEIGHT = 200;
const GAP = 14;

export default function Tour() {
  const { isTourOpen, stepIndex, totalSteps, nextStep, prevStep, closeTour } = useTour();

  const [rect, setRect] = useState(null);
  const [tipPos, setTipPos] = useState({ top: 0, left: 0 });
  const rafRef = useRef(0);

  const step = isTourOpen ? tourSteps[stepIndex] : null;

  const compute = useCallback(() => {
    if (!isTourOpen || !step) return;

    const isMobile = window.innerWidth < 768;
    const sel = isMobile && step.mobileSelector ? step.mobileSelector : step.selector;
    const target = sel ? document.querySelector(sel) : null;

    if (!target) { setRect(null); return; }

    const r = target.getBoundingClientRect();
    const onScreen =
      r.bottom > 0 && r.top < window.innerHeight &&
      r.right > 0  && r.left < window.innerWidth;
    if (!onScreen) { setRect(null); return; }

    setRect({
      top: r.top - PADDING,
      left: r.left - PADDING,
      width: r.width + PADDING * 2,
      height: r.height + PADDING * 2,
    });

    const placement = step.placement || 'bottom';
    let top, left;

    if (placement === 'right') {
      top = r.top + r.height / 2 - TIP_EST_HEIGHT / 2 + (step.offsetY ?? 0);
      left = r.right + GAP;
      // flip left if no room on right
      if (left + TIP_WIDTH > window.innerWidth - 12) left = r.left - TIP_WIDTH - GAP;
      // flip above if tooltip would go off bottom
      if (top + TIP_EST_HEIGHT > window.innerHeight - 12) top = r.bottom - TIP_EST_HEIGHT;
      // flip below if tooltip would go off top
      if (top < 12) top = 12;
    } else if (placement === 'left') {
      top = r.top + r.height / 2 - TIP_EST_HEIGHT / 2;
      left = r.left - TIP_WIDTH - GAP;
      if (left < 12) left = r.right + GAP;
      if (top + TIP_EST_HEIGHT > window.innerHeight - 12) top = r.bottom - TIP_EST_HEIGHT;
      if (top < 12) top = 12;
    } else if (placement === 'top') {
      top = r.top - TIP_EST_HEIGHT - GAP;
      left = r.left + r.width / 2 - TIP_WIDTH / 2;
      // flip below if not enough room above
      if (top < 12) top = r.bottom + GAP;
      // respect minLeft
      if (step.minLeft != null) left = Math.max(step.minLeft, left);
    } else {
      // bottom (default)
      top = r.bottom + GAP;
      left = r.left + r.width / 2 - TIP_WIDTH / 2;
      // flip above if not enough room below
      if (top + TIP_EST_HEIGHT > window.innerHeight - 12) top = r.top - TIP_EST_HEIGHT - GAP;
    }

    left = Math.max(step.minLeft ?? 12, Math.min(left, window.innerWidth - TIP_WIDTH - 12));
    top  = Math.max(12, Math.min(top,  window.innerHeight - TIP_EST_HEIGHT - 12));
    setTipPos({ top, left });
  }, [isTourOpen, step, stepIndex]);

  // Recompute when the step changes.
  useEffect(() => {
    if (!isTourOpen) return;
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(compute);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isTourOpen, stepIndex, compute]);

  // Recompute on resize / scroll.
  useEffect(() => {
    if (!isTourOpen) return;
    window.addEventListener('resize', compute);
    window.addEventListener('scroll', compute, true);
    return () => {
      window.removeEventListener('resize', compute);
      window.removeEventListener('scroll', compute, true);
    };
  }, [isTourOpen, compute]);

  // Keyboard: Esc closes, arrows navigate.
  useEffect(() => {
    if (!isTourOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape')     closeTour();
      else if (e.key === 'ArrowRight') nextStep();
      else if (e.key === 'ArrowLeft')  prevStep();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isTourOpen, closeTour, nextStep, prevStep]);

  // Lock body scroll while tour is open.
  useEffect(() => {
    if (!isTourOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [isTourOpen]);

  if (!isTourOpen || !step) return null;

  const isFirst  = stepIndex === 0;
  const isLast   = stepIndex === totalSteps - 1;
  const centered = !rect;

  return (
    <div className="tour-root" role="dialog" aria-label="SMUnite tutorial">
      {centered ? (
        <div className="tour-dim-flat" />
      ) : (
        <div
          className="tour-spotlight"
          style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
        />
      )}

      <div className="tour-blocker" />

      <div
        className={`tour-tooltip${centered ? ' tour-tooltip-center' : ''}`}
        style={centered ? undefined : { top: tipPos.top, left: tipPos.left }}
      >
        <button className="tour-close" onClick={closeTour} title="Close tutorial" aria-label="Close tutorial">
          <CloseOutlinedIcon sx={{ fontSize: 18 }} />
        </button>

        <div className="tour-step-badge">Step {stepIndex + 1} / {totalSteps}</div>
        <h3 className="tour-title">{step.title}</h3>
        <p className="tour-body">{step.body}</p>

        <div className="tour-progress">
          {tourSteps.map((_, i) => (
            <span
              key={i}
              className={`tour-dot${i === stepIndex ? ' active' : ''}${i < stepIndex ? ' done' : ''}`}
            />
          ))}
        </div>

        <div className="tour-actions">
          {!isFirst ? (
            <button className="tour-btn tour-btn-back" onClick={prevStep}>Back</button>
          ) : (
            <span />
          )}
          <div className="tour-actions-right">
            <button className="tour-btn tour-btn-skip" onClick={closeTour}>Skip</button>
            {isLast ? (
              <button className="tour-btn tour-btn-next" onClick={closeTour}>Finish</button>
            ) : (
              <button className="tour-btn tour-btn-next" onClick={nextStep}>
                {isFirst ? 'Start' : 'Next'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
