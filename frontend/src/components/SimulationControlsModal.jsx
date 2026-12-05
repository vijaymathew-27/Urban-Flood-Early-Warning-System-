import React, { useState, useEffect } from 'react';
import { X, Play, RefreshCw, CloudLightning, CloudRain, Sun, RotateCcw, AlertTriangle, CheckCircle2, Activity } from 'lucide-react';
import { api } from '../services/api';

export default function SimulationControlsModal({ isOpen, onClose, onScenarioTriggered, locations = [] }) {
  const [scenarios, setScenarios] = useState([]);
  const [selectedScenario, setSelectedScenario] = useState('monsoon_cloudburst');
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);
  const [statusType, setStatusType] = useState('success');
  const [impactInputs, setImpactInputs] = useState({ rainfall_rate_mm_h: 40, cumulative_3h_mm: 50, water_level_cm: 100, rate_of_rise_cm_h: 20, affected_area_km2: 1 });
  const [impactResult, setImpactResult] = useState(null);
  const [impactLoading, setImpactLoading] = useState(false);
  const [impactError, setImpactError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      api.getSimulationScenarios()
        .then((data) => setScenarios(data))
        .catch((err) => console.error('Failed to load scenarios:', err));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleInject = async (scenarioId) => {
    setLoading(true);
    setStatusMessage(null);
    try {
      const targetId = selectedLocationId ? parseInt(selectedLocationId, 10) : null;
      const res = await api.injectSimulationScenario({
        scenario: scenarioId || selectedScenario,
        location_id: targetId || null,
      });

      setStatusType('success');
      setStatusMessage(res.data?.message || 'Scenario injected successfully!');
      if (onScenarioTriggered) {
        await onScenarioTriggered();
      }
    } catch (err) {
      setStatusType('error');
      setStatusMessage(err.message || 'Failed to inject simulation scenario.');
    } finally {
      setLoading(false);
    }
  };

  const handleImpactEstimate = async () => {
    if (!selectedLocationId) {
      setImpactError('Choose a monitored area to estimate its impact.');
      return;
    }
    setImpactLoading(true);
    setImpactError(null);
    try {
      const response = await api.estimateAreaImpact({
        location_id: Number(selectedLocationId),
        ...Object.fromEntries(Object.entries(impactInputs).map(([key, value]) => [key, Number(value)])),
      });
      setImpactResult(response.data);
    } catch (err) {
      setImpactError(err.message || 'Could not estimate area impact.');
    } finally {
      setImpactLoading(false);
    }
  };

  const updateImpactInput = (event) => {
    const { name, value } = event.target;
    setImpactInputs((current) => ({ ...current, [name]: value }));
  };

  const handleReset = async () => {
    setLoading(true);
    setStatusMessage(null);
    try {
      const res = await api.resetSimulation();
      setStatusType('success');
      setStatusMessage(res.data?.message || 'System reset to nominal dry baseline.');
      if (onScenarioTriggered) {
        await onScenarioTriggered();
      }
    } catch (err) {
      setStatusType('error');
      setStatusMessage(err.message || 'Failed to reset simulation.');
    } finally {
      setLoading(false);
    }
  };

  const getScenarioIcon = (id) => {
    switch (id) {
      case 'monsoon_cloudburst':
        return <CloudLightning size={20} style={{ color: 'var(--risk-critical)' }} />;
      case 'moderate_storm':
        return <CloudRain size={20} style={{ color: 'var(--risk-high)' }} />;
      case 'receding_water':
        return <Sun size={20} style={{ color: 'var(--color-primary-light)' }} />;
      case 'reset_baseline':
        return <RotateCcw size={20} style={{ color: 'var(--risk-low)' }} />;
      default:
        return <Play size={20} />;
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: '680px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CloudLightning size={20} style={{ color: '#f59e0b' }} />
            <span>Viva Demonstration — Simulation Injector</span>
          </div>
          <button className="btn-secondary" onClick={onClose} style={{ padding: '0.2rem' }}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '1.25rem', lineHeight: '1.4' }}>
            Allows evaluators and professors to trigger instant weather and hydrological events.
            Observe real-time telemetry changes, multi-factor risk estimation, automated rate-of-rise threat alarms, and auto-de-escalation without waiting.
          </p>

          {/* Quick 1-Click Scenario Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', marginBottom: '1.25rem' }}>
            {scenarios.map((sc) => {
              const isSelected = selectedScenario === sc.id;
              return (
                <div
                  key={sc.id}
                  onClick={() => setSelectedScenario(sc.id)}
                  style={{
                    background: isSelected ? 'rgba(56, 189, 248, 0.12)' : 'var(--bg-card)',
                    border: `1px solid ${isSelected ? 'var(--color-primary-light)' : 'var(--border-subtle)'}`,
                    borderRadius: '8px',
                    padding: '0.9rem',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    position: 'relative',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      {getScenarioIcon(sc.id)}
                      <span style={{ fontWeight: '600', fontSize: '0.88rem', color: 'var(--text-primary)' }}>{sc.name}</span>
                    </div>
                    <span className={`badge-risk ${sc.severity}`} style={{ fontSize: '0.65rem' }}>
                      {sc.severity}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', margin: '0 0 0.5rem 0', lineHeight: '1.3' }}>
                    {sc.description}
                  </p>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Target: <strong>{sc.target_location}</strong></span>
                    <button
                      className={sc.id === 'monsoon_cloudburst' ? 'btn-primary' : 'btn-secondary'}
                      style={{ padding: '0.2rem 0.6rem', fontSize: '0.72rem' }}
                      disabled={loading}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedScenario(sc.id);
                        handleInject(sc.id);
                      }}
                    >
                      {loading ? 'Injecting...' : 'Inject Now'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Optional Pinpoint Station Selector */}
          <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '0.85rem', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-primary)' }}>Target Specific Monitoring Station (Optional)</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Used by scenario injection and area impact estimate</div>
              </div>
              <select
                className="form-input"
                style={{ width: '220px', padding: '0.4rem' }}
                value={selectedLocationId}
                onChange={(e) => setSelectedLocationId(e.target.value)}
              >
                <option value="">Default Scenario Target</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.zone_code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <section style={{ border: '1px solid var(--border-subtle)', borderRadius: 8, padding: '1rem', marginBottom: '1rem', background: 'var(--glass-bg-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
              <Activity size={17} style={{ color: 'var(--accent-text)' }} />
              <strong style={{ color: 'var(--text-primary)', fontSize: '0.9rem' }}>Affected Area Impact Simulation</strong>
            </div>
            <p style={{ fontSize: '0.73rem', color: 'var(--text-muted)', margin: '0 0 0.8rem' }}>Estimate relative exposure for the selected monitored area. This is a screening model, not a forecast of real damage.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.65rem' }}>
              {[
                ['rainfall_rate_mm_h', 'Rainfall (mm/h)', 0, 500],
                ['cumulative_3h_mm', '3h rain (mm)', 0, 1500],
                ['water_level_cm', 'Water level (cm)', 0, 2000],
                ['rate_of_rise_cm_h', 'Rise rate (cm/h)', -500, 500],
                ['affected_area_km2', 'Area (km²)', 0.01, 500],
              ].map(([name, label, min, max]) => (
                <label key={name} className="form-group" style={{ margin: 0, fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                  {label}
                  <input className="form-input" type="number" name={name} min={min} max={max} step={name === 'affected_area_km2' ? 0.1 : 1} value={impactInputs[name]} onChange={updateImpactInput} style={{ marginTop: '0.25rem', padding: '0.4rem' }} />
                </label>
              ))}
              <button className="btn-primary" onClick={handleImpactEstimate} disabled={impactLoading || !selectedLocationId} style={{ alignSelf: 'end', justifyContent: 'center', minHeight: 36 }}>
                {impactLoading ? 'Estimating…' : 'Estimate Impact'}
              </button>
            </div>
            {impactError && <div style={{ color: 'var(--risk-critical)', fontSize: '0.76rem', marginTop: '0.65rem' }}>{impactError}</div>}
            {impactResult && (
              <div style={{ marginTop: '0.85rem', padding: '0.85rem', borderRadius: 6, background: 'var(--accent-soft)', border: '1px solid var(--glass-accent-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>{impactResult.location_name} · Impact {impactResult.impact_index}/100</strong>
                  <span className={`badge-risk ${impactResult.impact_level}`}>{impactResult.impact_level}</span>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.4rem' }}>
                  Flood risk {impactResult.risk_score}/100 ({impactResult.risk_level}) · Estimated exposed area {impactResult.estimated_exposed_area_km2} of {impactResult.affected_area_km2} km² ({impactResult.estimated_exposed_area_pct}%) · {impactResult.proxy_exposure_units} proxy exposure units
                </div>
                <ul style={{ fontSize: '0.68rem', color: 'var(--text-muted)', paddingLeft: '1.1rem', margin: '0.6rem 0 0' }}>
                  {impactResult.assumptions.map((assumption) => <li key={assumption}>{assumption}</li>)}
                </ul>
              </div>
            )}
          </section>

          {/* Action Feedback Banner */}
          {statusMessage && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.75rem 1rem',
                borderRadius: '6px',
                fontSize: '0.82rem',
                marginBottom: '1rem',
                background: statusType === 'success' ? 'var(--risk-low-bg)' : 'var(--risk-critical-bg)',
                border: `1px solid ${statusType === 'success' ? 'var(--risk-low)' : 'var(--risk-critical)'}`,
                color: statusType === 'success' ? 'var(--risk-low)' : 'var(--risk-critical)',
              }}
            >
              {statusType === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              <span>{statusMessage}</span>
            </div>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button
            className="btn-secondary"
            onClick={handleReset}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-muted)' }}
          >
            <RotateCcw size={14} />
            <span>Reset All Stations to Dry Baseline</span>
          </button>

          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button className="btn-secondary" onClick={onClose}>
              Close
            </button>
            <button
              className="btn-primary"
              disabled={loading}
              onClick={() => handleInject(selectedScenario)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <Play size={14} />
              <span>{loading ? 'Injecting...' : 'Inject Selected Scenario'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
