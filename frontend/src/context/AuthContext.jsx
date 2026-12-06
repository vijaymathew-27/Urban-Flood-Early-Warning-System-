import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';
import {
  auth,
  onAuthStateChanged,
  loginWithEmail,
  registerWithEmail,
  loginWithGoogle,
  requestPasswordReset,
  resendVerificationEmail,
  refreshCurrentUser,
  updateFirebaseDisplayName,
  changeUserPassword,
  logoutFirebase,
  syncUserProfileToFirestore,
  testFirestoreConnection,
  mapFirebaseAuthError,
} from '../services/firebase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // Unified Firebase Authentication state
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [, setUserRevision] = useState(0);
  const [userProfile, setUserProfile] = useState(null);
  const [authStatus, setAuthStatus] = useState('loading'); // 'loading' | 'unauthenticated' | 'unverified' | 'authenticated'
  const [sessionReady, setSessionReady] = useState(false);
  const [welcomeBanner, setWelcomeBanner] = useState(null);
  const [authError, setAuthError] = useState('');
  const [logoutTransitioning, setLogoutTransitioning] = useState(false);

  const previousStatusRef = useRef('loading');
  const firestoreTestedRef = useRef(false);
  const logoutFailSafeTimerRef = useRef(null);
  const syncInFlightRef = useRef({ uid: null, promise: null });

  // SMS / Gateway session tokens (kept strictly in React memory)
  const [subscriberToken, setSubscriberToken] = useState(null);
  const [adminToken, setAdminToken] = useState(null);
  const [subscriber, setSubscriber] = useState(null);
  const [adminAuthStatus, setAdminAuthStatus] = useState(null);

  const isFirebaseAuthenticated =
    authStatus === 'authenticated' && sessionReady && Boolean(userProfile);

  // Authoritative role from backend profile (never assumed client-side)
  const userRole =
    userProfile?.role === 'admin'
      ? 'admin'
      : userProfile
      ? 'user'
      : null;
  const isAdmin = isFirebaseAuthenticated && userRole === 'admin';
  const isUser = isFirebaseAuthenticated && userRole === 'user';
  const activeAuthToken = (isAdmin ? adminToken : null) || subscriberToken;
  const authRole =
    isAdmin || (userRole === 'admin' && adminToken)
      ? 'admin'
      : subscriberToken || subscriber || isUser
      ? 'subscriber'
      : null;

  const clearAuthError = useCallback(() => {
    setAuthError('');
  }, []);

  const clearAuthenticatedUrlState = useCallback(() => {
    try {
      const cleanPath = window.location.pathname || '/';
      if (window.location.search || window.location.hash) {
        window.history.replaceState({ loggedOut: true }, '', cleanPath);
      }
    } catch {
      // Ignore history errors in sandboxed frames
    }
  }, []);

  const completeLogoutTransition = useCallback(() => {
    if (logoutFailSafeTimerRef.current) {
      window.clearTimeout(logoutFailSafeTimerRef.current);
      logoutFailSafeTimerRef.current = null;
    }
    setLogoutTransitioning(false);
  }, []);

  const forceLocalSignOut = useCallback(async (message = '') => {
    syncInFlightRef.current = { uid: null, promise: null };
    await logoutFirebase().catch(() => null);
    setSubscriberToken(null);
    setAdminToken(null);
    setSubscriber(null);
    setAdminAuthStatus(null);
    setFirebaseUser(null);
    setUserProfile(null);
    setWelcomeBanner(null);
    setSessionReady(false);
    previousStatusRef.current = 'unauthenticated';
    setAuthStatus('unauthenticated');
    clearAuthenticatedUrlState();
    if (message) {
      setAuthError(message);
    }
  }, [clearAuthenticatedUrlState]);

  const syncBackendSession = useCallback(
    async (fbUser) => {
      if (!fbUser || !fbUser.emailVerified) {
        setUserProfile(null);
        setSessionReady(false);
        return { ok: false };
      }

      if (syncInFlightRef.current.uid === fbUser.uid && syncInFlightRef.current.promise) {
        return syncInFlightRef.current.promise;
      }

      const promise = (async () => {
        setSessionReady(false);

        try {
          await fbUser.getIdToken?.(false).catch(() => null);
          const res = await api.getAuthMe();
          const resolvedUser = res?.user || null;

          if (!resolvedUser) {
            await forceLocalSignOut('Unable to verify account session with server.');
            return { ok: false };
          }

          if (resolvedUser.accountStatus === 'deactivated') {
            await forceLocalSignOut(
              'Your account is currently deactivated. Please contact support for assistance.'
            );
            return { ok: false, deactivated: true };
          }

          if (resolvedUser.role !== 'admin') {
            setAdminToken(null);
            setAdminAuthStatus(null);
          }

          setAuthError('');
          setUserProfile(resolvedUser);
          if (res?.linkedSubscriber) {
            setSubscriber(res.linkedSubscriber);
          } else {
            setSubscriber(null);
          }
          setSessionReady(true);
          return { ok: true, user: resolvedUser, linkedSubscriber: res?.linkedSubscriber };
        } catch (err) {
          const msg =
            err?.message ||
            (err?.status === 403
              ? 'Access denied: this account is deactivated or unauthorized.'
              : 'Unable to verify server authentication session. Please try again.');
          await forceLocalSignOut(msg);
          return { ok: false, error: msg };
        } finally {
          if (syncInFlightRef.current.uid === fbUser.uid) {
            syncInFlightRef.current = { uid: null, promise: null };
          }
        }
      })();

      syncInFlightRef.current = { uid: fbUser.uid, promise };
      return promise;
    },
    [forceLocalSignOut]
  );

  useEffect(() => {
    if (!firestoreTestedRef.current) {
      firestoreTestedRef.current = true;
      testFirestoreConnection().catch(() => null);
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        syncInFlightRef.current = { uid: null, promise: null };
        setFirebaseUser(null);
        setUserProfile(null);
        setSubscriberToken(null);
        setAdminToken(null);
        setSubscriber(null);
        setAdminAuthStatus(null);
        setWelcomeBanner(null);
        setSessionReady(false);
        previousStatusRef.current = 'unauthenticated';
        setAuthStatus('unauthenticated');
        return;
      }

      setFirebaseUser(fbUser);

      if (!fbUser.emailVerified) {
        setUserProfile(null);
        setSessionReady(false);
        previousStatusRef.current = 'unverified';
        setAuthStatus('unverified');
        return;
      }

      const wasNotAuthed = previousStatusRef.current !== 'authenticated';
      const syncResult = await syncBackendSession(fbUser);
      if (!syncResult?.ok) {
        return;
      }

      previousStatusRef.current = 'authenticated';
      setAuthStatus('authenticated');

      if (wasNotAuthed) {
        setWelcomeBanner({
          name:
            syncResult.user?.displayName ||
            fbUser.displayName ||
            (fbUser.email ? fbUser.email.split('@')[0] : 'User'),
          email: fbUser.email || '',
          role: syncResult.user?.role || 'user',
          photoURL: fbUser.photoURL || null,
          providerId: fbUser.providerData?.[0]?.providerId || 'password',
        });
      }

      syncUserProfileToFirestore(fbUser).catch(() => null);
    });

    return () => unsubscribe();
  }, [syncBackendSession]);

  const refreshAuthStatus = useCallback(async () => {
    if (authStatus !== 'authenticated' || !sessionReady) return;
    try {
      const authRes = await api.getSmsAuthStatus(activeAuthToken).catch(() => null);
      if (isAdmin && authRes?.admin) {
        setAdminAuthStatus(authRes.admin);
      } else {
        setAdminAuthStatus(null);
      }
      if (subscriberToken) {
        const prof = await api.getSmsProfile(subscriberToken).catch(() => null);
        if (prof?.subscriber) {
          setSubscriber(prof.subscriber);
        }
      } else if (firebaseUser?.emailVerified) {
        const me = await api.getAuthMe().catch(() => null);
        if (me?.user) {
          setUserProfile(me.user);
        }
        if (me?.linkedSubscriber) {
          setSubscriber(me.linkedSubscriber);
        }
      }
    } catch {
      // Ignore transient auth check errors
    }
  }, [authStatus, sessionReady, activeAuthToken, subscriberToken, firebaseUser, isAdmin]);

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  const handleLoginEmail = useCallback(
    async (email, password, rememberMe = true) => {
      completeLogoutTransition();
      setAuthError('');
      try {
        const user = await loginWithEmail(email, password, rememberMe);
        setFirebaseUser(user);
        if (!user.emailVerified) {
          previousStatusRef.current = 'unverified';
          setAuthStatus('unverified');
          return { ok: true, emailVerified: false, user };
        }
        const syncRes = await syncBackendSession(user);
        if (!syncRes?.ok) {
          return {
            ok: false,
            error: syncRes?.error || 'Sign-in rejected by server validation.',
          };
        }
        previousStatusRef.current = 'authenticated';
        setAuthStatus('authenticated');
        return { ok: true, emailVerified: true, user, profile: syncRes.user };
      } catch (err) {
        return { ok: false, error: mapFirebaseAuthError(err), code: err?.code };
      }
    },
    [completeLogoutTransition, syncBackendSession]
  );

  const handleRegisterEmail = useCallback(
    async (fullName, email, password) => {
      completeLogoutTransition();
      setAuthError('');
      try {
        const user = await registerWithEmail(fullName, email, password);
        setFirebaseUser(user);
        if (!user.emailVerified) {
          previousStatusRef.current = 'unverified';
          setAuthStatus('unverified');
          return { ok: true, emailVerified: false, user };
        }
        const syncRes = await syncBackendSession(user);
        if (!syncRes?.ok) {
          return { ok: false, error: syncRes?.error || 'Account initialization failed.' };
        }
        previousStatusRef.current = 'authenticated';
        setAuthStatus('authenticated');
        return { ok: true, emailVerified: true, user, profile: syncRes.user };
      } catch (err) {
        return { ok: false, error: mapFirebaseAuthError(err), code: err?.code };
      }
    },
    [completeLogoutTransition, syncBackendSession]
  );

  const handleLoginGoogle = useCallback(
    async (rememberMe = true) => {
      completeLogoutTransition();
      setAuthError('');
      try {
        const user = await loginWithGoogle(rememberMe);
        setFirebaseUser(user);
        if (!user.emailVerified) {
          previousStatusRef.current = 'unverified';
          setAuthStatus('unverified');
          return { ok: true, emailVerified: false, user };
        }
        const syncRes = await syncBackendSession(user);
        if (!syncRes?.ok) {
          return {
            ok: false,
            error: syncRes?.error || 'Google sign-in could not be verified.',
          };
        }
        previousStatusRef.current = 'authenticated';
        setAuthStatus('authenticated');
        return { ok: true, emailVerified: true, user, profile: syncRes.user };
      } catch (err) {
        return { ok: false, error: mapFirebaseAuthError(err), code: err?.code };
      }
    },
    [completeLogoutTransition, syncBackendSession]
  );

  const handleSendPasswordReset = useCallback(async (email) => {
    try {
      await requestPasswordReset(email);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapFirebaseAuthError(err), code: err?.code };
    }
  }, []);

  const handleResendVerification = useCallback(async () => {
    try {
      await resendVerificationEmail();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapFirebaseAuthError(err), code: err?.code };
    }
  }, []);

  const handleRefreshVerificationStatus = useCallback(async () => {
    try {
      const updated = await refreshCurrentUser();
      if (!updated) {
        return { ok: false, verified: false, error: 'Session expired. Please sign in again.' };
      }
      setFirebaseUser(updated);
      setUserRevision((n) => n + 1);
      if (updated.emailVerified) {
        const syncRes = await syncBackendSession(updated);
        if (!syncRes?.ok) {
          return {
            ok: false,
            verified: true,
            error: syncRes?.error || 'Unable to verify session after email confirmation.',
          };
        }
        previousStatusRef.current = 'authenticated';
        setAuthStatus('authenticated');
        syncUserProfileToFirestore(updated).catch(() => null);
        return { ok: true, verified: true, user: updated, profile: syncRes.user };
      }
      previousStatusRef.current = 'unverified';
      setAuthStatus('unverified');
      return {
        ok: true,
        verified: false,
        error:
          'Email is not verified yet. Open the verification link sent to your inbox, then click Continue.',
      };
    } catch (err) {
      return { ok: false, verified: false, error: mapFirebaseAuthError(err) };
    }
  }, [syncBackendSession]);

  const handleUpdateDisplayName = useCallback(async (displayName) => {
    const updated = await updateFirebaseDisplayName(displayName);
    if (updated) {
      setFirebaseUser(updated);
      setUserRevision((n) => n + 1);
      const me = await api.updateAuthMe({ displayName }).catch(() => null);
      if (me?.user) setUserProfile(me.user);
      syncUserProfileToFirestore(updated, displayName).catch(() => null);
    }
    return updated;
  }, []);

  const handleChangePassword = useCallback(async (currentPassword, newPassword) => {
    try {
      await changeUserPassword(currentPassword, newPassword);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  }, []);

  const logout = useCallback(async () => {
    // Begin non-authenticated visual transition while IMMEDIATELY invalidating session/tokens
    setLogoutTransitioning(true);
    if (logoutFailSafeTimerRef.current) {
      window.clearTimeout(logoutFailSafeTimerRef.current);
    }
    logoutFailSafeTimerRef.current = window.setTimeout(() => {
      setLogoutTransitioning(false);
      logoutFailSafeTimerRef.current = null;
    }, 1850);

    const tokens = [subscriberToken, adminToken].filter(Boolean);
    setAuthError('');
    await Promise.all([
      ...tokens.map((t) => api.logoutSmsSession(t).catch(() => null)),
      forceLocalSignOut(''),
    ]);
  }, [subscriberToken, adminToken, forceLocalSignOut]);

  useEffect(() => {
    return () => {
      if (logoutFailSafeTimerRef.current) {
        window.clearTimeout(logoutFailSafeTimerRef.current);
      }
    };
  }, []);

  const dismissWelcomeBanner = useCallback(() => {
    setWelcomeBanner(null);
  }, []);

  const value = {
    // Unified Firebase Authentication + Backend RBAC Role
    firebaseUser,
    userProfile,
    userRole,
    isAdmin,
    isUser,
    roleReady: sessionReady,
    sessionReady,
    authStatus,
    authError,
    clearAuthError,
    isFirebaseAuthenticated,
    welcomeBanner,
    dismissWelcomeBanner,
    loginEmail: handleLoginEmail,
    registerEmail: handleRegisterEmail,
    loginGoogle: handleLoginGoogle,
    sendPasswordReset: handleSendPasswordReset,
    resendVerification: handleResendVerification,
    refreshVerificationStatus: handleRefreshVerificationStatus,
    updateDisplayName: handleUpdateDisplayName,
    changePassword: handleChangePassword,

    // SMS / Gateway Session
    subscriberToken,
    setSubscriberToken,
    adminToken,
    setAdminToken,
    subscriber,
    setSubscriber,
    adminAuthStatus,
    setAdminAuthStatus,
    activeAuthToken,
    authRole,
    isAuthenticated: isFirebaseAuthenticated || Boolean(activeAuthToken),
    refreshAuthStatus,
    logout,
    logoutTransitioning,
    completeLogoutTransition,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
