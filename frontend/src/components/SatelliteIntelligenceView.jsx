import React, { useState, useEffect } from 'react';
import { Satellite, Info, ScanLine, Crosshair, Pause, Play } from 'lucide-react';
import { api } from '../services/api';
import { useVisibilityPause } from '../hooks/useVisibilityPause';

const DEFAULT_MARKERS = [
  { id: 'mk-1', label: 'Bellandur Basin Spillway', xPct: 36, yPct: 48, anomaly: 'High SAR Backscatter', extent: '4.2 sq km' },
  { id: 'mk-2', label: 'Koramangala 4th Block Culvert', xPct: 62, yPct: 38, anomaly: 'Ponding Cluster', extent: '2.1 sq km' },
  { id: 'mk-3', label: 'Hebbal Valley Flyover Underpass', xPct: 48, yPct: 72, anomaly: 'Surface Runoff Accumulation', extent: '1.6 sq km' },
];

export default function SatelliteIntelligenceView({ locations = [] }) {
  const [scenes, setScenes] = useState([]);
  const [selectedScene, setSelectedScene] = useState(null);
  const [sliderPos, setSliderPos] = useState(50);
  const [scanActive, setScanActive] = useState(true);
  const [selectedMarker, setSelectedMarker] = useState(DEFAULT_MARKERS[0]);
  const [preImgError, setPreImgError] = useState(false);
  const [postImgError, setPostImgError] = useState(false);
  const [loading, setLoading] = useState(true);
  const { shouldAnimate } = useVisibilityPause();

  useEffect(() => {
    let active = true;
    const loadScenes = async () => {
      try {
        setLoading(true);
        const data = await api.getSatelliteScenes();
        if (active) {
          setScenes(data || []);
          if (data?.length > 0) setSelectedScene(data[0]);
          setLoading(false);
        }
      } catch (err) {
        console.error('Failed to load satellite scenes:', err);
        if (active) setLoading(false);
      }
    };
    loadScenes();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    setPreImgError(false);
    setPostImgError(false);
  }, [selectedScene?.id]);

  // Ground observation hotspots to real elevated/critical stations when available
  const observationMarkers = React.useMemo(() => {
    const elevated = (locations || []).filter(
      (l) => l.current_risk_level === 'CRITICAL' || l.current_risk_level === 'HIGH'
    );
    if (elevated.length === 0) return DEFAULT_MARKERS;
    return elevated.slice(0, 4).map((loc, idx) => ({
      id: `st-${loc.id}`,
      label: loc.name,
      xPct: 24 + ((idx * 19) % 58),
      yPct: 28 + ((idx * 23) % 52),
      anomaly: `${loc.current_risk_level} Telemetry Overlap (${Math.round(loc.current_risk_score || 0)}/100)`,
      extent: `${(loc.current_water_level_cm ?? 0).toFixed(0)} cm gauge reading`,
    }));
  }, [locations]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header Banner */}
      <div
        className="glass-panel"
        style={{
          border: '1px solid var(--glass-accent-border)',
          padding: '22px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--accent-text)', fontWeight: '800', fontSize: '1.2rem' }}>
            <Satellite size={22} />
            SATELLITE REMOTE SENSING & RADAR FLOOD DETECTION
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Multi-temporal Synthetic Aperture Radar (SAR) & optical water-extent mapping via Copernicus Sentinel.
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setScanActive((v) => !v)}
            className={scanActive ? 'glass-btn-primary' : 'glass-btn-secondary'}
            style={{ padding: '7px 12px', fontSize: '0.75rem' }}
          >
            {scanActive ? <Pause size={13} /> : <Play size={13} />}
            <span>{scanActive ? 'Pause Orbital Sweep' : 'Run Orbital Scan'}</span>
          </button>

          {scenes.length > 1 && (
            <select
              value={selectedScene?.id || ''}
              onChange={(e) => {
                const found = scenes.find((s) => String(s.id) === e.target.value);
                if (found) setSelectedScene(found);
              }}
              className="glass-input"
              style={{ width: 'auto', minWidth: '220px' }}
              aria-label="Select satellite scene"
            >
              {scenes.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.mission} ({sc.sensor_type})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Main Split-Screen Viewer & Metadata Panel */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
        {/* Interactive Before & After Imagery Comparison Slider */}
        <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-primary)' }}>
              Multi-Temporal Change Detection (Before vs. Post-Flood)
            </div>
            <span style={{ fontSize: '0.72rem', color: 'var(--accent-text)', background: 'var(--accent-soft)', padding: '2px 8px', borderRadius: '4px', border: '1px solid var(--accent-primary)', fontWeight: '700' }}>
              {selectedScene?.sensor_type || 'C-Band SAR'}
            </span>
          </div>

          {/* Image Slider Canvas + Orbital Scan Overlay */}
          <div style={{ position: 'relative', width: '100%', height: '360px', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--glass-accent-border)', background: 'radial-gradient(circle at 50% 50%, #0f2942 0%, #060b13 85%)' }}>
            {selectedScene?.post_event_url && !postImgError ? (
              <img
                src={selectedScene.post_event_url}
                alt="Post-Event Inundation"
                onError={() => setPostImgError(true)}
                style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background:
                    'repeating-linear-gradient(0deg, rgba(56,189,248,0.06) 0 1px, transparent 1px 28px), repeating-linear-gradient(90deg, rgba(56,189,248,0.06) 0 1px, transparent 1px 28px), radial-gradient(circle at 58% 52%, rgba(239,68,68,0.28), transparent 55%)',
                }}
              />
            )}

            <div style={{ position: 'absolute', top: 0, left: 0, width: `${sliderPos}%`, height: '100%', overflow: 'hidden', borderRight: '2px solid var(--accent-primary)' }}>
              {selectedScene?.pre_event_url && !preImgError ? (
                <img
                  src={selectedScene.pre_event_url}
                  alt="Pre-Event Baseline"
                  onError={() => setPreImgError(true)}
                  style={{ width: '100%', minWidth: '600px', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    background:
                      'repeating-linear-gradient(0deg, rgba(34,211,238,0.08) 0 1px, transparent 1px 28px), repeating-linear-gradient(90deg, rgba(34,211,238,0.08) 0 1px, transparent 1px 28px), radial-gradient(circle at 40% 45%, rgba(16,185,129,0.22), transparent 55%)',
                  }}
                />
              )}
              <div style={{ position: 'absolute', top: '12px', left: '12px', background: 'rgba(6, 11, 19, 0.85)', color: '#ffffff', fontSize: '0.72rem', padding: '4px 8px', borderRadius: '4px', fontWeight: '700' }}>
                PRE-EVENT BASELINE
              </div>
            </div>

            <div style={{ position: 'absolute', top: '12px', right: '12px', background: 'rgba(220, 38, 38, 0.88)', color: '#ffffff', fontSize: '0.72rem', padding: '4px 8px', borderRadius: '4px', fontWeight: '700' }}>
              SATELLITE FLOOD EXTENT
            </div>

            {/* Simulated Orbital Scan Sweep Beam */}
            {scanActive && shouldAnimate && <div className="orbital-scan-beam" />}

            {/* Interactive Observation Hotspot Markers */}
            {observationMarkers.map((mk) => {
              const active = selectedMarker?.id === mk.id;
              return (
                <button
                  key={mk.id}
                  type="button"
                  onClick={() => setSelectedMarker(mk)}
                  title={`${mk.label} — ${mk.anomaly}`}
                  style={{
                    position: 'absolute',
                    left: `${mk.xPct}%`,
                    top: `${mk.yPct}%`,
                    transform: 'translate(-50%, -50%)',
                    width: active ? '26px' : '20px',
                    height: active ? '26px' : '20px',
                    borderRadius: '50%',
                    background: active ? 'rgba(239, 68, 68, 0.92)' : 'rgba(14, 165, 233, 0.88)',
                    border: '2px solid #ffffff',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    boxShadow: active ? '0 0 14px rgba(239,68,68,0.8)' : '0 0 10px rgba(56,189,248,0.6)',
                    zIndex: 4,
                  }}
                >
                  <Crosshair size={11} />
                </button>
              );
            })}

            <div
              style={{
                position: 'absolute',
                bottom: '10px',
                left: '12px',
                background: 'rgba(6, 11, 19, 0.88)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                color: '#cbd5e1',
                fontSize: '0.66rem',
                fontWeight: '700',
                padding: '4px 9px',
                borderRadius: '6px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <ScanLine size={11} style={{ color: '#38bdf8' }} />
              <span>SIMULATED SCAN OVERLAY · Click markers to inspect observation</span>
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '6px' }}>
              <span>← Slide to reveal Pre-Event Baseline</span>
              <span className="tabular-nums">{Math.round(sliderPos)}% Split</span>
              <span>Slide to reveal Post-Event Extent →</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={sliderPos}
              onChange={(e) => setSliderPos(parseFloat(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
            />
          </div>
        </div>

        {/* Scene Metadata & Selected Observation Inspector */}
        <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
          <div>
            <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Info size={18} style={{ color: 'var(--accent-text)' }} /> Satellite Telemetry & Verification Metadata
            </div>

            {loading && !selectedScene ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>Loading satellite scenes...</div>
            ) : selectedScene && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="glass-card" style={{ padding: '12px' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '700' }}>CONSTELLATION & INSTRUMENT</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--accent-text)', marginTop: '2px' }}>
                    {selectedScene.mission} ({selectedScene.sensor_type})
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div className="glass-card" style={{ padding: '12px' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '700' }}>ACQUISITION TIMESTAMP</div>
                    <div style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-primary)', marginTop: '2px' }}>
                      {new Date(selectedScene.acquisition_date).toUTCString()}
                    </div>
                  </div>

                  <div className="glass-card" style={{ padding: '12px' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '700' }}>ESTIMATED WATER EXTENT</div>
                    <div className="tabular-nums" style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--risk-critical)', marginTop: '2px' }}>
                      {selectedScene.flood_extent_sqkm} sq km
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div className="glass-card" style={{ padding: '12px' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '700' }}>DETECTION CONFIDENCE</div>
                    <div className="tabular-nums" style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--risk-low)', marginTop: '2px' }}>
                      {selectedScene.confidence_pct}%
                    </div>
                  </div>

                  <div className="glass-card" style={{ padding: '12px' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '700' }}>ALL-WEATHER PENETRATION</div>
                    <div style={{ fontSize: '0.85rem', fontWeight: '700', color: selectedScene.sensor_type.includes('SAR') ? 'var(--accent-text)' : 'var(--risk-moderate)', marginTop: '2px' }}>
                      {selectedScene.sensor_type.includes('SAR') ? 'Active (Cloud Immune)' : 'Optical Degraded'}
                    </div>
                  </div>
                </div>

                {selectedMarker && (
                  <div className="glass-card fade-slide-enter" style={{ padding: '12px', borderLeft: '4px solid var(--accent-primary)' }}>
                    <div style={{ fontSize: '0.68rem', fontWeight: '800', color: 'var(--accent-text)', textTransform: 'uppercase' }}>
                      Inspected Observation Point
                    </div>
                    <div style={{ fontSize: '0.86rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '2px' }}>
                      {selectedMarker.label}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                      {selectedMarker.anomaly} • {selectedMarker.extent}
                    </div>
                  </div>
                )}

                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  <strong>Data Provider:</strong> {selectedScene.provider_info}
                </div>
              </div>
            )}
          </div>

          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontStyle: 'italic', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
            * Scene metadata reflects Copernicus/Sentinel archival acquisition windows; radar scan beam is a visual sweep overlay.
          </div>
        </div>
      </div>
    </div>
  );
}

