import React, { useState, useRef, useEffect } from 'react';
import {
  Waves,
  Mail,
  Lock,
  User,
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
    loginEmail,
    registerEmail,
    loginGoogle,
    sendPasswordReset,
    resendVerification,
    refreshVerificationStatus,
    logout,
  } = useAuth();

  // 'login' | 'register' | 'forgot' | 'verify'
  const [mode, setMode] = useState(authStatus === 'unverified' ? 'verify' : 'login');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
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
      setSubmitting(false);
      setGoogleSubmitting(false);
    } else if (authStatus === 'authenticated') {
      setSubmitting(false);
      setGoogleSubmitting(false);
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

  const switchMode = (nextMode) => {
    setErrorMsg('');
    setSuccessMsg('');
    clearAuthError?.();
    setPassword('');
    setConfirmPassword('');
    setMode(nextMode);
  };

  const validateEmail = (val) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());

  const handleLoginSubmit = async (e) => {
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
    const res = await loginEmail(email, password, rememberMe);
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    if (!res.emailVerified) {
      setMode('verify');
      setSuccessMsg('Please verify your email address before entering the dashboard.');
    }
  };

  const handleRegisterSubmit = async (e) => {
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
    const res = await registerEmail(fullName, email, password);
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    if (!res.emailVerified) {
      setResendCooldown(45);
      setMode('verify');
      setSuccessMsg(
        `Verification link sent to ${email.trim()}. Open the link in your inbox (or spam folder) and click Continue.`
      );
    }
  };

  const handleGoogleSignIn = async (e) => {
    triggerWaterRipple(e, 1.4);
    setErrorMsg('');
    setSuccessMsg('');
    clearAuthError?.();
    setGoogleSubmitting(true);
    const res = await loginGoogle(rememberMe);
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
    switchMode('login');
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
              Unified Urban Flood Early Warning and Management System combining real-time
              hydrological telemetry, Google Maps live risk analysis, 3D city digital twin
              simulation, and instant SMS alert controls.
            </p>

            <div className="auth-telemetry-line">
              <span>
                <Radar size={14} aria-hidden="true" /> Live Risk Engine
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <Droplets size={14} aria-hidden="true" /> 3D Hydrological Twin
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <ShieldCheck size={14} aria-hidden="true" /> Verified Firebase Auth
              </span>
            </div>

            <div className="auth-hint-caption">
              Move across or tap the water surface to create live hydrological ripples.
            </div>
          </section>

          {/* Frosted Glassmorphism Auth Card */}
          <section className="auth-card-column" aria-label="Sign In">
            <div className="auth-glass-card">
              {mode !== 'login' && mode !== 'verify' && (
                <button
                  type="button"
                  onClick={(e) => {
                    triggerWaterRipple(e, 0.9);
                    switchMode('login');
                  }}
                  className="auth-back-btn"
                >
                  <ArrowLeft size={14} />
                  <span>Back to Sign In</span>
                </button>
              )}

              <div className="auth-card-header">
                <h2 className="auth-card-title">
                  {mode === 'login' && 'Welcome Back'}
                  {mode === 'register' && 'Create New Account'}
                  {mode === 'forgot' && 'Reset Password'}
                  {mode === 'verify' && 'Verify Your Email'}
                </h2>
                <p className="auth-card-subtitle">
                  {mode === 'login' &&
                    'Sign in with your email or Google account to access the Urban Flood dashboard.'}
                  {mode === 'register' &&
                    'Register a new account to access flood monitoring, maps, alerts, and analytics.'}
                  {mode === 'forgot' &&
                    'Enter your registered email address and we will send a secure reset link.'}
                  {mode === 'verify' &&
                    'Confirm your email address once before entering the dashboard.'}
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

              {/* 1. UNIFIED SIGN IN FORM */}
              {mode === 'login' && (
                <form onSubmit={handleLoginSubmit} noValidate className="auth-form">
                  <div className="auth-field">
                    <label htmlFor="auth-login-email" className="auth-label">
                      Email Address
                    </label>
                    <div className="auth-input-wrap">
                      <Mail size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="auth-login-email"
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
                    <div className="auth-label-row">
                      <label htmlFor="auth-login-password" className="auth-label">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={(e) => {
                          triggerWaterRipple(e, 0.9);
                          switchMode('forgot');
                        }}
                        className="auth-inline-link"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="auth-input-wrap">
                      <Lock size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        id="auth-login-password"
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
                    <span>Remember Me</span>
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
                        Sign In
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>

                  <div className="auth-divider">
                    <span>or</span>
                  </div>

                  <button
                    type="button"
                    disabled={submitting || googleSubmitting}
                    onClick={handleGoogleSignIn}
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
                    <span>Don&apos;t have an account?</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        triggerWaterRipple(e, 0.9);
                        switchMode('register');
                      }}
                      className="auth-inline-link strong"
                    >
                      Create New Account
                    </button>
                  </div>
                </form>
              )}

              {/* 2. UNIFIED REGISTRATION FORM */}
              {mode === 'register' && (
                <form onSubmit={handleRegisterSubmit} noValidate className="auth-form">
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
                        Creating Account...
                      </>
                    ) : (
                      <>
                        Create Account
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>

                  <div className="auth-divider">
                    <span>or</span>
                  </div>

                  <button
                    type="button"
                    disabled={submitting || googleSubmitting}
                    onClick={handleGoogleSignIn}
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
                    <span>Already have an account?</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        triggerWaterRipple(e, 0.9);
                        switchMode('login');
                      }}
                      className="auth-inline-link strong"
                    >
                      Sign In
                    </button>
                  </div>
                </form>
              )}

              {/* 3. FORGOT PASSWORD FORM */}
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

              {/* 4. EMAIL VERIFICATION SCREEN */}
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
