import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined';
import MailOutlineIcon from '@mui/icons-material/MailOutline';
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined';
import CloseIcon from '@mui/icons-material/Close';
import './LoginPage.css';

const STATUS_COLORS = { Active: '#22c55e', Pending: '#f59e0b', Expired: '#ef4444' };

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [liveStats, setLiveStats] = useState({ partners: null, applicants: null, documents: null });
  const [showForgot, setShowForgot] = useState(false);

  const globeContainerRef = useRef(null);
  const globeInstanceRef  = useRef(null);

  useEffect(() => {
    // Use relative URL when VITE_API_URL is empty (Vercel) or fall back to it for local dev
    const base = import.meta.env.VITE_API_URL || '';
    fetch(`${base}/api/stats`)
      .then(r => r.json())
      .then(data => setLiveStats(data))
      .catch(() => {});
  }, []);

  // ── Globe init ──────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    const initGlobe = (w, h) => {
      import('globe.gl').then(mod => {
        const GlobeGL = mod.default;
        if (cancelled || !globeContainerRef.current) return;

        if (globeInstanceRef.current) {
          globeInstanceRef.current._destructor?.();
          globeInstanceRef.current = null;
        }
        globeContainerRef.current.innerHTML = '';

        const globe = GlobeGL()(globeContainerRef.current)
          .width(w).height(h)
          .backgroundColor('rgba(0,0,0,0)')
          .globeImageUrl('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg')
          .bumpImageUrl('https://unpkg.com/three-globe/example/img/earth-topology.png')
          .showAtmosphere(true)
          .atmosphereColor('#1d4ed8')
          .atmosphereAltitude(0.18)
          .labelsData([])
          .enablePointerInteraction(false);

        globe.controls().autoRotate = true;
        globe.controls().autoRotateSpeed = 0.8;
        globe.controls().enableZoom = false;
        globe.controls().enableRotate = false;

        globe.pointOfView({ lat: 16, lng: 121, altitude: 2.2 }, 0);

        globeInstanceRef.current = globe;
      });
    };

    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          ro.disconnect();
          initGlobe(Math.round(width), Math.round(height));
        }
      }
    });
    if (globeContainerRef.current) ro.observe(globeContainerRef.current);

    return () => {
      cancelled = true;
      ro.disconnect();
      if (globeInstanceRef.current) {
        globeInstanceRef.current._destructor?.();
        globeInstanceRef.current = null;
      }
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password, remember);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-root">
      {/* Left Panel */}
      <div className="login-left">
        {/* Globe background */}
        <div ref={globeContainerRef} className="login-globe-container" />
        {/* Gradient overlay so text stays readable */}
        <div className="login-globe-overlay" />

        <div className="login-left-top">
          <img src="/SMUnite_Login_Logo.png" alt="SMUnite Logo" className="brand-logo-img" />
          <p className="brand-tagline">Internationalization Hub · Saint Mary's University</p>
        </div>

        <div className="login-hero">
          <h2 className="hero-title">IO Management Portal</h2>
          <p className="hero-desc">
            Centralized workspace for managing Saint Mary's University's international partnerships, mobility records, and compliance activities.
          </p>
        </div>

        <div className="login-stats">
          <div className="login-stat-label">CONNECTED GLOBAL ECOSYSTEM</div>
          <div className="login-stats-row">
            <div className="login-stat">
              <div className="login-stat-value">
                {liveStats.partners !== null ? liveStats.partners : '—'}
              </div>
              <div className="login-stat-name">
                <HandshakeOutlinedIcon sx={{ fontSize: 16, color: 'rgba(255,255,255,0.6)' }} />
                PARTNER INSTITUTIONS
              </div>
            </div>
            <div className="login-stat-divider" />
            <div className="login-stat">
              <div className="login-stat-value">
                {liveStats.applicants !== null ? liveStats.applicants : '—'}
              </div>
              <div className="login-stat-name">
                <PeopleAltOutlinedIcon sx={{ fontSize: 16, color: 'rgba(255,255,255,0.6)' }} />
                PARTICIPANTS
              </div>
            </div>
            <div className="login-stat-divider" />
            <div className="login-stat">
              <div className="login-stat-value">
                {liveStats.documents !== null ? liveStats.documents : '—'}
              </div>
              <div className="login-stat-name">
                <FolderOpenOutlinedIcon sx={{ fontSize: 16, color: 'rgba(255,255,255,0.6)' }} />
                DOCUMENTS
              </div>
            </div>
          </div>
        </div>

        <div className="login-left-footer">
          <span>Office of Internationalization &amp; Linkages · Saint Mary's University</span>
          <span>v2.4.1</span>
        </div>
      </div>

      {/* Right Panel */}
      <div className="login-right">
        <div className="login-card">
          <div className="login-card-eyebrow">
            <span className="login-card-eyebrow-dot" />
            SMUnite Portal
          </div>
          <h1 className="login-title">Sign In</h1>
          <p className="login-subtitle">Enter your credentials to access the SMUnite portal.</p>

          {error && <div className="login-error">{error}</div>}

          <form onSubmit={handleSubmit} className="login-form">
            <div className="form-group">
              <label>University Email Address</label>
              <div className="input-wrap">
                <EmailOutlinedIcon sx={{ fontSize: 17, color: '#9ca3af' }} />
                <input
                  type="email"
                  placeholder="name@smu.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="form-group">
              <label>Security Password</label>
              <div className="input-wrap">
                <LockOutlinedIcon sx={{ fontSize: 17, color: '#9ca3af' }} />
                <input
                  type={showPass ? 'text' : 'password'}
                  placeholder="••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="toggle-pass"
                  onClick={() => setShowPass(!showPass)}
                  tabIndex={-1}
                >
                  {showPass
                    ? <VisibilityOffOutlinedIcon sx={{ fontSize: 18, color: '#9ca3af' }} />
                    : <VisibilityOutlinedIcon sx={{ fontSize: 18, color: '#9ca3af' }} />
                  }
                </button>
              </div>
            </div>

            <div className="login-options">
              <label className="remember-label">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                <span>Keep me signed in</span>
              </label>
              <a href="#" className="forgot-link" onClick={e => { e.preventDefault(); setShowForgot(true); }}>Forgot Password?</a>
            </div>

            <button type="submit" className="btn-signin" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign In to Dashboard'}
            </button>
          </form>
        </div>

        <div className="login-footer">
          <a href="#">Terms of Service</a>
          <span>•</span>
          <a href="#">Privacy Policy</a>
          <span>•</span>
          <span className="status-ok">&#9679; System Status: Operational</span>
        </div>
      </div>

      {/* ── Forgot Password Modal ── */}
      {showForgot && (
        <div className="forgot-overlay" onClick={() => setShowForgot(false)}>
          <div className="forgot-modal" onClick={e => e.stopPropagation()}>
            <div className="forgot-modal-header">
              <div>
                <div className="forgot-modal-title">Reset Password</div>
                <div className="forgot-modal-sub">Contact your system administrator</div>
              </div>
              <button className="forgot-modal-close" onClick={() => setShowForgot(false)}>
                <CloseIcon sx={{ fontSize: 18 }} />
              </button>
            </div>
            <div className="forgot-modal-body">
              <p className="forgot-modal-desc">
                Password resets are managed by the system administrator. Please reach out directly:
              </p>
              <div className="forgot-contact-list">
                <div className="forgot-contact-row">
                  <PersonOutlinedIcon sx={{ fontSize: 16, color: '#2563eb' }} />
                  <span>Vhince Gabrielle Pascua</span>
                </div>
                <div className="forgot-contact-row">
                  <PhoneOutlinedIcon sx={{ fontSize: 16, color: '#2563eb' }} />
                  <a href="tel:09628827346">09628827346</a>
                </div>
                <div className="forgot-contact-row">
                  <MailOutlineIcon sx={{ fontSize: 16, color: '#2563eb' }} />
                  <a href="mailto:hed-vgpascua@smu.edu.ph">hed-vgpascua@smu.edu.ph</a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
