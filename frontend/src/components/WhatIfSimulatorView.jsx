import React, { useState, useEffect } from 'react';
import {
  Sliders,
  RotateCcw,
  TrendingUp,
  CheckCircle2,
  Clock,
  Play,
  Pause,
} from 'lucide-react';
import { api } from '../services/api';
import { useVisibilityPause } from '../hooks/useVisibilityPause';

const PREDEFINED_SCENARIOS = [
  {
    id: 'normal_rain',
    title: 'Normal Rainfall Baseline',
    desc: 'Seasonal light showers (8 mm/h) with optimal storm-drain flow.',
    rain: 8,
    duration: 3,
    blockage: 5,
    water_level: 0.8,
  },
  {
    id: 'heavy_rain',
    title: 'Heavy Tropical Downpour',
    desc: 'Intense sustained precipitation (35 mm/h) for 2 hours with moderate leaf debris.',
    rain: 35,
    duration: 2,
    blockage: 25,
    water_level: 1.6,
  },
  {
    id: 'extreme_cloudburst',
    title: 'Extreme Monsoon Cloudburst',
    desc: 'Severe concentrated storm (70 mm/h) overwhelming street culverts.',
    rain: 70,
    duration: 2.5,
    blockage: 45,
    water_level: 2.4,
  },
  {
    id: 'drainage_blockage',
    title: 'Severe Drainage Grid Blockage',
    desc: 'Moderate rain (25 mm/h) compounded by 75% culvert siltation & trash blockage.',
    rain: 25,
    duration: 3,
    blockage: 75,
    water_level: 2.1,
  },
  {
    id: 'rapid_rise',
    title: 'Flash Flood Rapid Surge',
    desc: 'Upstream reservoir spillway discharge creating rapid river level surge.',
    rain: 50,
    duration: 1.5,
    blockage: 30,
    water_level: 3.2,
  },
  {
    id: 'catastrophic_combo',
    title: 'Extreme Rain + Drainage Failure',
    desc: 'Worst-case crisis: 85 mm/h downpour with 90% municipal pump & drain failure.',
    rain: 85,
    duration: 4,
    blockage: 90,
    water_level: 3.8,
  },
];

export default function WhatIfSimulatorView({
  onSyncWithDigitalTwin = () => {},
}) {
  const [selectedScenarioId, setSelectedScenarioId] = useState('extreme_cloudburst');

  // Scenario Parameters
  const [rainfallRate, setRainfallRate] = useState(70);
  const [rainfallDuration, setRainfallDuration] = useState(2.5);
  const [drainageBlockage, setDrainageBlockage] = useState(45);
  const [initialWaterLevel, setInitialWaterLevel] = useState(2.4);

  // Simulation Results & Timeline Playback
  const [simResults, setSimResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [timelineIdx, setTimelineIdx] = useState(0);
  const [isPlayingTimeline, setIsPlayingTimeline] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(1);
  const { isVisible } = useVisibilityPause();

  // Auto-run simulation on parameter adjustment
  useEffect(() => {
    let active = true;
    const runSimulation = async () => {
      try {
        setLoading(true);
        const res = await api.runWhatIfScenario({
          rainfall_intensity_mmh: rainfallRate,
          rainfall_duration_hours: rainfallDuration,
          drainage_blockage_pct: drainageBlockage,
          initial_water_level_m: initialWaterLevel,
        });
        if (active) {
          setSimResults(res);
          setTimelineIdx(0);
          setLoading(false);
          onSyncWithDigitalTwin(rainfallRate);
        }
      } catch (err) {
        console.error('What-If simulation failed:', err);
        if (active) setLoading(false);
      }
    };
    runSimulation();
    return () => { active = false; };
  }, [rainfallRate, rainfallDuration, drainageBlockage, initialWaterLevel]);

  const timeline = simResults?.timeline || [];

  useEffect(() => {
    if (!isPlayingTimeline || !isVisible || timeline.length <= 1) return undefined;
    const interval = setInterval(() => {
      setTimelineIdx((prev) => {
        if (prev + 1 >= timeline.length) {
          setIsPlayingTimeline(false);
          return prev;
        }
        return prev + 1;
      });
    }, Math.round(900 / playSpeed));
    return () => clearInterval(interval);
  }, [isPlayingTimeline, isVisible, playSpeed, timeline.length]);

  const applyPredefinedScenario = (sc) => {
    setSelectedScenarioId(sc.id);
    setRainfallRate(sc.rain);
    setRainfallDuration(sc.duration);
    setDrainageBlockage(sc.blockage);
    setInitialWaterLevel(sc.water_level);
    setIsPlayingTimeline(false);
  };

  const getRiskBadgeColor = (category) => {
    switch (category) {
      case 'CRITICAL': return { background: 'var(--risk-critical-bg)', borderColor: 'var(--risk-critical)', color: 'var(--risk-critical)' };
      case 'HIGH': return { background: 'var(--risk-high-bg)', borderColor: 'var(--risk-high)', color: 'var(--risk-high)' };
      case 'MODERATE': return { background: 'var(--risk-moderate-bg)', borderColor: 'var(--risk-moderate)', color: 'var(--risk-moderate)' };
      default: return { background: 'var(--risk-low-bg)', borderColor: 'var(--risk-low)', color: 'var(--risk-low)' };
    }
  };

  const baselineStep = timeline[0] || {
    hour: 0,
    rainfall_rate_mmh: rainfallRate,
    inundation_depth_cm: 0,
    risk_score: 0,
  };
  const activeStep = timeline[Math.min(timelineIdx, Math.max(0, timeline.length - 1))] || baselineStep;
  const zoneRadius = Math.min(44, 10 + Math.sqrt(Math.max(0, activeStep.inundation_depth_cm || 0)) * 4.2);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Banner */}
      <div
        className="glass-panel"
        style={{
          border: '1px solid var(--glass-accent-border)',
          padding: '22px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--accent-text)', fontWeight: '800', fontSize: '1.2rem' }}>
            <Sliders size={22} />
            WHAT-IF FLOOD SCENARIO SIMULATOR
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Model catastrophic precipitation, culvert silting, and rapid surge dynamics in real-time.
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            type="button"
            onClick={() => applyPredefinedScenario(PREDEFINED_SCENARIOS[0])}
            className="glass-btn-secondary"
            style={{ whiteSpace: 'nowrap' }}
          >
            <RotateCcw size={14} /> Reset Baseline
          </button>
        </div>
      </div>

      {/* Predefined Scenarios Selector Grid */}
      <div>
        <div style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '10px' }}>
          SELECT PREDEFINED DISASTER BENCHMARK:
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
          {PREDEFINED_SCENARIOS.map((sc) => {
            const isSelected = selectedScenarioId === sc.id;
            return (
              <div
                key={sc.id}
                onClick={() => applyPredefinedScenario(sc)}
                className="glass-panel interactive-card-lift"
                style={{
                  background: isSelected ? 'var(--accent-soft)' : 'var(--glass-bg)',
                  border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--glass-border)',
                  borderRadius: '12px',
                  padding: '14px',
                  cursor: 'pointer',
                  boxShadow: isSelected ? '0 0 16px var(--accent-glow)' : 'var(--glass-shadow)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <div style={{ fontWeight: '800', fontSize: '0.88rem', color: isSelected ? 'var(--accent-text)' : 'var(--text-primary)' }}>
                    {sc.title}
                  </div>
                  {isSelected && <CheckCircle2 size={16} style={{ color: 'var(--accent-text)' }} />}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                  {sc.desc}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Controls & Live Projection Output */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
        {/* Scenario Parameter Sliders */}
        <div className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sliders size={18} style={{ color: 'var(--accent-text)' }} /> Hydraulic Input Parameters
          </div>

          {/* Rainfall Intensity */}
          <div style={{ marginBottom: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
              <span>Rainfall Intensity:</span>
              <span className="tabular-nums" style={{ fontWeight: '800', color: 'var(--accent-text)' }}>{rainfallRate} mm/h</span>
            </div>
            <input
              type="range"
              min="0"
              max="120"
              step="5"
              value={rainfallRate}
              onChange={(e) => {
                setSelectedScenarioId('custom');
                setRainfallRate(parseFloat(e.target.value));
              }}
              style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
            />
          </div>

          {/* Rainfall Duration */}
          <div style={{ marginBottom: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
              <span>Rainfall Duration:</span>
              <span className="tabular-nums" style={{ fontWeight: '800', color: 'var(--accent-text)' }}>{rainfallDuration} hours</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="8"
              step="0.5"
              value={rainfallDuration}
              onChange={(e) => {
                setSelectedScenarioId('custom');
                setRainfallDuration(parseFloat(e.target.value));
              }}
              style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
            />
          </div>

          {/* Drainage Blockage */}
          <div style={{ marginBottom: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
              <span>Drainage Silt / Trash Blockage:</span>
              <span className="tabular-nums" style={{ fontWeight: '800', color: drainageBlockage > 50 ? 'var(--risk-critical)' : 'var(--risk-moderate)' }}>{drainageBlockage}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={drainageBlockage}
              onChange={(e) => {
                setSelectedScenarioId('custom');
                setDrainageBlockage(parseFloat(e.target.value));
              }}
              style={{ width: '100%', accentColor: drainageBlockage > 50 ? 'var(--risk-critical)' : 'var(--risk-moderate)' }}
            />
          </div>

          {/* Initial Water Level */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
              <span>Baseline River/Canal Water Level:</span>
              <span className="tabular-nums" style={{ fontWeight: '800', color: 'var(--accent-text)' }}>{initialWaterLevel} m</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="5.0"
              step="0.1"
              value={initialWaterLevel}
              onChange={(e) => {
                setSelectedScenarioId('custom');
                setInitialWaterLevel(parseFloat(e.target.value));
              }}
              style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
            />
          </div>
        </div>

        {/* Projected Risk Outcome */}
        <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <TrendingUp size={18} style={{ color: 'var(--accent-text)' }} /> Projected Scenario Impact {loading ? '(Updating...)' : ''}
            </div>

            {simResults && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '18px' }}>
                <div className="glass-card" style={{ padding: '14px' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '700' }}>PREDICTED RISK SCORE</div>
                  <div className="tabular-nums" style={{ fontSize: '1.6rem', fontWeight: '800', color: 'var(--accent-text)', marginTop: '4px' }}>
                    {simResults.predicted_risk_score} / 100
                  </div>
                  <div style={{ marginTop: '6px' }}>
                    <span
                      style={{
                        ...getRiskBadgeColor(simResults.risk_category),
                        padding: '3px 8px',
                        borderRadius: '6px',
                        fontSize: '0.72rem',
                        fontWeight: '800',
                        border: `1px solid ${getRiskBadgeColor(simResults.risk_category).borderColor}`,
                      }}
                    >
                      {simResults.risk_category} RISK
                    </span>
                  </div>
                </div>

                <div className="glass-card" style={{ padding: '14px' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '700' }}>ESTIMATED WATER DEPTH</div>
                  <div className="tabular-nums" style={{ fontSize: '1.6rem', fontWeight: '800', color: simResults.estimated_inundation_depth_cm > 40 ? 'var(--risk-critical)' : 'var(--risk-high)', marginTop: '4px' }}>
                    {simResults.estimated_inundation_depth_cm} cm
                  </div>
                  <div className="tabular-nums" style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                    Peak Level: {simResults.peak_water_level_m}m
                  </div>
                </div>
              </div>
            )}

            {/* Affected Roads */}
            <div style={{ marginBottom: '12px' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '8px' }}>
                POTENTIALLY IMPASSABLE ROADS:
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {simResults?.affected_roads?.length > 0 ? (
                  simResults.affected_roads.map((r, idx) => (
                    <div key={idx} style={{ background: 'var(--risk-critical-bg)', border: '1px solid rgba(239, 68, 68, 0.35)', padding: '8px 12px', borderRadius: '8px', fontSize: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{r.name}</span>
                      <span style={{ color: 'var(--risk-critical)', fontWeight: '800' }}>{r.status}</span>
                    </div>
                  ))
                ) : (
                  <div style={{ color: 'var(--risk-low)', fontSize: '0.75rem', fontWeight: '600' }}>All major arterials predicted clear.</div>
                )}
              </div>
            </div>
          </div>

          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontStyle: 'italic', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
            * Academic illustrative model (SIMULATED): Inundation depths are parameterized mathematical estimations.
          </div>
        </div>
      </div>

      {/* Interactive Flood Timeline Playback + Flood-Zone Expansion + Before/After Comparison */}
      {timeline.length > 0 && (
        <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={18} style={{ color: 'var(--accent-text)' }} />
                <span>6-Hour Predictive Inundation Timeline Playback</span>
                <span style={{ fontSize: '0.66rem', fontWeight: '800', padding: '2px 7px', borderRadius: '5px', background: 'var(--accent-soft)', color: 'var(--accent-text)', border: '1px solid var(--glass-accent-border)' }}>
                  SIMULATED
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  if (timelineIdx >= timeline.length - 1) setTimelineIdx(0);
                  setIsPlayingTimeline((p) => !p);
                }}
                className="glass-btn-primary"
                style={{ padding: '6px 12px', fontSize: '0.75rem' }}
              >
                {isPlayingTimeline ? <Pause size={13} /> : <Play size={13} />}
                <span>{isPlayingTimeline ? 'Pause' : 'Play Timeline'}</span>
              </button>

              {[0.5, 1, 2].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPlaySpeed(spd)}
                  className={playSpeed === spd ? 'glass-btn-primary' : 'glass-btn-secondary'}
                  style={{ padding: '4px 8px', fontSize: '0.7rem' }}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>

          {/* Scrubber & Expanding Zone Visualizer + Before vs After */}
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, 130px) 1fr', gap: '16px', alignItems: 'center' }}>
            {/* Flood Zone Expansion Footprint SVG */}
            <div className="glass-card" style={{ padding: '10px', textAlign: 'center' }}>
              <svg width="104" height="104" viewBox="0 0 104 104" style={{ margin: '0 auto', display: 'block' }} aria-label="Simulated flood spread footprint">
                <circle cx="52" cy="52" r="46" fill="none" stroke="var(--border-subtle)" strokeDasharray="3 3" />
                <circle cx="52" cy="52" r="28" fill="none" stroke="var(--border-subtle)" strokeDasharray="2 3" />
                <circle
                  cx="52"
                  cy="52"
                  r={zoneRadius}
                  fill={activeStep.inundation_depth_cm > 40 ? 'rgba(239,68,68,0.34)' : 'rgba(14,165,233,0.32)'}
                  stroke={activeStep.inundation_depth_cm > 40 ? '#ef4444' : 'var(--accent-primary)'}
                  strokeWidth="2"
                  style={{ transition: 'r 0.45s cubic-bezier(0.22, 1, 0.36, 1)' }}
                />
                <circle cx="52" cy="52" r="4" fill="var(--accent-primary)" />
              </svg>
              <div className="tabular-nums" style={{ fontSize: '0.66rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                Spread at +{activeStep.hour}h
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span className="tabular-nums" style={{ fontSize: '0.76rem', fontWeight: '800', color: 'var(--accent-text)', minWidth: '64px' }}>
                  Hour +{activeStep.hour}h
                </span>
                <input
                  type="range"
                  aria-label="Scrub flood scenario timeline"
                  min="0"
                  max={Math.max(0, timeline.length - 1)}
                  step="1"
                  value={timelineIdx}
                  onChange={(e) => {
                    setIsPlayingTimeline(false);
                    setTimelineIdx(Number(e.target.value));
                  }}
                  style={{ flex: 1, accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                />
              </div>

              {/* Before vs After Comparison */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
                <div className="glass-card" style={{ padding: '10px 12px' }}>
                  <div style={{ fontSize: '0.66rem', fontWeight: '700', color: 'var(--text-muted)' }}>BEFORE (+0h BASELINE)</div>
                  <div className="tabular-nums" style={{ fontSize: '0.96rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '2px' }}>
                    {baselineStep.inundation_depth_cm} cm · Risk {baselineStep.risk_score}
                  </div>
                </div>
                <div className="glass-card" style={{ padding: '10px 12px', borderColor: 'var(--glass-accent-border)' }}>
                  <div style={{ fontSize: '0.66rem', fontWeight: '700', color: 'var(--accent-text)' }}>AFTER (+{activeStep.hour}h SIMULATED)</div>
                  <div className="tabular-nums" style={{ fontSize: '0.96rem', fontWeight: '800', color: activeStep.inundation_depth_cm > 40 ? 'var(--risk-critical)' : 'var(--risk-high)', marginTop: '2px' }}>
                    {activeStep.inundation_depth_cm} cm · Risk {activeStep.risk_score}
                  </div>
                </div>
                <div className="glass-card" style={{ padding: '10px 12px' }}>
                  <div style={{ fontSize: '0.66rem', fontWeight: '700', color: 'var(--text-muted)' }}>NET SURGE DELTA</div>
                  <div className="tabular-nums" style={{ fontSize: '0.96rem', fontWeight: '800', color: 'var(--risk-moderate)', marginTop: '2px' }}>
                    +{(Number(activeStep.inundation_depth_cm) - Number(baselineStep.inundation_depth_cm)).toFixed(1)} cm
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
            {timeline.map((step, idx) => {
              const isCurrent = idx === timelineIdx;
              return (
                <div
                  key={step.hour}
                  onClick={() => {
                    setIsPlayingTimeline(false);
                    setTimelineIdx(idx);
                  }}
                  className="glass-card interactive-card-lift"
                  style={{
                    padding: '12px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    borderColor: isCurrent ? 'var(--accent-primary)' : undefined,
                    background: isCurrent ? 'var(--accent-soft)' : undefined,
                    boxShadow: isCurrent ? '0 0 14px var(--accent-glow)' : undefined,
                  }}
                >
                  <div className="tabular-nums" style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--accent-text)', marginBottom: '4px' }}>
                    +{step.hour}h 00m
                  </div>
                  <div className="tabular-nums" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Rain: {step.rainfall_rate_mmh} mm/h
                  </div>
                  <div
                    className="tabular-nums"
                    style={{
                      fontSize: '0.95rem',
                      fontWeight: '800',
                      color: step.inundation_depth_cm > 40 ? 'var(--risk-critical)' : step.inundation_depth_cm > 10 ? 'var(--risk-high)' : 'var(--risk-low)',
                      margin: '4px 0',
                    }}
                  >
                    {step.inundation_depth_cm} cm
                  </div>
                  <div className="tabular-nums" style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                    Risk: {step.risk_score}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

