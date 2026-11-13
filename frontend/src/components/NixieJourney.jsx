import React, { useEffect, useRef, useState, useCallback } from 'react';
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
  // Handle antimeridian wrap for lng
  let dlng = b.lng - a.lng;
  if (dlng > 180)  dlng -= 360;
  if (dlng < -180) dlng += 360;
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + dlng * t };
}

function coordToScreen(globe, lat, lng) {
  try {
    const coords = globe.getScreenCoords(lat, lng, 0.02);
    if (!coords) return null;
    return coords;
  } catch { return null; }
}

// Props:
//   globeInstance — the globe-gl instance
//   isActive      — set true to start the journey
//   onTrail(arc)  — called when each segment completes, with { from, to }
//   onDone()      — called when the full journey ends
export default function NixieJourney({ globeInstance, isActive, onTrail, onDone }) {
  const rafRef       = useRef(null);
  const segmentRef   = useRef(0);
  const startTimeRef = useRef(null);
  const doneRef      = useRef(false); // guard so finish() fires exactly once

  const [label,       setLabel]       = useState('');
  const [labelPos,    setLabelPos]    = useState({ x: 0, y: 0 });
  const [nixiePos,    setNixiePos]    = useState({ x: -100, y: -100 });
  const [nixieFlip,   setNixieFlip]   = useState(false);
  const [visible,     setVisible]     = useState(false);
  const [fadeOut,     setFadeOut]     = useState(false);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    setNixiePos({ x: -100, y: -100 });
    setLabel('');
    segmentRef.current   = 0;
    startTimeRef.current = null;
  }, []);

  const finish = useCallback(() => {
    if (doneRef.current) return; // prevent double-fire
    doneRef.current = true;
    stop();
    setFadeOut(true);
    setTimeout(() => {
      setVisible(false);
      setFadeOut(false);
      setNixiePos({ x: -100, y: -100 });
      setLabel('');
      if (globeInstance) {
        globeInstance.pointOfView({ lat: 16.48, lng: 121.16, altitude: 1.8 }, 2000);
        setTimeout(() => {
          if (globeInstance) globeInstance.controls().autoRotate = true;
        }, 2200);
      }
      // Write session flag BEFORE calling onDone so GlobalMap's trigger
      // effect sees it immediately on the next render cycle.
      try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* ignore */ }
      onDone?.();
    }, 600);
  }, [globeInstance, onDone, stop]);

  const tick = useCallback((timestamp) => {
    if (!globeInstance) return;
    if (!startTimeRef.current) startTimeRef.current = timestamp;

    const seg = segmentRef.current;
    if (seg >= FULL_ROUTE.length - 1) {
      finish();
      return;
    }

    const elapsed = timestamp - startTimeRef.current;
    const t  = Math.min(elapsed / SEG_DURATION, 1);
    const et = easeInOut(t);

    const from = FULL_ROUTE[seg];
    const to   = FULL_ROUTE[seg + 1];
    const cur  = lerpLatLng(from, to, et);

    const pos = coordToScreen(globeInstance, cur.lat, cur.lng);
    if (pos) {
      setNixiePos({ x: pos.x, y: pos.y });

      // Flip sprite when travelling westward
      let dlng = to.lng - from.lng;
      if (dlng > 180)  dlng -= 360;
      if (dlng < -180) dlng += 360;
      setNixieFlip(dlng < 0);

      // Show destination label as Nixie approaches
      if (t > 0.75) {
        const dp = coordToScreen(globeInstance, to.lat, to.lng);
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
      // Segment complete — report arc trail and advance
      onTrail?.({ from, to });
      segmentRef.current  += 1;
      startTimeRef.current = null;
      setLabel('');

      // Fly camera ahead to next stop
      const nextSeg = segmentRef.current;
      if (nextSeg < FULL_ROUTE.length - 1) {
        const next = FULL_ROUTE[nextSeg + 1] || SMU;
        globeInstance.pointOfView(
          { lat: next.lat, lng: next.lng, altitude: 1.3 },
          SEG_DURATION * 0.6
        );
      }
    }

    rafRef.current = requestAnimationFrame(tick);
  }, [globeInstance, finish, onTrail]);

  useEffect(() => {
    if (!isActive || !globeInstance) return;

    // If already played this session, just call onDone and bail
    try {
      if (sessionStorage.getItem(SESSION_KEY)) {
        onDone?.();
        return;
      }
    } catch { /* ignore */ }

    // Reset done guard for this new run
    doneRef.current      = false;
    segmentRef.current   = 0;
    startTimeRef.current = null;

    globeInstance.controls().autoRotate = false;
    globeInstance.pointOfView({ lat: SMU.lat, lng: SMU.lng, altitude: 0.8 }, 1200);

    const startTimer = setTimeout(() => {
      setVisible(true);
      setFadeOut(false);
      // Fly camera to first stop so it's ahead of Nixie
      globeInstance.pointOfView(
        { lat: WAYPOINTS[0].lat, lng: WAYPOINTS[0].lng, altitude: 1.3 },
        SEG_DURATION * 0.6
      );
      rafRef.current = requestAnimationFrame(tick);
    }, 1300);

    return () => {
      clearTimeout(startTimer);
      cancelAnimationFrame(rafRef.current);
    };
  }, [isActive, globeInstance, tick, onDone]);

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
