import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Play,
  RotateCcw,
  AlertTriangle,
  CloudRain,
  Droplets,
  Layers,
  ArrowRight,
  TrendingUp,
  ShieldAlert,
  Compass,
  CheckCircle2,
  Calendar,
  Clock
} from 'lucide-react';
import { api } from '../services/api';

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

  // Simulation Results
  const [simResults, setSimResults] = useState(null);
  const [loading, setLoading] = useState(false);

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

  const applyPredefinedScenario = (sc) => {
    setSelectedScenarioId(sc.id);
    setRainfallRate(sc.rain);
    setRainfallDuration(sc.duration);
    setDrainageBlockage(sc.blockage);
    setInitialWaterLevel(sc.water_level);
  };

  const getRiskBadgeColor = (category) => {
    switch (category) {
      case 'CRITICAL': return { bg: 'rgba(239, 68, 68, 0.2)', border: '#ef4444', text: '#ef4444' };
      case 'HIGH': return { bg: 'rgba(249, 115, 22, 0.2)', border: '#f97316', text: '#f97316' };
      case 'MODERATE': return { bg: 'rgba(234, 179, 8, 0.2)', border: '#eab308', text: '#eab308' };
      default: return { bg: 'rgba(34, 197, 94, 0.2)', border: '#22c55e', text: '#22c55e' };
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Top Banner */}
      <div style={{ background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(6, 11, 19, 0.98))', border: '1px solid rgba(0, 245, 255, 0.3)', borderRadius: '16px', padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#00f5ff', fontWeight: '800', fontSize: '1.25rem' }}>
            <Sliders size={22} />
            WHAT-IF FLOOD SCENARIO SIMULATOR
          </div>
          <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: '4px' }}>
            Model catastrophic precipitation, culvert silting, and rapid surge dynamics in real-time.
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            onClick={() => applyPredefinedScenario(PREDEFINED_SCENARIOS[0])}
            style={{ background: 'rgba(255, 255, 255, 0.08)', border: '1px solid rgba(255, 255, 255, 0.2)', color: '#fff', padding: '8px 16px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}
          >
            <RotateCcw size={14} /> Reset Baseline
          </button>
        </div>
      </div>

      {/* Predefined Scenarios Selector Grid */}
      <div>
        <div style={{ fontSize: '0.88rem', fontWeight: '700', color: '#e2e8f0', marginBottom: '10px' }}>
          SELECT PREDEFINED DISASTER BENCHMARK:
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
          {PREDEFINED_SCENARIOS.map((sc) => {
            const isSelected = selectedScenarioId === sc.id;
            return (
              <div
                key={sc.id}
                onClick={() => applyPredefinedScenario(sc)}
                style={{
                  background: isSelected ? 'rgba(0, 245, 255, 0.12)' : 'rgba(15, 23, 42, 0.75)',
                  border: isSelected ? '1px solid #00f5ff' : '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '12px',
                  padding: '14px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  boxShadow: isSelected ? '0 0 16px rgba(0, 245, 255, 0.2)' : 'none'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <div style={{ fontWeight: '700', fontSize: '0.88rem', color: isSelected ? '#00f5ff' : '#fff' }}>
                    {sc.title}
                  </div>
                  {isSelected && <CheckCircle2 size={16} color="#00f5ff" />}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#94a3b8', lineHeight: '1.4' }}>
                  {sc.desc}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Controls & Live Projection Output */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
        
        {/* Scenario Parameter Sliders */}
        <div style={{ background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255, 255, 255, 0.12)', borderRadius: '16px', padding: '20px' }}>
          <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#fff', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sliders size={18} color="#00f5ff" /> Hydraulic Input Parameters
          </div>

          {/* Rainfall Intensity */}
          <div style={{ marginBottom: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#cbd5e1', marginBottom: '6px' }}>
              <span>Rainfall Intensity:</span>
              <span style={{ fontWeight: '700', color: '#00f5ff' }}>{rainfallRate} mm/h</span>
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
              style={{ width: '100%', accentColor: '#00f5ff' }}
            />
          </div>

          {/* Rainfall Duration */}
          <div style={{ marginBottom: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#cbd5e1', marginBottom: '6px' }}>
              <span>Rainfall Duration:</span>
              <span style={{ fontWeight: '700', color: '#00f5ff' }}>{rainfallDuration} hours</span>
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
              style={{ width: '100%', accentColor: '#00f5ff' }}
            />
          </div>

          {/* Drainage Blockage */}
          <div style={{ marginBottom: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#cbd5e1', marginBottom: '6px' }}>
              <span>Drainage Silt / Trash Blockage:</span>
              <span style={{ fontWeight: '700', color: drainageBlockage > 50 ? '#ef4444' : '#eab308' }}>{drainageBlockage}%</span>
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
              style={{ width: '100%', accentColor: drainageBlockage > 50 ? '#ef4444' : '#eab308' }}
            />
          </div>

          {/* Initial Water Level */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#cbd5e1', marginBottom: '6px' }}>
              <span>Baseline River/Canal Water Level:</span>
              <span style={{ fontWeight: '700', color: '#00f5ff' }}>{initialWaterLevel} m</span>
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
              style={{ width: '100%', accentColor: '#00f5ff' }}
            />
          </div>
        </div>

        {/* Projected Risk Outcome */}
        <div style={{ background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255, 255, 255, 0.12)', borderRadius: '16px', padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#fff', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <TrendingUp size={18} color="#00f5ff" /> Projected Scenario Impact
            </div>

            {simResults && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '18px' }}>
                <div style={{ background: 'rgba(6, 11, 19, 0.65)', padding: '14px', borderRadius: '10px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>PREDICTED RISK SCORE</div>
                  <div style={{ fontSize: '1.6rem', fontWeight: '800', color: '#00f5ff', marginTop: '4px' }}>
                    {simResults.predicted_risk_score} / 100
                  </div>
                  <div style={{ marginTop: '6px' }}>
                    <span style={{
                      ...getRiskBadgeColor(simResults.risk_category),
                      padding: '3px 8px',
                      borderRadius: '6px',
                      fontSize: '0.72rem',
                      fontWeight: '700',
                      border: `1px solid ${getRiskBadgeColor(simResults.risk_category).border}`
                    }}>
                      {simResults.risk_category} RISK
                    </span>
                  </div>
                </div>

                <div style={{ background: 'rgba(6, 11, 19, 0.65)', padding: '14px', borderRadius: '10px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>ESTIMATED WATER DEPTH</div>
                  <div style={{ fontSize: '1.6rem', fontWeight: '800', color: simResults.estimated_inundation_depth_cm > 40 ? '#ef4444' : '#f97316', marginTop: '4px' }}>
                    {simResults.estimated_inundation_depth_cm} cm
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '6px' }}>
                    Peak Level: {simResults.peak_water_level_m}m
                  </div>
                </div>
              </div>
            )}

            {/* Affected Roads */}
            <div style={{ marginBottom: '12px' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: '700', color: '#94a3b8', marginBottom: '8px' }}>
                POTENTIALLY IMPASSABLE ROADS:
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {simResults?.affected_roads?.length > 0 ? (
                  simResults.affected_roads.map((r, idx) => (
                    <div key={idx} style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', padding: '8px 12px', borderRadius: '8px', fontSize: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: '600', color: '#e2e8f0' }}>{r.name}</span>
                      <span style={{ color: '#ef4444', fontWeight: '700' }}>{r.status}</span>
                    </div>
                  ))
                ) : (
                  <div style={{ color: '#22c55e', fontSize: '0.75rem' }}>✓ All major arterials predicted clear.</div>
                )}
              </div>
            </div>
          </div>

          <div style={{ fontSize: '0.7rem', color: '#64748b', fontStyle: 'italic', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '10px' }}>
            * Academic illustrative model: Inundation depths are parameterized mathematical estimations.
          </div>
        </div>

      </div>

      {/* Risk Progression Timeline Chart */}
      {simResults?.timeline && (
        <div style={{ background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255, 255, 255, 0.12)', borderRadius: '16px', padding: '20px' }}>
          <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#fff', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={18} color="#00f5ff" /> 6-Hour Predictive Inundation Timeline
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
            {simResults.timeline.map((step) => (
              <div key={step.hour} style={{ background: 'rgba(6, 11, 19, 0.7)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '10px', padding: '12px', textAlign: 'center' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: '700', color: '#00f5ff', marginBottom: '4px' }}>
                  +{step.hour}h 00m
                </div>
                <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Rain: {step.rainfall_rate_mmh} mm/h</div>
                <div style={{ fontSize: '0.95rem', fontWeight: '800', color: step.inundation_depth_cm > 40 ? '#ef4444' : (step.inundation_depth_cm > 10 ? '#f97316' : '#22c55e'), margin: '4px 0' }}>
                  {step.inundation_depth_cm} cm
                </div>
                <div style={{ fontSize: '0.68rem', color: '#cbd5e1' }}>Risk: {step.risk_score}</div>
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  );
}
