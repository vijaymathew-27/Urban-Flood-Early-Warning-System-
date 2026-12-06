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

const PLACEHOLDER_ADMIN_EMAILS = new Set([
  'your-owner-email@gmail.com',
  'owner@example.com',
  'admin@example.com',
]);

export const DEFAULT_INITIAL_ADMIN_EMAIL = 'mathew27102006@gmail.com';

export function normalizeEmail(email: string | null | undefined): string {
  return String(email || '').trim().toLowerCase();
}

export function parseInitialAdminEmails(
  rawValue = process.env.INITIAL_ADMIN_EMAILS,
  useDefaultFallback = true
): string[] {
  const raw = String(rawValue || '').trim();
  const seen = new Set<string>();
  const emails: string[] = [];

  if (raw) {
    for (const part of raw.split(/[\s,;]+/)) {
      const normalized = normalizeEmail(part);
      if (!normalized) continue;
      if (PLACEHOLDER_ADMIN_EMAILS.has(normalized)) continue;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) continue;
      if (!seen.has(normalized)) {
        seen.add(normalized);
        emails.push(normalized);
      }
    }
  }

  if (emails.length === 0 && useDefaultFallback) {
    return [DEFAULT_INITIAL_ADMIN_EMAIL];
  }

  return emails;
}

export function isOwnerAdminEmail(email: string | null | undefined): boolean {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  return parseInitialAdminEmails().includes(normalized);
}

class UserProfileStore {
  private readonly filePath: string;
  private bootstrapCompleted = true;
  private users: Record<string, PersistedUserProfile> = {};
  private auditEvents: RbacAuditEvent[] = [];
  private lastAllowlistSignature = '';

  constructor() {
    this.filePath = path.resolve(process.cwd(), 'data', 'users-state.json');
    this.load();
    this.reconcileAllowlistRoles(true);
    if (parseInitialAdminEmails(process.env.INITIAL_ADMIN_EMAILS, false).length === 0) {
      console.info(
        `[RBAC] Using configured project default owner admin email (${DEFAULT_INITIAL_ADMIN_EMAIL}). ` +
          'You can also override or add emails via INITIAL_ADMIN_EMAILS in backend environment.'
      );
    }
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
          const normalizedRole: UserRole = legacyRole === 'admin' ? 'admin' : 'user';
          const rawSource = (entry as any).roleSource;
          const normalizedSource: 'env_allowlist' | 'manual_admin' | 'default_user' =
            rawSource === 'env_allowlist' || rawSource === 'manual_admin' || rawSource === 'default_user'
              ? rawSource
              : normalizedRole === 'admin'
              ? 'env_allowlist'
              : 'default_user';
          const normalizedStatus: AccountStatus =
            (entry as any).accountStatus === 'deactivated' ? 'deactivated' : 'active';
          migrated[uid] = {
            uid: entry.uid || uid,
            email: entry.email ? normalizeEmail(entry.email) : null,
            displayName: entry.displayName || 'Flood Monitor User',
            photoURL: entry.photoURL || null,
            providerId: entry.providerId || 'password',
            emailVerified: Boolean(entry.emailVerified),
            role: normalizedRole,
            roleSource: normalizedSource,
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
      this.bootstrapCompleted = true;
    } catch {
      this.users = {};
      this.auditEvents = [];
      this.bootstrapCompleted = true;
    }
  }

  private save() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const payload: UsersStateDisk = {
        bootstrapCompleted: true,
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

  /**
   * Reconciles persisted roles whenever INITIAL_ADMIN_EMAILS changes or on startup:
   * - Verified users in INITIAL_ADMIN_EMAILS receive ADMIN role ('env_allowlist').
   * - Unverified users never receive ADMIN privileges.
   * - Previously allowlisted admins removed from INITIAL_ADMIN_EMAILS are demoted to USER,
   *   unless INITIAL_ADMIN_EMAILS is completely empty and they are the sole active admin (prevents 0-admin lockout).
   */
  reconcileAllowlistRoles(force = false) {
    const allowlist = parseInitialAdminEmails();
    const signature = [...allowlist].sort().join(',');
    if (!force && signature === this.lastAllowlistSignature) {
      return;
    }
    this.lastAllowlistSignature = signature;
    const allowSet = new Set(allowlist);
    const now = new Date().toISOString();
    let changed = false;

    for (const user of Object.values(this.users)) {
      const emailNorm = normalizeEmail(user.email);
      if (!emailNorm) continue;

      if (allowSet.has(emailNorm)) {
        if (!user.emailVerified) {
          if (user.role === 'admin') {
            user.role = 'user';
            user.roleSource = 'default_user';
            user.updatedAt = now;
            changed = true;
          }
          continue;
        }
        if (user.role !== 'admin' || user.roleSource !== 'env_allowlist') {
          const prevRole = user.role;
          user.role = 'admin';
          user.roleSource = 'env_allowlist';
          user.promotedBy = user.promotedBy || 'INITIAL_ADMIN_EMAILS';
          user.promotedAt = user.promotedAt || now;
          user.updatedAt = now;
          changed = true;
          if (prevRole !== 'admin') {
            this.appendAudit({
              action: 'ALLOWLIST_ADMIN_ASSIGNED',
              actorUid: 'system',
              actorEmail: 'INITIAL_ADMIN_EMAILS',
              targetUid: user.uid,
              targetEmail: emailNorm,
              details: `Granted ADMIN role automatically from INITIAL_ADMIN_EMAILS configuration.`,
            });
          }
        }
      }
    }

    for (const user of Object.values(this.users)) {
      const emailNorm = normalizeEmail(user.email);
      if (user.role !== 'admin') continue;
      if (emailNorm && allowSet.has(emailNorm)) continue;
      if (user.roleSource === 'manual_admin') continue;

      if (allowSet.size === 0) {
        const otherActiveAdmins = Object.values(this.users).filter(
          (other) => other.uid !== user.uid && other.role === 'admin' && other.accountStatus === 'active'
        ).length;
        if (otherActiveAdmins === 0 && user.accountStatus === 'active') {
          console.warn(
            `[RBAC] Preserving active admin (${emailNorm || user.uid}) because INITIAL_ADMIN_EMAILS is unset and no other active admin exists.`
          );
          continue;
        }
      }

      user.role = 'user';
      user.roleSource = 'default_user';
      user.promotedBy = null;
      user.promotedAt = null;
      user.updatedAt = now;
      changed = true;
      this.appendAudit({
        action: 'ALLOWLIST_ADMIN_REVOKED',
        actorUid: 'system',
        actorEmail: 'INITIAL_ADMIN_EMAILS',
        targetUid: user.uid,
        targetEmail: emailNorm || user.uid,
        details: `Revoked stale allowlist ADMIN role after INITIAL_ADMIN_EMAILS update.`,
      });
    }

    if (changed) {
      this.save();
    }
  }

  hasAnyAdmin(): boolean {
    this.reconcileAllowlistRoles();
    return Object.values(this.users).some((u) => u.role === 'admin');
  }

  hasActiveAdmin(): boolean {
    this.reconcileAllowlistRoles();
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
    this.reconcileAllowlistRoles();
    return {
      bootstrapRequired: false,
      bootstrapCompleted: true,
      secretRequired: false,
      allowlistConfigured: parseInitialAdminEmails().length > 0,
    };
  }

  getByUid(uid: string): PersistedUserProfile | null {
    this.reconcileAllowlistRoles();
    return this.users[uid] || null;
  }

  /**
   * Synchronizes user metadata on login/request and derives ADMIN vs USER role
   * deterministically on the backend from INITIAL_ADMIN_EMAILS (never trusting client flags).
   */
  upsertFromToken(
    fbUser: VerifiedFirebaseUser,
    override?: { displayName?: string }
  ): PersistedUserProfile {
    this.reconcileAllowlistRoles();
    const now = new Date().toISOString();
    const existing = this.users[fbUser.uid];
    const cleanOverrideName =
      override?.displayName && override.displayName.trim()
        ? override.displayName.trim().slice(0, 80)
        : null;

    const normalizedEmail = fbUser.email ? normalizeEmail(fbUser.email) : existing?.email || null;
    const ownerAllowlisted = Boolean(fbUser.emailVerified && isOwnerAdminEmail(normalizedEmail));
    const isPreservedManualAdmin = Boolean(
      fbUser.emailVerified &&
        existing?.role === 'admin' &&
        existing?.roleSource === 'manual_admin'
    );

    const resolvedRole: UserRole = ownerAllowlisted || isPreservedManualAdmin ? 'admin' : 'user';
    const resolvedSource: 'env_allowlist' | 'manual_admin' | 'default_user' = ownerAllowlisted
      ? 'env_allowlist'
      : isPreservedManualAdmin
      ? 'manual_admin'
      : 'default_user';

    const fallbackName =
      fbUser.name ||
      (normalizedEmail ? normalizedEmail.split('@')[0] : 'Flood Monitor User');

    const next: PersistedUserProfile = {
      uid: fbUser.uid,
      email: normalizedEmail,
      displayName: cleanOverrideName || fbUser.name || existing?.displayName || fallbackName,
      photoURL: fbUser.picture || existing?.photoURL || null,
      providerId: fbUser.providerId || existing?.providerId || 'password',
      emailVerified: Boolean(fbUser.emailVerified),
      role: resolvedRole,
      roleSource: resolvedSource,
      accountStatus: existing?.accountStatus === 'deactivated' ? 'deactivated' : 'active',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      lastLoginAt: existing?.lastLoginAt || now,
      lastActivityAt: now,
      promotedBy: ownerAllowlisted
        ? existing?.promotedBy || 'INITIAL_ADMIN_EMAILS'
        : resolvedRole === 'admin'
        ? existing?.promotedBy || null
        : null,
      promotedAt: ownerAllowlisted
        ? existing?.promotedAt || now
        : resolvedRole === 'admin'
        ? existing?.promotedAt || null
        : null,
    };

    if (!existing) {
      this.appendAudit({
        action: resolvedRole === 'admin' ? 'OWNER_ADMIN_REGISTERED' : 'PUBLIC_USER_REGISTERED',
        actorUid: fbUser.uid,
        actorEmail: normalizedEmail || fbUser.uid,
        targetUid: fbUser.uid,
        targetEmail: normalizedEmail || fbUser.uid,
        details:
          resolvedRole === 'admin'
            ? `Owner email automatically assigned ADMIN role on first login.`
            : `Registered account automatically assigned USER role.`,
      });
    } else if (existing.role !== resolvedRole) {
      this.appendAudit({
        action: resolvedRole === 'admin' ? 'ALLOWLIST_ADMIN_ASSIGNED' : 'ALLOWLIST_ADMIN_REVOKED',
        actorUid: 'system',
        actorEmail: 'INITIAL_ADMIN_EMAILS',
        targetUid: fbUser.uid,
        targetEmail: normalizedEmail || fbUser.uid,
        details: `Role synchronized from ${existing.role.toUpperCase()} to ${resolvedRole.toUpperCase()}.`,
      });
    }

    this.users[fbUser.uid] = next;
    this.save();
    return next;
  }

  bootstrapInitialAdmin(
    fbUser: VerifiedFirebaseUser,
    _providedSecret?: string
  ): {
    ok: boolean;
    statusCode?: number;
    user?: PersistedUserProfile;
    error?: string;
  } {
    this.reconcileAllowlistRoles();
    if (!fbUser || !fbUser.emailVerified) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Verify your email address before continuing.',
      };
    }

    const existing = this.users[fbUser.uid];
    if (existing?.accountStatus === 'deactivated') {
      return {
        ok: false,
        statusCode: 403,
        error: 'This account is deactivated.',
      };
    }

    const eligibleOwner = isOwnerAdminEmail(fbUser.email);
    const alreadyActiveAdmin =
      existing?.role === 'admin' && existing?.accountStatus === 'active';

    if (!eligibleOwner && !alreadyActiveAdmin) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Only the configured application owner email in INITIAL_ADMIN_EMAILS receives automatic administrator privileges.',
      };
    }

    const profile: PersistedUserProfile = this.upsertFromToken(fbUser);
    this.bootstrapCompleted = true;
    this.save();

    return { ok: true, user: profile };
  }

  listUsers(searchQuery?: string): PersistedUserProfile[] {
    this.reconcileAllowlistRoles();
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
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  setUserStatus(
    targetUid: string,
    status: AccountStatus,
    actor: { uid: string; email: string }
  ): { ok: boolean; statusCode?: number; user?: PersistedUserProfile; error?: string } {
    this.reconcileAllowlistRoles();
    const target = this.users[targetUid];
    if (!target) {
      return { ok: false, statusCode: 404, error: 'User account not found.' };
    }
    if (targetUid === actor.uid && status === 'deactivated') {
      return { ok: false, statusCode: 400, error: 'You cannot deactivate your own active session.' };
    }
    if (status === 'deactivated' && isOwnerAdminEmail(target.email)) {
      return {
        ok: false,
        statusCode: 400,
        error: 'The primary owner account configured in INITIAL_ADMIN_EMAILS cannot be deactivated.',
      };
    }
    if (status === 'deactivated') {
      const remainingActiveAdmins = Object.values(this.users).filter(
        (u) => u.uid !== targetUid && u.role === 'admin' && u.accountStatus === 'active'
      ).length;
      if (target.role === 'admin' && remainingActiveAdmins === 0) {
        return { ok: false, statusCode: 400, error: 'Cannot deactivate the only active administrator.' };
      }
      const remainingActive = Object.values(this.users).filter(
        (u) => u.uid !== targetUid && u.accountStatus === 'active'
      ).length;
      if (remainingActive === 0) {
        return { ok: false, statusCode: 400, error: 'Cannot deactivate the only active account.' };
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
    this.reconcileAllowlistRoles();
    const target = this.users[targetUid];
    if (!target) {
      return { ok: false, statusCode: 404, error: 'User account not found.' };
    }
    if (targetUid === actor.uid && nextRole !== 'admin') {
      return { ok: false, statusCode: 400, error: 'You cannot revoke your own administrator role.' };
    }
    if (nextRole !== 'admin' && isOwnerAdminEmail(target.email)) {
      return {
        ok: false,
        statusCode: 400,
        error: 'This account is designated as owner admin in INITIAL_ADMIN_EMAILS and cannot be demoted while listed.',
      };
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
      target.roleSource = isOwnerAdminEmail(target.email) ? 'env_allowlist' : 'manual_admin';
      target.promotedBy = actor.email || actor.uid;
      target.promotedAt = now;
      this.bootstrapCompleted = true;
    } else {
      target.roleSource = 'default_user';
      target.promotedBy = null;
      target.promotedAt = null;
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
    this.reconcileAllowlistRoles();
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
