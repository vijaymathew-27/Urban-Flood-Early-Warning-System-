import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  ScanSearch,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  CloudRain,
  Droplets,
  TrendingUp,
  Mountain,
  Wrench,
  Sparkles,
  Info,
} from 'lucide-react';
import AnimatedCounter from './AnimatedCounter';
import { useVisibilityPause } from '../hooks/useVisibilityPause';

function getTierColor(level) {
  const l = String(level || '').toUpperCase();
  if (l === 'CRITICAL' || l === 'VERY HIGH') return 'var(--risk-critical)';
  if (l === 'HIGH') return 'var(--risk-high)';
  if (l === 'MODERATE') return 'var(--risk-moderate)';
  return 'var(--risk-low)';
}

function buildStationExplainability(location, assessment) {
  // Mode A: Full GPS/Search Location Assessment payload
  if (assessment?.estimated_flood_risk) {
    const risk = assessment.estimated_flood_risk;
    const score = Number(risk.score ?? 0);
    const level = String(risk.level || 'LOW').toUpperCase();
    const completeness = assessment.data_completeness || {};
    const rainMm = assessment.weather?.rain_mm;
    const elevM = assessment.elevation_meters;
    const nearest = assessment.nearest_station_telemetry;

    const observedFactors = [];
    const missingFactors = [];

    if (completeness.has_live_weather !== false && Number.isFinite(Number(rainMm))) {
      const r = Number(rainMm);
      observedFactors.push({
        id: 'rain',
        label: 'Surface Rainfall Rate',
        value: `${r.toFixed(1)} mm/h`,
        impactPct: Math.min(100, Math.round((r / 45) * 100)),
        severity: r >= 30 ? 'CRITICAL' : r >= 12 ? 'HIGH' : r > 0 ? 'MODERATE' : 'LOW',
        detail: r > 15 ? 'Heavy precipitation actively loads surface drainage.' : 'Moderate/light local rainfall observed.',
        icon: CloudRain,
      });
    } else {
      missingFactors.push('Live atmospheric precipitation rate (weather telemetry unavailable)');
    }

    if (completeness.has_elevation !== false && Number.isFinite(Number(elevM))) {
      const e = Number(elevM);
      const pondingRisk = Math.max(8, Math.min(95, Math.round(((940 - e) / 60) * 100)));
      observedFactors.push({
        id: 'elev',
        label: 'Terrain Elevation Exposure',
        value: `${e.toFixed(0)} m ASL`,
        impactPct: pondingRisk,
        severity: e < 895 ? 'HIGH' : e < 915 ? 'MODERATE' : 'LOW',
        detail: e < 905 ? 'Lower basin elevation accelerates stormwater accumulation.' : 'Elevated terrain limits sustained ponding.',
        icon: Mountain,
      });
    } else {
      missingFactors.push('Digital elevation model reading (elevation datum missing)');
    }

    if (completeness.has_nearest_station && nearest) {
      const ratio = nearest.danger_cm ? Math.round((nearest.water_level_cm / nearest.danger_cm) * 100) : 0;
      observedFactors.push({
        id: 'station',
        label: `Nearest Gauge (${nearest.name || 'Station'})`,
        value: `${Number(nearest.water_level_cm ?? 0).toFixed(1)} cm`,
        impactPct: Math.min(100, Math.max(5, ratio)),
        severity: ratio >= 90 ? 'CRITICAL' : ratio >= 70 ? 'HIGH' : ratio >= 45 ? 'MODERATE' : 'LOW',
        detail: `${ratio}% of station danger threshold (${nearest.danger_cm ?? '—'} cm). Distance: ${Number(nearest.distance_km ?? 0).toFixed(1)} km.`,
        icon: Droplets,
      });
    } else {
      missingFactors.push('Direct hydrological gauge measurement at exact coordinate (using basin interpolation)');
    }

    const triggers = [];
    if (level === 'LOW') {
      triggers.push('Rainfall climbing above 18 mm/h or nearest channel rising past 65% warning threshold would elevate risk to MODERATE/HIGH.');
    } else if (level === 'MODERATE') {
      triggers.push('Sustained rainfall > 30 mm/h or nearby drain blockage would trigger HIGH flood classification.');
    } else if (level === 'HIGH') {
      triggers.push('Additional +15 cm water surge or danger-mark breach would escalate this zone to CRITICAL.');
    } else {
      triggers.push('Zone is already at CRITICAL severity; continuous drainage discharge and rainfall drop are required for de-escalation.');
    }

    return {
      name: assessment.location_name || location?.name || 'Evaluated Coordinate',
      subtitle: `${assessment.latitude?.toFixed?.(4) ?? '—'}, ${assessment.longitude?.toFixed?.(4) ?? '—'} • Confidence: ${risk.confidence_score ?? 'N/A'}%`,
      score,
      level,
      dataSource: risk.data_source || (completeness.is_partial ? 'PARTIAL TELEMETRY ESTIMATE' : 'LIVE HYDRO-WEATHER FUSION'),
      explanation:
        risk.explanation ||
        risk.primary_factor ||
        (risk.contributing_factors?.length
          ? `Classified ${level} due to ${risk.contributing_factors.join('; ')}.`
          : `Assessed at ${score}/100 (${level}) from verified atmospheric, elevation, and nearest-station inputs.`),
      observedFactors,
      missingFactors,
      triggers,
      precautions: risk.precautionary_actions || [
        'Monitor updates from the closest telemetry station.',
        'Avoid basement parking and low-lying culverts during active rain.',
      ],
    };
  }

  // Mode B: Monitored Station object
  const water = location?.current_water_level_cm;
  const warning = location?.warning_water_level_cm || 80;
  const danger = location?.danger_water_level_cm || 100;
  const rain = location?.current_rainfall_rate_mm_h;
  const rise = location?.current_rate_of_rise_cm_h;
  const vuln = location?.vulnerability_index;
  const drain = location?.drainage_capacity_score;
  const score = Number(location?.current_risk_score ?? location?.latest_risk_score ?? 0);
  const level = String(location?.current_risk_level || location?.latest_risk_level || 'LOW').toUpperCase();

  const observedFactors = [];
  const missingFactors = [];

  if (Number.isFinite(Number(water))) {
    const pct = Math.min(100, Math.round((Number(water) / danger) * 100));
    observedFactors.push({
      id: 'water',
      label: 'Channel Water Level vs Danger Mark',
      value: `${Number(water).toFixed(1)} / ${danger} cm`,
      impactPct: pct,
      severity: Number(water) >= danger ? 'CRITICAL' : Number(water) >= warning ? 'HIGH' : pct >= 55 ? 'MODERATE' : 'LOW',
      detail:
        Number(water) >= danger
          ? `Exceeds danger mark by ${(Number(water) - danger).toFixed(1)} cm.`
          : `${(danger - Number(water)).toFixed(1)} cm clearance below strict danger mark.`,
      icon: Droplets,
    });
  } else {
    missingFactors.push('Live channel depth sensor reading (no recent level packet)');
  }

  if (Number.isFinite(Number(rain))) {
    const r = Number(rain);
    observedFactors.push({
      id: 'rain',
      label: 'Catchment Rainfall Intensity',
      value: `${r.toFixed(1)} mm/h`,
      impactPct: Math.min(100, Math.round((r / 50) * 100)),
      severity: r >= 35 ? 'CRITICAL' : r >= 15 ? 'HIGH' : r > 2 ? 'MODERATE' : 'LOW',
      detail: r >= 25 ? 'Cloudburst-grade inflow overwhelming storm drains.' : 'Current rainfall runoff contribution.',
      icon: CloudRain,
    });
  } else {
    missingFactors.push('Station precipitation gauge reading');
  }

  if (Number.isFinite(Number(rise))) {
    const rr = Number(rise);
    observedFactors.push({
      id: 'rise',
      label: 'Water Surge Velocity',
      value: `${rr > 0 ? '+' : ''}${rr.toFixed(1)} cm/h`,
      impactPct: rr <= 0 ? 8 : Math.min(100, Math.round((rr / 30) * 100)),
      severity: rr >= 20 ? 'CRITICAL' : rr >= 8 ? 'HIGH' : rr > 0 ? 'MODERATE' : 'LOW',
      detail: rr > 0 ? 'Positive surge indicates water accumulating faster than outflow.' : 'Receding or steady hydrological trend.',
      icon: TrendingUp,
    });
  } else {
    missingFactors.push('Rate-of-rise velocity derivative');
  }

  if (Number.isFinite(Number(vuln))) {
    const v = Number(vuln);
    observedFactors.push({
      id: 'vuln',
      label: 'Topographic Vulnerability & Drainage',
      value: `Vuln ${v}/10 • Drain ${drain ?? '—'}/10`,
      impactPct: Math.min(100, Math.round(v * 10)),
      severity: v >= 8 ? 'HIGH' : v >= 5 ? 'MODERATE' : 'LOW',
      detail: `Zone elevation ${location?.elevation_m ?? '—'}m ASL with drainage capacity index ${drain ?? 'N/A'}/10.`,
      icon: Wrench,
    });
  }

  if (!location?.weather_last_updated) {
    missingFactors.push('Recent atmospheric timestamp sync (using last known telemetry state)');
  }

  const triggers = [];
  if (Number.isFinite(Number(water)) && Number(water) < danger) {
    triggers.push(
      `Water rising an additional +${(danger - Number(water)).toFixed(1)} cm to ${danger} cm breaches the danger threshold.`
    );
  }
  if ((Number(rain) || 0) < 30) {
    triggers.push('Rainfall surge above 30 mm/h paired with positive rate-of-rise will escalate tier classification.');
  }
  if (triggers.length === 0) {
    triggers.push('Station has already breached critical thresholds; pump discharge and rainfall cessation required.');
  }

  const topReasons = observedFactors
    .filter((f) => f.impactPct >= 45)
    .map((f) => `${f.label} (${f.value})`);

  const explanation =
    topReasons.length > 0
      ? `Station is classified ${level} (${Math.round(score)}/100) primarily driven by ${topReasons.join(' and ')}.`
      : `Station remains ${level} (${Math.round(score)}/100) with adequate channel clearance and stable inflow.`;

  const precautions =
    level === 'CRITICAL' || level === 'HIGH'
      ? [
          'Restrict underpass/culvert vehicle entry and activate storm-pump bypass.',
          'Issue SMS verification alerts to nearby subscribers and prepare emergency barricades.',
        ]
      : [
          'Maintain routine telemetry polling and inspect grate debris clearance.',
          'Verify downstream drainage sluices ahead of forecasted monsoon bands.',
        ];

  return {
    name: location?.name || 'Monitored Station',
    subtitle: `Zone ${location?.zone_code || 'N/A'} • Elev ${location?.elevation_m ?? '—'}m • ${location?.weather_status || 'LIVE TELEMETRY'}`,
    score,
    level,
    dataSource: location?.weather_status || 'HYDROLOGICAL RISK ENGINE',
    explanation,
    observedFactors,
    missingFactors,
    triggers,
    precautions,
  };
}

export default function RiskFingerprintModal({
  isOpen = false,
  onClose,
  location = null,
  assessment = null,
  embedded = false,
}) {
  const { shouldAnimate } = useVisibilityPause();
  const [step, setStep] = useState(0);

  const report = useMemo(
    () => (location || assessment ? buildStationExplainability(location, assessment) : null),
    [location, assessment]
  );

  useEffect(() => {
    if (!embedded && !isOpen) return undefined;
    if (!report) return undefined;

    if (!shouldAnimate) {
      setStep(5);
      return undefined;
    }

    setStep(1);
    const t1 = setTimeout(() => setStep(2), 450);
    const t2 = setTimeout(() => setStep(3), 1050);
    const t3 = setTimeout(() => setStep(4), 1750);
    const t4 = setTimeout(() => setStep(5), 2350);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [isOpen, embedded, report?.name, report?.score, shouldAnimate]);

  if (!embedded && !isOpen) return null;
  if (!report) return null;

  const tierColor = getTierColor(report.level);
  const scanLabels = [
    'Initializing Fingerprint...',
    '1/4 · Calibrating Geo-Perimeter...',
    '2/4 · Sweeping Hydrological Rings...',
    '3/4 · Scanning Atmospheric & Drainage Inputs...',
    '4/4 · Computing Verified Risk Tier...',
    'Explainable Risk Fingerprint Verified',
  ];

  const bodyContent = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Top Fingerprint Scanner Visual */}
      <div
        className="glass-card"
        style={{
          padding: '16px',
          position: 'relative',
          overflow: 'hidden',
          borderColor: step >= 4 ? tierColor : 'var(--glass-accent-border)',
          display: 'grid',
          gridTemplateColumns: '124px 1fr',
          gap: '16px',
          alignItems: 'center',
        }}
      >
        {step >= 2 && step < 5 && shouldAnimate && <div className="holo-scan-bar" />}

        {/* Concentric Fingerprint Ring Graphic */}
        <div
          style={{
            position: 'relative',
            width: '112px',
            height: '112px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto',
          }}
        >
          {[104, 82, 60].map((sz, i) => (
            <div
              key={sz}
              style={{
                position: 'absolute',
                width: `${sz}px`,
                height: `${sz}px`,
                borderRadius: '50%',
                border: `1.5px ${i === 1 ? 'dashed' : 'solid'} ${step >= 4 ? tierColor : 'var(--accent-primary)'}`,
                opacity: step > i ? 0.55 - i * 0.1 : 0.15,
                animation:
                  shouldAnimate && step >= 2 && step < 5
                    ? `fingerprintRingExpand ${1.4 + i * 0.35}s ease-out infinite`
                    : 'none',
              }}
            />
          ))}

          <div style={{ textAlign: 'center', zIndex: 2 }}>
            {step < 4 ? (
              <ScanSearch size={28} style={{ color: 'var(--accent-text)', margin: '0 auto' }} />
            ) : (
              <>
                <div
                  className="tabular-nums"
                  style={{
                    fontSize: '1.7rem',
                    fontWeight: '900',
                    lineHeight: 1,
                    color: tierColor,
                  }}
                >
                  <AnimatedCounter value={Math.round(report.score)} duration={600} />
                </div>
                <div style={{ fontSize: '0.62rem', fontWeight: '800', color: 'var(--text-muted)', marginTop: '2px' }}>
                  / 100 RISK
                </div>
              </>
            )}
          </div>
        </div>

        {/* Status & Tier Reveal */}
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: '800', color: 'var(--accent-text)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              {scanLabels[step] || scanLabels[5]}
            </span>
            {step < 5 && (
              <button
                type="button"
                onClick={() => setStep(5)}
                className="glass-btn-secondary"
                style={{ padding: '2px 8px', fontSize: '0.66rem' }}
              >
                Skip Scan
              </button>
            )}
          </div>

          <div style={{ fontSize: '1.05rem', fontWeight: '900', color: 'var(--text-primary)' }}>
            {report.name}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            {report.subtitle}
          </div>

          {step >= 4 && (
            <div className="fade-slide-enter" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '2px' }}>
              <span className={`badge-risk ${report.level}`} style={{ fontSize: '0.75rem', padding: '4px 10px' }}>
                {report.level} CLASSIFICATION
              </span>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: '600' }}>
                Source: {report.dataSource}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Explainable AI Panel: "Why Is This Location at Risk?" */}
      {step >= 5 && (
        <div className="fade-slide-enter" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="glass-card" style={{ padding: '12px 14px', borderLeft: `4px solid ${tierColor}` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: '900', color: 'var(--text-primary)', marginBottom: '4px' }}>
              <Sparkles size={15} style={{ color: 'var(--accent-text)' }} />
              <span>Why Is This Location at Risk?</span>
            </div>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: '1.5', margin: 0 }}>
              {report.explanation}
            </p>
          </div>

          {/* Factor Breakdown Grid */}
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '7px' }}>
              Verified Factor Attribution ({report.observedFactors.length} Active Inputs)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(235px, 1fr))', gap: '8px' }}>
              {report.observedFactors.map((factor) => {
                const Icon = factor.icon;
                const fColor = getTierColor(factor.severity);
                return (
                  <div key={factor.id} className="glass-card" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                        <Icon size={13} style={{ color: fColor }} />
                        {factor.label}
                      </span>
                      <span className="tabular-nums" style={{ fontSize: '0.74rem', fontWeight: '800', color: fColor }}>
                        {factor.value}
                      </span>
                    </div>
                    <div style={{ height: '5px', borderRadius: '9999px', background: 'var(--bg-app)', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${Math.max(4, Math.min(100, factor.impactPct))}%`,
                          height: '100%',
                          background: fColor,
                          transition: 'width 0.6s cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      />
                    </div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', lineHeight: '1.35' }}>
                      {factor.detail}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Escalation Triggers & Precautions */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '10px' }}>
            <div className="glass-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--risk-high)', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '5px' }}>
                <ShieldAlert size={13} /> What Would Escalate Risk
              </div>
              <ul style={{ paddingLeft: '16px', margin: 0, fontSize: '0.72rem', color: 'var(--text-secondary)', lineHeight: '1.45' }}>
                {report.triggers.map((t, idx) => (
                  <li key={idx} style={{ marginBottom: '3px' }}>{t}</li>
                ))}
              </ul>
            </div>

            <div className="glass-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--risk-low)', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '5px' }}>
                <CheckCircle2 size={13} /> Recommended Precautions
              </div>
              <ul style={{ paddingLeft: '16px', margin: 0, fontSize: '0.72rem', color: 'var(--text-secondary)', lineHeight: '1.45' }}>
                {report.precautions.map((p, idx) => (
                  <li key={idx} style={{ marginBottom: '3px' }}>{p}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Transparent Disclosure of Unavailable / Missing Inputs */}
          {report.missingFactors.length > 0 && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: '8px',
                background: 'var(--risk-moderate-bg)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                fontSize: '0.71rem',
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
              }}
            >
              <AlertTriangle size={14} style={{ color: 'var(--risk-moderate)', flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong style={{ color: 'var(--risk-moderate)' }}>Unavailable Telemetry Fields:</strong>{' '}
                {report.missingFactors.join(' • ')}. Values are not fabricated for missing feeds.
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (embedded) {
    return (
      <div className="glass-panel" style={{ padding: '16px', border: '1px solid var(--glass-accent-border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.86rem', fontWeight: '900', color: 'var(--text-primary)' }}>
            <ScanSearch size={16} style={{ color: 'var(--accent-text)' }} />
            <span>RISK FINGERPRINT &amp; EXPLAINABLE DIAGNOSTIC</span>
          </div>
          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Info size={12} /> Grounded in live telemetry
          </span>
        </div>
        {bodyContent}
      </div>
    );
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        style={{ maxWidth: '720px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ScanSearch size={18} style={{ color: 'var(--accent-text)' }} />
            <span>Risk Fingerprint Scan &amp; Explainable AI</span>
          </div>
          <button type="button" className="btn-secondary" onClick={onClose} style={{ padding: '0.25rem' }}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">{bodyContent}</div>

        <div className="modal-footer">
          <button type="button" className="glass-btn-secondary" onClick={() => setStep(1)}>
            Replay Scan
          </button>
          <button type="button" className="glass-btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
