import React from 'react';
import { Sparkles } from 'lucide-react';

export default function LocationTable({ locations = [], onSelectLocation, onExplainRisk }) {
  return (
    <div className="table-container">
      <table className="data-table">
        <thead>
          <tr>
            <th>Location / Zone</th>
            <th>Water Level</th>
            <th>Warning / Danger Mark</th>
            <th>Rainfall Rate</th>
            <th>Vulnerability</th>
            <th>Risk Score</th>
            <th>Status</th>
            <th style={{ textAlign: 'right' }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {locations.map((loc) => {
            const riskLevel = loc.current_risk_level || 'LOW';
            const waterVal = loc.current_water_level_cm !== null ? `${loc.current_water_level_cm.toFixed(1)} cm` : '—';
            const rainVal = loc.current_rainfall_rate_mm_h !== null ? `${loc.current_rainfall_rate_mm_h.toFixed(1)} mm/h` : '—';
            const scoreVal = loc.current_risk_score !== null ? loc.current_risk_score.toFixed(1) : '—';

            const isExceeded = loc.current_water_level_cm >= loc.danger_water_level_cm;

            return (
              <tr key={loc.id} style={{ cursor: onSelectLocation ? 'pointer' : 'default' }} onClick={() => onSelectLocation && onSelectLocation(loc)}>
                <td>
                  <div style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{loc.name}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{loc.zone_code} • {loc.elevation_m}m elev</div>
                </td>
                <td style={{ fontFamily: 'var(--font-mono)', fontWeight: '600', color: isExceeded ? 'var(--risk-critical)' : 'inherit' }}>
                  {waterVal}
                </td>
                <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {loc.warning_water_level_cm}cm / {loc.danger_water_level_cm}cm
                </td>
                <td style={{ fontFamily: 'var(--font-mono)' }}>
                  <div>{rainVal}</div>
                  {loc.current_weather_condition && (
                    <div style={{ fontSize: '0.68rem', color: '#38bdf8', fontFamily: 'inherit' }}>
                      {loc.current_weather_condition}
                    </div>
                  )}
                </td>
                <td>
                  <span style={{ fontSize: '0.8rem', fontWeight: '500' }}>{loc.vulnerability_index}/10</span>
                </td>
                <td>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '700' }}>
                    {scoreVal}/100
                  </span>
                </td>
                <td>
                  <span className={`badge-risk ${riskLevel}`}>
                    {riskLevel}
                  </span>
                </td>
                <td style={{ textAlign: 'right' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    {onExplainRisk && (
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: '0.2rem 0.5rem', fontSize: '0.71rem', display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--accent-text)' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onExplainRisk(loc);
                        }}
                        title="Run Flood Risk Fingerprint & Explainable AI breakdown"
                      >
                        <Sparkles size={11} /> Explain
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '0.2rem 0.55rem', fontSize: '0.72rem' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onSelectLocation) onSelectLocation(loc);
                      }}
                    >
                      Deep Dive →
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
