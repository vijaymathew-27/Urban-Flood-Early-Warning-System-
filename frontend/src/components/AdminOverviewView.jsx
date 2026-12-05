import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  Users,
  ShieldAlert,
  Siren,
  MessageSquare,
  FileWarning,
  Activity,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  Server,
  Shield,
} from 'lucide-react';
import { api } from '../services/api';

export default function AdminOverviewView({ onNavigateTab }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.getAdminOverview();
      setData(res);
    } catch (err) {
      setError(err?.message || 'Unable to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const users = data?.users || { total: 0, active: 0, deactivated: 0, admins: 0, publicUsers: 0 };
  const monitoring = data?.monitoring || {
    monitoredLocations: 0,
    activeAlerts: 0,
    riskDistribution: { CRITICAL: 0, HIGH: 0, MODERATE: 0, LOW: 0 },
  };
  const sms = data?.sms || { totalSubmitted: 0, delivered: 0, pending: 0, failed: 0 };
  const reports = data?.reports || { total: 0, pending: 0, underReview: 0, verified: 0, rejected: 0 };
  const services = data?.services || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Banner */}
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
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '1.18rem',
              fontWeight: '900',
              color: 'var(--text-primary)',
            }}
          >
            <LayoutDashboard size={22} style={{ color: 'var(--accent-text)' }} />
            <span>ADMINISTRATOR COMMAND OVERVIEW</span>
            <span
              style={{
                fontSize: '0.66rem',
                padding: '3px 8px',
                borderRadius: '6px',
                background: 'rgba(245, 158, 11, 0.16)',
                border: '1px solid rgba(245, 158, 11, 0.45)',
                color: '#fbbf24',
                fontWeight: '900',
              }}
            >
              ADMIN CONTROL
            </span>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Real-time operational metrics across hydrological stations, emergency SMS approvals, user accounts, and citizen reports.
          </div>
        </div>

        <button
          type="button"
          onClick={loadOverview}
          disabled={loading}
          className="glass-btn-secondary"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh Overview
        </button>
      </div>

      {error && (
        <div
          className="glass-panel"
          style={{
            padding: '12px 16px',
            borderColor: 'var(--risk-critical)',
            color: 'var(--risk-critical)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.82rem',
          }}
        >
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '14px',
        }}
      >
        <div className="glass-panel" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--text-muted)' }}>
              REGISTERED ACCOUNTS
            </span>
            <Users size={16} style={{ color: 'var(--accent-text)' }} />
          </div>
          <div className="tabular-nums" style={{ fontSize: '1.75rem', fontWeight: '900', color: 'var(--text-primary)', marginTop: '6px' }}>
            {users.total}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {users.active} Active • {users.deactivated} Deactivated • {users.admins} Admin(s)
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--text-muted)' }}>
              MONITORED LOCATIONS
            </span>
            <Activity size={16} style={{ color: 'var(--accent-text)' }} />
          </div>
          <div className="tabular-nums" style={{ fontSize: '1.75rem', fontWeight: '900', color: 'var(--accent-text)', marginTop: '6px' }}>
            {monitoring.monitoredLocations}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {monitoring.riskDistribution?.CRITICAL || 0} Critical • {monitoring.riskDistribution?.HIGH || 0} High Risk
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--text-muted)' }}>
              PENDING ALERT APPROVALS
            </span>
            <Siren size={16} style={{ color: 'var(--risk-critical)' }} />
          </div>
          <div
            className="tabular-nums"
            style={{
              fontSize: '1.75rem',
              fontWeight: '900',
              color: data?.emergencyAlerts?.pending > 0 ? 'var(--risk-critical)' : 'var(--risk-low)',
              marginTop: '6px',
            }}
          >
            {data?.emergencyAlerts?.pending ?? 0}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {monitoring.activeAlerts} active hydrological alerts
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--text-muted)' }}>
              SMS DISPATCHES (TEXTBEE)
            </span>
            <MessageSquare size={16} style={{ color: 'var(--risk-low)' }} />
          </div>
          <div className="tabular-nums" style={{ fontSize: '1.75rem', fontWeight: '900', color: 'var(--text-primary)', marginTop: '6px' }}>
            {sms.totalSubmitted}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {sms.delivered} Delivered • {sms.pending} Pending • {sms.failed} Failed
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--text-muted)' }}>
              CITIZEN FLOOD REPORTS
            </span>
            <FileWarning size={16} style={{ color: 'var(--risk-moderate)' }} />
          </div>
          <div className="tabular-nums" style={{ fontSize: '1.75rem', fontWeight: '900', color: 'var(--risk-moderate)', marginTop: '6px' }}>
            {reports.total}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {reports.pending} Pending • {reports.underReview} Under Review • {reports.verified} Verified
          </div>
        </div>
      </div>

      {/* Risk Distribution & Quick Operations Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '18px',
        }}
      >
        {/* Risk Distribution & Service Health */}
        <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldAlert size={18} style={{ color: 'var(--accent-text)' }} />
            Flood Risk Distribution & Gateway Health
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
            {[
              { label: 'CRITICAL', count: monitoring.riskDistribution?.CRITICAL || 0, color: 'var(--risk-critical)', bg: 'var(--risk-critical-bg)' },
              { label: 'HIGH', count: monitoring.riskDistribution?.HIGH || 0, color: 'var(--risk-high)', bg: 'var(--risk-high-bg)' },
              { label: 'MODERATE', count: monitoring.riskDistribution?.MODERATE || 0, color: 'var(--risk-moderate)', bg: 'var(--risk-moderate-bg)' },
              { label: 'LOW', count: monitoring.riskDistribution?.LOW || 0, color: 'var(--risk-low)', bg: 'var(--risk-low-bg)' },
            ].map((tier) => (
              <div
                key={tier.label}
                style={{
                  background: tier.bg,
                  border: `1px solid ${tier.color}`,
                  borderRadius: '10px',
                  padding: '10px',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '0.64rem', fontWeight: '800', color: tier.color }}>{tier.label}</div>
                <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: '900', color: tier.color, marginTop: '2px' }}>
                  {tier.count}
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: '800', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Server size={14} style={{ color: 'var(--accent-text)' }} />
              Platform Integrations Status
            </div>
            {[
              { name: 'Firebase Authentication RBAC', ready: services.firebaseAuthConfigured !== false },
              { name: 'TextBee SMS Gateway', ready: Boolean(services.textbeeConfigured) },
              { name: 'Google Maps Platform API', ready: Boolean(services.googleMapsConfigured) },
              { name: 'Gemini Intelligence Pipeline', ready: Boolean(services.geminiConfigured) },
            ].map((svc) => (
              <div
                key={svc.name}
                className="glass-card"
                style={{
                  padding: '9px 12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.78rem',
                }}
              >
                <span style={{ color: 'var(--text-primary)', fontWeight: '600' }}>{svc.name}</span>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '0.7rem',
                    fontWeight: '800',
                    color: svc.ready ? 'var(--risk-low)' : 'var(--risk-moderate)',
                  }}
                >
                  <CheckCircle2 size={13} />
                  {svc.ready ? 'ACTIVE' : 'NOT CONFIGURED'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Administrative Actions + Recent Reports */}
        <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Shield size={18} style={{ color: '#fbbf24' }} />
            Administrative Operations
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
            {[
              { tab: 'emergency-alerts', title: 'Emergency Alerts', sub: 'Approve or broadcast SMS' },
              { tab: 'user-management', title: 'User Management', sub: 'Roles & account status' },
              { tab: 'public-reports', title: 'Public Reports', sub: `${reports.pending} waiting review` },
              { tab: 'system-settings', title: 'System Settings', sub: 'Thresholds & maintenance' },
            ].map((act) => (
              <button
                key={act.tab}
                type="button"
                onClick={() => onNavigateTab?.(act.tab)}
                className="glass-card"
                style={{
                  padding: '12px',
                  textAlign: 'left',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                    {act.title}
                  </div>
                  <div style={{ fontSize: '0.69rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {act.sub}
                  </div>
                </div>
                <ArrowRight size={15} style={{ color: 'var(--accent-text)', flexShrink: 0 }} />
              </button>
            ))}
          </div>

          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-secondary)', marginBottom: '8px' }}>
              Recent Public Reports
            </div>
            {(data?.recentReports || []).length === 0 ? (
              <div className="glass-card" style={{ padding: '14px', fontSize: '0.76rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                No citizen flood reports logged yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {data.recentReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="glass-card"
                    style={{
                      padding: '10px 12px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                        {rep.title || rep.location_name}
                      </div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        {rep.location_name} • {rep.reporter_name} • {rep.water_depth_cm} cm
                      </div>
                    </div>
                    <span className={`badge-risk ${rep.severity || 'HIGH'}`} style={{ fontSize: '0.66rem' }}>
                      {rep.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
