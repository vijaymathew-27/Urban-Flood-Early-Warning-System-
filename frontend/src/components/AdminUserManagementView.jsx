import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Search,
  Shield,
  UserCheck,
  UserX,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Terminal,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function AdminUserManagementView() {
  const { userProfile } = useAuth();
  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState({ total: 0, active: 0, deactivated: 0, admins: 0 });
  const [auditLogs, setAuditLogs] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedUser, setSelectedUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState('');
  const [feedback, setFeedback] = useState(null);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      const [usersRes, logsRes] = await Promise.all([
        api.getAdminUsers(searchQuery.trim()),
        api.getAdminAuditLogs().catch(() => ({ logs: [] })),
      ]);
      setUsers(usersRes?.users || []);
      if (usersRes?.summary) setSummary(usersRes.summary);
      setAuditLogs(logsRes?.logs || []);
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to load user directory.' });
    } finally {
      setLoading(false);
    }
  }, [searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadUsers();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  const handleToggleStatus = async (u) => {
    const nextStatus = u.accountStatus === 'deactivated' ? 'active' : 'deactivated';
    setBusyUid(u.uid);
    setFeedback(null);
    try {
      const res = await api.updateAdminUserStatus(u.uid, nextStatus);
      setFeedback({
        type: 'success',
        text: `Account ${u.email || u.displayName} is now ${res.user?.accountStatus?.toUpperCase()}.`,
      });
      await loadUsers();
      if (selectedUser?.uid === u.uid && res.user) {
        setSelectedUser((prev) => ({ ...prev, ...res.user }));
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to update account status.' });
    } finally {
      setBusyUid('');
    }
  };

  const handleToggleRole = async (u) => {
    const nextRole = u.role === 'admin' ? 'user' : 'admin';
    setBusyUid(u.uid);
    setFeedback(null);
    try {
      const res = await api.updateAdminUserRole(u.uid, nextRole);
      setFeedback({
        type: 'success',
        text: `Role updated: ${u.email || u.displayName} is now ${res.user?.role?.toUpperCase()}.`,
      });
      await loadUsers();
      if (selectedUser?.uid === u.uid && res.user) {
        setSelectedUser((prev) => ({ ...prev, ...res.user }));
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to update user role.' });
    } finally {
      setBusyUid('');
    }
  };

  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (statusFilter !== 'ALL' && u.accountStatus !== statusFilter) return false;
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header */}
      <div
        className="glass-panel"
        style={{
          padding: '20px 24px',
          border: '1px solid var(--glass-accent-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.15rem', fontWeight: '900', color: 'var(--text-primary)' }}>
            <Users size={22} style={{ color: 'var(--accent-text)' }} />
            <span>USER MANAGEMENT & ROLE GOVERNANCE</span>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Inspect registered accounts, promote or revoke administrator privileges, activate/deactivate access, and review user flood reports.
          </div>
        </div>

        <button type="button" onClick={loadUsers} disabled={loading} className="glass-btn-secondary">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh Directory
        </button>
      </div>

      {/* Summary Counters */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
        {[
          { label: 'TOTAL USERS', value: summary.total, color: 'var(--text-primary)' },
          { label: 'ACTIVE ACCOUNTS', value: summary.active, color: 'var(--risk-low)' },
          { label: 'DEACTIVATED', value: summary.deactivated, color: 'var(--risk-critical)' },
          { label: 'ADMINISTRATORS', value: summary.admins, color: '#fbbf24' },
        ].map((kpi) => (
          <div key={kpi.label} className="glass-panel" style={{ padding: '14px 16px' }}>
            <div style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--text-muted)' }}>{kpi.label}</div>
            <div className="tabular-nums" style={{ fontSize: '1.55rem', fontWeight: '900', color: kpi.color, marginTop: '4px' }}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          role="status"
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.8rem',
            fontWeight: '600',
            background: feedback.type === 'error' ? 'var(--risk-critical-bg)' : 'var(--risk-low-bg)',
            border: `1px solid ${feedback.type === 'error' ? 'var(--risk-critical)' : 'var(--risk-low)'}`,
            color: feedback.type === 'error' ? 'var(--risk-critical)' : 'var(--risk-low)',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {feedback.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} style={{ color: 'inherit', fontWeight: '800' }}>
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="glass-panel" style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '420px' }}>
          <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, email, or UID..."
            className="glass-input"
            style={{ paddingLeft: '36px' }}
          />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          {(['ALL', 'admin', 'user']).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              style={{
                padding: '6px 11px',
                borderRadius: '8px',
                fontSize: '0.72rem',
                fontWeight: '800',
                background: roleFilter === r ? 'var(--accent-soft)' : 'var(--glass-bg-subtle)',
                border: `1px solid ${roleFilter === r ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                color: roleFilter === r ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              {r === 'ALL' ? 'All Roles' : r.toUpperCase()}
            </button>
          ))}
          {(['ALL', 'active', 'deactivated']).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              style={{
                padding: '6px 11px',
                borderRadius: '8px',
                fontSize: '0.72rem',
                fontWeight: '800',
                background: statusFilter === st ? 'var(--accent-soft)' : 'var(--glass-bg-subtle)',
                border: `1px solid ${statusFilter === st ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                color: statusFilter === st ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              {st === 'ALL' ? 'All Status' : st.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Users Table */}
      <div className="glass-panel" style={{ padding: '18px' }}>
        <div className="table-container">
          <table className="data-table" style={{ fontSize: '0.78rem' }}>
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Status</th>
                <th>SMS & Reports</th>
                <th>Last Activity</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px' }}>
                    {loading ? 'Loading users...' : 'No accounts match your filters.'}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = u.uid === userProfile?.uid;
                  const busy = busyUid === u.uid;
                  return (
                    <tr key={u.uid}>
                      <td>
                        <div style={{ fontWeight: '800', color: 'var(--text-primary)' }}>
                          {u.displayName} {isSelf && <span style={{ color: 'var(--accent-text)', fontSize: '0.68rem' }}>(You)</span>}
                        </div>
                        <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>{u.email || u.uid}</div>
                        <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                          {u.providerId} • {u.emailVerified ? 'Verified' : 'Unverified'}
                        </div>
                      </td>
                      <td>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontSize: '0.68rem',
                            fontWeight: '800',
                            background: u.role === 'admin' ? 'rgba(245, 158, 11, 0.16)' : 'var(--accent-soft)',
                            border: `1px solid ${u.role === 'admin' ? 'rgba(245, 158, 11, 0.5)' : 'var(--accent-primary)'}`,
                            color: u.role === 'admin' ? '#fbbf24' : 'var(--accent-text)',
                          }}
                        >
                          {u.role === 'admin' ? <Shield size={11} /> : <UserCheck size={11} />}
                          {u.role?.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontSize: '0.68rem',
                            fontWeight: '800',
                            background: u.accountStatus === 'active' ? 'var(--risk-low-bg)' : 'var(--risk-critical-bg)',
                            border: `1px solid ${u.accountStatus === 'active' ? 'var(--risk-low)' : 'var(--risk-critical)'}`,
                            color: u.accountStatus === 'active' ? 'var(--risk-low)' : 'var(--risk-critical)',
                          }}
                        >
                          {u.accountStatus?.toUpperCase()}
                        </span>
                      </td>
                      <td className="tabular-nums" style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                        <div>Reports: <strong>{u.reportsCount || 0}</strong></div>
                        <div>
                          SMS:{' '}
                          {u.smsSummary
                            ? `${u.smsSummary.maskedPhone} (${u.smsSummary.enabled ? 'ON' : 'OFF'})`
                            : 'Not linked'}
                        </div>
                      </td>
                      <td className="tabular-nums" style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '—'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => setSelectedUser(selectedUser?.uid === u.uid ? null : u)}
                            className="glass-btn-secondary"
                            style={{ padding: '4px 8px', fontSize: '0.7rem' }}
                          >
                            <Eye size={12} /> Inspect
                          </button>

                          <button
                            type="button"
                            disabled={busy || isSelf}
                            onClick={() => handleToggleRole(u)}
                            className="glass-btn-secondary"
                            title={isSelf ? 'Cannot change your own role' : undefined}
                            style={{
                              padding: '4px 8px',
                              fontSize: '0.7rem',
                              opacity: isSelf ? 0.45 : 1,
                              color: u.role === 'admin' ? 'var(--risk-moderate)' : 'var(--accent-text)',
                            }}
                          >
                            {u.role === 'admin' ? <ShieldOff size={12} /> : <ShieldCheck size={12} />}
                            {u.role === 'admin' ? 'Revoke Admin' : 'Make Admin'}
                          </button>

                          <button
                            type="button"
                            disabled={busy || isSelf}
                            onClick={() => handleToggleStatus(u)}
                            title={isSelf ? 'Cannot deactivate your own account' : undefined}
                            style={{
                              padding: '4px 8px',
                              borderRadius: '7px',
                              fontSize: '0.7rem',
                              fontWeight: '700',
                              opacity: isSelf ? 0.45 : 1,
                              background: u.accountStatus === 'active' ? 'var(--risk-critical-bg)' : 'var(--risk-low-bg)',
                              border: `1px solid ${u.accountStatus === 'active' ? 'var(--risk-critical)' : 'var(--risk-low)'}`,
                              color: u.accountStatus === 'active' ? 'var(--risk-critical)' : 'var(--risk-low)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            {u.accountStatus === 'active' ? <UserX size={12} /> : <UserCheck size={12} />}
                            {u.accountStatus === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected User Activity Inspection Drawer/Panel */}
      {selectedUser && (
        <div className="glass-panel" style={{ padding: '18px 20px', borderColor: 'var(--accent-primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <div>
              <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                Account Inspection: {selectedUser.displayName} ({selectedUser.email})
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                UID: {selectedUser.uid} • Created: {new Date(selectedUser.createdAt).toLocaleString()}
              </div>
            </div>
            <button type="button" onClick={() => setSelectedUser(null)} className="glass-btn-secondary" style={{ padding: '5px 10px', fontSize: '0.72rem' }}>
              Close
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
            <div className="glass-card" style={{ padding: '12px' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--accent-text)', marginBottom: '6px' }}>
                SMS Preferences Summary
              </div>
              {selectedUser.smsSummary ? (
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div>Phone: <strong>{selectedUser.smsSummary.maskedPhone}</strong></div>
                  <div>Verified: <strong>{selectedUser.smsSummary.verified ? 'Yes' : 'No'}</strong></div>
                  <div>SMS Alerts Enabled: <strong>{selectedUser.smsSummary.enabled ? 'Enabled' : 'Paused'}</strong></div>
                  <div>Subscribed Zones: <strong>{selectedUser.smsSummary.subscriptionsCount}</strong></div>
                </div>
              ) : (
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  No linked SMS phone registration found for this account.
                </div>
              )}
            </div>

            <div className="glass-card" style={{ padding: '12px' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--accent-text)', marginBottom: '6px' }}>
                Submitted Flood Reports ({selectedUser.reportsCount || 0})
              </div>
              {(selectedUser.reports || []).length === 0 ? (
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>No reports submitted by this user.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '160px', overflowY: 'auto' }}>
                  {selectedUser.reports.map((rep) => (
                    <div key={rep.id} style={{ fontSize: '0.74rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '4px' }}>
                      <strong>{rep.title || rep.location_name}</strong> — {rep.status} ({rep.water_depth_cm} cm)
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* RBAC Audit Trail */}
      <div className="glass-panel" style={{ padding: '18px 20px' }}>
        <div style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Terminal size={16} style={{ color: 'var(--accent-text)' }} />
          RBAC & Role Security Audit Log
        </div>
        {auditLogs.length === 0 ? (
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>No role or status governance events recorded yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '210px', overflowY: 'auto' }}>
            {auditLogs.slice(0, 20).map((evt) => (
              <div
                key={evt.id}
                className="glass-card"
                style={{
                  padding: '8px 12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                  fontSize: '0.74rem',
                }}
              >
                <div>
                  <span style={{ color: 'var(--accent-text)', fontWeight: '800', marginRight: '8px' }}>[{evt.action}]</span>
                  <span style={{ color: 'var(--text-primary)' }}>{evt.details}</span>
                </div>
                <span className="tabular-nums" style={{ fontSize: '0.68rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  {new Date(evt.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
