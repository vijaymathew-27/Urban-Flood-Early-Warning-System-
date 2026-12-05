import React, { useState, useEffect, useCallback } from 'react';
import {
  Map,
  MapPin,
  Megaphone,
  AlertOctagon,
  MessageSquare,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  BellRing,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function UserDashboardView({
  onNavigateTab,
  locations = [],
  advisories = [],
}) {
  const { userProfile, subscriber } = useAuth();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadUserOverview = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.getUserOverview();
      setOverview(res);
    } catch {
      // Handled gracefully with props fallback
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUserOverview();
  }, [loadUserOverview]);

  const activeAdvisories = overview?.advisories || advisories || [];
  const criticalStations = locations.filter((l) => l.current_risk_level === 'CRITICAL');
  const elevatedStations = locations.filter(
    (l) => l.current_risk_level === 'HIGH' || l.current_risk_level === 'CRITICAL'
  );
  const savedCount = overview?.savedLocationsCount ?? 0;
  const myReportsCount = overview?.myReportsCount ?? 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Welcome Banner */}
      <div
        className="glass-panel"
        style={{
          padding: '22px 24px',
          border: '1px solid var(--glass-accent-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '1.22rem', fontWeight: '900', color: 'var(--text-primary)' }}>
              Welcome, {userProfile?.displayName || 'Community Member'}
            </h1>
            <span
              style={{
                fontSize: '0.66rem',
                fontWeight: '800',
                padding: '3px 8px',
                borderRadius: '6px',
                background: 'var(--accent-soft)',
                border: '1px solid var(--accent-primary)',
                color: 'var(--accent-text)',
              }}
            >
              PUBLIC USER
            </span>
          </div>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Monitor live flood risks around your neighborhood, view official advisories, receive SMS alerts, and report local flooding.
          </p>
        </div>

        <button type="button" onClick={loadUserOverview} disabled={loading} className="glass-btn-secondary">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh Status
        </button>
      </div>

      {/* Personal Safety KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
        <div className="glass-panel" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--text-muted)' }}>
              CITYWIDE STATUS
            </span>
            <ShieldCheck
              size={16}
              style={{ color: criticalStations.length > 0 ? 'var(--risk-critical)' : 'var(--risk-low)' }}
            />
          </div>
          <div
            style={{
              fontSize: '1.35rem',
              fontWeight: '900',
              color:
                criticalStations.length > 0
                  ? 'var(--risk-critical)'
                  : elevatedStations.length > 0
                  ? 'var(--risk-high)'
                  : 'var(--risk-low)',
              marginTop: '6px',
            }}
          >
            {criticalStations.length > 0
              ? `${criticalStations.length} CRITICAL SECTOR${criticalStations.length > 1 ? 'S' : ''}`
              : elevatedStations.length > 0
              ? `${elevatedStations.length} HIGH RISK ZONE${elevatedStations.length > 1 ? 'S' : ''}`
              : 'NORMAL CONDITIONS'}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Across {locations.length} monitored hydrological zones
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--text-muted)' }}>
              PUBLIC ADVISORIES
            </span>
            <Megaphone size={16} style={{ color: 'var(--risk-moderate)' }} />
          </div>
          <div className="tabular-nums" style={{ fontSize: '1.7rem', fontWeight: '900', color: 'var(--text-primary)', marginTop: '6px' }}>
            {activeAdvisories.length}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Active official public flood advisories
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--text-muted)' }}>
              MY SMS ALERTS
            </span>
            <MessageSquare size={16} style={{ color: 'var(--accent-text)' }} />
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: '900', color: 'var(--accent-text)', marginTop: '6px' }}>
            {subscriber?.verified
              ? subscriber?.enabled
                ? 'ACTIVE'
                : 'PAUSED'
              : 'NOT VERIFIED'}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {subscriber?.maskedPhone || 'Register your mobile number for SMS'}
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--text-muted)' }}>
              MY SAVED ZONES & REPORTS
            </span>
            <MapPin size={16} style={{ color: 'var(--accent-text)' }} />
          </div>
          <div className="tabular-nums" style={{ fontSize: '1.7rem', fontWeight: '900', color: 'var(--text-primary)', marginTop: '6px' }}>
            {savedCount} / {myReportsCount}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Saved map locations • Submitted reports
          </div>
        </div>
      </div>

      {/* Quick Actions + Public Advisories */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '18px' }}>
        <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)' }}>
            Quick Safety Actions
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
            {[
              { tab: 'live-map', label: 'Live Flood Map', desc: 'Explore risk zones & alerts', icon: Map },
              { tab: 'my-location', label: 'Check My Location', desc: 'Live GPS risk analysis', icon: MapPin },
              { tab: 'report-flooding', label: 'Report Flooding', desc: 'Send hazard observation', icon: AlertOctagon },
              { tab: 'my-sms', label: 'My SMS Settings', desc: 'Verify phone & zones', icon: BellRing },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => onNavigateTab?.(item.tab)}
                  className="glass-card"
                  style={{
                    padding: '12px',
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Icon size={16} style={{ color: 'var(--accent-text)' }} />
                    <ArrowRight size={14} style={{ color: 'var(--text-muted)' }} />
                  </div>
                  <div style={{ fontSize: '0.8rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                    {item.label}
                  </div>
                  <div style={{ fontSize: '0.69rem', color: 'var(--text-muted)' }}>{item.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Megaphone size={17} style={{ color: 'var(--risk-moderate)' }} />
              Latest Public Flood Advisories
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab?.('advisories')}
              style={{ fontSize: '0.73rem', fontWeight: '800', color: 'var(--accent-text)' }}
            >
              View All
            </button>
          </div>

          {activeAdvisories.length === 0 ? (
            <div className="glass-card" style={{ padding: '18px', fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center' }}>
              No active flood advisories at this moment. Stay safe and monitor local conditions.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '260px', overflowY: 'auto' }}>
              {activeAdvisories.slice(0, 5).map((adv) => (
                <div key={adv.id} className="glass-card" style={{ padding: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ fontSize: '0.8rem', color: 'var(--text-primary)' }}>{adv.locationName}</strong>
                    <span className={`badge-risk ${adv.riskLevel || 'HIGH'}`} style={{ fontSize: '0.66rem' }}>
                      {adv.riskLevel} ({adv.riskScore}/100)
                    </span>
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                    {adv.message}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
