import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { initializeApp, getApps, App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { AccountStatus, PersistedUserProfile, UserRole } from './types.js';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
  providerId: string;
}

export interface RbacAuditEvent {
  id: string;
  action: string;
  actorUid: string;
  actorEmail: string;
  targetUid?: string | null;
  targetEmail?: string | null;
  details: string;
  timestamp: string;
}

interface UsersStateDisk {
  bootstrapCompleted?: boolean;
  users: Record<string, PersistedUserProfile>;
  auditEvents?: RbacAuditEvent[];
}

const DEFAULT_ALLOWLISTED_INITIAL_ADMIN_EMAIL = 'mathew27102006@gmail.com';

function resolveFirebaseProjectId(): string | null {
  const fromEnv = (process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || '').trim();
  if (fromEnv) return fromEnv;

  const candidatePaths = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(process.cwd(), 'frontend', 'src', 'firebase-applet-config.json'),
  ];

  for (const cfgPath of candidatePaths) {
    try {
      if (fs.existsSync(cfgPath)) {
        const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
        if (parsed?.projectId) {
          return String(parsed.projectId);
        }
      }
    } catch {
      // Ignore malformed config file and check next candidate
    }
  }

  return null;
}

function getFirebaseAdminApp(): App | null {
  const projectId = resolveFirebaseProjectId();
  if (!projectId) return null;

  const existing = getApps().find((a) => a.name === '[DEFAULT]');
  if (existing) return existing;

  return initializeApp({ projectId });
}

export const firebaseAdminProjectId = resolveFirebaseProjectId();

export function isJwtFormat(token: string): boolean {
  const parts = String(token || '').trim().split('.');
  return parts.length === 3 && parts.every((p) => p.length > 0);
}

export type FirebaseVerifyResult =
  | { ok: true; user: VerifiedFirebaseUser }
  | { ok: false; statusCode: number; reason: string; error: string };

export async function verifyFirebaseBearerHeader(
  authHeader: string | undefined
): Promise<FirebaseVerifyResult> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      statusCode: 401,
      reason: 'missing_token',
      error: 'Authentication required. Sign in with Firebase to access Urban Flood telemetry.',
    };
  }

  const token = authHeader.slice(7).trim();
  if (!token || !isJwtFormat(token)) {
    return {
      ok: false,
      statusCode: 401,
      reason: 'invalid_token_format',
      error: 'Valid Firebase ID token required.',
    };
  }

  const app = getFirebaseAdminApp();
  if (!app) {
    return {
      ok: false,
      statusCode: 503,
      reason: 'firebase_not_configured',
      error: 'Firebase authentication is not configured on the server.',
    };
  }

  try {
    const decoded = await getAuth(app).verifyIdToken(token, false);
    const providerId = String(decoded.firebase?.sign_in_provider || 'password');
    const emailVerified = Boolean(decoded.email_verified);

    if (!emailVerified) {
      return {
        ok: false,
        statusCode: 403,
        reason: 'email_not_verified',
        error: 'Verify your email address before accessing protected Urban Flood APIs.',
      };
    }

    return {
      ok: true,
      user: {
        uid: decoded.uid,
        email: decoded.email || null,
        emailVerified,
        name: typeof decoded.name === 'string' ? decoded.name : null,
        picture: typeof decoded.picture === 'string' ? decoded.picture : null,
        providerId,
      },
    };
  } catch (err: any) {
    const code = String(err?.code || '');
    if (code.includes('id-token-expired')) {
      return {
        ok: false,
        statusCode: 401,
        reason: 'token_expired',
        error: 'Your Firebase session expired. Please refresh or sign in again.',
      };
    }
    return {
      ok: false,
      statusCode: 401,
      reason: 'invalid_token',
      error: 'Invalid or revoked Firebase authentication token.',
    };
  }
}

function getConfiguredInitialAdminEmails(): string[] {
  const raw = (process.env.INITIAL_ADMIN_EMAILS || '').trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

function safeTimingEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf-8');
  const bBuf = Buffer.from(b, 'utf-8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

class UserProfileStore {
  private readonly filePath: string;
  private bootstrapCompleted = false;
  private users: Record<string, PersistedUserProfile> = {};
  private auditEvents: RbacAuditEvent[] = [];

  constructor() {
    this.filePath = path.resolve(process.cwd(), 'data', 'users-state.json');
    this.load();
  }

  private load() {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as UsersStateDisk;
      if (raw && typeof raw.users === 'object' && raw.users !== null) {
        const migrated: Record<string, PersistedUserProfile> = {};
        for (const [uid, entry] of Object.entries(raw.users)) {
          if (!entry || typeof entry !== 'object') continue;
          const legacyRole = String((entry as any).role || 'user').toLowerCase();
          // Strictly preserve only explicit 'admin' role; migrate legacy 'citizen'/'operator' safely to 'user'
          const normalizedRole: UserRole = legacyRole === 'admin' ? 'admin' : 'user';
          const normalizedStatus: AccountStatus =
            (entry as any).accountStatus === 'deactivated' ? 'deactivated' : 'active';
          migrated[uid] = {
            uid: entry.uid || uid,
            email: entry.email || null,
            displayName: entry.displayName || 'Flood Monitor User',
            photoURL: entry.photoURL || null,
            providerId: entry.providerId || 'password',
            emailVerified: Boolean(entry.emailVerified),
            role: normalizedRole,
            accountStatus: normalizedStatus,
            createdAt: entry.createdAt || new Date().toISOString(),
            updatedAt: entry.updatedAt || new Date().toISOString(),
            lastLoginAt: entry.lastLoginAt || entry.updatedAt || new Date().toISOString(),
            lastActivityAt: entry.lastActivityAt || entry.lastLoginAt || new Date().toISOString(),
            promotedBy: entry.promotedBy || null,
            promotedAt: entry.promotedAt || null,
          };
        }
        this.users = migrated;
      }
      if (Array.isArray(raw?.auditEvents)) {
        this.auditEvents = raw.auditEvents.slice(0, 250);
      }
      this.bootstrapCompleted =
        Boolean(raw?.bootstrapCompleted) ||
        Object.values(this.users).some((u) => u.role === 'admin');
    } catch {
      this.users = {};
      this.auditEvents = [];
      this.bootstrapCompleted = false;
    }
  }

  private save() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const payload: UsersStateDisk = {
        bootstrapCompleted: this.bootstrapCompleted || this.hasAnyAdmin(),
        users: this.users,
        auditEvents: this.auditEvents.slice(0, 250),
      };
      fs.writeFileSync(this.filePath, JSON.stringify(payload, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to persist Firebase user profiles:', err);
    }
  }

  private appendAudit(event: Omit<RbacAuditEvent, 'id' | 'timestamp'>) {
    this.auditEvents.unshift({
      id: `rbac_${crypto.randomBytes(5).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...event,
    });
    if (this.auditEvents.length > 250) {
      this.auditEvents = this.auditEvents.slice(0, 250);
    }
  }

  hasAnyAdmin(): boolean {
    return Object.values(this.users).some((u) => u.role === 'admin');
  }

  hasActiveAdmin(): boolean {
    return Object.values(this.users).some(
      (u) => u.role === 'admin' && u.accountStatus === 'active'
    );
  }

  getBootstrapStatus(): {
    bootstrapRequired: boolean;
    bootstrapCompleted: boolean;
    secretRequired: boolean;
    allowlistConfigured: boolean;
  } {
    const completed = this.bootstrapCompleted || this.hasAnyAdmin();
    const secretRequired = Boolean((process.env.ADMIN_BOOTSTRAP_SECRET || '').trim());
    const allowlistConfigured = getConfiguredInitialAdminEmails().length > 0;
    return {
      bootstrapRequired: !completed,
      bootstrapCompleted: completed,
      secretRequired,
      allowlistConfigured,
    };
  }

  getByUid(uid: string): PersistedUserProfile | null {
    return this.users[uid] || null;
  }

  /**
   * Synchronizes user metadata on login/request without EVER elevating role
   * from client inputs or auto-promoting existing accounts.
   */
  upsertFromToken(
    fbUser: VerifiedFirebaseUser,
    override?: { displayName?: string }
  ): PersistedUserProfile {
    const now = new Date().toISOString();
    const existing = this.users[fbUser.uid];
    const cleanOverrideName =
      override?.displayName && override.displayName.trim()
        ? override.displayName.trim().slice(0, 80)
        : null;

    const fallbackName =
      fbUser.name ||
      (fbUser.email ? fbUser.email.split('@')[0] : 'Flood Monitor User');

    const next: PersistedUserProfile = {
      uid: fbUser.uid,
      email: fbUser.email,
      displayName: cleanOverrideName || fbUser.name || existing?.displayName || fallbackName,
      photoURL: fbUser.picture || existing?.photoURL || null,
      providerId: fbUser.providerId || existing?.providerId || 'password',
      emailVerified: fbUser.emailVerified,
      role: existing?.role === 'admin' ? 'admin' : 'user',
      accountStatus: existing?.accountStatus === 'deactivated' ? 'deactivated' : 'active',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      lastLoginAt: existing?.lastLoginAt || now,
      lastActivityAt: now,
      promotedBy: existing?.promotedBy || null,
      promotedAt: existing?.promotedAt || null,
    };

    this.users[fbUser.uid] = next;
    this.save();
    return next;
  }

  /**
   * One-time initial administrator setup protected server-side by
   * ADMIN_BOOTSTRAP_SECRET, INITIAL_ADMIN_EMAILS, or the verified workspace owner email,
   * and permanently locked once the first admin exists.
   */
  bootstrapInitialAdmin(
    fbUser: VerifiedFirebaseUser,
    providedSecret?: string
  ): {
    ok: boolean;
    statusCode?: number;
    user?: PersistedUserProfile;
    error?: string;
  } {
    if (!fbUser || !fbUser.emailVerified) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Verify your email address before completing Initial Administrator Setup.',
      };
    }

    if (this.bootstrapCompleted || this.hasAnyAdmin()) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Initial administrator setup is already complete and permanently disabled.',
      };
    }

    const envSecret = (process.env.ADMIN_BOOTSTRAP_SECRET || '').trim();
    const envAllowlist = getConfiguredInitialAdminEmails();
    const callerEmail = String(fbUser.email || '').trim().toLowerCase();

    if (envSecret) {
      const candidate = String(providedSecret || '').trim();
      if (!candidate || !safeTimingEqual(candidate, envSecret)) {
        return {
          ok: false,
          statusCode: 403,
          error: 'Invalid server bootstrap secret for initial administrator setup.',
        };
      }
    } else if (envAllowlist.length > 0) {
      if (!callerEmail || !envAllowlist.includes(callerEmail)) {
        return {
          ok: false,
          statusCode: 403,
          error: 'This verified email is not listed in INITIAL_ADMIN_EMAILS.',
        };
      }
    } else {
      if (!callerEmail || callerEmail !== DEFAULT_ALLOWLISTED_INITIAL_ADMIN_EMAIL) {
        return {
          ok: false,
          statusCode: 403,
          error:
            'Initial administrator setup is restricted. Set ADMIN_BOOTSTRAP_SECRET or INITIAL_ADMIN_EMAILS on the server, or sign in with the authorized primary administrator email.',
        };
      }
    }

    const now = new Date().toISOString();
    const existing = this.users[fbUser.uid];
    if (existing?.accountStatus === 'deactivated') {
      return {
        ok: false,
        statusCode: 403,
        error: 'This account is deactivated.',
      };
    }

    const adminProfile: PersistedUserProfile = {
      uid: fbUser.uid,
      email: fbUser.email,
      displayName: fbUser.name || existing?.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'Platform Administrator'),
      photoURL: fbUser.picture || existing?.photoURL || null,
      providerId: fbUser.providerId || 'password',
      emailVerified: fbUser.emailVerified,
      role: 'admin',
      accountStatus: 'active',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      lastLoginAt: now,
      lastActivityAt: now,
      promotedBy: 'INITIAL_ADMIN_BOOTSTRAP',
      promotedAt: now,
    };

    this.users[fbUser.uid] = adminProfile;
    this.bootstrapCompleted = true;
    this.appendAudit({
      action: 'INITIAL_ADMIN_BOOTSTRAPPED',
      actorUid: fbUser.uid,
      actorEmail: fbUser.email || fbUser.uid,
      targetUid: fbUser.uid,
      targetEmail: fbUser.email || fbUser.uid,
      details: 'Initial platform administrator created and bootstrap setup permanently locked.',
    });
    this.save();

    return { ok: true, user: adminProfile };
  }

  listUsers(searchQuery?: string): PersistedUserProfile[] {
    const q = String(searchQuery || '').trim().toLowerCase();
    return Object.values(this.users)
      .filter((u) => {
        if (!q) return true;
        return (
          (u.displayName || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q) ||
          u.role.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }

  setUserStatus(
    targetUid: string,
    status: AccountStatus,
    actor: { uid: string; email: string }
  ): { ok: boolean; statusCode?: number; user?: PersistedUserProfile; error?: string } {
    const target = this.users[targetUid];
    if (!target) {
      return { ok: false, statusCode: 404, error: 'User account not found.' };
    }
    if (targetUid === actor.uid && status === 'deactivated') {
      return { ok: false, statusCode: 400, error: 'You cannot deactivate your own active administrator session.' };
    }
    if (target.role === 'admin' && status === 'deactivated') {
      const remainingActiveAdmins = Object.values(this.users).filter(
        (u) => u.uid !== targetUid && u.role === 'admin' && u.accountStatus === 'active'
      ).length;
      if (remainingActiveAdmins === 0) {
        return { ok: false, statusCode: 400, error: 'Cannot deactivate the only active administrator account.' };
      }
    }

    target.accountStatus = status;
    target.updatedAt = new Date().toISOString();
    this.appendAudit({
      action: status === 'deactivated' ? 'USER_DEACTIVATED' : 'USER_ACTIVATED',
      actorUid: actor.uid,
      actorEmail: actor.email,
      targetUid: target.uid,
      targetEmail: target.email || target.uid,
      details: `Account status changed to ${status.toUpperCase()}.`,
    });
    this.save();
    return { ok: true, user: target };
  }

  setUserRole(
    targetUid: string,
    nextRole: UserRole,
    actor: { uid: string; email: string }
  ): { ok: boolean; statusCode?: number; user?: PersistedUserProfile; error?: string } {
    const target = this.users[targetUid];
    if (!target) {
      return { ok: false, statusCode: 404, error: 'User account not found.' };
    }
    if (targetUid === actor.uid && nextRole !== 'admin') {
      return { ok: false, statusCode: 400, error: 'You cannot revoke your own administrator role.' };
    }
    if (target.role === 'admin' && nextRole !== 'admin') {
      const remainingActiveAdmins = Object.values(this.users).filter(
        (u) => u.uid !== targetUid && u.role === 'admin' && u.accountStatus === 'active'
      ).length;
      if (remainingActiveAdmins === 0) {
        return { ok: false, statusCode: 400, error: 'Cannot demote the last remaining administrator.' };
      }
    }

    const now = new Date().toISOString();
    target.role = nextRole;
    target.updatedAt = now;
    if (nextRole === 'admin') {
      target.promotedBy = actor.email || actor.uid;
      target.promotedAt = now;
      this.bootstrapCompleted = true;
    }

    this.appendAudit({
      action: nextRole === 'admin' ? 'USER_PROMOTED_ADMIN' : 'ADMIN_ROLE_REVOKED',
      actorUid: actor.uid,
      actorEmail: actor.email,
      targetUid: target.uid,
      targetEmail: target.email || target.uid,
      details: `User role updated to ${nextRole.toUpperCase()}.`,
    });
    this.save();
    return { ok: true, user: target };
  }

  getAuditEvents(limit = 100): RbacAuditEvent[] {
    return this.auditEvents.slice(0, limit);
  }

  getSummaryCounts() {
    const all = Object.values(this.users);
    return {
      totalUsers: all.length,
      activeUsers: all.filter((u) => u.accountStatus === 'active').length,
      deactivatedUsers: all.filter((u) => u.accountStatus === 'deactivated').length,
      adminCount: all.filter((u) => u.role === 'admin').length,
      userCount: all.filter((u) => u.role === 'user').length,
    };
  }
}

export const userProfileStore = new UserProfileStore();
