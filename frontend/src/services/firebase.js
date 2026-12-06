import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  setPersistence,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import appletFirebaseConfig from '../../../firebase-applet-config.json';

function pickEnvOrConfig(envKey, fallback) {
  const val = import.meta.env?.[envKey];
  if (typeof val === 'string' && val.trim().length > 0) {
    return val.trim();
  }
  return fallback;
}

export const firebaseConfig = {
  apiKey: pickEnvOrConfig('VITE_FIREBASE_API_KEY', appletFirebaseConfig.apiKey),
  authDomain: pickEnvOrConfig('VITE_FIREBASE_AUTH_DOMAIN', appletFirebaseConfig.authDomain),
  projectId: pickEnvOrConfig('VITE_FIREBASE_PROJECT_ID', appletFirebaseConfig.projectId),
  storageBucket: pickEnvOrConfig('VITE_FIREBASE_STORAGE_BUCKET', appletFirebaseConfig.storageBucket),
  messagingSenderId: pickEnvOrConfig(
    'VITE_FIREBASE_MESSAGING_SENDER_ID',
    appletFirebaseConfig.messagingSenderId
  ),
  appId: pickEnvOrConfig('VITE_FIREBASE_APP_ID', appletFirebaseConfig.appId),
  firestoreDatabaseId: pickEnvOrConfig(
    'VITE_FIREBASE_FIRESTORE_DATABASE_ID',
    appletFirebaseConfig.firestoreDatabaseId
  ),
};

export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

export const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified ?? false,
      providerId: auth.currentUser?.providerData?.[0]?.providerId || null,
    },
  };
  console.warn('Firestore Operation Diagnostic:', JSON.stringify(errInfo));
  return errInfo;
}

export async function testFirestoreConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { reachable: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('offline') || msg.toLowerCase().includes('client is offline')) {
      console.warn('Firestore client is offline or unable to reach backend.');
    }
    return { reachable: false, error: msg };
  }
}

export async function syncUserProfileToFirestore(user, displayNameOverride) {
  if (!user?.uid || !user?.emailVerified) return null;

  const publicRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'profile');
  const displayName = String(
    displayNameOverride ||
      user.displayName ||
      (user.email ? user.email.split('@')[0] : 'Flood Monitor User')
  )
    .trim()
    .slice(0, 80);

  const safePhoto =
    typeof user.photoURL === 'string' && user.photoURL.startsWith('http')
      ? user.photoURL.slice(0, 500)
      : null;
  const providerId = user.providerData?.[0]?.providerId || 'password';

  try {
    const existingPublic = await getDoc(publicRef);
    if (!existingPublic.exists()) {
      const publicPayload = {
        uid: user.uid,
        displayName,
        role: 'user',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safePhoto) publicPayload.photoURL = safePhoto;
      await setDoc(publicRef, publicPayload);
    } else {
      const updatePayload = {
        displayName,
        updatedAt: serverTimestamp(),
      };
      if (safePhoto) updatePayload.photoURL = safePhoto;
      await updateDoc(publicRef, updatePayload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }

  try {
    const existingPrivate = await getDoc(privateRef);
    if (!existingPrivate.exists()) {
      await setDoc(privateRef, {
        uid: user.uid,
        email: (user.email || '').slice(0, 254),
        emailVerified: Boolean(user.emailVerified),
        providerId: String(providerId).slice(0, 64),
        lastLoginAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(privateRef, {
        email: (user.email || '').slice(0, 254),
        emailVerified: Boolean(user.emailVerified),
        providerId: String(providerId).slice(0, 64),
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/profile`);
  }

  return true;
}

export function mapFirebaseAuthError(error) {
  const code = String(error?.code || '');
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact platform support.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/missing-password':
      return 'Please enter your password before signing in.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in or resetting your password.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method. Sign in with your original method.';
    case 'auth/credential-already-in-use':
      return 'These credentials are already linked to another account.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters with letters and numbers.';
    case 'auth/too-many-requests':
      return 'Too many attempts detected. Please wait a few minutes before trying again.';
    case 'auth/network-request-failed':
      return 'Network error communicating with authentication servers. Check your connection and retry.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before finishing. Click Continue with Google to try again.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in popup is already open. Complete or close it first.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in Firebase Console yet. Enable Email/Password & Google under Firebase Authentication -> Sign-in method.';
    case 'auth/unauthorized-domain':
      return `This domain (${window.location.hostname}) is not authorized for Firebase OAuth yet. Add it under Firebase Console -> Authentication -> Settings -> Authorized domains.`;
    case 'auth/requires-recent-login':
      return 'For security, please sign in again before updating this setting.';
    case 'auth/expired-action-code':
      return 'This verification or password reset link has expired. Please request a fresh email link.';
    case 'auth/invalid-action-code':
    case 'auth/user-mismatch':
      return 'This verification or reset link is invalid or does not match the signed-in account.';
    default:
      return error?.message || 'Authentication failed. Please try again.';
  }
}

export async function getCurrentFirebaseToken(forceRefresh = false) {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export async function loginWithEmail(email, password, rememberMe = true) {
  await setPersistence(
    auth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence
  );
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  await cred.user.getIdToken(true).catch(() => null);
  return cred.user;
}

export async function registerWithEmail(fullName, email, password) {
  await setPersistence(auth, browserLocalPersistence);
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = String(fullName || '').trim().slice(0, 80);
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName });
  }
  await sendEmailVerification(cred.user);
  return cred.user;
}

export async function loginWithGoogle(rememberMe = true) {
  await setPersistence(
    auth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence
  );
  const cred = await signInWithPopup(auth, googleProvider);
  await cred.user.getIdToken(true).catch(() => null);
  return cred.user;
}

export async function requestPasswordReset(email) {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail() {
  if (!auth.currentUser) {
    throw new Error('No active user session found. Please sign in first.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function refreshCurrentUser() {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  await auth.currentUser.getIdToken(true);
  return auth.currentUser;
}

export async function updateFirebaseDisplayName(displayName) {
  if (!auth.currentUser) return null;
  const clean = String(displayName || '').trim().slice(0, 80);
  if (clean) {
    await updateProfile(auth.currentUser, { displayName: clean });
  }
  return auth.currentUser;
}

export async function changeUserPassword(currentPassword, newPassword) {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('No active email/password user session found.');
  }
  const hasPasswordProvider = user.providerData?.some((p) => p.providerId === 'password');
  if (!hasPasswordProvider) {
    throw new Error(
      'This account uses Google Sign-In. Manage your password directly through your Google Account settings.'
    );
  }
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
  return true;
}

export async function logoutFirebase() {
  await signOut(auth);
}

export { onAuthStateChanged };
