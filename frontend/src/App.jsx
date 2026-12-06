import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import Sidebar, {
  ADMIN_VALID_TABS,
  USER_VALID_TABS,
  getDefaultTabForRole,
} from './components/Sidebar';
import Header from './components/Header';
import StatCard from './components/StatCard';
import RiskDistribution from './components/RiskDistribution';
import MapComponent from './components/MapComponent';
import ThreatList from './components/ThreatList';
import AlertFeed from './components/AlertFeed';
import LocationTable from './components/LocationTable';
import WhatIfCalculatorModal from './components/WhatIfCalculatorModal';
import SimulationControlsModal from './components/SimulationControlsModal';
import MlModelModal from './components/MlModelModal';
import StationDetailModal from './components/StationDetailModal';
import WeatherWidget from './components/WeatherWidget';
import RiskAlertBanner from './components/RiskAlertBanner';
import GlobalLocationIntelligenceBar from './components/GlobalLocationIntelligenceBar';

import { api } from './services/api';
import { useAuth } from './context/AuthContext';
import AuthPortalView from './components/AuthPortalView';
import InteractiveWaterBackground from './components/InteractiveWaterBackground';
import FloodVanishLogoutOverlay from './components/FloodVanishLogoutOverlay';
import {
  Shield,
  CloudRain,
  Droplets,
  AlertOctagon,
  MapPin,
  ArrowRight,
  ShieldAlert,
  Loader2,
  ShieldCheck,
  X,
  Wrench,
  Radar,
  Satellite,
  Flame,
  Clock,
  Server,
  RefreshCw,
  CloudLightning,
  Cpu,
  Radio,
} from 'lucide-react';

// Lazy-loaded feature modules
const RiskMapPage = lazy(() => import('./components/RiskMapPage'));
const HistoryPage = lazy(() => import('./components/HistoryPage'));
const CityDigitalTwin3D = lazy(() => import('./components/CityDigitalTwin3D'));
const WhatIfSimulatorView = lazy(() => import('./components/WhatIfSimulatorView'));
const GeminiAiAssistantView = lazy(() => import('./components/GeminiAiAssistantView'));
const SatelliteIntelligenceView = lazy(() => import('./components/SatelliteIntelligenceView'));
const CommunityReportsView = lazy(() => import('./components/CommunityReportsView'));
const EmergencyAssistanceView = lazy(() => import('./components/EmergencyAssistanceView'));
const FloodHotspotsView = lazy(() => import('./components/FloodHotspotsView'));
const AdminCommandCentreView = lazy(() => import('./components/AdminCommandCentreView'));
const LiveLocationDashboardView = lazy(() => import('./components/LiveLocationDashboardView'));
const EmergencyAlertsView = lazy(() => import('./components/EmergencyAlertsView'));
const SmsAlertSettingsView = lazy(() => import('./components/SmsAlertSettingsView'));
const AdminOverviewView = lazy(() => import('./components/AdminOverviewView'));
const AdminUserManagementView = lazy(() => import('./components/AdminUserManagementView'));
const AdminSystemSettingsView = lazy(() => import('./components/AdminSystemSettingsView'));
const UserDashboardView = lazy(() => import('./components/UserDashboardView'));
const UserProfileView = lazy(() => import('./components/UserProfileView'));
const SensorMonitoringView = lazy(() => import('./components/SensorMonitoringView'));
const SettingsView = lazy(() => import('./components/SettingsView'));
const FloodRadarPanel = lazy(() => import('./components/FloodRadarPanel'));
import RiskFingerprintModal from './components/RiskFingerprintModal';

const LEGACY_ADMIN_TAB_MAP = {
  dashboard: 'admin-overview',
  overview: 'admin-overview',
  'live-map': 'risk-assessment',
  'my-location': 'google-maps',
  livelocation: 'google-maps',
  twin: 'digital-twin',
  whatif: 'what-if',
  sms: 'sms-settings',
  'sms-management': 'sms-settings',
  'my-sms': 'sms-settings',
  alerts: 'emergency-alerts',
  'public-advisories': 'emergency-alerts',
  community: 'public-reports',
  'report-flooding': 'public-reports',
  assistant: 'ai-assistant',
  'ai-analytics': 'ai-assistant',
  admin: 'user-management',
  'system-settings': 'settings',
  'admin-profile': 'my-profile',
  satellite: 'flood-intelligence',
  hotspots: 'flood-intelligence',
  history: 'flood-intelligence',
  command: 'flood-intelligence',
  sensors: 'sensor-monitoring',
  'sensor-data': 'sensor-monitoring',
  emergency: '3d-simulation',
};

const LEGACY_USER_TAB_MAP = {
  dashboard: 'user-dashboard',
  overview: 'user-dashboard',
  'live-monitoring': 'user-dashboard',
  'risk-assessment': 'live-map',
  map: 'live-map',
  'google-maps': 'my-location',
  livelocation: 'my-location',
  alerts: 'public-advisories',
  advisories: 'public-advisories',
  notifications: 'emergency-notifications',
  sms: 'my-sms',
  'sms-settings': 'my-sms',
  community: 'my-reports',
  assistant: 'ai-safety',
  'ai-assistant': 'ai-safety',
  'user-settings': 'settings',
};

const VALID_INTELLIGENCE_SUBTABS = new Set(['satellite', 'hotspots', 'history', 'command']);

function readRouteFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    return {
      rawTab: params.get('tab') || '',
      rawSubtab: params.get('subtab') || '',
    };
  } catch {
    return { rawTab: '', rawSubtab: '' };
  }
}

function normalizeTabForRole(rawTab, isAdmin = false, rawSubtab = '') {
  const defaultTab = getDefaultTabForRole(isAdmin);
  if (!rawTab) return defaultTab;

  if (isAdmin) {
    if (rawTab === 'analytics') {
      if (rawSubtab === 'overview') return 'admin-overview';
      if (rawSubtab === 'users') return 'user-management';
      return 'ai-assistant';
    }
    const mapped = LEGACY_ADMIN_TAB_MAP[rawTab] || rawTab;
    return ADMIN_VALID_TABS.has(mapped) ? mapped : defaultTab;
  }

  const mapped = LEGACY_USER_TAB_MAP[rawTab] || rawTab;
  return USER_VALID_TABS.has(mapped) ? mapped : defaultTab;
}

function normalizeRouteForRole(rawTab, rawSubtab = '', isAdmin = false) {
  const safeTab = normalizeTabForRole(rawTab, isAdmin, rawSubtab);
  if (isAdmin && safeTab === 'flood-intelligence') {
    const candidate = VALID_INTELLIGENCE_SUBTABS.has(rawSubtab)
      ? rawSubtab
      : VALID_INTELLIGENCE_SUBTABS.has(rawTab)
      ? rawTab
      : 'satellite';
    return { tab: safeTab, subtab: candidate };
  }
  return { tab: safeTab, subtab: '' };
}

function ViewLoadingFallback() {
  return (
    <div
      className="glass-panel"
      style={{
        padding: '48px 24px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '12px',
        color: 'var(--text-secondary)',
      }}
    >
      <Loader2 size={26} className="animate-spin" style={{ color: 'var(--accent-text)' }} />
      <div style={{ fontSize: '0.84rem', fontWeight: '700' }}>Loading Intelligence Module...</div>
    </div>
  );
}

export default function App() {
  const {
    activeAuthToken,
    authStatus,
    isFirebaseAuthenticated,
    sessionReady,
    welcomeBanner,
    dismissWelcomeBanner,
    firebaseUser,
    userProfile,
    isAdmin,
    logoutTransitioning,
    completeLogoutTransition,
  } = useAuth();

  const initialRoute = readRouteFromUrl();
  const initialNormalized = normalizeRouteForRole(initialRoute.rawTab, initialRoute.rawSubtab, isAdmin);

  const [welcomeAvatarFailed, setWelcomeAvatarFailed] = useState(false);
  const [activeTab, setActiveTab] = useState(() => initialNormalized.tab);
  const [intelligenceSubTab, setIntelligenceSubTab] = useState(() =>
    initialNormalized.tab === 'flood-intelligence' ? initialNormalized.subtab : 'satellite'
  );
  const [mapsInitialTab, setMapsInitialTab] = useState('current');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [dashboardData, setDashboardData] = useState(null);
  const [healthData, setHealthData] = useState(null);
  const [emergencyState, setEmergencyState] = useState(null);
  const [publicAdvisories, setPublicAdvisories] = useState([]);
  const [maintenanceStatus, setMaintenanceStatus] = useState({ enabled: false, message: '' });
  const [pendingReportsCount, setPendingReportsCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSyncingWeather, setIsSyncingWeather] = useState(false);
  const [error, setError] = useState(null);
  const [actionNotice, setActionNotice] = useState(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Modals state
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [isSimulationOpen, setIsSimulationOpen] = useState(false);
  const [isMlModelOpen, setIsMlModelOpen] = useState(false);
  const [modalStation, setModalStation] = useState(null);
  const [fingerprintTarget, setFingerprintTarget] = useState(null);

  // Active selection for map and weather telemetry
  const [selectedStation, setSelectedStation] = useState(null);

  // Simulation Intensity link for 3D Simulation / Digital Twin
  const [simIntensity, setSimIntensity] = useState(45);
  const [isSimActive, setIsSimActive] = useState(false);

  const buildRouteUrl = useCallback((safeTab, safeSubtab = '') => {
    const url = new URL(window.location.href);
    if (safeTab === 'admin-overview' || safeTab === 'user-dashboard') {
      url.searchParams.delete('tab');
      url.searchParams.delete('subtab');
    } else {
      url.searchParams.set('tab', safeTab);
      if (safeSubtab) {
        url.searchParams.set('subtab', safeSubtab);
      } else {
        url.searchParams.delete('subtab');
      }
    }
    return url.toString();
  }, []);

  const applyRouteState = useCallback(
    (rawTab, rawSubtab = '', historyMode = 'push') => {
      if (rawTab === 'location-search') {
        setMapsInitialTab('marked');
      } else if (rawTab === 'google-maps' || rawTab === 'my-location') {
        setMapsInitialTab('current');
      }

      const normalized = normalizeRouteForRole(rawTab, rawSubtab, isAdmin);
      setActiveTab(normalized.tab);
      if (normalized.tab === 'flood-intelligence') {
        setIntelligenceSubTab(normalized.subtab || 'satellite');
      }

      if (historyMode !== 'none') {
        try {
          const targetUrl = buildRouteUrl(normalized.tab, normalized.subtab);
          if (targetUrl !== window.location.href) {
            if (historyMode === 'replace') {
              window.history.replaceState(normalized, '', targetUrl);
            } else {
              window.history.pushState(normalized, '', targetUrl);
            }
          }
        } catch {
          // Ignore history errors in restricted contexts
        }
      }
    },
    [buildRouteUrl, isAdmin]
  );

  useEffect(() => {
    if (!isFirebaseAuthenticated || !sessionReady) return;
    const { rawTab, rawSubtab } = readRouteFromUrl();
    applyRouteState(rawTab || getDefaultTabForRole(isAdmin), rawSubtab, 'replace');
  }, [isFirebaseAuthenticated, sessionReady, isAdmin, applyRouteState]);

  const navigateToTab = useCallback(
    (nextTab, nextSubtab = '') => {
      applyRouteState(nextTab, nextSubtab, 'push');
    },
    [applyRouteState]
  );

  useEffect(() => {
    const onPopState = () => {
      if (!isFirebaseAuthenticated) {
        try {
          const cleanPath = window.location.pathname || '/';
          if (window.location.search) {
            window.history.replaceState({ loggedOut: true }, '', cleanPath);
          }
        } catch {
          // ignore
        }
        setActiveTab(getDefaultTabForRole(false));
        return;
      }
      const { rawTab, rawSubtab } = readRouteFromUrl();
      applyRouteState(rawTab || getDefaultTabForRole(isAdmin), rawSubtab, 'none');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [isFirebaseAuthenticated, isAdmin, applyRouteState]);

  const fetchEmergencyAlerts = useCallback(async () => {
    if (!isFirebaseAuthenticated || !sessionReady) return;
    try {
      const [alertsRes, advisoriesRes] = await Promise.all([
        api.getEmergencyAlerts(activeAuthToken).catch(() => null),
        api.getPublicAdvisories().catch(() => null),
      ]);
      if (alertsRes) setEmergencyState(alertsRes);
      if (advisoriesRes) {
        setPublicAdvisories(advisoriesRes.advisories || []);
        setMaintenanceStatus({
          enabled: Boolean(advisoriesRes.maintenanceMode),
          message: advisoriesRes.maintenanceMessage || '',
        });
      }
    } catch {
      // Preserve last known state on transient failure
    }
  }, [isFirebaseAuthenticated, sessionReady, activeAuthToken]);

  const fetchData = useCallback(async () => {
    if (!isFirebaseAuthenticated || !sessionReady) return;
    try {
      setRefreshing(true);
      const [summary, health, alertsRes, advisoriesRes, overviewRes] = await Promise.all([
        api.getDashboardSummary(),
        api.getHealth().catch((err) => ({ status: 'degraded', error: err.message })),
        api.getEmergencyAlerts(activeAuthToken).catch(() => null),
        api.getPublicAdvisories().catch(() => null),
        isAdmin ? api.getAdminOverview().catch(() => null) : Promise.resolve(null),
      ]);

      setDashboardData(summary);
      setHealthData(health);
      if (alertsRes) setEmergencyState(alertsRes);
      if (advisoriesRes) {
        setPublicAdvisories(advisoriesRes.advisories || []);
        setMaintenanceStatus({
          enabled: Boolean(advisoriesRes.maintenanceMode),
          message: advisoriesRes.maintenanceMessage || '',
        });
      }
      if (isAdmin && overviewRes?.reports) {
        setPendingReportsCount(Number(overviewRes.reports.pending || 0));
      } else if (!isAdmin) {
        setPendingReportsCount(0);
      }

      setError(null);

      setModalStation((prev) => {
        if (!prev || !summary?.locations) return prev;
        return summary.locations.find((l) => l.id === prev.id) || prev;
      });
      setSelectedStation((prev) => {
        if (!prev || !summary?.locations) return prev;
        return summary.locations.find((l) => l.id === prev.id) || prev;
      });
    } catch (err) {
      console.error('Fetch error in App:', err);
      setError(err.message || 'Failed to connect to backend server.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isFirebaseAuthenticated, sessionReady, activeAuthToken, isAdmin]);

  useEffect(() => {
    if (!isFirebaseAuthenticated || !sessionReady) {
      setDashboardData(null);
      setEmergencyState(null);
      setPublicAdvisories([]);
      setPendingReportsCount(0);
      setError(null);
      setActionNotice(null);
      setIsCalculatorOpen(false);
      setIsSimulationOpen(false);
      setIsMlModelOpen(false);
      setModalStation(null);
      setSelectedStation(null);
      setMobileSidebarOpen(false);
      if (authStatus === 'unauthenticated') {
        setActiveTab(getDefaultTabForRole(false));
        setIntelligenceSubTab('satellite');
      }
      setLoading(true);
      return undefined;
    }

    fetchData();
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchData();
      }
    }, 15000);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchData();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isFirebaseAuthenticated, sessionReady, fetchData]);

  useEffect(() => {
    setWelcomeAvatarFailed(false);
  }, [welcomeBanner?.photoURL, userProfile?.photoURL, firebaseUser?.photoURL]);

  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const handleAcknowledgeAlert = async (alertId) => {
    try {
      await api.acknowledgeAlert(alertId, {
        operator_name: userProfile?.displayName || 'Control Operator',
        notes: 'Barricades & pumps activated.',
      });
      setActionNotice(null);
      await fetchData();
    } catch (err) {
      setActionNotice(`Failed to acknowledge alert: ${err.message}`);
    }
  };

  const handleResolveAlert = async (alertId) => {
    try {
      await api.resolveAlert(alertId, {
        operator_name: userProfile?.displayName || 'Control Operator',
        resolution_notes: 'Water level confirmed safely receded.',
      });
      setActionNotice(null);
      await fetchData();
    } catch (err) {
      setActionNotice(`Failed to resolve alert: ${err.message}`);
    }
  };

  const handleTriggerCloudburstOnStation = async (locationId) => {
    try {
      await api.injectSimulationScenario({
        scenario: 'monsoon_cloudburst',
        location_id: locationId,
      });
      setActionNotice(null);
      await fetchData();
    } catch (err) {
      setActionNotice(`Failed to simulate crisis: ${err.message}`);
    }
  };

  const handleSyncWeather = async () => {
    try {
      setIsSyncingWeather(true);
      await api.syncWeather();
      setActionNotice(null);
      await fetchData();
    } catch (err) {
      setActionNotice(`Weather API Notice: ${err.message}`);
    } finally {
      setIsSyncingWeather(false);
    }
  };

  if (authStatus === 'loading' || (authStatus === 'authenticated' && !sessionReady)) {
    return (
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          height: '100vh',
          background: 'var(--bg-app-gradient)',
          color: 'var(--text-secondary)',
          padding: '24px',
        }}
      >
        <div
          className="glass-panel"
          style={{
            padding: '28px 32px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '12px',
            maxWidth: '420px',
          }}
        >
          <Loader2 size={28} className="animate-spin" style={{ color: 'var(--accent-text)' }} />
          <div
            style={{
              fontSize: '1.05rem',
              fontWeight: '800',
              color: 'var(--accent-text)',
              letterSpacing: '0.06em',
            }}
          >
            VERIFYING SECURE SESSION...
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Validating Firebase credentials and loading your Urban Flood workspace.
          </div>
        </div>
      </div>
    );
  }

  if (!isFirebaseAuthenticated) {
    if (logoutTransitioning) {
      return <FloodVanishLogoutOverlay onComplete={completeLogoutTransition} />;
    }
    return <AuthPortalView />;
  }

  if (loading && !dashboardData) {
    return (
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          height: '100vh',
          background: 'var(--bg-app-gradient)',
          color: 'var(--text-secondary)',
          padding: '24px',
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: '1.25rem',
              fontWeight: '800',
              color: 'var(--accent-text)',
              marginBottom: '0.5rem',
              letterSpacing: '0.04em',
            }}
          >
            URBAN FLOOD COMMAND CENTER
          </div>
          <div style={{ fontSize: '0.85rem' }}>
            Synchronizing hydrological sensors, maps & early warning feeds...
          </div>
        </div>
      </div>
    );
  }

  const overallLevel = dashboardData?.overall_city_risk_level || 'LOW';
  const overallScore =
    dashboardData?.overall_city_risk_score !== undefined
      ? `${dashboardData.overall_city_risk_score}/100`
      : '0/100';
  const activeThreats = dashboardData?.active_threats || [];
  const pendingEmergencyCount = isAdmin ? emergencyState?.pendingCount || 0 : 0;
  const latestPendingAlert = isAdmin ? emergencyState?.pendingAlerts?.[0] || null : null;
  const safeActiveTab = normalizeTabForRole(activeTab, isAdmin, intelligenceSubTab);

  return (
    <InteractiveWaterBackground variant="dashboard">
      <div
        className="app-shell app-shell-over-water"
        style={{
          minHeight: '100vh',
          color: 'var(--text-primary)',
          display: 'flex',
        }}
      >
      {/* Role-Scoped Collapsible Sidebar */}
      <Sidebar
        activeTab={safeActiveTab}
        onSelectTab={navigateToTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        pendingAlertsCount={isAdmin ? pendingEmergencyCount : 0}
        pendingReportsCount={isAdmin ? pendingReportsCount : 0}
        isAdmin={isAdmin}
      />

      {/* Right Main Shell */}
      <div
        className="app-main-column"
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {gmpQuotaExceeded && (
          <div
            role="status"
            style={{
              position: 'sticky',
              top: 0,
              zIndex: 1100,
              background: '#fef3c7',
              color: '#78350f',
              borderBottom: '1px solid #f59e0b',
              padding: '10px 20px',
              fontSize: '0.8rem',
              fontWeight: '600',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <span>
              This preview uses a shared Google Maps demo key whose daily quota was reached. Wait until tomorrow, or swap in a free-tier Google Maps key of your own in Secrets.{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noreferrer"
                style={{ color: '#92400e', textDecoration: 'underline', fontWeight: '800' }}
              >
                Quota details
              </a>
            </span>
            <button
              type="button"
              onClick={() => setGmpQuotaExceeded(false)}
              style={{
                background: '#f59e0b',
                color: '#451a03',
                padding: '3px 10px',
                borderRadius: '6px',
                fontSize: '0.72rem',
                fontWeight: '800',
              }}
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Unified Single-Row Top Header */}
        <Header
          health={healthData}
          isRefreshing={refreshing}
          onRefresh={fetchData}
          onOpenSimulation={isAdmin ? () => setIsSimulationOpen(true) : undefined}
          onOpenMlModel={isAdmin ? () => setIsMlModelOpen(true) : undefined}
          activeTab={safeActiveTab}
          onTabChange={navigateToTab}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          pendingAlertsCount={isAdmin ? pendingEmergencyCount : 0}
          isAdmin={isAdmin}
        />

        {/* Platform Maintenance Notice */}
        {maintenanceStatus.enabled && (
          <div className="content-section-pad" style={{ padding: '12px 20px 0 20px' }}>
            <div
              role="status"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                flexWrap: 'wrap',
                padding: '10px 14px',
                borderRadius: '10px',
                background: 'rgba(245, 158, 11, 0.14)',
                border: '1px solid rgba(245, 158, 11, 0.45)',
                color: '#fbbf24',
                fontSize: '0.8rem',
                fontWeight: '700',
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Wrench size={15} />
                <span>
                  {maintenanceStatus.message ||
                    'Scheduled hydrological maintenance is currently in progress.'}
                </span>
              </span>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigateToTab('settings')}
                  className="glass-btn-secondary"
                  style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                >
                  Manage in Settings
                </button>
              )}
            </div>
          </div>
        )}

        {/* Dismissible Verified Sign-In Welcome Banner */}
        {welcomeBanner && (
          <div className="content-section-pad" style={{ padding: '14px 20px 0 20px' }}>
            <div
              role="status"
              className="glass-panel"
              style={{
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
                borderColor: 'var(--glass-accent-border)',
                background: 'var(--glass-bg-strong)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                {(() => {
                  const avatarSrc =
                    userProfile?.photoURL || firebaseUser?.photoURL || welcomeBanner.photoURL;
                  const displayName =
                    userProfile?.displayName || firebaseUser?.displayName || welcomeBanner.name;
                  const initials =
                    String(displayName || 'UF')
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0].toUpperCase())
                      .join('') || 'UF';
                  if (avatarSrc && !welcomeAvatarFailed) {
                    return (
                      <img
                        src={avatarSrc}
                        alt={displayName}
                        referrerPolicy="no-referrer"
                        onError={() => setWelcomeAvatarFailed(true)}
                        style={{
                          width: '38px',
                          height: '38px',
                          borderRadius: '10px',
                          objectFit: 'cover',
                          border: '1px solid var(--accent-primary)',
                          flexShrink: 0,
                        }}
                      />
                    );
                  }
                  return (
                    <div
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '10px',
                        background: 'var(--accent-soft)',
                        border: '1px solid var(--accent-primary)',
                        color: 'var(--accent-text)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: '900',
                        fontSize: '0.84rem',
                        flexShrink: 0,
                      }}
                    >
                      {initials}
                    </div>
                  );
                })()}

                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      flexWrap: 'wrap',
                      fontSize: '0.9rem',
                      fontWeight: '800',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span>
                      Welcome, {userProfile?.displayName || firebaseUser?.displayName || welcomeBanner.name}
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '0.68rem',
                        fontWeight: '800',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        background: 'var(--risk-low-bg)',
                        border: '1px solid var(--risk-low)',
                        color: 'var(--risk-low)',
                      }}
                    >
                      <ShieldCheck size={12} />
                      {isAdmin ? 'Administrator Access' : 'Public User Access'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    Signed in as {userProfile?.email || firebaseUser?.email || welcomeBanner.email} •{' '}
                    {isAdmin
                      ? 'Full administrative control, sensor management, SMS approval & platform settings active.'
                      : 'Public flood risk monitoring, live advisories & personal SMS alerts active.'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={dismissWelcomeBanner}
                aria-label="Dismiss welcome banner"
                className="glass-btn-secondary"
                style={{ padding: '6px 10px', borderRadius: '8px', flexShrink: 0 }}
              >
                <X size={14} />
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Global Location Search & Live GPS Bar */}
        <div className="content-section-pad" style={{ padding: '14px 20px 0 20px' }}>
          <GlobalLocationIntelligenceBar
            selectedLocation={selectedStation}
            onSelectLocation={(loc) => setSelectedStation(loc)}
            onOpenLiveLocation={() => navigateToTab(isAdmin ? 'google-maps' : 'my-location')}
          />
        </div>

        {/* Pending Emergency SMS Approval Shortcut Bar (Admin Only) */}
        {isAdmin && pendingEmergencyCount > 0 && safeActiveTab !== 'emergency-alerts' && (
          <div className="content-section-pad" style={{ padding: '0 20px 12px 20px' }}>
            <div
              role="alert"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                padding: '11px 16px',
                borderRadius: '12px',
                background: 'var(--risk-critical-bg)',
                border: '1px solid rgba(239, 68, 68, 0.55)',
                boxShadow: '0 6px 20px rgba(239, 68, 68, 0.14)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <ShieldAlert size={18} style={{ color: 'var(--risk-critical)', flexShrink: 0 }} />
                <div style={{ fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                  <strong style={{ color: 'var(--risk-critical)' }}>
                    CRITICAL FLOOD CONDITION DETECTED
                  </strong>{' '}
                  —{' '}
                  {pendingEmergencyCount === 1 && latestPendingAlert
                    ? `${latestPendingAlert.locationName} (${latestPendingAlert.riskScore}/100) awaits SMS approval.`
                    : `${pendingEmergencyCount} critical locations await your explicit SMS approval.`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigateToTab('emergency-alerts')}
                style={{
                  background: '#dc2626',
                  color: '#ffffff',
                  borderRadius: '8px',
                  padding: '7px 13px',
                  fontSize: '0.75rem',
                  fontWeight: '800',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                Review &amp; Approve SMS <ArrowRight size={13} />
              </button>
            </div>
          </div>
        )}

        {/* Active Risk Alert Banner */}
        <div className="content-section-pad" style={{ padding: '0 20px 12px 20px' }}>
          <RiskAlertBanner />
        </div>

        {(error || actionNotice) && (
          <div className="content-section-pad" style={{ padding: '0 20px 12px 20px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                background: 'var(--risk-critical-bg)',
                border: '1px solid rgba(239, 68, 68, 0.45)',
                color: 'var(--risk-critical)',
                borderRadius: '10px',
                padding: '10px 14px',
                fontSize: '0.82rem',
                fontWeight: '600',
              }}
            >
              <span>{error || actionNotice}</span>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setActionNotice(null);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'inherit',
                  cursor: 'pointer',
                  fontWeight: '800',
                  whiteSpace: 'nowrap',
                }}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Role-Isolated Main Content Area */}
        <main className="content-section-pad" style={{ flex: 1, padding: '0 20px 24px 20px' }}>
          <Suspense fallback={<ViewLoadingFallback />}>
            {isAdmin ? (
              <>
                {/* ADMIN 1. Admin Overview & Live Telemetry */}
                {safeActiveTab === 'admin-overview' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <AdminOverviewView onNavigateTab={navigateToTab} />

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(225px, 1fr))',
                        gap: '16px',
                      }}
                    >
                      <StatCard
                        title="OVERALL CITY RISK"
                        value={overallScore}
                        subtitle={`Classification: ${overallLevel}`}
                        badgeText={overallLevel}
                        badgeClass={overallLevel}
                        riskBorderClass={`risk-${overallLevel}`}
                        icon={Shield}
                      />
                      <StatCard
                        title="PEAK MONSOON RAINFALL"
                        value={dashboardData?.peak_rainfall_intensity_mmh ?? 0}
                        unit="mm/h"
                        subtitle="3-hour accumulation window"
                        icon={CloudRain}
                      />
                      <StatCard
                        title="MAX CANAL SURGE"
                        value={dashboardData?.max_water_level_m ?? 0}
                        unit="m"
                        subtitle="Sensor danger baseline"
                        icon={Droplets}
                      />
                      <StatCard
                        title="ACTIVE THREAT ALARMS"
                        value={activeThreats.length}
                        subtitle="Culvert / underpass breaches"
                        badgeText={activeThreats.length > 0 ? 'ACTIVE' : 'CLEAR'}
                        badgeClass={activeThreats.length > 0 ? 'CRITICAL' : 'LOW'}
                        riskBorderClass={activeThreats.length > 0 ? 'risk-CRITICAL' : 'risk-LOW'}
                        icon={AlertOctagon}
                      />
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                        gap: '20px',
                      }}
                    >
                      <div className="glass-panel" style={{ padding: '16px' }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: '12px',
                            gap: '8px',
                          }}
                        >
                          <div
                            style={{
                              fontSize: '0.9rem',
                              fontWeight: '800',
                              color: 'var(--text-primary)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                            }}
                          >
                            <MapPin size={16} style={{ color: 'var(--accent-text)' }} />
                            Live Sensor Hydrological Map
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <button
                              type="button"
                              onClick={() => navigateToTab('sensor-monitoring')}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--accent-text)',
                                fontSize: '0.75rem',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontWeight: '700',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <Radio size={13} /> Sensor Telemetry
                            </button>
                            <button
                              type="button"
                              onClick={() => navigateToTab('risk-assessment')}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--accent-text)',
                                fontSize: '0.75rem',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontWeight: '700',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              Risk Assessment <ArrowRight size={13} />
                            </button>
                          </div>
                        </div>
                        <MapComponent
                          locations={dashboardData?.locations || []}
                          selectedLocation={selectedStation}
                          onSelectLocation={(loc) => setSelectedStation(loc)}
                          onDeselect={() => setSelectedStation(null)}
                          height="380px"
                        />
                      </div>

                      <div>
                        <WeatherWidget
                          selectedLocation={selectedStation}
                          locations={dashboardData?.locations || []}
                          onSelectLocation={(loc) => setSelectedStation(loc)}
                        />
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                        gap: '20px',
                      }}
                    >
                      <ThreatList threats={activeThreats} />
                      <AlertFeed
                        alerts={dashboardData?.recent_alerts || []}
                        onAcknowledge={handleAcknowledgeAlert}
                        onResolve={handleResolveAlert}
                        canModerate={true}
                      />
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                        gap: '20px',
                      }}
                    >
                      <RiskDistribution distribution={dashboardData?.risk_distribution} />
                      <LocationTable
                        locations={dashboardData?.locations || []}
                        onSelectLocation={(loc) => setModalStation(loc)}
                        onExplainRisk={(loc) => setFingerprintTarget({ location: loc })}
                      />
                    </div>

                    <FloodRadarPanel
                      locations={dashboardData?.locations || []}
                      selectedLocation={selectedStation}
                      onSelectLocation={(loc) => setSelectedStation(loc)}
                      onRunFingerprint={(loc) => setFingerprintTarget({ location: loc })}
                    />
                  </div>
                )}

                {/* ADMIN 2. IoT Sensor Data Monitoring (Read-Only Telemetry) */}
                {safeActiveTab === 'sensor-monitoring' && (
                  <SensorMonitoringView
                    locations={dashboardData?.locations || []}
                    allowManagement={false}
                  />
                )}

                {/* ADMIN 3. Sensor Management (Register, Edit, Delete & Ingest) */}
                {safeActiveTab === 'sensor-management' && (
                  <SensorMonitoringView
                    locations={dashboardData?.locations || []}
                    allowManagement={true}
                  />
                )}

                {/* ADMIN 4. Flood Intelligence Suite */}
                {safeActiveTab === 'flood-intelligence' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div
                      className="glass-panel"
                      style={{
                        padding: '14px 18px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '12px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontWeight: '900',
                          fontSize: '0.96rem',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <Radar size={18} style={{ color: 'var(--accent-text)' }} />
                        <span>FLOOD INTELLIGENCE SUITE</span>
                      </div>

                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {[
                          { id: 'satellite', label: 'Satellite Radar', icon: Satellite },
                          { id: 'hotspots', label: 'Flood Hotspots', icon: Flame },
                          { id: 'history', label: 'Historical Records', icon: Clock },
                          { id: 'command', label: 'Infrastructure Impact', icon: Server },
                        ].map((sub) => {
                          const Icon = sub.icon;
                          const active = intelligenceSubTab === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => navigateToTab('flood-intelligence', sub.id)}
                              className={active ? 'glass-btn-primary' : 'glass-btn-secondary'}
                              style={{ padding: '7px 12px', fontSize: '0.76rem' }}
                            >
                              <Icon size={14} />
                              {sub.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {intelligenceSubTab === 'satellite' && (
                      <SatelliteIntelligenceView locations={dashboardData?.locations || []} />
                    )}
                    {intelligenceSubTab === 'hotspots' && (
                      <FloodHotspotsView
                        onSelectHotspot={(item) => {
                          setSelectedStation(item);
                          navigateToTab('digital-twin');
                        }}
                      />
                    )}
                    {intelligenceSubTab === 'history' && (
                      <HistoryPage locations={dashboardData?.locations || []} />
                    )}
                    {intelligenceSubTab === 'command' && <AdminCommandCentreView />}
                  </div>
                )}

                {/* ADMIN 5. Live Monitoring */}
                {safeActiveTab === 'live-monitoring' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <UserDashboardView
                      onNavigateTab={navigateToTab}
                      locations={dashboardData?.locations || []}
                      advisories={publicAdvisories}
                    />
                    <EmergencyAssistanceView
                      selectedLocation={selectedStation}
                      locations={dashboardData?.locations || []}
                    />
                  </div>
                )}

                {/* ADMIN 6. Flood Risk Assessment */}
                {safeActiveTab === 'risk-assessment' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <div
                      className="glass-panel"
                      style={{
                        padding: '18px 20px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '12px',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '1.05rem', fontWeight: '900', color: 'var(--text-primary)' }}>
                          HYDROLOGICAL RISK ASSESSMENT &amp; STATION DIAGNOSTICS
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          Inspect station water levels, trigger live weather syncs, or run scenario tests.
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={handleSyncWeather}
                          disabled={isSyncingWeather}
                          className="glass-btn-secondary"
                        >
                          <RefreshCw size={14} className={isSyncingWeather ? 'animate-spin' : ''} />
                          {isSyncingWeather ? 'Syncing Weather...' : 'Sync Live Weather'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsSimulationOpen(true)}
                          className="glass-btn-primary"
                        >
                          <CloudLightning size={14} />
                          Crisis Injection
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsMlModelOpen(true)}
                          className="glass-btn-secondary"
                        >
                          <Cpu size={14} />
                          ML Risk Model
                        </button>
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                        gap: '20px',
                      }}
                    >
                      <RiskDistribution distribution={dashboardData?.risk_distribution} />
                      <LocationTable
                        locations={dashboardData?.locations || []}
                        onSelectLocation={(loc) => setModalStation(loc)}
                        onExplainRisk={(loc) => setFingerprintTarget({ location: loc })}
                      />
                    </div>

                    <RiskMapPage
                      locations={dashboardData?.locations || []}
                      selectedLocation={selectedStation}
                      onSelectLocation={(loc) => setSelectedStation(loc)}
                      onOpenStationDetail={(loc) => setModalStation(loc)}
                      onExplainRisk={(loc) => setFingerprintTarget({ location: loc })}
                      onOpenSimulation={() => setIsSimulationOpen(true)}
                      onSyncWeather={handleSyncWeather}
                      isSyncingWeather={isSyncingWeather}
                      lastUpdated={dashboardData?.last_updated_human}
                      dashboardSummary={dashboardData}
                      canSimulate={true}
                    />

                    <FloodRadarPanel
                      locations={dashboardData?.locations || []}
                      selectedLocation={selectedStation}
                      onSelectLocation={(loc) => setSelectedStation(loc)}
                      onRunFingerprint={(loc) => setFingerprintTarget({ location: loc })}
                    />
                  </div>
                )}

                {/* ADMIN 7. Google Maps Live Location & Street View */}
                {safeActiveTab === 'google-maps' && (
                  <LiveLocationDashboardView
                    initialTab={mapsInitialTab}
                    onSelectStation={(loc) => setSelectedStation(loc)}
                    onNavigateToTwin={() => navigateToTab('digital-twin')}
                    onRunFingerprint={(payload) => setFingerprintTarget(payload)}
                  />
                )}

                {/* ADMIN 8. 3D Flood Simulation */}
                {safeActiveTab === '3d-simulation' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <CityDigitalTwin3D
                      selectedLocation={selectedStation}
                      locations={dashboardData?.locations || []}
                      onSelectLocation={(loc) => setSelectedStation(loc)}
                      simulationIntensity={simIntensity}
                      isSimulating={true}
                      onToggleSimulation={() => setIsSimActive(!isSimActive)}
                    />
                    <EmergencyAssistanceView
                      selectedLocation={selectedStation}
                      locations={dashboardData?.locations || []}
                    />
                  </div>
                )}

                {/* ADMIN 9. City Digital Twin */}
                {safeActiveTab === 'digital-twin' && (
                  <CityDigitalTwin3D
                    selectedLocation={selectedStation}
                    locations={dashboardData?.locations || []}
                    onSelectLocation={(loc) => setSelectedStation(loc)}
                    simulationIntensity={simIntensity}
                    isSimulating={isSimActive}
                    onToggleSimulation={() => setIsSimActive(!isSimActive)}
                  />
                )}

                {/* ADMIN 10. What-If Simulator */}
                {safeActiveTab === 'what-if' && (
                  <WhatIfSimulatorView
                    onSyncWithDigitalTwin={(intensity) => {
                      setSimIntensity(intensity);
                      setIsSimActive(true);
                      navigateToTab('3d-simulation');
                    }}
                  />
                )}

                {/* ADMIN 11. Emergency Alerts & TextBee Approval Queue */}
                {safeActiveTab === 'emergency-alerts' && (
                  <EmergencyAlertsView
                    mode="admin"
                    viewKind="management"
                    emergencyState={emergencyState}
                    onReloadEmergencyAlerts={fetchEmergencyAlerts}
                    onNavigateToSmsSettings={() => navigateToTab('sms-settings')}
                    locations={dashboardData?.locations || []}
                    advisories={publicAdvisories}
                  />
                )}

                {/* ADMIN 12. SMS Settings & Gateway Controls */}
                {safeActiveTab === 'sms-settings' && (
                  <SmsAlertSettingsView
                    mode="admin"
                    locations={dashboardData?.locations || []}
                    selectedLocation={selectedStation}
                  />
                )}

                {/* ADMIN 13. Public Flood Reports & Verification */}
                {safeActiveTab === 'public-reports' && <CommunityReportsView mode="admin" />}

                {/* ADMIN 14. User Management & Role Directory */}
                {safeActiveTab === 'user-management' && <AdminUserManagementView />}

                {/* ADMIN 15. AI and Analytics */}
                {safeActiveTab === 'ai-assistant' && (
                  <GeminiAiAssistantView selectedLocation={selectedStation} isAdmin={true} />
                )}

                {/* ADMIN 16. System Settings */}
                {safeActiveTab === 'settings' && (
                  <AdminSystemSettingsView onSettingsUpdated={fetchData} />
                )}

                {/* ADMIN 17. Admin Profile */}
                {safeActiveTab === 'my-profile' && (
                  <UserProfileView onNavigateSms={() => navigateToTab('sms-settings')} />
                )}
              </>
            ) : (
              <>
                {/* USER 1. Public Flood Portal Dashboard */}
                {safeActiveTab === 'user-dashboard' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <UserDashboardView
                      onNavigateTab={navigateToTab}
                      locations={dashboardData?.locations || []}
                      advisories={publicAdvisories}
                    />
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                        gap: '20px',
                      }}
                    >
                      <WeatherWidget
                        selectedLocation={selectedStation}
                        locations={dashboardData?.locations || []}
                        onSelectLocation={(loc) => setSelectedStation(loc)}
                      />
                      <AlertFeed
                        alerts={dashboardData?.recent_alerts || []}
                        canModerate={false}
                      />
                    </div>

                    <FloodRadarPanel
                      locations={dashboardData?.locations || []}
                      selectedLocation={selectedStation}
                      onSelectLocation={(loc) => setSelectedStation(loc)}
                      onRunFingerprint={(loc) => setFingerprintTarget({ location: loc })}
                    />
                  </div>
                )}

                {/* USER 2. Live Flood Map (Read-Only Visualization) */}
                {safeActiveTab === 'live-map' && (
                  <RiskMapPage
                    locations={dashboardData?.locations || []}
                    selectedLocation={selectedStation}
                    onSelectLocation={(loc) => setSelectedStation(loc)}
                    onOpenStationDetail={(loc) => setModalStation(loc)}
                    onExplainRisk={(loc) => setFingerprintTarget({ location: loc })}
                    onSyncWeather={handleSyncWeather}
                    isSyncingWeather={isSyncingWeather}
                    lastUpdated={dashboardData?.last_updated_human}
                    dashboardSummary={dashboardData}
                    canSimulate={false}
                  />
                )}

                {/* USER 3 & 4. My Location Assessment & Location Search */}
                {(safeActiveTab === 'my-location' || safeActiveTab === 'location-search') && (
                  <LiveLocationDashboardView
                    initialTab={mapsInitialTab}
                    onSelectStation={(loc) => setSelectedStation(loc)}
                    onRunFingerprint={(payload) => setFingerprintTarget(payload)}
                  />
                )}

                {/* USER 5. Public Advisories (Read-Only) */}
                {safeActiveTab === 'public-advisories' && (
                  <EmergencyAlertsView
                    mode="user"
                    viewKind="advisories"
                    emergencyState={emergencyState}
                    onReloadEmergencyAlerts={fetchEmergencyAlerts}
                    onNavigateToSmsSettings={() => navigateToTab('my-sms')}
                    locations={dashboardData?.locations || []}
                    advisories={publicAdvisories}
                  />
                )}

                {/* USER 6. Emergency Notifications (Read-Only) */}
                {safeActiveTab === 'emergency-notifications' && (
                  <EmergencyAlertsView
                    mode="user"
                    viewKind="notifications"
                    emergencyState={emergencyState}
                    onReloadEmergencyAlerts={fetchEmergencyAlerts}
                    onNavigateToSmsSettings={() => navigateToTab('my-sms')}
                    locations={dashboardData?.locations || []}
                    advisories={publicAdvisories}
                  />
                )}

                {/* USER 7. My SMS Settings (Personal Opt-in & Phone Verification Only) */}
                {safeActiveTab === 'my-sms' && (
                  <SmsAlertSettingsView
                    mode="user"
                    locations={dashboardData?.locations || []}
                    selectedLocation={selectedStation}
                  />
                )}

                {/* USER 8. Report Flooding (Citizen Submission) */}
                {safeActiveTab === 'report-flooding' && <CommunityReportsView mode="submit" />}

                {/* USER 9. My Reports & Verified Public Feed */}
                {safeActiveTab === 'my-reports' && <CommunityReportsView mode="my-reports" />}

                {/* USER 10. AI Safety Assistant */}
                {safeActiveTab === 'ai-safety' && (
                  <GeminiAiAssistantView selectedLocation={selectedStation} isAdmin={false} />
                )}

                {/* USER 11. My Profile */}
                {safeActiveTab === 'my-profile' && (
                  <UserProfileView onNavigateSms={() => navigateToTab('my-sms')} />
                )}

                {/* USER 12. Personal Appearance & Theme Settings */}
                {safeActiveTab === 'settings' && <SettingsView />}
              </>
            )}
          </Suspense>
        </main>
      </div>

      {/* Admin-Only Simulation & Model Modals */}
      {isAdmin && (
        <>
          <WhatIfCalculatorModal
            isOpen={isCalculatorOpen}
            onClose={() => setIsCalculatorOpen(false)}
          />

          <SimulationControlsModal
            isOpen={isSimulationOpen}
            locations={dashboardData?.locations || []}
            onClose={() => setIsSimulationOpen(false)}
            onScenarioTriggered={fetchData}
          />

          <MlModelModal
            isOpen={isMlModelOpen}
            onClose={() => setIsMlModelOpen(false)}
          />
        </>
      )}

      {/* Station Detail Modal */}
      <StationDetailModal
        location={modalStation}
        isOpen={Boolean(modalStation)}
        onClose={() => setModalStation(null)}
        onTriggerCloudburst={isAdmin ? (id) => handleTriggerCloudburstOnStation(id) : undefined}
        canSimulate={isAdmin}
      />

      {/* Risk Fingerprint AI & Explainability Modal */}
      <RiskFingerprintModal
        isOpen={Boolean(fingerprintTarget)}
        location={fingerprintTarget?.location || null}
        assessment={fingerprintTarget?.assessment || null}
        onClose={() => setFingerprintTarget(null)}
      />
      </div>
    </InteractiveWaterBackground>
  );
}
