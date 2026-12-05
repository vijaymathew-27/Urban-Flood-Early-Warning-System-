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
const PORTAL_INTENT_KEY = 'uf_portal_intent';

function readStoredPortalIntent() {
  try {
    const val = window.sessionStorage.getItem(PORTAL_INTENT_KEY);
    if (val === 'admin' || val === 'user' || val === 'admin-bootstrap') return val;
  } catch {
    // Ignore storage failures
  }
  return null;
}

function writeStoredPortalIntent(intent) {
  try {
    if (intent) {
      window.sessionStorage.setItem(PORTAL_INTENT_KEY, intent);
    } else {
      window.sessionStorage.removeItem(PORTAL_INTENT_KEY);
    }
  } catch {
    // Ignore storage failures
  }
}

export function AuthProvider({ children }) {
  // Firebase Authentication & RBAC state
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [authStatus, setAuthStatus] = useState('loading'); // 'loading' | 'unauthenticated' | 'unverified' | 'authenticated'
  const [roleReady, setRoleReady] = useState(false);
  const [welcomeBanner, setWelcomeBanner] = useState(null);
  const [authError, setAuthError] = useState('');
  const [bootstrapStatus, setBootstrapStatus] = useState({
    loaded: false,
    bootstrapRequired: false,
    adminExists: false,
    secretRequired: false,
    adminCount: 0,
  });

  const previousStatusRef = useRef('loading');
  const firestoreTestedRef = useRef(false);
  const portalIntentRef = useRef(readStoredPortalIntent());
  const pendingBootstrapSecretRef = useRef('');

  // SMS / Operator Admin session tokens (kept strictly in React memory)
  const [subscriberToken, setSubscriberToken] = useState(null);
  const [adminToken, setAdminToken] = useState(null);
  const [subscriber, setSubscriber] = useState(null);
  const [adminAuthStatus, setAdminAuthStatus] = useState(null);

  const userRole =
    userProfile?.role === 'admin' ? 'admin' : userProfile ? 'user' : null;

  const activeAuthToken = adminToken || subscriberToken;
  const authRole =
    userRole === 'admin' || adminToken
      ? 'admin'
      : subscriberToken || (authStatus === 'authenticated' && subscriber)
      ? 'subscriber'
      : null;

  const setPortalIntent = useCallback((intent) => {
    portalIntentRef.current = intent || null;
    writeStoredPortalIntent(intent || null);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError('');
  }, []);

  const refreshBootstrapStatus = useCallback(async () => {
    try {
      const status = await api.getBootstrapStatus();
      setBootstrapStatus({
        loaded: true,
        bootstrapRequired: Boolean(status?.bootstrapRequired),
        adminExists: Boolean(status?.adminExists),
        secretRequired: Boolean(status?.secretRequired),
        adminCount: Number(status?.adminCount || 0),
      });
      return status;
    } catch {
      setBootstrapStatus((prev) => ({ ...prev, loaded: true }));
      return null;
    }
  }, []);

  useEffect(() => {
    refreshBootstrapStatus();
  }, [refreshBootstrapStatus]);

  const forceLocalSignOut = useCallback(
    async (message = '') => {
      pendingBootstrapSecretRef.current = '';
      setPortalIntent(null);
      await logoutFirebase().catch(() => null);
      setSubscriberToken(null);
      setAdminToken(null);
      setSubscriber(null);
      setAdminAuthStatus(null);
      setFirebaseUser(null);
      setUserProfile(null);
      setWelcomeBanner(null);
      setRoleReady(false);
      previousStatusRef.current = 'unauthenticated';
      setAuthStatus('unauthenticated');
      if (message) {
        setAuthError(message);
      }
    },
    [setPortalIntent]
  );

  const syncBackendSession = useCallback(
    async (fbUser) => {
      if (!fbUser || !fbUser.emailVerified) {
        setUserProfile(null);
        setRoleReady(false);
        return { ok: false };
      }

      setRoleReady(false);

      try {
        // If user just completed Initial Admin Setup, perform atomic bootstrap claim on backend first
        if (portalIntentRef.current === 'admin-bootstrap') {
          const secret = pendingBootstrapSecretRef.current || '';
          try {
            const bootRes = await api.bootstrapInitialAdmin(secret);
            pendingBootstrapSecretRef.current = '';
            setPortalIntent('admin');
            await refreshBootstrapStatus();
            if (bootRes?.user) {
              setUserProfile(bootRes.user);
              setRoleReady(true);
              return { ok: true, user: bootRes.user };
            }
          } catch (bootErr) {
            await forceLocalSignOut(
              bootErr?.message ||
                'Initial administrator setup could not be completed. Verify the bootstrap secret and account status.'
            );
            await refreshBootstrapStatus();
            return { ok: false, error: bootErr?.message };
          }
        }

        const res = await api.getAuthMe();
        const resolvedUser = res?.user || null;

        if (!resolvedUser) {
          await forceLocalSignOut('Unable to verify account permissions with server.');
          return { ok: false };
        }

        if (resolvedUser.accountStatus === 'deactivated') {
          await forceLocalSignOut(
            'Your account has been deactivated by an administrator. Contact support for assistance.'
          );
          return { ok: false, deactivated: true };
        }

        // Reject standard Public User accounts trying to sign into Administrator Access
        if (portalIntentRef.current === 'admin' && resolvedUser.role !== 'admin') {
          await forceLocalSignOut(
            'This account is registered as a Public User and cannot access Administrator controls.'
          );
          return { ok: false, roleMismatch: true };
        }

        setPortalIntent(null);
        setAuthError('');
        setUserProfile(resolvedUser);
        if (res?.linkedSubscriber) {
          setSubscriber(res.linkedSubscriber);
        }
        setRoleReady(true);
        return { ok: true, user: resolvedUser, linkedSubscriber: res?.linkedSubscriber };
      } catch (err) {
        if (err?.status === 403) {
          await forceLocalSignOut(
            err?.message || 'Access denied: this account is deactivated or unauthorized.'
          );
          return { ok: false, error: err?.message };
        }
        await forceLocalSignOut(
          err?.message || 'Unable to verify server authentication session. Please try again.'
        );
        return { ok: false, error: err?.message };
      }
    },
    [forceLocalSignOut, refreshBootstrapStatus, setPortalIntent]
  );

  useEffect(() => {
    if (!firestoreTestedRef.current) {
      firestoreTestedRef.current = true;
      testFirestoreConnection().catch(() => null);
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setFirebaseUser(null);
        setUserProfile(null);
        setSubscriberToken(null);
        setAdminToken(null);
        setSubscriber(null);
        setAdminAuthStatus(null);
        setWelcomeBanner(null);
        setRoleReady(false);
        previousStatusRef.current = 'unauthenticated';
        setAuthStatus('unauthenticated');
        return;
      }

      setFirebaseUser(fbUser);

      if (!fbUser.emailVerified) {
        setUserProfile(null);
        setRoleReady(false);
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
        const resolvedRole = syncResult.user?.role === 'admin' ? 'admin' : 'user';
        setWelcomeBanner({
          name:
            syncResult.user?.displayName ||
            fbUser.displayName ||
            (fbUser.email ? fbUser.email.split('@')[0] : 'User'),
          email: fbUser.email || '',
          photoURL: fbUser.photoURL || null,
          providerId: fbUser.providerData?.[0]?.providerId || 'password',
          role: resolvedRole,
        });
      }

      syncUserProfileToFirestore(fbUser).catch(() => null);
    });

    return () => unsubscribe();
  }, [syncBackendSession]);

  const refreshAuthStatus = useCallback(async () => {
    if (authStatus !== 'authenticated' || !roleReady) return;
    try {
      const authRes = await api.getSmsAuthStatus(activeAuthToken).catch(() => null);
      if (authRes?.admin) setAdminAuthStatus(authRes.admin);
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
  }, [authStatus, roleReady, activeAuthToken, subscriberToken, firebaseUser]);

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  const handleLoginEmail = useCallback(
    async (email, password, rememberMe = true, portal = 'user') => {
      setAuthError('');
      setPortalIntent(portal);
      try {
        const user = await loginWithEmail(email, password, rememberMe);
        setFirebaseUser(user);
        if (!user.emailVerified) {
          setAuthStatus('unverified');
          return { ok: true, emailVerified: false, user };
        }
        const syncRes = await syncBackendSession(user);
        if (!syncRes?.ok) {
          return {
            ok: false,
            error:
              syncRes?.error ||
              (syncRes?.roleMismatch
                ? 'This account is registered as a Public User and cannot access Administrator controls.'
                : 'Sign-in rejected by access control.'),
          };
        }
        setAuthStatus('authenticated');
        return { ok: true, emailVerified: true, user, role: syncRes.user?.role };
      } catch (err) {
        setPortalIntent(null);
        return { ok: false, error: mapFirebaseAuthError(err), code: err?.code };
      }
    },
    [setPortalIntent, syncBackendSession]
  );

  const handleRegisterEmail = useCallback(
    async (fullName, email, password, options = {}) => {
      const portal = options?.isBootstrapAdmin ? 'admin-bootstrap' : 'user';
      pendingBootstrapSecretRef.current = options?.isBootstrapAdmin
        ? String(options?.bootstrapSecret || '')
        : '';
      setAuthError('');
      setPortalIntent(portal);
      try {
        const user = await registerWithEmail(fullName, email, password);
        setFirebaseUser(user);
        if (!user.emailVerified) {
          setAuthStatus('unverified');
          return { ok: true, emailVerified: false, user };
        }
        const syncRes = await syncBackendSession(user);
        if (!syncRes?.ok) {
          return { ok: false, error: syncRes?.error || 'Account initialization failed.' };
        }
        setAuthStatus('authenticated');
        return { ok: true, emailVerified: true, user, role: syncRes.user?.role };
      } catch (err) {
        pendingBootstrapSecretRef.current = '';
        setPortalIntent(null);
        return { ok: false, error: mapFirebaseAuthError(err), code: err?.code };
      }
    },
    [setPortalIntent, syncBackendSession]
  );

  const handleLoginGoogle = useCallback(
    async (rememberMe = true, portal = 'user', bootstrapSecret = '') => {
      setAuthError('');
      pendingBootstrapSecretRef.current =
        portal === 'admin-bootstrap' ? String(bootstrapSecret || '') : '';
      setPortalIntent(portal);
      try {
        const user = await loginWithGoogle(rememberMe);
        setFirebaseUser(user);
        if (!user.emailVerified) {
          setAuthStatus('unverified');
          return { ok: true, emailVerified: false, user };
        }
        const syncRes = await syncBackendSession(user);
        if (!syncRes?.ok) {
          return {
            ok: false,
            error:
              syncRes?.error ||
              (syncRes?.roleMismatch
                ? 'This account is registered as a Public User and cannot access Administrator controls.'
                : 'Google sign-in rejected by access control.'),
          };
        }
        setAuthStatus('authenticated');
        return { ok: true, emailVerified: true, user, role: syncRes.user?.role };
      } catch (err) {
        pendingBootstrapSecretRef.current = '';
        setPortalIntent(null);
        return { ok: false, error: mapFirebaseAuthError(err), code: err?.code };
      }
    },
    [setPortalIntent, syncBackendSession]
  );

  const handleBootstrapInitialAdmin = useCallback(
    async (secret = '') => {
      try {
        const res = await api.bootstrapInitialAdmin(secret);
        if (res?.user) {
          setUserProfile(res.user);
          setRoleReady(true);
        }
        await refreshBootstrapStatus();
        return { ok: true, user: res?.user };
      } catch (err) {
        return { ok: false, error: err?.message || 'Admin bootstrap failed.' };
      }
    },
    [refreshBootstrapStatus]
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
      setFirebaseUser({ ...updated });
      if (updated.emailVerified) {
        const syncRes = await syncBackendSession(updated);
        if (!syncRes?.ok) {
          return {
            ok: false,
            verified: true,
            error: syncRes?.error || 'Unable to verify permissions after email verification.',
          };
        }
        setAuthStatus('authenticated');
        syncUserProfileToFirestore(updated).catch(() => null);
        return { ok: true, verified: true, user: updated, role: syncRes.user?.role };
      }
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
      setFirebaseUser({ ...updated });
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
    const tokens = [subscriberToken, adminToken].filter(Boolean);
    await Promise.all(tokens.map((t) => api.logoutSmsSession(t).catch(() => null)));
    setAuthError('');
    await forceLocalSignOut('');
  }, [subscriberToken, adminToken, forceLocalSignOut]);

  const dismissWelcomeBanner = useCallback(() => {
    setWelcomeBanner(null);
  }, []);

  const value = {
    // Firebase Auth & RBAC
    firebaseUser,
    userProfile,
    userRole,
    isAdmin: userRole === 'admin',
    roleReady,
    authStatus,
    authError,
    clearAuthError,
    isFirebaseAuthenticated: authStatus === 'authenticated' && roleReady && Boolean(userProfile),
    bootstrapStatus,
    refreshBootstrapStatus,
    bootstrapInitialAdmin: handleBootstrapInitialAdmin,
    setPortalIntent,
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

    // SMS / Operator Session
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
    isAuthenticated:
      (authStatus === 'authenticated' && roleReady) || Boolean(activeAuthToken),
    refreshAuthStatus,
    logout,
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
