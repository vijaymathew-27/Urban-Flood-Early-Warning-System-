import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  EmergencyAlertApprovalRecord,
  EmergencyAlertSmsStatus,
  SmsConfigState,
  SmsDeliveryStatus,
  SmsLocationSubscription,
  SmsNotificationLog,
  SmsSubscriber,
  SmsSubscriptionType,
} from './types.js';

const DEFAULT_TEXTBEE_BASE_URL = 'https://api.textbee.dev/api/v1';

interface CooldownRecord {
  lastSentAt: string;
  lastRiskLevel: string;
  lastPayloadHash: string;
}

interface PersistedSmsState {
  subscribers: SmsSubscriber[];
  logs: SmsNotificationLog[];
  emergencyAlerts: EmergencyAlertApprovalRecord[];
  cooldowns: Record<string, CooldownRecord>;
  previousRiskLevelByLocation: Record<string, string>;
  config: SmsConfigState;
  adminPasscodeHash: string | null;
}

interface SessionEntry {
  role: 'subscriber' | 'admin';
  subscriberId?: string;
  firebaseUid?: string;
  expiresAt: number;
}

export const SUPPORTED_COUNTRY_CODES = [
  { code: '+91', label: 'India (+91)', pattern: /^[6-9]\d{9}$/, hint: '10-digit Indian mobile number starting with 6-9' },
  { code: '+1', label: 'USA / Canada (+1)', pattern: /^\d{10}$/, hint: '10-digit North American number' },
  { code: '+44', label: 'United Kingdom (+44)', pattern: /^\d{10,11}$/, hint: '10-11 digit UK mobile number' },
  { code: '+65', label: 'Singapore (+65)', pattern: /^[89]\d{7}$/, hint: '8-digit Singapore mobile number' },
  { code: '+971', label: 'UAE (+971)', pattern: /^5\d{8}$/, hint: '9-digit UAE mobile number starting with 5' },
  { code: '+61', label: 'Australia (+61)', pattern: /^4\d{8}$/, hint: '9-digit Australian mobile number starting with 4' },
];

export function maskPhoneNumber(e164Phone: string, knownCountryCode?: string): string {
  const clean = String(e164Phone || '').trim();
  if (!clean) return 'Unknown';

  let cc = '';
  let local = '';
  if (knownCountryCode && clean.startsWith(knownCountryCode)) {
    cc = knownCountryCode;
    local = clean.slice(knownCountryCode.length);
  } else {
    const known = [...SUPPORTED_COUNTRY_CODES]
      .sort((a, b) => b.code.length - a.code.length)
      .find((c) => clean.startsWith(c.code));
    if (known) {
      cc = known.code;
      local = clean.slice(known.code.length);
    } else {
      const match = clean.match(/^(\+\d{1,3})(\d{6,})$/);
      if (match) {
        cc = match[1];
        local = match[2];
      } else {
        if (clean.length <= 4) return '****';
        return `${'*'.repeat(Math.max(2, clean.length - 4))}${clean.slice(-4)}`;
      }
    }
  }

  if (local.length <= 4) {
    return `${cc} ${'*'.repeat(local.length)}`;
  }
  const maskedLen = Math.max(4, local.length - 4);
  return `${cc} ${'*'.repeat(maskedLen)}${local.slice(-4)}`;
}

export function normalizeAndValidatePhone(
  countryCodeInput: string,
  phoneInput: string
): { valid: boolean; e164?: string; countryCode?: string; nationalNumber?: string; error?: string } {
  const rawCc = String(countryCodeInput || '+91').trim();
  const cc = rawCc.startsWith('+') ? rawCc : `+${rawCc.replace(/\D/g, '')}`;
  let digits = String(phoneInput || '').replace(/[\s\-().]/g, '');

  // If user pasted full E.164 into the phone field
  if (digits.startsWith('+')) {
    const ccDigits = cc.slice(1);
    if (digits.startsWith(cc)) {
      digits = digits.slice(cc.length);
    } else {
      const e164Match = digits.match(/^(\+\d{1,4})(\d{6,14})$/);
      if (e164Match && digits.startsWith(`+${ccDigits}`)) {
        digits = digits.slice(cc.length);
      } else if (/^\+[1-9]\d{7,14}$/.test(digits)) {
        return {
          valid: true,
          e164: digits,
          countryCode: cc,
          nationalNumber: digits.replace(/^\+\d{1,3}/, ''),
        };
      }
    }
  }

  // Strip leading 0 for Indian/UK local inputs (e.g., 09876543210 -> 9876543210)
  if (digits.startsWith('0') && digits.length > 9) {
    digits = digits.slice(1);
  }

  if (!/^\d+$/.test(digits)) {
    return { valid: false, error: 'Phone number must contain digits only.' };
  }

  const rule = SUPPORTED_COUNTRY_CODES.find((c) => c.code === cc);
  if (rule) {
    if (!rule.pattern.test(digits)) {
      return { valid: false, error: `Invalid ${rule.label} number. Expected: ${rule.hint}.` };
    }
    return {
      valid: true,
      e164: `${cc}${digits}`,
      countryCode: cc,
      nationalNumber: digits,
    };
  }

  const e164 = `${cc}${digits}`;
  if (!/^\+[1-9]\d{7,14}$/.test(e164)) {
    return { valid: false, error: 'Phone number must be valid E.164 format (e.g., +919876543210).' };
  }

  return {
    valid: true,
    e164,
    countryCode: cc,
    nationalNumber: digits,
  };
}

function hashSecretScrypt(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecretScrypt(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(secret, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function hashOtp(otp: string, subscriberId: string): string {
  return crypto.createHash('sha256').update(`${subscriberId}:${otp}`).digest('hex');
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatReadableTimestamp(isoStr?: string): string {
  const d = isoStr ? new Date(isoStr) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString();
  // Compact IST + UTC readable timestamp without excessive SMS segments
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }) + ' IST';
}

export function buildCriticalFloodAlertMessage(params: {
  locationName: string;
  riskScore: number;
  condition: string;
  timestampIso?: string;
}): string {
  const cleanLocation = String(params.locationName || 'Monitored Urban Zone').trim().slice(0, 60);
  const roundedScore = Math.round(Number(params.riskScore || 0));
  const cleanCondition = String(params.condition || 'Critical flood threshold exceeded')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
  const readableTime = formatReadableTimestamp(params.timestampIso);

  return [
    'URGENT FLOOD ALERT!',
    '',
    `Location: ${cleanLocation}`,
    `Risk Score: ${roundedScore}/100`,
    'Risk Level: CRITICAL',
    `Condition: ${cleanCondition}`,
    `Time: ${readableTime}`,
    '',
    'Please avoid flood-prone roads and move to a safer location if necessary.',
    '',
    'Urban Flood Early Warning System.',
  ].join('\n');
}

function mapTextBeeStatus(rawStatus: unknown): SmsDeliveryStatus {
  const s = String(rawStatus || '').trim().toLowerCase();
  if (['delivered', 'completed', 'success'].includes(s)) return 'delivered';
  if (['sent'].includes(s)) return 'sent';
  if (['dispatched', 'processing', 'queued', 'accepted'].includes(s)) return 'dispatched';
  if (['failed', 'error', 'undelivered', 'rejected'].includes(s)) return 'failed';
  return 'pending';
}

class TextBeeSmsService {
  private subscribers: SmsSubscriber[] = [];
  private logs: SmsNotificationLog[] = [];
  private emergencyAlerts: EmergencyAlertApprovalRecord[] = [];
  private inFlightApprovals = new Set<string>();
  private idempotencyResults = new Map<string, string>();
  private cooldowns: Record<string, CooldownRecord> = {};
  private previousRiskLevelByLocation: Record<string, string> = {};
  private config: SmsConfigState;
  private adminPasscodeHash: string | null = null;
  private sessions = new Map<string, SessionEntry>();
  private stateFilePath: string;
  private persistenceAvailable = true;

  constructor() {
    const rawTestRecipient = String(process.env.SMS_TEST_RECIPIENT || '').trim();
    const validatedTest = rawTestRecipient
      ? normalizeAndValidatePhone('+91', rawTestRecipient)
      : { valid: false };

    this.config = {
      testMode: String(process.env.SMS_TEST_MODE || 'true').toLowerCase() !== 'false',
      allowlistedTestPhone: validatedTest.valid && validatedTest.e164 ? validatedTest.e164 : '',
      cooldownMinutes: Math.max(1, Math.min(1440, Number(process.env.SMS_COOLDOWN_MINUTES || 30))),
      alertDedupMinutes: Math.max(1, Math.min(1440, Number(process.env.SMS_ALERT_DEDUP_MINUTES || 30))),
      maxRecipientsPerDispatch: 25,
      rateLimitPerHour: 6,
    };

    this.stateFilePath = this.resolveStatePath();
    this.loadState();
  }

  private resolveStatePath(): string {
    const preferredDir = path.resolve(process.cwd(), 'data');
    try {
      if (!fs.existsSync(preferredDir)) {
        fs.mkdirSync(preferredDir, { recursive: true });
      }
      const candidate = path.join(preferredDir, 'sms-state.json');
      fs.accessSync(preferredDir, fs.constants.W_OK);
      return candidate;
    } catch {
      return '/tmp/ufe-sms-state.json';
    }
  }

  private loadState() {
    try {
      if (!fs.existsSync(this.stateFilePath)) return;
      const raw = fs.readFileSync(this.stateFilePath, 'utf8');
      if (!raw.trim()) return;
      const parsed = JSON.parse(raw) as Partial<PersistedSmsState>;
      if (Array.isArray(parsed.subscribers)) this.subscribers = parsed.subscribers;
      if (Array.isArray(parsed.logs)) this.logs = parsed.logs.slice(0, 500);
      if (Array.isArray(parsed.emergencyAlerts)) {
        this.emergencyAlerts = parsed.emergencyAlerts.slice(0, 300);
      }
      if (parsed.cooldowns && typeof parsed.cooldowns === 'object') {
        this.cooldowns = parsed.cooldowns;
      }
      if (parsed.previousRiskLevelByLocation && typeof parsed.previousRiskLevelByLocation === 'object') {
        this.previousRiskLevelByLocation = parsed.previousRiskLevelByLocation;
      }
      if (parsed.config && typeof parsed.config === 'object') {
        this.config = {
          ...this.config,
          ...parsed.config,
        };
      }
      if (typeof parsed.adminPasscodeHash === 'string') {
        this.adminPasscodeHash = parsed.adminPasscodeHash;
      }
    } catch {
      // Safe fallback to fresh state if snapshot corrupted or unavailable
    }
  }

  private saveState() {
    if (!this.persistenceAvailable) return;
    try {
      const payload: PersistedSmsState = {
        subscribers: this.subscribers,
        logs: this.logs.slice(0, 500),
        emergencyAlerts: this.emergencyAlerts.slice(0, 300),
        cooldowns: this.cooldowns,
        previousRiskLevelByLocation: this.previousRiskLevelByLocation,
        config: this.config,
        adminPasscodeHash: this.adminPasscodeHash,
      };
      fs.writeFileSync(this.stateFilePath, JSON.stringify(payload, null, 2), 'utf8');
    } catch {
      this.persistenceAvailable = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Credentials & Configuration Readiness (NEVER expose secrets to client)
  // ---------------------------------------------------------------------------
  getGatewayCredentials() {
    const apiKey = (process.env.TEXTBEE_API_KEY || '').trim();
    const deviceId = (process.env.TEXTBEE_DEVICE_ID || '').trim();
    const baseUrl = (process.env.TEXTBEE_BASE_URL || DEFAULT_TEXTBEE_BASE_URL).replace(/\/+$/, '');
    return {
      apiKey,
      deviceId,
      baseUrl,
      isConfigured: Boolean(apiKey && deviceId),
      hasApiKey: Boolean(apiKey),
      hasDeviceId: Boolean(deviceId),
    };
  }

  getConfig(): SmsConfigState & { allowlistedTestPhoneMasked: string } {
    return {
      ...this.config,
      allowlistedTestPhone: this.config.allowlistedTestPhone
        ? maskPhoneNumber(this.config.allowlistedTestPhone)
        : '',
      allowlistedTestPhoneMasked: this.config.allowlistedTestPhone
        ? maskPhoneNumber(this.config.allowlistedTestPhone)
        : '',
    };
  }

  updateConfig(patch: Partial<SmsConfigState>): { ok: boolean; error?: string; config?: ReturnType<TextBeeSmsService['getConfig']> } {
    if (patch.testMode !== undefined) {
      this.config.testMode = Boolean(patch.testMode);
    }
    if (patch.cooldownMinutes !== undefined) {
      const mins = Number(patch.cooldownMinutes);
      if (Number.isNaN(mins) || mins < 1 || mins > 1440) {
        return { ok: false, error: 'Cooldown minutes must be between 1 and 1440.' };
      }
      this.config.cooldownMinutes = Math.round(mins);
    }
    if (patch.alertDedupMinutes !== undefined) {
      const dedup = Number(patch.alertDedupMinutes);
      if (Number.isNaN(dedup) || dedup < 1 || dedup > 1440) {
        return { ok: false, error: 'Alert deduplication window must be between 1 and 1440 minutes.' };
      }
      this.config.alertDedupMinutes = Math.round(dedup);
    }
    if (patch.rateLimitPerHour !== undefined) {
      const rate = Number(patch.rateLimitPerHour);
      if (Number.isNaN(rate) || rate < 1 || rate > 60) {
        return { ok: false, error: 'Hourly rate limit must be between 1 and 60.' };
      }
      this.config.rateLimitPerHour = Math.round(rate);
    }
    if (patch.maxRecipientsPerDispatch !== undefined) {
      const maxR = Number(patch.maxRecipientsPerDispatch);
      if (Number.isNaN(maxR) || maxR < 1 || maxR > 100) {
        return { ok: false, error: 'Max recipients per dispatch must be between 1 and 100.' };
      }
      this.config.maxRecipientsPerDispatch = Math.round(maxR);
    }
    if (patch.allowlistedTestPhone !== undefined) {
      const trimmed = String(patch.allowlistedTestPhone).trim();
      if (!trimmed) {
        this.config.allowlistedTestPhone = '';
      } else {
        const check = normalizeAndValidatePhone('+91', trimmed);
        if (!check.valid || !check.e164) {
          return { ok: false, error: check.error || 'Invalid allowlisted test phone number.' };
        }
        this.config.allowlistedTestPhone = check.e164;
      }
    }

    this.saveState();
    return { ok: true, config: this.getConfig() };
  }

  // ---------------------------------------------------------------------------
  // Authentication & Session Tokens
  // ---------------------------------------------------------------------------
  private createSession(role: 'subscriber' | 'admin', subscriberId?: string): string {
    const token = crypto.randomBytes(32).toString('hex');
    const ttlMs = role === 'admin' ? 4 * 3600_000 : 12 * 3600_000;
    this.sessions.set(token, {
      role,
      subscriberId,
      expiresAt: Date.now() + ttlMs,
    });
    return token;
  }

  resolveBearerToken(authHeader?: string): SessionEntry | null {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    if (!token) return null;
    const entry = this.sessions.get(token);
    if (!entry) return null;
    if (entry.expiresAt < Date.now()) {
      this.sessions.delete(token);
      return null;
    }
    return entry;
  }

  resolveRequestSession(headers: {
    authorization?: string;
    'x-sms-session'?: string | string[];
  }): SessionEntry | null {
    const rawSmsHeader = headers['x-sms-session'];
    const smsToken = Array.isArray(rawSmsHeader)
      ? String(rawSmsHeader[0] || '').trim()
      : String(rawSmsHeader || '').trim();
    if (smsToken) {
      const entry = this.sessions.get(smsToken);
      if (entry) {
        if (entry.expiresAt < Date.now()) {
          this.sessions.delete(smsToken);
        } else {
          return entry;
        }
      }
    }
    return this.resolveBearerToken(headers.authorization);
  }

  revokeBearerToken(authHeader?: string): boolean {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
    const token = authHeader.slice(7).trim();
    if (!token) return false;
    return this.sessions.delete(token);
  }

  revokeRequestSession(headers: {
    authorization?: string;
    'x-sms-session'?: string | string[];
  }): boolean {
    let revoked = false;
    const rawSmsHeader = headers['x-sms-session'];
    const smsToken = Array.isArray(rawSmsHeader)
      ? String(rawSmsHeader[0] || '').trim()
      : String(rawSmsHeader || '').trim();
    if (smsToken && this.sessions.delete(smsToken)) {
      revoked = true;
    }
    if (this.revokeBearerToken(headers.authorization)) {
      revoked = true;
    }
    return revoked;
  }

  getAdminAuthStatus() {
    const envPasscodeSet = Boolean((process.env.SMS_ADMIN_PASSCODE || '').trim());
    return {
      isConfigured: envPasscodeSet || Boolean(this.adminPasscodeHash),
      usesEnvPasscode: envPasscodeSet,
      canClaimInitialPasscode: !envPasscodeSet && !this.adminPasscodeHash,
    };
  }

  claimAdminPasscode(passcode: string): { ok: boolean; token?: string; error?: string } {
    if ((process.env.SMS_ADMIN_PASSCODE || '').trim() || this.adminPasscodeHash) {
      return { ok: false, error: 'Operator passcode is already configured. Please sign in.' };
    }
    const clean = String(passcode || '').trim();
    if (clean.length < 6) {
      return { ok: false, error: 'Passcode must be at least 6 characters long.' };
    }
    this.adminPasscodeHash = hashSecretScrypt(clean);
    this.saveState();
    return { ok: true, token: this.createSession('admin') };
  }

  loginAdminPasscode(passcode: string): { ok: boolean; token?: string; error?: string } {
    const clean = String(passcode || '').trim();
    if (!clean) {
      return { ok: false, error: 'Passcode is required.' };
    }
    const envPasscode = (process.env.SMS_ADMIN_PASSCODE || '').trim();
    if (envPasscode) {
      const a = Buffer.from(clean);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return { ok: false, error: 'Invalid operator passcode.' };
      }
      return { ok: true, token: this.createSession('admin') };
    }

    if (!this.adminPasscodeHash) {
      return { ok: false, error: 'Operator passcode has not been set up yet.' };
    }

    if (!verifySecretScrypt(clean, this.adminPasscodeHash)) {
      return { ok: false, error: 'Invalid operator passcode.' };
    }
    return { ok: true, token: this.createSession('admin') };
  }

  // ---------------------------------------------------------------------------
  // TextBee REST Gateway Integration (Official API: https://api.textbee.dev/api/v1)
  // ---------------------------------------------------------------------------
  private async fetchWithTimeout(
    url: string,
    init: RequestInit,
    timeoutMs = 10000
  ): Promise<globalThis.Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async checkTextBeeHealth(): Promise<{
    configured: boolean;
    authenticated: boolean;
    deviceVerified: boolean;
    baseUrl: string;
    device?: { id: string; name?: string; model?: string; enabled?: boolean } | null;
    error?: string;
  }> {
    const creds = this.getGatewayCredentials();
    if (!creds.isConfigured) {
      return {
        configured: false,
        authenticated: false,
        deviceVerified: false,
        baseUrl: creds.baseUrl,
        error:
          'TEXTBEE_API_KEY and/or TEXTBEE_DEVICE_ID are not configured in server environment variables.',
      };
    }

    try {
      const res = await this.fetchWithTimeout(`${creds.baseUrl}/gateway/devices`, {
        method: 'GET',
        headers: {
          'x-api-key': creds.apiKey,
          Accept: 'application/json',
        },
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({})) as any;
        return {
          configured: true,
          authenticated: false,
          deviceVerified: false,
          baseUrl: creds.baseUrl,
          error:
            errBody?.message ||
            errBody?.error ||
            `TextBee authentication failed (HTTP ${res.status}).`,
        };
      }

      const payload = (await res.json()) as any;
      const devices: any[] = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload?.devices)
        ? payload.devices
        : [];

      const matched = devices.find(
        (d) => String(d?._id || d?.id || '') === creds.deviceId
      );

      if (!matched) {
        return {
          configured: true,
          authenticated: true,
          deviceVerified: false,
          baseUrl: creds.baseUrl,
          device: null,
          error: `Authenticated with TextBee, but configured TEXTBEE_DEVICE_ID was not found in registered Android devices (${devices.length} device(s) returned).`,
        };
      }

      return {
        configured: true,
        authenticated: true,
        deviceVerified: true,
        baseUrl: creds.baseUrl,
        device: {
          id: String(matched._id || matched.id),
          name: matched.name || matched.brand || 'Android Gateway',
          model: matched.model || '',
          enabled: matched.enabled !== false,
        },
      };
    } catch (err: any) {
      return {
        configured: true,
        authenticated: false,
        deviceVerified: false,
        baseUrl: creds.baseUrl,
        error: err?.message || 'Network error while reaching TextBee API.',
      };
    }
  }

  private async sendViaTextBeeWithRetry(
    recipients: string[],
    message: string
  ): Promise<{
    ok: boolean;
    smsBatchId: string | null;
    providerStatus: SmsDeliveryStatus;
    attempts: number;
    errorMessage: string | null;
  }> {
    const creds = this.getGatewayCredentials();
    if (!creds.isConfigured) {
      return {
        ok: false,
        smsBatchId: null,
        providerStatus: 'failed',
        attempts: 0,
        errorMessage:
          'TextBee credentials (TEXTBEE_API_KEY / TEXTBEE_DEVICE_ID) are not configured on the server.',
      };
    }

    const endpoint = `${creds.baseUrl}/gateway/send-sms`;
    const bodyPayload = JSON.stringify({
      recipients,
      message,
      deviceId: creds.deviceId,
    });

    const maxAttempts = 3;
    let lastError = 'Unknown gateway error';

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await this.fetchWithTimeout(
          endpoint,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': creds.apiKey,
            },
            body: bodyPayload,
          },
          10000
        );

        const data = (await res.json().catch(() => ({}))) as any;

        if (res.ok) {
          const smsBatchId =
            data?.data?.smsBatchId ||
            data?.smsBatchId ||
            data?.data?._id ||
            data?._id ||
            null;

          // CRITICAL REQUIREMENT: Never report a message as delivered merely because the API accepted it.
          const initialStatus = mapTextBeeStatus(data?.data?.status || data?.status || 'pending');
          const safeStatus: SmsDeliveryStatus =
            initialStatus === 'delivered' ? 'dispatched' : initialStatus;

          return {
            ok: true,
            smsBatchId: smsBatchId ? String(smsBatchId) : null,
            providerStatus: safeStatus,
            attempts: attempt,
            errorMessage: null,
          };
        }

        lastError =
          data?.message || data?.error || `TextBee API returned HTTP ${res.status}`;

        // Do not retry non-transient 4xx client/auth errors (except 429 rate-limit)
        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          return {
            ok: false,
            smsBatchId: null,
            providerStatus: 'failed',
            attempts: attempt,
            errorMessage: lastError,
          };
        }
      } catch (err: any) {
        lastError = err?.name === 'AbortError'
          ? 'TextBee API request timed out'
          : err?.message || 'Network failure contacting TextBee';
      }

      if (attempt < maxAttempts) {
        const backoffMs = 500 * 2 ** (attempt - 1);
        await new Promise((r) => setTimeout(r, backoffMs));
      }
    }

    return {
      ok: false,
      smsBatchId: null,
      providerStatus: 'failed',
      attempts: maxAttempts,
      errorMessage: lastError,
    };
  }

  async syncBatchDeliveryStatuses(): Promise<{
    checkedBatches: number;
    updatedLogs: number;
    errors: string[];
  }> {
    const creds = this.getGatewayCredentials();
    if (!creds.isConfigured) {
      return {
        checkedBatches: 0,
        updatedLogs: 0,
        errors: ['TextBee API credentials are not configured; cannot poll batch delivery statuses.'],
      };
    }

    const pendingBatches = Array.from(
      new Set(
        this.logs
          .filter(
            (l) =>
              l.smsBatchId &&
              (l.providerStatus === 'pending' ||
                l.providerStatus === 'dispatched' ||
                l.providerStatus === 'sent')
          )
          .map((l) => l.smsBatchId as string)
      )
    ).slice(0, 20);

    let updatedLogs = 0;
    const errors: string[] = [];

    for (const batchId of pendingBatches) {
      try {
        const url = `${creds.baseUrl}/gateway/devices/${encodeURIComponent(
          creds.deviceId
        )}/sms-batch/${encodeURIComponent(batchId)}`;
        const res = await this.fetchWithTimeout(url, {
          method: 'GET',
          headers: {
            'x-api-key': creds.apiKey,
            Accept: 'application/json',
          },
        });

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as any;
          errors.push(
            `Batch ${batchId}: ${errJson?.message || `HTTP ${res.status}`}`
          );
          continue;
        }

        const payload = (await res.json()) as any;
        const batchData = payload?.data || payload;
        const messages: any[] = Array.isArray(batchData?.messages) ? batchData.messages : [];
        const batchLevelStatus = mapTextBeeStatus(batchData?.status);

        for (const log of this.logs) {
          if (log.smsBatchId !== batchId) continue;

          const sub = this.subscribers.find((s) => s.id === log.subscriberId);
          const msgMatch = sub
            ? messages.find((m) => String(m?.recipient || '').trim() === sub.phoneNumber)
            : messages[0];

          const nextStatus = msgMatch
            ? mapTextBeeStatus(msgMatch.status)
            : batchLevelStatus;

          const nextErr = msgMatch?.errorMessage || null;
          if (log.providerStatus !== nextStatus || log.errorMessage !== nextErr) {
            log.providerStatus = nextStatus;
            log.errorMessage = nextErr;
            log.updatedAt = new Date().toISOString();
            if (nextStatus === 'delivered' && !log.deliveredAt) {
              log.deliveredAt = log.updatedAt;
            }
            updatedLogs++;
          }
        }
      } catch (err: any) {
        errors.push(`Batch ${batchId}: ${err?.message || 'Request failed'}`);
      }
    }

    const syncedAlerts = this.syncEmergencyAlertsFromLogs();
    if (updatedLogs > 0 || syncedAlerts) {
      this.saveState();
    }

    return {
      checkedBatches: pendingBatches.length,
      updatedLogs,
      errors,
    };
  }

  handleWebhookEvent(payload: Record<string, unknown>) {
    const batchId = String(payload.smsBatchId || payload.batchId || '').trim();
    const recipient = String(payload.recipient || '').trim();
    const eventName = String(payload.webhookEvent || payload.status || '').toUpperCase();
    if (!batchId) return { matched: false };

    let mapped: SmsDeliveryStatus = 'dispatched';
    if (eventName.includes('DELIVERED')) mapped = 'delivered';
    else if (eventName.includes('SENT')) mapped = 'sent';
    else if (eventName.includes('FAIL')) mapped = 'failed';

    let updated = 0;
    const now = new Date().toISOString();
    for (const log of this.logs) {
      if (log.smsBatchId !== batchId) continue;
      if (recipient) {
        const sub = this.subscribers.find((s) => s.id === log.subscriberId);
        if (sub && sub.phoneNumber !== recipient) continue;
      }
      log.providerStatus = mapped;
      log.updatedAt = now;
      if (mapped === 'delivered') log.deliveredAt = now;
      if (mapped === 'failed' && payload.errorMessage) {
        log.errorMessage = String(payload.errorMessage);
      }
      updated++;
    }
    const syncedAlerts = this.syncEmergencyAlertsFromLogs();
    if (updated > 0 || syncedAlerts) this.saveState();
    return { matched: updated > 0, updated };
  }

  private syncEmergencyAlertsFromLogs(): boolean {
    let changed = false;
    for (const alert of this.emergencyAlerts) {
      if (!alert.smsLogId) continue;
      const log = this.logs.find((l) => l.id === alert.smsLogId);
      if (!log) continue;
      const mappedStatus: EmergencyAlertSmsStatus = log.providerStatus;
      if (alert.smsStatus !== mappedStatus || alert.errorMessage !== log.errorMessage) {
        alert.smsStatus = mappedStatus;
        alert.errorMessage = log.errorMessage;
        alert.updatedAt = log.updatedAt;
        changed = true;
      }
    }
    return changed;
  }

  // ---------------------------------------------------------------------------
  // Subscriber Registration, Verification & Location Subscriptions
  // ---------------------------------------------------------------------------
  private sanitizeSubscriberForClient(sub: SmsSubscriber) {
    return {
      id: sub.id,
      name: sub.name,
      countryCode: sub.countryCode,
      maskedPhone: sub.maskedPhone,
      consentGiven: sub.consentGiven,
      consentTimestamp: sub.consentTimestamp,
      verified: sub.verified,
      verifiedAt: sub.verifiedAt,
      enabled: sub.enabled,
      subscriptions: sub.subscriptions,
      createdAt: sub.createdAt,
      updatedAt: sub.updatedAt,
    };
  }

  getSubscriberById(subscriberId: string) {
    const sub = this.subscribers.find((s) => s.id === subscriberId);
    return sub ? this.sanitizeSubscriberForClient(sub) : null;
  }

  getSubscriberByFirebaseUid(firebaseUid: string) {
    const sub = this.subscribers.find((s) => s.firebaseUid === firebaseUid);
    return sub ? this.sanitizeSubscriberForClient(sub) : null;
  }

  getFirebaseLinkedSession(firebaseUid: string): SessionEntry | null {
    const sub = this.subscribers.find((s) => s.firebaseUid === firebaseUid);
    if (!sub) return null;
    return {
      role: 'subscriber',
      subscriberId: sub.id,
      firebaseUid,
      expiresAt: Date.now() + 3600_000,
    };
  }

  canAccessSubscriber(subscriberId: string, firebaseUid?: string): boolean {
    const sub = this.subscribers.find((s) => s.id === subscriberId);
    if (!sub) return false;
    if (!firebaseUid) return true;
    return !sub.firebaseUid || sub.firebaseUid === firebaseUid;
  }

  registerOrUpdateSubscriber(input: {
    name?: string;
    countryCode?: string;
    phoneNumber: string;
    consentGiven: boolean;
    existingSubscriberId?: string;
    firebaseUid?: string;
  }): {
    ok: boolean;
    error?: string;
    requiresOtpLogin?: boolean;
    subscriberId?: string;
    token?: string;
    subscriber?: ReturnType<TextBeeSmsService['sanitizeSubscriberForClient']>;
  } {
    if (!input.consentGiven) {
      return {
        ok: false,
        error: 'Explicit consent is required before registering for SMS flood alerts.',
      };
    }

    const phoneCheck = normalizeAndValidatePhone(
      input.countryCode || '+91',
      input.phoneNumber
    );
    if (!phoneCheck.valid || !phoneCheck.e164) {
      return { ok: false, error: phoneCheck.error || 'Invalid mobile phone number.' };
    }

    const e164 = phoneCheck.e164;
    const now = new Date().toISOString();
    const cleanName = String(input.name || 'Urban Citizen').trim().slice(0, 60);

    const linkedForFirebase = input.firebaseUid
      ? this.subscribers.find((s) => s.firebaseUid === input.firebaseUid)
      : undefined;
    const resolvedExistingId = input.existingSubscriberId || linkedForFirebase?.id;

    // If an existing authenticated subscriber is updating their own phone number
    if (resolvedExistingId) {
      const currentSub = this.subscribers.find((s) => s.id === resolvedExistingId);
      if (currentSub) {
        if (
          input.firebaseUid &&
          currentSub.firebaseUid &&
          currentSub.firebaseUid !== input.firebaseUid
        ) {
          return {
            ok: false,
            error: 'This mobile subscriber profile belongs to a different user account.',
          };
        }
        const duplicate = this.subscribers.find(
          (s) => s.phoneNumber === e164 && s.id !== currentSub.id
        );
        if (duplicate) {
          return {
            ok: false,
            error: 'Another account is already registered with that phone number.',
          };
        }
        const phoneChanged = currentSub.phoneNumber !== e164;
        currentSub.name = cleanName || currentSub.name;
        currentSub.countryCode = phoneCheck.countryCode || '+91';
        currentSub.phoneNumber = e164;
        currentSub.maskedPhone = maskPhoneNumber(e164);
        currentSub.consentGiven = true;
        currentSub.consentTimestamp = currentSub.consentTimestamp || now;
        if (input.firebaseUid && !currentSub.firebaseUid) {
          currentSub.firebaseUid = input.firebaseUid;
        }
        if (phoneChanged) {
          currentSub.verified = false;
          currentSub.verifiedAt = null;
          currentSub.enabled = false;
          currentSub.otpHash = null;
          currentSub.otpExpiresAt = null;
        }
        currentSub.updatedAt = now;
        this.saveState();
        return {
          ok: true,
          subscriberId: currentSub.id,
          subscriber: this.sanitizeSubscriberForClient(currentSub),
        };
      }
    }

    // Check if phone number is already registered
    const existing = this.subscribers.find((s) => s.phoneNumber === e164);
    if (existing) {
      if (
        input.firebaseUid &&
        existing.firebaseUid &&
        existing.firebaseUid !== input.firebaseUid
      ) {
        return {
          ok: false,
          error: 'This mobile number is already linked to a different user account.',
        };
      }
      if (existing.verified) {
        // Security: Prevent takeover of verified subscriber without OTP confirmation
        return {
          ok: true,
          requiresOtpLogin: true,
          subscriberId: existing.id,
          subscriber: {
            ...this.sanitizeSubscriberForClient(existing),
            subscriptions: [], // Do not expose prior subscriptions before OTP check
          },
        };
      }
      // Unverified stale registration: allow continuing verification
      existing.name = cleanName || existing.name;
      existing.consentGiven = true;
      existing.consentTimestamp = now;
      if (input.firebaseUid && !existing.firebaseUid) {
        existing.firebaseUid = input.firebaseUid;
      }
      existing.updatedAt = now;
      this.saveState();
      const token = this.createSession('subscriber', existing.id);
      return {
        ok: true,
        subscriberId: existing.id,
        token,
        subscriber: this.sanitizeSubscriberForClient(existing),
      };
    }

    const newSub: SmsSubscriber = {
      id: `sub_${crypto.randomBytes(6).toString('hex')}`,
      firebaseUid: input.firebaseUid || null,
      name: cleanName || 'Urban Citizen',
      countryCode: phoneCheck.countryCode || '+91',
      phoneNumber: e164,
      maskedPhone: maskPhoneNumber(e164),
      consentGiven: true,
      consentTimestamp: now,
      verified: false,
      verifiedAt: null,
      enabled: false,
      subscriptions: [],
      otpHash: null,
      otpExpiresAt: null,
      otpAttempts: 0,
      createdAt: now,
      updatedAt: now,
    };

    this.subscribers.push(newSub);
    this.saveState();
    const token = this.createSession('subscriber', newSub.id);
    return {
      ok: true,
      subscriberId: newSub.id,
      token,
      subscriber: this.sanitizeSubscriberForClient(newSub),
    };
  }

  async requestVerificationOtp(subscriberId: string): Promise<{
    ok: boolean;
    otpDispatchedViaTextBee: boolean;
    smsBatchId: string | null;
    providerStatus: SmsDeliveryStatus;
    maskedPhone: string;
    testVerificationCode?: string;
    message: string;
    error?: string;
  }> {
    const sub = this.subscribers.find((s) => s.id === subscriberId);
    if (!sub) {
      return {
        ok: false,
        otpDispatchedViaTextBee: false,
        smsBatchId: null,
        providerStatus: 'failed',
        maskedPhone: '',
        message: 'Subscriber record not found.',
        error: 'Subscriber record not found.',
      };
    }

    const otp = String(crypto.randomInt(100000, 999999));
    sub.otpHash = hashOtp(otp, sub.id);
    sub.otpExpiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
    sub.otpAttempts = 0;
    sub.updatedAt = new Date().toISOString();
    this.saveState();

    const creds = this.getGatewayCredentials();
    const otpMsg = `Urban Flood Early Warning System: Your phone verification code is ${otp}. Valid for 10 minutes.`;

    if (creds.isConfigured) {
      const sendRes = await this.sendViaTextBeeWithRetry([sub.phoneNumber], otpMsg);
      const now = new Date().toISOString();
      this.logs.unshift({
        id: `sms_${crypto.randomBytes(6).toString('hex')}`,
        subscriberId: sub.id,
        maskedRecipient: sub.maskedPhone,
        locationKey: 'verification',
        locationName: 'Phone Verification (OTP)',
        riskScore: 0,
        riskLevel: 'INFO',
        previousRiskLevel: null,
        condition: 'Subscriber phone verification challenge',
        message: 'Verification OTP message (redacted)',
        smsBatchId: sendRes.smsBatchId,
        providerStatus: sendRes.providerStatus,
        triggerType: 'VERIFICATION_OTP',
        testMode: this.config.testMode,
        attempts: sendRes.attempts,
        errorMessage: sendRes.errorMessage,
        createdAt: now,
        updatedAt: now,
        deliveredAt: null,
      });
      this.saveState();

      if (!sendRes.ok) {
        return {
          ok: false,
          otpDispatchedViaTextBee: false,
          smsBatchId: null,
          providerStatus: 'failed',
          maskedPhone: sub.maskedPhone,
          message: `Failed to send verification SMS via TextBee: ${sendRes.errorMessage}`,
          error: sendRes.errorMessage || 'TextBee gateway error.',
        };
      }

      return {
        ok: true,
        otpDispatchedViaTextBee: true,
        smsBatchId: sendRes.smsBatchId,
        providerStatus: sendRes.providerStatus,
        maskedPhone: sub.maskedPhone,
        message: `Verification code submitted to TextBee for ${sub.maskedPhone} (Batch ID: ${sendRes.smsBatchId || 'pending'}).`,
      };
    }

    // TextBee is not configured: NEVER claim SMS was sent!
    if (this.config.testMode) {
      return {
        ok: true,
        otpDispatchedViaTextBee: false,
        smsBatchId: null,
        providerStatus: 'failed',
        maskedPhone: sub.maskedPhone,
        testVerificationCode: otp,
        message:
          'TextBee API credentials are not configured, so no real SMS was sent. Use the sandbox verification code shown below while in Test Mode.',
      };
    }

    return {
      ok: false,
      otpDispatchedViaTextBee: false,
      smsBatchId: null,
      providerStatus: 'failed',
      maskedPhone: sub.maskedPhone,
      message:
        'TextBee gateway is not configured and Test Mode is disabled. Configure TEXTBEE_API_KEY and TEXTBEE_DEVICE_ID on the server.',
      error: 'TextBee credentials missing.',
    };
  }

  confirmVerificationOtp(
    subscriberId: string,
    code: string,
    firebaseUid?: string
  ): {
    ok: boolean;
    token?: string;
    subscriber?: ReturnType<TextBeeSmsService['sanitizeSubscriberForClient']>;
    error?: string;
  } {
    const sub = this.subscribers.find((s) => s.id === subscriberId);
    if (!sub) return { ok: false, error: 'Subscriber not found.' };
    if (firebaseUid && sub.firebaseUid && sub.firebaseUid !== firebaseUid) {
      return {
        ok: false,
        error: 'This mobile subscriber profile is linked to a different user account.',
      };
    }
    if (!sub.otpHash || !sub.otpExpiresAt) {
      return { ok: false, error: 'No active verification code. Request a new code first.' };
    }
    if (new Date(sub.otpExpiresAt).getTime() < Date.now()) {
      return { ok: false, error: 'Verification code has expired. Please request a new code.' };
    }
    if ((sub.otpAttempts || 0) >= 5) {
      return { ok: false, error: 'Too many failed verification attempts. Request a new code.' };
    }

    const cleanCode = String(code || '').trim();
    const submittedHash = hashOtp(cleanCode, sub.id);
    const matches =
      submittedHash.length === sub.otpHash.length &&
      crypto.timingSafeEqual(Buffer.from(submittedHash), Buffer.from(sub.otpHash));

    if (!matches) {
      sub.otpAttempts = (sub.otpAttempts || 0) + 1;
      this.saveState();
      return { ok: false, error: 'Invalid 6-digit verification code.' };
    }

    const now = new Date().toISOString();
    sub.verified = true;
    sub.verifiedAt = now;
    sub.enabled = sub.consentGiven;
    if (firebaseUid && !sub.firebaseUid) {
      sub.firebaseUid = firebaseUid;
    }
    sub.otpHash = null;
    sub.otpExpiresAt = null;
    sub.otpAttempts = 0;
    sub.updatedAt = now;
    this.saveState();

    return {
      ok: true,
      token: this.createSession('subscriber', sub.id),
      subscriber: this.sanitizeSubscriberForClient(sub),
    };
  }

  updateSubscriberSettings(
    subscriberId: string,
    patch: { enabled?: boolean; name?: string; consentGiven?: boolean }
  ): { ok: boolean; subscriber?: ReturnType<TextBeeSmsService['sanitizeSubscriberForClient']>; error?: string } {
    const sub = this.subscribers.find((s) => s.id === subscriberId);
    if (!sub) return { ok: false, error: 'Subscriber not found.' };

    if (patch.name !== undefined) {
      sub.name = String(patch.name).trim().slice(0, 60) || sub.name;
    }
    if (patch.consentGiven !== undefined) {
      sub.consentGiven = Boolean(patch.consentGiven);
      if (sub.consentGiven && !sub.consentTimestamp) {
        sub.consentTimestamp = new Date().toISOString();
      }
      if (!sub.consentGiven) {
        sub.enabled = false;
      }
    }
    if (patch.enabled !== undefined) {
      if (patch.enabled && !sub.consentGiven) {
        return { ok: false, error: 'Explicit SMS consent must be accepted before enabling alerts.' };
      }
      if (patch.enabled && !sub.verified) {
        return { ok: false, error: 'Please verify your mobile number before enabling SMS alerts.' };
      }
      sub.enabled = Boolean(patch.enabled);
    }

    sub.updatedAt = new Date().toISOString();
    this.saveState();
    return { ok: true, subscriber: this.sanitizeSubscriberForClient(sub) };
  }

  addLocationSubscription(
    subscriberId: string,
    input: {
      type: SmsSubscriptionType;
      locationName: string;
      stationId?: number;
      userLocationId?: number;
      latitude?: number;
      longitude?: number;
      radiusKm?: number;
    }
  ): { ok: boolean; subscription?: SmsLocationSubscription; subscriber?: ReturnType<TextBeeSmsService['sanitizeSubscriberForClient']>; error?: string } {
    const sub = this.subscribers.find((s) => s.id === subscriberId);
    if (!sub) return { ok: false, error: 'Subscriber not found.' };

    let locationKey = '';
    if (input.type === 'station' && input.stationId) {
      locationKey = `station:${input.stationId}`;
    } else if (input.type === 'user_location' && input.userLocationId) {
      locationKey = `userloc:${input.userLocationId}`;
    } else if (
      input.type === 'gps_sector' &&
      input.latitude !== undefined &&
      input.longitude !== undefined
    ) {
      const lat = Number(input.latitude);
      const lon = Number(input.longitude);
      if (Number.isNaN(lat) || Number.isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return { ok: false, error: 'Invalid latitude or longitude coordinates.' };
      }
      locationKey = `gps:${lat.toFixed(3)},${lon.toFixed(3)}`;
    } else {
      return { ok: false, error: 'Invalid subscription location target.' };
    }

    const existing = sub.subscriptions.find((s) => s.locationKey === locationKey);
    if (existing) {
      return { ok: true, subscription: existing, subscriber: this.sanitizeSubscriberForClient(sub) };
    }

    const created: SmsLocationSubscription = {
      id: `subloc_${crypto.randomBytes(4).toString('hex')}`,
      type: input.type,
      locationKey,
      locationName: String(input.locationName || 'Monitored Location').trim().slice(0, 80),
      stationId: input.stationId,
      userLocationId: input.userLocationId,
      latitude: input.latitude !== undefined ? Number(input.latitude) : undefined,
      longitude: input.longitude !== undefined ? Number(input.longitude) : undefined,
      radiusKm: input.radiusKm ? Math.max(1, Math.min(25, Number(input.radiusKm))) : 5,
      createdAt: new Date().toISOString(),
    };

    sub.subscriptions.push(created);
    sub.updatedAt = new Date().toISOString();
    this.saveState();
    return {
      ok: true,
      subscription: created,
      subscriber: this.sanitizeSubscriberForClient(sub),
    };
  }

  removeLocationSubscription(
    subscriberId: string,
    subscriptionId: string
  ): { ok: boolean; subscriber?: ReturnType<TextBeeSmsService['sanitizeSubscriberForClient']>; error?: string } {
    const sub = this.subscribers.find((s) => s.id === subscriberId);
    if (!sub) return { ok: false, error: 'Subscriber not found.' };

    const before = sub.subscriptions.length;
    sub.subscriptions = sub.subscriptions.filter(
      (item) => item.id !== subscriptionId && item.locationKey !== subscriptionId
    );
    if (sub.subscriptions.length === before) {
      return { ok: false, error: 'Subscription not found.' };
    }
    sub.updatedAt = new Date().toISOString();
    this.saveState();
    return { ok: true, subscriber: this.sanitizeSubscriberForClient(sub) };
  }

  // ---------------------------------------------------------------------------
  // Subscription Matching, Cooldown, Escalation, Rate Limit & Dispatch
  // ---------------------------------------------------------------------------
  private matchesLocationSubscription(
    sub: SmsSubscriber,
    target: {
      locationKey: string;
      stationId?: number;
      userLocationId?: number;
      latitude?: number;
      longitude?: number;
    }
  ): boolean {
    for (const s of sub.subscriptions) {
      if (s.locationKey === target.locationKey) return true;
      if (target.stationId && s.type === 'station' && s.stationId === target.stationId) {
        return true;
      }
      if (
        target.userLocationId &&
        s.type === 'user_location' &&
        s.userLocationId === target.userLocationId
      ) {
        return true;
      }
      if (
        target.latitude !== undefined &&
        target.longitude !== undefined &&
        s.latitude !== undefined &&
        s.longitude !== undefined
      ) {
        const radius = s.radiusKm ?? 5;
        if (haversineKm(target.latitude, target.longitude, s.latitude, s.longitude) <= radius) {
          return true;
        }
      }
    }
    return false;
  }

  private isSubscriberRateLimited(subscriberId: string): boolean {
    const oneHourAgo = Date.now() - 3600_000;
    const recentCount = this.logs.filter(
      (l) =>
        l.subscriberId === subscriberId &&
        l.triggerType !== 'VERIFICATION_OTP' &&
        l.providerStatus !== 'failed' &&
        new Date(l.createdAt).getTime() >= oneHourAgo
    ).length;
    return recentCount >= this.config.rateLimitPerHour;
  }

  private checkDuplicateOrCooldown(params: {
    subscriberId: string;
    locationKey: string;
    riskLevel: string;
    previousRiskLevel: string | null;
    payloadHash: string;
  }): { allowed: boolean; reason?: string } {
    const key = `${params.subscriberId}::${params.locationKey}`;
    const prev = this.cooldowns[key];
    if (!prev) return { allowed: true };

    // Risk escalation exception: e.g., HIGH -> CRITICAL always sends emergency alert
    if (prev.lastRiskLevel !== 'CRITICAL' && params.riskLevel === 'CRITICAL') {
      return { allowed: true };
    }
    if (
      params.previousRiskLevel &&
      params.previousRiskLevel !== 'CRITICAL' &&
      params.riskLevel === 'CRITICAL'
    ) {
      return { allowed: true };
    }

    const elapsedMs = Date.now() - new Date(prev.lastSentAt).getTime();
    const cooldownMs = this.config.cooldownMinutes * 60_000;
    if (elapsedMs < cooldownMs) {
      const waitMins = Math.ceil((cooldownMs - elapsedMs) / 60_000);
      return {
        allowed: false,
        reason: `Cooldown active (${waitMins}m remaining for this location).`,
      };
    }

    if (prev.lastPayloadHash === params.payloadHash && elapsedMs < cooldownMs * 2) {
      return { allowed: false, reason: 'Duplicate alert payload suppressed.' };
    }

    return { allowed: true };
  }

  // ---------------------------------------------------------------------------
  // Smart Emergency Flood Alert Approval System (Mandatory Explicit Permission)
  // ---------------------------------------------------------------------------
  private findPreviewSubscriberForLocation(
    target: {
      locationKey: string;
      stationId?: number;
      userLocationId?: number;
      latitude?: number;
      longitude?: number;
    },
    preferredSubscriberId?: string
  ): SmsSubscriber | null {
    if (preferredSubscriberId) {
      const own = this.subscribers.find((s) => s.id === preferredSubscriberId);
      if (own) return own;
    }

    // Prefer verified + enabled subscriber subscribed specifically to this location
    const matched = this.subscribers.find(
      (sub) =>
        sub.verified &&
        sub.enabled &&
        sub.consentGiven &&
        this.matchesLocationSubscription(sub, target)
    );
    if (matched) return matched;

    // Fallback to any verified & enabled subscriber
    const verifiedEnabled = this.subscribers.find(
      (sub) => sub.verified && sub.enabled && sub.consentGiven
    );
    if (verifiedEnabled) return verifiedEnabled;

    return this.subscribers.find((sub) => sub.verified || sub.consentGiven) || null;
  }

  createOrUpdateCriticalAlertApproval(params: {
    locationKey: string;
    locationName: string;
    stationId?: number;
    userLocationId?: number;
    latitude?: number;
    longitude?: number;
    riskScore: number;
    riskLevel: string;
    condition: string;
    timestampIso?: string;
    isSimulated: boolean;
    triggerType?: 'AUTOMATIC_CRITICAL' | 'LIVE_GPS_CRITICAL' | 'SIMULATED_TEST';
  }): {
    created: boolean;
    deduplicated: boolean;
    alert: EmergencyAlertApprovalRecord | null;
    notes: string[];
  } {
    const previousRiskLevel = this.previousRiskLevelByLocation[params.locationKey] || null;
    this.previousRiskLevelByLocation[params.locationKey] = params.riskLevel;

    if (params.riskLevel !== 'CRITICAL') {
      this.saveState();
      return {
        created: false,
        deduplicated: false,
        alert: null,
        notes: [`Risk level is ${params.riskLevel}; emergency alert approval requests trigger only at CRITICAL.`],
      };
    }

    const nowIso = params.timestampIso || new Date().toISOString();
    const roundedScore = Math.round(Number(params.riskScore || 0) * 10) / 10;
    const dedupWindowMs = (this.config.alertDedupMinutes || 30) * 60_000;
    const isEscalation = previousRiskLevel !== null && previousRiskLevel !== 'CRITICAL';

    // Deduplicate against active pending approval for this exact location
    const existingPending = this.emergencyAlerts.find(
      (a) => a.locationKey === params.locationKey && a.approvalStatus === 'pending_approval'
    );

    if (existingPending) {
      existingPending.riskScore = roundedScore;
      existingPending.condition = params.condition;
      existingPending.updatedAt = nowIso;
      if (params.latitude !== undefined) existingPending.latitude = params.latitude;
      if (params.longitude !== undefined) existingPending.longitude = params.longitude;
      this.saveState();
      return {
        created: false,
        deduplicated: true,
        alert: existingPending,
        notes: [`Updated active pending approval alert for ${params.locationName} (deduplicated).`],
      };
    }

    // Deduplicate recent ongoing CRITICAL alerts for this same location within configured window
    if (!isEscalation) {
      const recentSameLocation = this.emergencyAlerts.find(
        (a) =>
          a.locationKey === params.locationKey &&
          Date.now() - new Date(a.detectedAt).getTime() < dedupWindowMs
      );
      if (recentSameLocation) {
        recentSameLocation.updatedAt = nowIso;
        recentSameLocation.riskScore = Math.max(recentSameLocation.riskScore, roundedScore);
        this.saveState();
        return {
          created: false,
          deduplicated: true,
          alert: recentSameLocation,
          notes: [
            `Ongoing CRITICAL event at ${params.locationName} deduplicated within ${this.config.alertDedupMinutes}m window.`,
          ],
        };
      }
    }

    const previewSub = this.findPreviewSubscriberForLocation(params);
    const alertId = `emg_${crypto.randomBytes(6).toString('hex')}`;
    const dedupKey = crypto
      .createHash('sha256')
      .update(`${params.locationKey}:${nowIso.slice(0, 13)}`)
      .digest('hex')
      .slice(0, 16);

    const record: EmergencyAlertApprovalRecord = {
      id: alertId,
      dedupKey,
      locationKey: params.locationKey,
      locationName: params.locationName,
      stationId: params.stationId,
      userLocationId: params.userLocationId,
      latitude: params.latitude,
      longitude: params.longitude,
      riskScore: roundedScore,
      riskLevel: 'CRITICAL',
      previousRiskLevel,
      condition: params.condition,
      source:
        params.triggerType ||
        (params.isSimulated ? 'SIMULATED_TEST' : 'AUTOMATIC_CRITICAL'),
      isSimulated: params.isSimulated,
      detectedAt: nowIso,
      updatedAt: nowIso,
      approvalStatus: 'pending_approval',
      approvedAt: null,
      approvedBySubscriberId: null,
      approvedByActor: null,
      dismissedAt: null,
      dismissedByActor: null,
      idempotencyKey: null,
      smsLogId: null,
      smsBatchId: null,
      smsStatus: 'not_sent',
      maskedRecipient: previewSub ? previewSub.maskedPhone : null,
      targetSubscriberId: previewSub ? previewSub.id : null,
      attempts: 0,
      errorMessage: null,
      actionsHistory: [
        {
          action: 'CRITICAL_DETECTED',
          actor: 'Flood Risk Engine',
          timestamp: nowIso,
          note: `CRITICAL condition (${roundedScore}/100) queued for explicit SMS approval (auto-SMS blocked by policy).`,
        },
      ],
    };

    this.emergencyAlerts.unshift(record);
    if (this.emergencyAlerts.length > 300) {
      this.emergencyAlerts = this.emergencyAlerts.slice(0, 300);
    }
    this.saveState();

    return {
      created: true,
      deduplicated: false,
      alert: record,
      notes: [
        `Emergency alert approval request created for ${params.locationName}. Waiting for explicit user approval before sending SMS.`,
      ],
    };
  }

  /**
   * Preserved method signature for backward compatibility; now enforces the mandatory
   * explicit-permission workflow and creates an approval request instead of auto-sending SMS.
   */
  async evaluateAndDispatchCriticalAlert(params: {
    locationKey: string;
    locationName: string;
    stationId?: number;
    userLocationId?: number;
    latitude?: number;
    longitude?: number;
    riskScore: number;
    riskLevel: string;
    condition: string;
    timestampIso?: string;
    isSimulated: boolean;
    triggerType?: 'AUTOMATIC_CRITICAL' | 'LIVE_GPS_CRITICAL' | 'SIMULATED_TEST';
  }): Promise<{
    evaluated: boolean;
    dispatchedCount: number;
    suppressedCount: number;
    failedCount: number;
    logs: SmsNotificationLog[];
    notes: string[];
    approvalAlert: EmergencyAlertApprovalRecord | null;
    created: boolean;
    deduplicated: boolean;
  }> {
    const res = this.createOrUpdateCriticalAlertApproval(params);
    return {
      evaluated: true,
      dispatchedCount: 0,
      suppressedCount: 0,
      failedCount: 0,
      logs: [],
      notes: res.notes,
      approvalAlert: res.alert,
      created: res.created,
      deduplicated: res.deduplicated,
    };
  }

  getEmergencyAlertsState(options: {
    isAdmin: boolean;
    subscriberId?: string;
    firebaseUid?: string;
    filter?: string;
  }) {
    const changed = this.syncEmergencyAlertsFromLogs();
    if (changed) this.saveState();

    const activeSubscriber = options.subscriberId
      ? this.subscribers.find((s) => s.id === options.subscriberId) || null
      : options.firebaseUid
      ? this.subscribers.find((s) => s.firebaseUid === options.firebaseUid) || null
      : null;

    const decorateAlert = (item: EmergencyAlertApprovalRecord) => {
      const targetSub = activeSubscriber
        ? activeSubscriber
        : options.isAdmin
        ? this.findPreviewSubscriberForLocation({
            locationKey: item.locationKey,
            stationId: item.stationId,
            userLocationId: item.userLocationId,
            latitude: item.latitude,
            longitude: item.longitude,
          })
        : null;

      const isOwnApprovedRecipient =
        Boolean(activeSubscriber) &&
        item.approvedBySubscriberId === activeSubscriber?.id;

      const resolvedMaskedRecipient =
        options.isAdmin || isOwnApprovedRecipient
          ? item.approvalStatus === 'approved' && item.maskedRecipient
            ? item.maskedRecipient
            : targetSub
            ? targetSub.maskedPhone
            : item.maskedRecipient || null
          : activeSubscriber
          ? activeSubscriber.maskedPhone
          : null;

      return {
        id: item.id,
        locationKey: item.locationKey,
        locationName: item.locationName,
        stationId: item.stationId,
        latitude: item.latitude,
        longitude: item.longitude,
        riskScore: item.riskScore,
        riskLevel: item.riskLevel,
        previousRiskLevel: item.previousRiskLevel,
        condition: item.condition,
        source: item.source,
        isSimulated: item.isSimulated,
        detectedAt: item.detectedAt,
        updatedAt: item.updatedAt,
        approvalStatus: item.approvalStatus,
        approvedAt: item.approvedAt,
        approvedByActor: item.approvedByActor,
        dismissedAt: item.dismissedAt,
        dismissedByActor: item.dismissedByActor,
        smsLogId: item.smsLogId,
        smsBatchId: item.smsBatchId,
        smsStatus: item.smsStatus,
        maskedRecipient: resolvedMaskedRecipient,
        attempts: item.attempts,
        errorMessage: item.errorMessage,
        actionsHistory: item.actionsHistory,
      };
    };

    const allDecorated = this.emergencyAlerts.map(decorateAlert);
    const pendingAlerts = options.isAdmin
      ? allDecorated.filter((a) => a.approvalStatus === 'pending_approval')
      : [];

    const userVisibleBase = options.isAdmin
      ? allDecorated
      : allDecorated.filter(
          (a) =>
            a.approvalStatus === 'approved' ||
            (Boolean(activeSubscriber) && a.maskedRecipient === activeSubscriber?.maskedPhone)
        );

    const filterKey = String(options.filter || 'all').toLowerCase();
    let filteredHistory = userVisibleBase;
    if (filterKey === 'pending' || filterKey === 'pending_approval') {
      filteredHistory = options.isAdmin
        ? userVisibleBase.filter((a) => a.approvalStatus === 'pending_approval')
        : [];
    } else if (filterKey === 'sent' || filterKey === 'sms_sent') {
      filteredHistory = userVisibleBase.filter(
        (a) =>
          a.approvalStatus === 'approved' &&
          a.smsStatus !== 'failed' &&
          a.smsStatus !== 'not_sent'
      );
    } else if (filterKey === 'dismissed') {
      filteredHistory = options.isAdmin
        ? userVisibleBase.filter((a) => a.approvalStatus === 'dismissed')
        : [];
    } else if (filterKey === 'failed') {
      filteredHistory = userVisibleBase.filter((a) => a.smsStatus === 'failed');
    }

    const fallbackRecipientSub = options.isAdmin
      ? activeSubscriber ||
        this.subscribers.find((s) => s.verified && s.enabled && s.consentGiven) ||
        null
      : activeSubscriber;

    return {
      pendingCount: pendingAlerts.length,
      pendingAlerts,
      history: filteredHistory.slice(0, 100),
      counts: {
        total: userVisibleBase.length,
        pending: pendingAlerts.length,
        sent: userVisibleBase.filter(
          (a) =>
            a.approvalStatus === 'approved' &&
            a.smsStatus !== 'failed' &&
            a.smsStatus !== 'not_sent'
        ).length,
        dismissed: options.isAdmin
          ? userVisibleBase.filter((a) => a.approvalStatus === 'dismissed').length
          : 0,
        failed: userVisibleBase.filter((a) => a.smsStatus === 'failed').length,
      },
      authContext: {
        isAuthenticated: Boolean(options.isAdmin || activeSubscriber),
        role: options.isAdmin ? 'admin' : activeSubscriber ? 'subscriber' : null,
        subscriber: activeSubscriber ? this.sanitizeSubscriberForClient(activeSubscriber) : null,
        eligibleSubscriberAvailable: Boolean(
          fallbackRecipientSub &&
            fallbackRecipientSub.verified &&
            fallbackRecipientSub.enabled &&
            fallbackRecipientSub.consentGiven
        ),
        maskedDefaultRecipient: fallbackRecipientSub ? fallbackRecipientSub.maskedPhone : null,
      },
      dedupWindowMinutes: this.config.alertDedupMinutes,
    };
  }

  private resolveTargetSubscriberForApproval(
    session: SessionEntry,
    alert: EmergencyAlertApprovalRecord,
    requestedSubscriberId?: string
  ): { ok: boolean; subscriber?: SmsSubscriber; error?: string; statusCode?: number } {
    if (session.role === 'subscriber') {
      if (!session.subscriberId) {
        return { ok: false, statusCode: 403, error: 'Subscriber session is missing subscriber identity.' };
      }
      const sub = this.subscribers.find((s) => s.id === session.subscriberId);
      if (!sub) {
        return { ok: false, statusCode: 404, error: 'Registered subscriber profile not found.' };
      }
      if (!sub.consentGiven) {
        return { ok: false, statusCode: 403, error: 'Explicit SMS consent is required before sending emergency SMS.' };
      }
      if (!sub.verified) {
        return { ok: false, statusCode: 403, error: 'Please verify your mobile phone number via OTP before sending emergency SMS.' };
      }
      if (!sub.enabled) {
        return { ok: false, statusCode: 403, error: 'SMS alerts are currently disabled on your profile. Enable SMS notifications in SMS Alert Settings first.' };
      }
      return { ok: true, subscriber: sub };
    }

    // Operator admin path
    let sub: SmsSubscriber | undefined;
    if (requestedSubscriberId) {
      sub = this.subscribers.find((s) => s.id === requestedSubscriberId);
    } else if (alert.targetSubscriberId) {
      const candidate = this.subscribers.find((s) => s.id === alert.targetSubscriberId);
      if (candidate && candidate.verified && candidate.enabled && candidate.consentGiven) {
        sub = candidate;
      }
    }

    if (!sub) {
      if (alert.isSimulated && this.config.testMode && this.config.allowlistedTestPhone) {
        sub = this.subscribers.find(
          (s) =>
            s.phoneNumber === this.config.allowlistedTestPhone &&
            s.verified &&
            s.enabled &&
            s.consentGiven
        );
      }
      if (!sub) {
        sub =
          this.findPreviewSubscriberForLocation({
            locationKey: alert.locationKey,
            stationId: alert.stationId,
            userLocationId: alert.userLocationId,
            latitude: alert.latitude,
            longitude: alert.longitude,
          }) || undefined;
      }
    }

    if (!sub) {
      return {
        ok: false,
        statusCode: 400,
        error: 'No registered mobile subscriber found. Register and verify a mobile phone number in SMS Alert Settings first.',
      };
    }
    if (!sub.consentGiven || !sub.verified || !sub.enabled) {
      return {
        ok: false,
        statusCode: 403,
        error: `Target recipient (${sub.maskedPhone}) must have explicit consent, OTP verification, and SMS alerts enabled.`,
      };
    }
    return { ok: true, subscriber: sub };
  }

  async approveAndSendEmergencyAlert(input: {
    alertId: string;
    session: SessionEntry;
    subscriberId?: string;
    idempotencyKey?: string;
  }): Promise<{
    ok: boolean;
    statusCode?: number;
    alreadyApproved?: boolean;
    idempotentReplay?: boolean;
    alert?: EmergencyAlertApprovalRecord;
    log?: SmsNotificationLog;
    error?: string;
  }> {
    const alert = this.emergencyAlerts.find((a) => a.id === input.alertId);
    if (!alert) {
      return { ok: false, statusCode: 404, error: 'Emergency alert request not found.' };
    }

    if (input.idempotencyKey) {
      const existingAlertForKey = this.idempotencyResults.get(
        `${alert.id}:${input.idempotencyKey}`
      );
      if (existingAlertForKey) {
        const linkedLog = alert.smsLogId
          ? this.logs.find((l) => l.id === alert.smsLogId)
          : undefined;
        return {
          ok: true,
          idempotentReplay: true,
          alreadyApproved: true,
          alert,
          log: linkedLog,
        };
      }
    }

    if (this.inFlightApprovals.has(alert.id)) {
      return {
        ok: false,
        statusCode: 409,
        error: 'An emergency SMS approval dispatch for this alert is already in progress.',
      };
    }

    // Prevent duplicate sends if already approved and not failed
    if (alert.approvalStatus === 'approved' && alert.smsStatus !== 'failed') {
      const linkedLog = alert.smsLogId
        ? this.logs.find((l) => l.id === alert.smsLogId)
        : undefined;
      return {
        ok: true,
        alreadyApproved: true,
        alert,
        log: linkedLog,
      };
    }

    const subCheck = this.resolveTargetSubscriberForApproval(
      input.session,
      alert,
      input.subscriberId
    );
    if (!subCheck.ok || !subCheck.subscriber) {
      return {
        ok: false,
        statusCode: subCheck.statusCode || 403,
        error: subCheck.error || 'No verified SMS recipient available.',
      };
    }

    const sub = subCheck.subscriber;
    this.inFlightApprovals.add(alert.id);

    try {
      const message = buildCriticalFloodAlertMessage({
        locationName: alert.locationName,
        riskScore: alert.riskScore,
        condition: alert.condition,
        timestampIso: alert.detectedAt,
      });

      const sendRes = await this.sendViaTextBeeWithRetry([sub.phoneNumber], message);
      const now = new Date().toISOString();

      const logEntry: SmsNotificationLog = {
        id: `sms_${crypto.randomBytes(6).toString('hex')}`,
        subscriberId: sub.id,
        maskedRecipient: sub.maskedPhone,
        locationKey: alert.locationKey,
        locationName: alert.locationName,
        riskScore: alert.riskScore,
        riskLevel: alert.riskLevel,
        previousRiskLevel: alert.previousRiskLevel,
        condition: alert.condition,
        message,
        smsBatchId: sendRes.smsBatchId,
        providerStatus: sendRes.providerStatus,
        triggerType: alert.source,
        testMode: alert.isSimulated || this.config.testMode,
        attempts: sendRes.attempts,
        errorMessage: sendRes.errorMessage,
        createdAt: now,
        updatedAt: now,
        deliveredAt: null,
      };

      this.logs.unshift(logEntry);
      if (this.logs.length > 500) {
        this.logs = this.logs.slice(0, 500);
      }

      const actorLabel =
        input.session.role === 'admin'
          ? 'Operator Admin'
          : `Subscriber (${sub.maskedPhone})`;

      alert.approvalStatus = 'approved';
      alert.approvedAt = now;
      alert.approvedBySubscriberId = sub.id;
      alert.approvedByActor = actorLabel;
      alert.idempotencyKey = input.idempotencyKey || alert.idempotencyKey;
      alert.smsLogId = logEntry.id;
      alert.smsBatchId = sendRes.smsBatchId;
      alert.smsStatus = sendRes.ok ? sendRes.providerStatus : 'failed';
      alert.maskedRecipient = sub.maskedPhone;
      alert.targetSubscriberId = sub.id;
      alert.attempts += 1;
      alert.errorMessage = sendRes.errorMessage;
      alert.updatedAt = now;
      alert.actionsHistory.unshift({
        action: sendRes.ok ? 'APPROVED_AND_SMS_SUBMITTED' : 'APPROVED_SMS_FAILED',
        actor: actorLabel,
        timestamp: now,
        note: sendRes.ok
          ? `Submitted via TextBee (Batch: ${sendRes.smsBatchId || 'pending'}, Status: ${sendRes.providerStatus}).`
          : `TextBee send failed: ${sendRes.errorMessage}`,
      });

      if (input.idempotencyKey) {
        this.idempotencyResults.set(`${alert.id}:${input.idempotencyKey}`, logEntry.id);
      }

      this.saveState();

      if (!sendRes.ok) {
        return {
          ok: false,
          statusCode: 502,
          alert,
          log: logEntry,
          error: sendRes.errorMessage || 'Failed to send emergency SMS via TextBee.',
        };
      }

      return {
        ok: true,
        alert,
        log: logEntry,
      };
    } finally {
      this.inFlightApprovals.delete(alert.id);
    }
  }

  async retryEmergencyAlertSms(input: {
    alertId: string;
    session: SessionEntry;
    subscriberId?: string;
  }) {
    const alert = this.emergencyAlerts.find((a) => a.id === input.alertId);
    if (!alert) {
      return { ok: false, statusCode: 404, error: 'Emergency alert request not found.' };
    }
    if (alert.smsStatus !== 'failed') {
      return {
        ok: false,
        statusCode: 400,
        error: `Retry is only available for failed SMS sends (current status: ${alert.smsStatus}).`,
      };
    }

    return this.approveAndSendEmergencyAlert({
      alertId: input.alertId,
      session: input.session,
      subscriberId: input.subscriberId || alert.targetSubscriberId || undefined,
      idempotencyKey: `retry_${alert.attempts + 1}_${Date.now()}`,
    });
  }

  dismissEmergencyAlert(input: {
    alertId: string;
    session?: SessionEntry | null;
  }): {
    ok: boolean;
    statusCode?: number;
    alert?: EmergencyAlertApprovalRecord;
    error?: string;
  } {
    const alert = this.emergencyAlerts.find((a) => a.id === input.alertId);
    if (!alert) {
      return { ok: false, statusCode: 404, error: 'Emergency alert request not found.' };
    }

    if (alert.approvalStatus === 'approved' && alert.smsStatus !== 'failed') {
      return {
        ok: false,
        statusCode: 400,
        error: 'Cannot dismiss an emergency alert that has already been approved and sent.',
      };
    }

    const now = new Date().toISOString();
    const sub =
      input.session?.role === 'subscriber' && input.session.subscriberId
        ? this.subscribers.find((s) => s.id === input.session?.subscriberId)
        : null;
    const actor =
      input.session?.role === 'admin'
        ? 'Operator Admin'
        : sub
        ? `Subscriber (${sub.maskedPhone})`
        : 'Dashboard User';

    alert.approvalStatus = 'dismissed';
    alert.dismissedAt = now;
    alert.dismissedByActor = actor;
    alert.smsStatus = alert.smsStatus === 'failed' ? 'failed' : 'not_sent';
    alert.updatedAt = now;
    alert.actionsHistory.unshift({
      action: 'DISMISSED',
      actor,
      timestamp: now,
      note: 'User dismissed critical alert approval request. Zero SMS sent.',
    });

    this.saveState();
    return { ok: true, alert };
  }

  async sendManualTestSms(input: {
    countryCode?: string;
    phoneNumber: string;
    locationName?: string;
    riskScore?: number;
    condition?: string;
  }): Promise<{ ok: boolean; log?: SmsNotificationLog; error?: string }> {
    const check = normalizeAndValidatePhone(input.countryCode || '+91', input.phoneNumber);
    if (!check.valid || !check.e164) {
      return { ok: false, error: check.error || 'Invalid mobile phone number.' };
    }

    if (
      this.config.allowlistedTestPhone &&
      check.e164 !== this.config.allowlistedTestPhone
    ) {
      return {
        ok: false,
        error: `Test SMS restricted to allowlisted test number (${maskPhoneNumber(this.config.allowlistedTestPhone)}). Update allowlist in Test Mode Settings or clear it to test another verified number.`,
      };
    }

    const message = buildCriticalFloodAlertMessage({
      locationName: input.locationName || 'Central Railway Underpass (TEST)',
      riskScore: input.riskScore ?? 92,
      condition: input.condition || 'Test verification alert via TextBee Android Gateway',
    });

    const sendRes = await this.sendViaTextBeeWithRetry([check.e164], message);
    const now = new Date().toISOString();
    const masked = maskPhoneNumber(check.e164);

    const logEntry: SmsNotificationLog = {
      id: `sms_${crypto.randomBytes(6).toString('hex')}`,
      subscriberId: 'admin_test',
      maskedRecipient: masked,
      locationKey: 'manual_test',
      locationName: input.locationName || 'Central Railway Underpass (TEST)',
      riskScore: input.riskScore ?? 92,
      riskLevel: 'CRITICAL',
      previousRiskLevel: 'HIGH',
      condition: input.condition || 'Manual Gateway Test SMS',
      message,
      smsBatchId: sendRes.smsBatchId,
      providerStatus: sendRes.providerStatus,
      triggerType: 'TEST_SMS',
      testMode: true,
      attempts: sendRes.attempts,
      errorMessage: sendRes.errorMessage,
      createdAt: now,
      updatedAt: now,
      deliveredAt: null,
    };

    this.logs.unshift(logEntry);
    this.saveState();

    if (!sendRes.ok) {
      return {
        ok: false,
        log: logEntry,
        error: sendRes.errorMessage || 'Failed to send test SMS via TextBee.',
      };
    }

    return { ok: true, log: logEntry };
  }

  async sendSubscriberSelfTestSms(subscriberId: string, locationName?: string) {
    const sub = this.subscribers.find((s) => s.id === subscriberId);
    if (!sub) {
      return { ok: false, error: 'Subscriber record not found.' };
    }
    if (!sub.verified || !sub.consentGiven) {
      return {
        ok: false,
        error: 'Verify your phone number and accept SMS consent before sending a test SMS.',
      };
    }

    const message = buildCriticalFloodAlertMessage({
      locationName: locationName || 'Subscriber Verification Test',
      riskScore: 90,
      condition: 'Subscriber test alert confirmation via TextBee',
    });

    const sendRes = await this.sendViaTextBeeWithRetry([sub.phoneNumber], message);
    const now = new Date().toISOString();

    const logEntry: SmsNotificationLog = {
      id: `sms_${crypto.randomBytes(6).toString('hex')}`,
      subscriberId: sub.id,
      maskedRecipient: sub.maskedPhone,
      locationKey: 'subscriber_test',
      locationName: locationName || 'Subscriber Verification Test',
      riskScore: 90,
      riskLevel: 'CRITICAL',
      previousRiskLevel: 'HIGH',
      condition: 'Subscriber test alert confirmation via TextBee',
      message,
      smsBatchId: sendRes.smsBatchId,
      providerStatus: sendRes.providerStatus,
      triggerType: 'TEST_SMS',
      testMode: true,
      attempts: sendRes.attempts,
      errorMessage: sendRes.errorMessage,
      createdAt: now,
      updatedAt: now,
      deliveredAt: null,
    };

    this.logs.unshift(logEntry);
    this.saveState();

    if (!sendRes.ok) {
      return {
        ok: false,
        log: logEntry,
        error: sendRes.errorMessage || 'Failed to send test SMS via TextBee.',
      };
    }
    return { ok: true, log: logEntry };
  }

  getDashboardData(options: {
    isAdmin: boolean;
    subscriberId?: string;
    firebaseUid?: string;
  }) {
    const creds = this.getGatewayCredentials();
    const resolvedSubId =
      options.subscriberId ||
      (options.firebaseUid
        ? this.subscribers.find((s) => s.firebaseUid === options.firebaseUid)?.id
        : undefined);

    const scopedLogs = options.isAdmin
      ? this.logs
      : resolvedSubId
      ? this.logs.filter((l) => l.subscriberId === resolvedSubId)
      : [];

    // Aggregate counters scoped to the authenticated user (or all for operator admin)
    const countSource = options.isAdmin ? this.logs : scopedLogs;
    const alertLogs = countSource.filter((l) => l.triggerType !== 'VERIFICATION_OTP');

    const totalSubmitted = alertLogs.length;
    const deliveredCount = alertLogs.filter((l) => l.providerStatus === 'delivered').length;
    const failedCount = alertLogs.filter((l) => l.providerStatus === 'failed').length;
    const pendingCount = alertLogs.filter(
      (l) =>
        l.providerStatus === 'pending' ||
        l.providerStatus === 'dispatched' ||
        l.providerStatus === 'sent'
    ).length;

    return {
      gateway: {
        provider: 'TextBee Android SMS Gateway',
        baseUrl: creds.baseUrl,
        isConfigured: creds.isConfigured,
        hasApiKey: creds.hasApiKey,
        hasDeviceId: creds.hasDeviceId,
      },
      config: this.getConfig(),
      stats: {
        totalSubmitted,
        delivered: deliveredCount,
        failed: failedCount,
        pending: pendingCount,
        registeredSubscribers: options.isAdmin ? this.subscribers.length : undefined,
        verifiedSubscribers: options.isAdmin
          ? this.subscribers.filter((s) => s.verified && s.enabled).length
          : undefined,
      },
      recentHistory: scopedLogs.slice(0, 50),
    };
  }

  /**
   * ADMIN-ONLY: Returns masked subscriber registry for review (never raw E.164 phone numbers).
   */
  getSubscribersSummaryForAdmin() {
    return this.subscribers.map((s) => ({
      id: s.id,
      firebaseUid: s.firebaseUid || null,
      name: s.name,
      countryCode: s.countryCode,
      maskedPhone: s.maskedPhone,
      consentGiven: s.consentGiven,
      verified: s.verified,
      enabled: s.enabled,
      subscriptionsCount: s.subscriptions.length,
      subscriptions: s.subscriptions,
      updatedAt: s.updatedAt,
    }));
  }

  /**
   * ADMIN-ONLY: Compose and broadcast an explicit-confirmation emergency SMS alert
   * across matching or all verified, enabled, consenting subscribers via TextBee.
   */
  async composeAndBroadcastEmergencyAlert(input: {
    locationName: string;
    locationKey?: string;
    stationId?: number;
    latitude?: number;
    longitude?: number;
    riskScore?: number;
    riskLevel?: string;
    condition?: string;
    customMessage: string;
    recipientScope?: 'all_verified' | 'location_matched' | 'selected';
    targetSubscriberIds?: string[];
    confirmed: boolean;
    actorName: string;
    idempotencyKey?: string;
  }): Promise<{
    ok: boolean;
    statusCode?: number;
    error?: string;
    alert?: EmergencyAlertApprovalRecord;
    dispatchedCount?: number;
    failedCount?: number;
    recipientCount?: number;
    logs?: SmsNotificationLog[];
  }> {
    if (!input.confirmed) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Explicit administrator confirmation (confirmed: true) is required before sending emergency SMS.',
      };
    }

    const cleanLocation = String(input.locationName || '').trim().slice(0, 120);
    const cleanMessage = String(input.customMessage || '').trim().slice(0, 480);
    if (!cleanLocation || !cleanMessage) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Affected location name and emergency alert message are required.',
      };
    }

    const locationKey =
      input.locationKey ||
      (input.stationId ? `station:${input.stationId}` : `broadcast:${cleanLocation.toLowerCase().replace(/\s+/g, '_')}`);

    // Prevent accidental duplicate identical broadcasts within 2 minutes
    const broadcastFingerprint = crypto
      .createHash('sha256')
      .update(`${locationKey}::${cleanMessage}`)
      .digest('hex')
      .slice(0, 16);

    const recentDup = this.emergencyAlerts.find(
      (a) =>
        a.source === 'ADMIN_BROADCAST' &&
        a.dedupKey === broadcastFingerprint &&
        Date.now() - new Date(a.detectedAt).getTime() < 120_000
    );
    if (recentDup) {
      return {
        ok: false,
        statusCode: 409,
        error: 'Duplicate emergency SMS broadcast prevented: an identical alert for this location was dispatched within the last 2 minutes.',
      };
    }

    const scope = input.recipientScope || 'all_verified';
    const eligibleAll = this.subscribers.filter((s) => s.verified && s.enabled && s.consentGiven);
    let targets: SmsSubscriber[] = eligibleAll;

    if (scope === 'selected' && Array.isArray(input.targetSubscriberIds) && input.targetSubscriberIds.length > 0) {
      const idSet = new Set(input.targetSubscriberIds);
      targets = eligibleAll.filter((s) => idSet.has(s.id));
    } else if (scope === 'location_matched') {
      targets = eligibleAll.filter((s) =>
        this.matchesLocationSubscription(s, {
          locationKey,
          stationId: input.stationId,
          latitude: input.latitude,
          longitude: input.longitude,
        })
      );
      if (targets.length === 0) {
        targets = eligibleAll;
      }
    }

    if (targets.length === 0) {
      return {
        ok: false,
        statusCode: 400,
        error: 'No verified, enabled, consenting SMS subscribers available for dispatch.',
      };
    }

    const cappedTargets = targets.slice(0, this.config.maxRecipientsPerDispatch || 50);
    const dispatchLogs: SmsNotificationLog[] = [];
    const now = new Date().toISOString();
    const roundedScore = Math.round(Number(input.riskScore ?? 90) * 10) / 10;

    for (const sub of cappedTargets) {
      const sendRes = await this.sendViaTextBeeWithRetry([sub.phoneNumber], cleanMessage);
      const entry: SmsNotificationLog = {
        id: `sms_${crypto.randomBytes(6).toString('hex')}`,
        subscriberId: sub.id,
        maskedRecipient: sub.maskedPhone,
        locationKey,
        locationName: cleanLocation,
        riskScore: roundedScore,
        riskLevel: String(input.riskLevel || 'CRITICAL').toUpperCase(),
        previousRiskLevel: null,
        condition: String(input.condition || 'Authorized Administrator Emergency Broadcast').slice(0, 160),
        message: cleanMessage,
        smsBatchId: sendRes.smsBatchId,
        providerStatus: sendRes.providerStatus,
        triggerType: 'ADMIN_BROADCAST',
        testMode: this.config.testMode,
        attempts: sendRes.attempts,
        errorMessage: sendRes.errorMessage,
        createdAt: now,
        updatedAt: now,
        deliveredAt: null,
      };
      this.logs.unshift(entry);
      dispatchLogs.push(entry);
    }

    if (this.logs.length > 500) {
      this.logs = this.logs.slice(0, 500);
    }

    const successLogs = dispatchLogs.filter((l) => l.providerStatus !== 'failed');
    const failedLogs = dispatchLogs.filter((l) => l.providerStatus === 'failed');
    const primaryLog = successLogs[0] || dispatchLogs[0];

    const record: EmergencyAlertApprovalRecord = {
      id: `emg_${crypto.randomBytes(6).toString('hex')}`,
      dedupKey: broadcastFingerprint,
      locationKey,
      locationName: cleanLocation,
      stationId: input.stationId,
      latitude: input.latitude,
      longitude: input.longitude,
      riskScore: roundedScore,
      riskLevel: 'CRITICAL',
      previousRiskLevel: null,
      condition: String(input.condition || cleanMessage).slice(0, 180),
      source: 'ADMIN_BROADCAST',
      isSimulated: false,
      detectedAt: now,
      updatedAt: now,
      approvalStatus: 'approved',
      approvedAt: now,
      approvedBySubscriberId: primaryLog?.subscriberId || null,
      approvedByActor: `Admin: ${input.actorName}`,
      dismissedAt: null,
      dismissedByActor: null,
      idempotencyKey: input.idempotencyKey || null,
      smsLogId: primaryLog?.id || null,
      smsBatchId: primaryLog?.smsBatchId || null,
      smsStatus: successLogs.length > 0 ? (primaryLog?.providerStatus || 'submitted') : 'failed',
      maskedRecipient:
        cappedTargets.length === 1
          ? cappedTargets[0].maskedPhone
          : `${cappedTargets.length} verified recipients (${cappedTargets[0].maskedPhone} +${cappedTargets.length - 1})`,
      targetSubscriberId: primaryLog?.subscriberId || null,
      attempts: 1,
      errorMessage: failedLogs.length > 0 ? failedLogs[0].errorMessage : null,
      actionsHistory: [
        {
          action: 'ADMIN_EMERGENCY_BROADCAST',
          actor: input.actorName,
          timestamp: now,
          note: `Confirmed broadcast to ${cappedTargets.length} verified subscriber(s): ${successLogs.length} accepted by TextBee, ${failedLogs.length} failed.`,
        },
      ],
    };

    this.emergencyAlerts.unshift(record);
    if (this.emergencyAlerts.length > 300) {
      this.emergencyAlerts = this.emergencyAlerts.slice(0, 300);
    }
    this.saveState();

    return {
      ok: successLogs.length > 0,
      statusCode: successLogs.length > 0 ? 200 : 502,
      error: successLogs.length === 0 ? failedLogs[0]?.errorMessage || 'TextBee failed to dispatch SMS broadcast.' : undefined,
      alert: record,
      dispatchedCount: successLogs.length,
      failedCount: failedLogs.length,
      recipientCount: cappedTargets.length,
      logs: dispatchLogs,
    };
  }
}

export const smsService = new TextBeeSmsService();
