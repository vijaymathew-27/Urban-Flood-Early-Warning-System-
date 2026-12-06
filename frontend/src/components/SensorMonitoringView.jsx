import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  CloudRain,
  Cpu,
  Droplets,
  Edit3,
  Gauge,
  GitCompare,
  Layers,
  MapPin,
  Minus,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '../services/api';

const CATEGORY_META = {
  all: { label: 'All Sensors', icon: Cpu },
  water_level: { label: 'Water Level', icon: Droplets, defaultUnit: 'cm' },
  rainfall: { label: 'Rainfall', icon: CloudRain, defaultUnit: 'mm/h' },
  water_flow: { label: 'Water Flow', icon: Activity, defaultUnit: 'm/s' },
  soil_moisture: { label: 'Soil Moisture', icon: Layers, defaultUnit: '%' },
  drainage: { label: 'Drainage & Blockage', icon: Wrench, defaultUnit: '%' },
};

const SERIES_COLORS = ['#22d3ee', '#f59e0b', '#a78bfa', '#34d399', '#fb7185', '#60a5fa'];

function statusColor(status) {
  switch (status) {
    case 'Critical':
      return {
        fg: 'var(--risk-critical)',
        bg: 'var(--risk-critical-bg)',
        border: 'rgba(239, 68, 68, 0.45)',
      };
    case 'Warning':
      return {
        fg: 'var(--risk-high)',
        bg: 'var(--risk-high-bg)',
        border: 'rgba(249, 115, 22, 0.45)',
      };
    case 'Offline':
      return {
        fg: 'var(--text-muted)',
        bg: 'var(--glass-bg-subtle)',
        border: 'var(--border-subtle)',
      };
    default:
      return {
        fg: 'var(--risk-low)',
        bg: 'var(--risk-low-bg)',
        border: 'rgba(34, 197, 94, 0.42)',
      };
  }
}

function formatShortTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatFullTimestamp(iso) {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Never';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function TrendIndicator({ trend, delta, unit }) {
  if (trend === 'Increasing') {
    return (
      <span
        className="tabular-nums"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          fontSize: '0.73rem',
          fontWeight: '700',
          color: 'var(--risk-high)',
        }}
      >
        <ArrowUpRight size={14} />
        Increasing {delta !== null ? `(+${delta} ${unit})` : ''}
      </span>
    );
  }
  if (trend === 'Decreasing') {
    return (
      <span
        className="tabular-nums"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          fontSize: '0.73rem',
          fontWeight: '700',
          color: 'var(--risk-low)',
        }}
      >
        <ArrowDownRight size={14} />
        Decreasing {delta !== null ? `(${delta} ${unit})` : ''}
      </span>
    );
  }
  return (
    <span
      className="tabular-nums"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        fontSize: '0.73rem',
        fontWeight: '700',
        color: 'var(--text-muted)',
      }}
    >
      <Minus size={14} />
      Stable
    </span>
  );
}

/**
 * 3D-styled SVG Cylindrical Gauge reflecting real sensor telemetry vs thresholds.
 * Displays an explicit OFFLINE hatched empty tank when telemetry is missing.
 */
function SensorCylinderGauge({ sensor }) {
  const isOffline = sensor.status === 'Offline' || sensor.currentValue === null || sensor.currentValue === undefined;
  const maxRef = Math.max(
    Number(sensor.criticalThreshold) * 1.25 || 100,
    Number(sensor.currentValue) * 1.1 || 100,
    10
  );
  const pct = isOffline ? 0 : Math.min(96, Math.max(6, (Number(sensor.currentValue) / maxRef) * 100));
  const warnPct = sensor.warningThreshold ? Math.min(95, (Number(sensor.warningThreshold) / maxRef) * 100) : null;
  const critPct = sensor.criticalThreshold ? Math.min(95, (Number(sensor.criticalThreshold) / maxRef) * 100) : null;

  const liquidColor =
    sensor.status === 'Critical'
      ? '#ef4444'
      : sensor.status === 'Warning'
      ? '#f97316'
      : 'var(--accent-primary)';

  const tankHeight = 68;
  const fillH = (pct / 100) * tankHeight;
  const liquidTopY = 14 + (tankHeight - fillH);
  const clipId = `cyl-clip-${String(sensor.sensorId || 's').replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <div style={{ width: '58px', flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
      <svg width="56" height="92" viewBox="0 0 56 92" aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            <rect x="8" y="12" width="40" height="70" rx="8" />
          </clipPath>
        </defs>

        {/* Glass Cylinder Body */}
        <rect
          x="8"
          y="12"
          width="40"
          height="70"
          rx="8"
          fill="rgba(148, 163, 184, 0.08)"
          stroke="var(--border-subtle)"
          strokeWidth="1.2"
        />

        {/* Water Column */}
        {!isOffline && (
          <g clipPath={`url(#${clipId})`}>
            <rect
              x="8"
              y={liquidTopY}
              width="40"
              height={fillH + 6}
              fill={liquidColor}
              fillOpacity="0.48"
              style={{ transition: 'y 0.55s cubic-bezier(0.22, 1, 0.36, 1), height 0.55s cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
            <path
              className="water-meniscus-anim"
              d={`M 4 ${liquidTopY} Q 14 ${liquidTopY - 3}, 24 ${liquidTopY} T 44 ${liquidTopY} T 64 ${liquidTopY} L 64 90 L 4 90 Z`}
              fill={liquidColor}
              fillOpacity="0.65"
            />
            <ellipse cx="28" cy={liquidTopY} rx="19.5" ry="3.2" fill={liquidColor} fillOpacity="0.88" />
          </g>
        )}

        {/* Threshold Tick Marks */}
        {warnPct !== null && (
          <line
            x1="8"
            x2="48"
            y1={14 + (tankHeight - (warnPct / 100) * tankHeight)}
            y2={14 + (tankHeight - (warnPct / 100) * tankHeight)}
            stroke="#f59e0b"
            strokeWidth="1.2"
            strokeDasharray="3 2"
          />
        )}
        {critPct !== null && (
          <line
            x1="8"
            x2="48"
            y1={14 + (tankHeight - (critPct / 100) * tankHeight)}
            y2={14 + (tankHeight - (critPct / 100) * tankHeight)}
            stroke="#ef4444"
            strokeWidth="1.3"
            strokeDasharray="3 2"
          />
        )}

        {/* Top & Bottom Rim Ellipses */}
        <ellipse cx="28" cy="12" rx="20" ry="4" fill="none" stroke="rgba(148,163,184,0.45)" strokeWidth="1.2" />
        <ellipse cx="28" cy="82" rx="20" ry="4" fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth="1.2" />
      </svg>
      <span className="tabular-nums" style={{ fontSize: '0.61rem', fontWeight: '700', color: 'var(--text-muted)' }}>
        {isOffline ? 'OFFLINE' : `${Math.round(pct)}% CAP`}
      </span>
    </div>
  );
}

/**
 * Interactive SVG Telemetry Network Topology showing live connection paths from field nodes to hub.
 */
function SensorNetworkTopology({ sensors = [], onInspectSensor }) {
  if (!sensors.length) return null;
  const shown = sensors.slice(0, 6);

  return (
    <div
      className="glass-card"
      style={{
        padding: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        border: '1px solid var(--glass-accent-border)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-primary)' }}>
          <Radio size={15} style={{ color: 'var(--accent-text)' }} />
          <span>TELEMETRY GATEWAY LINK TOPOLOGY</span>
        </div>
        <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
          Click any connected node to focus its time-series curve
        </span>
      </div>

      <svg viewBox="0 0 760 112" style={{ width: '100%', height: 'auto', display: 'block' }} aria-label="Telemetry connection pathways">
        {/* Central Gateway Hub */}
        <rect x="315" y="6" width="130" height="28" rx="8" fill="var(--accent-soft)" stroke="var(--accent-primary)" strokeWidth="1.4" />
        <text x="380" y="24" textAnchor="middle" fill="var(--accent-text)" fontSize="10.5" fontWeight="800" fontFamily="Inter, sans-serif">
          HYDRO TELEMETRY HUB
        </text>

        {shown.map((s, idx) => {
          const stepW = 720 / shown.length;
          const nodeX = 20 + stepW * idx + stepW / 2;
          const isOnline = s.status !== 'Offline';
          const col =
            s.status === 'Critical'
              ? '#ef4444'
              : s.status === 'Warning'
              ? '#f97316'
              : isOnline
              ? '#22d3ee'
              : '#64748b';
          const pathD = `M 380 34 C 380 56, ${nodeX} 48, ${nodeX} 72`;

          return (
            <g key={s.sensorId} style={{ cursor: 'pointer' }} onClick={() => onInspectSensor?.(s.sensorId)}>
              <path
                d={pathD}
                fill="none"
                stroke={col}
                strokeWidth={isOnline ? '2' : '1.2'}
                strokeOpacity={isOnline ? 0.78 : 0.35}
                className={isOnline ? 'telemetry-flow-line' : undefined}
                strokeDasharray={isOnline ? undefined : '3 5'}
              />
              <circle cx={nodeX} cy="72" r="4.2" fill={col} />
              <rect
                x={nodeX - 48}
                y="78"
                width="96"
                height="28"
                rx="6"
                fill="var(--bg-card)"
                stroke={col}
                strokeOpacity="0.6"
                strokeWidth="1"
              />
              <text x={nodeX} y="91" textAnchor="middle" fill="var(--text-primary)" fontSize="8.8" fontWeight="700" fontFamily="Inter, sans-serif">
                {s.sensorId}
              </text>
              <text x={nodeX} y="101" textAnchor="middle" fill={col} fontSize="8" fontWeight="800" fontFamily="JetBrains Mono, monospace">
                {s.currentValue !== null && s.currentValue !== undefined ? `${s.currentValue} ${s.unit}` : 'OFFLINE'}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Reusable interactive SVG time-series chart supporting:
 * - Single sensor curve with gradient fill + Warning & Critical threshold reference lines
 * - Multi-sensor compatible-unit overlay comparison
 * - Hover/touch vertical crosshair & precise floating tooltip
 */
function SensorLineChart({
  series = [],
  unit = '',
  warningThreshold = null,
  criticalThreshold = null,
  showThresholdLines = true,
  emptyMessage = 'No sensor readings recorded in this time window.',
}) {
  const svgRef = useRef(null);
  const [hoverInfo, setHoverInfo] = useState(null);

  const nonEmptySeries = useMemo(
    () => series.filter((s) => Array.isArray(s.points) && s.points.length > 0),
    [series]
  );

  const allPoints = useMemo(
    () => nonEmptySeries.flatMap((s) => s.points),
    [nonEmptySeries]
  );

  if (allPoints.length === 0) {
    return (
      <div
        className="glass-card"
        style={{
          padding: '44px 20px',
          textAlign: 'center',
          color: 'var(--text-muted)',
          fontSize: '0.84rem',
        }}
      >
        {emptyMessage}
      </div>
    );
  }

  const width = 760;
  const height = 270;
  const padLeft = 56;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const times = allPoints.map((p) => new Date(p.timestamp).getTime());
  const minT = Math.min(...times);
  const maxT = Math.max(...times);
  const timeSpan = Math.max(maxT - minT, 60_000);

  const rawValues = allPoints.map((p) => p.value);
  if (showThresholdLines && warningThreshold !== null) rawValues.push(warningThreshold);
  if (showThresholdLines && criticalThreshold !== null) rawValues.push(criticalThreshold);

  const rawMinV = Math.min(...rawValues, 0);
  const rawMaxV = Math.max(...rawValues, 1);
  const padRange = Math.max((rawMaxV - rawMinV) * 0.12, 1);
  const minV = Math.max(0, Math.floor((rawMinV - padRange * 0.25) * 10) / 10);
  const maxV = Math.ceil((rawMaxV + padRange) * 10) / 10;
  const valSpan = Math.max(maxV - minV, 0.5);

  const getX = (tsIso) => padLeft + ((new Date(tsIso).getTime() - minT) / timeSpan) * plotW;
  const getY = (val) => padTop + plotH - ((val - minV) / valSpan) * plotH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const val = minV + f * valSpan;
    return { val: Math.round(val * 10) / 10, y: getY(val) };
  });

  const xTickFractions = [0, 0.25, 0.5, 0.75, 1];
  const xTicks = xTickFractions.map((f) => {
    const ts = new Date(minT + f * timeSpan).toISOString();
    return { ts, x: padLeft + f * plotW, label: formatShortTime(ts) };
  });

  const handlePointerInteract = (clientX) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / Math.max(1, rect.width)) * width;
    const clampedX = Math.max(padLeft, Math.min(width - padRight, relX));
    const targetMs = minT + ((clampedX - padLeft) / plotW) * timeSpan;

    const closestItems = nonEmptySeries
      .map((s, idx) => {
        let best = s.points[0];
        let bestDiff = Math.abs(new Date(best.timestamp).getTime() - targetMs);
        for (const p of s.points) {
          const diff = Math.abs(new Date(p.timestamp).getTime() - targetMs);
          if (diff < bestDiff) {
            best = p;
            bestDiff = diff;
          }
        }
        return {
          name: s.name,
          sensorId: s.sensorId,
          color: s.color || SERIES_COLORS[idx % SERIES_COLORS.length],
          point: best,
          x: getX(best.timestamp),
          y: getY(best.value),
        };
      })
      .filter(Boolean);

    if (closestItems.length > 0) {
      setHoverInfo({
        x: closestItems[0].x,
        items: closestItems,
      });
    }
  };

  return (
    <div style={{ position: 'relative' }}>
      <div
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '12px',
          padding: '12px 10px 6px 10px',
          position: 'relative',
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', height: 'auto', display: 'block', touchAction: 'pan-y' }}
          role="img"
          aria-label={`Sensor telemetry chart in ${unit}`}
          onMouseMove={(e) => handlePointerInteract(e.clientX)}
          onTouchMove={(e) => {
            if (e.touches[0]) handlePointerInteract(e.touches[0].clientX);
          }}
          onMouseLeave={() => setHoverInfo(null)}
        >
          <defs>
            {nonEmptySeries.map((s, idx) => {
              const col = s.color || SERIES_COLORS[idx % SERIES_COLORS.length];
              return (
                <linearGradient key={s.sensorId} id={`grad-${s.sensorId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={col} stopOpacity="0.28" />
                  <stop offset="100%" stopColor={col} stopOpacity="0.01" />
                </linearGradient>
              );
            })}
          </defs>

          {/* Horizontal Grid + Y Axis Labels */}
          {yTicks.map((tk, idx) => (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={tk.y}
                x2={width - padRight}
                y2={tk.y}
                stroke="rgba(148, 163, 184, 0.14)"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={tk.y + 3.5}
                fill="var(--text-muted)"
                fontSize="10"
                textAnchor="end"
                fontFamily="var(--font-mono)"
              >
                {tk.val}
              </text>
            </g>
          ))}

          {/* Y-Axis Unit Label */}
          <text
            x={14}
            y={padTop + plotH / 2}
            fill="var(--text-secondary)"
            fontSize="10"
            fontWeight="700"
            textAnchor="middle"
            transform={`rotate(-90 14 ${padTop + plotH / 2})`}
          >
            {unit}
          </text>

          {/* X-Axis Timestamps */}
          {xTicks.map((tk, idx) => (
            <text
              key={idx}
              x={tk.x}
              y={height - 12}
              fill="var(--text-muted)"
              fontSize="10"
              textAnchor="middle"
              fontFamily="var(--font-mono)"
            >
              {tk.label}
            </text>
          ))}

          {/* Warning & Critical Threshold Reference Lines */}
          {showThresholdLines && warningThreshold !== null && warningThreshold >= minV && warningThreshold <= maxV && (
            <g>
              <line
                x1={padLeft}
                y1={getY(warningThreshold)}
                x2={width - padRight}
                y2={getY(warningThreshold)}
                stroke="#f59e0b"
                strokeWidth="1.4"
                strokeDasharray="6 4"
              />
              <text
                x={width - padRight - 4}
                y={getY(warningThreshold) - 5}
                fill="#f59e0b"
                fontSize="9.5"
                fontWeight="700"
                textAnchor="end"
                fontFamily="var(--font-mono)"
              >
                WARNING ({warningThreshold} {unit})
              </text>
            </g>
          )}

          {showThresholdLines && criticalThreshold !== null && criticalThreshold >= minV && criticalThreshold <= maxV && (
            <g>
              <line
                x1={padLeft}
                y1={getY(criticalThreshold)}
                x2={width - padRight}
                y2={getY(criticalThreshold)}
                stroke="#ef4444"
                strokeWidth="1.5"
                strokeDasharray="6 4"
              />
              <text
                x={width - padRight - 4}
                y={getY(criticalThreshold) - 5}
                fill="#ef4444"
                fontSize="9.5"
                fontWeight="700"
                textAnchor="end"
                fontFamily="var(--font-mono)"
              >
                CRITICAL ({criticalThreshold} {unit})
              </text>
            </g>
          )}

          {/* Series Area + Polylines */}
          {nonEmptySeries.map((s, idx) => {
            const col = s.color || SERIES_COLORS[idx % SERIES_COLORS.length];
            const ptsStr = s.points.map((p) => `${getX(p.timestamp)},${getY(p.value)}`).join(' ');
            const firstX = getX(s.points[0].timestamp);
            const lastX = getX(s.points[s.points.length - 1].timestamp);
            const areaPath = `M ${firstX},${padTop + plotH} L ${ptsStr.replace(/ /g, ' L ')} L ${lastX},${padTop + plotH} Z`;
            return (
              <g key={s.sensorId}>
                {nonEmptySeries.length === 1 && (
                  <path d={areaPath} fill={`url(#grad-${s.sensorId})`} />
                )}
                <polyline
                  className="chart-draw-path"
                  fill="none"
                  stroke={col}
                  strokeWidth="2.3"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={ptsStr}
                />
                {s.points.length <= 36 &&
                  s.points.map((p) => (
                    <circle key={p.id} cx={getX(p.timestamp)} cy={getY(p.value)} r="2.6" fill={col} />
                  ))}
              </g>
            );
          })}

          {/* Hover Vertical Crosshair + Active Point Markers */}
          {hoverInfo && (
            <g>
              <line
                x1={hoverInfo.x}
                y1={padTop}
                x2={hoverInfo.x}
                y2={padTop + plotH}
                stroke="var(--accent-primary)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              {hoverInfo.items.map((item) => (
                <circle
                  key={item.sensorId}
                  cx={item.x}
                  cy={item.y}
                  r="5"
                  fill={item.color}
                  stroke="#ffffff"
                  strokeWidth="1.8"
                />
              ))}
            </g>
          )}
        </svg>

        {/* Interactive Tooltip */}
        {hoverInfo && hoverInfo.items.length > 0 && (
          <div
            style={{
              position: 'absolute',
              top: '14px',
              left: hoverInfo.x > width * 0.56 ? '18px' : undefined,
              right: hoverInfo.x <= width * 0.56 ? '18px' : undefined,
              background: 'var(--glass-bg-strong)',
              border: '1px solid var(--glass-accent-border)',
              borderRadius: '10px',
              padding: '9px 12px',
              boxShadow: 'var(--glass-shadow)',
              pointerEvents: 'none',
              zIndex: 10,
              minWidth: '185px',
            }}
          >
            <div
              className="tabular-nums"
              style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: '5px' }}
            >
              {formatFullTimestamp(hoverInfo.items[0].point.timestamp)}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {hoverInfo.items.map((item) => (
                <div
                  key={item.sensorId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    fontSize: '0.75rem',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: item.color }} />
                    {item.name}
                  </span>
                  <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {item.point.value} {unit}
                  </strong>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SensorMonitoringView({
  locations: fallbackLocations = [],
  allowManagement = true,
}) {
  const [dataMode, setDataMode] = useState('demo'); // Explicit switch: 'live' | 'demo'
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState(null);

  // Graph & comparison state
  const [chartMode, setChartMode] = useState('single'); // 'single' | 'compare'
  const [selectedSensorId, setSelectedSensorId] = useState('');
  const [compareIds, setCompareIds] = useState([]);
  const [timeRange, setTimeRange] = useState('24h'); // '1h' | '6h' | '24h' | '7d' | 'custom'
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [historyData, setHistoryData] = useState(null);
  const [compareData, setCompareData] = useState(null);
  const [chartLoading, setChartLoading] = useState(false);

  // Sensor management modals
  const [formModal, setFormModal] = useState({ open: false, editing: null });
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [ingestModal, setIngestModal] = useState(null);

  const chartSectionRef = useRef(null);

  const sensors = overview?.sensors || [];
  const summary = overview?.summary || {
    totalSensors: 0,
    activeSensors: 0,
    offlineSensors: 0,
    abnormalSensors: 0,
    warningSensors: 0,
    criticalSensors: 0,
    latestUpdateTimestamp: null,
    overallStatus: 'Awaiting Live Telemetry',
  };
  const alerts = overview?.alerts || [];
  const availableLocations = overview?.locations?.length ? overview.locations : fallbackLocations;

  const visibleSensors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sensors.filter((s) => {
      if (categoryFilter !== 'all' && s.sensorType !== categoryFilter) return false;
      if (locationFilter && String(s.locationId) !== String(locationFilter)) return false;
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !s.sensorId.toLowerCase().includes(q) &&
        !s.locationName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [sensors, categoryFilter, locationFilter, searchQuery]);

  const fetchOverview = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await api.getSensorOverview({ mode: dataMode });
        setOverview(res);
        setSelectedSensorId((prev) => {
          const list = res?.sensors || [];
          if (list.length === 0) return '';
          if (prev && list.some((s) => s.sensorId === prev)) return prev;
          return list[0].sensorId;
        });
        setCompareIds((prev) => {
          const list = res?.sensors || [];
          const valid = prev.filter((id) => list.some((s) => s.sensorId === id));
          if (valid.length >= 2) return valid;
          return list.slice(0, Math.min(3, list.length)).map((s) => s.sensorId);
        });
      } catch (err) {
        setNotice({ type: 'error', text: err.message || 'Failed to load sensor telemetry.' });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [dataMode]
  );

  useEffect(() => {
    setLoading(true);
    fetchOverview(false);
  }, [fetchOverview]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchOverview(true);
      }
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, fetchOverview]);

  // Fetch single sensor history OR multi-sensor comparison
  const fetchChartData = useCallback(async () => {
    if (chartMode === 'single') {
      if (!selectedSensorId) {
        setHistoryData(null);
        return;
      }
      setChartLoading(true);
      try {
        const res = await api.getSensorHistory(selectedSensorId, {
          mode: dataMode,
          range: timeRange,
          from: timeRange === 'custom' ? customFrom : '',
          to: timeRange === 'custom' ? customTo : '',
        });
        setHistoryData(res);
      } catch {
        setHistoryData(null);
      } finally {
        setChartLoading(false);
      }
    } else {
      if (compareIds.length === 0) {
        setCompareData(null);
        return;
      }
      setChartLoading(true);
      try {
        const res = await api.compareSensors(compareIds, {
          mode: dataMode,
          range: timeRange,
          from: timeRange === 'custom' ? customFrom : '',
          to: timeRange === 'custom' ? customTo : '',
        });
        setCompareData(res);
      } catch {
        setCompareData(null);
      } finally {
        setChartLoading(false);
      }
    }
  }, [chartMode, selectedSensorId, compareIds, dataMode, timeRange, customFrom, customTo]);

  useEffect(() => {
    fetchChartData();
  }, [fetchChartData, overview]);

  const handleInspectSensor = (sensorId) => {
    setSelectedSensorId(sensorId);
    setChartMode('single');
    chartSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleToggleCompare = (sensorId) => {
    setCompareIds((prev) =>
      prev.includes(sensorId)
        ? prev.filter((id) => id !== sensorId)
        : prev.length < 6
        ? [...prev, sensorId]
        : prev
    );
  };

  const handleSaveSensor = async (payload, isEdit) => {
    try {
      if (isEdit) {
        await api.updateSensor(payload.sensorId, { ...payload, mode: dataMode });
        setNotice({ type: 'success', text: `Updated sensor ${payload.sensorId}.` });
      } else {
        await api.registerSensor({ ...payload, mode: dataMode });
        setNotice({ type: 'success', text: `Registered new sensor ${payload.sensorId}.` });
      }
      setFormModal({ open: false, editing: null });
      await fetchOverview(false);
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Unable to save sensor.' });
    }
  };

  const handleDeleteOrDeactivate = async (sensor, soft) => {
    try {
      await api.deleteSensor(sensor.sensorId, { mode: dataMode, soft });
      setNotice({
        type: 'success',
        text: soft
          ? `Sensor ${sensor.sensorId} deactivated.`
          : `Sensor ${sensor.sensorId} removed permanently.`,
      });
      setDeleteConfirm(null);
      await fetchOverview(false);
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Operation failed.' });
    }
  };

  const handlePushLivePacket = async (payload) => {
    try {
      await api.ingestLiveSensorReading(payload);
      setNotice({
        type: 'success',
        text: `Ingested live hardware packet for ${payload.sensorId}: ${payload.value} ${payload.unit || ''}.`,
      });
      setIngestModal(null);
      await fetchOverview(false);
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Ingestion failed.' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Control Bar & Strict Data Source Isolation Toggle */}
      <section
        className="glass-panel"
        style={{
          padding: '18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '11px',
                background: 'var(--accent-soft)',
                border: '1px solid var(--accent-primary)',
                color: 'var(--accent-text)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Radio size={20} />
            </div>
            <div>
              <h1 style={{ fontSize: '1.1rem', fontWeight: '900', color: 'var(--text-primary)' }}>
                SENSOR DATA MONITORING
              </h1>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Multi-parameter urban hydrology telemetry: water depth, precipitation, flow velocity, soil saturation & drainage occlusion.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {/* Data Source Mode Switch */}
            <div
              role="group"
              aria-label="Sensor data source mode"
              style={{
                display: 'inline-flex',
                padding: '3px',
                borderRadius: '9px',
                background: 'var(--glass-bg-subtle)',
                border: '1px solid var(--border-subtle)',
                gap: '3px',
              }}
            >
              <button
                type="button"
                onClick={() => setDataMode('live')}
                style={{
                  padding: '6px 11px',
                  borderRadius: '7px',
                  fontSize: '0.73rem',
                  fontWeight: '800',
                  background: dataMode === 'live' ? 'var(--risk-low-bg)' : 'transparent',
                  color: dataMode === 'live' ? 'var(--risk-low)' : 'var(--text-secondary)',
                  border: dataMode === 'live' ? '1px solid rgba(34, 197, 94, 0.45)' : '1px solid transparent',
                }}
              >
                LIVE HARDWARE
              </button>
              <button
                type="button"
                onClick={() => setDataMode('demo')}
                style={{
                  padding: '6px 11px',
                  borderRadius: '7px',
                  fontSize: '0.73rem',
                  fontWeight: '800',
                  background: dataMode === 'demo' ? 'var(--risk-moderate-bg)' : 'transparent',
                  color: dataMode === 'demo' ? 'var(--risk-moderate)' : 'var(--text-secondary)',
                  border: dataMode === 'demo' ? '1px solid rgba(234, 179, 8, 0.45)' : '1px solid transparent',
                }}
              >
                DEMO MODE
              </button>
            </div>

            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className="glass-btn-secondary"
              style={{
                borderColor: autoRefresh ? 'var(--accent-primary)' : undefined,
                color: autoRefresh ? 'var(--accent-text)' : undefined,
              }}
            >
              <Clock size={13} />
              Auto 10s: {autoRefresh ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={() => fetchOverview(false)}
              disabled={refreshing}
              className="glass-btn-secondary"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              Refresh
            </button>

            {allowManagement && (
              <button
                type="button"
                onClick={() => setFormModal({ open: true, editing: null })}
                className="glass-btn-primary"
              >
                <Plus size={14} />
                Register Sensor
              </button>
            )}
          </div>
        </div>

        {/* Mode Transparency Banner */}
        {dataMode === 'demo' ? (
          <div
            role="status"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
              padding: '10px 14px',
              borderRadius: '10px',
              background: 'var(--risk-moderate-bg)',
              border: '1px solid rgba(234, 179, 8, 0.4)',
              color: 'var(--text-primary)',
              fontSize: '0.78rem',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertTriangle size={16} style={{ color: 'var(--risk-moderate)', flexShrink: 0 }} />
              <span>
                <strong style={{ color: 'var(--risk-moderate)' }}>DEMO MODE</strong> — Previewing simulated multi-sensor dataset for testing charts & alerts. Demo readings remain isolated from live flood feeds and never trigger emergency SMS alerts.
              </span>
            </span>
          </div>
        ) : (
          <div
            role="status"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
              padding: '10px 14px',
              borderRadius: '10px',
              background: 'var(--risk-low-bg)',
              border: '1px solid rgba(34, 197, 94, 0.35)',
              color: 'var(--text-primary)',
              fontSize: '0.78rem',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CheckCircle2 size={16} style={{ color: 'var(--risk-low)', flexShrink: 0 }} />
              <span>
                <strong style={{ color: 'var(--risk-low)' }}>LIVE HARDWARE TELEMETRY</strong> — Displays strictly real registered field sensors &amp; telemetry ingested via{' '}
                <code>POST /api/v1/sensors/ingest</code>. No simulated values are injected here.
              </span>
            </span>
          </div>
        )}
      </section>

      {notice && (
        <div
          role="status"
          style={{
            padding: '11px 15px',
            borderRadius: '10px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.8rem',
            fontWeight: '600',
            background: notice.type === 'error' ? 'var(--risk-critical-bg)' : 'var(--risk-low-bg)',
            border: `1px solid ${notice.type === 'error' ? 'var(--risk-critical)' : 'var(--risk-low)'}`,
            color: notice.type === 'error' ? 'var(--risk-critical)' : 'var(--risk-low)',
          }}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} style={{ color: 'inherit', fontWeight: '800' }}>
            Dismiss
          </button>
        </div>
      )}

      {/* A. Sensor Overview Cards */}
      <section
        aria-label="Sensor Fleet Overview"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
          gap: '14px',
        }}
      >
        {[
          {
            label: 'Total Registered',
            value: summary.totalSensors,
            sub: dataMode === 'demo' ? 'Demo sensor fleet' : 'Live field sensors',
            color: 'var(--accent-text)',
          },
          {
            label: 'Active Online',
            value: summary.activeSensors,
            sub: 'Reporting within window',
            color: 'var(--risk-low)',
          },
          {
            label: 'Offline / Silent',
            value: summary.offlineSensors,
            sub: 'Awaiting telemetry / timeout',
            color: summary.offlineSensors > 0 ? 'var(--risk-moderate)' : 'var(--text-muted)',
          },
          {
            label: 'Abnormal Readings',
            value: summary.abnormalSensors,
            sub: `${summary.criticalSensors} Critical · ${summary.warningSensors} Warning`,
            color: summary.criticalSensors > 0 ? 'var(--risk-critical)' : summary.warningSensors > 0 ? 'var(--risk-high)' : 'var(--risk-low)',
          },
          {
            label: 'Latest Sensor Update',
            value: summary.latestUpdateTimestamp ? formatShortTime(summary.latestUpdateTimestamp) : '—',
            sub: summary.latestUpdateTimestamp ? formatFullTimestamp(summary.latestUpdateTimestamp) : 'No packets yet',
            color: 'var(--text-primary)',
          },
          {
            label: 'Monitoring Status',
            value: summary.overallStatus,
            sub: 'Diagnostic health only',
            color:
              summary.overallStatus === 'Critical Threshold'
                ? 'var(--risk-critical)'
                : summary.overallStatus === 'Attention Required'
                ? 'var(--risk-high)'
                : summary.overallStatus === 'Operational'
                ? 'var(--risk-low)'
                : 'var(--text-secondary)',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="glass-panel"
            style={{
              padding: '15px 16px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '6px',
            }}
          >
            <div
              style={{
                fontSize: '0.7rem',
                fontWeight: '800',
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
              }}
            >
              {card.label}
            </div>
            <div
              className="tabular-nums"
              style={{
                fontSize: typeof card.value === 'string' && card.value.length > 10 ? '1.05rem' : '1.55rem',
                fontWeight: '900',
                color: card.color,
                lineHeight: '1.15',
              }}
            >
              {card.value}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{card.sub}</div>
          </div>
        ))}
      </section>

      {/* B. Sensor Category Filter + Grid */}
      <section className="glass-panel" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          {/* Category Tabs */}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {Object.entries(CATEGORY_META).map(([key, meta]) => {
              const Icon = meta.icon;
              const active = categoryFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCategoryFilter(key)}
                  className={active ? 'glass-btn-primary' : 'glass-btn-secondary'}
                  style={{ padding: '6px 11px', fontSize: '0.75rem' }}
                >
                  <Icon size={13} />
                  {meta.label}
                </button>
              );
            })}
          </div>

          {/* Search & Location Filter */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', minWidth: '200px' }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, name or zone..."
                className="glass-input"
                style={{ paddingLeft: '30px' }}
              />
            </div>

            <select
              aria-label="Filter sensors by monitored location"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="glass-input"
              style={{ width: 'auto', minWidth: '185px' }}
            >
              <option value="">All Monitored Locations</option>
              {availableLocations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <SensorNetworkTopology sensors={visibleSensors} onInspectSensor={handleInspectSensor} />

        {loading && !overview ? (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
            Loading sensor nodes...
          </div>
        ) : visibleSensors.length === 0 ? (
          <div
            className="glass-card"
            style={{
              padding: '32px 20px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <WifiOff size={28} style={{ color: 'var(--text-muted)' }} />
            <div style={{ fontSize: '0.96rem', fontWeight: '800', color: 'var(--text-primary)' }}>
              {dataMode === 'live'
                ? 'No Live Hardware Sensors Registered Yet'
                : 'No Sensors Match Selected Filters'}
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', maxWidth: '52ch' }}>
              {dataMode === 'live'
                ? 'Register a real physical sensor ID and stream telemetry packets to POST /api/v1/sensors/ingest, or switch to DEMO MODE above to explore the simulated multi-sensor dashboard.'
                : 'Clear category or location filters to view all demo telemetry nodes.'}
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
              {allowManagement && (
                <button
                  type="button"
                  onClick={() => setFormModal({ open: true, editing: null })}
                  className="glass-btn-primary"
                >
                  <Plus size={14} />
                  Register {dataMode === 'live' ? 'Live Hardware' : 'Demo'} Sensor
                </button>
              )}
              {dataMode === 'live' && (
                <button
                  type="button"
                  onClick={() => setDataMode('demo')}
                  className="glass-btn-secondary"
                >
                  Preview in Demo Mode
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
              gap: '14px',
            }}
          >
            {visibleSensors.map((sensor) => {
              const st = statusColor(sensor.status);
              const cat = CATEGORY_META[sensor.sensorType] || CATEGORY_META.water_level;
              const CatIcon = cat.icon;
              const isSelectedForGraph = selectedSensorId === sensor.sensorId && chartMode === 'single';
              const isInCompare = compareIds.includes(sensor.sensorId);

              return (
                <article
                  key={sensor.sensorId}
                  className="glass-card interactive-card-lift"
                  style={{
                    padding: '15px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '12px',
                    borderColor: isSelectedForGraph ? 'var(--accent-primary)' : st.border,
                    boxShadow: isSelectedForGraph ? '0 0 18px var(--accent-glow)' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <SensorCylinderGauge sensor={sensor} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: '8px',
                        marginBottom: '6px',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '0.88rem',
                            fontWeight: '800',
                            color: 'var(--text-primary)',
                            lineHeight: '1.25',
                          }}
                        >
                          {sensor.name}
                        </div>
                        <div
                          className="tabular-nums"
                          style={{
                            fontSize: '0.7rem',
                            color: 'var(--text-muted)',
                            marginTop: '2px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <CatIcon size={12} />
                          <span>{cat.label}</span>
                          <span>·</span>
                          <span>{sensor.sensorId}</span>
                        </div>
                      </div>

                      <span
                        style={{
                          fontSize: '0.67rem',
                          fontWeight: '800',
                          textTransform: 'uppercase',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          background: st.bg,
                          color: st.fg,
                          border: `1px solid ${st.border}`,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {sensor.status}
                      </span>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        fontSize: '0.74rem',
                        color: 'var(--text-secondary)',
                        marginBottom: '10px',
                      }}
                    >
                      <MapPin size={12} style={{ color: 'var(--accent-text)', flexShrink: 0 }} />
                      <span>{sensor.locationName}</span>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        gap: '8px',
                        marginBottom: '6px',
                      }}
                    >
                      <div className="tabular-nums" style={{ fontSize: '1.65rem', fontWeight: '900', color: 'var(--text-primary)' }}>
                        {sensor.currentValue !== null ? sensor.currentValue : '—'}
                        <span style={{ fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-muted)', marginLeft: '5px' }}>
                          {sensor.unit}
                        </span>
                      </div>
                      <TrendIndicator
                        trend={sensor.trend}
                        delta={sensor.deltaFromPrevious}
                        unit={sensor.unit}
                      />
                    </div>

                    {sensor.sensorType === 'drainage' && sensor.blockageStatus && (
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                        Flow / Blockage State:{' '}
                        <strong
                          style={{
                            color:
                              sensor.blockageStatus === 'Blocked'
                                ? 'var(--risk-critical)'
                                : sensor.blockageStatus === 'Partial Blockage'
                                ? 'var(--risk-high)'
                                : 'var(--risk-low)',
                          }}
                        >
                          {sensor.blockageStatus}
                        </strong>
                      </div>
                    )}

                    <div
                      className="tabular-nums"
                      style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}
                    >
                      Updated: {formatFullTimestamp(sensor.lastUpdated)} · Warn {sensor.warningThreshold} / Crit{' '}
                      {sensor.criticalThreshold} {sensor.unit}
                    </div>
                  </div>
                  </div>

                  {/* Card Actions */}
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
                    <button
                      type="button"
                      onClick={() => handleInspectSensor(sensor.sensorId)}
                      className={isSelectedForGraph ? 'glass-btn-primary' : 'glass-btn-secondary'}
                      style={{ padding: '5px 9px', fontSize: '0.71rem' }}
                    >
                      <Gauge size={12} />
                      Graph
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleToggleCompare(sensor.sensorId);
                        setChartMode('compare');
                      }}
                      className={isInCompare ? 'glass-btn-primary' : 'glass-btn-secondary'}
                      style={{ padding: '5px 9px', fontSize: '0.71rem' }}
                    >
                      <GitCompare size={12} />
                      {isInCompare ? 'In Compare' : 'Compare'}
                    </button>

                    {allowManagement && dataMode === 'live' && (
                      <button
                        type="button"
                        onClick={() =>
                          setIngestModal({
                            sensor,
                            value: String(sensor.currentValue ?? sensor.warningThreshold * 0.5),
                            blockageStatus: sensor.blockageStatus || 'Clear',
                          })
                        }
                        className="glass-btn-secondary"
                        style={{ padding: '5px 9px', fontSize: '0.71rem' }}
                        title="Send test hardware telemetry packet"
                      >
                        <Send size={12} />
                        Ingest
                      </button>
                    )}

                    {allowManagement && (
                      <>
                        <button
                          type="button"
                          onClick={() => setFormModal({ open: true, editing: sensor })}
                          className="glass-btn-secondary"
                          style={{ padding: '5px 8px', fontSize: '0.71rem' }}
                          aria-label={`Edit ${sensor.name}`}
                        >
                          <Edit3 size={12} />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteConfirm(sensor)}
                          className="glass-btn-secondary"
                          style={{
                            padding: '5px 8px',
                            fontSize: '0.71rem',
                            color: 'var(--risk-critical)',
                          }}
                          aria-label={`Deactivate or remove ${sensor.name}`}
                        >
                          <Trash2 size={12} />
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* C. Interactive Time-Series Chart & Multi-Sensor Comparison */}
      <section
        ref={chartSectionRef}
        className="glass-panel"
        style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <div style={{ fontSize: '0.96rem', fontWeight: '900', color: 'var(--text-primary)' }}>
              TELEMETRY TIME-SERIES &amp; THRESHOLD ANALYSIS
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              {chartMode === 'single'
                ? 'Inspect sensor trend curve, warning/critical bounds & hover point values.'
                : 'Compare multiple sensors safely — compatible units share a graph; different units render in separate scaled panels.'}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'inline-flex', gap: '4px' }}>
              <button
                type="button"
                onClick={() => setChartMode('single')}
                className={chartMode === 'single' ? 'glass-btn-primary' : 'glass-btn-secondary'}
                style={{ padding: '6px 11px', fontSize: '0.74rem' }}
              >
                Single Sensor
              </button>
              <button
                type="button"
                onClick={() => setChartMode('compare')}
                className={chartMode === 'compare' ? 'glass-btn-primary' : 'glass-btn-secondary'}
                style={{ padding: '6px 11px', fontSize: '0.74rem' }}
              >
                <GitCompare size={13} />
                Compare ({compareIds.length})
              </button>
            </div>

            <div style={{ display: 'inline-flex', gap: '4px', flexWrap: 'wrap' }}>
              {['1h', '6h', '24h', '7d', 'custom'].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setTimeRange(r)}
                  className={timeRange === r ? 'glass-btn-primary' : 'glass-btn-secondary'}
                  style={{ padding: '5px 10px', fontSize: '0.72rem', textTransform: 'uppercase' }}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Custom Date Range Pickers */}
        {timeRange === 'custom' && (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              From:
              <input
                type="datetime-local"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="glass-input"
                style={{ width: 'auto' }}
              />
            </label>
            <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              To:
              <input
                type="datetime-local"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="glass-input"
                style={{ width: 'auto' }}
              />
            </label>
          </div>
        )}

        {chartMode === 'single' ? (
          <>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              <select
                aria-label="Select sensor to inspect"
                value={selectedSensorId}
                onChange={(e) => setSelectedSensorId(e.target.value)}
                className="glass-input"
                style={{ maxWidth: '380px' }}
              >
                {sensors.length === 0 ? (
                  <option value="">No sensors available</option>
                ) : (
                  sensors.map((s) => (
                    <option key={s.sensorId} value={s.sensorId}>
                      {s.name} ({s.sensorId}) — {s.unit}
                    </option>
                  ))
                )}
              </select>

              {historyData?.stats && (
                <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '0.76rem' }}>
                  <span className="tabular-nums">
                    <span style={{ color: 'var(--text-muted)' }}>Current: </span>
                    <strong>
                      {historyData.stats.current ?? '—'} {historyData.thresholds?.unit}
                    </strong>
                  </span>
                  <span className="tabular-nums">
                    <span style={{ color: 'var(--text-muted)' }}>Min: </span>
                    <strong>{historyData.stats.min ?? '—'}</strong>
                  </span>
                  <span className="tabular-nums">
                    <span style={{ color: 'var(--text-muted)' }}>Max: </span>
                    <strong>{historyData.stats.max ?? '—'}</strong>
                  </span>
                  <span className="tabular-nums">
                    <span style={{ color: 'var(--text-muted)' }}>Avg: </span>
                    <strong>{historyData.stats.average ?? '—'}</strong>
                  </span>
                  <TrendIndicator
                    trend={historyData.stats.trend}
                    delta={historyData.stats.deltaFromPrevious}
                    unit={historyData.thresholds?.unit || ''}
                  />
                </div>
              )}
            </div>

            {chartLoading && !historyData ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                Loading sensor history...
              </div>
            ) : (
              <SensorLineChart
                series={
                  historyData?.sensor
                    ? [
                        {
                          sensorId: historyData.sensor.sensorId,
                          name: historyData.sensor.name,
                          color: SERIES_COLORS[0],
                          points: historyData.points || [],
                        },
                      ]
                    : []
                }
                unit={historyData?.thresholds?.unit || ''}
                warningThreshold={historyData?.thresholds?.warning ?? null}
                criticalThreshold={historyData?.thresholds?.critical ?? null}
                emptyMessage={
                  selectedSensorId
                    ? 'No telemetry points recorded in this time range yet.'
                    : 'Select or register a sensor to view time-series trends.'
                }
              />
            )}
          </>
        ) : (
          <>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {sensors.map((s) => {
                const active = compareIds.includes(s.sensorId);
                return (
                  <button
                    key={s.sensorId}
                    type="button"
                    onClick={() => handleToggleCompare(s.sensorId)}
                    className={active ? 'glass-btn-primary' : 'glass-btn-secondary'}
                    style={{ padding: '5px 10px', fontSize: '0.72rem' }}
                  >
                    {s.name} ({s.unit})
                  </button>
                );
              })}
            </div>

            {compareData?.hasMultipleUnits && (
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--text-secondary)',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  background: 'var(--glass-bg-subtle)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                Selected sensors measure different physical units — charts are separated by unit so every Y-axis scale stays accurate.
              </div>
            )}

            {compareData?.unitGroups?.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {compareData.unitGroups.map((group) => (
                  <div key={group.unit} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '8px',
                        fontSize: '0.78rem',
                      }}
                    >
                      <strong style={{ color: 'var(--text-primary)' }}>
                        Unit Group: {group.unit}
                      </strong>
                      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                        {group.series.map((s, idx) => (
                          <span
                            key={s.sensor.sensorId}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--text-secondary)' }}
                          >
                            <span
                              style={{
                                width: '10px',
                                height: '3px',
                                background: SERIES_COLORS[idx % SERIES_COLORS.length],
                                display: 'inline-block',
                              }}
                            />
                            {s.sensor.name}
                          </span>
                        ))}
                      </div>
                    </div>

                    <SensorLineChart
                      series={group.series.map((s, idx) => ({
                        sensorId: s.sensor.sensorId,
                        name: s.sensor.name,
                        color: SERIES_COLORS[idx % SERIES_COLORS.length],
                        points: s.points,
                      }))}
                      unit={group.unit}
                      warningThreshold={group.series.length === 1 ? group.warningThreshold : null}
                      criticalThreshold={group.series.length === 1 ? group.criticalThreshold : null}
                      showThresholdLines={group.series.length === 1}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="glass-card" style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                Select at least one sensor above to compare multi-sensor telemetry.
              </div>
            )}
          </>
        )}
      </section>

      {/* D. Sensor Diagnostic & Threshold Alerts */}
      <section className="glass-panel" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldAlert size={18} style={{ color: 'var(--accent-text)' }} />
            <span style={{ fontSize: '0.94rem', fontWeight: '900', color: 'var(--text-primary)' }}>
              SENSOR DIAGNOSTICS &amp; THRESHOLD ALERTS ({alerts.length})
            </span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            Diagnostic notifications only — single sensor events do not auto-trigger TextBee emergency SMS.
          </span>
        </div>

        {alerts.length === 0 ? (
          <div className="glass-card" style={{ padding: '20px', fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle2 size={16} style={{ color: 'var(--risk-low)' }} />
            All active sensors are operating within configured normal operating bounds.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {alerts.map((al) => {
              const st = statusColor(al.severity === 'Normal' ? 'Active' : al.severity);
              return (
                <div
                  key={al.id}
                  className="glass-card"
                  style={{
                    padding: '12px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '10px',
                    borderColor: st.border,
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: '0.66rem',
                          fontWeight: '800',
                          textTransform: 'uppercase',
                          padding: '2px 7px',
                          borderRadius: '5px',
                          background: st.bg,
                          color: st.fg,
                          border: `1px solid ${st.border}`,
                        }}
                      >
                        {al.severity}
                      </span>
                      <strong style={{ fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                        {al.sensorName}
                      </strong>
                      <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                        {al.sensorId} · {al.locationName}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.77rem', color: 'var(--text-secondary)' }}>{al.message}</div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span className="tabular-nums" style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>
                      {formatFullTimestamp(al.timestamp)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleInspectSensor(al.sensorId)}
                      className="glass-btn-secondary"
                      style={{ padding: '4px 9px', fontSize: '0.71rem' }}
                    >
                      Inspect
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Register / Edit Sensor Modal */}
      {formModal.open && (
        <SensorFormModal
          editing={formModal.editing}
          locations={availableLocations}
          dataMode={dataMode}
          onClose={() => setFormModal({ open: false, editing: null })}
          onSave={handleSaveSensor}
        />
      )}

      {/* Deactivate / Remove Confirmation Modal */}
      {deleteConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1300,
            background: 'rgba(2, 6, 23, 0.7)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div className="glass-panel" style={{ maxWidth: '420px', width: '100%', padding: '22px' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '8px' }}>
              Manage Sensor Lifecycle
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '16px', lineHeight: '1.5' }}>
              Choose whether to temporarily deactivate <strong>{deleteConfirm.name}</strong> ({deleteConfirm.sensorId}) or permanently remove it and its history.
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="glass-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteOrDeactivate(deleteConfirm, true)}
                className="glass-btn-secondary"
              >
                Deactivate
              </button>
              <button
                type="button"
                onClick={() => handleDeleteOrDeactivate(deleteConfirm, false)}
                style={{
                  padding: '7px 12px',
                  borderRadius: '8px',
                  background: '#dc2626',
                  color: '#ffffff',
                  fontSize: '0.76rem',
                  fontWeight: '800',
                }}
              >
                Remove Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Hardware Packet Test Ingest Modal */}
      {ingestModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1300,
            background: 'rgba(2, 6, 23, 0.7)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handlePushLivePacket({
                sensorId: ingestModal.sensor.sensorId,
                value: Number(ingestModal.value),
                unit: ingestModal.sensor.unit,
                blockageStatus:
                  ingestModal.sensor.sensorType === 'drainage' ? ingestModal.blockageStatus : undefined,
                source: 'OPERATOR_GATEWAY_INGEST',
              });
            }}
            className="glass-panel"
            style={{ maxWidth: '420px', width: '100%', padding: '22px', display: 'flex', flexDirection: 'column', gap: '12px' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '0.98rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                Ingest Telemetry Packet ({ingestModal.sensor.sensorId})
              </h3>
              <button type="button" onClick={() => setIngestModal(null)} style={{ color: 'var(--text-muted)' }}>
                <X size={16} />
              </button>
            </div>
            <label style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
              Reading Value ({ingestModal.sensor.unit})
              <input
                type="number"
                step="0.1"
                required
                value={ingestModal.value}
                onChange={(e) => setIngestModal((p) => ({ ...p, value: e.target.value }))}
                className="glass-input"
                style={{ marginTop: '5px' }}
              />
            </label>
            {ingestModal.sensor.sensorType === 'drainage' && (
              <label style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
                Blockage Status
                <select
                  value={ingestModal.blockageStatus}
                  onChange={(e) => setIngestModal((p) => ({ ...p, blockageStatus: e.target.value }))}
                  className="glass-input"
                  style={{ marginTop: '5px' }}
                >
                  <option value="Clear">Clear</option>
                  <option value="Partial Blockage">Partial Blockage</option>
                  <option value="Blocked">Blocked</option>
                </select>
              </label>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
              <button type="button" onClick={() => setIngestModal(null)} className="glass-btn-secondary">
                Cancel
              </button>
              <button type="submit" className="glass-btn-primary">
                <Send size={13} />
                Submit Reading
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function SensorFormModal({ editing, locations, dataMode, onClose, onSave }) {
  const isEdit = Boolean(editing);
  const [sensorId, setSensorId] = useState(editing?.sensorId || '');
  const [name, setName] = useState(editing?.name || '');
  const [sensorType, setSensorType] = useState(editing?.sensorType || 'water_level');
  const [locationId, setLocationId] = useState(editing?.locationId ?? (locations[0]?.id || ''));
  const [unit, setUnit] = useState(editing?.unit || 'cm');
  const [warningThreshold, setWarningThreshold] = useState(editing?.warningThreshold ?? 70);
  const [criticalThreshold, setCriticalThreshold] = useState(editing?.criticalThreshold ?? 110);
  const [thresholdDirection, setThresholdDirection] = useState(editing?.thresholdDirection || 'above');
  const [submitting, setSubmitting] = useState(false);

  const handleTypeChange = (nextType) => {
    setSensorType(nextType);
    if (!isEdit) {
      setUnit(CATEGORY_META[nextType]?.defaultUnit || 'cm');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    await onSave(
      {
        sensorId: sensorId.trim(),
        name: name.trim(),
        sensorType,
        locationId: locationId === '' ? null : Number(locationId),
        unit: unit.trim(),
        warningThreshold: Number(warningThreshold),
        criticalThreshold: Number(criticalThreshold),
        thresholdDirection,
      },
      isEdit
    );
    setSubmitting(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1300,
        background: 'rgba(2, 6, 23, 0.72)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="glass-panel"
        style={{
          maxWidth: '480px',
          width: '100%',
          padding: '22px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-primary)' }}>
            {isEdit ? `Edit Sensor (${editing.sensorId})` : `Register New ${dataMode === 'demo' ? 'Demo' : 'Live'} Sensor`}
          </h3>
          <button type="button" onClick={onClose} style={{ color: 'var(--text-muted)' }}>
            <X size={16} />
          </button>
        </div>

        <label style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
          Unique Sensor ID
          <input
            type="text"
            required
            disabled={isEdit}
            value={sensorId}
            onChange={(e) => setSensorId(e.target.value)}
            placeholder="e.g. WLS-HW-01"
            className="glass-input"
            style={{ marginTop: '4px', opacity: isEdit ? 0.65 : 1 }}
          />
        </label>

        <label style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
          Sensor Name
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. North Bridge Ultrasonic Sensor"
            className="glass-input"
            style={{ marginTop: '4px' }}
          />
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <label style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
            Sensor Category
            <select
              value={sensorType}
              onChange={(e) => handleTypeChange(e.target.value)}
              className="glass-input"
              style={{ marginTop: '4px' }}
            >
              <option value="water_level">Water Level</option>
              <option value="rainfall">Rainfall</option>
              <option value="water_flow">Water Flow / Velocity</option>
              <option value="soil_moisture">Soil Moisture</option>
              <option value="drainage">Drainage & Blockage</option>
            </select>
          </label>

          <label style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
            Unit
            <input
              type="text"
              required
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="glass-input"
              style={{ marginTop: '4px' }}
            />
          </label>
        </div>

        <label style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
          Assigned Monitored Location
          <select
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
            className="glass-input"
            style={{ marginTop: '4px' }}
          >
            <option value="">Unassigned Sector</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
          <label style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
            Warning
            <input
              type="number"
              step="0.1"
              required
              value={warningThreshold}
              onChange={(e) => setWarningThreshold(e.target.value)}
              className="glass-input"
              style={{ marginTop: '4px' }}
            />
          </label>

          <label style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
            Critical
            <input
              type="number"
              step="0.1"
              required
              value={criticalThreshold}
              onChange={(e) => setCriticalThreshold(e.target.value)}
              className="glass-input"
              style={{ marginTop: '4px' }}
            />
          </label>

          <label style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
            Trigger Rule
            <select
              value={thresholdDirection}
              onChange={(e) => setThresholdDirection(e.target.value)}
              className="glass-input"
              style={{ marginTop: '4px' }}
            >
              <option value="above">Above (&ge;)</option>
              <option value="below">Below (&le;)</option>
            </select>
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
          <button type="button" onClick={onClose} className="glass-btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={submitting} className="glass-btn-primary">
            {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Register Sensor'}
          </button>
        </div>
      </form>
    </div>
  );
}
