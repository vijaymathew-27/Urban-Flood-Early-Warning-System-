import React, { useState } from 'react';
import { X, MapPin, Droplets, CloudRain, ArrowUpRight, ArrowDownRight, Play, ScanSearch } from 'lucide-react';
import RiskFingerprintModal from './RiskFingerprintModal';

export default function StationDetailModal({ location, isOpen, onClose, onTriggerCloudburst, canSimulate = false }) {
  const [injecting, setInjecting] = useState(false);
  const [fingerprintOpen, setFingerprintOpen] = useState(false);

  if (!isOpen || !location) return null;

  const waterLevel = location.current_water_level_cm || 0;
  const warningLevel = location.warning_water_level_cm || 80;
  const dangerLevel = location.danger_water_level_cm || 100;
  const rateOfRise = location.current_rate_of_rise_cm_h || 0;
  const rainfall = location.current_rainfall_rate_mm_h || 0;
  const riskScore =
    location.current_risk_score !== undefined && location.current_risk_score !== null
      ? location.current_risk_score
      : location.latest_risk_score !== undefined
      ? location.latest_risk_score
      : 15;
  const riskLevel = location.current_risk_level || location.latest_risk_level || 'LOW';

  // Compute gauge percentage based on danger mark (up to 125% of danger)
  const maxScale = Math.max(dangerLevel * 1.25, 120);
  const fillPct = Math.min(100, Math.max(4, (waterLevel / maxScale) * 100));
  const warningPct = (warningLevel / maxScale) * 100;
  const dangerPct = (dangerLevel / maxScale) * 100;

  const handleSimulateHere = async () => {
    setInjecting(true);
    try {
      if (onTriggerCloudburst) {
        await onTriggerCloudburst(location.id);
      }
    } finally {
      setInjecting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <MapPin size={18} style={{ color: 'var(--color-primary-light)' }} />
            <span>Station Hydrology & Threat Analysis</span>
          </div>
          <button className="btn-secondary" onClick={onClose} style={{ padding: '0.2rem' }}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Station Title & Badge */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem', gap: '10px', flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 0.2rem 0' }}>
                {location.name}
              </h2>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Zone Code: <strong>{location.zone_code}</strong> • Elevation: <strong>{location.elevation_m}m</strong> • Vulnerability: <strong>{location.vulnerability_index}/10</strong>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span className={`badge-risk ${riskLevel}`} style={{ fontSize: '0.85rem', padding: '0.3rem 0.75rem' }}>
                {riskLevel} RISK ({Math.round(riskScore)}/100)
              </span>
              <button
                type="button"
                className="glass-btn-primary"
                style={{ padding: '0.35rem 0.75rem', fontSize: '0.74rem' }}
                onClick={() => setFingerprintOpen(true)}
              >
                <ScanSearch size={13} />
                Explain Risk
              </button>
            </div>
          </div>

          {location.description && (
            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', background: 'var(--glass-bg-subtle)', border: '1px solid var(--border-subtle)', padding: '0.6rem 0.8rem', borderRadius: '6px', margin: '0 0 1rem 0' }}>
              {location.description}
            </p>
          )}

          {/* Real-time Water Level Gauge */}
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '8px', padding: '1rem', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Droplets size={16} style={{ color: 'var(--color-primary-light)' }} />
                <span style={{ fontWeight: '600', fontSize: '0.85rem', color: 'var(--text-primary)' }}>Water Level vs Safety Thresholds</span>
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: '700', color: waterLevel >= dangerLevel ? 'var(--risk-critical)' : 'var(--text-primary)' }}>
                {waterLevel.toFixed(1)} cm
              </div>
            </div>

            {/* Gauge Bar */}
            <div style={{ position: 'relative', height: '18px', background: 'var(--bg-app)', borderRadius: '9px', overflow: 'hidden', margin: '0.85rem 0' }}>
              <div
                style={{
                  height: '100%',
                  width: `${fillPct}%`,
                  background: waterLevel >= dangerLevel ? 'var(--risk-critical)' : waterLevel >= warningLevel ? 'var(--risk-high)' : 'var(--risk-low)',
                  borderRadius: '9px',
                  transition: 'width 0.6s ease',
                }}
              />
              {/* Warning Line Marker */}
              <div
                style={{
                  position: 'absolute',
                  left: `${warningPct}%`,
                  top: 0,
                  bottom: 0,
                  width: '2px',
                  background: '#f59e0b',
                  zIndex: 2,
                }}
                title={`Warning Mark: ${warningLevel} cm`}
              />
              {/* Danger Line Marker */}
              <div
                style={{
                  position: 'absolute',
                  left: `${dangerPct}%`,
                  top: 0,
                  bottom: 0,
                  width: '2px',
                  background: '#ef4444',
                  zIndex: 2,
                }}
                title={`Strict Danger Mark: ${dangerLevel} cm`}
              />
            </div>

            {/* Gauge Legend */}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              <span>0 cm (Nominal)</span>
              <span style={{ color: '#f59e0b' }}>Warning: {warningLevel} cm</span>
              <span style={{ color: '#ef4444' }}>Danger: {dangerLevel} cm</span>
            </div>
          </div>

          {/* Telemetry Metrics Row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.75rem', marginBottom: '0.85rem' }}>
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '0.75rem' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Rainfall Intensity</div>
              <div style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                {rainfall.toFixed(1)} <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>mm/h</span>
              </div>
            </div>

            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '0.75rem' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Weather Condition</div>
              <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#38bdf8', marginTop: '0.2rem' }}>
                {location.current_weather_condition || 'Clear'}
                {location.current_temperature_c !== null && location.current_temperature_c !== undefined && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: '0.3rem' }}>
                    ({location.current_temperature_c.toFixed(0)}°C)
                  </span>
                )}
              </div>
            </div>

            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '0.75rem' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Rate of Rise</div>
              <div style={{ fontSize: '1.1rem', fontWeight: '700', color: rateOfRise > 0 ? '#f87171' : '#34d399', display: 'flex', alignItems: 'center', gap: '0.2rem', marginTop: '0.2rem' }}>
                {rateOfRise > 0 ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
                {rateOfRise > 0 ? `+${rateOfRise.toFixed(1)}` : rateOfRise.toFixed(1)} <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>cm/h</span>
              </div>
            </div>

            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '0.75rem' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Drainage Index</div>
              <div style={{ fontSize: '1.1rem', fontWeight: '700', color: '#38bdf8', marginTop: '0.2rem' }}>
                {location.drainage_capacity_score || 5.0} <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>/ 10</span>
              </div>
            </div>
          </div>

          {/* Meteorological Data Source & Freshness */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--glass-bg-subtle)', border: '1px solid var(--border-subtle)', padding: '0.45rem 0.75rem', borderRadius: '6px', marginBottom: '1.25rem', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span>Weather Telemetry:</span>
              <strong style={{ color: location.weather_status?.includes('LIVE') ? 'var(--risk-low)' : location.weather_status?.includes('STALE') ? 'var(--risk-high)' : 'var(--risk-moderate)' }}>
                {location.weather_status || 'DEMO DATA'}
              </strong>
            </div>
            {location.weather_last_updated && (
              <span>Last Reported: {new Date(location.weather_last_updated).toLocaleTimeString()}</span>
            )}
          </div>

          {/* Quick Simulation Inject on this station (Admin only) */}
          {canSimulate && onTriggerCloudburst && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--accent-soft)', border: '1px solid var(--glass-accent-border)', padding: '0.75rem 1rem', borderRadius: '6px', gap: '0.75rem', flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-primary)' }}>Test Station Under Severe Cloudburst</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Injects +32 cm/h surge and breaches danger mark on this specific station</div>
              </div>
              <button
                className="btn-primary"
                disabled={injecting}
                onClick={handleSimulateHere}
                style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
              >
                <Play size={13} />
                <span>{injecting ? 'Injecting...' : 'Simulate Crisis Here'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      <RiskFingerprintModal
        isOpen={fingerprintOpen}
        onClose={() => setFingerprintOpen(false)}
        location={location}
      />
    </div>
  );
}

