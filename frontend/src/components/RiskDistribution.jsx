import React from 'react';
import AnimatedCounter from './AnimatedCounter';

export default function RiskDistribution({ distribution = { LOW: 0, MODERATE: 0, HIGH: 0, CRITICAL: 0 } }) {
  const sum = Object.values(distribution).reduce((acc, v) => acc + v, 0);
  const total = sum || 1;

  const categories = [
    { key: 'LOW', label: 'Low Risk', count: distribution.LOW || 0, color: 'var(--risk-low)' },
    { key: 'MODERATE', label: 'Moderate', count: distribution.MODERATE || 0, color: 'var(--risk-moderate)' },
    { key: 'HIGH', label: 'High Risk', count: distribution.HIGH || 0, color: 'var(--risk-high)' },
    { key: 'CRITICAL', label: 'Critical Threat', count: distribution.CRITICAL || 0, color: 'var(--risk-critical)' },
  ];

  return (
    <div style={{ marginBottom: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
        <span>Station Risk Distribution</span>
        <span className="tabular-nums">{sum} Locations Monitored</span>
      </div>

      {/* Segmented bar */}
      <div style={{ height: '9px', width: '100%', background: 'var(--bg-card)', borderRadius: '5px', overflow: 'hidden', display: 'flex' }}>
        {categories.map((cat) => {
          const pct = (cat.count / total) * 100;
          if (pct === 0) return null;
          return (
            <div
              key={cat.key}
              style={{
                width: `${pct}%`,
                backgroundColor: cat.color,
                transition: 'width 0.55s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              title={`${cat.label}: ${cat.count}`}
            />
          );
        })}
      </div>

      {/* Key breakdown pills */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem', marginTop: '0.75rem' }}>
        {categories.map((cat) => (
          <div
            key={cat.key}
            className="interactive-card-lift"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '8px',
              padding: '0.45rem 0.6rem',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>
              {cat.label}
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.15rem', fontWeight: '800', color: cat.color }}>
              <AnimatedCounter value={cat.count} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

