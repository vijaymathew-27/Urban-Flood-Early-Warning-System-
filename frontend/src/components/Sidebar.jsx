import React, { useState, useEffect } from 'react';
import {
  Waves,
  LayoutDashboard,
  Map,
  MapPin,
  Building2,
  Sliders,
  Satellite,
  Flame,
  History,
  LifeBuoy,
  ShieldAlert,
  MessageSquare,
  Bot,
  Server,
  Users,
  Settings,
  ChevronLeft,
  ChevronRight,
  X,
  LogOut,
  LogIn,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const SIDEBAR_NAV_GROUPS = [
  {
    id: 'dashboard-group',
    label: 'DASHBOARD',
    items: [
      { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
      { id: 'map', label: 'Global Flood Map', icon: Map },
    ],
  },
  {
    id: 'intelligence-group',
    label: 'FLOOD INTELLIGENCE',
    items: [
      { id: 'livelocation', label: 'Live Location & Maps', icon: MapPin },
      { id: 'twin', label: '3D City Digital Twin', icon: Building2 },
      { id: 'whatif', label: 'What-If Simulator', icon: Sliders },
      { id: 'satellite', label: 'Satellite Flood Detection', icon: Satellite },
      { id: 'hotspots', label: 'Flood Hotspots', icon: Flame },
    ],
  },
  {
    id: 'monitoring-group',
    label: 'MONITORING',
    items: [
      { id: 'history', label: 'Historical Records', icon: History },
      { id: 'emergency', label: 'Emergency Safe Routes', icon: LifeBuoy },
    ],
  },
  {
    id: 'alerts-group',
    label: 'ALERT MANAGEMENT',
    items: [
      { id: 'alerts', label: 'Emergency Flood Alerts', icon: ShieldAlert, hasPendingBadge: true },
      { id: 'sms', label: 'SMS Alert Settings', icon: MessageSquare },
    ],
  },
  {
    id: 'ai-group',
    label: 'AI & ANALYTICS',
    items: [
      { id: 'assistant', label: 'Gemini AI Assistant', icon: Bot },
      { id: 'admin', label: 'Command Centre', icon: Server },
    ],
  },
  {
    id: 'community-group',
    label: 'COMMUNITY',
    items: [
      { id: 'community', label: 'Citizen Reports', icon: Users },
    ],
  },
  {
    id: 'settings-group',
    label: 'SETTINGS',
    items: [
      { id: 'settings', label: 'Appearance & Theme', icon: Settings },
    ],
  },
];

export const TAB_TITLE_MAP = SIDEBAR_NAV_GROUPS.flatMap((g) => g.items).reduce((acc, item) => {
  acc[item.id] = item.label;
  return acc;
}, {});

export default function Sidebar({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  pendingAlertsCount = 0,
}) {
  const {
    firebaseUser,
    userProfile,
    isFirebaseAuthenticated,
    authRole,
    subscriber,
    isAuthenticated,
    logout,
  } = useAuth();
  const [avatarError, setAvatarError] = useState(false);

  const photoUrl = userProfile?.photoURL || firebaseUser?.photoURL || '';
  const displayName =
    userProfile?.displayName ||
    firebaseUser?.displayName ||
    (authRole === 'admin' ? 'Control Room Admin' : subscriber?.name) ||
    (firebaseUser?.email ? firebaseUser.email.split('@')[0] : 'Guest Observer');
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
          width: isMobileDrawer ? '272px' : isCompact ? '74px' : '260px',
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
            onClick={() => handleNavClick('dashboard')}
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
                    fontWeight: '700',
                    color: 'var(--accent-text)',
                    letterSpacing: '0.06em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  EARLY WARNING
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
          aria-label="Primary Sidebar Navigation"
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
          {SIDEBAR_NAV_GROUPS.map((group) => (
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
                  const showBadge = item.hasPendingBadge && pendingAlertsCount > 0;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      title={isCompact ? `${item.label}${showBadge ? ` (${pendingAlertsCount} pending)` : ''}` : undefined}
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
                        fontSize: '0.8rem',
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
                            color: showBadge && !isActive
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
                            background: '#dc2626',
                            color: '#ffffff',
                            fontSize: '0.68rem',
                            fontWeight: '900',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: '0 0 10px rgba(239, 68, 68, 0.55)',
                            flexShrink: 0,
                          }}
                        >
                          {pendingAlertsCount}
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
                onClick={() => handleNavClick('sms')}
                title={
                  isFirebaseAuthenticated
                    ? `${displayName}${email ? ` (${email})` : ''}${subscriber?.maskedPhone ? ` • ${subscriber.maskedPhone}` : ''}`
                    : authRole === 'admin'
                    ? 'Operator Admin Authenticated'
                    : subscriber
                    ? `${subscriber.maskedPhone} (${subscriber.verified ? 'Verified' : 'Unverified'})`
                    : 'Guest Observer — Sign In'
                }
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  overflow: 'hidden',
                  background: isAuthenticated ? 'var(--accent-soft)' : 'var(--glass-bg)',
                  border: `1px solid ${isAuthenticated ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                  color: isAuthenticated ? 'var(--accent-text)' : 'var(--text-secondary)',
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
                ) : isFirebaseAuthenticated ? (
                  <span>{initials}</span>
                ) : authRole === 'admin' ? (
                  <ShieldCheck size={17} />
                ) : subscriber ? (
                  <UserCheck size={17} />
                ) : (
                  <LogIn size={17} />
                )}
              </button>
              {isAuthenticated && (
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Log out"
                  aria-label="Log out"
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
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    overflow: 'hidden',
                    background: isAuthenticated ? 'var(--accent-soft)' : 'var(--glass-bg)',
                    border: `1px solid ${isAuthenticated ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                    color: isAuthenticated ? 'var(--accent-text)' : 'var(--text-secondary)',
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
                  ) : isFirebaseAuthenticated ? (
                    <span>{initials}</span>
                  ) : authRole === 'admin' ? (
                    <ShieldCheck size={16} />
                  ) : subscriber ? (
                    <UserCheck size={16} />
                  ) : (
                    <LogIn size={16} />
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
                    className="tabular-nums"
                    style={{
                      fontSize: '0.68rem',
                      color: isAuthenticated ? 'var(--accent-text)' : 'var(--text-muted)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {authRole === 'admin'
                      ? 'Operator Admin • Gateway Ready'
                      : subscriber?.maskedPhone
                      ? `${subscriber.maskedPhone} • ${subscriber.verified ? 'SMS Verified' : 'SMS Unverified'}`
                      : email || 'Verified Account'}
                  </div>
                  {email && (authRole === 'admin' || subscriber?.maskedPhone) && (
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
              </div>

              {isAuthenticated ? (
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
                  Log Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleNavClick('sms')}
                  className="glass-btn-secondary"
                  style={{ width: '100%', padding: '7px 10px', fontSize: '0.74rem', whiteSpace: 'nowrap' }}
                >
                  <LogIn size={13} />
                  Register / Sign In
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="desktop-sidebar-wrapper" aria-label="Sidebar">
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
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
