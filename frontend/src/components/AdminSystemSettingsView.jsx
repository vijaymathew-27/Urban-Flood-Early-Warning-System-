import React, { useState, useEffect, useCallback } from 'react';
import {
  Settings,
  Sliders,
  Shield,
  Save,
  CheckCircle2,
  AlertTriangle,
  Server,
  Wrench,
} from 'lucide-react';
import { api } from '../services/api';
import SettingsView from './SettingsView';

export default function AdminSystemSettingsView({ onSettingsUpdated }) {
  const [form, setForm] = useState({
    thresholds: { moderate: 35, high: 60, critical: 80 },
    monitoringIntervalMinutes: 15,
    allowUserRegistration: true,
    allowPublicReporting: true,
    smsAlertsEnabled: true,
    maintenanceMode: false,
    maintenanceMessage:
      'Scheduled hydrological maintenance is underway. Monitoring continues with periodic telemetry sync.',
  });
  const [services, setServices] = useState(null);
  const [updatedBy, setUpdatedBy] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const loadSettings = useCallback(async () => {
    try {
      setLoading(true);
      const [settingsRes, overviewRes] = await Promise.all([
        api.getAdminSettings(),
        api.getAdminOverview().catch(() => null),
      ]);
      if (settingsRes?.settings) {
        setForm({
          thresholds: settingsRes.settings.thresholds || { moderate: 35, high: 60, critical: 80 },
          monitoringIntervalMinutes: settingsRes.settings.monitoringIntervalMinutes ?? 15,
          allowUserRegistration: Boolean(settingsRes.settings.allowUserRegistration),
          allowPublicReporting: Boolean(settingsRes.settings.allowPublicReporting),
          smsAlertsEnabled: Boolean(settingsRes.settings.smsAlertsEnabled),
          maintenanceMode: Boolean(settingsRes.settings.maintenanceMode),
          maintenanceMessage: settingsRes.settings.maintenanceMessage || '',
        });
        setUpdatedBy(settingsRes.settings.updatedBy || '');
        setUpdatedAt(settingsRes.settings.updatedAt || '');
      }
      if (overviewRes?.services) {
        setServices(overviewRes.services);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to load system settings.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.updateAdminSettings({
        thresholds: {
          moderate: Number(form.thresholds.moderate),
          high: Number(form.thresholds.high),
          critical: Number(form.thresholds.critical),
        },
        monitoringIntervalMinutes: Number(form.monitoringIntervalMinutes),
        allowUserRegistration: form.allowUserRegistration,
        allowPublicReporting: form.allowPublicReporting,
        smsAlertsEnabled: form.smsAlertsEnabled,
        maintenanceMode: form.maintenanceMode,
        maintenanceMessage: form.maintenanceMessage,
      });
      if (res?.settings) {
        setUpdatedBy(res.settings.updatedBy || '');
        setUpdatedAt(res.settings.updatedAt || '');
        onSettingsUpdated?.(res.settings);
      }
      setFeedback({
        type: 'success',
        text: 'System configuration & flood thresholds saved and enforced across the platform.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to save system settings.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '1440px', margin: '0 auto' }}>
      {/* Header */}
      <div
        className="glass-panel"
        style={{
          padding: '20px 24px',
          border: '1px solid var(--glass-accent-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.15rem', fontWeight: '900', color: 'var(--text-primary)' }}>
            <Settings size={22} style={{ color: 'var(--accent-text)' }} />
            <span>PLATFORM SYSTEM SETTINGS & THEME CONFIGURATION</span>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Configure flood classification thresholds, global SMS & reporting toggles, maintenance mode, and visual UI appearance.
          </div>
        </div>
        {updatedAt && (
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'right' }}>
            Last updated: {new Date(updatedAt).toLocaleString()}
            {updatedBy ? ` by ${updatedBy}` : ''}
          </div>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.8rem',
            fontWeight: '600',
            background: feedback.type === 'error' ? 'var(--risk-critical-bg)' : 'var(--risk-low-bg)',
            border: `1px solid ${feedback.type === 'error' ? 'var(--risk-critical)' : 'var(--risk-low)'}`,
            color: feedback.type === 'error' ? 'var(--risk-critical)' : 'var(--risk-low)',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {feedback.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} style={{ color: 'inherit', fontWeight: '800' }}>
            Dismiss
          </button>
        </div>
      )}

      {/* Platform Controls + Service Health Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px', alignItems: 'start' }}>
        <form onSubmit={handleSave} className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sliders size={17} style={{ color: 'var(--accent-text)' }} />
            Flood Risk Thresholds & Telemetry Cadence
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--risk-moderate)', display: 'block', marginBottom: '4px' }}>
                MODERATE (&ge;)
              </label>
              <input
                type="number"
                min={10}
                max={60}
                disabled={loading}
                value={form.thresholds.moderate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, thresholds: { ...p.thresholds, moderate: e.target.value } }))
                }
                className="glass-input"
              />
            </div>
            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--risk-high)', display: 'block', marginBottom: '4px' }}>
                HIGH (&ge;)
              </label>
              <input
                type="number"
                min={30}
                max={85}
                disabled={loading}
                value={form.thresholds.high}
                onChange={(e) =>
                  setForm((p) => ({ ...p, thresholds: { ...p.thresholds, high: e.target.value } }))
                }
                className="glass-input"
              />
            </div>
            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--risk-critical)', display: 'block', marginBottom: '4px' }}>
                CRITICAL (&ge;)
              </label>
              <input
                type="number"
                min={50}
                max={99}
                disabled={loading}
                value={form.thresholds.critical}
                onChange={(e) =>
                  setForm((p) => ({ ...p, thresholds: { ...p.thresholds, critical: e.target.value } }))
                }
                className="glass-input"
              />
            </div>
          </div>

          <div>
            <label style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
              Monitoring & Sync Interval (Minutes)
            </label>
            <input
              type="number"
              min={1}
              max={120}
              disabled={loading}
              value={form.monitoringIntervalMinutes}
              onChange={(e) => setForm((p) => ({ ...p, monitoringIntervalMinutes: e.target.value }))}
              className="glass-input"
              style={{ maxWidth: '180px' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
            <div style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Shield size={15} style={{ color: 'var(--accent-text)' }} />
              Operational Governance Toggles
            </div>

            {[
              {
                key: 'allowPublicReporting',
                label: 'Allow Public Users to Submit Flood Reports',
              },
              {
                key: 'smsAlertsEnabled',
                label: 'Enable Platform-Wide TextBee SMS Dispatch',
              },
              {
                key: 'allowUserRegistration',
                label: 'Allow New Public User Sign-Ups',
              },
            ].map((item) => (
              <label
                key={item.key}
                className="glass-card"
                style={{
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  fontSize: '0.78rem',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={Boolean(form[item.key])}
                  onChange={(e) => setForm((p) => ({ ...p, [item.key]: e.target.checked }))}
                  style={{ accentColor: 'var(--accent-primary)', width: '16px', height: '16px' }}
                />
                <span>{item.label}</span>
              </label>
            ))}

            <label
              className="glass-card"
              style={{
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                fontSize: '0.78rem',
                color: form.maintenanceMode ? 'var(--risk-moderate)' : 'var(--text-primary)',
                borderColor: form.maintenanceMode ? 'var(--risk-moderate)' : 'var(--border-subtle)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={Boolean(form.maintenanceMode)}
                onChange={(e) => setForm((p) => ({ ...p, maintenanceMode: e.target.checked }))}
                style={{ accentColor: 'var(--risk-moderate)', width: '16px', height: '16px' }}
              />
              <Wrench size={14} />
              <span>Enable Maintenance Notice Banner (displays advisory notice to users)</span>
            </label>

            {form.maintenanceMode && (
              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  Maintenance Notice Message
                </label>
                <textarea
                  rows={2}
                  value={form.maintenanceMessage}
                  onChange={(e) => setForm((p) => ({ ...p, maintenanceMessage: e.target.value }))}
                  className="glass-input"
                />
              </div>
            )}
          </div>

          <button type="submit" disabled={saving || loading} className="glass-btn-primary" style={{ alignSelf: 'flex-start' }}>
            <Save size={15} />
            {saving ? 'Saving Configuration...' : 'Save System Settings'}
          </button>
        </form>

        {/* Server Integration Status (Strictly no secrets exposed) */}
        <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Server size={17} style={{ color: 'var(--accent-text)' }} />
            Server Environment & API Key Readiness
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            Secret credentials remain strictly isolated in server environment variables and are never transmitted to browser clients.
          </div>

          {[
            { label: 'Firebase Auth Token Verifier', ok: services?.firebaseAuthConfigured !== false },
            { label: 'TextBee SMS API & Device ID', ok: Boolean(services?.textbeeConfigured) },
            { label: 'Google Maps Platform Browser Key', ok: Boolean(services?.googleMapsConfigured) },
            { label: 'Gemini Intelligence API Key', ok: Boolean(services?.geminiConfigured) },
          ].map((row) => (
            <div
              key={row.label}
              className="glass-card"
              style={{
                padding: '11px 14px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.79rem',
              }}
            >
              <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{row.label}</span>
              <span
                style={{
                  fontSize: '0.69rem',
                  fontWeight: '800',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  background: row.ok ? 'var(--risk-low-bg)' : 'var(--risk-moderate-bg)',
                  border: `1px solid ${row.ok ? 'var(--risk-low)' : 'var(--risk-moderate)'}`,
                  color: row.ok ? 'var(--risk-low)' : 'var(--risk-moderate)',
                }}
              >
                {row.ok ? 'CONFIGURED' : 'UNSET'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Embedded UI Theme & Glassmorphism Customizer */}
      <SettingsView embedded />
    </div>
  );
}
