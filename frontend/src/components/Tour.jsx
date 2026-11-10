import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import { useTour, tourSteps } from '../context/TourContext';
import './Tour.css';

const PADDING = 6;           // breathing room around the highlighted element
const TIP_WIDTH = 320;
const TIP_EST_HEIGHT = 200;   // rough height used for overflow checks
const GAP = 14;

export default function Tour() {
  const { isTourOpen, stepIndex, totalSteps, nextStep, prevStep, closeTour } = useTour();
  const navigate = useNavigate();
  const location = useLocation();

  const [rect, setRect] = useState(null);     // spotlight box (null = centered step)
  const [tipPos, setTipPos] = useState({ top: 0, left: 0 });
  const rafRef = useRef(0);
  const startPathRef = useRef(null);          // route the user was on when the tour started

  const step = isTourOpen ? tourSteps[stepIndex] : null;

  // Compute the spotlight rectangle + tooltip position for the current step.
  const compute = useCallback(() => {
    if (!isTourOpen || !step) return;

    const isMobile = window.innerWidth < 768;
    const sel = isMobile && step.mobileSelector ? step.mobileSelector : step.selector;
    const target = sel ? document.querySelector(sel) : null;

    if (!target) { setRect(null); return; } // centered step

    // Scroll the target into view if the step requests it (e.g. button in a toolbar
    // that may be above the visible scroll area).
    if (step.scrollIntoView) {
      target.scrollIntoView({ block: 'center', behavior: 'instant' });
    }

    const r = target.getBoundingClientRect();
    const onScreen =
      r.bottom > 0 &&
      r.top < window.innerHeight &&
      r.right > 0 &&
      r.left < window.innerWidth;
    if (!onScreen) { setRect(null); return; } // graceful centered fallback

    setRect({
      top: r.top - PADDING,
      left: r.left - PADDING,
      width: r.width + PADDING * 2,
      height: r.height + PADDING * 2,
    });

    // ---- tooltip placement ----
    const placement = step.placement || 'bottom';
    let top, left;

    if (placement === 'right') {
      top = r.top + r.height / 2 - TIP_EST_HEIGHT / 2;
      left = r.right + GAP;
      if (left + TIP_WIDTH > window.innerWidth - 12) left = r.left - TIP_WIDTH - GAP;
    } else if (placement === 'left') {
      top = r.top + r.height / 2 - TIP_EST_HEIGHT / 2;
      left = r.left - TIP_WIDTH - GAP;
      if (left < 12) left = r.right + GAP;
    } else if (placement === 'top') {
      top = r.top - TIP_EST_HEIGHT - GAP;
      left = r.left + r.width / 2 - TIP_WIDTH / 2;
    } else {
      // bottom (default)
      top = r.bottom + GAP;
      left = r.left + r.width / 2 - TIP_WIDTH / 2;
      if (top + TIP_EST_HEIGHT > window.innerHeight - 12) top = r.top - TIP_EST_HEIGHT - GAP;
    }

    left = Math.max(12, Math.min(left, window.innerWidth - TIP_WIDTH - 12));
    top = Math.max(12, Math.min(top, window.innerHeight - TIP_EST_HEIGHT - 12));
    setTipPos({ top, left });
  }, [isTourOpen, step, stepIndex]);

  // Remember the route the tour started on; return there if we drifted to /apply on close.
  useEffect(() => {
    if (isTourOpen) {
      if (startPathRef.current === null) startPathRef.current = location.pathname;
    } else {
      if (location.pathname === '/apply' && startPathRef.current) {
        navigate(startPathRef.current);
      }
      startPathRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTourOpen]);

  // Navigate per-step (for the public-form step) and recompute the spotlight.
  useEffect(() => {
    if (!isTourOpen || !step) return;
    const target = step.route || startPathRef.current || '/dashboard';
    const navigated = location.pathname !== target;
    if (navigated) navigate(target);

    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(compute);
    // when we changed route, give the new page a beat to mount before measuring
    const delay = navigated ? 450 : step.scrollIntoView ? 120 : 0;
    const t = setTimeout(compute, delay);
    return () => { cancelAnimationFrame(rafRef.current); clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTourOpen, stepIndex, step]);

  // Recompute on resize / scroll so the spotlight stays aligned.
  useEffect(() => {
    if (!isTourOpen) return;
    const onResize = () => compute();
    const onScroll = () => compute();
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [isTourOpen, compute]);

  // Keyboard shortcuts: Esc closes, ← / → navigate.
  useEffect(() => {
    if (!isTourOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') closeTour();
      else if (e.key === 'ArrowRight') nextStep();
      else if (e.key === 'ArrowLeft') prevStep();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isTourOpen, closeTour, nextStep, prevStep]);

  // Lock body scroll while the tour is open.
  useEffect(() => {
    if (!isTourOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [isTourOpen]);

  if (!isTourOpen || !step) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;
  const centered = !rect;

  return (
    <div className="tour-root" role="dialog" aria-label="SMUnite tutorial">
      {/* Visual dim — flat for centered steps, spotlight-with-hole otherwise */}
      {centered ? (
        <div className="tour-dim-flat" />
      ) : (
        <div
          className="tour-spotlight"
          style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
        />
      )}

      {/* Transparent interaction blocker — stops clicks reaching the app */}
      <div className="tour-blocker" />

      {/* Tooltip card */}
      <div
        className={`tour-tooltip${centered ? ' tour-tooltip-center' : ''}`}
        style={centered ? undefined : { top: tipPos.top, left: tipPos.left }}
      >
        <button
          className="tour-close"
          onClick={closeTour}
          title="Close tutorial"
          aria-label="Close tutorial"
        >
          <CloseOutlinedIcon sx={{ fontSize: 18 }} />
        </button>

        <div className="tour-step-badge">
          Step {stepIndex + 1} / {totalSteps}
        </div>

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
