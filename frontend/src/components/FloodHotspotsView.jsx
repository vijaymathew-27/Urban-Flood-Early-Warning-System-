import React, { useState, useEffect } from 'react';
import { Flame, ArrowUpRight } from 'lucide-react';
import { api } from '../services/api';

export default function FloodHotspotsView({
  onSelectHotspot = () => {},
}) {
  const [hotspots, setHotspots] = useState([]);
  const [filterLevel, setFilterLevel] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadHotspots = async () => {
      try {
        setLoading(true);
        const res = await api.getRankedHotspots();
        if (active) {
          setHotspots(res?.hotspots || []);
          setLoading(false);
        }
      } catch (err) {
        console.error('Failed to load hotspots:', err);
        if (active) setLoading(false);
      }
    };
    loadHotspots();
    return () => { active = false; };
  }, []);

  const filtered = filterLevel
    ? hotspots.filter((h) => h.risk_level === filterLevel)
    : hotspots;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Banner */}
      <div
        className="glass-panel"
        style={{
          border: '1px solid rgba(249, 115, 22, 0.45)',
          padding: '22px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--risk-high)', fontWeight: '800', fontSize: '1.2rem' }}>
            <Flame size={22} />
            DYNAMIC FLOOD HOTSPOT INTELLIGENCE
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Prioritized real-time ranking of vulnerable urban nodes, culvert depressions, and spillway corridors.
          </div>
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {['', 'CRITICAL', 'HIGH', 'MODERATE'].map((lvl) => {
            const active = filterLevel === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => setFilterLevel(lvl)}
                style={{
                  background: active ? 'var(--risk-high)' : 'var(--glass-bg-subtle)',
                  color: active ? '#ffffff' : 'var(--text-secondary)',
                  border: `1px solid ${active ? 'var(--risk-high)' : 'var(--border-subtle)'}`,
                  borderRadius: '8px',
                  padding: '6px 14px',
                  fontSize: '0.74rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {lvl || 'ALL HOTSPOTS'}
              </button>
            );
          })}
        </div>
      </div>

      {loading && hotspots.length === 0 ? (
        <div className="glass-panel" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
          Calculating ranked urban flood hotspots...
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
          {filtered.map((item, idx) => (
            <div
              key={item.id}
              onClick={() => onSelectHotspot(item)}
              className="glass-panel"
              style={{
                padding: '18px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '14px',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--risk-high)', fontWeight: '800' }}>
                    RANK #{idx + 1} VULNERABILITY
                  </span>
                  <span
                    className={`badge-risk ${item.risk_level}`}
                    style={{ fontSize: '0.68rem' }}
                  >
                    {item.risk_level}
                  </span>
                </div>
                <div style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '6px' }}>
                  {item.location_name}
                </div>
                <div className="tabular-nums" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  Elevation: {item.elevation}m • Coords: {item.latitude.toFixed(3)}, {item.longitude.toFixed(3)}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="glass-card" style={{ padding: '10px' }}>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '700' }}>RISK SCORE</div>
                  <div className="tabular-nums" style={{ fontSize: '1.2rem', fontWeight: '800', color: item.risk_score > 75 ? 'var(--risk-critical)' : 'var(--risk-high)' }}>
                    {item.risk_score} / 100
                  </div>
                </div>
                <div className="glass-card" style={{ padding: '10px' }}>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '700' }}>WATER LEVEL</div>
                  <div className="tabular-nums" style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--accent-text)' }}>
                    {item.water_level_m} m
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  Trend: <strong style={{ color: item.trend === 'RISING' ? 'var(--risk-critical)' : 'var(--risk-low)' }}>{item.trend}</strong>
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: '700' }}>
                  Inspect on 3D Twin <ArrowUpRight size={14} />
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
