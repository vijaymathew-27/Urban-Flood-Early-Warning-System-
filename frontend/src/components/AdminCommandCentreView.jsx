import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Terminal,
  Server,
  Building,
} from 'lucide-react';
import { api } from '../services/api';

export default function AdminCommandCentreView() {
  const [overview, setOverview] = useState(null);
  const [impactData, setImpactData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchAdminData = async () => {
      try {
        setLoading(true);
        const [adm, imp] = await Promise.all([
          api.getAdminSystemOverview(),
          api.getInfrastructureImpact(78),
        ]);
        if (active) {
          setOverview(adm);
          setImpactData(imp);
          setLoading(false);
        }
      } catch (err) {
        console.error('Failed to load admin overview:', err);
        if (active) setLoading(false);
      }
    };
    fetchAdminData();
    return () => { active = false; };
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Operations Header */}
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
            <Server size={22} />
            ADMIN DISASTER COMMAND & OPERATIONS CENTRE
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Mission critical status, telemetry pipelines, infrastructure vulnerability exposure, and audit logs.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: 'var(--risk-low-bg)',
            border: '1px solid var(--risk-low)',
            color: 'var(--risk-low)',
            padding: '6px 14px',
            borderRadius: '8px',
            fontSize: '0.78rem',
            fontWeight: '800',
            whiteSpace: 'nowrap',
          }}
        >
          <CheckCircle2 size={16} />
          {loading ? 'SYNCHRONIZING...' : 'ALL SYSTEMS OPERATIONAL'}
        </div>
      </div>

      {/* System Telemetry Stats Grid */}
      {overview?.stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
          {[
            { label: 'MONITORED STATIONS', val: overview.stats.monitored_stations, color: 'var(--accent-text)' },
            { label: 'ACTIVE CRISIS THREATS', val: overview.stats.active_threat_events, color: overview.stats.active_threat_events > 0 ? 'var(--risk-critical)' : 'var(--risk-low)' },
            { label: 'PENDING CITIZEN REPORTS', val: overview.stats.pending_citizen_reports, color: 'var(--risk-moderate)' },
            { label: 'OPEN-METEO FEED', val: overview.stats.open_meteo_link, color: 'var(--accent-text)' },
            { label: 'RADAR SAR CONSTELLATION', val: overview.stats.radar_satellite_feed, color: 'var(--risk-low)' },
          ].map((stat, i) => (
            <div key={i} className="glass-panel" style={{ padding: '16px' }}>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700' }}>{stat.label}</div>
              <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: '800', color: stat.color, marginTop: '6px' }}>
                {stat.val}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Infrastructure Impact Exposure Summary */}
      {impactData && (
        <div className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Building size={18} style={{ color: 'var(--accent-text)' }} /> Infrastructure Exposure & Vulnerability Assessment
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
            {impactData.breakdown.map((item, idx) => (
              <div key={idx} className="glass-card" style={{ padding: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: '700', color: 'var(--text-primary)', fontSize: '0.85rem' }}>{item.category}</span>
                  <span style={{ fontSize: '0.7rem', color: 'var(--risk-critical)', fontWeight: '800' }}>{item.risk}</span>
                </div>
                <div className="tabular-nums" style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--accent-text)', margin: '6px 0' }}>
                  {item.count_exposed} units potentially exposed
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  Inundation: {item.estimated_inundation_range || item.status}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Security & Audit Activity Logs */}
      {overview?.recent_audit_logs && (
        <div className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Terminal size={18} style={{ color: 'var(--accent-text)' }} /> Immutable Control Room Audit Logs
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '280px', overflowY: 'auto' }}>
            {overview.recent_audit_logs.map((log) => (
              <div
                key={log.id}
                className="glass-card"
                style={{
                  padding: '10px 14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                  fontSize: '0.75rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <span style={{ color: 'var(--accent-text)', fontWeight: '700', whiteSpace: 'nowrap' }}>[{log.action}]</span>
                  <span style={{ color: 'var(--text-primary)' }}>{log.details}</span>
                </div>
                <span className="tabular-nums" style={{ color: 'var(--text-muted)', fontSize: '0.7rem', whiteSpace: 'nowrap' }}>
                  {new Date(log.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
