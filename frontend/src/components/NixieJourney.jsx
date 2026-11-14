import React, { useEffect, useRef, useState } from 'react';
import './NixieJourney.css';

const SMU = { lat: 16.483, lng: 121.155, label: "Saint Mary's University", country: 'Philippines' };
const SESSION_KEY  = 'smunite_nixie_played';
const SEG_DURATION = 2200; // ms per segment

// Continent visit order — Nixie sweeps outward from Philippines
const CONTINENT_ORDER = ['Asia', 'Oceania', 'Americas', 'Europe', 'Africa'];

// Fallback city coords per country — used when a partner has no lat/lng stored
const COUNTRY_COORDS = {
  // Asia
  Japan: { lat: 35.682, lng: 139.759 }, 'South Korea': { lat: 37.566, lng: 126.978 },
  China: { lat: 31.230, lng: 121.473 }, India: { lat: 28.613, lng: 77.209 },
  Indonesia: { lat: -6.208, lng: 106.845 }, Malaysia: { lat: 3.148, lng: 101.686 },
  Thailand: { lat: 13.754, lng: 100.502 }, Vietnam: { lat: 21.028, lng: 105.834 },
  Taiwan: { lat: 25.047, lng: 121.517 }, Singapore: { lat: 1.352, lng: 103.820 },
  'Hong Kong': { lat: 22.302, lng: 114.177 }, Bangladesh: { lat: 23.810, lng: 90.412 },
  Pakistan: { lat: 33.738, lng: 73.084 }, 'Sri Lanka': { lat: 6.927, lng: 79.861 },
  Cambodia: { lat: 11.562, lng: 104.916 }, Myanmar: { lat: 16.871, lng: 96.195 },
  Nepal: { lat: 27.717, lng: 85.316 }, Laos: { lat: 17.966, lng: 102.600 },
  Mongolia: { lat: 47.922, lng: 106.924 }, Bhutan: { lat: 27.472, lng: 89.639 },
  Kazakhstan: { lat: 51.180, lng: 71.446 }, Uzbekistan: { lat: 41.299, lng: 69.240 },
  // Oceania
  Australia: { lat: -33.868, lng: 151.209 }, 'New Zealand': { lat: -36.848, lng: 174.763 },
  Fiji: { lat: -18.141, lng: 178.441 }, 'Papua New Guinea': { lat: -9.443, lng: 147.180 },
  // Americas
  USA: { lat: 37.774, lng: -122.419 }, Canada: { lat: 43.651, lng: -79.347 },
  Brazil: { lat: -23.550, lng: -46.633 }, Mexico: { lat: 19.433, lng: -99.133 },
  Argentina: { lat: -34.603, lng: -58.381 }, Colombia: { lat: 4.711, lng: -74.072 },
  Chile: { lat: -33.459, lng: -70.648 }, Peru: { lat: -12.046, lng: -77.043 },
  // Europe
  'United Kingdom': { lat: 51.507, lng: -0.127 }, France: { lat: 48.856, lng: 2.352 },
  Germany: { lat: 52.520, lng: 13.405 }, Spain: { lat: 40.416, lng: -3.703 },
  Italy: { lat: 41.902, lng: 12.496 }, Netherlands: { lat: 52.370, lng: 4.895 },
  Switzerland: { lat: 46.948, lng: 7.448 }, Sweden: { lat: 59.332, lng: 18.065 },
  Norway: { lat: 59.913, lng: 10.752 }, Denmark: { lat: 55.676, lng: 12.568 },
  Poland: { lat: 52.230, lng: 21.012 }, Belgium: { lat: 50.850, lng: 4.352 },
  Austria: { lat: 48.208, lng: 16.373 }, Portugal: { lat: 38.717, lng: -9.142 },
  Finland: { lat: 60.169, lng: 24.939 }, Czechia: { lat: 50.075, lng: 14.438 },
  Hungary: { lat: 47.498, lng: 19.040 }, Romania: { lat: 44.439, lng: 26.097 },
  Albania: { lat: 41.330, lng: 19.831 },
  // Africa
  'South Africa': { lat: -26.204, lng: 28.047 }, Kenya: { lat: -1.286, lng: 36.817 },
  Morocco: { lat: 33.988, lng: -6.854 }, Nigeria: { lat: 6.524, lng: 3.379 },
  Ethiopia: { lat: 9.025, lng: 38.747 }, Ghana: { lat: 5.603, lng: -0.187 },
  Egypt: { lat: 30.044, lng: 31.236 }, Tanzania: { lat: -6.173, lng: 35.740 },
  Uganda: { lat: 0.347, lng: 32.583 }, Rwanda: { lat: -1.943, lng: 29.874 },
};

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

/**
 * Build the Nixie route from real partner data.
 * - Groups partners by continent in CONTINENT_ORDER
 * - Picks up to 3 partners per continent, spaced apart geographically
 * - Uses stored lat/lng when available, falls back to country capital coords
 * - Falls back to hardcoded representative cities if a continent has no partners
 */
function buildRoute(partners) {
  const FALLBACKS = {
    Asia:     [{ lat: 35.682,  lng: 139.759, label: 'Tokyo',       country: 'Japan'          }],
    Oceania:  [{ lat: -33.868, lng: 151.209, label: 'Sydney',      country: 'Australia'      }],
    Americas: [{ lat: 37.774,  lng: -122.419,label: 'San Francisco',country: 'USA'           }],
    Europe:   [{ lat: 51.507,  lng: -0.127,  label: 'London',      country: 'United Kingdom' }],
    Africa:   [{ lat: -26.204, lng: 28.047,  label: 'Johannesburg',country: 'South Africa'   }],
  };

  const waypoints = [];

  for (const continent of CONTINENT_ORDER) {
    // All international partners in this continent with usable coordinates
    const pool = (partners || []).filter(p => {
      if (p.isNational) return false;
      if (p.region !== continent) return false;
      const lat = p.latitude  ?? COUNTRY_COORDS[p.country]?.lat;
      const lng = p.longitude ?? COUNTRY_COORDS[p.country]?.lng;
      return lat != null && lng != null;
    });

    if (pool.length === 0) {
      // No partners for this continent — use a representative fallback city
      waypoints.push(...FALLBACKS[continent]);
      continue;
    }

    // Sort by country name for deterministic order, then pick up to 3
    // that are geographically spread (at least ~20° apart)
    const sorted = [...pool].sort((a, b) => a.country.localeCompare(b.country));
    const picked = [];

    for (const p of sorted) {
      const lat = p.latitude  ?? COUNTRY_COORDS[p.country]?.lat;
      const lng = p.longitude ?? COUNTRY_COORDS[p.country]?.lng;

      // Skip if too close to an already-picked stop (within ~20°)
      const tooClose = picked.some(prev => {
        const dlat = Math.abs(prev.lat - lat);
        const dlng = Math.abs(prev.lng - lng);
        return dlat < 20 && dlng < 20;
      });
      if (tooClose && picked.length >= 1) continue;

      picked.push({
        lat,
        lng,
        label: p.institutionName,
        country: p.country,
      });

      if (picked.length >= 3) break;
    }

    waypoints.push(...picked);
  }

  return [SMU, ...waypoints, SMU];
}

export default function NixieJourney({ globeInstance, partners, isActive, onTrail, onDone }) {
  // ── All animation state in refs — tick() is a stable closure ──
  const rafRef   = useRef(null);
  const segRef   = useRef(0);
  const startRef = useRef(null);
  const doneRef  = useRef(false);
  const routeRef = useRef([SMU, SMU]); // populated on start

  // Keep latest prop values in refs so tick never needs to recreate
  const globeRef   = useRef(globeInstance);
  const onTrailRef = useRef(onTrail);
  const onDoneRef  = useRef(onDone);
  const partnersRef = useRef(partners);
  useEffect(() => { globeRef.current    = globeInstance; }, [globeInstance]);
  useEffect(() => { onTrailRef.current  = onTrail;       }, [onTrail]);
  useEffect(() => { onDoneRef.current   = onDone;        }, [onDone]);
  useEffect(() => { partnersRef.current = partners;      }, [partners]);

  // ── Visible React state (rendering only) ──
  const [nixiePos,  setNixiePos]  = useState({ x: -100, y: -100 });
  const [nixieFlip, setNixieFlip] = useState(false);
  const [label,     setLabel]     = useState('');
  const [labelPos,  setLabelPos]  = useState({ x: 0, y: 0 });
  const [visible,   setVisible]   = useState(false);
  const [fadeOut,   setFadeOut]   = useState(false);

  // ── Stable tick via ref — never recreated, reads everything via refs ──
  const tickRef = useRef(null);
  tickRef.current = function tick(timestamp) {
    const globe = globeRef.current;
    if (!globe) return;
    if (!startRef.current) startRef.current = timestamp;

    const route    = routeRef.current;
    const seg      = segRef.current;
    const totalSegs = route.length - 1;

    if (seg >= totalSegs) {
      if (doneRef.current) return;
      doneRef.current = true;
      cancelAnimationFrame(rafRef.current);
      setFadeOut(true);
      // Zoom back in to Philippines on journey end
      globe.pointOfView({ lat: SMU.lat, lng: SMU.lng, altitude: 0.5 }, 1800);
      setTimeout(() => {
        setVisible(false);
        setFadeOut(false);
        setNixiePos({ x: -100, y: -100 });
        setLabel('');
        // Pull back to global view then resume rotation
        globe.pointOfView({ lat: 16.48, lng: 121.16, altitude: 1.8 }, 2000);
        setTimeout(() => { globe.controls().autoRotate = true; }, 2200);
        try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* ignore */ }
        onDoneRef.current?.();
      }, 2000);
      return;
    }

    const elapsed = timestamp - startRef.current;
    const t  = Math.min(elapsed / SEG_DURATION, 1);
    const et = easeInOut(t);

    const from = route[seg];
    const to   = route[seg + 1];
    const cur  = lerpLatLng(from, to, et);

    // ── Camera follows Nixie at a fixed cruising altitude ──
    // The zoom-in/out at start and end is handled separately (see useEffect below).
    globe.pointOfView({ lat: cur.lat, lng: cur.lng, altitude: 1.6 }, 0);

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
      onTrailRef.current?.({ from, to });
      segRef.current  += 1;
      startRef.current = null;
      setLabel('');
    }

    rafRef.current = requestAnimationFrame(ts => tickRef.current(ts));
  };

  // ── Start/stop — only depends on isActive ──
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

    // Build route from real partner data
    routeRef.current = buildRoute(partnersRef.current);

    // Reset for fresh run
    doneRef.current  = false;
    segRef.current   = 0;
    startRef.current = null;
    cancelAnimationFrame(rafRef.current);

    globe.controls().autoRotate = false;
    // Step 1: snap close to Philippines
    globe.pointOfView({ lat: SMU.lat, lng: SMU.lng, altitude: 0.5 }, 0);

    const startTimer = setTimeout(() => {
      // Step 2: slow zoom out — Nixie appears mid-way through it
      globe.pointOfView({ lat: SMU.lat, lng: SMU.lng, altitude: 1.6 }, 4000);

      // Step 3: show Nixie at SMU partway through the zoom-out (at ~1s)
      setTimeout(() => {
        // Position her at SMU before tick starts so she's visible on the globe
        try {
          const pos = globe.getScreenCoords(SMU.lat, SMU.lng, 0.02);
          if (pos) setNixiePos({ x: pos.x, y: pos.y });
        } catch { /* ignore */ }
        setVisible(true);
        setFadeOut(false);
      }, 1000);

      // Step 4: start ticking after the zoom-out finishes
      setTimeout(() => {
        rafRef.current = requestAnimationFrame(ts => tickRef.current(ts));
      }, 4200);
    }, 600);

    return () => {
      clearTimeout(startTimer);
      cancelAnimationFrame(rafRef.current);
    };
  }, [isActive]); // only isActive — everything else via refs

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
