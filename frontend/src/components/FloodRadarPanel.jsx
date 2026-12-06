import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Radar, Play, Pause, ScanSearch, MapPin, Crosshair, Droplets, CloudRain } from 'lucide-react';
import { useVisibilityPause } from '../hooks/useVisibilityPause';

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function bearingRad(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  // 0 rad = North (top on radar)
  return (Math.atan2(y, x) + Math.PI * 2) % (Math.PI * 2);
}

function getRiskColorHex(level) {
  const l = String(level || '').toUpperCase();
  if (l === 'CRITICAL' || l === 'VERY HIGH') return '#ef4444';
  if (l === 'HIGH') return '#f97316';
  if (l === 'MODERATE') return '#f59e0b';
  return '#10b981';
}

export default function FloodRadarPanel({
  locations = [],
  selectedLocation = null,
  centerCoords = null,
  onSelectLocation,
  onRunFingerprint,
  title = 'ACTIVE HYDROLOGICAL FLOOD RADAR',
}) {
  const [rangeKm, setRangeKm] = useState(15);
  const [isPlaying, setIsPlaying] = useState(true);
  const [activeSweepId, setActiveSweepId] = useState(null);
  const canvasRef = useRef(null);
  const angleRef = useRef(0);
  const activeIdRef = useRef(null);
  const { shouldAnimate } = useVisibilityPause();

  const origin = useMemo(() => {
    if (centerCoords && Number.isFinite(centerCoords.latitude) && Number.isFinite(centerCoords.longitude)) {
      return {
        name: centerCoords.label || 'GPS Center',
        lat: centerCoords.latitude,
        lon: centerCoords.longitude,
      };
    }
    if (selectedLocation && Number.isFinite(selectedLocation.latitude)) {
      return {
        name: selectedLocation.name,
        lat: selectedLocation.latitude,
        lon: selectedLocation.longitude,
      };
    }
    return { name: 'Bengaluru Basin Center', lat: 12.9716, lon: 77.5946 };
  }, [centerCoords, selectedLocation]);

  // Compute true polar positions for every real monitored station
  const blips = useMemo(() => {
    return (locations || [])
      .filter((loc) => Number.isFinite(loc.latitude) && Number.isFinite(loc.longitude))
      .map((loc) => {
        const distKm = haversineKm(origin.lat, origin.lon, loc.latitude, loc.longitude);
        const azimuth = bearingRad(origin.lat, origin.lon, loc.latitude, loc.longitude);
        const normR = Math.min(0.94, distKm / Math.max(1, rangeKm));
        return {
          loc,
          distKm,
          azimuth,
          normR,
          inRange: distKm <= rangeKm,
          color: getRiskColorHex(loc.current_risk_level),
        };
      })
      .sort((a, b) => a.distKm - b.distKm);
  }, [locations, origin, rangeKm]);

  const inRangeBlips = useMemo(() => blips.filter((b) => b.inRange), [blips]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = null;
    let lastTime = performance.now();

    const drawRadar = (now) => {
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;

      const animateSweep = shouldAnimate && isPlaying;
      if (animateSweep) {
        angleRef.current = (angleRef.current + dt * 1.15) % (Math.PI * 2);
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = 280;
      if (canvas.width !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const radius = size / 2 - 18;

      const style = getComputedStyle(document.documentElement);
      const accentRgb = (style.getPropertyValue('--accent-rgb') || '14, 165, 233').trim();
      const accentColor = (style.getPropertyValue('--accent-primary') || '#38bdf8').trim();
      const isDark = document.documentElement.getAttribute('data-theme') !== 'light';

      // Outer circular dish background
      const dishGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
      dishGrad.addColorStop(0, `rgba(${accentRgb}, ${isDark ? 0.14 : 0.08})`);
      dishGrad.addColorStop(0.7, isDark ? 'rgba(6, 15, 30, 0.86)' : 'rgba(241, 245, 249, 0.92)');
      dishGrad.addColorStop(1, isDark ? 'rgba(2, 6, 18, 0.94)' : 'rgba(226, 232, 240, 0.96)');
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = dishGrad;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = `rgba(${accentRgb}, 0.45)`;
      ctx.stroke();

      // Concentric range rings
      [0.25, 0.5, 0.75, 1].forEach((factor, idx) => {
        ctx.beginPath();
        ctx.arc(cx, cy, radius * factor, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${accentRgb}, ${idx === 3 ? 0.35 : 0.18})`;
        ctx.lineWidth = 1;
        ctx.setLineDash(idx < 3 ? [3, 4] : []);
        ctx.stroke();
        ctx.setLineDash([]);
      });

      // Crosshairs
      ctx.beginPath();
      ctx.moveTo(cx - radius, cy);
      ctx.lineTo(cx + radius, cy);
      ctx.moveTo(cx, cy - radius);
      ctx.lineTo(cx, cy + radius);
      ctx.strokeStyle = `rgba(${accentRgb}, 0.16)`;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Cardinal ticks
      ctx.font = '700 9px Inter, sans-serif';
      ctx.fillStyle = isDark ? 'rgba(148, 163, 184, 0.9)' : 'rgba(51, 65, 85, 0.85)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', cx, cy - radius - 9);
      ctx.fillText('S', cx, cy + radius + 9);
      ctx.fillText('E', cx + radius + 9, cy);
      ctx.fillText('W', cx - radius - 9, cy);

      // Rotating sweep wedge (0 rad = North = -PI/2 in Canvas)
      const sweepAzimuth = angleRef.current;
      const canvasSweepAngle = sweepAzimuth - Math.PI / 2;
      const wedgeArc = 0.65;

      // Draw fading trail wedge in 8 slices for smooth phosphor glow
      for (let s = 0; s < 8; s++) {
        const startA = canvasSweepAngle - ((s + 1) / 8) * wedgeArc;
        const endA = canvasSweepAngle - (s / 8) * wedgeArc;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, startA, endA);
        ctx.closePath();
        const alpha = (1 - s / 8) * 0.24;
        ctx.fillStyle = `rgba(${accentRgb}, ${alpha.toFixed(3)})`;
        ctx.fill();
      }

      // Leading edge beam line
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(
        cx + Math.cos(canvasSweepAngle) * radius,
        cy + Math.sin(canvasSweepAngle) * radius
      );
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Plot real monitored station blips
      let closestSwept = null;
      let minSweepDiff = 99;

      blips.forEach((b) => {
        if (!b.inRange) return;
        const canvasA = b.azimuth - Math.PI / 2;
        const px = cx + Math.cos(canvasA) * (b.normR * radius);
        const py = cy + Math.sin(canvasA) * (b.normR * radius);

        // Trailing angular distance behind sweep beam
        const diff = (sweepAzimuth - b.azimuth + Math.PI * 2) % (Math.PI * 2);
        const isFreshlySwept = diff < 0.55;
        if (diff < 0.35 && diff < minSweepDiff) {
          minSweepDiff = diff;
          closestSwept = b.loc.id;
        }

        const isSelected = selectedLocation?.id === b.loc.id;
        const isSevere = b.loc.current_risk_level === 'CRITICAL' || b.loc.current_risk_level === 'HIGH';
        const glowRadius = isFreshlySwept || isSelected ? 12 : isSevere ? 8 : 5;

        ctx.beginPath();
        ctx.arc(px, py, glowRadius, 0, Math.PI * 2);
        ctx.fillStyle = `${b.color}${isFreshlySwept || isSelected ? '44' : '22'}`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(px, py, isSelected ? 5.5 : isFreshlySwept ? 4.8 : 3.8, 0, Math.PI * 2);
        ctx.fillStyle = b.color;
        ctx.fill();
        ctx.lineWidth = isSelected ? 2 : 1.2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      });

      // Center origin marker
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = accentColor;
      ctx.fill();

      ctx.restore();

      if (closestSwept && closestSwept !== activeIdRef.current) {
        activeIdRef.current = closestSwept;
        setActiveSweepId(closestSwept);
      }

      if (animateSweep) {
        rafId = requestAnimationFrame(drawRadar);
      }
    };

    rafId = requestAnimationFrame(drawRadar);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [blips, isPlaying, shouldAnimate, selectedLocation?.id]);

  const handleCanvasClick = (event) => {
    const canvas = canvasRef.current;
    if (!canvas || !onSelectLocation) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 280;
    const y = ((event.clientY - rect.top) / rect.height) * 280;
    const cx = 140;
    const cy = 140;
    const radius = 140 - 18;

    let hit = null;
    let bestDist = 18;
    inRangeBlips.forEach((b) => {
      const canvasA = b.azimuth - Math.PI / 2;
      const px = cx + Math.cos(canvasA) * (b.normR * radius);
      const py = cy + Math.sin(canvasA) * (b.normR * radius);
      const d = Math.hypot(x - px, y - py);
      if (d < bestDist) {
        bestDist = d;
        hit = b.loc;
      }
    });

    if (hit) {
      onSelectLocation(hit);
    }
  };

  const focusedBlip =
    blips.find((b) => b.loc.id === selectedLocation?.id) ||
    blips.find((b) => b.loc.id === activeSweepId) ||
    inRangeBlips[0] ||
    null;

  return (
    <section
      className="glass-panel interactive-card-lift"
      style={{
        padding: '18px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        border: '1px solid var(--glass-accent-border)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.94rem',
              fontWeight: '900',
              color: 'var(--text-primary)',
            }}
          >
            <Radar size={18} style={{ color: 'var(--accent-text)' }} />
            <span>{title}</span>
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
            Bearing &amp; distance from <strong>{origin.name}</strong> • {inRangeBlips.length} station(s) within {rangeKm} km
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          {[8, 15, 25].map((km) => (
            <button
              key={km}
              type="button"
              onClick={() => setRangeKm(km)}
              className={rangeKm === km ? 'glass-btn-primary' : 'glass-btn-secondary'}
              style={{ padding: '4px 9px', fontSize: '0.7rem' }}
            >
              {km} km
            </button>
          ))}
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="glass-btn-secondary"
            style={{ padding: '5px 9px', fontSize: '0.72rem' }}
            title={isPlaying ? 'Pause radar sweep' : 'Resume radar sweep'}
          >
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            <span>{isPlaying ? 'Pause' : 'Sweep'}</span>
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(240px, 280px) 1fr',
          gap: '18px',
          alignItems: 'center',
        }}
        className="radar-grid-responsive"
      >
        {/* Radar Dish */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            style={{
              width: '260px',
              height: '260px',
              cursor: 'pointer',
              display: 'block',
            }}
            aria-label="Interactive hydrological flood radar canvas"
          />
          <div style={{ display: 'flex', gap: '12px', fontSize: '0.67rem', color: 'var(--text-muted)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#ef4444' }} /> Critical
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#f97316' }} /> High
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#f59e0b' }} /> Moderate
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#10b981' }} /> Low
            </span>
          </div>
        </div>

        {/* Sweep Detection Summary + Station List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
          {focusedBlip ? (
            <div
              className="glass-card"
              style={{
                padding: '12px 14px',
                borderLeft: `4px solid ${focusedBlip.color}`,
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.66rem', fontWeight: '800', color: 'var(--accent-text)', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Crosshair size={12} />
                    {selectedLocation?.id === focusedBlip.loc.id ? 'Locked Target Station' : 'Active Sweep Detection'}
                  </div>
                  <div style={{ fontSize: '0.96rem', fontWeight: '900', color: 'var(--text-primary)', marginTop: '2px' }}>
                    {focusedBlip.loc.name}
                  </div>
                </div>
                <span className={`badge-risk ${focusedBlip.loc.current_risk_level || 'LOW'}`}>
                  {focusedBlip.loc.current_risk_level || 'LOW'} ({Math.round(focusedBlip.loc.current_risk_score || 0)})
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', fontSize: '0.73rem' }}>
                <div className="glass-panel" style={{ padding: '7px 9px', borderRadius: '7px' }}>
                  <div style={{ fontSize: '0.63rem', color: 'var(--text-muted)' }}>DISTANCE</div>
                  <div className="tabular-nums" style={{ fontWeight: '800', color: 'var(--text-primary)' }}>
                    {focusedBlip.distKm.toFixed(1)} km
                  </div>
                </div>
                <div className="glass-panel" style={{ padding: '7px 9px', borderRadius: '7px' }}>
                  <div style={{ fontSize: '0.63rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '3px' }}>
                    <Droplets size={11} /> WATER
                  </div>
                  <div className="tabular-nums" style={{ fontWeight: '800', color: focusedBlip.color }}>
                    {(focusedBlip.loc.current_water_level_cm ?? 0).toFixed(1)} cm
                  </div>
                </div>
                <div className="glass-panel" style={{ padding: '7px 9px', borderRadius: '7px' }}>
                  <div style={{ fontSize: '0.63rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '3px' }}>
                    <CloudRain size={11} /> RAINFALL
                  </div>
                  <div className="tabular-nums" style={{ fontWeight: '800', color: 'var(--text-primary)' }}>
                    {(focusedBlip.loc.current_rainfall_rate_mm_h ?? 0).toFixed(1)} mm/h
                  </div>
                </div>
              </div>

              {onRunFingerprint && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => onRunFingerprint(focusedBlip.loc)}
                    className="glass-btn-primary"
                    style={{ padding: '6px 12px', fontSize: '0.73rem' }}
                  >
                    <ScanSearch size={13} />
                    Run Risk Fingerprint AI
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="glass-card" style={{ padding: '16px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              No hydrological stations fall inside the {rangeKm} km radar perimeter. Increase range to 25 km to inspect distant stations.
            </div>
          )}

          {/* Compact Detected Station Chips */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
              gap: '7px',
              maxHeight: '148px',
              overflowY: 'auto',
            }}
          >
            {inRangeBlips.slice(0, 8).map((b) => {
              const isHighlighted = b.loc.id === activeSweepId || b.loc.id === selectedLocation?.id;
              return (
                <button
                  key={b.loc.id}
                  type="button"
                  onClick={() => onSelectLocation?.(b.loc)}
                  className="glass-card"
                  style={{
                    padding: '7px 10px',
                    textAlign: 'left',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                    borderColor: isHighlighted ? b.color : undefined,
                    background: isHighlighted ? 'var(--accent-soft)' : undefined,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: '700',
                        color: 'var(--text-primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <MapPin size={11} style={{ color: b.color, flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.loc.name}</span>
                    </div>
                    <div className="tabular-nums" style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                      {b.distKm.toFixed(1)} km away
                    </div>
                  </div>
                  <span
                    className="tabular-nums"
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: '800',
                      color: b.color,
                      flexShrink: 0,
                    }}
                  >
                    {Math.round(b.loc.current_risk_score || 0)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 720px) {
          .radar-grid-responsive {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </section>
  );
}
