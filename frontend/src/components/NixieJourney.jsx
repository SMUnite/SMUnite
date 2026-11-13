import React, { useEffect, useRef, useState, useCallback } from 'react';
import './NixieJourney.css';

const SMU = { lat: 16.483, lng: 121.155, label: "Saint Mary's University", country: 'Philippines' };

const WAYPOINTS = [
  { lat: 35.682,  lng: 139.759,  label: 'Tokyo',          country: 'Japan' },
  { lat: 37.566,  lng: 126.978,  label: 'Seoul',           country: 'South Korea' },
  { lat: 31.230,  lng: 121.473,  label: 'Shanghai',        country: 'China' },
  { lat: -33.868, lng: 151.209,  label: 'Sydney',          country: 'Australia' },
  { lat: -36.848, lng: 174.763,  label: 'Auckland',        country: 'New Zealand' },
  { lat: -18.141, lng: 178.441,  label: 'Suva',            country: 'Fiji' },
  { lat: 37.774,  lng: -122.419, label: 'San Francisco',   country: 'USA' },
  { lat: 43.651,  lng: -79.347,  label: 'Toronto',         country: 'Canada' },
  { lat: -23.550, lng: -46.633,  label: 'São Paulo',       country: 'Brazil' },
  { lat: 51.507,  lng: -0.127,   label: 'London',          country: 'United Kingdom' },
  { lat: 48.856,  lng: 2.352,    label: 'Paris',           country: 'France' },
  { lat: 52.520,  lng: 13.405,   label: 'Berlin',          country: 'Germany' },
  { lat: -26.204, lng: 28.047,   label: 'Johannesburg',    country: 'South Africa' },
  { lat: -1.286,  lng: 36.817,   label: 'Nairobi',         country: 'Kenya' },
  { lat: 33.988,  lng: -6.854,   label: 'Rabat',           country: 'Morocco' },
];

const FULL_ROUTE = [SMU, ...WAYPOINTS, SMU];
const SESSION_KEY = 'smunite_nixie_played';
const SEG_DURATION = 1800;

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
}

function lerpLatLng(a, b, t) {
  let dlng = b.lng - a.lng;
  if (dlng > 180)  dlng -= 360;
  if (dlng < -180) dlng += 360;
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + dlng * t };
}

export default function NixieJourney({ globeInstance, isActive, onTrail, onDone }) {
  const [nixiePos,  setNixiePos]  = useState(null);
  const [nixieFlip, setNixieFlip] = useState(false);
  const [label,     setLabel]     = useState('');
  const [labelPos,  setLabelPos]  = useState({ x: 0, y: 0 });
  const [visible,   setVisible]   = useState(false);
  const [fadeOut,   setFadeOut]   = useState(false);

  const rafRef   = useRef(null);
  const segRef   = useRef(0);
  const startRef = useRef(null);

  const getScreen = useCallback((lat, lng) => {
    if (!globeInstance) return null;
    try { return globeInstance.getScreenCoords(lat, lng, 0.02); }
    catch { return null; }
  }, [globeInstance]);

  const finish = useCallback(() => {
    setFadeOut(true);
    setTimeout(() => {
      setVisible(false);
      setFadeOut(false);
      setNixiePos(null);
      setLabel('');
      if (globeInstance) {
        globeInstance.pointOfView({ lat: 16.48, lng: 121.16, altitude: 1.8 }, 2000);
        setTimeout(() => {
          if (globeInstance) globeInstance.controls().autoRotate = true;
        }, 2200);
      }
      try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* ignore */ }
      onDone?.();
    }, 700);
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
      let dlng = to.lng - from.lng;
      if (dlng > 180)  dlng -= 360;
      if (dlng < -180) dlng += 360;
      setNixieFlip(dlng < 0);

      if (t > 0.72) {
        const dp = getScreen(to.lat, to.lng);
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
      onTrail?.({ from, to });       // report completed arc to parent
      segRef.current  += 1;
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
  }, [globeInstance, getScreen, finish, onTrail]);

  useEffect(() => {
    if (!isActive || !globeInstance) return;

    try {
      if (sessionStorage.getItem(SESSION_KEY)) { onDone?.(); return; }
    } catch { /* ignore */ }

    globeInstance.controls().autoRotate = false;
    globeInstance.pointOfView({ lat: SMU.lat, lng: SMU.lng, altitude: 0.6 }, 1200);

    const startTimer = setTimeout(() => {
      segRef.current   = 0;
      startRef.current = null;
      setVisible(true);
      setFadeOut(false);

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
