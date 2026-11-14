import React, { useEffect, useRef, useState, useCallback } from 'react';
import api from '../api/axios';
import GridViewOutlinedIcon from '@mui/icons-material/GridViewOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import CloseIcon from '@mui/icons-material/Close';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import MyLocationOutlinedIcon from '@mui/icons-material/MyLocationOutlined';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import NixieJourney, { NixieIntroFly } from '../components/NixieJourney';
import './GlobalMap.css';
import { Skeleton, SkeletonDetailRows } from '../components/Skeleton';

// Status Colors
const STATUS_COLORS = {
  Active:  '#22c55e',
  Pending: '#f59e0b',
  Expired: '#ef4444',
};

const DOC_STATUS_COLORS = {
  Signed:         { bg: '#dcfce7', color: '#16a34a' },
  Draft:          { bg: '#d1d5e8', color: '#292974' },
  'Under Review': { bg: '#fef9c3', color: '#a16207' },
  Submitted:      { bg: '#dcfce7', color: '#16a34a' },
  Expired:        { bg: '#fee2e2', color: '#dc2626' },
  Pending:        { bg: '#fef9c3', color: '#a16207' },
};


const CONTINENTS = [
  { label: 'Asia',     key: 'Asia',     lat: 35,  lng: 95  },
  { label: 'Europe',   key: 'Europe',   lat: 54,  lng: 15  },
  { label: 'Americas', key: 'Americas', lat: 10,  lng: -80 },
  { label: 'Africa',   key: 'Africa',   lat: 5,   lng: 22  },
  { label: 'Oceania',  key: 'Oceania',  lat: -22, lng: 140 },
];

// Continent highlight colors
const CONTINENT_COLORS = {
  Asia:     '#4a4aab',
  Europe:   '#8b5cf6',
  Americas: '#f59e0b',
  Africa:   '#10b981',
  Oceania:  '#ec4899',
};

// ISO-3 country to continent map
const COUNTRY_CONTINENT = {
  // Asia
  AFG:'Asia',ARM:'Asia',AZE:'Asia',BHR:'Asia',BGD:'Asia',BTN:'Asia',BRN:'Asia',
  KHM:'Asia',CHN:'Asia',CYP:'Asia',GEO:'Asia',IND:'Asia',IDN:'Asia',IRN:'Asia',
  IRQ:'Asia',ISR:'Asia',JPN:'Asia',JOR:'Asia',KAZ:'Asia',KWT:'Asia',KGZ:'Asia',
  LAO:'Asia',LBN:'Asia',MAC:'Asia',MYS:'Asia',MDV:'Asia',MNG:'Asia',MMR:'Asia',
  NPL:'Asia',PRK:'Asia',OMN:'Asia',PAK:'Asia',PSE:'Asia',PHL:'Asia',QAT:'Asia',
  SAU:'Asia',SGP:'Asia',KOR:'Asia',LKA:'Asia',SYR:'Asia',TWN:'Asia',TJK:'Asia',
  THA:'Asia',TLS:'Asia',TUR:'Asia',TKM:'Asia',ARE:'Asia',UZB:'Asia',VNM:'Asia',
  YEM:'Asia',HKG:'Asia',
  // Europe
  ALB:'Europe',AND:'Europe',AUT:'Europe',BLR:'Europe',BEL:'Europe',BIH:'Europe',
  BGR:'Europe',HRV:'Europe',CZE:'Europe',DNK:'Europe',EST:'Europe',FIN:'Europe',
  FRA:'Europe',DEU:'Europe',GRC:'Europe',HUN:'Europe',ISL:'Europe',IRL:'Europe',
  ITA:'Europe',XKX:'Europe',LVA:'Europe',LIE:'Europe',LTU:'Europe',LUX:'Europe',
  MLT:'Europe',MDA:'Europe',MCO:'Europe',MNE:'Europe',NLD:'Europe',MKD:'Europe',
  NOR:'Europe',POL:'Europe',PRT:'Europe',ROU:'Europe',RUS:'Europe',SMR:'Europe',
  SRB:'Europe',SVK:'Europe',SVN:'Europe',ESP:'Europe',SWE:'Europe',CHE:'Europe',
  UKR:'Europe',GBR:'Europe',VAT:'Europe',
  // Americas
  ATG:'Americas',ARG:'Americas',BHS:'Americas',BRB:'Americas',BLZ:'Americas',
  BOL:'Americas',BRA:'Americas',CAN:'Americas',CHL:'Americas',COL:'Americas',
  CRI:'Americas',CUB:'Americas',DMA:'Americas',DOM:'Americas',ECU:'Americas',
  SLV:'Americas',GRD:'Americas',GTM:'Americas',GUY:'Americas',HTI:'Americas',
  HND:'Americas',JAM:'Americas',MEX:'Americas',NIC:'Americas',PAN:'Americas',
  PRY:'Americas',PER:'Americas',KNA:'Americas',LCA:'Americas',VCT:'Americas',
  SUR:'Americas',TTO:'Americas',USA:'Americas',URY:'Americas',VEN:'Americas',
  // Africa
  DZA:'Africa',AGO:'Africa',BEN:'Africa',BWA:'Africa',BFA:'Africa',BDI:'Africa',
  CMR:'Africa',CPV:'Africa',CAF:'Africa',TCD:'Africa',COM:'Africa',COD:'Africa',
  COG:'Africa',DJI:'Africa',EGY:'Africa',GNQ:'Africa',ERI:'Africa',SWZ:'Africa',
  ETH:'Africa',GAB:'Africa',GMB:'Africa',GHA:'Africa',GIN:'Africa',GNB:'Africa',
  CIV:'Africa',KEN:'Africa',LSO:'Africa',LBR:'Africa',LBY:'Africa',MDG:'Africa',
  MWI:'Africa',MLI:'Africa',MRT:'Africa',MUS:'Africa',MAR:'Africa',MOZ:'Africa',
  NAM:'Africa',NER:'Africa',NGA:'Africa',RWA:'Africa',STP:'Africa',SEN:'Africa',
  SLE:'Africa',SOM:'Africa',ZAF:'Africa',SSD:'Africa',SDN:'Africa',TZA:'Africa',
  TGO:'Africa',TUN:'Africa',UGA:'Africa',ZMB:'Africa',ZWE:'Africa',
  // Oceania
  AUS:'Oceania',FJI:'Oceania',KIR:'Oceania',MHL:'Oceania',FSM:'Oceania',
  NRU:'Oceania',NZL:'Oceania',PLW:'Oceania',PNG:'Oceania',WSM:'Oceania',
  SLB:'Oceania',TON:'Oceania',TUV:'Oceania',VUT:'Oceania',
};

// PH island groups
const PH_ISLAND_GROUPS = [
  { key: 'Luzon',    color: '#4a4aab', center: { lat: 16.0, lng: 121.0 } },
  { key: 'Visayas',  color: '#10b981', center: { lat: 11.0, lng: 123.5 } },
  { key: 'Mindanao', color: '#f59e0b', center: { lat:  7.5, lng: 125.0 } },
];

const PH_ISLAND_COLORS = {
  Luzon:    '#4a4aab',
  Visayas:  '#10b981',
  Mindanao: '#f59e0b',
};

// assign island group by latitude
const phIslandGroupByLat = (lat) => {
  if (lat >= 13.5) return 'Luzon';
  if (lat >= 9.0)  return 'Visayas';
  return 'Mindanao';
};

const SMU_LAT = 16.48311;
const SMU_LNG = 121.15537;

const PH_VIEW = { lat: 12.5, lng: 122.0, altitude: 0.4 };

const inPhGroup = (key, p) => {
  if (!p.latitude || !p.longitude) return false;
  return phIslandGroupByLat(p.latitude) === key;
};

// get bounds of a PH island group
const phGroupBounds = (g) => {
  const allCoords = (g.multiCoords || []).flat();
  return {
    minLng: Math.min(...allCoords.map(([lng]) => lng)),
    maxLng: Math.max(...allCoords.map(([lng]) => lng)),
    minLat: Math.min(...allCoords.map(([, lat]) => lat)),
    maxLat: Math.max(...allCoords.map(([, lat]) => lat)),
  };
};

export default function GlobalMap() {
  const containerRef  = useRef(null);
  const globeInstance = useRef(null);

  const [partners, setPartners] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [region,   setRegion]   = useState('All');
  const [status,   setStatus]   = useState('Active');
  const [search,   setSearch]   = useState('');
  const [viewMode, setViewMode] = useState('map');   // 'map' | 'grid'
  const [scope,    setScope]    = useState('international'); // 'international' | 'national'
  const scopeRef = useRef('international'); // always current — safe to read inside async callbacks
  const [loading,  setLoading]  = useState(true);
  const [globeReady, setGlobeReady] = useState(false);
  const [nixiePlaying, setNixiePlaying] = useState(false);
  const [nixieTrails, setNixieTrails] = useState([]); // arc pairs drawn by Nixie
  const [nixieIntro, setNixieIntro] = useState(null); // {fromX, fromY} — fly-to-PH intro state
  const trailRafRef = useRef(null); // rAF handle for trail draw-in animation

  // Day / night globe appearance
  const [globeNight, setGlobeNight] = useState(false);

  // Auto-start Nixie's journey once the globe is ready in international view
  useEffect(() => {
    if (!globeReady) return;
    if (scopeRef.current !== 'international') return;
    try {
      if (!sessionStorage.getItem('smunite_nixie_played')) {
        // Write the flag before starting so navigating away mid-journey can't re-trigger.
        // NixieJourney no longer has an internal flag check — GlobalMap is the sole gatekeeper.
        // The replay button's NixieIntroFly.onDone removes the flag to allow intentional replays.
        sessionStorage.setItem('smunite_nixie_played', '1');
        setNixiePlaying(true);
      }
    } catch { /* ignore */ }
  }, [globeReady]); // intentionally excludes `scope` — Nixie only auto-starts on initial globe load

  // Swap globe texture and background when day/night toggle changes
  useEffect(() => {
    if (!globeInstance.current) return;
    if (globeNight) {
      globeInstance.current
        .globeImageUrl('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg')
        .backgroundColor('#071a2e');
    } else {
      globeInstance.current
        .globeImageUrl('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg')
        .backgroundColor('#e8f4fd');
    }
  }, [globeNight, globeReady]); // globeReady ensures we re-apply after globe (re)builds

  // continent panel state
  const [continentPanel, setContinentPanel] = useState(null);
  const continentPanelRef = useRef(null);

  // island group panel state
  const [phRegion, setPhRegion] = useState(null);
  const phRegionRef = useRef(null);

  // Countries GeoJSON for polygon highlight layer
  const [countriesGeo, setCountriesGeo] = useState([]);
  // PH island group GeoJSON — derived from world GeoJSON by splitting PHL geometry
  const [phGeo, setPhGeo] = useState([]);

  // Fetch world countries GeoJSON once — also derive PH island group features from it
  useEffect(() => {
    fetch('https://raw.githubusercontent.com/holtzy/D3-graph-gallery/master/DATA/world.geojson')
      .then(r => r.json())
      .then(data => {
        const tagged = data.features.map(f => ({
          ...f,
          properties: { ...f.properties, continent: COUNTRY_CONTINENT[f.id] || null },
        }));
        setCountriesGeo(tagged);

        // Find PHL feature and split its rings into island groups by centroid latitude
        const phl = data.features.find(f => f.id === 'PHL');
        if (!phl) return;

        const geom = phl.geometry;
        // Collect all rings (Polygon or MultiPolygon)
        const rings = geom.type === 'Polygon'
          ? [geom.coordinates]
          : geom.coordinates; // MultiPolygon: array of [ring]

        // Assign each polygon ring to an island group by its centroid lat
        const groups = { Luzon: [], Visayas: [], Mindanao: [] };
        rings.forEach(ringSet => {
          const outerRing = ringSet[0];
          const avgLat = outerRing.reduce((s, [, lat]) => s + lat, 0) / outerRing.length;
          const grp = phIslandGroupByLat(avgLat);
          groups[grp].push(ringSet);
        });

        // Build one GeoJSON Feature per island group
        const features = PH_ISLAND_GROUPS.map(g => ({
          type: 'Feature',
          properties: { islandGroup: g.key, color: g.color },
          geometry: {
            type: 'MultiPolygon',
            coordinates: groups[g.key].length > 0 ? groups[g.key] : [[[]]],
          },
        }));
        setPhGeo(features);
      })
      .catch(() => {});
  }, []);

  // partner dialog state
  const [selected,      setSelected]      = useState(null);
  const [partnerDocs,   setPartnerDocs]   = useState([]);
  const [partnerPeople, setPartnerPeople] = useState([]);
  const [dialogLoading, setDialogLoading] = useState(false);
  const [dialogTab,     setDialogTab]     = useState('info');

  // fetch partners
  useEffect(() => {
    api.get('/partners')
      .then(res => { setPartners(res.data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  // apply filters
  useEffect(() => {
    let data = [...partners];
    // scope filter
    if (scope === 'national')       data = data.filter(p => p.isNational);
    if (scope === 'international')  data = data.filter(p => !p.isNational);
    if (region !== 'All')           data = data.filter(p => p.region === region);
    if (status !== 'All')           data = data.filter(p => p.mouStatus === status);
    if (search) data = data.filter(p =>
      p.institutionName.toLowerCase().includes(search.toLowerCase())
    );
    setFiltered(data);
  }, [partners, region, status, search, scope]);

  // reset panels on scope change
  useEffect(() => {
    stopBlink();
    selectedRef.current = null;
    continentPanelRef.current = null;
    setContinentPanel(null);
    phRegionRef.current = null;
    setPhRegion(null);
    setSelected(null);
    setRegion('All');
    // reset intro animation flag
    dataInitialized.current = false;
  }, [scope]); // eslint-disable-line react-hooks/exhaustive-deps

  // open partner detail
  const openPartner = async (partner) => {
    setSelected(partner);
    setDialogTab('info');
    setPartnerDocs([]);
    setPartnerPeople([]);
    setDialogLoading(true);
    // close continent/region panel
    continentPanelRef.current = null;
    setContinentPanel(null);
    phRegionRef.current = null;
    setPhRegion(null);

    if (globeInstance.current && partner.latitude && partner.longitude) {
      globeInstance.current.controls().autoRotate = false;
      globeInstance.current.pointOfView(
        { lat: partner.latitude, lng: partner.longitude, altitude: scope === 'national' ? 0.04 : 0.6 },
        1200
      );
    }
    // start pin blink after fly-in settles
    selectedRef.current = partner;
    setTimeout(() => startBlink(scope === 'national'), 1300);

    try {
      const [docsRes, peopleRes] = await Promise.all([
        api.get(`/partners/${partner._id}/documents`),
        api.get(`/partners/${partner._id}/applicants`),
      ]);
      setPartnerDocs(docsRes.data);
      setPartnerPeople(peopleRes.data);
    } catch (err) { console.error(err); }
    finally { setDialogLoading(false); }
  };

  const closePartner = () => {
    stopBlink();
    selectedRef.current = null;
    setSelected(null);
    if (globeInstance.current) {
      const home = scope === 'national'
        ? PH_VIEW
        : { lat: 16.48, lng: 121.16, altitude: 2 };
      globeInstance.current.controls().autoRotate = scope !== 'national';
      globeInstance.current.pointOfView(home, 800);
    }
  };

  // continent click handler
  const handleContinentClick = (key) => {
    const next = continentPanelRef.current === key ? null : key;
    continentPanelRef.current = next;
    setContinentPanel(next);
    // close open partner dialog and stop any blink
    stopBlink();
    selectedRef.current = null;
    setSelected(null);
    // fly to continent
    if (globeInstance.current && next) {
      const c = CONTINENTS.find(c => c.key === next);
      if (c) {
        globeInstance.current.controls().autoRotate = false;
        globeInstance.current.pointOfView({ lat: c.lat, lng: c.lng, altitude: 1.8 }, 1000);
      }
    }
  };

  // PH island group click handler
  const handlePhRegionClick = (key) => {
    const next = phRegionRef.current === key ? null : key;
    phRegionRef.current = next;
    setPhRegion(next);
    // close open partner dialog so it doesn't overlap
    if (next) {
      stopBlink();
      selectedRef.current = null;
      setSelected(null);
    }
    if (globeInstance.current) {
      if (next) {
        const g = PH_ISLAND_GROUPS.find(g => g.key === next);
        if (g) {
          globeInstance.current.controls().autoRotate = false;
          globeInstance.current.pointOfView(
            { lat: g.center.lat, lng: g.center.lng, altitude: 0.25 }, 800
          );
        }
      } else {
        globeInstance.current.pointOfView(PH_VIEW, 800);
      }
    }
    // update polygon colors on phRegion change
  };

  // Track whether the first data load animation has run
  const dataInitialized = useRef(false);
  // Refs for selected-pin blink
  const selectedRef    = useRef(null);
  const blinkIntervalRef = useRef(null);
  const blinkStateRef  = useRef(false); // toggles high/low

  // Helper — apply pointAltitude based on current selected + blink state
  const applyPinAltitude = useCallback((isNational) => {
    if (!globeInstance.current) return;
    const hi  = isNational ? 0.025 : 0.10;
    const lo  = isNational ? 0.003 : 0.04;
    const sel = selectedRef.current;
    globeInstance.current.pointAltitude(d => {
      if (d._isSMU) return lo;
      if (sel && d._id === sel._id) return blinkStateRef.current ? hi : lo * 0.4;
      return lo;
    });
  }, []);

  // Start blinking the selected pin; stop any previous blink first
  const startBlink = useCallback((isNational) => {
    if (blinkIntervalRef.current) clearInterval(blinkIntervalRef.current);
    blinkStateRef.current = true;
    applyPinAltitude(isNational);
    blinkIntervalRef.current = setInterval(() => {
      blinkStateRef.current = !blinkStateRef.current;
      applyPinAltitude(isNational);
    }, 500); // toggle every 500 ms
  }, [applyPinAltitude]);

  const stopBlink = useCallback(() => {
    if (blinkIntervalRef.current) { clearInterval(blinkIntervalRef.current); blinkIntervalRef.current = null; }
    blinkStateRef.current = false;
  }, []);

  // Effect 1: init globe when view is map
  useEffect(() => {
    if (viewMode !== 'map') {
      // destroy globe on grid view
      if (globeInstance.current) {
        globeInstance.current._destructor?.();
        globeInstance.current = null;
        if (containerRef.current) containerRef.current.innerHTML = '';
        setGlobeReady(0);
      }
      return;
    }

    // skip if already built
    if (globeInstance.current) return;

    let ro = null;

    const buildGlobe = async (w, h) => {
      const GlobeGL = (await import('globe.gl')).default;
      if (!containerRef.current || globeInstance.current) return;

      const globe = GlobeGL()(containerRef.current)
        .width(w).height(h)
        .backgroundColor('#e8f4fd')
        .globeImageUrl('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg')
        .bumpImageUrl('https://unpkg.com/three-globe/example/img/earth-topology.png')
        // point settings
        .pointLat(d => d.latitude)
        .pointLng(d => d.longitude)
        .pointColor(d => d._isSMU ? '#4a4aab' : d.mouStatus === 'Expired' ? '#ef4444' : d.mouStatus === 'Pending' ? '#f59e0b' : '#22c55e')
        .pointResolution(12)
        .pointLabel(d => d._isSMU
          ? `<div style="background:#1e293b;border:1px solid #4a4aab;border-radius:8px;
              padding:8px 12px;font-family:sans-serif;pointer-events:none;">
              <div style="font-size:13px;font-weight:700;color:#4a4aab;">Saint Mary's University</div>
              <div style="font-size:11px;color:#94a3b8;margin-top:2px;">Bayombong, Nueva Vizcaya</div>
            </div>`
          : `<div style="background:#1e293b;border:1px solid #334155;border-radius:8px;
              padding:10px 14px;font-family:sans-serif;min-width:180px;
              box-shadow:0 4px 20px rgba(0,0,0,0.5);pointer-events:none;">
              <div style="font-size:13px;font-weight:700;color:#f1f5f9;margin-bottom:3px;">
                ${d.institutionName}
              </div>
              <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">
                ${d.country} &bull; ${d.region}
              </div>
              <div style="font-size:11px;font-weight:600;color:${STATUS_COLORS[d.mouStatus] || '#94a3b8'};">
                ● ${d.mouStatus}
              </div>
              <div style="font-size:10px;color:#64748b;margin-top:4px;">Click to view details</div>
            </div>`)
        // arc settings
        .arcStartLat(() => SMU_LAT)
        .arcStartLng(() => SMU_LNG)
        .arcEndLat(d => d.latitude)
        .arcEndLng(d => d.longitude)
        .arcColor(d => {
          if (d.mouStatus === 'Expired') return ['#ef444488', '#ef444488'];
          if (d.mouStatus === 'Pending') return ['#f59e0b88', '#f59e0b88'];
          return ['#22c55e88', '#22c55e88'];
        })
        .arcDashLength(0.6)
        .arcDashGap(0.15)
        .arcDashAnimateTime(1500)
        // polygon settings
        .polygonAltitude(feat => {
          if (feat.properties?.islandGroup) return 0; // flat — pins must stay above polygons
          return 0.005;
        })
        .polygonCapColor(feat => {
          if (feat.properties?.islandGroup) {
            const g = feat.properties.islandGroup;
            const active = phRegionRef.current;
            if (!active) return 'rgba(255,255,255,0.08)';
            if (g === active) return `${PH_ISLAND_COLORS[active]}aa`;
            return 'rgba(255,255,255,0.02)';
          }
          // continent polygon
          const c = feat.properties?.continent;
          const active = continentPanelRef.current;
          if (!active) return 'rgba(255,255,255,0.03)';
          if (c === active) return `${CONTINENT_COLORS[active]}55`;
          return 'rgba(255,255,255,0.01)';
        })
        .polygonSideColor(feat => {
          if (feat.properties?.islandGroup) {
            const g = feat.properties.islandGroup;
            const active = phRegionRef.current;
            if (active && g === active) return `${PH_ISLAND_COLORS[active]}66`;
            return 'rgba(0,0,0,0)';
          }
          return 'rgba(0,0,0,0)';
        })
        .polygonStrokeColor(feat => {
          if (feat.properties?.islandGroup) {
            const g = feat.properties.islandGroup;
            const active = phRegionRef.current;
            if (active && g === active) return `${PH_ISLAND_COLORS[active]}ff`;
            return 'rgba(255,255,255,0.25)';
          }
          const c = feat.properties?.continent;
          const active = continentPanelRef.current;
          if (active && c === active) return `${CONTINENT_COLORS[active]}cc`;
          return 'rgba(255,255,255,0.06)';
        })
        .polygonLabel(feat => {
          if (feat.properties?.islandGroup) {
            const g = feat.properties.islandGroup || '';
            const name = feat.properties?.PROVINCE || feat.properties?.name || '';
            return `
              <div style="background:#1e293b;border:1px solid #334155;border-radius:8px;
                padding:6px 10px;font-family:sans-serif;pointer-events:none;">
                <div style="font-size:12px;font-weight:700;color:#f1f5f9;">${name}</div>
                <div style="font-size:10px;color:#94a3b8;margin-top:2px;">${g} · Click to highlight</div>
              </div>`;
          }
          const c = feat.properties?.continent;
          if (!c) return '';
          return `
            <div style="background:#1e293b;border:1px solid #334155;border-radius:8px;
              padding:6px 10px;font-family:sans-serif;pointer-events:none;">
              <div style="font-size:12px;font-weight:700;color:#f1f5f9;">${feat.properties.name || ''}</div>
              <div style="font-size:10px;color:#94a3b8;margin-top:2px;">${c}</div>
            </div>`;
        })
        .onPolygonClick(feat => {
          if (feat.properties?.islandGroup) {
            handlePhRegionClick(feat.properties.islandGroup);
          } else {
            const c = feat.properties?.continent;
            if (c) handleContinentClick(c);
          }
        })
        // Initial empty data — Effect 2 will populate
        .pointsData([])
        .arcsData([])
        .polygonsData([])
        .htmlElementsData([{ latitude: SMU_LAT, longitude: SMU_LNG, _isSMU: true }])
        .htmlLat(d => d.latitude)
        .htmlLng(d => d.longitude)
        .htmlAltitude(0.04)
        .htmlElement(d => {
          const el = document.createElement('img');
          el.src = '/nixie.png';
          el.title = "Saint Mary's University (SMU)";
          el.style.cssText = 'width:36px;height:36px;object-fit:contain;pointer-events:auto;filter:drop-shadow(0 0 6px #fff);cursor:default;';
          return el;
        })
        // Interaction
        .enablePointerInteraction(true)
        .onPointClick(point => { if (!point._isSMU) openPartner(point); })
        .onPointHover(hovered => {
          globe.controls().autoRotate = !hovered && !false; // overridden by Effect 2 — scope-aware
        });

      globe.controls().autoRotate      = false;
      globe.controls().autoRotateSpeed = 0.4;
      globe.controls().enableZoom      = true;
      globe.controls().enableRotate    = true;

      // Always start close to Philippines — prevents any visible jump from default lat:0 lng:0.
      // On first visit Effect 2 will zoom out for the intro; on return visits it stays here.
      globe.pointOfView({ lat: 16.48, lng: 121.16, altitude: 0.5 }, 0);

      globeInstance.current = globe;
      setGlobeReady(r => r + 1); // signal Effect 2 to load data
    };

    // wait for container size
    ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          ro.disconnect();
          ro = null;
          buildGlobe(Math.round(width), Math.round(height));
        }
      }
    });
    if (containerRef.current) ro.observe(containerRef.current);

    const onResize = () => {
      if (globeInstance.current && containerRef.current) {
        globeInstance.current
          .width(containerRef.current.clientWidth)
          .height(containerRef.current.clientHeight);
      }
    };
    window.addEventListener('resize', onResize);

    return () => {
      if (ro) { ro.disconnect(); ro = null; }
      window.removeEventListener('resize', onResize);
      // Do NOT destroy the globe here — that would flicker on re-render
    };
  }, [viewMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Effect 2: update data when scope or filters change
  useEffect(() => {
    if (!globeInstance.current) return;

    const isNational = scope === 'national';
    const withCoords = filtered.filter(p => p.latitude && p.longitude);

    // update click handler
    globeInstance.current.onPointClick(point => { openPartner(point); });

    // update hover handler
    globeInstance.current.onPointHover(hovered => {
      globeInstance.current.controls().autoRotate = !hovered && !isNational;
    });

    // During Nixie animation — hide all partner pins, arcs, and SMU pin
    if (nixiePlaying && !isNational) {
      globeInstance.current
        .pointsData([])
        .arcsData([])
        .htmlElementsData([]);
      return;
    }

    // update globe points (partner pins only — SMU pin is in htmlElementsData)
    globeInstance.current
      .pointsData([...withCoords])
      .pointAltitude(d => isNational ? 0.003 : 0.04)
      .pointRadius(d => isNational ? 0.03 : 0.5);

    // restore SMU nixie pin (hidden during journey)
    globeInstance.current
      .htmlElementsData([{ latitude: SMU_LAT, longitude: SMU_LNG, _isSMU: true }]);

    // update globe arcs
    globeInstance.current
      .arcsData(withCoords)
      .arcAltitudeAutoScale(isNational ? 0.0 : 0.35)
      .arcAltitude(isNational ? 0.005 : null)
      .arcStroke(isNational ? 0.08 : 0.4);

    // update polygons by scope
    if (!isNational && countriesGeo.length > 0) {
      globeInstance.current
        .polygonAltitude(0.005)  // restore normal altitude for international view
        .polygonsData(countriesGeo);
    } else if (isNational && phGeo.length > 0) {
      globeInstance.current
        .polygonAltitude(0)      // flat — pins stay above polygons in national view
        .polygonsData(phGeo);
    } else {
      globeInstance.current.polygonsData([]);
    }

    // update autoRotate by scope
    globeInstance.current.controls().autoRotate = !isNational;

    // intro animation on first data load
    if (!dataInitialized.current && (withCoords.length > 0 || scope === 'national')) {
      dataInitialized.current = true;
      if (isNational) {
        globeInstance.current.pointOfView(PH_VIEW, 0);
        setTimeout(() => globeInstance.current && globeInstance.current.pointOfView(PH_VIEW, 1200), 100);
      } else {
        const hasVisited = sessionStorage.getItem('smunite_globalmap_visited');
        if (hasVisited) {
          // Return visit — globe already starts at altitude 0.5 close to PH,
          // just glide out to resting view and start rotating. No snap flash.
          setTimeout(() => {
            if (!globeInstance.current) return;
            globeInstance.current.pointOfView({ lat: 16.48, lng: 121.16, altitude: 1.8 }, 1800);
            setTimeout(() => {
              if (globeInstance.current && scopeRef.current !== 'national')
                globeInstance.current.controls().autoRotate = true;
            }, 2000);
          }, 100);
        } else {
          // First visit this session — run the full snap-close then zoom-out intro
          sessionStorage.setItem('smunite_globalmap_visited', '1');
          setTimeout(() => {
            if (!globeInstance.current) return;
            globeInstance.current.pointOfView({ lat: 16.48, lng: 121.16, altitude: 0.5 }, 0);
            setTimeout(() => {
              if (!globeInstance.current) return;
              globeInstance.current.pointOfView({ lat: 16.48, lng: 121.16, altitude: 1.8 }, 2500);
              setTimeout(() => {
                if (globeInstance.current && scopeRef.current !== 'national')
                  globeInstance.current.controls().autoRotate = true;
              }, 2700);
            }, 400);
          }, 100);
        }
      }
    }
  }, [filtered, scope, countriesGeo, phGeo, globeReady, nixiePlaying]); // eslint-disable-line react-hooks/exhaustive-deps

  // Render Nixie trail arcs on the globe in neon blue
  // Render Nixie trail arcs with draw-in animation.
  // Uses globe-gl's native dash animation: each new arc starts as a fast-moving
  // comet dash that draws the full arc in SEG_DURATION ms, then becomes solid.
  const SEG_MS = 2800; // must match SEG_DURATION in NixieJourney.jsx

  useEffect(() => {
    if (!globeInstance.current) return;

    if (!nixiePlaying) {
      cancelAnimationFrame(trailRafRef.current);
      globeInstance.current
        .arcStartLat(d => SMU_LAT)
        .arcStartLng(d => SMU_LNG)
        .arcEndLat(d => d.latitude)
        .arcEndLng(d => d.longitude)
        .arcColor(d => {
          if (d.mouStatus === 'Expired') return ['#ef444488', '#ef444488'];
          if (d.mouStatus === 'Pending') return ['#f59e0b88', '#f59e0b88'];
          return ['#22c55e88', '#22c55e88'];
        })
        .arcStroke(0.4)
        .arcAltitude(null)
        .arcAltitudeAutoScale(0.35)
        .arcDashLength(0.6)
        .arcDashGap(0.15)
        .arcDashAnimateTime(1500);
      return;
    }

    if (nixieTrails.length === 0) return;

    // Stamp each arc with when it was added so we know when it finishes drawing
    const newest = nixieTrails[nixieTrails.length - 1];
    if (!newest._addedAt) newest._addedAt = Date.now();

    // All arcs before the newest are "done" — render solid.
    // The newest arc is "drawing" — render as a travelling comet that fills in.
    const doneArcs    = nixieTrails.slice(0, -1);
    const drawingArc  = newest;

    // Comet: dashLength is the head size, gap fills the rest.
    // animateTime = SEG_MS so the comet travels the arc in exactly the same
    // time Nixie takes to fly the segment — perfectly in sync.
    const HEAD = 0.08; // fraction of arc length for the comet head

    globeInstance.current
      .arcsData(nixieTrails)
      .arcStartLat(d => d.from.lat)
      .arcStartLng(d => d.from.lng)
      .arcEndLat(d => d.to.lat)
      .arcEndLng(d => d.to.lng)
      .arcColor(() => ['#00f0ff', '#00f0ff'])
      .arcStroke(0.5)
      .arcAltitude(0.3)
      .arcAltitudeAutoScale(0)
      .arcDashLength(d => (d === drawingArc ? HEAD : 1))
      .arcDashGap(d => (d === drawingArc ? 1 - HEAD : 0))
      .arcDashAnimateTime(d => (d === drawingArc ? 4000 : 0));

  }, [nixieTrails, nixiePlaying]); // eslint-disable-line react-hooks/exhaustive-deps

  // update continent polygon highlight — only applies in international scope
  useEffect(() => {
    if (!globeInstance.current || countriesGeo.length === 0) return;
    if (scopeRef.current === 'national') return; // don't interfere with national view polygons
    const active = continentPanelRef.current;
    globeInstance.current
      .polygonCapColor(feat => {
        const c = feat.properties?.continent;
        if (!active) return 'rgba(255,255,255,0.03)';
        if (c === active) return `${CONTINENT_COLORS[active]}55`;
        return 'rgba(255,255,255,0.01)';
      })
      .polygonStrokeColor(feat => {
        const c = feat.properties?.continent;
        if (active && c === active) return `${CONTINENT_COLORS[active]}cc`;
        return 'rgba(255,255,255,0.06)';
      });
  }, [continentPanel, countriesGeo]);

  // update PH island group highlight — only applies in national scope
  useEffect(() => {
    if (!globeInstance.current || phGeo.length === 0) return;
    if (scopeRef.current !== 'national') return; // don't touch altitude in international view
    const active = phRegionRef.current;
    globeInstance.current
      .polygonAltitude(0) // always flat so pins stay above and remain clickable
      .polygonCapColor(feat => {
        const g = feat.properties?.islandGroup;
        if (!active) return 'rgba(255,255,255,0.08)';
        if (g === active) return `${PH_ISLAND_COLORS[active]}aa`;
        return 'rgba(255,255,255,0.02)';
      })
      .polygonSideColor(feat => {
        const g = feat.properties?.islandGroup;
        if (active && g === active) return `${PH_ISLAND_COLORS[active]}66`;
        return 'rgba(0,0,0,0)';
      })
      .polygonStrokeColor(feat => {
        const g = feat.properties?.islandGroup;
        if (active && g === active) return `${PH_ISLAND_COLORS[active]}ff`;
        return 'rgba(255,255,255,0.25)';
      });
  }, [phRegion, phGeo]);

  // cleanup on unmount
  useEffect(() => {
    return () => {
      stopBlink();
      if (globeInstance.current) {
        globeInstance.current._destructor?.();
        globeInstance.current = null;
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // continent panel partners
  const continentPartners = continentPanel
    ? filtered.filter(p => p.region === continentPanel)
    : [];

  const regionCounts = CONTINENTS.map(c => ({
    label: c.label,
    count: partners.filter(p => p.region === c.key && !p.isNational).length,
  }));

  const docStatusBadge = (s) => {
    const c = DOC_STATUS_COLORS[s] || { bg: '#f3f4f6', color: '#6b7280' };
    return (
      <span style={{
        background: c.bg, color: c.color,
        padding: '2px 8px', borderRadius: 10,
        fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
      }}>{s || '—'}</span>
    );
  };

  // Render
  return (
    <div className="globalmap">

      {/* Filters bar */}
      <div className="map-filters">
        <div className="filter-group">
          <label>Filter By:</label>
          <select value={region} onChange={e => setRegion(e.target.value)}>
            <option value="All">Region: All</option>
            <option>Asia</option><option>Europe</option><option>Americas</option>
            <option>Africa</option><option>Oceania</option>
          </select>
          <select value={status} onChange={e => setStatus(e.target.value)}>
            <option value="All">Status: All</option>
            <option>Active</option><option>Pending</option><option>Expired</option>
          </select>
        </div>

        <div className="map-filter-right">
          {/* Scope toggle */}
          <div className="scope-toggle">
            <button
              className={scope === 'international' ? 'active' : ''}
              onClick={() => { scopeRef.current = 'international'; setScope('international'); }}
              title="Show international partners"
            >
              International
            </button>
            <button
              className={scope === 'national' ? 'active' : ''}
              onClick={() => { scopeRef.current = 'national'; setScope('national'); }}
              title="Show national (Philippine) partners"
            >
              National
            </button>
          </div>

          {/* View toggle */}
          <div className="view-toggle">
            <button className={viewMode === 'map'  ? 'active' : ''} onClick={() => setViewMode('map')}>
              <PublicOutlinedIcon sx={{ fontSize: 14 }} /> Globe
            </button>
            <button className={viewMode === 'grid' ? 'active' : ''} onClick={() => setViewMode('grid')}>
              <GridViewOutlinedIcon sx={{ fontSize: 14 }} /> Grid
            </button>
          </div>
        </div>
      </div>

      <div className={`map-body${viewMode === 'grid' ? ' map-body-grid-mode' : ''}`}>

        {/* Sidebar (map mode only) */}
        {viewMode === 'map' && (
          <div className="map-sidebar">
            <div className="map-sidebar-header">
              <div className="map-sidebar-title">
                {scope === 'national' ? 'National Partners' : 'International Partners'}
              </div>
              <div className="map-sidebar-count">{filtered.length} institutions</div>
            </div>
            <div className="map-search">
              <input placeholder="Filter this view…" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            {loading ? (
              <div style={{ padding: '8px 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} height={36} borderRadius={8} width={i % 3 === 2 ? '80%' : '100%'} />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <p className="map-empty">No partners found</p>
            ) : (
              <ul className="map-partner-list">
                {filtered.map(p => (
                  <li
                    key={p._id}
                    className={`map-partner-item${selected?._id === p._id ? ' selected' : ''}`}
                    onClick={() => openPartner(p)}
                    title={p.latitude && p.longitude ? 'Click to fly to location' : 'No coordinates — click to view info'}
                  >
                    <div className="map-partner-name">{p.institutionName}</div>
                    <div className="map-partner-meta">
                      <span className="map-partner-country">{p.country}</span>
                      {!p.latitude && <span className="map-no-pin">no pin</span>}
                    </div>
                    <div className="map-partner-status">
                      <span className="map-status-dot" style={{ background: STATUS_COLORS[p.mouStatus] || '#6b7280' }} />
                      {p.mouStatus}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Globe or Grid */}
        {viewMode === 'map' ? (
          <div className="globe-wrapper">
            <div ref={containerRef} className="globe-container" />

            {/* Scope indicator badge */}
            <div className="globe-scope-badge">
              {scope === 'national' ? 'National View — Philippines' : 'International View'}
            </div>

            {/* Day / Night toggle */}
            <button
              className={`globe-daynight-toggle${globeNight ? ' globe-daynight-night' : ''}`}
              onClick={() => setGlobeNight(n => !n)}
              title={globeNight ? 'Switch to Day mode' : 'Switch to Night mode'}
            >
              <span className="globe-daynight-knob">
                {globeNight
                  ? <DarkModeIcon sx={{ fontSize: 16 }} />
                  : <LightModeIcon sx={{ fontSize: 16 }} />}
              </span>
              <span className="globe-daynight-label">
                {globeNight ? 'Night' : 'Day'}
              </span>
            </button>

            {/* Nixie Journey — auto-plays once per session on international view */}
            {scope === 'international' && (
              <NixieJourney
                globeInstance={globeInstance.current}
                partners={partners}
                isActive={scope === 'international' && globeReady > 0 && nixiePlaying}
                onTrail={trail => setNixieTrails(prev => [...prev, trail])}
                onDone={() => {
                  setNixiePlaying(false);
                  setNixieTrails([]);
                }}
              />
            )}

            {/* Pin status legend */}
            <div className="globe-legend">
              <div className="globe-legend-item">
                <span className="globe-legend-dot" style={{ background: '#22c55e' }} />
                Active
              </div>
              <div className="globe-legend-item">
                <span className="globe-legend-dot" style={{ background: '#f59e0b' }} />
                Pending
              </div>
              <div className="globe-legend-item">
                <span className="globe-legend-dot" style={{ background: '#ef4444' }} />
                Expired
              </div>
              <div className="globe-legend-item">
                <span className="globe-legend-dot" style={{ background: '#4a4aab' }} />
                SMU
              </div>
            </div>


            {/* Nixie Journey replay button — international view, not during journey */}
            {scope === 'international' && !nixiePlaying && !nixieIntro && globeReady > 0 && (
              <button
                className="nixie-replay-btn"
                title="Replay Nixie's Journey"
                onClick={e => {
                  // Get button center position for the fly-from point
                  const rect = e.currentTarget.getBoundingClientRect();
                  const wrapRect = e.currentTarget.closest('.globe-wrapper').getBoundingClientRect();
                  const fromX = rect.left + rect.width / 2 - wrapRect.left;
                  const fromY = rect.top  + rect.height / 2 - wrapRect.top;
                  setNixieIntro({ fromX, fromY });
                }}
              >
                <img src="/nixie_button.gif" alt="Replay Nixie's Journey" />
              </button>
            )}

            {/* Nixie intro fly — animates from button to PH then starts journey */}
            {nixieIntro && (
              <NixieIntroFly
                globeInstance={globeInstance.current}
                fromX={nixieIntro.fromX}
                fromY={nixieIntro.fromY}
                onDone={() => {
                  setNixieIntro(null);
                  try { sessionStorage.removeItem('smunite_nixie_played'); } catch { /* ignore */ }
                  setNixieTrails([]);
                  setNixiePlaying(true);
                }}
              />
            )}

            {filtered.filter(p => p.latitude && p.longitude).length === 0 && !loading && (
              <div className="globe-no-coords">
                <PublicOutlinedIcon sx={{ fontSize: 48, color: '#334155' }} />
                <p>No partners with coordinates yet.<br />Add a map link when creating partners.</p>
              </div>
            )}

            {/* Continent panel (slide-in from right) */}
            {continentPanel && scope === 'international' && (
              <div className="continent-panel">
                <div className="continent-panel-header">
                  <div>
                    <div className="continent-panel-title">{continentPanel}</div>
                    <div className="continent-panel-count">{continentPartners.length} partner{continentPartners.length !== 1 ? 's' : ''}</div>
                  </div>
                  <button className="continent-panel-close" onClick={() => { continentPanelRef.current = null; setContinentPanel(null); }}>
                    <CloseIcon sx={{ fontSize: 15 }} />
                  </button>
                </div>
                <ul className="continent-panel-list">
                  {continentPartners.length === 0 ? (
                    <li className="continent-panel-empty">No partners in {continentPanel}.</li>
                  ) : (
                    continentPartners.map(p => (
                      <li
                        key={p._id}
                        className={`continent-panel-item${selected?._id === p._id ? ' active' : ''}`}
                        onClick={() => openPartner(p)}
                      >
                        <div className="continent-panel-item-name">{p.institutionName}</div>
                        <div className="continent-panel-item-meta">
                          <span>{p.country}</span>
                          <span
                            className="continent-panel-item-status"
                            style={{ color: STATUS_COLORS[p.mouStatus] || '#6b7280' }}
                          >● {p.mouStatus}</span>
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            )}

            {/* PH Island Group panel (national view) */}
            {phRegion && scope === 'national' && (
              <div className="continent-panel">
                <div className="continent-panel-header">
                  <div>
                    <div className="continent-panel-title">{phRegion}</div>
                    <div className="continent-panel-count">
                      {filtered.filter(p => {
                        const g = PH_ISLAND_GROUPS.find(g => g.key === phRegion);
                        if (!g || !p.latitude || !p.longitude) return false;
                        return inPhGroup(g.key, p);
                      }).length} partner(s)
                    </div>
                  </div>
                  <button className="continent-panel-close" onClick={() => {
                    phRegionRef.current = null;
                    setPhRegion(null);
                    if (globeInstance.current) {
                      globeInstance.current.pointOfView(PH_VIEW, 800);
                      if (phGeo.length > 0) {
                        globeInstance.current
                          .polygonCapColor(() => 'rgba(255,255,255,0.04)')
                          .polygonStrokeColor(() => 'rgba(255,255,255,0.15)');
                      }
                    }
                  }}>
                    <CloseIcon sx={{ fontSize: 15 }} />
                  </button>
                </div>
                <ul className="continent-panel-list">
                  {(() => {
                    const g = PH_ISLAND_GROUPS.find(g => g.key === phRegion);
                    if (!g) return null;
                    const inGroup = filtered.filter(p => inPhGroup(g.key, p));
                    return inGroup.length === 0
                      ? <li className="continent-panel-empty">No partners in {phRegion}.</li>
                      : inGroup.map(p => (
                          <li key={p._id}
                            className={`continent-panel-item${selected?._id === p._id ? ' active' : ''}`}
                            onClick={() => openPartner(p)}
                          >
                            <div className="continent-panel-item-name">{p.institutionName}</div>
                            <div className="continent-panel-item-meta">
                              <span>{p.country}</span>
                              <span className="continent-panel-item-status"
                                style={{ color: STATUS_COLORS[p.mouStatus] || '#6b7280' }}>
                                ● {p.mouStatus}
                              </span>
                            </div>
                          </li>
                        ));
                  })()}
                </ul>
              </div>
            )}

            {/* Partner Dialogue Box */}
            {selected && (
              <div className="partner-dialog">
                <div className="partner-dialog-header">
                  <div>
                    <div className="partner-dialog-name">{selected.institutionName}</div>
                    <div className="partner-dialog-sub">{selected.country} · {selected.region}</div>
                  </div>
                  <button className="partner-dialog-close" onClick={closePartner}>
                    <CloseIcon sx={{ fontSize: 16 }} />
                  </button>
                </div>

                <div className="partner-dialog-status">
                  <span className="partner-dialog-dot" style={{ background: STATUS_COLORS[selected.mouStatus] || '#6b7280' }} />
                  <span style={{ fontWeight: 600, fontSize: 12, color: STATUS_COLORS[selected.mouStatus] || '#6b7280' }}>
                    {selected.mouStatus}
                  </span>
                  {selected.expirationDate && (
                    <span style={{ fontSize: 11, color: '#94a3b8', marginLeft: 8 }}>
                      Expires {selected.expirationDate.slice(0, 10)}
                    </span>
                  )}
                </div>

                <div className="partner-dialog-tabs">
                  <button className={dialogTab === 'info'   ? 'active' : ''} onClick={() => setDialogTab('info')}>Info</button>
                  <button className={dialogTab === 'docs'   ? 'active' : ''} onClick={() => setDialogTab('docs')}>
                    <DescriptionOutlinedIcon sx={{ fontSize: 12 }} /> Docs {partnerDocs.length > 0 && `(${partnerDocs.length})`}
                  </button>
                  <button className={dialogTab === 'people' ? 'active' : ''} onClick={() => setDialogTab('people')}>
                    <PeopleOutlinedIcon sx={{ fontSize: 12 }} /> People {partnerPeople.length > 0 && `(${partnerPeople.length})`}
                  </button>
                </div>

                <div className="partner-dialog-body">
                  {dialogLoading ? (
                    <SkeletonDetailRows rows={6} />
                  ) : dialogTab === 'info' ? (
                    <div className="dialog-info-grid">
                      {selected.contactPerson && (
                        <div className="dialog-info-row"><span>Contact</span>{selected.contactPerson}</div>
                      )}
                      {selected.contactEmail && (
                        <div className="dialog-info-row"><span>Email</span>
                          <a href={`mailto:${selected.contactEmail}`}>{selected.contactEmail}</a>
                        </div>
                      )}
                      {selected.contactPhone && (
                        <div className="dialog-info-row"><span>Phone</span>{selected.contactPhone}</div>
                      )}
                      {(selected.documents || []).length > 0 && (
                        <div className="dialog-info-row">
                          <span>Agreements</span>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {selected.documents.map(d => (
                              <span key={d} style={{ background: '#d1d5e8', color: '#292974', fontSize: 10, fontWeight: 600, padding: '1px 6px', borderRadius: 8 }}>{d}</span>
                            ))}
                          </div>
                        </div>
                      )}
                      {(selected.areasOfCollaboration || []).length > 0 && (
                        <div className="dialog-info-row">
                          <span>Areas</span>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {selected.areasOfCollaboration.map(a => (
                              <span key={a} style={{ background: '#dcfce7', color: '#16a34a', fontSize: 10, fontWeight: 600, padding: '1px 6px', borderRadius: 8 }}>{a}</span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : dialogTab === 'docs' ? (
                    partnerDocs.length === 0 ? (
                      <p className="dialog-empty">No documents uploaded for this partner yet.</p>
                    ) : (
                      <ul className="dialog-doc-list">
                        {partnerDocs.map(d => (
                          <li key={d._id} className="dialog-doc-item">
                            <div className="dialog-doc-name">
                              <DescriptionOutlinedIcon sx={{ fontSize: 13, color: '#6b7280' }} />
                              <span>{d.documentName}</span>
                            </div>
                            <div className="dialog-doc-meta">
                              <span style={{ fontSize: 11, color: '#6b7280' }}>{d.type}</span>
                              {docStatusBadge(d.status)}
                              {d.externalLink && (
                                <a href={d.externalLink} target="_blank" rel="noreferrer"
                                  style={{ fontSize: 11, color: '#292974' }}>View ↗</a>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )
                  ) : (
                    partnerPeople.length === 0 ? (
                      <p className="dialog-empty">No participants linked to this partner yet.</p>
                    ) : (
                      <ul className="dialog-people-list">
                        {partnerPeople.map(a => (
                          <li key={a._id} className="dialog-people-item">
                            <div className="dialog-people-name">{a.studentName}</div>
                            <div className="dialog-people-meta">
                              <span style={{ fontSize: 11, color: '#6b7280' }}>{a.school || '—'}</span>
                              <span style={{
                                fontSize: 11, fontWeight: 600,
                                color: a.activityStatus === 'Ongoing' ? '#16a34a' : a.activityStatus === 'Completed' ? '#6b7280' : '#292974',
                              }}>{a.activityType || a.natureOfInvolvement || '—'}</span>
                              <span style={{
                                fontSize: 10, fontWeight: 600,
                                background: a.activityStatus === 'Ongoing' ? '#dcfce7' : a.activityStatus === 'Completed' ? '#f3f4f6' : '#d1d5e8',
                                color: a.activityStatus === 'Ongoing' ? '#16a34a' : a.activityStatus === 'Completed' ? '#6b7280' : '#292974',
                                padding: '1px 6px', borderRadius: 8,
                              }}>{a.activityStatus || 'Planned'}</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="map-grid-searchbar">
              <input
                placeholder="Filter partners…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              <span className="map-grid-searchbar-count">{filtered.length} institution{filtered.length !== 1 ? 's' : ''}</span>
            </div>
            <div className="map-grid-view">
              {filtered.map(p => (
                <div className="map-grid-card" key={p._id} onClick={() => openPartner(p)}>
                  <div className="map-grid-strip" style={{ background: STATUS_COLORS[p.mouStatus] || '#6b7280' }} />
                  <div className="map-grid-body">
                    <div className="map-grid-header">
                      <div className="map-grid-name">{p.institutionName}</div>
                      <span className="map-grid-badge" style={{
                        background: `${STATUS_COLORS[p.mouStatus]}22`,
                        color: STATUS_COLORS[p.mouStatus] || '#6b7280',
                      }}>{p.mouStatus}</span>
                    </div>
                    <div className="map-grid-country">{p.country}{p.region ? ` · ${p.region}` : ''}</div>
                    <div className="map-grid-meta">
                      <div className="map-grid-meta-row">
                        <span className="map-grid-meta-label">Agreements</span>
                        <span className="map-grid-meta-value">
                          {(p.documents || []).length > 0
                            ? (p.documents || []).slice(0, 2).map(d =>
                                d.replace('Memorandum of ', '').replace(' (MOU)', ' MOU').replace(' (MOA)', ' MOA')
                              ).join(', ') + ((p.documents || []).length > 2 ? ` +${p.documents.length - 2}` : '')
                            : '—'}
                        </span>
                      </div>
                      <div className="map-grid-meta-row">
                        <span className="map-grid-meta-label">Expires</span>
                        <span className="map-grid-meta-value">{p.expirationDate ? p.expirationDate.slice(0, 10) : '—'}</span>
                      </div>
                      <div className="map-grid-meta-row">
                        <span className="map-grid-meta-label">Participants</span>
                        <span className="map-grid-meta-value">{p.applicantCount ?? 0}</span>
                      </div>
                    </div>
                  </div>
                  <div className="map-grid-footer">
                    <span className="map-grid-footer-hint">
                      {p.latitude && p.longitude ? 'Has location pin' : 'No location pin'}
                    </span>
                    <span className="map-grid-footer-cta">View details →</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Continental Footprint (international only) */}
      {scope === 'international' && (
        <div className="map-footer">
          <div className="map-footer-label">
            <div className="map-footer-sub">CONTINENTAL FOOTPRINT</div>
            <div className="map-footer-title">Partners by Continent</div>
          </div>
          {regionCounts.map(r => (
            <div
              key={r.label}
              className={`map-footer-stat${continentPanel === r.label ? ' active' : ''}`}
              onClick={() => {
                if (viewMode === 'map') {
                  handleContinentClick(r.label);
                }
              }}
              style={{ cursor: viewMode === 'map' ? 'pointer' : 'default' }}
              title={viewMode === 'map' ? `Click to filter ${r.label} partners` : ''}
            >
              <div className="map-footer-count">{r.count}</div>
              <div className="map-footer-region">{r.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* National footer */}
      {scope === 'national' && (
        <div className="map-footer">
          <div className="map-footer-label">
            <div className="map-footer-sub">ISLAND GROUP</div>
            <div className="map-footer-title">Philippine Partners</div>
          </div>
          {PH_ISLAND_GROUPS.map(g => {
            const count = filtered.filter(p => inPhGroup(g.key, p)).length;
            return (
              <div
                key={g.key}
                className={`map-footer-stat${phRegion === g.key ? ' active' : ''}`}
                onClick={() => { if (viewMode === 'map') handlePhRegionClick(g.key); }}
                style={{ cursor: viewMode === 'map' ? 'pointer' : 'default' }}
                title={`Click to highlight ${g.key} partners`}
              >
                <div className="map-footer-count" style={{ color: phRegion === g.key ? g.color : undefined }}>
                  {count}
                </div>
                <div className="map-footer-region">{g.key}</div>
              </div>
            );
          })}
          <div className="map-footer-stat">
            <div className="map-footer-count">{filtered.length}</div>
            <div className="map-footer-region">Total</div>
          </div>
        </div>
      )}
    </div>
  );
}
