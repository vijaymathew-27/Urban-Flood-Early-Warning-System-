import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import AdminSidebar, { ADMIN_VALID_TABS } from './components/AdminSidebar';
import UserSidebar, { USER_VALID_TABS } from './components/UserSidebar';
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
} from 'lucide-react';

// Lazy-loaded feature modules & role panels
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
const SettingsView = lazy(() => import('./components/SettingsView'));
const AdminOverviewView = lazy(() => import('./components/AdminOverviewView'));
const AdminUserManagementView = lazy(() => import('./components/AdminUserManagementView'));
const AdminSystemSettingsView = lazy(() => import('./components/AdminSystemSettingsView'));
const UserDashboardView = lazy(() => import('./components/UserDashboardView'));
const UserProfileView = lazy(() => import('./components/UserProfileView'));

function readRawTabFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('tab') || '';
  } catch {
    return '';
  }
}

function getSafeTabForRole(tab, isAdmin) {
  const validSet = isAdmin ? ADMIN_VALID_TABS : USER_VALID_TABS;
  const fallback = isAdmin ? 'admin-overview' : 'user-dashboard';
  if (tab && validSet.has(tab)) return tab;
  return fallback;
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
    isAdmin,
    userRole,
    roleReady,
    welcomeBanner,
    dismissWelcomeBanner,
    firebaseUser,
    userProfile,
  } = useAuth();

  const [welcomeAvatarFailed, setWelcomeAvatarFailed] = useState(false);
  const [activeTab, setActiveTab] = useState(() => readRawTabFromUrl() || 'user-dashboard');
  const [intelligenceSubTab, setIntelligenceSubTab] = useState('satellite'); // 'satellite' | 'hotspots' | 'history' | 'command'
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

  // Admin Modals state
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [isSimulationOpen, setIsSimulationOpen] = useState(false);
  const [isMlModelOpen, setIsMlModelOpen] = useState(false);
  const [modalStation, setModalStation] = useState(null);

  // Active selection for map and weather telemetry
  const [selectedStation, setSelectedStation] = useState(null);

  // Simulation Intensity link for 3D Simulation / Digital Twin
  const [simIntensity, setSimIntensity] = useState(45);
  const [isSimActive, setIsSimActive] = useState(false);

  const syncUrlToTab = useCallback((safeTab, isAdminRole) => {
    const defaultTab = isAdminRole ? 'admin-overview' : 'user-dashboard';
    try {
      const url = new URL(window.location.href);
      if (safeTab === defaultTab) {
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('tab', safeTab);
      }
      if (url.toString() !== window.location.href) {
        window.history.replaceState({ tab: safeTab }, '', url.toString());
      }
    } catch {
      // Ignore history errors in restricted contexts
    }
  }, []);

  // Strict RBAC tab validation whenever role changes or auth completes
  useEffect(() => {
    if (!isFirebaseAuthenticated || !roleReady) return;
    setActiveTab((prev) => {
      const safe = getSafeTabForRole(prev, isAdmin);
      syncUrlToTab(safe, isAdmin);
      return safe;
    });
  }, [isFirebaseAuthenticated, roleReady, isAdmin, syncUrlToTab]);

  // Navigate with browser Back/Forward history sync and strict RBAC enforcement
  const navigateToTab = useCallback(
    (nextTab) => {
      const safeTab = getSafeTabForRole(nextTab, isAdmin);
      setActiveTab(safeTab);
      const defaultTab = isAdmin ? 'admin-overview' : 'user-dashboard';
      try {
        const url = new URL(window.location.href);
        if (safeTab === defaultTab) {
          url.searchParams.delete('tab');
        } else {
          url.searchParams.set('tab', safeTab);
        }
        if (url.toString() !== window.location.href) {
          window.history.pushState({ tab: safeTab }, '', url.toString());
        }
      } catch {
        // Ignore history errors in restricted contexts
      }
    },
    [isAdmin]
  );

  useEffect(() => {
    const onPopState = () => {
      const raw = readRawTabFromUrl();
      setActiveTab(getSafeTabForRole(raw, isAdmin));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [isAdmin]);

  const fetchEmergencyAlerts = useCallback(async () => {
    if (!isFirebaseAuthenticated || !roleReady) return;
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
  }, [isFirebaseAuthenticated, roleReady, activeAuthToken]);

  const fetchData = useCallback(async () => {
    if (!isFirebaseAuthenticated || !roleReady) return;
    try {
      setRefreshing(true);
      const requests = [
        api.getDashboardSummary(),
        api.getHealth().catch((err) => ({ status: 'degraded', error: err.message })),
        api.getEmergencyAlerts(activeAuthToken).catch(() => null),
        api.getPublicAdvisories().catch(() => null),
        isAdmin ? api.getAdminOverview().catch(() => null) : Promise.resolve(null),
      ];

      const [summary, health, alertsRes, advisoriesRes, adminOverviewRes] =
        await Promise.all(requests);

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
      if (isAdmin && adminOverviewRes?.reports) {
        setPendingReportsCount(Number(adminOverviewRes.reports.pending || 0));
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
  }, [isFirebaseAuthenticated, roleReady, activeAuthToken, isAdmin]);

  // Visibility-aware telemetry polling (strictly gated on verified RBAC session)
  useEffect(() => {
    if (!isFirebaseAuthenticated || !roleReady) {
      setDashboardData(null);
      setEmergencyState(null);
      setPublicAdvisories([]);
      setPendingReportsCount(0);
      setError(null);
      setActionNotice(null);
      setIsCalculatorOpen(false);
      setIsSimulationOpen(false);
      setIsMlModelOpen(false);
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
  }, [isFirebaseAuthenticated, roleReady, fetchData]);

  useEffect(() => {
    setWelcomeAvatarFailed(false);
  }, [welcomeBanner?.photoURL, userProfile?.photoURL, firebaseUser?.photoURL]);

  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const handleAcknowledgeAlert = async (alertId) => {
    if (!isAdmin) return;
    try {
      await api.acknowledgeAlert(alertId, {
        operator_name: userProfile?.displayName || 'Administrator',
        notes: 'Barricades & pumps activated.',
      });
      setActionNotice(null);
      await fetchData();
    } catch (err) {
      setActionNotice(`Failed to acknowledge alert: ${err.message}`);
    }
  };

  const handleResolveAlert = async (alertId) => {
    if (!isAdmin) return;
    try {
      await api.resolveAlert(alertId, {
        operator_name: userProfile?.displayName || 'Administrator',
        resolution_notes: 'Water level confirmed safely receded.',
      });
      setActionNotice(null);
      await fetchData();
    } catch (err) {
      setActionNotice(`Failed to resolve alert: ${err.message}`);
    }
  };

  const handleTriggerCloudburstOnStation = async (locationId) => {
    if (!isAdmin) return;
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
    if (!isAdmin) return;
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

  // Show loading screen while Firebase Auth or backend RBAC role is resolving
  if (authStatus === 'loading' || (authStatus === 'authenticated' && !roleReady)) {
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
            Validating Firebase credentials and role-based access permissions.
          </div>
        </div>
      </div>
    );
  }

  if (!isFirebaseAuthenticated) {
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
            {isAdmin ? 'ADMIN COMMAND CENTRE' : 'URBAN FLOOD SAFETY PORTAL'}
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
  const safeActiveTab = getSafeTabForRole(activeTab, isAdmin);

  return (
    <div
      className="app-shell"
      style={{
        background: 'var(--bg-app-gradient)',
        minHeight: '100vh',
        color: 'var(--text-primary)',
        display: 'flex',
      }}
    >
      {/* Role-Specific Collapsible Sidebar */}
      {isAdmin ? (
        <AdminSidebar
          activeTab={safeActiveTab}
          onSelectTab={navigateToTab}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          pendingAlertsCount={pendingEmergencyCount}
          pendingReportsCount={pendingReportsCount}
        />
      ) : (
        <UserSidebar
          activeTab={safeActiveTab}
          onSelectTab={navigateToTab}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          advisoriesCount={publicAdvisories.length}
        />
      )}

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

        {/* Role-Aware Single-Row Top Header */}
        <Header
          health={healthData}
          isRefreshing={refreshing}
          onRefresh={fetchData}
          onOpenSimulation={isAdmin ? () => setIsSimulationOpen(true) : null}
          onOpenMlModel={isAdmin ? () => setIsMlModelOpen(true) : null}
          activeTab={safeActiveTab}
          onTabChange={navigateToTab}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          pendingAlertsCount={pendingEmergencyCount}
          userRole={userRole || 'user'}
        />

        {/* Platform Maintenance Notice (when toggled in System Settings) */}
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
                  onClick={() => navigateToTab('system-settings')}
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
                        background: isAdmin ? 'rgba(245, 158, 11, 0.18)' : 'var(--risk-low-bg)',
                        border: `1px solid ${isAdmin ? 'rgba(245, 158, 11, 0.5)' : 'var(--risk-low)'}`,
                        color: isAdmin ? '#fbbf24' : 'var(--risk-low)',
                      }}
                    >
                      <ShieldCheck size={12} />
                      {isAdmin ? 'Administrator Role' : 'Public User Role'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    Signed in as {userProfile?.email || firebaseUser?.email || welcomeBanner.email} •{' '}
                    {isAdmin
                      ? 'Full flood governance, monitoring & alert approval active.'
                      : 'Live local flood maps, advisories & safety monitoring active.'}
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

        {/* Admin-Only Pending Emergency SMS Approval Bar */}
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
                Review & Approve SMS <ArrowRight size={13} />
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

        {/* Main Role-Isolated Content Area */}
        <main className="content-section-pad" style={{ flex: 1, padding: '0 20px 24px 20px' }}>
          <Suspense fallback={<ViewLoadingFallback />}>
            {isAdmin ? (
              <>
                {/* 1. Admin Overview */}
                {safeActiveTab === 'admin-overview' && (
                  <AdminOverviewView onNavigateTab={navigateToTab} />
                )}

                {/* 2. Flood Intelligence Hub (Satellite Radar, Hotspots, History, Command Diagnostics) */}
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '900', fontSize: '0.96rem', color: 'var(--text-primary)' }}>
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
                              onClick={() => setIntelligenceSubTab(sub.id)}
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

                    {intelligenceSubTab === 'satellite' && <SatelliteIntelligenceView />}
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

                {/* 3. Live Monitoring */}
                {safeActiveTab === 'live-monitoring' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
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
                  </div>
                )}

                {/* 4. Risk Assessment */}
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
                          HYDROLOGICAL RISK ASSESSMENT & STATION DIAGNOSTICS
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          Inspect station water levels, trigger live weather syncs, or run controlled crisis tests.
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
                      />
                    </div>

                    <RiskMapPage
                      locations={dashboardData?.locations || []}
                      selectedLocation={selectedStation}
                      onSelectLocation={(loc) => setSelectedStation(loc)}
                      onOpenStationDetail={(loc) => setModalStation(loc)}
                      onOpenSimulation={() => setIsSimulationOpen(true)}
                      onSyncWeather={handleSyncWeather}
                      isSyncingWeather={isSyncingWeather}
                      lastUpdated={dashboardData?.last_updated_human}
                      dashboardSummary={dashboardData}
                    />
                  </div>
                )}

                {/* 5. 3D Flood Simulation */}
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
                    <EmergencyAssistanceView selectedLocation={selectedStation} />
                  </div>
                )}

                {/* 6. City Digital Twin */}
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

                {/* 7. What-If Simulator */}
                {safeActiveTab === 'what-if' && (
                  <WhatIfSimulatorView
                    onSyncWithDigitalTwin={(intensity) => {
                      setSimIntensity(intensity);
                      setIsSimActive(true);
                      navigateToTab('3d-simulation');
                    }}
                  />
                )}

                {/* 8. Google Maps */}
                {safeActiveTab === 'google-maps' && (
                  <LiveLocationDashboardView
                    initialTab="current"
                    onSelectStation={(loc) => setSelectedStation(loc)}
                    onNavigateToTwin={() => navigateToTab('digital-twin')}
                  />
                )}

                {/* 9. Emergency Alert Management */}
                {safeActiveTab === 'emergency-alerts' && (
                  <EmergencyAlertsView
                    mode="admin"
                    viewKind="management"
                    emergencyState={emergencyState}
                    onReloadEmergencyAlerts={fetchEmergencyAlerts}
                    onNavigateToSmsSettings={() => navigateToTab('sms-management')}
                    locations={dashboardData?.locations || []}
                    advisories={publicAdvisories}
                  />
                )}

                {/* 10. SMS Management */}
                {safeActiveTab === 'sms-management' && (
                  <SmsAlertSettingsView
                    mode="admin"
                    locations={dashboardData?.locations || []}
                    selectedLocation={selectedStation}
                  />
                )}

                {/* 11. User Management */}
                {safeActiveTab === 'user-management' && <AdminUserManagementView />}

                {/* 12. Public Reports Moderation */}
                {safeActiveTab === 'public-reports' && (
                  <CommunityReportsView mode="admin" section="moderate" />
                )}

                {/* 13. AI and Analytics */}
                {safeActiveTab === 'ai-analytics' && (
                  <GeminiAiAssistantView mode="admin" selectedLocation={selectedStation} />
                )}

                {/* 14. System Settings */}
                {safeActiveTab === 'system-settings' && (
                  <AdminSystemSettingsView onSettingsUpdated={fetchData} />
                )}

                {/* 15. Admin Profile */}
                {safeActiveTab === 'admin-profile' && (
                  <UserProfileView
                    mode="admin"
                    onNavigateSms={() => navigateToTab('sms-management')}
                  />
                )}
              </>
            ) : (
              <>
                {/* 1. User Dashboard */}
                {safeActiveTab === 'user-dashboard' && (
                  <UserDashboardView
                    onNavigateTab={navigateToTab}
                    locations={dashboardData?.locations || []}
                    advisories={publicAdvisories}
                  />
                )}

                {/* 2. Live Flood Map (Read-Only Public View) */}
                {safeActiveTab === 'live-map' && (
                  <RiskMapPage
                    locations={dashboardData?.locations || []}
                    selectedLocation={selectedStation}
                    onSelectLocation={(loc) => setSelectedStation(loc)}
                    onOpenStationDetail={(loc) => setModalStation(loc)}
                    onOpenSimulation={null}
                    onSyncWeather={null}
                    lastUpdated={dashboardData?.last_updated_human}
                    dashboardSummary={dashboardData}
                  />
                )}

                {/* 3. My Location Assessment */}
                {safeActiveTab === 'my-location' && (
                  <LiveLocationDashboardView
                    initialTab="current"
                    onSelectStation={(loc) => setSelectedStation(loc)}
                  />
                )}

                {/* 4. Location Search */}
                {safeActiveTab === 'location-search' && (
                  <LiveLocationDashboardView
                    initialTab="marked"
                    onSelectStation={(loc) => setSelectedStation(loc)}
                  />
                )}

                {/* 5. Public Flood Advisories */}
                {safeActiveTab === 'advisories' && (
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

                {/* 6. Emergency Notifications */}
                {safeActiveTab === 'notifications' && (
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

                {/* 7. My SMS Settings */}
                {safeActiveTab === 'my-sms' && (
                  <SmsAlertSettingsView
                    mode="user"
                    locations={dashboardData?.locations || []}
                    selectedLocation={selectedStation}
                  />
                )}

                {/* 8. Report Flooding */}
                {safeActiveTab === 'report-flooding' && (
                  <CommunityReportsView mode="user" section="report-flooding" />
                )}

                {/* 9. My Reports */}
                {safeActiveTab === 'my-reports' && (
                  <CommunityReportsView mode="user" section="my-reports" />
                )}

                {/* 10. AI Safety Assistant */}
                {safeActiveTab === 'ai-safety' && (
                  <GeminiAiAssistantView mode="user" selectedLocation={selectedStation} />
                )}

                {/* 11. My Profile */}
                {safeActiveTab === 'my-profile' && (
                  <UserProfileView
                    mode="user"
                    onNavigateSms={() => navigateToTab('my-sms')}
                  />
                )}

                {/* 12. User Settings (Theme, Glassmorphism & RGB Personalization) */}
                {safeActiveTab === 'user-settings' && <SettingsView />}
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

      {/* Station Detail Modal (Crisis simulation hidden for public users) */}
      <StationDetailModal
        location={modalStation}
        isOpen={Boolean(modalStation)}
        onClose={() => setModalStation(null)}
        onTriggerCloudburst={isAdmin ? (id) => handleTriggerCloudburstOnStation(id) : null}
        canSimulate={isAdmin}
      />
    </div>
  );
}
