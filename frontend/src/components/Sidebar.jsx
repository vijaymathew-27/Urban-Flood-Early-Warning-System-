import React, { useState, useEffect } from 'react';
import {
  Waves,
  LayoutDashboard,
  Radar,
  Activity,
  Gauge,
  MapPin,
  Layers,
  Building2,
  Sliders,
  Siren,
  MessageSquare,
  FileWarning,
  Bot,
  Settings,
  User,
  ChevronLeft,
  ChevronRight,
  X,
  LogOut,
  Radio,
  Wrench,
  Users,
  Compass,
  Navigation,
  Search,
  Megaphone,
  BellRing,
  AlertOctagon,
  ClipboardList,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const ADMIN_SIDEBAR_GROUPS = [
  {
    id: 'admin-core-group',
    label: 'CORE OPERATIONS',
    items: [
      { id: 'admin-overview', label: 'Admin Overview', icon: LayoutDashboard },
      { id: 'sensor-monitoring', label: 'Sensor Data Monitoring', icon: Radio },
      { id: 'sensor-management', label: 'Sensor Management', icon: Wrench },
      { id: 'flood-intelligence', label: 'Flood Intelligence', icon: Radar },
      { id: 'live-monitoring', label: 'Live Monitoring', icon: Activity },
      { id: 'risk-assessment', label: 'Risk Assessment', icon: Gauge },
    ],
  },
  {
    id: 'admin-spatial-group',
    label: 'SPATIAL & SIMULATION',
    items: [
      { id: 'google-maps', label: 'Google Maps', icon: MapPin },
      { id: '3d-simulation', label: '3D Simulation', icon: Layers },
      { id: 'digital-twin', label: 'City Digital Twin', icon: Building2 },
      { id: 'what-if', label: 'What-If Simulator', icon: Sliders },
    ],
  },
  {
    id: 'admin-alerts-group',
    label: 'ALERTS & MODERATION',
    items: [
      { id: 'emergency-alerts', label: 'Emergency Alerts', icon: Siren, hasPendingBadge: true },
      { id: 'sms-settings', label: 'SMS Management', icon: MessageSquare },
      {
        id: 'public-reports',
        label: 'Public Reports',
        icon: FileWarning,
        hasPendingReportsBadge: true,
      },
    ],
  },
  {
    id: 'admin-system-group',
    label: 'GOVERNANCE & SYSTEM',
    items: [
      { id: 'user-management', label: 'User Management', icon: Users },
      { id: 'ai-assistant', label: 'AI and Analytics', icon: Bot },
      { id: 'settings', label: 'System Settings', icon: Settings },
      { id: 'my-profile', label: 'Admin Profile', icon: User },
    ],
  },
];

export const USER_SIDEBAR_GROUPS = [
  {
    id: 'user-portal-group',
    label: 'PUBLIC FLOOD PORTAL',
    items: [
      { id: 'user-dashboard', label: 'My Dashboard', icon: LayoutDashboard },
      { id: 'live-map', label: 'Live Flood Map', icon: Compass },
      { id: 'my-location', label: 'My Location Assessment', icon: Navigation },
      { id: 'location-search', label: 'Location Search', icon: Search },
    ],
  },
  {
    id: 'user-alerts-group',
    label: 'ALERTS & PERSONAL SMS',
    items: [
      { id: 'public-advisories', label: 'Public Advisories', icon: Megaphone },
      { id: 'emergency-notifications', label: 'Emergency Notifications', icon: BellRing },
      { id: 'my-sms', label: 'My SMS Settings', icon: MessageSquare },
    ],
  },
  {
    id: 'user-community-group',
    label: 'COMMUNITY & SAFETY',
    items: [
      { id: 'report-flooding', label: 'Report Flooding', icon: AlertOctagon },
      { id: 'my-reports', label: 'My Reports', icon: ClipboardList },
      { id: 'ai-safety', label: 'AI Safety Assistant', icon: Bot },
    ],
  },
  {
    id: 'user-account-group',
    label: 'ACCOUNT & PREFERENCES',
    items: [
      { id: 'my-profile', label: 'My Profile', icon: User },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const ADMIN_VALID_TABS = new Set(
  ADMIN_SIDEBAR_GROUPS.flatMap((g) => g.items.map((item) => item.id))
);

export const USER_VALID_TABS = new Set(
  USER_SIDEBAR_GROUPS.flatMap((g) => g.items.map((item) => item.id))
);

export const SIDEBAR_NAV_GROUPS = ADMIN_SIDEBAR_GROUPS;

export const SIDEBAR_VALID_TABS = new Set([
  ...ADMIN_VALID_TABS,
  ...USER_VALID_TABS,
]);

export const TAB_TITLE_MAP = [...ADMIN_SIDEBAR_GROUPS, ...USER_SIDEBAR_GROUPS]
  .flatMap((g) => g.items)
  .reduce((acc, item) => {
    acc[item.id] = item.label;
    return acc;
  }, {});

export function getSidebarGroupsForRole(isAdmin) {
  return isAdmin ? ADMIN_SIDEBAR_GROUPS : USER_SIDEBAR_GROUPS;
}

export function getDefaultTabForRole(isAdmin) {
  return isAdmin ? 'admin-overview' : 'user-dashboard';
}

export default function Sidebar({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  pendingAlertsCount = 0,
  pendingReportsCount = 0,
  isAdmin: isAdminProp,
}) {
  const { firebaseUser, userProfile, subscriber, logout, isAdmin: authIsAdmin } = useAuth();
  const isAdmin = typeof isAdminProp === 'boolean' ? isAdminProp : Boolean(authIsAdmin);
  const navGroups = getSidebarGroupsForRole(isAdmin);
  const defaultTab = getDefaultTabForRole(isAdmin);
  const [avatarError, setAvatarError] = useState(false);

  const photoUrl = userProfile?.photoURL || firebaseUser?.photoURL || '';
  const displayName =
    userProfile?.displayName ||
    firebaseUser?.displayName ||
    subscriber?.name ||
    (firebaseUser?.email ? firebaseUser.email.split('@')[0] : 'Urban Flood User');
  const email = userProfile?.email || firebaseUser?.email || '';
  const initials =
    String(displayName)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('') || 'UF';

  useEffect(() => {
    setAvatarError(false);
  }, [photoUrl]);

  const handleNavClick = (tabId, event) => {
    event?.currentTarget?.blur?.();
    onSelectTab(tabId);
    onCloseMobile?.();
  };

  const handleLogout = async () => {
    onCloseMobile?.();
    await logout();
  };

  const renderSidebarBody = (isMobileDrawer = false) => {
    const isCompact = !isMobileDrawer && collapsed;

    return (
      <div
        className="sidebar-shell"
        style={{
          width: isMobileDrawer ? '276px' : isCompact ? '74px' : '264px',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: 'var(--glass-bg-strong)',
          backdropFilter: 'blur(var(--glass-blur))',
          WebkitBackdropFilter: 'blur(var(--glass-blur))',
          borderRight: '1px solid var(--glass-border)',
          boxShadow: 'var(--glass-shadow)',
          transition: 'width 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
          overflow: 'hidden',
        }}
      >
        {/* Top Brand + Collapse/Close Toggle */}
        <div
          style={{
            padding: isCompact ? '14px 12px' : '14px 16px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: isCompact ? 'center' : 'space-between',
            gap: '10px',
            minHeight: '64px',
          }}
        >
          <button
            type="button"
            onClick={() => handleNavClick(defaultTab)}
            title="Urban Flood Early Warning System"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              minWidth: 0,
              textAlign: 'left',
            }}
          >
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'var(--accent-primary)',
                color: 'var(--accent-contrast)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                boxShadow: '0 0 14px var(--accent-glow)',
              }}
            >
              <Waves size={20} />
            </div>
            {!isCompact && (
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '0.88rem',
                    fontWeight: '900',
                    color: 'var(--text-primary)',
                    letterSpacing: '0.03em',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  URBAN FLOOD
                </div>
                <div
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: '800',
                    color: isAdmin ? '#fbbf24' : 'var(--accent-text)',
                    letterSpacing: '0.06em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {isAdmin ? 'ADMIN CONTROL PANEL' : 'PUBLIC SAFETY PORTAL'}
                </div>
              </div>
            )}
          </button>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="glass-btn-secondary"
              style={{ padding: '6px', borderRadius: '8px', flexShrink: 0 }}
            >
              <X size={16} />
            </button>
          ) : (
            !isCompact && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="glass-btn-secondary"
                style={{ padding: '6px', borderRadius: '8px', flexShrink: 0 }}
              >
                <ChevronLeft size={16} />
              </button>
            )
          )}
        </div>

        {/* Expand button when collapsed on desktop */}
        {isCompact && (
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '10px' }}>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="glass-btn-secondary"
              style={{ padding: '6px 10px', borderRadius: '8px' }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}

        {/* Categorized Scrollable Navigation */}
        <nav
          aria-label="Primary Navigation"
          className="sidebar-scroll"
          style={{
            flex: 1,
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: isCompact ? '10px 8px' : '12px 10px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          {navGroups.map((group) => (
            <div key={group.id}>
              {!isCompact && (
                <div
                  style={{
                    fontSize: '0.64rem',
                    fontWeight: '800',
                    letterSpacing: '0.08em',
                    color: 'var(--text-muted)',
                    padding: '0 10px 6px 10px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {group.label}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  const badgeValue = item.hasPendingBadge
                    ? pendingAlertsCount
                    : item.hasPendingReportsBadge
                    ? pendingReportsCount
                    : 0;
                  const showBadge = badgeValue > 0;
                  const isAlertBadge = Boolean(item.hasPendingBadge);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={(e) => handleNavClick(item.id, e)}
                      title={isCompact ? `${item.label}${showBadge ? ` (${badgeValue})` : ''}` : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      data-nav-id={item.id}
                      data-active={isActive ? 'true' : 'false'}
                      className={`sidebar-nav-item ${isActive ? 'sidebar-nav-item--active active' : ''} ${
                        isCompact ? 'sidebar-nav-item--compact' : ''
                      }`}
                    >
                      <span
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          minWidth: 0,
                        }}
                      >
                        <Icon
                          size={17}
                          className="sidebar-nav-icon"
                          style={{
                            flexShrink: 0,
                            color:
                              showBadge && isAlertBadge && !isActive
                                ? 'var(--risk-critical)'
                                : undefined,
                          }}
                        />
                        {!isCompact && (
                          <span
                            style={{
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {item.label}
                          </span>
                        )}
                      </span>

                      {showBadge && (
                        <span
                          className={`tabular-nums ${isAlertBadge ? 'badge-pulse-alert' : ''}`}
                          style={{
                            position: isCompact ? 'absolute' : 'static',
                            top: isCompact ? '4px' : undefined,
                            right: isCompact ? '6px' : undefined,
                            minWidth: isCompact ? '17px' : '22px',
                            height: isCompact ? '17px' : '20px',
                            padding: isCompact ? '0 4px' : '0 6px',
                            borderRadius: '9999px',
                            background: isAlertBadge ? '#dc2626' : 'var(--risk-moderate)',
                            color: '#ffffff',
                            fontSize: '0.68rem',
                            fontWeight: '900',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: isAlertBadge ? '0 0 10px rgba(239, 68, 68, 0.55)' : 'none',
                            flexShrink: 0,
                          }}
                        >
                          {badgeValue}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom User Profile & Logout Section */}
        <div
          style={{
            padding: isCompact ? '10px 8px' : '12px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--glass-bg-subtle)',
          }}
        >
          {isCompact ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={() => handleNavClick('my-profile')}
                title={`${displayName}${email ? ` (${email})` : ''}`}
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  overflow: 'hidden',
                  background: 'var(--accent-soft)',
                  border: '1px solid var(--accent-primary)',
                  color: 'var(--accent-text)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.76rem',
                  fontWeight: '900',
                }}
              >
                {photoUrl && !avatarError ? (
                  <img
                    src={photoUrl}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarError(true)}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <span>{initials}</span>
                )}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                title="Logout"
                aria-label="Logout"
                style={{
                  width: '38px',
                  height: '32px',
                  borderRadius: '8px',
                  background: 'var(--risk-critical-bg)',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  color: 'var(--risk-critical)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <LogOut size={14} />
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button
                type="button"
                onClick={() => handleNavClick('my-profile')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  textAlign: 'left',
                  padding: '4px',
                  borderRadius: '8px',
                }}
              >
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    overflow: 'hidden',
                    background: 'var(--accent-soft)',
                    border: '1px solid var(--accent-primary)',
                    color: 'var(--accent-text)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    fontSize: '0.78rem',
                    fontWeight: '900',
                  }}
                >
                  {photoUrl && !avatarError ? (
                    <img
                      src={photoUrl}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarError(true)}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <span>{initials}</span>
                  )}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: '0.79rem',
                      fontWeight: '800',
                      color: 'var(--text-primary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {displayName}
                  </div>
                  <div
                    style={{
                      fontSize: '0.67rem',
                      color: 'var(--accent-text)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {email || 'Verified Account'}
                  </div>
                  {subscriber?.maskedPhone && (
                    <div
                      className="tabular-nums"
                      style={{
                        fontSize: '0.64rem',
                        color: 'var(--text-muted)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      SMS: {subscriber.maskedPhone}
                    </div>
                  )}
                </div>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '8px',
                  background: 'var(--risk-critical-bg)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  color: 'var(--risk-critical)',
                  fontSize: '0.74rem',
                  fontWeight: '800',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                }}
              >
                <LogOut size={13} />
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <aside className="desktop-sidebar-wrapper" aria-label="Unified Platform Sidebar">
        {renderSidebarBody(false)}
      </aside>

      {mobileOpen && (
        <div
          className="mobile-sidebar-backdrop"
          role="presentation"
          onClick={onCloseMobile}
        >
          <div
            className="mobile-sidebar-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarBody(true)}
          </div>
        </div>
      )}
    </>
  );
}
