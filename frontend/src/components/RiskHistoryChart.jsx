import React from 'react';

const LOCATION_COLORS = ['#38bdf8', '#f59e0b', '#a78bfa', '#34d399', '#f472b6', '#fb923c', '#facc15', '#94a3b8'];

function formatTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

export default function RiskHistoryChart({ history = [], highlightTimestamp = null }) {
  if (!history || history.length === 0) {
    return (
      <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center', padding: '2rem 0' }}>
        No historical risk data available for the selected filters yet. New assessments are recorded automatically every evaluation cycle.
      </div>
    );
  }

  // Oldest-first for left-to-right plotting
  const points = [...history].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  const width = 560;
  const height = 190;
  const padding = 30;

  const t0 = new Date(points[0].timestamp).getTime();
  const t1 = new Date(points[points.length - 1].timestamp).getTime();
  const span = Math.max(t1 - t0, 1);

  const getX = (iso) => padding + ((new Date(iso).getTime() - t0) / span) * (width - 2 * padding);
  const getY = (score) => height - padding - (Math.min(Math.max(score, 0), 100) / 100) * (height - 2 * padding);

  const highY = getY(60);
  const veryHighY = getY(80);

  const locationIds = [...new Set(points.map((p) => p.location_id))];
  const colorFor = (id) => LOCATION_COLORS[locationIds.indexOf(id) % LOCATION_COLORS.length];

  // Group points per location for polylines
  const series = locationIds.map((id) => ({
    id,
    name: points.find((p) => p.location_id === id)?.location_name || `Location ${id}`,
    color: colorFor(id),
    pts: points.filter((p) => p.location_id === id),
  }));

  const yTicks = [0, 25, 50, 60, 80, 100];
  const cursorX = highlightTimestamp ? getX(highlightTimestamp) : null;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          Risk Score Over Time <span style={{ color: 'var(--text-muted)' }}>(0–100)</span>
        </span>
        <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem', flexWrap: 'wrap' }}>
          {series.length <= 8 && series.map((s) => (
            <span key={s.id} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: s.color }}>
              <span style={{ width: 10, height: 2, background: s.color, display: 'inline-block' }} />
              {s.name}
            </span>
          ))}
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: '#f59e0b' }}>
            <span style={{ width: 12, height: 0, borderTop: '2px dashed #f59e0b', display: 'inline-block' }} /> High (60)
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: '#ef4444' }}>
            <span style={{ width: 12, height: 0, borderTop: '2px dashed #ef4444', display: 'inline-block' }} /> Very High (80)
          </span>
        </div>
      </div>

      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '0.5rem' }}>
        <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Risk score over time chart">
          {/* Grid + Y axis labels */}
          {yTicks.map((v) => (
            <g key={v}>
              <line
                x1={padding}
                y1={getY(v)}
                x2={width - padding}
                y2={getY(v)}
                stroke={v === 60 ? '#f59e0b' : v === 80 ? '#ef4444' : 'rgba(148, 163, 184, 0.15)'}
                strokeWidth={v === 60 || v === 80 ? 1.5 : 1}
                strokeDasharray={v === 60 || v === 80 ? '5 4' : undefined}
              />
              <text
                x={padding - 5}
                y={getY(v) + 3}
                fill={v === 60 ? '#f59e0b' : v === 80 ? '#ef4444' : 'var(--text-muted)'}
                fontSize="8"
                textAnchor="end"
                fontFamily="var(--font-mono)"
              >
                {v}
              </text>
            </g>
          ))}

          {/* Threshold labels */}
          <text x={width - padding - 2} y={highY - 4} fill="#f59e0b" fontSize="8" textAnchor="end" fontFamily="var(--font-mono)">
            HIGH ≥ 60
          </text>
          <text x={width - padding - 2} y={veryHighY - 4} fill="#ef4444" fontSize="8" textAnchor="end" fontFamily="var(--font-mono)">
            VERY HIGH ≥ 80
          </text>

          {/* Per-location polylines */}
          {series.map((s) => (
            <polyline
              key={s.id}
              className="chart-draw-path"
              fill="none"
              stroke={s.color}
              strokeWidth="2"
              points={s.pts.map((p) => `${getX(p.timestamp)},${getY(p.risk_score)}`).join(' ')}
            />
          ))}

          {/* Playback Scrubber Cursor Line */}
          {cursorX !== null && Number.isFinite(cursorX) && (
            <line
              x1={cursorX}
              y1={padding - 10}
              x2={cursorX}
              y2={height - padding + 4}
              stroke="var(--accent-primary)"
              strokeWidth="1.6"
              strokeDasharray="3 2"
            />
          )}

          {/* X axis time labels: first, middle, last */}
          {[points[0], points[Math.floor(points.length / 2)], points[points.length - 1]].map((p, i) => (
            <text
              key={i}
              x={getX(p.timestamp)}
              y={height - 8}
              fill="var(--text-muted)"
              fontSize="8"
              textAnchor="middle"
              fontFamily="var(--font-mono)"
            >
              {formatTime(p.timestamp)}
            </text>
          ))}

          {/* Data points */}
          {points.map((p) => {
            const isHighlighted = highlightTimestamp && p.timestamp === highlightTimestamp;
            return (
              <circle
                key={p.id}
                cx={getX(p.timestamp)}
                cy={getY(p.risk_score)}
                r={isHighlighted ? '4.8' : '2.5'}
                fill={colorFor(p.location_id)}
                stroke={isHighlighted ? '#ffffff' : 'none'}
                strokeWidth={isHighlighted ? '1.6' : '0'}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

