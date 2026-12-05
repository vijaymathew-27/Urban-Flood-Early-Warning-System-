import React from 'react';
import { AlertCircle, CheckCircle } from 'lucide-react';

export default function ThreatList({ threats = [] }) {
  if (!threats || threats.length === 0) {
    return (
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '6px',
        padding: '1.5rem',
        textAlign: 'center',
        color: 'var(--text-muted)'
      }}>
        <CheckCircle size={24} style={{ color: 'var(--risk-low)', marginBottom: '0.4rem' }} />
        <div style={{ fontSize: '0.88rem', fontWeight: '500', color: 'var(--text-primary)' }}>No Active Threat Conditions</div>
        <div style={{ fontSize: '0.78rem' }}>Automated threat detector is monitoring all stations in normal status.</div>
      </div>
    );
  }

  return (
    <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
      {threats.map((t) => (
        <div key={t.id} className={`threat-item ${t.severity}`}>
          <div className="threat-item-header">
            <span className="threat-item-location">
              {t.location_name} <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>({t.zone_code})</span>
            </span>
            <span className={`badge-risk ${t.severity}`}>
              {t.severity}
            </span>
          </div>
          <div className="threat-item-reason">
            {t.trigger_reason}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.4rem', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            <span>Type: {t.threat_type}</span>
            <span>Peak Level: {t.peak_water_level_cm.toFixed(1)} cm</span>
          </div>
        </div>
      ))}
    </div>
  );
}
