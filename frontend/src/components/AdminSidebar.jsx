import React, { useState, useEffect } from 'react';
import {
  Waves,
  LayoutDashboard,
  Radar,
  Activity,
  ShieldAlert,
  Box,
  Building2,
  Sliders,
  MapPin,
  Siren,
  MessageSquare,
  Users,
  FileWarning,
  Bot,
  Settings,
  UserCog,
  LogOut,
  ChevronLeft,
  ChevronRight,
  X,
  Shield,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const ADMIN_SIDEBAR_GROUPS = [
  {
    id: 'admin-command-group',
    label: 'ADMIN COMMAND',
    items: [
      { id: 'admin-overview', label: 'Admin Overview', icon: LayoutDashboard },
      { id: 'flood-intelligence', label: 'Flood Intelligence', icon: Radar },
      { id: 'live-monitoring', label: 'Live Monitoring', icon: Activity },
      { id: 'risk-assessment', label: 'Risk Assessment', icon: ShieldAlert },
    ],
  },
  {
    id: 'admin-simulation-group',
    label: 'DIGITAL TWIN & MAPS',
    items: [
      { id: '3d-simulation', label: '3D Flood Simulation', icon: Box },
      { id: 'digital-twin', label: 'City Digital Twin', icon: Building2 },
      { id: 'what-if', label: 'What-If Simulator', icon: Sliders },
      { id: 'google-maps', label: 'Google Maps', icon: MapPin },
    ],
  },
  {
    id: 'admin-operations-group',
    label: 'OPERATIONS & GOVERNANCE',
    items: [
      {
        id: 'emergency-alerts',
        label: 'Emergency Alert Management',
        icon: Siren,
        hasPendingBadge: true,
      },
      { id: 'sms-management', label: 'SMS Management', icon: MessageSquare },
      { id: 'user-management', label: 'User Management', icon: Users },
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
    label: 'INTELLIGENCE & SYSTEM',
    items: [
      { id: 'ai-analytics', label: 'AI and Analytics', icon: Bot },
      { id: 'system-settings', label: 'System Settings', icon: Settings },
      { id: 'admin-profile', label: 'Admin Profile', icon: UserCog },
    ],
  },
];

export const ADMIN_TAB_TITLE_MAP = ADMIN_SIDEBAR_GROUPS.flatMap((g) => g.items).reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {}
);

export const ADMIN_VALID_TABS = new Set(Object.keys(ADMIN_TAB_TITLE_MAP));

export default function AdminSidebar({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  pendingAlertsCount = 0,
  pendingReportsCount = 0,
}) {
  const { firebaseUser, userProfile, logout } = useAuth();
  const [avatarError, setAvatarError] = useState(false);

  const photoUrl = userProfile?.photoURL || firebaseUser?.photoURL || '';
  const displayName =
    userProfile?.displayName ||
    firebaseUser?.displayName ||
    (firebaseUser?.email ? firebaseUser.email.split('@')[0] : 'Administrator');
  const email = userProfile?.email || firebaseUser?.email || '';
  const initials =
    String(displayName)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('') || 'AD';

  useEffect(() => {
    setAvatarError(false);
  }, [photoUrl]);

  const handleNavClick = (tabId) => {
    onSelectTab(tabId);
    onCloseMobile?.();
  };

  const handleLogout = async () => {
    await logout();
    onCloseMobile?.();
  };

  const renderSidebarBody = (isMobileDrawer = false) => {
    const isCompact = !isMobileDrawer && collapsed;

    return (
      <div
        className="sidebar-shell"
        style={{
          width: isMobileDrawer ? '276px' : isCompact ? '76px' : '268px',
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
        {/* Top Brand + ADMIN Badge */}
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
            onClick={() => handleNavClick('admin-overview')}
            title="Urban Flood Admin Control"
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
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    style={{
                      fontSize: '0.86rem',
                      fontWeight: '900',
                      color: 'var(--text-primary)',
                      letterSpacing: '0.03em',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    URBAN FLOOD
                  </span>
                  <span
                    style={{
                      fontSize: '0.6rem',
                      fontWeight: '900',
                      letterSpacing: '0.08em',
                      padding: '2px 6px',
                      borderRadius: '5px',
                      background: 'rgba(245, 158, 11, 0.18)',
                      border: '1px solid rgba(245, 158, 11, 0.5)',
                      color: '#fbbf24',
                    }}
                  >
                    ADMIN
                  </span>
                </div>
                <div
                  style={{
                    fontSize: '0.65rem',
                    fontWeight: '700',
                    color: 'var(--accent-text)',
                    letterSpacing: '0.05em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  CONTROL CENTER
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

        {/* 15 Admin Navigation Items + Logout below */}
        <nav
          aria-label="Administrator Navigation"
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
          {ADMIN_SIDEBAR_GROUPS.map((group) => (
            <div key={group.id}>
              {!isCompact && (
                <div
                  style={{
                    fontSize: '0.63rem',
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
                  const badgeCount = item.hasPendingBadge
                    ? pendingAlertsCount
                    : item.hasPendingReportsBadge
                    ? pendingReportsCount
                    : 0;
                  const showBadge = badgeCount > 0;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      title={isCompact ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: isCompact ? 'center' : 'space-between',
                        gap: '10px',
                        padding: isCompact ? '10px 8px' : '9px 11px',
                        borderRadius: '10px',
                        background: isActive ? 'var(--accent-soft)' : 'transparent',
                        border: isActive
                          ? '1px solid var(--accent-primary)'
                          : '1px solid transparent',
                        color: isActive ? 'var(--accent-text)' : 'var(--text-secondary)',
                        fontWeight: isActive ? '800' : '600',
                        fontSize: '0.79rem',
                        boxShadow: isActive ? '0 0 14px var(--accent-glow)' : 'none',
                        transition: 'all 0.16s ease',
                        position: 'relative',
                        textAlign: 'left',
                      }}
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
                          style={{
                            flexShrink: 0,
                            color:
                              item.hasPendingBadge && showBadge && !isActive
                                ? 'var(--risk-critical)'
                                : isActive
                                ? 'var(--accent-text)'
                                : 'var(--text-secondary)',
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
                          className="tabular-nums"
                          style={{
                            position: isCompact ? 'absolute' : 'static',
                            top: isCompact ? '4px' : undefined,
                            right: isCompact ? '6px' : undefined,
                            minWidth: isCompact ? '17px' : '22px',
                            height: isCompact ? '17px' : '20px',
                            padding: isCompact ? '0 4px' : '0 6px',
                            borderRadius: '9999px',
                            background: item.hasPendingBadge ? '#dc2626' : '#d97706',
                            color: '#ffffff',
                            fontSize: '0.67rem',
                            fontWeight: '900',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Admin Profile + Item 16: Logout */}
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
                onClick={() => handleNavClick('admin-profile')}
                title={`${displayName} (ADMIN)`}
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
                onClick={() => handleNavClick('admin-profile')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  width: '100%',
                  textAlign: 'left',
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
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      fontSize: '0.67rem',
                      color: '#fbbf24',
                      fontWeight: '800',
                    }}
                  >
                    <Shield size={11} />
                    <span>ADMIN • Full Control</span>
                  </div>
                  {email && (
                    <div
                      style={{
                        fontSize: '0.64rem',
                        color: 'var(--text-muted)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {email}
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
      <aside className="desktop-sidebar-wrapper" aria-label="Admin Sidebar">
        {renderSidebarBody(false)}
      </aside>

      {mobileOpen && (
        <div
          className="mobile-sidebar-backdrop"
          role="presentation"
          onClick={onCloseMobile}
        >
          <div className="mobile-sidebar-drawer" onClick={(e) => e.stopPropagation()}>
            {renderSidebarBody(true)}
          </div>
        </div>
      )}
    </>
  );
}
