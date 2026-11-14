import React, { useEffect, useRef, useState } from 'react';
import './NixieJourney.css';

// ── Fixed eastbound circumnavigation route ────────────────────────────────────
// SMU → Japan → USA → Brazil → Spain → Egypt → Australia → SMU
// Travels eastward the whole way — no zig-zags, globe spins naturally left-to-right.
const SMU = { lat: 16.483, lng: 121.155, label: "Saint Mary's University", country: 'Philippines' };

const FIXED_STOPS = [
  { country: 'Japan',     fallback: { lat: 35.682,  lng: 139.759 }, label: 'Tokyo'   },
  { country: 'USA',       fallback: { lat: 37.774,  lng: -122.419 }, label: 'San Francisco' },
  { country: 'Brazil',    fallback: { lat: -23.550, lng: -46.633  }, label: 'São Paulo'     },
  { country: 'Spain',     fallback: { lat: 40.416,  lng: -3.703   }, label: 'Madrid'        },
  { country: 'Egypt',     fallback: { lat: 30.044,  lng: 31.236   }, label: 'Cairo'         },
  { country: 'Australia', fallback: { lat: -33.868, lng: 151.209  }, label: 'Sydney'        },
];

const SESSION_KEY  = 'smunite_nixie_played';
const SEG_DURATION = 2800; // ms per segment — slightly slower for a cinematic feel

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
}

function lerpLatLng(a, b, t) {
  // Always interpolate eastward (positive lng direction)
  let dlng = b.lng - a.lng;
  if (dlng < 0) dlng += 360; // force eastbound wrap
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + dlng * t };
}

function coordToScreen(globe, lat, lng) {
  try {
    const c = globe.getScreenCoords(lat, lng, 0.02);
    return c || null;
  } catch { return null; }
}

/**
 * Build the fixed 6-stop eastbound route.
 * For each stop, uses the real partner's coords if one exists in that country,
 * otherwise falls back to the representative city coords.
 */
function buildRoute(partners) {
  const waypoints = FIXED_STOPS.map(stop => {
    // Find an active partner in this country with coords
    const match = (partners || []).find(p =>
      !p.isNational &&
      p.country === stop.country &&
      (p.latitude != null || p.longitude != null)
    );
    if (match && match.latitude != null && match.longitude != null) {
      return {
        lat:     match.latitude,
        lng:     match.longitude,
        label:   match.institutionName,
        country: match.country,
      };
    }
    return { ...stop.fallback, label: stop.label, country: stop.country };
  });

  return [SMU, ...waypoints, SMU];
}

export default function NixieJourney({ globeInstance, partners, isActive, onTrail, onDone }) {
  // ── All animation state in refs — tick() never recreates ──
  const rafRef      = useRef(null);
  const segRef      = useRef(0);
  const startRef    = useRef(null);
  const doneRef     = useRef(false);
  const routeRef    = useRef([SMU, SMU]);
  const timersRef   = useRef([]); // track all setTimeout ids for cleanup

  // Keep latest prop values in refs
  const globeRef    = useRef(globeInstance);
  const onTrailRef  = useRef(onTrail);
  const onDoneRef   = useRef(onDone);
  const partnersRef = useRef(partners);
  useEffect(() => { globeRef.current    = globeInstance; }, [globeInstance]);
  useEffect(() => { onTrailRef.current  = onTrail;       }, [onTrail]);
  useEffect(() => { onDoneRef.current   = onDone;        }, [onDone]);
  useEffect(() => { partnersRef.current = partners;      }, [partners]);

  // ── Visible React state ──
  const [nixiePos,  setNixiePos]  = useState({ x: -100, y: -100 });
  const [nixieFlip, setNixieFlip] = useState(false);
  const [label,     setLabel]     = useState('');
  const [labelPos,  setLabelPos]  = useState({ x: 0, y: 0 });
  const [visible,   setVisible]   = useState(false);
  const [fadeOut,   setFadeOut]   = useState(false);

  // ── Stable tick — reads all state from refs, never stale ──
  const tickRef = useRef(null);
  tickRef.current = function tick(timestamp) {
    const globe = globeRef.current;
    if (!globe) return;

    const isNewSeg = !startRef.current;
    if (isNewSeg) startRef.current = timestamp;

    const route     = routeRef.current;
    const seg       = segRef.current;
    const totalSegs = route.length - 1;

    if (seg >= totalSegs) {
      if (doneRef.current) return;
      doneRef.current = true;
      cancelAnimationFrame(rafRef.current);
      setFadeOut(true);
      // Zoom back in to Philippines
      globe.pointOfView({ lat: SMU.lat, lng: SMU.lng, altitude: 0.5 }, 1800);
      const t1 = setTimeout(() => {
        setVisible(false);
        setFadeOut(false);
        setNixiePos({ x: -100, y: -100 });
        setLabel('');
        globe.pointOfView({ lat: 16.48, lng: 121.16, altitude: 1.8 }, 2000);
        const t2 = setTimeout(() => { globe.controls().autoRotate = true; }, 2200);
        timersRef.current.push(t2);
        try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* ignore */ }
        onDoneRef.current?.();
      }, 2000);
      timersRef.current.push(t1);
      return;
    }

    // Fire onTrail at the START of each segment so the arc animates with Nixie
    if (isNewSeg && seg < totalSegs) {
      const from = route[seg];
      const to   = route[seg + 1];
      onTrailRef.current?.({ from, to });
    }

    const elapsed = timestamp - startRef.current;
    const t  = Math.min(elapsed / SEG_DURATION, 1);
    const et = easeInOut(t);

    const from = route[seg];
    const to   = route[seg + 1];
    const cur  = lerpLatLng(from, to, et);

    // Camera follows Nixie at cruising altitude
    globe.pointOfView({ lat: cur.lat, lng: cur.lng, altitude: 1.6 }, 0);

    const pos = coordToScreen(globe, cur.lat, cur.lng);
    if (pos) {
      setNixiePos({ x: pos.x, y: pos.y });

      // Always eastbound so sprite never flips
      setNixieFlip(false);

      if (t > 0.75) {
        const dp = coordToScreen(globe, to.lat, to.lng);
        if (dp) {
          const isHome = seg === totalSegs - 1;
          const lbl = isHome
            ? "Home — Saint Mary's University"
            : `${to.label} · ${to.country}`;
          setLabel(lbl);
          setLabelPos({ x: dp.x, y: dp.y - 38 });
        }
      } else {
        setLabel('');
      }
    }

    if (t >= 1) {
      segRef.current  += 1;
      startRef.current = null;
      setLabel('');
    }

    rafRef.current = requestAnimationFrame(ts => tickRef.current(ts));
  };

  // ── Start effect — only re-runs when isActive flips ──
  useEffect(() => {
    if (!isActive) return;

    const globe = globeRef.current;
    if (!globe) return;

    // Check session flag — skip if already played (unless replay cleared it)
    try {
      if (sessionStorage.getItem(SESSION_KEY)) {
        onDoneRef.current?.();
        return;
      }
    } catch { /* ignore */ }

    // Build the fixed eastbound route
    routeRef.current = buildRoute(partnersRef.current);

    // Full reset
    doneRef.current  = false;
    segRef.current   = 0;
    startRef.current = null;
    cancelAnimationFrame(rafRef.current);
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];

    // Reset visual state
    setVisible(false);
    setFadeOut(false);
    setNixiePos({ x: -100, y: -100 });
    setLabel('');

    globe.controls().autoRotate = false;

    // Step 1: snap close to Philippines
    globe.pointOfView({ lat: SMU.lat, lng: SMU.lng, altitude: 0.5 }, 0);

    const t0 = setTimeout(() => {
      // Step 2: slow zoom out over 4s
      globe.pointOfView({ lat: SMU.lat, lng: SMU.lng, altitude: 1.6 }, 4000);

      // Step 3: show Nixie at SMU at 1s into the zoom-out
      const t1 = setTimeout(() => {
        try {
          const pos = globe.getScreenCoords(SMU.lat, SMU.lng, 0.02);
          if (pos) setNixiePos({ x: pos.x, y: pos.y });
        } catch { /* ignore */ }
        setVisible(true);
        setFadeOut(false);
      }, 1000);

      // Step 4: start travelling after zoom-out settles
      const t2 = setTimeout(() => {
        rafRef.current = requestAnimationFrame(ts => tickRef.current(ts));
      }, 4200);

      timersRef.current.push(t1, t2);
    }, 600);

    timersRef.current.push(t0);

    return () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
      cancelAnimationFrame(rafRef.current);
    };
  }, [isActive]); // only isActive

  if (!visible) return null;

  return (
    <>
      <img
        src="/nixie.gif"
        alt="Nixie"
        className={`nixie-sprite${fadeOut ? ' nixie-fade-out' : ''}`}
        style={{
          left: nixiePos.x,
          top:  nixiePos.y,
          transform: `translate(-50%, -50%)`,
        }}
      />
      {label && (
        <div
          className="nixie-label"
          style={{ left: labelPos.x, top: labelPos.y }}
        >
          {label}
        </div>
      )}
    </>
  );
}

// ── NixieIntroFly ─────────────────────────────────────────────────────────────
// Animates Nixie flying from the replay button position to the Philippines,
// fading out on arrival, then calls onDone to start the journey.
export function NixieIntroFly({ globeInstance, fromX, fromY, onDone }) {
  const [pos,     setPos]     = useState({ x: fromX, y: fromY });
  const [opacity, setOpacity] = useState(1);
  const rafRef    = useRef(null);
  const startRef  = useRef(null);
  const DURATION  = 900; // ms to fly to Philippines

  useEffect(() => {
    if (!globeInstance) { onDone?.(); return; }

    // Fly the camera toward Philippines
    globeInstance.pointOfView({ lat: SMU.lat, lng: SMU.lng, altitude: 1.6 }, DURATION);

    const animate = (timestamp) => {
      if (!startRef.current) startRef.current = timestamp;
      const t = Math.min((timestamp - startRef.current) / DURATION, 1);
      const et = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;

      // Get current PH screen position (globe may be moving)
      let toX = fromX, toY = fromY;
      try {
        const ph = globeInstance.getScreenCoords(SMU.lat, SMU.lng, 0.02);
        if (ph) { toX = ph.x; toY = ph.y; }
      } catch { /* ignore */ }

      setPos({
        x: fromX + (toX - fromX) * et,
        y: fromY + (toY - fromY) * et,
      });

      // Fade out in the last 30%
      if (t > 0.7) setOpacity(1 - (t - 0.7) / 0.3);

      if (t < 1) {
        rafRef.current = requestAnimationFrame(animate);
      } else {
        setOpacity(0);
        setTimeout(() => onDone?.(), 80);
      }
    };

    rafRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafRef.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <img
      src="/nixie_button.gif"
      alt=""
      style={{
        position:  'absolute',
        left:      pos.x,
        top:       pos.y,
        width:     56,
        height:    56,
        transform: 'translate(-50%, -50%)',
        opacity,
        pointerEvents: 'none',
        zIndex:    25,
        transition: 'opacity 0.08s linear',
        filter: 'drop-shadow(0 0 8px #00f0ff)',
      }}
    />
  );
}
