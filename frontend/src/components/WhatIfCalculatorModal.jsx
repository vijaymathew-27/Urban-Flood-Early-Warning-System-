import React, { useState } from 'react';
import { X, Play, Calculator } from 'lucide-react';
import { api } from '../services/api';

export default function WhatIfCalculatorModal({ isOpen, onClose }) {
  const [inputs, setInputs] = useState({
    rainfall_rate_mm_h: 40.0,
    cumulative_3h_mm: 50.0,
    water_level_cm: 105.0,
    danger_water_level_cm: 110.0,
    rate_of_rise_cm_h: 22.0,
    vulnerability_index: 8.5,
  });

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setInputs((prev) => ({
      ...prev,
      [name]: parseFloat(value) || 0,
    }));
  };

  const handleCalculate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.calculateWhatIfRisk(inputs);
      setResult(res);
    } catch (err) {
      setError(err.message || 'Calculation error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Calculator size={18} style={{ color: 'var(--color-primary-light)' }} />
            <span>Flood Risk Estimation — What-If Simulator</span>
          </div>
          <button className="btn-secondary" onClick={onClose} style={{ padding: '0.2rem' }}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            Adjust hypothetical rainfall and sensor conditions to evaluate real-time multi-factor risk estimation without modifying the database.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
            <div className="form-group">
              <label className="form-label">Current Rainfall (mm/h)</label>
              <input
                type="number"
                name="rainfall_rate_mm_h"
                value={inputs.rainfall_rate_mm_h}
                onChange={handleChange}
                className="form-input"
                step="5"
                min="0"
              />
            </div>

            <div className="form-group">
              <label className="form-label">3-Hour Accumulation (mm)</label>
              <input
                type="number"
                name="cumulative_3h_mm"
                value={inputs.cumulative_3h_mm}
                onChange={handleChange}
                className="form-input"
                step="5"
                min="0"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Water Level (cm)</label>
              <input
                type="number"
                name="water_level_cm"
                value={inputs.water_level_cm}
                onChange={handleChange}
                className="form-input"
                step="5"
                min="0"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Danger Level Mark (cm)</label>
              <input
                type="number"
                name="danger_water_level_cm"
                value={inputs.danger_water_level_cm}
                onChange={handleChange}
                className="form-input"
                step="5"
                min="10"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Rate of Rise (cm/h)</label>
              <input
                type="number"
                name="rate_of_rise_cm_h"
                value={inputs.rate_of_rise_cm_h}
                onChange={handleChange}
                className="form-input"
                step="2"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Site Vulnerability Index (1-10)</label>
              <input
                type="number"
                name="vulnerability_index"
                value={inputs.vulnerability_index}
                onChange={handleChange}
                className="form-input"
                step="0.5"
                min="1"
                max="10"
              />
            </div>
          </div>

          <button
            className="btn-primary"
            onClick={handleCalculate}
            disabled={loading}
            style={{ width: '100%', justifyContent: 'center', marginTop: '0.5rem' }}
          >
            <Play size={15} />
            <span>{loading ? 'Evaluating Model...' : 'Calculate Multi-Factor Risk Score'}</span>
          </button>

          {error && (
            <div style={{ color: 'var(--risk-critical)', fontSize: '0.8rem', marginTop: '0.75rem' }}>
              {error}
            </div>
          )}

          {result && (
            <div style={{ marginTop: '1.25rem', background: 'var(--bg-card)', border: '1px solid var(--border-highlight)', borderRadius: '6px', padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Calculated Risk Score:</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '1.4rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                    {result.calculated_risk_score} / 100
                  </span>
                  <span className={`badge-risk ${result.risk_level}`}>
                    {result.risk_level}
                  </span>
                </div>
              </div>

              {result.breakdown && (
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.6rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem', marginBottom: '0.75rem' }}>
                    <div>Rain Intensity Factor: <strong>{result.breakdown.rainfall_intensity_factor}%</strong></div>
                    <div>Rain Accumulation: <strong>{result.breakdown.rain_accumulation_factor}%</strong></div>
                    <div>Water Level Factor: <strong>{result.breakdown.water_level_factor}%</strong></div>
                    <div>Rate of Rise Factor: <strong>{result.breakdown.rise_rate_factor}%</strong></div>
                    <div>Vulnerability Factor: <strong>{result.breakdown.vulnerability_factor}%</strong></div>
                  </div>

                  {result.breakdown.ml_inference && (
                    <div style={{ background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.25)', borderRadius: '6px', padding: '0.65rem 0.85rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.78rem', color: 'var(--color-primary-light)', fontWeight: '600' }}>
                          Scikit-Learn ML Model Inference
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <span className={`badge-risk ${result.breakdown.ml_predicted_level}`} style={{ fontSize: '0.72rem' }}>
                            {result.breakdown.ml_predicted_level}
                          </span>
                          <span style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                            {result.breakdown.ml_confidence_pct}% Conf.
                          </span>
                        </div>
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                        Model: {result.breakdown.ml_inference.model_type} • Calibrated Multi-Class Probabilities
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
