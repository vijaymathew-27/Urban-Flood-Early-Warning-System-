import React, { useState, useEffect } from 'react';
import {
  RefreshCw,
  CloudLightning,
  Cpu,
  Clock,
  Menu,
  ShieldAlert,
} from 'lucide-react';
import { TAB_TITLE_MAP } from './Sidebar';

export default function Header({
  health,
  isRefreshing,
  onRefresh,
  onOpenSimulation,
  onOpenMlModel,
  activeTab = 'admin-overview',
  onTabChange = () => {},
  onOpenMobileSidebar = () => {},
  pendingAlertsCount = 0,
  isAdmin = false,
}) {
  const [timeStr, setTimeStr] = useState('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(now.toUTCString().replace('GMT', 'UTC'));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const isHealthy = health && health.status === 'healthy';
  const currentTitle =
    activeTab === 'settings'
      ? isAdmin
        ? 'System Settings'
        : 'Settings'
      : TAB_TITLE_MAP[activeTab] || (isAdmin ? 'Admin Overview' : 'My Dashboard');

  return (
    <header
      className="header-glass"
      style={{
        borderBottom: '1px solid var(--glass-accent-border)',
        background: 'var(--glass-header-bg)',
        backdropFilter: 'blur(var(--glass-blur))',
        WebkitBackdropFilter: 'blur(var(--glass-blur))',
        padding: '10px 20px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px',
        position: 'sticky',
        top: 0,
        zIndex: 850,
      }}
    >
      {/* Left: Mobile Drawer Button + Current View Context */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="mobile-menu-trigger glass-btn-secondary"
          aria-label="Open navigation sidebar"
          style={{ padding: '7px 9px', borderRadius: '9px', flexShrink: 0 }}
        >
          <Menu size={18} />
        </button>

        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: '1.02rem',
              fontWeight: '900',
              letterSpacing: '0.02em',
              color: 'var(--text-primary)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              whiteSpace: 'nowrap',
            }}
          >
            <span>{currentTitle}</span>
          </div>
          <div
            style={{
              fontSize: '0.68rem',
              color: 'var(--text-muted)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {isAdmin
              ? 'Administrator Command • Live Telemetry • Approvals • System Operations'
              : 'Public Flood Safety • Live Maps • Advisories • Personal SMS Alerts'}
          </div>
        </div>
      </div>

      {/* Right: Pending Alerts Shortcut, UTC Clock, Status & Platform Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        {isAdmin && pendingAlertsCount > 0 && (
          <button
            type="button"
            onClick={() => onTabChange('emergency-alerts')}
            style={{
              background: 'var(--risk-critical-bg)',
              border: '1px solid rgba(239, 68, 68, 0.6)',
              color: 'var(--risk-critical)',
              padding: '6px 11px',
              borderRadius: '8px',
              fontSize: '0.73rem',
              fontWeight: '800',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            <ShieldAlert size={14} />
            <span className="tabular-nums">{pendingAlertsCount} Pending Approval</span>
          </button>
        )}

        <div
          className="header-clock-chip tabular-nums"
          style={{
            fontSize: '0.71rem',
            color: 'var(--text-secondary)',
            background: 'var(--glass-bg-subtle)',
            padding: '6px 10px',
            borderRadius: '8px',
            border: '1px solid var(--border-subtle)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            whiteSpace: 'nowrap',
          }}
        >
          <Clock size={12} />
          {timeStr}
        </div>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.72rem',
            background: isHealthy ? 'var(--risk-low-bg)' : 'var(--risk-critical-bg)',
            border: `1px solid ${isHealthy ? 'var(--risk-low)' : 'var(--risk-critical)'}`,
            color: isHealthy ? 'var(--risk-low)' : 'var(--risk-critical)',
            padding: '5px 10px',
            borderRadius: '8px',
            fontWeight: '800',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: isHealthy ? 'var(--risk-low)' : 'var(--risk-critical)',
            }}
          />
          {isHealthy ? 'PIPELINE CONNECTED' : 'DEGRADED'}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          style={{
            background: 'var(--accent-soft)',
            border: '1px solid var(--accent-primary)',
            color: 'var(--accent-text)',
            padding: '6px 11px',
            borderRadius: '8px',
            fontSize: '0.73rem',
            fontWeight: '700',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
          {isRefreshing ? 'Syncing...' : 'Refresh'}
        </button>

        {isAdmin && onOpenSimulation && (
          <button
            type="button"
            onClick={onOpenSimulation}
            className="glass-btn-primary"
            style={{
              padding: '6px 11px',
              fontSize: '0.73rem',
              borderRadius: '8px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            <CloudLightning size={13} />
            Crisis Injection
          </button>
        )}

        {isAdmin && onOpenMlModel && (
          <button
            type="button"
            onClick={onOpenMlModel}
            className="glass-btn-secondary"
            style={{
              padding: '6px 11px',
              fontSize: '0.73rem',
              borderRadius: '8px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            <Cpu size={13} /> ML Model
          </button>
        )}
      </div>
    </header>
  );
}
