import React, { useState } from 'react';
import {
  User,
  Shield,
  Lock,
  Mail,
  MessageSquare,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  Save,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function UserProfileView({ mode = 'user', onNavigateSms }) {
  const {
    firebaseUser,
    userProfile,
    userRole,
    subscriber,
    updateDisplayName,
    changePassword,
    logout,
  } = useAuth();

  const [displayName, setDisplayName] = useState(
    userProfile?.displayName || firebaseUser?.displayName || ''
  );
  const [savingName, setSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const [feedback, setFeedback] = useState(null);

  const isPasswordAccount = Boolean(
    firebaseUser?.providerData?.some((p) => p.providerId === 'password')
  );

  const handleSaveName = async (e) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      setFeedback({ type: 'error', text: 'Display name must be at least 2 characters.' });
      return;
    }
    setSavingName(true);
    setFeedback(null);
    try {
      await updateDisplayName(trimmed);
      setFeedback({ type: 'success', text: 'Profile display name updated.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to update display name.' });
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setFeedback(null);
    if (!currentPassword) {
      setFeedback({ type: 'error', text: 'Enter your current password.' });
      return;
    }
    if (newPassword.length < 8 || !/\d/.test(newPassword) || !/[A-Za-z]/.test(newPassword)) {
      setFeedback({
        type: 'error',
        text: 'New password must be at least 8 characters and include letters and numbers.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    setSavingPwd(true);
    const res = await changePassword(currentPassword, newPassword);
    setSavingPwd(false);

    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Password change failed.' });
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setFeedback({ type: 'success', text: 'Password updated successfully.' });
  };

  const effectiveRole = mode === 'admin' || userRole === 'admin' ? 'ADMIN' : 'USER';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '1080px', margin: '0 auto' }}>
      {/* Header Banner */}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              background: effectiveRole === 'ADMIN' ? 'rgba(245, 158, 11, 0.16)' : 'var(--accent-soft)',
              border: `1px solid ${effectiveRole === 'ADMIN' ? 'rgba(245, 158, 11, 0.5)' : 'var(--accent-primary)'}`,
              color: effectiveRole === 'ADMIN' ? '#fbbf24' : 'var(--accent-text)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {effectiveRole === 'ADMIN' ? <Shield size={22} /> : <User size={22} />}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h1 style={{ fontSize: '1.15rem', fontWeight: '900', color: 'var(--text-primary)' }}>
                {effectiveRole === 'ADMIN' ? 'ADMINISTRATOR PROFILE' : 'MY ACCOUNT PROFILE'}
              </h1>
              <span
                style={{
                  fontSize: '0.66rem',
                  fontWeight: '900',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  background: effectiveRole === 'ADMIN' ? 'rgba(245, 158, 11, 0.18)' : 'var(--accent-soft)',
                  border: `1px solid ${effectiveRole === 'ADMIN' ? 'rgba(245, 158, 11, 0.5)' : 'var(--accent-primary)'}`,
                  color: effectiveRole === 'ADMIN' ? '#fbbf24' : 'var(--accent-text)',
                }}
              >
                {effectiveRole}
              </span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              {userProfile?.email || firebaseUser?.email}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => logout()}
          style={{
            padding: '8px 14px',
            borderRadius: '9px',
            background: 'var(--risk-critical-bg)',
            border: '1px solid rgba(239, 68, 68, 0.45)',
            color: 'var(--risk-critical)',
            fontSize: '0.78rem',
            fontWeight: '800',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <LogOut size={14} /> Logout
        </button>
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

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '18px', alignItems: 'start' }}>
        {/* Profile Details Form */}
        <form onSubmit={handleSaveName} className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <User size={17} style={{ color: 'var(--accent-text)' }} />
            Account Identity & Details
          </div>

          <div>
            <label style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="glass-input"
              required
            />
          </div>

          <div className="glass-card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.77rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Email Address</span>
              <strong style={{ color: 'var(--text-primary)' }}>{userProfile?.email || firebaseUser?.email}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Assigned Role</span>
              <strong style={{ color: effectiveRole === 'ADMIN' ? '#fbbf24' : 'var(--accent-text)' }}>{effectiveRole}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Account Status</span>
              <strong style={{ color: 'var(--risk-low)' }}>{(userProfile?.accountStatus || 'active').toUpperCase()}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>SMS Alerts Phone</span>
              <strong style={{ color: 'var(--text-primary)' }}>
                {subscriber?.maskedPhone
                  ? `${subscriber.maskedPhone} (${subscriber.verified ? 'Verified' : 'Unverified'})`
                  : 'Not registered'}
              </strong>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button type="submit" disabled={savingName} className="glass-btn-primary">
              <Save size={14} />
              {savingName ? 'Saving...' : 'Save Name'}
            </button>
            {onNavigateSms && (
              <button type="button" onClick={onNavigateSms} className="glass-btn-secondary">
                <MessageSquare size={14} />
                Manage SMS Settings
              </button>
            )}
          </div>
        </form>

        {/* Password Change Card */}
        <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <KeyRound size={17} style={{ color: 'var(--accent-text)' }} />
            Security & Password Update
          </div>

          {!isPasswordAccount ? (
            <div className="glass-card" style={{ padding: '14px', fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: '1.5' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '4px' }}>
                <Mail size={15} style={{ color: 'var(--accent-text)' }} />
                Google Sign-In Active
              </div>
              Your account authenticates using Google OAuth. Password changes are managed directly in your Google Account security settings.
            </div>
          ) : (
            <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  Current Password
                </label>
                <div style={{ position: 'relative' }}>
                  <Lock size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="glass-input"
                    style={{ paddingLeft: '32px' }}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  New Password
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 8 chars with letters & numbers"
                  className="glass-input"
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="glass-input"
                  required
                />
              </div>

              <button type="submit" disabled={savingPwd} className="glass-btn-primary" style={{ alignSelf: 'flex-start' }}>
                <KeyRound size={14} />
                {savingPwd ? 'Updating Password...' : 'Update Password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
