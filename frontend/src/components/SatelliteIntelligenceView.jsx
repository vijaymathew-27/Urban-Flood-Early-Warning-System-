import React, { useState, useEffect } from 'react';
import { Satellite, Info } from 'lucide-react';
import { api } from '../services/api';

export default function SatelliteIntelligenceView() {
  const [scenes, setScenes] = useState([]);
  const [selectedScene, setSelectedScene] = useState(null);
  const [sliderPos, setSliderPos] = useState(50);
  const [loading, setLoading] = useState(true);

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

          {/* Image Slider Canvas */}
          <div style={{ position: 'relative', width: '100%', height: '360px', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--glass-accent-border)', background: '#0f172a' }}>
            {selectedScene?.post_event_url && (
              <img
                src={selectedScene.post_event_url}
                alt="Post-Event Inundation"
                style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover' }}
              />
            )}

            <div style={{ position: 'absolute', top: 0, left: 0, width: `${sliderPos}%`, height: '100%', overflow: 'hidden', borderRight: '2px solid var(--accent-primary)' }}>
              {selectedScene?.pre_event_url && (
                <img
                  src={selectedScene.pre_event_url}
                  alt="Pre-Event Baseline"
                  style={{ width: '100%', minWidth: '600px', height: '100%', objectFit: 'cover' }}
                />
              )}
              <div style={{ position: 'absolute', top: '12px', left: '12px', background: 'rgba(6, 11, 19, 0.85)', color: '#ffffff', fontSize: '0.72rem', padding: '4px 8px', borderRadius: '4px', fontWeight: '700' }}>
                PRE-EVENT BASELINE
              </div>
            </div>

            <div style={{ position: 'absolute', top: '12px', right: '12px', background: 'rgba(220, 38, 38, 0.88)', color: '#ffffff', fontSize: '0.72rem', padding: '4px 8px', borderRadius: '4px', fontWeight: '700' }}>
              SATELLITE FLOOD EXTENT
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '6px' }}>
              <span>← Slide to reveal Pre-Event Baseline</span>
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

        {/* Scene Metadata & Orbit Information */}
        <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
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
                    <div style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--text-primary)', marginTop: '2px' }}>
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

                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  <strong>Data Provider:</strong> {selectedScene.provider_info}
                </div>
              </div>
            )}
          </div>

          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontStyle: 'italic', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px', marginTop: '14px' }}>
            * Satellite observations represent surface backscatter analysis at the exact acquisition timestamp.
          </div>
        </div>
      </div>
    </div>
  );
}
