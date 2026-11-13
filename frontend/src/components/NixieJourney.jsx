import React, { useEffect, useRef, useState } from 'react';
import './NixieJourney.css';

// ── Journey waypoints ─────────────────────────────────────────────────────────
// SMU home → Asia → Oceania → Americas → Europe → Africa → home
const SMU = { lat: 16.483, lng: 121.155, label: "Saint Mary's University", country: 'Philippines' };

const WAYPOINTS = [
  // Asia
  { lat: 35.682,  lng: 139.759,  label: 'Tokyo',         country: 'Japan'           },
  { lat: 37.566,  lng: 126.978,  label: 'Seoul',          country: 'South Korea'     },
  { lat: 31.230,  lng: 121.473,  label: 'Shanghai',       country: 'China'           },
  // Oceania
  { lat: -33.868, lng: 151.209,  label: 'Sydney',         country: 'Australia'       },
  { lat: -36.848, lng: 174.763,  label: 'Auckland',       country: 'New Zealand'     },
  { lat: -18.141, lng: 178.441,  label: 'Suva',           country: 'Fiji'            },
  // Americas
  { lat: 37.774,  lng: -122.419, label: 'San Francisco',  country: 'USA'             },
  { lat: 43.651,  lng:  -79.347, label: 'Toronto',        country: 'Canada'          },
  { lat: -23.550, lng:  -46.633, label: 'São Paulo',      country: 'Brazil'          },
  // Europe
  { lat: 51.507,  lng:   -0.127, label: 'London',         country: 'United Kingdom'  },
  { lat: 48.856,  lng:    2.352, label: 'Paris',          country: 'France'          },
  { lat: 52.520,  lng:   13.405, label: 'Berlin',         country: 'Germany'         },
  // Africa
  { lat: -26.204, lng:   28.047, label: 'Johannesburg',   country: 'South Africa'    },
  { lat:  -1.286, lng:   36.817, label: 'Nairobi',        country: 'Kenya'           },
  { lat:  33.988, lng:   -6.854, label: 'Rabat',          country: 'Morocco'         },
];

const FULL_ROUTE   = [SMU, ...WAYPOINTS, SMU];
const SESSION_KEY  = 'smunite_nixie_played';
const SEG_DURATION = 2200; // ms per segment

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
}

function lerpLatLng(a, b, t) {
  let dlng = b.lng - a.lng;
  if (dlng > 180)  dlng -= 360;
  if (dlng < -180) dlng += 360;
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + dlng * t };
}

function coordToScreen(globe, lat, lng) {
  try {
    const c = globe.getScreenCoords(lat, lng, 0.02);
    return c || null;
  } catch { return null; }
}

export default function NixieJourney({ globeInstance, isActive, onTrail, onDone }) {
  // ── All animation state lives in refs so tick() never needs to recreate ──
  const rafRef       = useRef(null);
  const segRef       = useRef(0);
  const startRef     = useRef(null);
  const doneRef      = useRef(false);

  // Keep latest prop values in refs — read inside rAF without adding to deps
  const globeRef   = useRef(globeInstance);
  const onTrailRef = useRef(onTrail);
  const onDoneRef  = useRef(onDone);
  useEffect(() => { globeRef.current   = globeInstance; }, [globeInstance]);
  useEffect(() => { onTrailRef.current = onTrail;       }, [onTrail]);
  useEffect(() => { onDoneRef.current  = onDone;        }, [onDone]);

  // ── Visible React state (only for rendering) ──
  const [nixiePos,  setNixiePos]  = useState({ x: -100, y: -100 });
  const [nixieFlip, setNixieFlip] = useState(false);
  const [label,     setLabel]     = useState('');
  const [labelPos,  setLabelPos]  = useState({ x: 0, y: 0 });
  const [visible,   setVisible]   = useState(false);
  const [fadeOut,   setFadeOut]   = useState(false);

  // ── tick — stable function reference, never recreated ──
  const tickRef = useRef(null);
  tickRef.current = function tick(timestamp) {
    const globe = globeRef.current;
    if (!globe) return;
    if (!startRef.current) startRef.current = timestamp;

    const seg = segRef.current;
    if (seg >= FULL_ROUTE.length - 1) {
      // Journey complete
      if (doneRef.current) return;
      doneRef.current = true;
      cancelAnimationFrame(rafRef.current);
      setFadeOut(true);
      setTimeout(() => {
        setVisible(false);
        setFadeOut(false);
        setNixiePos({ x: -100, y: -100 });
        setLabel('');
        globe.pointOfView({ lat: 16.48, lng: 121.16, altitude: 1.8 }, 2000);
        setTimeout(() => { globe.controls().autoRotate = true; }, 2200);
        try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* ignore */ }
        onDoneRef.current?.();
      }, 600);
      return;
    }

    const elapsed = timestamp - startRef.current;
    const t  = Math.min(elapsed / SEG_DURATION, 1);
    const et = easeInOut(t);

    const from = FULL_ROUTE[seg];
    const to   = FULL_ROUTE[seg + 1];
    const cur  = lerpLatLng(from, to, et);

    const pos = coordToScreen(globe, cur.lat, cur.lng);
    if (pos) {
      setNixiePos({ x: pos.x, y: pos.y });

      let dlng = to.lng - from.lng;
      if (dlng > 180)  dlng -= 360;
      if (dlng < -180) dlng += 360;
      setNixieFlip(dlng < 0);

      if (t > 0.75) {
        const dp = coordToScreen(globe, to.lat, to.lng);
        if (dp) {
          const lbl = to === SMU ? "Home — Saint Mary's University" : `${to.label} · ${to.country}`;
          setLabel(lbl);
          setLabelPos({ x: dp.x, y: dp.y - 38 });
        }
      } else {
        setLabel('');
      }
    }

    if (t >= 1) {
      onTrailRef.current?.({ from, to });
      segRef.current  += 1;
      startRef.current = null;
      setLabel('');
      const nextSeg = segRef.current;
      if (nextSeg < FULL_ROUTE.length - 1) {
        const next = FULL_ROUTE[nextSeg + 1] || SMU;
        globe.pointOfView(
          { lat: next.lat, lng: next.lng, altitude: 1.3 },
          SEG_DURATION * 0.6
        );
      }
    }

    rafRef.current = requestAnimationFrame(ts => tickRef.current(ts));
  };

  // ── Start/stop effect — only re-runs when isActive flips ──
  useEffect(() => {
    if (!isActive) return;

    const globe = globeRef.current;
    if (!globe) return;

    try {
      if (sessionStorage.getItem(SESSION_KEY)) {
        onDoneRef.current?.();
        return;
      }
    } catch { /* ignore */ }

    // Reset everything for a fresh run
    doneRef.current  = false;
    segRef.current   = 0;
    startRef.current = null;
    cancelAnimationFrame(rafRef.current);

    globe.controls().autoRotate = false;
    globe.pointOfView({ lat: SMU.lat, lng: SMU.lng, altitude: 0.8 }, 1200);

    const startTimer = setTimeout(() => {
      setVisible(true);
      setFadeOut(false);
      globe.pointOfView(
        { lat: WAYPOINTS[0].lat, lng: WAYPOINTS[0].lng, altitude: 1.3 },
        SEG_DURATION * 0.6
      );
      rafRef.current = requestAnimationFrame(ts => tickRef.current(ts));
    }, 1300);

    return () => {
      clearTimeout(startTimer);
      cancelAnimationFrame(rafRef.current);
    };
  }, [isActive]); // ← ONLY isActive — no tick, no onTrail, no globeInstance

  if (!visible) return null;

  return (
    <>
      <img
        src="/nixie.png"
        alt="Nixie"
        className={`nixie-sprite${fadeOut ? ' nixie-fade-out' : ''}`}
        style={{
          left: nixiePos.x,
          top:  nixiePos.y,
          transform: `translate(-50%, -50%) scaleX(${nixieFlip ? -1 : 1})`,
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
