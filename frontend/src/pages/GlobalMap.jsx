import React, { useEffect, useRef, useState } from 'react';
import api from '../api/axios';
import GridViewOutlinedIcon from '@mui/icons-material/GridViewOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import CloseIcon from '@mui/icons-material/Close';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import MyLocationOutlinedIcon from '@mui/icons-material/MyLocationOutlined';
import './GlobalMap.css';

// ── Status colours ──────────────────────────────────────────────────────────
const STATUS_COLORS = {
  Active:  '#22c55e',
  Pending: '#f59e0b',
  Expired: '#ef4444',
};

const DOC_STATUS_COLORS = {
  Signed:         { bg: '#dcfce7', color: '#16a34a' },
  Draft:          { bg: '#dbeafe', color: '#1d4ed8' },
  'Under Review': { bg: '#fef9c3', color: '#a16207' },
  Submitted:      { bg: '#dcfce7', color: '#16a34a' },
  Expired:        { bg: '#fee2e2', color: '#dc2626' },
  Pending:        { bg: '#fef9c3', color: '#a16207' },
};

// ── Continent definitions ────────────────────────────────────────────────────
// Simplified polygons used for globe.gl overlay + click detection
const CONTINENT_POLYGONS = [
  {
    key: 'Asia',
    color: '#3b82f6',
    center: { lat: 34, lng: 100 },
    // rough bounding polygon [lng, lat] pairs
    coords: [[25,70],[180,70],[180,-10],[100,-10],[100,-45],[140,-45],[180,-45],[180,70],[25,70]],
  },
  {
    key: 'Europe',
    color: '#8b5cf6',
    center: { lat: 54, lng: 15 },
    coords: [[-25,35],[45,35],[45,72],[-25,72],[-25,35]],
  },
  {
    key: 'Americas',
    color: '#f59e0b',
    center: { lat: 10, lng: -80 },
    coords: [[-170,-56],[-30,-56],[-30,72],[-170,72],[-170,-56]],
  },
  {
    key: 'Africa',
    color: '#10b981',
    center: { lat: 5, lng: 20 },
    coords: [[-20,-35],[52,-35],[52,38],[-20,38],[-20,-35]],
  },
  {
    key: 'Oceania',
    color: '#ec4899',
    center: { lat: -25, lng: 140 },
    coords: [[110,-47],[180,-47],[180,0],[110,0],[110,-47]],
  },
];

// Convert our simple [lng,lat] array to GeoJSON Feature for globe.gl polygonsData
const toGeoFeature = (c) => ({
  type: 'Feature',
  properties: { key: c.key, color: c.color, center: c.center },
  geometry: {
    type: 'Polygon',
    coordinates: [c.coords.map(([lng, lat]) => [lng, lat])],
  },
});

const CONTINENT_FEATURES = CONTINENT_POLYGONS.map(toGeoFeature);

const CONTINENTS = [
  { label: 'Asia',     key: 'Asia' },
  { label: 'Europe',   key: 'Europe' },
  { label: 'Americas', key: 'Americas' },
  { label: 'Africa',   key: 'Africa' },
  { label: 'Oceania',  key: 'Oceania' },
];

// Philippines bounding box for national mode
const PH_VIEW = { lat: 12.5, lng: 122.0, altitude: 0.5 };

export default function GlobalMap() {
  const containerRef  = useRef(null);
  const globeInstance = useRef(null);

  const [partners, setPartners] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [region,   setRegion]   = useState('All');
  const [status,   setStatus]   = useState('All');
  const [search,   setSearch]   = useState('');
  const [viewMode, setViewMode] = useState('map');   // 'map' | 'grid'
  const [scope,    setScope]    = useState('international'); // 'international' | 'national'
  const [loading,  setLoading]  = useState(true);

  // Clicked continent panel
  const [continentPanel, setContinentPanel] = useState(null); // key string or null

  // Partner dialogue
  const [selected,      setSelected]      = useState(null);
  const [partnerDocs,   setPartnerDocs]   = useState([]);
  const [partnerPeople, setPartnerPeople] = useState([]);
  const [dialogLoading, setDialogLoading] = useState(false);
  const [dialogTab,     setDialogTab]     = useState('info');

  // ── Fetch ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    api.get('/partners')
      .then(res => { setPartners(res.data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  // ── Filter (scope-aware) ───────────────────────────────────────────────────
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

  // Reset region/continent panel when switching scope
  useEffect(() => {
    setContinentPanel(null);
    setSelected(null);
    setRegion('All');
  }, [scope]);

  // ── Open partner detail ────────────────────────────────────────────────────
  const openPartner = async (partner) => {
    setSelected(partner);
    setDialogTab('info');
    setPartnerDocs([]);
    setPartnerPeople([]);
    setDialogLoading(true);

    if (globeInstance.current && partner.latitude && partner.longitude) {
      globeInstance.current.controls().autoRotate = false;
      globeInstance.current.pointOfView(
        { lat: partner.latitude, lng: partner.longitude, altitude: scope === 'national' ? 0.3 : 1.2 },
        1200
      );
    }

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
    setSelected(null);
    if (globeInstance.current) {
      const home = scope === 'national'
        ? PH_VIEW
        : { lat: 16.48, lng: 121.16, altitude: 2 };
      globeInstance.current.controls().autoRotate = scope !== 'national';
      globeInstance.current.pointOfView(home, 800);
    }
  };

  // ── Continent click ────────────────────────────────────────────────────────
  const handleContinentClick = (feat) => {
    const key = feat.properties.key;
    setContinentPanel(prev => prev === key ? null : key);
    // Fly to continent centre
    if (globeInstance.current) {
      const { lat, lng } = feat.properties.center;
      globeInstance.current.controls().autoRotate = false;
      globeInstance.current.pointOfView({ lat, lng, altitude: 1.8 }, 1000);
    }
  };

  // ── Build globe ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (viewMode !== 'map') return;

    const withCoords = filtered.filter(p => p.latitude && p.longitude);
    const isNational = scope === 'national';

    const initGlobe = async () => {
      const GlobeGL = (await import('globe.gl')).default;
      if (!containerRef.current) return;

      if (globeInstance.current) {
        globeInstance.current._destructor?.();
        globeInstance.current = null;
        if (containerRef.current) containerRef.current.innerHTML = '';
      }

      const w = containerRef.current.clientWidth  || 600;
      const h = containerRef.current.clientHeight || 500;

      const globe = GlobeGL()(containerRef.current)
        .width(w).height(h)
        .backgroundColor('#0f172a')
        .globeImageUrl('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg')
        .bumpImageUrl('https://unpkg.com/three-globe/example/img/earth-topology.png')

        // ── Partner points ──
        .pointsData(withCoords)
        .pointLat(d => d.latitude)
        .pointLng(d => d.longitude)
        .pointColor(d => {
          if (d.mouStatus === 'Expired') return '#ef4444';
          if (d.mouStatus === 'Pending') return '#f59e0b';
          return '#22c55e';
        })
        .pointAltitude(isNational ? 0.02 : 0.04)
        .pointRadius(isNational ? 0.35 : 0.8)   // smaller pins for national zoom
        .pointResolution(12)
        .pointLabel(d => `
          <div style="background:#1e293b;border:1px solid #334155;border-radius:8px;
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
        .onPointClick(point => openPartner(point));

      // ── Arcs (international only) ──
      if (!isNational) {
        globe
          .arcsData(withCoords)
          .arcStartLat(() => 16.4842)
          .arcStartLng(() => 121.1564)
          .arcEndLat(d => d.latitude)
          .arcEndLng(d => d.longitude)
          .arcColor(d => {
            if (d.mouStatus === 'Expired') return ['#ef444488', '#ef444488'];
            if (d.mouStatus === 'Pending') return ['#f59e0b88', '#f59e0b88'];
            return ['#22c55e88', '#22c55e88'];
          })
          .arcAltitudeAutoScale(0.35)
          .arcStroke(0.75)
          .arcDashLength(0.6)
          .arcDashGap(0.15)
          .arcDashAnimateTime(1500);
      }

      // ── Continent polygons (international only) ──
      if (!isNational) {
        globe
          .polygonsData(CONTINENT_FEATURES)
          .polygonCapColor(feat => `${feat.properties.color}18`)   // very subtle fill
          .polygonSideColor(() => 'rgba(255,255,255,0.02)')
          .polygonStrokeColor(feat => `${feat.properties.color}88`) // border line
          .polygonLabel(feat => `
            <div style="background:#1e293b;border:1px solid #334155;border-radius:8px;
              padding:8px 12px;font-family:sans-serif;pointer-events:none;">
              <div style="font-size:13px;font-weight:700;color:#f1f5f9;">${feat.properties.key}</div>
              <div style="font-size:11px;color:#94a3b8;margin-top:2px;">Click to filter partners</div>
            </div>`)
          .onPolygonClick(feat => handleContinentClick(feat))
          .polygonAltitude(feat =>
            feat.properties.key === continentPanel ? 0.015 : 0.005
          );
      }

      globe.enablePointerInteraction(true);
      globe.controls().autoRotate      = !isNational;
      globe.controls().autoRotateSpeed = 0.4;
      globe.controls().enableZoom      = true;

      globe.onPointHover(hovered => {
        globe.controls().autoRotate = !hovered && !isNational;
      });

      if (isNational) {
        // Zoom straight to Philippines
        globe.pointOfView(PH_VIEW, 0);
        setTimeout(() => globe.pointOfView(PH_VIEW, 1200), 100);
      } else {
        // Intro spin to Philippines
        globe.pointOfView({ lat: 10, lng: -60, altitude: 2.5 }, 0);
        setTimeout(() => {
          globe.controls().autoRotate = false;
          globe.pointOfView({ lat: 16.48, lng: 121.16, altitude: 1.6 }, 3000);
          setTimeout(() => { globe.controls().autoRotate = true; }, 3200);
        }, 200);
      }

      globeInstance.current = globe;
    };

    initGlobe();

    const onResize = () => {
      if (globeInstance.current && containerRef.current) {
        globeInstance.current
          .width(containerRef.current.clientWidth)
          .height(containerRef.current.clientHeight);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [filtered, viewMode, scope]); // rebuild on scope change

  // ── Cleanup ────────────────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (globeInstance.current) {
        globeInstance.current._destructor?.();
        globeInstance.current = null;
      }
    };
  }, []);

  // ── Continent panel partners ───────────────────────────────────────────────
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

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="globalmap">

      {/* ── Filters bar ── */}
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
              onClick={() => setScope('international')}
              title="Show international partners"
            >
              🌍 International
            </button>
            <button
              className={scope === 'national' ? 'active' : ''}
              onClick={() => setScope('national')}
              title="Show national (Philippine) partners"
            >
              🇵🇭 National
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

        {/* ── Sidebar (map mode only) ── */}
        {viewMode === 'map' && (
          <div className="map-sidebar">
            <div className="map-sidebar-header">
              <div className="map-sidebar-title">
                {scope === 'national' ? '🇵🇭 National Partners' : '🌍 International Partners'}
              </div>
              <div className="map-sidebar-count">{filtered.length} institutions</div>
            </div>
            <div className="map-search">
              <input placeholder="Filter this view…" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            {loading ? (
              <p className="map-loading">Loading…</p>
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

        {/* ── Globe or Grid ── */}
        {viewMode === 'map' ? (
          <div className="globe-wrapper">
            <div ref={containerRef} className="globe-container" />

            {/* Scope indicator badge on globe */}
            <div className="globe-scope-badge">
              {scope === 'national' ? '🇵🇭 National View — Philippines' : '🌍 International View'}
            </div>

            {/* Continent hint (international only) */}
            {scope === 'international' && !continentPanel && !selected && (
              <div className="globe-continent-hint">
                Click a continent region to filter partners
              </div>
            )}

            {filtered.filter(p => p.latitude && p.longitude).length === 0 && !loading && (
              <div className="globe-no-coords">
                <PublicOutlinedIcon sx={{ fontSize: 48, color: '#334155' }} />
                <p>No partners with coordinates yet.<br />Add a map link when creating partners.</p>
              </div>
            )}

            {/* ── Continent panel (slide-in from right) ── */}
            {continentPanel && scope === 'international' && (
              <div className="continent-panel">
                <div className="continent-panel-header">
                  <div>
                    <div className="continent-panel-title">{continentPanel}</div>
                    <div className="continent-panel-count">{continentPartners.length} partner{continentPartners.length !== 1 ? 's' : ''}</div>
                  </div>
                  <button className="continent-panel-close" onClick={() => setContinentPanel(null)}>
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

            {/* ── Partner Dialogue Box ── */}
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
                    <p className="dialog-empty">Loading…</p>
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
                              <span key={d} style={{ background: '#dbeafe', color: '#1d4ed8', fontSize: 10, fontWeight: 600, padding: '1px 6px', borderRadius: 8 }}>{d}</span>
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
                                  style={{ fontSize: 11, color: '#2563eb' }}>View ↗</a>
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
                                color: a.activityStatus === 'Ongoing' ? '#16a34a' : a.activityStatus === 'Completed' ? '#6b7280' : '#1d4ed8',
                              }}>{a.activityType || a.natureOfInvolvement || '—'}</span>
                              <span style={{
                                fontSize: 10, fontWeight: 600,
                                background: a.activityStatus === 'Ongoing' ? '#dcfce7' : a.activityStatus === 'Completed' ? '#f3f4f6' : '#dbeafe',
                                color: a.activityStatus === 'Ongoing' ? '#16a34a' : a.activityStatus === 'Completed' ? '#6b7280' : '#1d4ed8',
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
                      {p.latitude && p.longitude ? '📍 Has location pin' : 'No location pin'}
                    </span>
                    <span className="map-grid-footer-cta">View details →</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* ── Continental Footprint (international only) ── */}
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
                  const feat = CONTINENT_FEATURES.find(f => f.properties.key === r.label);
                  if (feat) handleContinentClick(feat);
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

      {/* ── National footer ── */}
      {scope === 'national' && (
        <div className="map-footer">
          <div className="map-footer-label">
            <div className="map-footer-sub">NATIONAL COVERAGE</div>
            <div className="map-footer-title">Philippine Partners</div>
          </div>
          <div className="map-footer-stat">
            <div className="map-footer-count">{filtered.length}</div>
            <div className="map-footer-region">Total</div>
          </div>
          <div className="map-footer-stat">
            <div className="map-footer-count" style={{ color: '#22c55e' }}>
              {filtered.filter(p => p.mouStatus === 'Active').length}
            </div>
            <div className="map-footer-region">Active</div>
          </div>
          <div className="map-footer-stat">
            <div className="map-footer-count" style={{ color: '#f59e0b' }}>
              {filtered.filter(p => p.mouStatus === 'Pending').length}
            </div>
            <div className="map-footer-region">Pending</div>
          </div>
          <div className="map-footer-stat">
            <div className="map-footer-count" style={{ color: '#ef4444' }}>
              {filtered.filter(p => p.mouStatus === 'Expired').length}
            </div>
            <div className="map-footer-region">Expired</div>
          </div>
        </div>
      )}
    </div>
  );
}
