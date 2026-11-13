import React, { useEffect, useRef, useState, useCallback } from 'react';
import './NixieJourney.css';

// ── Journey waypoints ─────────────────────────────────────────────────────────
// SMU home → Asia → Oceania → Americas → Europe → Africa → home
const SMU = { lat: 16.483, lng: 121.155, label: 'Saint Mary\'s University', country: 'Philippines' };

const WAYPOINTS = [
  // Asia
  { lat: 35.682, lng: 139.759, label: 'Tokyo', country: 'Japan' },
  { lat: 37.566, lng: 126.978, label: 'Seoul', country: 'South Korea' },
  { lat: 31.230, lng: 121.473, label: 'Shanghai', country: 'China' },
  // Oceania
  { lat: -33.868, lng: 151.209, label: 'Sydney', country: 'Australia' },
  { lat: -36.848, lng: 174.763, label: 'Auckland', country: 'New Zealand' },
  { lat: -18.141, lng: 178.441, label: 'Suva', country: 'Fiji' },
  // Americas
  { lat: 37.774, lng: -122.419, label: 'San Francisco', country: 'USA' },
  { lat: 43.651, lng:  -79.347, label: 'Toronto', country: 'Canada' },
  { lat: -23.550, lng: -46.633, label: 'São Paulo', country: 'Brazil' },
  // Europe
  { lat: 51.507, lng:  -0.127, label: 'London', country: 'United Kingdom' },
  { lat: 48.856, lng:   2.352, label: 'Paris', country: 'France' },
  { lat: 52.520, lng:  13.405, label: 'Berlin', country: 'Germany' },
  // Africa
  { lat: -26.204, lng: 28.047, label: 'Johannesburg', country: 'South Africa' },
  { lat:  -1.286, lng: 36.817, label: 'Nairobi', country: 'Kenya' },
  { lat:  33.988, lng: -6.854, label: 'Rabat', country: 'Morocco' },
];

const FULL_ROUTE = [SMU, ...WAYPOINTS, SMU];

// Lerp between two lat/lng objects
function lerpLatLng(a, b, t) {
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
}

// Easing function
function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
}

// Convert lat/lng to screen x/y using globe instance
function coordToScreen(globe, lat, lng) {
  try {
    const coords = globe.getScreenCoords(lat, lng, 0.02);
    if (!coords) return null;
    return coords;
  } catch { return null; }
}

export default function NixieJourney({ globeInstance, containerRef, isPlaying, onComplete }) {
  const nixieRef      = useRef(null);
  const labelRef      = useRef(null);
  const rafRef        = useRef(null);
  const segmentRef    = useRef(0);
  const progressRef   = useRef(0);
  const startTimeRef  = useRef(null);
  const [label, setLabel] = useState('');
  const [labelPos, setLabelPos] = useState({ x: 0, y: 0 });
  const [nixiePos, setNixiePos] = useState({ x: -100, y: -100 });
  const [nixieFlipped, setNixieFlipped] = useState(false);
  const [trails, setTrails] = useState([]); // { from, to } pairs already drawn

  const SEG_DURATION = 2200; // ms per segment

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    setNixiePos({ x: -100, y: -100 });
    setLabel('');
    setTrails([]);
    segmentRef.current = 0;
    progressRef.current = 0;
    startTimeRef.current = null;
  }, []);

  const tick = useCallback((timestamp) => {
    if (!globeInstance || !containerRef.current) return;

    if (!startTimeRef.current) startTimeRef.current = timestamp;
    const elapsed = timestamp - startTimeRef.current;
    const seg = segmentRef.current;

    if (seg >= FULL_ROUTE.length - 1) {
      stop();
      onComplete?.();
      return;
    }

    const t = Math.min(elapsed / SEG_DURATION, 1);
    const et = easeInOut(t);

    const from = FULL_ROUTE[seg];
    const to   = FULL_ROUTE[seg + 1];
    const cur  = lerpLatLng(from, to, et);

    // Update Nixie screen position
    const pos = coordToScreen(globeInstance, cur.lat, cur.lng);
    if (pos) {
      setNixiePos({ x: pos.x, y: pos.y });
      // Flip sprite based on direction of travel
      setNixieFlipped(to.lng < from.lng);
      // Show destination label as we approach
      if (t > 0.75) {
        const destPos = coordToScreen(globeInstance, to.lat, to.lng);
        if (destPos) {
          setLabel(`${to.label}, ${to.country}`);
          setLabelPos({ x: destPos.x, y: destPos.y - 36 });
        }
      } else {
        setLabel('');
      }
    }

    if (t >= 1) {
      // Segment complete — add trail and advance
      setTrails(prev => [...prev, { from, to }]);
      segmentRef.current += 1;
      startTimeRef.current = null;
      // Fly camera to next destination
      if (seg + 1 < FULL_ROUTE.length - 1) {
        const next = FULL_ROUTE[seg + 1];
        globeInstance.pointOfView({ lat: next.lat, lng: next.lng, altitude: 1.4 }, SEG_DURATION * 0.6);
      }
    }

    rafRef.current = requestAnimationFrame(tick);
  }, [globeInstance, containerRef, stop, onComplete]);

  useEffect(() => {
    if (isPlaying) {
      setTrails([]);
      segmentRef.current = 0;
      startTimeRef.current = null;
      // Fly to SMU first
      if (globeInstance) {
        globeInstance.controls().autoRotate = false;
        globeInstance.pointOfView({ lat: SMU.lat, lng: SMU.lng, altitude: 0.8 }, 1200);
      }
      // Start ticking after camera settles
      setTimeout(() => {
        rafRef.current = requestAnimationFrame(tick);
      }, 1300);
    } else {
      stop();
      // Restore autoRotate
      if (globeInstance) globeInstance.controls().autoRotate = true;
    }
    return () => { cancelAnimationFrame(rafRef.current); };
  }, [isPlaying, globeInstance, tick, stop]);

  if (!isPlaying) return null;

  return (
    <>
      {/* Nixie sprite */}
      <img
        ref={nixieRef}
        src="/nixie.png"
        alt="Nixie"
        className="nixie-sprite"
        style={{
          left: nixiePos.x,
          top:  nixiePos.y,
          transform: `translate(-50%, -50%) scaleX(${nixieFlipped ? -1 : 1})`,
        }}
      />

      {/* Destination label */}
      {label && (
        <div
          ref={labelRef}
          className="nixie-label"
          style={{ left: labelPos.x, top: labelPos.y }}
        >
          {label}
        </div>
      )}
    </>
  );
}
