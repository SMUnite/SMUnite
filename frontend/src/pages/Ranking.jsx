import React, { useEffect, useState, useRef, useCallback } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import LeaderboardOutlinedIcon from '@mui/icons-material/LeaderboardOutlined';
import CloseIcon from '@mui/icons-material/Close';
import './Ranking.css';

const BADGE_STYLES = {
  'Highly Active':     { color: '#16a34a', background: '#dcfce7' },
  'Active':            { color: '#2563eb', background: '#dbeafe' },
  'Moderately Active': { color: '#d97706', background: '#fef3c7' },
  'Low Activity':      { color: '#ea580c', background: '#ffedd5' },
  'Inactive':          { color: '#dc2626', background: '#fee2e2' },
  'Not Yet Evaluated': { color: '#6b7280', background: '#f3f4f6' },
};

const CLASSIFICATIONS = [
  'Highly Active',
  'Active',
  'Moderately Active',
  'Low Activity',
  'Inactive',
  'Not Yet Evaluated',
];

function ClassificationBadge({ label }) {
  const style = BADGE_STYLES[label] || BADGE_STYLES['Not Yet Evaluated'];
  return (
    <span className="classification-badge" style={style}>
      {label}
    </span>
  );
}

function formatDate(d) {
  if (!d) return '\u2014';
  return new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatPeriod(evaluationPeriod) {
  if (!evaluationPeriod) return '\u2014';
  const { startDate, endDate } = evaluationPeriod;
  if (!startDate || !endDate) return '\u2014';
  return `${formatDate(startDate)} \u2013 ${formatDate(endDate)}`;
}

export default function Ranking({ embedded = false }) {
  const { user } = useAuth();
  const role = user?.role;
  const isAdminOrStaff = role === 'admin' || role === 'staff';
  const isAdmin = role === 'admin';

  const [rankings, setRankings] = useState([]);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [calculating, setCalculating] = useState(false);
  const [calcError, setCalcError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [classification, setClassification] = useState('');
  const [country, setCountry] = useState('');
  const [sort, setSort] = useState('score_desc');
  const debounceTimer = useRef(null);

  // Modal state
  const [detailPartnerId, setDetailPartnerId] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [overrideRatings, setOverrideRatings] = useState({});
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [savingOverride, setSavingOverride] = useState(false);
  const [overrideSaveError, setOverrideSaveError] = useState('');
  const [historyData, setHistoryData] = useState([]);

  // Config panel
  const [showConfig, setShowConfig] = useState(false);
  const [editConfig, setEditConfig] = useState(null);
  const [configSaving, setConfigSaving] = useState(false);
  const [configSaveError, setConfigSaveError] = useState('');

  // Unique country list
  const [countries, setCountries] = useState([]);

  const fetchRankings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (debouncedSearch) params.search = debouncedSearch;
      if (classification) params.classification = classification;
      if (country) params.country = country;
      if (sort) params.sort = sort;
      const { data } = await api.get('/ranking', { params });
      setRankings(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load rankings.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, classification, country, sort]);

  // Fetch the full unfiltered list once to build the stable country dropdown.
  const fetchCountries = useCallback(async () => {
    try {
      const { data } = await api.get('/ranking');
      const allCountries = [...new Set((Array.isArray(data) ? data : []).map(r => r.partner?.country).filter(Boolean))].sort();
      setCountries(allCountries);
    } catch (_) {}
  }, []);

  useEffect(() => {
    fetchRankings();
  }, [fetchRankings]);

  useEffect(() => {
    fetchCountries();
  }, [fetchCountries]);

  useEffect(() => {
    if (!isAdmin) return;
    api.get('/ranking/config').then(({ data }) => setConfig(data)).catch(() => {});
  }, [isAdmin]);

  // Debounce search
  useEffect(() => {
    clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(debounceTimer.current);
  }, [search]);

  const handleCalculate = async () => {
    setCalculating(true);
    setCalcError('');
    try {
      await api.post('/ranking/calculate', {}, { timeout: 120000 });
      await Promise.all([fetchRankings(), fetchCountries()]);
    } catch (err) {
      setCalcError(err.response?.data?.message || 'Calculation failed.');
    } finally {
      setCalculating(false);
    }
  };

  // Open detail modal
  const openDetail = async (partnerId) => {
    setDetailPartnerId(partnerId);
    setDetailData(null);
    setDetailLoading(true);
    setDetailError('');
    setOverrideRatings({});
    setAdjustmentReason('');
    setOverrideSaveError('');
    setHistoryData([]);
    try {
      const [{ data: evalData }, { data: hist }] = await Promise.all([
        api.get(`/ranking/${partnerId}`),
        api.get(`/ranking/${partnerId}/history`),
      ]);
      setDetailData(evalData);
      setHistoryData(hist);
    } catch (err) {
      setDetailError(err.response?.data?.message || 'Failed to load evaluation.');
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    setDetailPartnerId(null);
    setDetailData(null);
  };

  const handleRatingChange = (criteriaName, value) => {
    setOverrideRatings(prev => ({ ...prev, [criteriaName]: value }));
  };

  const handleNAChange = (criteriaName, checked) => {
    setOverrideRatings(prev => ({ ...prev, [`${criteriaName}__NA`]: checked }));
  };

  const hasRatingChange = () => {
    if (!detailData?.criteriaRatings) return false;
    return detailData.criteriaRatings.some(c => {
      const naKey = `${c.criteriaName}__NA`;
      const naChanged = overrideRatings[naKey] !== undefined && overrideRatings[naKey] !== c.isNA;
      const ratingChanged = overrideRatings[c.criteriaName] !== undefined &&
        overrideRatings[c.criteriaName] !== (c.rating ?? '');
      return naChanged || ratingChanged;
    });
  };

  const handleSaveOverrides = async () => {
    if (!detailData) return;
    setSavingOverride(true);
    setOverrideSaveError('');
    try {
      const criteriaRatings = detailData.criteriaRatings.map(c => {
        const naKey = `${c.criteriaName}__NA`;
        const isNA = overrideRatings[naKey] !== undefined ? overrideRatings[naKey] : c.isNA;
        const rating = overrideRatings[c.criteriaName] !== undefined
          ? (isNA ? null : Number(overrideRatings[c.criteriaName]))
          : c.rating;
        return { criteriaName: c.criteriaName, rating, isNA };
      });
      await api.put(`/ranking/${detailPartnerId}`, {
        criteriaRatings,
        adjustmentReason,
      });
      closeDetail();
      await fetchRankings();
    } catch (err) {
      setOverrideSaveError(err.response?.data?.message || 'Save failed.');
    } finally {
      setSavingOverride(false);
    }
  };

  // Config panel
  const openConfig = () => {
    setEditConfig(config ? JSON.parse(JSON.stringify(config)) : null);
    setConfigSaveError('');
    setShowConfig(true);
  };

  const closeConfig = () => setShowConfig(false);

  const handleWeightChange = (idx, val) => {
    setEditConfig(prev => {
      const updated = { ...prev, criteria: [...prev.criteria] };
      updated.criteria[idx] = { ...updated.criteria[idx], weight: parseFloat(val) / 100 || 0 };
      return updated;
    });
  };

  const configWeightSum = editConfig
    ? editConfig.criteria.reduce((s, c) => s + (c.weight || 0), 0)
    : 0;
  const configWeightValid = Math.abs(configWeightSum - 1.0) <= 0.001;

  const handleSaveConfig = async () => {
    setConfigSaving(true);
    setConfigSaveError('');
    try {
      const { data } = await api.put('/ranking/config', editConfig);
      setConfig(data);
      setShowConfig(false);
    } catch (err) {
      const errData = err.response?.data;
      if (errData?.errors && Array.isArray(errData.errors) && errData.errors.length > 0) {
        setConfigSaveError(errData.errors.join('\n'));
      } else {
        setConfigSaveError(errData?.message || 'Failed to save config.');
      }
    } finally {
      setConfigSaving(false);
    }
  };

  return (
    <div className={embedded ? 'ranking-embedded' : 'ranking-page'}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <LeaderboardOutlinedIcon sx={{ fontSize: 24, color: '#374151' }} />
          <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 600, color: '#111827' }}>
            Partner Engagement Rankings
          </h2>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {isAdmin && (
            <button className="btn-outline" onClick={openConfig} title="Ranking Config">
              <SettingsOutlinedIcon sx={{ fontSize: 18 }} />
            </button>
          )}
          {isAdminOrStaff && (
            <button
              className="btn-primary"
              onClick={handleCalculate}
              disabled={calculating}
            >
              {calculating ? 'Calculating\u2026' : 'Recalculate Rankings'}
            </button>
          )}
        </div>
      </div>

      {error && <p style={{ color: '#dc2626', marginBottom: '0.75rem' }}>{error}</p>}
      {calcError && <p style={{ color: '#dc2626', marginBottom: '0.75rem' }}>{calcError}</p>}

      {/* Filters */}
      <div className="filter-row">
        <input
          className="filter-search"
          placeholder="Search institution\u2026"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <select value={classification} onChange={e => setClassification(e.target.value)}>
          <option value="">All Classifications</option>
          {CLASSIFICATIONS.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={country} onChange={e => setCountry(e.target.value)}>
          <option value="">All Countries</option>
          {countries.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={sort} onChange={e => setSort(e.target.value)}>
          <option value="score_desc">Score: High to Low</option>
          <option value="score_asc">Score: Low to High</option>
          <option value="name_asc">Name: A\u2013Z</option>
          <option value="name_desc">Name: Z\u2013A</option>
        </select>
      </div>

      {/* Table / states */}
      {loading ? (
        <p style={{ color: '#6b7280' }}>Loading rankings\u2026</p>
      ) : rankings.length === 0 ? (
        <div className="ranking-empty-state">
          <LeaderboardOutlinedIcon sx={{ fontSize: 48, color: '#d1d5db' }} />
          <h3>No rankings yet</h3>
          {isAdminOrStaff ? (
            <>
              <p>Run the first calculation to generate partner engagement scores.</p>
              <button className="btn-primary" onClick={handleCalculate} disabled={calculating}>
                {calculating ? 'Calculating\u2026' : 'Run First Calculation'}
              </button>
            </>
          ) : (
            <p>No rankings have been calculated yet. Please contact an administrator.</p>
          )}
        </div>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Institution</th>
                <th>Country</th>
                <th>Score</th>
                <th>Classification</th>
                <th>Last Collaboration</th>
                <th>Activities</th>
                <th>Evaluation Period</th>
              </tr>
            </thead>
            <tbody>
              {rankings.map((r, idx) => (
                <tr
                  key={r.partner._id}
                  style={{ cursor: 'pointer' }}
                  onClick={() => openDetail(r.partner._id)}
                >
                  <td>{r.rank ?? '\u2014'}</td>
                  <td>{r.partner.institutionName}</td>
                  <td>{r.partner.country || '\u2014'}</td>
                  <td>
                    {r.evaluation.totalScore != null
                      ? r.evaluation.totalScore.toFixed(2)
                      : '\u2014'}
                  </td>
                  <td><ClassificationBadge label={r.evaluation.classification} /></td>
                  <td>{formatDate(r.evaluation.lastCollaborationDate)}</td>
                  <td>{r.evaluation.completedActivityCount ?? 0}</td>
                  <td>{formatPeriod(r.evaluation.evaluationPeriod)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Detail Modal */}
      {detailPartnerId && (
        <div className="modal-overlay" onClick={closeDetail}>
          <div className="modal" style={{ maxWidth: '700px', width: '95%' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Evaluation Detail</h3>
              <button className="btn-outline" onClick={closeDetail} style={{ padding: '0.25rem 0.5rem' }}>
                <CloseIcon sx={{ fontSize: 18 }} />
              </button>
            </div>

            {detailLoading && <p style={{ color: '#6b7280' }}>Loading\u2026</p>}
            {detailError && <p style={{ color: '#dc2626' }}>{detailError}</p>}

            {detailData && !detailLoading && (
              <>
                {/* Summary */}
                <div style={{ marginBottom: '1rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div>
                    <small style={{ color: '#6b7280' }}>Score</small>
                    <div style={{ fontWeight: 600, fontSize: '1.25rem' }}>
                      {detailData.totalScore != null ? detailData.totalScore.toFixed(2) : '\u2014'}
                    </div>
                  </div>
                  <div>
                    <small style={{ color: '#6b7280' }}>Classification</small>
                    <div><ClassificationBadge label={detailData.classification || 'Not Yet Evaluated'} /></div>
                  </div>
                  <div>
                    <small style={{ color: '#6b7280' }}>Evaluation Period</small>
                    <div style={{ fontSize: '0.875rem' }}>{formatPeriod(detailData.evaluationPeriod)}</div>
                  </div>
                  <div>
                    <small style={{ color: '#6b7280' }}>Last Evaluated</small>
                    <div style={{ fontSize: '0.875rem' }}>{formatDate(detailData.evaluatedAt)}</div>
                  </div>
                </div>

                {/* Criteria breakdown */}
                {detailData.criteriaRatings && detailData.criteriaRatings.length > 0 && (
                  <>
                    <h4 style={{ margin: '0.5rem 0', fontSize: '0.9rem', color: '#374151' }}>Criteria Breakdown</h4>
                    <div className="table-wrapper" style={{ marginBottom: '1rem' }}>
                      <table>
                        <thead>
                          <tr>
                            <th>Criterion</th>
                            <th>Weight</th>
                            <th>Suggested</th>
                            <th>Final Rating</th>
                            <th>Wtd. Score</th>
                            <th>N/A</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detailData.criteriaRatings.map(c => {
                            const naKey = `${c.criteriaName}__NA`;
                            const isNAOverride = overrideRatings[naKey] !== undefined
                              ? overrideRatings[naKey]
                              : c.isNA;
                            const ratingOverride = overrideRatings[c.criteriaName] !== undefined
                              ? overrideRatings[c.criteriaName]
                              : (c.rating ?? '');
                            return (
                              <tr key={c.criteriaName}>
                                <td style={{ fontSize: '0.8rem' }}>{c.criteriaName}</td>
                                <td>{(c.weightUsed * 100).toFixed(0)}%</td>
                                <td>{c.systemSuggestedRating ?? '\u2014'}</td>
                                <td>
                                  {isAdminOrStaff ? (
                                    <input
                                      type="number"
                                      min={1}
                                      max={5}
                                      style={{ width: '50px' }}
                                      value={isNAOverride ? '' : ratingOverride}
                                      disabled={isNAOverride}
                                      onChange={e => handleRatingChange(c.criteriaName, e.target.value)}
                                    />
                                  ) : (
                                    isNAOverride ? 'N/A' : (c.rating ?? '\u2014')
                                  )}
                                </td>
                                <td>
                                  {c.weightedScore != null ? c.weightedScore.toFixed(3) : '\u2014'}
                                </td>
                                <td>
                                  {isAdminOrStaff ? (
                                    <input
                                      type="checkbox"
                                      checked={isNAOverride}
                                      onChange={e => handleNAChange(c.criteriaName, e.target.checked)}
                                    />
                                  ) : (
                                    c.isNA ? 'Yes' : 'No'
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                {/* Override controls */}
                {isAdminOrStaff && (
                  <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                    <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.875rem', fontWeight: 500 }}>
                      Adjustment Reason <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <textarea
                      rows={2}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '0.4rem 0.5rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.875rem' }}
                      value={adjustmentReason}
                      onChange={e => setAdjustmentReason(e.target.value)}
                      placeholder="Explain the reason for manual override\u2026"
                    />
                    {overrideSaveError && <p style={{ color: '#dc2626', marginTop: '0.25rem' }}>{overrideSaveError}</p>}
                    <button
                      className="btn-primary"
                      style={{ marginTop: '0.5rem' }}
                      disabled={!hasRatingChange() || !adjustmentReason.trim() || savingOverride}
                      onClick={handleSaveOverrides}
                    >
                      {savingOverride ? 'Saving\u2026' : 'Save Overrides'}
                    </button>
                  </div>
                )}

                {/* History */}
                {historyData.length > 0 && (
                  <>
                    <h4 style={{ margin: '0.5rem 0', fontSize: '0.9rem', color: '#374151' }}>Evaluation History</h4>
                    <div className="table-wrapper">
                      <table>
                        <thead>
                          <tr>
                            <th>Evaluated At</th>
                            <th>Score</th>
                            <th>Classification</th>
                            <th>Override</th>
                          </tr>
                        </thead>
                        <tbody>
                          {historyData.map(h => (
                            <tr key={h._id}>
                              <td>{formatDate(h.evaluatedAt)}</td>
                              <td>{h.totalScore != null ? h.totalScore.toFixed(2) : '\u2014'}</td>
                              <td><ClassificationBadge label={h.classification || 'Not Yet Evaluated'} /></td>
                              <td>{h.isManualOverride ? 'Yes' : 'No'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Config Modal (admin only) */}
      {showConfig && editConfig && (
        <div className="modal-overlay" onClick={closeConfig}>
          <div className="modal" style={{ maxWidth: '600px', width: '95%' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Ranking Configuration</h3>
              <button className="btn-outline" onClick={closeConfig} style={{ padding: '0.25rem 0.5rem' }}>
                <CloseIcon sx={{ fontSize: 18 }} />
              </button>
            </div>

            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label style={{ fontWeight: 500, fontSize: '0.875rem' }}>Evaluation Period (Years)</label>
              <input
                type="number"
                min={1}
                style={{ marginLeft: '0.5rem', width: '60px' }}
                value={editConfig.evaluationPeriodYears}
                onChange={e => setEditConfig(prev => ({ ...prev, evaluationPeriodYears: parseInt(e.target.value, 10) || 1 }))}
              />
            </div>

            <h4 style={{ margin: '0.5rem 0', fontSize: '0.9rem' }}>Criteria Weights</h4>
            {editConfig.criteria.map((c, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
                <span style={{ flex: 1, fontSize: '0.875rem' }}>{c.name}</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  style={{ width: '64px' }}
                  value={Math.round((c.weight || 0) * 100)}
                  onChange={e => handleWeightChange(idx, e.target.value)}
                />
                <span style={{ fontSize: '0.875rem' }}>%</span>
              </div>
            ))}
            <div style={{ marginTop: '0.5rem', fontWeight: 600, fontSize: '0.875rem', color: configWeightValid ? '#16a34a' : '#dc2626' }}>
              Total: {(configWeightSum * 100).toFixed(1)}% {configWeightValid ? '\u2713' : '(must equal 100%)'}
            </div>

            {configSaveError && (
              <div style={{ color: '#dc2626', marginTop: '0.5rem', fontSize: '0.875rem', whiteSpace: 'pre-line' }}>
                {configSaveError}
              </div>
            )}

            <div style={{ marginTop: '1rem', display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button className="btn-outline" onClick={closeConfig}>Cancel</button>
              <button
                className="btn-primary"
                onClick={handleSaveConfig}
                disabled={!configWeightValid || configSaving}
              >
                {configSaving ? 'Saving\u2026' : 'Save Config'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
