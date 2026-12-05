import React, { useState, useRef, useEffect } from 'react';
import {
  Waves,
  Mail,
  Lock,
  User,
  Users,
  Shield,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  RefreshCw,
  LogOut,
  KeyRound,
  Radar,
  Droplets,
  LockKeyhole,
} from 'lucide-react';
import InteractiveWaterBackground from './InteractiveWaterBackground';
import { useAuth } from '../context/AuthContext';

function GoogleMarkIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3.02c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.28v3.12A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.27V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.12Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.12C6.23 6.88 8.88 4.77 12 4.77Z"
      />
    </svg>
  );
}

function evaluatePasswordStrength(pwd) {
  if (!pwd) return { score: 0, label: '', color: 'rgba(148, 163, 184, 0.25)' };
  let score = 0;
  if (pwd.length >= 8) score += 1;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1;
  if (/\d/.test(pwd)) score += 1;
  if (/[^A-Za-z0-9]/.test(pwd) || pwd.length >= 12) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak', color: '#ef4444' };
  if (score === 2) return { score: 2, label: 'Fair', color: '#f59e0b' };
  if (score === 3) return { score: 3, label: 'Good', color: '#38bdf8' };
  return { score: 4, label: 'Strong', color: '#22c55e' };
}

export default function AuthPortalView() {
  const waterRef = useRef(null);
  const {
    firebaseUser,
    authStatus,
    authError,
    clearAuthError,
    bootstrapStatus,
    loginEmail,
    registerEmail,
    loginGoogle,
    sendPasswordReset,
    resendVerification,
    refreshVerificationStatus,
    logout,
  } = useAuth();

  // 'role-select' | 'admin-login' | 'admin-bootstrap' | 'user-login' | 'user-register' | 'forgot' | 'verify'
  const [mode, setMode] = useState('role-select');
  const [returnRoleMode, setReturnRoleMode] = useState('user-login');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [bootstrapSecret, setBootstrapSecret] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (authStatus === 'unverified') {
      setMode('verify');
    }
  }, [authStatus]);

  useEffect(() => {
    if (authError) {
      setErrorMsg(authError);
    }
  }, [authError]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const triggerWaterRipple = (e, strength = 1.25) => {
    if (e?.clientX && e?.clientY) {
      waterRef.current?.spawnRippleAt(e.clientX, e.clientY, strength);
    }
  };

  const switchMode = (nextMode, nextReturnMode = null) => {
    setErrorMsg('');
    setSuccessMsg('');
    clearAuthError?.();
    setPassword('');
    setConfirmPassword('');
    if (nextReturnMode) {
      setReturnRoleMode(nextReturnMode);
    }
    setMode(nextMode);
  };

  const validateEmail = (val) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());

  const handleLoginSubmit = async (e, portal = 'user') => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    clearAuthError?.();

    if (!validateEmail(email)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setErrorMsg('Password is required.');
      return;
    }

    setSubmitting(true);
    const res = await loginEmail(email, password, rememberMe, portal);
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    if (!res.emailVerified) {
      setMode('verify');
      setSuccessMsg('Please verify your email address before entering the platform.');
    }
  };

  const handleUserRegisterSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    clearAuthError?.();

    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!validateEmail(email)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (password.length < 8 || !/\d/.test(password) || !/[A-Za-z]/.test(password)) {
      setErrorMsg('Password must be at least 8 characters and include both letters and numbers.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    // Public registration strictly assigns the 'user' role (never admin)
    const res = await registerEmail(fullName, email, password, { isBootstrapAdmin: false });
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    if (!res.emailVerified) {
      setResendCooldown(45);
      setMode('verify');
      setSuccessMsg(
        `Verification link sent to ${email.trim()}. Check your inbox (or spam folder) and verify your email to continue.`
      );
    }
  };

  const handleBootstrapAdminSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    clearAuthError?.();

    if (!bootstrapStatus.bootstrapRequired) {
      setErrorMsg('Initial administrator setup is permanently locked.');
      return;
    }
    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter administrator full name (at least 2 characters).');
      return;
    }
    if (!validateEmail(email)) {
      setErrorMsg('Please enter a valid administrator email address.');
      return;
    }
    if (password.length < 8 || !/\d/.test(password) || !/[A-Za-z]/.test(password)) {
      setErrorMsg('Password must be at least 8 characters and include both letters and numbers.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    if (bootstrapStatus.secretRequired && !bootstrapSecret.trim()) {
      setErrorMsg('Server Bootstrap Secret is required to initialize the first administrator.');
      return;
    }

    setSubmitting(true);
    const res = await registerEmail(fullName, email, password, {
      isBootstrapAdmin: true,
      bootstrapSecret: bootstrapSecret.trim(),
    });
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    if (!res.emailVerified) {
      setResendCooldown(45);
      setMode('verify');
      setSuccessMsg(
        `Verification email sent to ${email.trim()}. Verify your email and click Continue to finalize your Administrator account.`
      );
    }
  };

  const handleGoogleSignIn = async (e, portal = 'user') => {
    triggerWaterRipple(e, 1.4);
    setErrorMsg('');
    setSuccessMsg('');
    clearAuthError?.();
    if (portal === 'admin-bootstrap' && bootstrapStatus.secretRequired && !bootstrapSecret.trim()) {
      setErrorMsg('Enter the Server Bootstrap Secret before claiming initial Admin access.');
      return;
    }
    setGoogleSubmitting(true);
    const res = await loginGoogle(
      rememberMe,
      portal,
      portal === 'admin-bootstrap' ? bootstrapSecret.trim() : ''
    );
    setGoogleSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!validateEmail(email)) {
      setErrorMsg('Enter the registered email address for your account.');
      return;
    }

    setSubmitting(true);
    const res = await sendPasswordReset(email);
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    setSuccessMsg(
      `Password reset link sent to ${email.trim()}. Follow the email link to choose a new password, then return here to sign in.`
    );
  };

  const handleCheckVerified = async (e) => {
    triggerWaterRipple(e, 1.3);
    setErrorMsg('');
    setSuccessMsg('');
    setSubmitting(true);
    const res = await refreshVerificationStatus();
    setSubmitting(false);

    if (!res.ok || !res.verified) {
      setErrorMsg(res.error || 'Email is not verified yet. Please check your inbox and try again.');
    }
  };

  const handleResendVerification = async (e) => {
    triggerWaterRipple(e, 1.15);
    if (resendCooldown > 0) return;
    setErrorMsg('');
    setSuccessMsg('');
    setSubmitting(true);
    const res = await resendVerification();
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setResendCooldown(45);
    setSuccessMsg(`A fresh verification link was sent to ${firebaseUser?.email || email}.`);
  };

  const handleLogoutUnverified = async (e) => {
    triggerWaterRipple(e, 1.0);
    await logout();
    switchMode('role-select');
  };

  const pwdStrength = evaluatePasswordStrength(password);
  const displayError = errorMsg || authError;

  return (
    <InteractiveWaterBackground ref={waterRef}>
      <div className="auth-portal-shell">
        <div className="auth-portal-grid">
          {/* Brand & Hydrological Command Identity */}
          <section className="auth-brand-column" aria-label="Platform Overview">
            <div className="auth-brand-emblem">
              <div className="auth-logo-orb" aria-hidden="true">
                <Waves size={28} strokeWidth={2.2} />
              </div>
              <div>
                <div className="auth-eyebrow">SMART DISASTER INTELLIGENCE</div>
                <div className="auth-brand-name">URBAN FLOOD COMMAND</div>
              </div>
            </div>

            <h1 className="auth-hero-heading">
              Predict. Prepare. <span className="auth-hero-accent">Protect.</span>
            </h1>

            <p className="auth-hero-copy">
              Role-isolated Urban Flood Early Warning platform combining hydrological telemetry,
              Google Maps live risk intelligence, 3D city digital twin modeling, and human-approved
              TextBee emergency SMS dispatch.
            </p>

            <div className="auth-telemetry-line">
              <span>
                <Radar size={14} aria-hidden="true" /> Live Risk Engine
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <Droplets size={14} aria-hidden="true" /> Hydrological Twin
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <ShieldCheck size={14} aria-hidden="true" /> RBAC Access Control
              </span>
            </div>

            <div className="auth-hint-caption">
              Move across or tap the water surface to create live hydrological ripples.
            </div>
          </section>

          {/* Frosted Glassmorphism Auth Card */}
          <section className="auth-card-column" aria-label="Authentication Portal">
            <div className="auth-glass-card">
              {/* Back button on sub-screens */}
              {mode !== 'role-select' && mode !== 'verify' && (
                <button
                  type="button"
                  onClick={(e) => {
                    triggerWaterRipple(e, 0.9);
                    if (mode === 'forgot') {
                      switchMode(returnRoleMode);
                    } else if (mode === 'admin-bootstrap') {
                      switchMode('admin-login');
                    } else if (mode === 'user-register') {
                      switchMode('user-login');
                    } else {
                      switchMode('role-select');
                    }
                  }}
                  className="auth-back-btn"
                >
                  <ArrowLeft size={14} />
                  <span>
                    {mode === 'admin-bootstrap'
                      ? 'Back to Admin Login'
                      : mode === 'user-register'
                      ? 'Back to User Login'
                      : mode === 'forgot'
                      ? 'Back to Sign In'
                      : 'Back to Role Selection'}
                  </span>
                </button>
              )}

              {/* Mode Pill */}
              {(mode === 'admin-login' || mode === 'admin-bootstrap') && (
                <div className="auth-portal-pill admin">
                  <Shield size={12} />
                  <span>Administrator Access</span>
                </div>
              )}
              {(mode === 'user-login' || mode === 'user-register') && (
                <div className="auth-portal-pill user">
                  <Users size={12} />
                  <span>Public User Access</span>
                </div>
              )}

              {/* Card Header */}
              <div className="auth-card-header">
                <h2 className="auth-card-title">
                  {mode === 'role-select' && 'Select Access Portal'}
                  {mode === 'admin-login' && 'Administrator Sign In'}
                  {mode === 'admin-bootstrap' && 'Initial Admin Setup'}
                  {mode === 'user-login' && 'Public User Sign In'}
                  {mode === 'user-register' && 'Create Public Account'}
                  {mode === 'forgot' && 'Reset Password'}
                  {mode === 'verify' && 'Verify Your Email'}
                </h2>
                <p className="auth-card-subtitle">
                  {mode === 'role-select' &&
                    'Choose your authorized portal to continue into the Urban Flood Early Warning System.'}
                  {mode === 'admin-login' &&
                    'Manage flood intelligence, monitoring, emergency alerts and platform operations.'}
                  {mode === 'admin-bootstrap' &&
                    'One-time setup to establish the founding administrator account. Permanently locks once completed.'}
                  {mode === 'user-login' &&
                    'Monitor local flood risks, explore maps and stay informed.'}
                  {mode === 'user-register' &&
                    'Register a public user account to track flood alerts, submit reports, and receive SMS warnings.'}
                  {mode === 'forgot' &&
                    'Enter your registered email address and we will send a secure reset link.'}
                  {mode === 'verify' &&
                    'Confirm your email address once before entering your dashboard.'}
                </p>
              </div>

              {displayError && (
                <div className="auth-alert auth-alert-error" role="alert">
                  <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>{displayError}</span>
                </div>
              )}

              {successMsg && (
                <div className="auth-alert auth-alert-success" role="status">
                  <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* 1. ROLE SELECTION SCREEN */}
              {mode === 'role-select' && (
                <div className="auth-role-stack">
                  <button
                    type="button"
                    onClick={(e) => {
                      triggerWaterRipple(e, 1.35);
                      switchMode('admin-login', 'admin-login');
                    }}
                    className="auth-role-card admin"
                  >
                    <div className="auth-role-card-icon admin">
                      <Shield size={22} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="auth-role-badge-row">
                        <span className="auth-role-kicker admin">ADMIN LOGIN</span>
                        <ArrowRight size={15} style={{ color: '#fbbf24' }} />
                      </div>
                      <div className="auth-role-title">Administrator Access</div>
                      <div className="auth-role-desc">
                        Manage flood intelligence, monitoring, emergency alerts and platform operations.
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      triggerWaterRipple(e, 1.35);
                      switchMode('user-login', 'user-login');
                    }}
                    className="auth-role-card user"
                  >
                    <div className="auth-role-card-icon user">
                      <Users size={22} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="auth-role-badge-row">
                        <span className="auth-role-kicker user">USER LOGIN</span>
                        <ArrowRight size={15} style={{ color: '#67e8f9' }} />
                      </div>
                      <div className="auth-role-title">Public User Access</div>
                      <div className="auth-role-desc">
                        Monitor local flood risks, explore maps and stay informed.
                      </div>
                    </div>
                  </button>
                </div>
              )}

              {/* 2. ADMIN LOGIN FORM */}
              {mode === 'admin-login' && (
                <form
                  onSubmit={(e) => handleLoginSubmit(e, 'admin')}
                  noValidate
                  className="auth-form"
                >
                  <div className="auth-field">
                    <label htmlFor="admin-login-email" className="auth-label">
                      Administrator Email
                    </label>
                    <div className="auth-input-wrap">
                      <Mail size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="admin-login-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@cityflood.org"
                        className="auth-input"
                        required
                      />
                    </div>
                  </div>

                  <div className="auth-field">
                    <div className="auth-label-row">
                      <label htmlFor="admin-login-password" className="auth-label">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={(e) => {
                          triggerWaterRipple(e, 0.9);
                          switchMode('forgot', 'admin-login');
                        }}
                        className="auth-inline-link"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="auth-input-wrap">
                      <Lock size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="admin-login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter administrator password"
                        className="auth-input auth-input-with-toggle"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="auth-eye-btn"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <label className="auth-remember-row">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="auth-checkbox"
                    />
                    <span>Keep administrator session active</span>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting || googleSubmitting}
                    onClick={(e) => triggerWaterRipple(e, 1.35)}
                    className="auth-primary-btn"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Verifying Admin Access...
                      </>
                    ) : (
                      <>
                        Sign In to Admin Panel
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>

                  <div className="auth-divider">
                    <span>or continue with</span>
                  </div>

                  <button
                    type="button"
                    disabled={submitting || googleSubmitting}
                    onClick={(e) => handleGoogleSignIn(e, 'admin')}
                    className="auth-google-btn"
                  >
                    {googleSubmitting ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <GoogleMarkIcon />
                    )}
                    <span>
                      {googleSubmitting ? 'Connecting Google...' : 'Continue with Google (Admin)'}
                    </span>
                  </button>

                  {bootstrapStatus.loaded && bootstrapStatus.bootstrapRequired ? (
                    <div className="auth-bootstrap-callout">
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fde68a' }}>
                        Initial Setup Required: No administrator account exists yet.
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          triggerWaterRipple(e, 1.1);
                          switchMode('admin-bootstrap', 'admin-login');
                        }}
                        className="auth-google-btn"
                        style={{
                          padding: '8px 12px',
                          fontSize: '0.78rem',
                          borderColor: 'rgba(245, 158, 11, 0.5)',
                        }}
                      >
                        <LockKeyhole size={14} style={{ color: '#fbbf24' }} />
                        <span>Set Up First Administrator Account</span>
                      </button>
                    </div>
                  ) : (
                    <div
                      style={{
                        fontSize: '0.72rem',
                        color: '#94a3b8',
                        textAlign: 'center',
                        paddingTop: '2px',
                      }}
                    >
                      Administrator accounts are provisioned strictly by existing system admins.
                    </div>
                  )}
                </form>
              )}

              {/* 3. ONE-TIME INITIAL ADMIN SETUP (hidden/disabled permanently once any admin exists) */}
              {mode === 'admin-bootstrap' && bootstrapStatus.bootstrapRequired && (
                <form onSubmit={handleBootstrapAdminSubmit} noValidate className="auth-form">
                  <div className="auth-field">
                    <label htmlFor="admin-boot-name" className="auth-label">
                      Administrator Full Name
                    </label>
                    <div className="auth-input-wrap">
                      <User size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="admin-boot-name"
                        type="text"
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g., Chief Hydrologist"
                        className="auth-input"
                        required
                      />
                    </div>
                  </div>

                  <div className="auth-field">
                    <label htmlFor="admin-boot-email" className="auth-label">
                      Administrator Email
                    </label>
                    <div className="auth-input-wrap">
                      <Mail size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="admin-boot-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@cityflood.org"
                        className="auth-input"
                        required
                      />
                    </div>
                  </div>

                  <div className="auth-field">
                    <label htmlFor="admin-boot-password" className="auth-label">
                      Password
                    </label>
                    <div className="auth-input-wrap">
                      <Lock size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="admin-boot-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 8 characters with letters & numbers"
                        className="auth-input auth-input-with-toggle"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="auth-eye-btn"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {password && (
                      <div className="auth-strength-row">
                        <div className="auth-strength-track">
                          <div
                            className="auth-strength-fill"
                            style={{
                              width: `${(pwdStrength.score / 4) * 100}%`,
                              background: pwdStrength.color,
                            }}
                          />
                        </div>
                        <span style={{ color: pwdStrength.color, fontSize: '0.72rem', fontWeight: 700 }}>
                          {pwdStrength.label}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="auth-field">
                    <label htmlFor="admin-boot-confirm" className="auth-label">
                      Confirm Password
                    </label>
                    <div className="auth-input-wrap">
                      <Lock size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="admin-boot-confirm"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="auth-input"
                        required
                      />
                    </div>
                  </div>

                  <div className="auth-field">
                    <label htmlFor="admin-boot-secret" className="auth-label">
                      {bootstrapStatus.secretRequired
                        ? 'Server Bootstrap Secret (Required)'
                        : 'Server Bootstrap Secret (Optional if configured)'}
                    </label>
                    <div className="auth-input-wrap">
                      <KeyRound size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="admin-boot-secret"
                        type="password"
                        autoComplete="off"
                        value={bootstrapSecret}
                        onChange={(e) => setBootstrapSecret(e.target.value)}
                        placeholder="Enter ADMIN_BOOTSTRAP_SECRET"
                        className="auth-input"
                        required={bootstrapStatus.secretRequired}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || googleSubmitting}
                    onClick={(e) => triggerWaterRipple(e, 1.35)}
                    className="auth-primary-btn"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Initializing Admin...
                      </>
                    ) : (
                      <>
                        Initialize First Admin Account
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>

                  <div className="auth-divider">
                    <span>or initialize with</span>
                  </div>

                  <button
                    type="button"
                    disabled={submitting || googleSubmitting}
                    onClick={(e) => handleGoogleSignIn(e, 'admin-bootstrap')}
                    className="auth-google-btn"
                  >
                    {googleSubmitting ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <GoogleMarkIcon />
                    )}
                    <span>
                      {googleSubmitting
                        ? 'Connecting Google...'
                        : 'Initialize Admin with Google'}
                    </span>
                  </button>
                </form>
              )}

              {/* 4. USER LOGIN FORM */}
              {mode === 'user-login' && (
                <form
                  onSubmit={(e) => handleLoginSubmit(e, 'user')}
                  noValidate
                  className="auth-form"
                >
                  <div className="auth-field">
                    <label htmlFor="user-login-email" className="auth-label">
                      Email Address
                    </label>
                    <div className="auth-input-wrap">
                      <Mail size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="user-login-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="citizen@example.com"
                        className="auth-input"
                        required
                      />
                    </div>
                  </div>

                  <div className="auth-field">
                    <div className="auth-label-row">
                      <label htmlFor="user-login-password" className="auth-label">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={(e) => {
                          triggerWaterRipple(e, 0.9);
                          switchMode('forgot', 'user-login');
                        }}
                        className="auth-inline-link"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="auth-input-wrap">
                      <Lock size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="user-login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="auth-input auth-input-with-toggle"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="auth-eye-btn"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <label className="auth-remember-row">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="auth-checkbox"
                    />
                    <span>Keep me signed in on this device</span>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting || googleSubmitting}
                    onClick={(e) => triggerWaterRipple(e, 1.35)}
                    className="auth-primary-btn"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Signing In...
                      </>
                    ) : (
                      <>
                        Sign In to User Panel
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>

                  <div className="auth-divider">
                    <span>or continue with</span>
                  </div>

                  <button
                    type="button"
                    disabled={submitting || googleSubmitting}
                    onClick={(e) => handleGoogleSignIn(e, 'user')}
                    className="auth-google-btn"
                  >
                    {googleSubmitting ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <GoogleMarkIcon />
                    )}
                    <span>{googleSubmitting ? 'Connecting Google...' : 'Continue with Google'}</span>
                  </button>

                  <div className="auth-footer-switch">
                    <span>New to Urban Flood Alerts?</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        triggerWaterRipple(e, 0.9);
                        switchMode('user-register', 'user-login');
                      }}
                      className="auth-inline-link strong"
                    >
                      Create Public Account
                    </button>
                  </div>
                </form>
              )}

              {/* 5. USER REGISTRATION FORM (STRICTLY PUBLIC USER ROLE ONLY) */}
              {mode === 'user-register' && (
                <form onSubmit={handleUserRegisterSubmit} noValidate className="auth-form">
                  <div className="auth-field">
                    <label htmlFor="auth-reg-name" className="auth-label">
                      Full Name
                    </label>
                    <div className="auth-input-wrap">
                      <User size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="auth-reg-name"
                        type="text"
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g., Arjun Nair"
                        className="auth-input"
                        required
                      />
                    </div>
                  </div>

                  <div className="auth-field">
                    <label htmlFor="auth-reg-email" className="auth-label">
                      Email Address
                    </label>
                    <div className="auth-input-wrap">
                      <Mail size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="auth-reg-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="auth-input"
                        required
                      />
                    </div>
                  </div>

                  <div className="auth-field">
                    <label htmlFor="auth-reg-password" className="auth-label">
                      Password
                    </label>
                    <div className="auth-input-wrap">
                      <Lock size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="auth-reg-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 8 characters with letters & numbers"
                        className="auth-input auth-input-with-toggle"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="auth-eye-btn"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {password && (
                      <div className="auth-strength-row">
                        <div className="auth-strength-track">
                          <div
                            className="auth-strength-fill"
                            style={{
                              width: `${(pwdStrength.score / 4) * 100}%`,
                              background: pwdStrength.color,
                            }}
                          />
                        </div>
                        <span style={{ color: pwdStrength.color, fontSize: '0.72rem', fontWeight: 700 }}>
                          {pwdStrength.label}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="auth-field">
                    <label htmlFor="auth-reg-confirm" className="auth-label">
                      Confirm Password
                    </label>
                    <div className="auth-input-wrap">
                      <Lock size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="auth-reg-confirm"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="auth-input"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || googleSubmitting}
                    onClick={(e) => triggerWaterRipple(e, 1.35)}
                    className="auth-primary-btn"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Creating Public Account...
                      </>
                    ) : (
                      <>
                        Create Public User Account
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>

                  <div className="auth-divider">
                    <span>or continue with</span>
                  </div>

                  <button
                    type="button"
                    disabled={submitting || googleSubmitting}
                    onClick={(e) => handleGoogleSignIn(e, 'user')}
                    className="auth-google-btn"
                  >
                    {googleSubmitting ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <GoogleMarkIcon />
                    )}
                    <span>{googleSubmitting ? 'Connecting Google...' : 'Continue with Google'}</span>
                  </button>

                  <div className="auth-footer-switch">
                    <span>Already registered?</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        triggerWaterRipple(e, 0.9);
                        switchMode('user-login');
                      }}
                      className="auth-inline-link strong"
                    >
                      Back to User Sign In
                    </button>
                  </div>
                </form>
              )}

              {/* 6. FORGOT PASSWORD FORM */}
              {mode === 'forgot' && (
                <form onSubmit={handleForgotSubmit} noValidate className="auth-form">
                  <div className="auth-field">
                    <label htmlFor="auth-forgot-email" className="auth-label">
                      Registered Email Address
                    </label>
                    <div className="auth-input-wrap">
                      <KeyRound size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="auth-forgot-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="auth-input"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    onClick={(e) => triggerWaterRipple(e, 1.3)}
                    className="auth-primary-btn"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Sending Reset Email...
                      </>
                    ) : (
                      <>
                        Send Password Reset Link
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* 7. EMAIL VERIFICATION PENDING SCREEN */}
              {mode === 'verify' && (
                <div className="auth-form">
                  <div className="auth-verify-box">
                    <div className="auth-verify-icon">
                      <Mail size={22} />
                    </div>
                    <div>
                      <div className="auth-verify-email">
                        {firebaseUser?.email || email || 'Your registered email'}
                      </div>
                      <p className="auth-verify-note">
                        We sent a verification link to your email address. Open that link to confirm
                        your identity, then click Continue below.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleCheckVerified}
                    className="auth-primary-btn"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Checking Status...
                      </>
                    ) : (
                      <>
                        <ShieldCheck size={16} />
                        I&apos;ve Verified My Email — Continue
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={submitting || resendCooldown > 0}
                    onClick={handleResendVerification}
                    className="auth-google-btn"
                  >
                    <RefreshCw size={15} />
                    <span>
                      {resendCooldown > 0
                        ? `Resend Verification Email (${resendCooldown}s)`
                        : 'Resend Verification Email'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleLogoutUnverified}
                    className="auth-ghost-btn"
                  >
                    <LogOut size={14} />
                    Sign Out / Switch Account
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </InteractiveWaterBackground>
  );
}
