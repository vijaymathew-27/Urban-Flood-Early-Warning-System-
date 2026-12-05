import React, { useState, useEffect } from 'react';
import {
  Flame,
  ShieldAlert,
  ArrowUpRight,
  TrendingUp,
  Droplets,
  CloudRain,
  Compass,
  Filter
} from 'lucide-react';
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
      <div style={{ background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(6, 11, 19, 0.98))', border: '1px solid rgba(249, 115, 22, 0.4)', borderRadius: '16px', padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#f97316', fontWeight: '800', fontSize: '1.25rem' }}>
            <Flame size={22} />
            DYNAMIC FLOOD HOTSPOT INTELLIGENCE
          </div>
          <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: '4px' }}>
            Prioritized real-time ranking of vulnerable urban nodes, culvert depressions, and spillway corridors.
          </div>
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', gap: '8px' }}>
          {['', 'CRITICAL', 'HIGH', 'MODERATE'].map((lvl) => (
            <button
              key={lvl}
              onClick={() => setFilterLevel(lvl)}
              style={{
                background: filterLevel === lvl ? '#f97316' : 'rgba(255, 255, 255, 0.06)',
                color: filterLevel === lvl ? '#060b13' : '#cbd5e1',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                borderRadius: '8px',
                padding: '6px 14px',
                fontSize: '0.74rem',
                fontWeight: '700',
                cursor: 'pointer',
              }}
            >
              {lvl || 'ALL HOTSPOTS'}
            </button>
          ))}
        </div>
      </div>

      {/* Hotspots Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
        {filtered.map((item, idx) => (
          <div
            key={item.id}
            onClick={() => onSelectHotspot(item)}
            style={{
              background: 'rgba(15, 23, 42, 0.85)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '14px',
              padding: '18px',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '14px',
              transition: 'all 0.2s ease',
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <span style={{ fontSize: '0.72rem', color: '#f97316', fontWeight: '800' }}>RANK #{idx + 1} VULNERABILITY</span>
                <span style={{
                  background: item.risk_level === 'CRITICAL' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(249, 115, 22, 0.15)',
                  border: `1px solid ${item.risk_level === 'CRITICAL' ? '#ef4444' : '#f97316'}`,
                  color: item.risk_level === 'CRITICAL' ? '#ef4444' : '#f97316',
                  padding: '2px 8px',
                  borderRadius: '4px',
                  fontSize: '0.68rem',
                  fontWeight: '700'
                }}>
                  {item.risk_level}
                </span>
              </div>
              <div style={{ fontSize: '1.05rem', fontWeight: '800', color: '#fff', marginTop: '6px' }}>
                {item.location_name}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                Elevation: {item.elevation}m • Coords: {item.latitude.toFixed(3)}, {item.longitude.toFixed(3)}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div style={{ background: 'rgba(6, 11, 19, 0.65)', padding: '10px', borderRadius: '8px' }}>
                <div style={{ fontSize: '0.65rem', color: '#94a3b8' }}>RISK SCORE</div>
                <div style={{ fontSize: '1.2rem', fontWeight: '800', color: item.risk_score > 75 ? '#ef4444' : '#f97316' }}>
                  {item.risk_score} / 100
                </div>
              </div>
              <div style={{ background: 'rgba(6, 11, 19, 0.65)', padding: '10px', borderRadius: '8px' }}>
                <div style={{ fontSize: '0.65rem', color: '#94a3b8' }}>WATER LEVEL</div>
                <div style={{ fontSize: '1.2rem', fontWeight: '800', color: '#00f5ff' }}>
                  {item.water_level_m} m
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '10px' }}>
              <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Trend: <strong style={{ color: item.trend === 'RISING' ? '#ef4444' : '#22c55e' }}>{item.trend}</strong></span>
              <span style={{ fontSize: '0.75rem', color: '#00f5ff', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: '700' }}>
                Inspect on Map <ArrowUpRight size={14} />
              </span>
            </div>
          </div>
        ))}
      </div>

    </div>
  );
}
