import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Activity,
  Cpu,
  Users,
  AlertOctagon,
  CheckCircle2,
  Clock,
  Terminal,
  Server,
  Database,
  Building,
  School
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
      <div style={{ background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(6, 11, 19, 0.98))', border: '1px solid rgba(0, 245, 255, 0.3)', borderRadius: '16px', padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#00f5ff', fontWeight: '800', fontSize: '1.25rem' }}>
            <Server size={22} />
            ADMIN DISASTER COMMAND & OPERATIONS CENTRE
          </div>
          <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: '4px' }}>
            Mission critical status, telemetry pipelines, infrastructure vulnerability exposure, and audit logs.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(34, 197, 94, 0.15)', border: '1px solid #22c55e', color: '#22c55e', padding: '6px 14px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: '700' }}>
          <CheckCircle2 size={16} /> ALL SYSTEMS OPERATIONAL
        </div>
      </div>

      {/* System Telemetry Stats Grid */}
      {overview?.stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          {[
            { label: 'MONITORED STATIONS', val: overview.stats.monitored_stations, color: '#00f5ff' },
            { label: 'ACTIVE CRISIS THREATS', val: overview.stats.active_threat_events, color: overview.stats.active_threat_events > 0 ? '#ef4444' : '#22c55e' },
            { label: 'PENDING CITIZEN REPORTS', val: overview.stats.pending_citizen_reports, color: '#eab308' },
            { label: 'OPEN-METEO FEED', val: overview.stats.open_meteo_link, color: '#00f5ff' },
            { label: 'RADAR SAR CONSTELLATION', val: overview.stats.radar_satellite_feed, color: '#22c55e' },
          ].map((stat, i) => (
            <div key={i} style={{ background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255, 255, 255, 0.1)', borderRadius: '12px', padding: '16px' }}>
              <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>{stat.label}</div>
              <div style={{ fontSize: '1.35rem', fontWeight: '800', color: stat.color, marginTop: '6px' }}>{stat.val}</div>
            </div>
          ))}
        </div>
      )}

      {/* Infrastructure Impact Exposure Summary */}
      {impactData && (
        <div style={{ background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255, 255, 255, 0.12)', borderRadius: '16px', padding: '20px' }}>
          <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#fff', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Building size={18} color="#00f5ff" /> Infrastructure Exposure & Vulnerability Assessment
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
            {impactData.breakdown.map((item, idx) => (
              <div key={idx} style={{ background: 'rgba(6, 11, 19, 0.7)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '10px', padding: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: '700', color: '#e2e8f0', fontSize: '0.85rem' }}>{item.category}</span>
                  <span style={{ fontSize: '0.7rem', color: '#ef4444', fontWeight: '700' }}>{item.risk}</span>
                </div>
                <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#00f5ff', margin: '6px 0' }}>
                  {item.count_exposed} units potentially exposed
                </div>
                <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                  Inundation: {item.estimated_inundation_range || item.status}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Security & Audit Activity Logs */}
      {overview?.recent_audit_logs && (
        <div style={{ background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255, 255, 255, 0.12)', borderRadius: '16px', padding: '20px' }}>
          <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#fff', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Terminal size={18} color="#00f5ff" /> Immutable Control Room Audit Logs
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '280px', overflowY: 'auto' }}>
            {overview.recent_audit_logs.map((log) => (
              <div key={log.id} style={{ background: 'rgba(6, 11, 19, 0.7)', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.06)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ color: '#00f5ff', fontWeight: '700' }}>[{log.action}]</span>
                  <span style={{ color: '#e2e8f0' }}>{log.details}</span>
                </div>
                <span style={{ color: '#64748b', fontSize: '0.7rem' }}>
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
