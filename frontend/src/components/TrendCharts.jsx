import React from 'react';

export default function TrendCharts({ trends = [] }) {
  if (!trends || trends.length === 0) {
    return (
      <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center', padding: '2rem 0' }}>
        No recent trend data available.
      </div>
    );
  }

  const locationName = trends[0]?.location_name || 'Central Railway Underpass';

  // Calculate SVG dimensions and scale
  const maxWater = Math.max(...trends.map((t) => t.water_level_cm), 120);
  const maxRain = Math.max(...trends.map((t) => t.rainfall_mm_h), 40);

  const width = 460;
  const height = 150;
  const padding = 24;

  const getX = (idx) => padding + (idx / (trends.length - 1 || 1)) * (width - 2 * padding);
  const getYWater = (val) => height - padding - (val / maxWater) * (height - 2 * padding);
  const getYRain = (val) => height - padding - (val / maxRain) * (height - 2 * padding);

  const waterPoints = trends.map((t, idx) => `${getX(idx)},${getYWater(t.water_level_cm)}`).join(' ');
  const rainPoints = trends.map((t, idx) => `${getX(idx)},${getYRain(t.rainfall_mm_h)}`).join(' ');

  // Danger threshold line (110cm for Underpass)
  const dangerY = getYWater(110);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          Target: <strong>{locationName}</strong>
        </span>
        <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: '#38bdf8' }}>
            <span style={{ width: 10, height: 2, background: '#38bdf8', display: 'inline-block' }} /> Water Level (cm)
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: '#f59e0b' }}>
            <span style={{ width: 10, height: 2, background: '#f59e0b', display: 'inline-block' }} /> Rainfall (mm/h)
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: '#ef4444' }}>
            <span style={{ width: 10, height: 1, borderTop: '1px dashed #ef4444', display: 'inline-block' }} /> Danger Mark (110cm)
          </span>
        </div>
      </div>

      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '0.5rem' }}>
        <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
          {/* Danger threshold line */}
          <line
            x1={padding}
            y1={dangerY}
            x2={width - padding}
            y2={dangerY}
            stroke="#ef4444"
            strokeWidth="1"
            strokeDasharray="4 3"
          />

          {/* Water level polyline */}
          <polyline
            className="chart-draw-path"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.5"
            points={waterPoints}
          />

          {/* Rainfall polyline */}
          <polyline
            className="chart-draw-path"
            fill="none"
            stroke="#f59e0b"
            strokeWidth="2"
            strokeDasharray="2 2"
            points={rainPoints}
          />

          {/* Points & Labels */}
          {trends.map((t, idx) => {
            const cx = getX(idx);
            const cyW = getYWater(t.water_level_cm);
            return (
              <g key={idx}>
                <circle cx={cx} cy={cyW} r="3" fill="#38bdf8" />
                <text
                  x={cx}
                  y={height - 6}
                  fill="var(--text-muted)"
                  fontSize="8"
                  textAnchor="middle"
                  fontFamily="var(--font-mono)"
                >
                  {t.timestamp}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
