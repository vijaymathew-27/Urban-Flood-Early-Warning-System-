import React, { useState, useEffect } from 'react';
import {
  Waves,
  AlertTriangle,
  RefreshCw,
  Calculator,
  CloudLightning,
  Cpu,
  CloudRain,
  Clock,
  AlertCircle,
  LayoutDashboard,
  Map,
  History,
  Building2,
  Sliders,
  Bot,
  Satellite,
  Users,
  LifeBuoy,
  Flame,
  Server,
  MapPin
} from 'lucide-react';

export default function Header({
  health,
  isRefreshing,
  onRefresh,
  onOpenCalculator,
  onOpenSimulation,
  onOpenMlModel,
  dataFreshnessStatus = 'LIVE SENSORS',
  lastUpdated,
  lastUpdatedHuman,
  onSyncWeather,
  isSyncingWeather = false,
  activeTab = 'dashboard',
  onTabChange = () => {},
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

  const navItems = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'livelocation', label: 'Live Location & GPS', icon: MapPin },
    { id: 'map', label: 'Global Map', icon: Map },
    { id: 'twin', label: '3D City Twin', icon: Building2 },
    { id: 'whatif', label: 'What-If Simulator', icon: Sliders },
    { id: 'assistant', label: 'Gemini AI Assistant', icon: Bot },
    { id: 'satellite', label: 'Satellite Radar', icon: Satellite },
    { id: 'community', label: 'Citizen Reports', icon: Users },
    { id: 'emergency', label: 'Emergency Routes', icon: LifeBuoy },
    { id: 'hotspots', label: 'Hotspots', icon: Flame },
    { id: 'history', label: 'Historical Records', icon: History },
    { id: 'admin', label: 'Command Centre', icon: Server },
  ];

  return (
    <header className="header-glass" style={{ borderBottom: '1px solid rgba(0, 245, 255, 0.25)', background: 'rgba(6, 11, 19, 0.94)', backdropFilter: 'blur(16px)', padding: '12px 24px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
      
      {/* Top Branding & Status Row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        
        {/* Brand */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'linear-gradient(135deg, #00f5ff, #0284c7)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#060b13', boxShadow: '0 0 16px rgba(0, 245, 255, 0.5)' }}>
            <Waves size={22} />
          </div>
          <div>
            <div style={{ fontSize: '1.15rem', fontWeight: '900', letterSpacing: '0.04em', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
              URBAN FLOOD <span style={{ color: '#00f5ff' }}>INTELLIGENCE</span>
              <span style={{ fontSize: '0.65rem', background: 'rgba(0, 245, 255, 0.15)', border: '1px solid #00f5ff', color: '#00f5ff', padding: '2px 8px', borderRadius: '10px' }}>
                v2.0 PRO
              </span>
            </div>
            <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
              3D Digital Twin • Predictive Hydrology • Open Remote Sensing
            </div>
          </div>
        </div>

        {/* Telemetry Status & Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          
          <div style={{ fontSize: '0.72rem', color: '#94a3b8', background: 'rgba(15, 23, 42, 0.7)', padding: '6px 12px', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <Clock size={12} style={{ display: 'inline', marginRight: '4px' }} />
            {timeStr}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', background: isHealthy ? 'rgba(34, 197, 94, 0.12)' : 'rgba(239, 68, 68, 0.12)', border: `1px solid ${isHealthy ? '#22c55e' : '#ef4444'}`, color: isHealthy ? '#22c55e' : '#ef4444', padding: '5px 10px', borderRadius: '8px', fontWeight: '700' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: isHealthy ? '#22c55e' : '#ef4444' }} />
            {isHealthy ? 'PIPELINE CONNECTED' : 'DEGRADED'}
          </div>

          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            style={{ background: 'rgba(0, 245, 255, 0.12)', border: '1px solid #00f5ff', color: '#00f5ff', padding: '6px 12px', borderRadius: '8px', fontSize: '0.74rem', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
            {isRefreshing ? 'Syncing...' : 'Sync Telemetry'}
          </button>

          <button
            onClick={onOpenSimulation}
            style={{ background: 'linear-gradient(135deg, #0284c7, #0369a1)', color: '#fff', border: '1px solid rgba(0, 245, 255, 0.3)', padding: '6px 12px', borderRadius: '8px', fontSize: '0.74rem', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <CloudLightning size={13} />
            Crisis Injection
          </button>

          <button
            onClick={onOpenMlModel}
            style={{ background: 'rgba(255, 255, 255, 0.08)', color: '#cbd5e1', border: '1px solid rgba(255, 255, 255, 0.15)', padding: '6px 12px', borderRadius: '8px', fontSize: '0.74rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Cpu size={13} /> ML Model
          </button>
        </div>

      </div>

      {/* Main Navigation Tabs */}
      <nav style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px' }}>
        {navItems.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              style={{
                background: isActive ? 'linear-gradient(135deg, rgba(0, 245, 255, 0.25), rgba(2, 132, 199, 0.25))' : 'transparent',
                border: isActive ? '1px solid #00f5ff' : '1px solid transparent',
                color: isActive ? '#00f5ff' : '#94a3b8',
                padding: '7px 14px',
                borderRadius: '8px',
                fontSize: '0.78rem',
                fontWeight: isActive ? '800' : '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '7px',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
              }}
            >
              <Icon size={14} color={isActive ? '#00f5ff' : '#94a3b8'} />
              {tab.label}
            </button>
          );
        })}
      </nav>

    </header>
  );
}
