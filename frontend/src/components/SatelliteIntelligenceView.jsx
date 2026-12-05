import React, { useState, useEffect } from 'react';
import {
  Satellite,
  Layers,
  Calendar,
  ShieldCheck,
  Eye,
  Sliders,
  ExternalLink,
  AlertTriangle,
  Info,
  Maximize2
} from 'lucide-react';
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
      <div style={{ background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(6, 11, 19, 0.98))', border: '1px solid rgba(0, 245, 255, 0.3)', borderRadius: '16px', padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#00f5ff', fontWeight: '800', fontSize: '1.25rem' }}>
            <Satellite size={22} />
            SATELLITE REMOTE SENSING & RADAR FLOOD DETECTION
          </div>
          <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: '4px' }}>
            Multi-temporal Synthetic Aperture Radar (SAR) & optical water-extent mapping via Copernicus Sentinel.
          </div>
        </div>
      </div>

      {/* Main Split-Screen Viewer & Metadata Panel */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
        
        {/* Interactive Before & After Imagery Comparison Slider */}
        <div style={{ background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255, 255, 255, 0.12)', borderRadius: '16px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#fff' }}>
              Multi-Temporal Change Detection (Before vs. Post-Flood)
            </div>
            <span style={{ fontSize: '0.72rem', color: '#00f5ff', background: 'rgba(0, 245, 255, 0.1)', padding: '2px 8px', borderRadius: '4px', border: '1px solid #00f5ff' }}>
              {selectedScene?.sensor_type || 'C-Band SAR'}
            </span>
          </div>

          {/* Image Slider Canvas */}
          <div style={{ position: 'relative', width: '100%', height: '360px', borderRadius: '12px', overflow: 'hidden', border: '1px solid rgba(0, 245, 255, 0.25)' }}>
            {/* Post-event (Underneath) */}
            <img
              src={selectedScene?.post_event_url}
              alt="Post-Event Inundation"
              style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover' }}
            />

            {/* Pre-event (Clipped by slider) */}
            <div style={{ position: 'absolute', top: 0, left: 0, width: `${sliderPos}%`, height: '100%', overflow: 'hidden', borderRight: '2px solid #00f5ff' }}>
              <img
                src={selectedScene?.pre_event_url}
                alt="Pre-Event Baseline"
                style={{ width: '100%', minWidth: '600px', height: '100%', objectFit: 'cover' }}
              />
              <div style={{ position: 'absolute', top: '12px', left: '12px', background: 'rgba(6, 11, 19, 0.8)', color: '#fff', fontSize: '0.72rem', padding: '4px 8px', borderRadius: '4px', fontWeight: '700' }}>
                PRE-EVENT BASELINE
              </div>
            </div>

            <div style={{ position: 'absolute', top: '12px', right: '12px', background: 'rgba(239, 68, 68, 0.85)', color: '#fff', fontSize: '0.72rem', padding: '4px 8px', borderRadius: '4px', fontWeight: '700' }}>
              SATELLITE FLOOD EXTENT
            </div>
          </div>

          {/* Comparison Slider Bar */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '6px' }}>
              <span>← Slide to reveal Pre-Event Baseline</span>
              <span>Slide to reveal Post-Event Extent →</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={sliderPos}
              onChange={(e) => setSliderPos(parseFloat(e.target.value))}
              style={{ width: '100%', accentColor: '#00f5ff' }}
            />
          </div>
        </div>

        {/* Scene Metadata & Orbit Information */}
        <div style={{ background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255, 255, 255, 0.12)', borderRadius: '16px', padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#fff', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Info size={18} color="#00f5ff" /> Satellite Telemetry & Verification Metadata
            </div>

            {selectedScene && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ background: 'rgba(6, 11, 19, 0.65)', padding: '12px', borderRadius: '10px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                  <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>CONSTELLATION & INSTRUMENT</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: '800', color: '#00f5ff', marginTop: '2px' }}>
                    {selectedScene.mission} ({selectedScene.sensor_type})
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div style={{ background: 'rgba(6, 11, 19, 0.65)', padding: '12px', borderRadius: '10px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                    <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>ACQUISITION TIMESTAMP</div>
                    <div style={{ fontSize: '0.85rem', fontWeight: '700', color: '#fff', marginTop: '2px' }}>
                      {new Date(selectedScene.acquisition_date).toUTCString()}
                    </div>
                  </div>

                  <div style={{ background: 'rgba(6, 11, 19, 0.65)', padding: '12px', borderRadius: '10px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                    <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>ESTIMATED WATER EXTENT</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: '800', color: '#ef4444', marginTop: '2px' }}>
                      {selectedScene.flood_extent_sqkm} sq km
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div style={{ background: 'rgba(6, 11, 19, 0.65)', padding: '12px', borderRadius: '10px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                    <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>DETECTION CONFIDENCE</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: '800', color: '#22c55e', marginTop: '2px' }}>
                      {selectedScene.confidence_pct}%
                    </div>
                  </div>

                  <div style={{ background: 'rgba(6, 11, 19, 0.65)', padding: '12px', borderRadius: '10px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                    <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>ALL-WEATHER PENETRATION</div>
                    <div style={{ fontSize: '0.85rem', fontWeight: '700', color: selectedScene.sensor_type.includes('SAR') ? '#00f5ff' : '#eab308', marginTop: '2px' }}>
                      {selectedScene.sensor_type.includes('SAR') ? 'Active (Cloud Immune)' : 'Optical Degraded'}
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                  <strong>Data Provider:</strong> {selectedScene.provider_info}
                </div>
              </div>
            )}
          </div>

          <div style={{ fontSize: '0.7rem', color: '#64748b', fontStyle: 'italic', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '10px', marginTop: '14px' }}>
            * Satellite observations represent surface backscatter analysis at the exact acquisition timestamp.
          </div>
        </div>

      </div>

    </div>
  );
}
