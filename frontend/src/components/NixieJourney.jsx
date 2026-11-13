import React, { useEffect, useRef, useState, useCallback } from 'react';
import './NixieJourney.css';

const SMU = { lat: 16.483, lng: 121.155, label: "Saint Mary's University", country: 'Philippines' };

const WAYPOINTS = [
  // Asia
  { lat: 35.682, lng: 139.759, label: 'Tokyo',         country: 'Japan' },
  { lat: 37.566, lng: 126.978, label: 'Seoul',          country: 'South Korea' },
  { lat: 31.230, lng: 121.473, label: 'Shanghai',       country: 'China' },
  // Oceania
  { lat: -33.868, lng: 151.209, label: 'Sydney',        country: 'Australia' },
  { lat: -36.848, lng: 174.763, label: 'Auckland',      country: 'New Zealand' },
  { lat: -18.141, lng: 178.441, label: 'Suva',          country: 'Fiji' },
  // Americas
  { lat: 37.774,  lng: -122.419, label: 'San Francisco', country: 'USA' },
  { lat: 43.651,  lng:  -79.347, label: 'Toronto',       country: 'Canada' },
  { lat: -23.550, lng:  -46.633, label: 'São Paulo',     country: 'Brazil' },
  // Europe
  { lat: 51.507, lng:  -0.127, label: 'London',  country: 'United Kingdom' },
  { lat: 48.856, lng:   2.352, label: 'Paris',   country: 'France' },
  { lat: 52.520, lng:  13.405, label: 'Berlin',  country: 'Germany' },
  // Africa
  { lat: -26.204, lng: 28.047, label: 'Johannesburg', country: 'South Africa' },
  { lat:  -1.286, lng: 36.817, label: 'Nairobi',      country: 'Kenya' },
  { lat:  33.988, lng:  -6.854, label: 'Rabat',       country: 'Morocco' },
];

// Full route: SMU → all stops → back to SMU
const FULL_ROUTE = [SMU, ...WAYPOINTS, SMU];

const SESSION_KEY = 'smunite_nixie_played';
const SEG_DURATION = 1800; // ms per segment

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

export default function NixieJourney({ globeInstance, isActive, onTrail, onDone }) {
  const [nixiePos,    setNixiePos]    = useState(null);   // { x, y }
  const [nixieFlip,   setNixieFlip]   = useState(false);
  const [label,       setLabel]       = useState('');
  const [labelPos,    setLabelPos]    = useState({ x: 0, y: 0 });
  const [visible,     setVisible]     = useState(false);
  const [fadeOut,     setFadeOut]     = useState(false);

  const rafRef       = useRef(null);
  const segRef       = useRef(0);
  const startRef     = useRef(null);

  const getScreen = useCallback((lat, lng) => {
    if (!globeInstance) return null;
    try { return globeInstance.getScreenCoords(lat, lng, 0.02); }
    catch { return null; }
  }, [globeInstance]);

  const finish = useCallback(() => {
    // Fade Nixie out
    setFadeOut(true);
    setTimeout(() => {
      setVisible(false);
      setFadeOut(false);
      setNixiePos(null);
      setLabel('');
      // Zoom back out and re-enable rotation
      if (globeInstance) {
        globeInstance.pointOfView({ lat: 16.48, lng: 121.16, altitude: 1.8 }, 2000);
        setTimeout(() => {
          if (globeInstance) globeInstance.controls().autoRotate = true;
        }, 2200);
      }
      // Mark as played for this session
      try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* ignore */ }
      onDone?.();
    }, 600);
  }, [globeInstance, onDone]);

  const tick = useCallback((timestamp) => {
    if (!globeInstance) return;
    if (!startRef.current) startRef.current = timestamp;

    const seg = segRef.current;
    if (seg >= FULL_ROUTE.length - 1) { finish(); return; }

    const elapsed = timestamp - startRef.current;
    const t  = Math.min(elapsed / SEG_DURATION, 1);
    const et = easeInOut(t);

    const from = FULL_ROUTE[seg];
    const to   = FULL_ROUTE[seg + 1];
    const cur  = lerpLatLng(from, to, et);

    const pos = getScreen(cur.lat, cur.lng);
    if (pos) {
      setNixiePos({ x: pos.x, y: pos.y });
      // Flip sprite when travelling westward
      let dlng = to.lng - from.lng;
      if (dlng > 180) dlng -= 360;
      if (dlng < -180) dlng += 360;
      setNixieFlip(dlng < 0);

      // Show label as she approaches destination
      if (t > 0.72 && to !== SMU) {
        const dp = getScreen(to.lat, to.lng);
        if (dp) {
          setLabel(`${to.label} · ${to.country}`);
          setLabelPos({ x: dp.x, y: dp.y - 38 });
        }
      } else if (t <= 0.72) {
        setLabel('');
      }
    }

    if (t >= 1) {
      // Advance segment, fly camera to next stop
      segRef.current += 1;
      startRef.current = null;
      setLabel('');

      const nextSeg = segRef.current;
      if (nextSeg < FULL_ROUTE.length - 1) {
        const next = FULL_ROUTE[nextSeg + 1] || SMU;
        globeInstance.pointOfView(
          { lat: next.lat, lng: next.lng, altitude: 1.3 },
          SEG_DURATION * 0.7
        );
      }
    }

    rafRef.current = requestAnimationFrame(tick);
  }, [globeInstance, getScreen, finish]);

  useEffect(() => {
    if (!isActive || !globeInstance) return;

    // Check session flag
    try {
      if (sessionStorage.getItem(SESSION_KEY)) { onDone?.(); return; }
    } catch { /* ignore */ }

    // Fly to SMU close-up first
    globeInstance.controls().autoRotate = false;
    globeInstance.pointOfView({ lat: SMU.lat, lng: SMU.lng, altitude: 0.6 }, 1200);

    // Show Nixie after camera settles
    const startTimer = setTimeout(() => {
      segRef.current  = 0;
      startRef.current = null;
      setVisible(true);
      setFadeOut(false);

      // Fly to first stop so camera is ahead of Nixie
      globeInstance.pointOfView(
        { lat: WAYPOINTS[0].lat, lng: WAYPOINTS[0].lng, altitude: 1.3 },
        SEG_DURATION * 0.7
      );

      rafRef.current = requestAnimationFrame(tick);
    }, 1400);

    return () => {
      clearTimeout(startTimer);
      cancelAnimationFrame(rafRef.current);
    };
  }, [isActive, globeInstance, tick, onDone]);

  if (!visible || !nixiePos) return null;

  return (
    <>
      {/* Nixie sprite */}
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

      {/* Destination label */}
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
