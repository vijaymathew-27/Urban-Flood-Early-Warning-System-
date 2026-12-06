import React, { useState, useEffect, useCallback } from 'react';
import {
  MessageSquare,
  Phone,
  ShieldCheck,
  MapPin,
  Send,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Lock,
  Unlock,
  Smartphone,
  Plus,
  Trash2,
  Navigation,
  Activity,
  Bell,
  Sliders,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

const glassCard = {
  background: 'var(--glass-bg)',
  border: '1px solid var(--glass-border)',
  borderRadius: '16px',
  padding: '20px',
  backdropFilter: 'blur(var(--glass-blur))',
  WebkitBackdropFilter: 'blur(var(--glass-blur))',
  boxShadow: 'var(--glass-shadow)',
};

const innerCard = {
  background: 'var(--glass-bg-subtle)',
  border: '1px solid var(--border-subtle)',
  borderRadius: '12px',
  padding: '14px',
};

const inputStyle = {
  background: 'var(--bg-input)',
  border: '1px solid var(--border-subtle)',
  borderRadius: '8px',
  color: 'var(--text-primary)',
  padding: '9px 12px',
  fontSize: '0.82rem',
  outline: 'none',
  width: '100%',
  boxSizing: 'border-box',
};

const primaryBtn = {
  background: 'var(--accent-primary)',
  border: 'none',
  borderRadius: '8px',
  color: 'var(--accent-contrast)',
  fontWeight: '800',
  fontSize: '0.78rem',
  padding: '9px 14px',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
  boxShadow: '0 0 14px var(--accent-glow)',
  whiteSpace: 'nowrap',
};

const secondaryBtn = {
  background: 'var(--accent-soft)',
  border: '1px solid var(--accent-primary)',
  borderRadius: '8px',
  color: 'var(--accent-text)',
  fontWeight: '700',
  fontSize: '0.76rem',
  padding: '8px 12px',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
  whiteSpace: 'nowrap',
};

function getStatusBadge(status) {
  const s = String(status || 'pending').toLowerCase();
  if (s === 'delivered') {
    return { bg: 'var(--risk-low-bg)', border: 'var(--risk-low)', color: 'var(--risk-low)', label: 'DELIVERED' };
  }
  if (s === 'sent') {
    return { bg: 'rgba(2, 132, 199, 0.14)', border: '#0284c7', color: '#0284c7', label: 'SENT' };
  }
  if (s === 'dispatched') {
    return { bg: 'var(--accent-soft)', border: 'var(--accent-primary)', color: 'var(--accent-text)', label: 'DISPATCHED' };
  }
  if (s === 'failed') {
    return { bg: 'var(--risk-critical-bg)', border: 'var(--risk-critical)', color: 'var(--risk-critical)', label: 'FAILED' };
  }
  return { bg: 'var(--risk-moderate-bg)', border: 'var(--risk-moderate)', color: 'var(--risk-moderate)', label: 'PENDING' };
}

export default function SmsAlertSettingsView({
  locations = [],
  selectedLocation = null,
  mode = 'user',
}) {
  // Auth & tokens shared via AuthContext (kept strictly in React memory)
  const {
    isAdmin: roleIsAdmin,
    subscriberToken,
    setSubscriberToken,
    adminToken,
    setAdminToken,
    subscriber,
    setSubscriber,
    adminAuthStatus,
    setAdminAuthStatus,
    activeAuthToken,
    isFirebaseAuthenticated,
    userProfile,
    firebaseUser,
  } = useAuth();
  const effectiveAdmin = Boolean(roleIsAdmin && mode === 'admin');
  const hasOperatorUnlock = Boolean(effectiveAdmin);
  const hasSubscriberAccess = Boolean(subscriberToken || (isFirebaseAuthenticated && subscriber));
  const hasSmsDashboardAuth = Boolean(activeAuthToken || isFirebaseAuthenticated);
  const [adminPasscodeInput, setAdminPasscodeInput] = useState('');

  // Country codes & user registration state
  const [countryCodes, setCountryCodes] = useState([
    { code: '+91', label: 'India (+91)', hint: '10-digit Indian mobile number starting with 6-9' },
  ]);
  const [nameInput, setNameInput] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneInput, setPhoneInput] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);

  // Subscriber verification helpers
  const [pendingSubscriberId, setPendingSubscriberId] = useState(null);
  const [requiresOtpLogin, setRequiresOtpLogin] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [testOtpNotice, setTestOtpNotice] = useState(null);

  // Saved / custom locations & live GPS subscription
  const [savedLocations, setSavedLocations] = useState([]);
  const [gpsName, setGpsName] = useState('');
  const [gpsLat, setGpsLat] = useState('');
  const [gpsLon, setGpsLon] = useState('');
  const [gpsRadiusKm, setGpsRadiusKm] = useState(5);

  // Management dashboard & gateway diagnostics
  const [dashboard, setDashboard] = useState(null);
  const [gatewayHealth, setGatewayHealth] = useState(null);
  const [testSmsPhone, setTestSmsPhone] = useState('');
  const [testSmsCountryCode, setTestSmsCountryCode] = useState('+91');
  const [testSmsLocation, setTestSmsLocation] = useState('Central Railway Underpass');
  const [simStationId, setSimStationId] = useState(locations[0]?.id || 1);

  // Admin config inputs
  const [cfgTestMode, setCfgTestMode] = useState(true);
  const [cfgAllowlistedPhone, setCfgAllowlistedPhone] = useState('');
  const [cfgCooldownMins, setCfgCooldownMins] = useState(30);
  const [cfgAlertDedupMins, setCfgAlertDedupMins] = useState(30);
  const [cfgRateLimit, setCfgRateLimit] = useState(6);

  // Feedback banners
  const [loadingKey, setLoadingKey] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const showSuccess = (msg) => {
    setErrorMsg('');
    setSuccessMsg(msg);
  };

  const showError = (err) => {
    setSuccessMsg('');
    setErrorMsg(typeof err === 'string' ? err : err?.message || 'Operation failed.');
  };

  const hasLinkedSubscriber = Boolean(subscriber?.id);

  const loadAll = useCallback(async () => {
    try {
      const [ccRes, authRes, dashRes, userLocs] = await Promise.all([
        api.getSmsCountryCodes().catch(() => null),
        api.getSmsAuthStatus(activeAuthToken).catch(() => null),
        api.getSmsDashboard(activeAuthToken).catch(() => null),
        api.getUserMonitoredLocations().catch(() => []),
      ]);

      if (ccRes?.country_codes?.length) setCountryCodes(ccRes.country_codes);
      if (authRes?.admin) setAdminAuthStatus(authRes.admin);
      if (dashRes) {
        setDashboard(dashRes);
        if (dashRes.config) {
          setCfgTestMode(Boolean(dashRes.config.testMode));
          setCfgCooldownMins(dashRes.config.cooldownMinutes ?? 30);
          setCfgAlertDedupMins(dashRes.config.alertDedupMinutes ?? 30);
          setCfgRateLimit(dashRes.config.rateLimitPerHour ?? 6);
        }
      }
      if (Array.isArray(userLocs)) setSavedLocations(userLocs);

      if (subscriberToken || (isFirebaseAuthenticated && hasLinkedSubscriber)) {
        const prof = await api.getSmsProfile(subscriberToken).catch(() => null);
        if (prof?.subscriber) setSubscriber(prof.subscriber);
      }
    } catch (err) {
      console.error('Failed to load SMS dashboard:', err);
    }
  }, [activeAuthToken, subscriberToken, isFirebaseAuthenticated, hasLinkedSubscriber, setAdminAuthStatus, setSubscriber]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const preferredName =
      subscriber?.name || userProfile?.displayName || firebaseUser?.displayName || '';
    if (!preferredName) return;
    setNameInput((prev) => (prev && prev.trim() ? prev : preferredName));
  }, [subscriber?.name, userProfile?.displayName, firebaseUser?.displayName]);

  useEffect(() => {
    if (selectedLocation) {
      setGpsName(selectedLocation.name || '');
      if (selectedLocation.latitude) setGpsLat(String(selectedLocation.latitude));
      if (selectedLocation.longitude) setGpsLon(String(selectedLocation.longitude));
      if (selectedLocation.id) setSimStationId(selectedLocation.id);
    }
  }, [selectedLocation]);

  // ---------------------------------------------------------------------------
  // Registration & Verification Handlers
  // ---------------------------------------------------------------------------
  const handleRegisterOrUpdatePhone = async (e) => {
    e.preventDefault();
    if (!consentChecked) {
      showError('Please tick the explicit SMS consent checkbox before registering your mobile number.');
      return;
    }
    setLoadingKey('register');
    setTestOtpNotice(null);
    try {
      const res = await api.registerSmsSubscriber(
        {
          name: nameInput.trim() || 'Urban Citizen',
          countryCode,
          phoneNumber: phoneInput.trim(),
          consentGiven: consentChecked,
        },
        subscriberToken
      );

      if (res.token) setSubscriberToken(res.token);
      if (res.subscriberId) setPendingSubscriberId(res.subscriberId);
      if (res.subscriber) setSubscriber(res.subscriber);
      setRequiresOtpLogin(Boolean(res.requiresOtpLogin));

      if (res.requiresOtpLogin) {
        showSuccess(
          `Existing verified number (${res.subscriber?.maskedPhone}) found. Request and confirm the verification OTP below to access or update your settings.`
        );
      } else {
        showSuccess(
          `Mobile number ${res.subscriber?.maskedPhone} saved. Next, verify your phone number via OTP to activate SMS flood alerts.`
        );
      }
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setLoadingKey('');
    }
  };

  const handleRequestOtp = async () => {
    const targetId = subscriber?.id || pendingSubscriberId;
    if (!targetId) {
      showError('Register your mobile number first.');
      return;
    }
    setLoadingKey('otp_req');
    setTestOtpNotice(null);
    try {
      const res = await api.requestSmsVerificationOtp(targetId, subscriberToken);
      if (res.testVerificationCode) {
        setTestOtpNotice({
          code: res.testVerificationCode,
          message: res.message,
        });
      }
      showSuccess(res.message);
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setLoadingKey('');
    }
  };

  const handleConfirmOtp = async (e) => {
    e.preventDefault();
    const targetId = subscriber?.id || pendingSubscriberId;
    if (!targetId) {
      showError('Register your mobile number first.');
      return;
    }
    setLoadingKey('otp_confirm');
    try {
      const res = await api.confirmSmsVerificationOtp(targetId, otpCode.trim(), subscriberToken);
      if (res.token) setSubscriberToken(res.token);
      if (res.subscriber) setSubscriber(res.subscriber);
      setRequiresOtpLogin(false);
      setOtpCode('');
      setTestOtpNotice(null);
      showSuccess(
        `Phone ${res.subscriber?.maskedPhone} verified and SMS alerts activated. Subscribe to flood zones below.`
      );
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setLoadingKey('');
    }
  };

  const handleToggleEnabled = async () => {
    if (!hasSubscriberAccess || !subscriber) return;
    setLoadingKey('toggle');
    try {
      const res = await api.updateSmsProfile(
        { enabled: !subscriber.enabled },
        subscriberToken
      );
      setSubscriber(res.subscriber);
      showSuccess(
        res.subscriber.enabled
          ? 'SMS Flood Alerts ENABLED for subscribed locations.'
          : 'SMS Flood Alerts PAUSED for your number.'
      );
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setLoadingKey('');
    }
  };

  const handleSendSelfTestSms = async () => {
    if (!hasSubscriberAccess) {
      showError('Register and verify your mobile number first.');
      return;
    }
    setLoadingKey('self_test');
    try {
      const res = await api.sendTestSms(
        { locationName: testSmsLocation || 'Subscriber Verification Test' },
        subscriberToken
      );
      showSuccess(
        `Test SMS submitted to TextBee for ${res.log?.maskedRecipient} (Batch ID: ${res.log?.smsBatchId || 'N/A'}, Status: ${res.log?.providerStatus?.toUpperCase()}).`
      );
      await loadAll();
    } catch (err) {
      showError(err);
      await loadAll();
    } finally {
      setLoadingKey('');
    }
  };

  // ---------------------------------------------------------------------------
  // Location Subscriptions
  // ---------------------------------------------------------------------------
  const isSubscribedKey = (key) =>
    Boolean(subscriber?.subscriptions?.some((s) => s.locationKey === key));

  const getSubscriptionByKey = (key) =>
    subscriber?.subscriptions?.find((s) => s.locationKey === key);

  const handleToggleStationSub = async (loc) => {
    if (!hasSubscriberAccess) {
      showError('Please register and verify your mobile number before managing subscriptions.');
      return;
    }
    const key = `station:${loc.id}`;
    setLoadingKey(`sub_${key}`);
    try {
      const existing = getSubscriptionByKey(key);
      if (existing) {
        const res = await api.removeSmsSubscription(existing.id, subscriberToken);
        setSubscriber(res.subscriber);
        showSuccess(`Unsubscribed from ${loc.name}.`);
      } else {
        const res = await api.addSmsSubscription(
          { type: 'station', stationId: loc.id, locationName: loc.name },
          subscriberToken
        );
        setSubscriber(res.subscriber);
        showSuccess(`Subscribed to CRITICAL flood alerts for ${loc.name}.`);
      }
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setLoadingKey('');
    }
  };

  const handleToggleSavedLocSub = async (ul) => {
    if (!hasSubscriberAccess) {
      showError('Please register and verify your mobile number first.');
      return;
    }
    const key = `userloc:${ul.id}`;
    setLoadingKey(`sub_${key}`);
    try {
      const existing = getSubscriptionByKey(key);
      if (existing) {
        const res = await api.removeSmsSubscription(existing.id, subscriberToken);
        setSubscriber(res.subscriber);
        showSuccess(`Unsubscribed from ${ul.name}.`);
      } else {
        const res = await api.addSmsSubscription(
          { type: 'user_location', userLocationId: ul.id, locationName: ul.name },
          subscriberToken
        );
        setSubscriber(res.subscriber);
        showSuccess(`Subscribed to alerts for saved location: ${ul.name}.`);
      }
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setLoadingKey('');
    }
  };

  const handleUseDeviceGps = () => {
    if (!navigator.geolocation) {
      showError('Browser geolocation is unavailable in this environment.');
      return;
    }
    setLoadingKey('gps_detect');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLat(pos.coords.latitude.toFixed(5));
        setGpsLon(pos.coords.longitude.toFixed(5));
        if (!gpsName) setGpsName('My Live GPS Sector');
        setLoadingKey('');
        showSuccess('GPS coordinates detected. Click "Subscribe Coordinate Sector" to add alert monitoring.');
      },
      (err) => {
        setLoadingKey('');
        showError(`GPS access failed: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubscribeGpsSector = async (e) => {
    e.preventDefault();
    if (!hasSubscriberAccess) {
      showError('Register and verify your mobile number first.');
      return;
    }
    setLoadingKey('sub_gps');
    try {
      const res = await api.addSmsSubscription(
        {
          type: 'gps_sector',
          locationName: gpsName.trim() || `GPS (${gpsLat}, ${gpsLon})`,
          latitude: Number(gpsLat),
          longitude: Number(gpsLon),
          radiusKm: Number(gpsRadiusKm || 5),
        },
        subscriberToken
      );
      setSubscriber(res.subscriber);
      showSuccess(`Subscribed to live GPS flood alerts within ${gpsRadiusKm} km of ${res.subscription?.locationName}.`);
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setLoadingKey('');
    }
  };

  const handleUnsubscribeId = async (subId) => {
    if (!hasSubscriberAccess) return;
    setLoadingKey(`unsub_${subId}`);
    try {
      const res = await api.removeSmsSubscription(subId, subscriberToken);
      setSubscriber(res.subscriber);
      showSuccess('Location unsubscribed.');
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setLoadingKey('');
    }
  };

  // ---------------------------------------------------------------------------
  // Admin Operator Auth & Gateway Controls
  // ---------------------------------------------------------------------------
  const handleAdminAuth = async (e) => {
    e.preventDefault();
    setLoadingKey('admin_auth');
    try {
      const res = adminAuthStatus?.canClaimInitialPasscode
        ? await api.claimSmsAdminPasscode(adminPasscodeInput)
        : await api.loginSmsAdminPasscode(adminPasscodeInput);
      setAdminToken(res.token);
      setAdminPasscodeInput('');
      showSuccess('Operator SMS Gateway console unlocked.');
    } catch (err) {
      showError(err);
    } finally {
      setLoadingKey('');
    }
  };

  const handleCheckGateway = async () => {
    if (!hasOperatorUnlock) return;
    setLoadingKey('gw_check');
    try {
      const health = await api.checkSmsGatewayHealth(adminToken);
      setGatewayHealth(health);
      if (health.authenticated && health.deviceVerified) {
        showSuccess(`TextBee authenticated and Android device verified (${health.device?.name || health.device?.id}).`);
      } else {
        showError(health.error || 'TextBee gateway verification incomplete.');
      }
    } catch (err) {
      showError(err);
    } finally {
      setLoadingKey('');
    }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!hasOperatorUnlock) return;
    setLoadingKey('save_cfg');
    try {
      const payload = {
        testMode: cfgTestMode,
        cooldownMinutes: Number(cfgCooldownMins),
        alertDedupMinutes: Number(cfgAlertDedupMins),
        rateLimitPerHour: Number(cfgRateLimit),
      };
      if (cfgAllowlistedPhone.trim()) {
        payload.allowlistedTestPhone = cfgAllowlistedPhone.trim();
      }
      await api.updateSmsConfig(payload, adminToken);
      showSuccess('SMS safety, Test Mode, deduplication, and cooldown settings updated.');
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setLoadingKey('');
    }
  };

  const handleAdminTestSms = async (e) => {
    e.preventDefault();
    if (!hasOperatorUnlock) return;
    setLoadingKey('admin_test_sms');
    try {
      const res = await api.sendTestSms(
        {
          countryCode: testSmsCountryCode,
          phoneNumber: testSmsPhone.trim(),
          locationName: testSmsLocation.trim() || 'Central Railway Underpass',
          riskScore: 92,
        },
        adminToken
      );
      showSuccess(
        `Test SMS submitted via TextBee to ${res.log?.maskedRecipient} (Batch ID: ${res.log?.smsBatchId || 'N/A'}, Status: ${res.log?.providerStatus?.toUpperCase()}).`
      );
      await loadAll();
    } catch (err) {
      showError(err);
      await loadAll();
    } finally {
      setLoadingKey('');
    }
  };

  const handleSimulateCriticalTrigger = async () => {
    if (!hasOperatorUnlock) return;
    setLoadingKey('sim_critical');
    try {
      const res = await api.testCriticalSmsSimulation(Number(simStationId), adminToken);
      showSuccess(
        res.notes?.length
          ? res.notes.join(' | ')
          : 'Critical flood alert approval request created in EMERGENCY FLOOD ALERTS (SMS is NOT auto-sent).'
      );
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setLoadingKey('');
    }
  };

  const handleSyncDeliveryStatus = async () => {
    if (!hasSmsDashboardAuth) {
      showError('Sign in as Subscriber or Operator to sync batch delivery statuses from TextBee.');
      return;
    }
    setLoadingKey('sync_status');
    try {
      const res = await api.syncSmsDeliveryStatus(activeAuthToken);
      if (res.errors?.length) {
        showError(`Checked ${res.checkedBatches} batch(es); updated ${res.updatedLogs}. Errors: ${res.errors.join('; ')}`);
      } else {
        showSuccess(`Synced ${res.checkedBatches} TextBee SMS batch(es); ${res.updatedLogs} delivery record(s) updated.`);
      }
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setLoadingKey('');
    }
  };

  const gw = dashboard?.gateway;
  const stats = dashboard?.stats || { totalSubmitted: 0, delivered: 0, pending: 0, failed: 0 };
  const history = dashboard?.recentHistory || [];
  const selectedCcRule = countryCodes.find((c) => c.code === countryCode);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Header Banner */}
      <div
        style={{
          ...glassCard,
          border: '1px solid var(--glass-accent-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--accent-text)', fontWeight: '900', fontSize: '1.2rem' }}>
            <MessageSquare size={22} />
            SMS FLOOD ALERT SETTINGS & TEXTBEE GATEWAY
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Configure verified recipients, location subscriptions, and TextBee SMS Gateway delivery tracking. Critical alerts wait for explicit approval in Emergency Flood Alerts.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: '800',
              padding: '6px 12px',
              borderRadius: '8px',
              background: gw?.isConfigured ? 'var(--risk-low-bg)' : 'var(--risk-moderate-bg)',
              border: `1px solid ${gw?.isConfigured ? 'var(--risk-low)' : 'var(--risk-moderate)'}`,
              color: gw?.isConfigured ? 'var(--risk-low)' : 'var(--risk-moderate)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Smartphone size={14} />
            {gw?.isConfigured ? 'TEXTBEE CREDENTIALS READY' : 'TEXTBEE CREDENTIALS NOT SET'}
          </span>

          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: '800',
              padding: '6px 12px',
              borderRadius: '8px',
              background: dashboard?.config?.testMode ? 'rgba(168, 85, 247, 0.14)' : 'var(--risk-critical-bg)',
              border: `1px solid ${dashboard?.config?.testMode ? '#9333ea' : 'var(--risk-critical)'}`,
              color: dashboard?.config?.testMode ? '#9333ea' : 'var(--risk-critical)',
            }}
          >
            {dashboard?.config?.testMode ? 'TEST MODE ACTIVE (SIMULATIONS ISOLATED)' : 'PRODUCTION ALERTS ACTIVE'}
          </span>
        </div>
      </div>

      {/* Feedback Notifications */}
      {successMsg && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            background: 'var(--risk-low-bg)',
            border: '1px solid var(--risk-low)',
            color: 'var(--risk-low)',
            borderRadius: '10px',
            padding: '11px 16px',
            fontSize: '0.82rem',
            fontWeight: '600',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle2 size={16} />
            {successMsg}
          </span>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: '800' }}
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            background: 'var(--risk-critical-bg)',
            border: '1px solid var(--risk-critical)',
            color: 'var(--risk-critical)',
            borderRadius: '10px',
            padding: '11px 16px',
            fontSize: '0.82rem',
            fontWeight: '600',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={16} />
            {errorMsg}
          </span>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: '800' }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main 2-Column Workspace: User SMS Registration + Location Subscriptions */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px' }}>
        {/* CARD 1: USER SMS REGISTRATION & PHONE VERIFICATION */}
        <div style={glassCard}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div style={{ fontSize: '0.98rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Phone size={18} style={{ color: 'var(--accent-text)' }} />
              SMS FLOOD ALERT SETTINGS
            </div>
            {subscriber && (
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: '800',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  background: subscriber.verified ? 'var(--risk-low-bg)' : 'var(--risk-moderate-bg)',
                  border: `1px solid ${subscriber.verified ? 'var(--risk-low)' : 'var(--risk-moderate)'}`,
                  color: subscriber.verified ? 'var(--risk-low)' : 'var(--risk-moderate)',
                }}
              >
                {subscriber.verified ? 'VERIFIED' : 'UNVERIFIED'}
              </span>
            )}
          </div>

          <form onSubmit={handleRegisterOrUpdatePhone} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px', fontWeight: '600' }}>
                Subscriber Name
              </label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g., Arjun Rao / Ward Officer"
                style={inputStyle}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '155px 1fr', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px', fontWeight: '600' }}>
                  Country Code
                </label>
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  style={inputStyle}
                >
                  {countryCodes.map((cc) => (
                    <option key={cc.code} value={cc.code}>
                      {cc.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px', fontWeight: '600' }}>
                  Mobile Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder={countryCode === '+91' ? '9876543210' : 'Mobile number'}
                  style={inputStyle}
                />
              </div>
            </div>

            {selectedCcRule && (
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                Format: {selectedCcRule.hint} (stored in E.164 e.g. {countryCode}XXXXXXXXXX)
              </div>
            )}

            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                fontSize: '0.75rem',
                color: 'var(--text-secondary)',
                background: 'var(--glass-bg-subtle)',
                padding: '10px',
                borderRadius: '8px',
                border: '1px solid var(--border-subtle)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                style={{ marginTop: '2px', width: '16px', height: '16px', flexShrink: 0, accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
              />
              <span>
                I give explicit consent to receive urgent flood warning SMS messages when I approve alerts or trigger notifications for subscribed locations reaching <strong>CRITICAL</strong> flood risk.
              </span>
            </label>

            <button
              type="submit"
              disabled={loadingKey === 'register'}
              style={primaryBtn}
            >
              <ShieldCheck size={15} />
              {loadingKey === 'register'
                ? 'Saving...'
                : hasSubscriberAccess && subscriber
                ? 'Update Registered Phone Number'
                : 'Register Mobile Number'}
            </button>
          </form>

          {/* OTP Verification Section */}
          {(subscriber || pendingSubscriberId) && (
            <div style={{ ...innerCard, marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                  Phone Verification ({subscriber?.maskedPhone})
                </span>
                <button
                  type="button"
                  onClick={handleRequestOtp}
                  disabled={loadingKey === 'otp_req'}
                  style={secondaryBtn}
                >
                  <Send size={13} />
                  {loadingKey === 'otp_req' ? 'Sending...' : 'Send Verification Code'}
                </button>
              </div>

              {testOtpNotice && (
                <div
                  style={{
                    background: 'rgba(147, 51, 234, 0.12)',
                    border: '1px solid rgba(147, 51, 234, 0.4)',
                    borderRadius: '8px',
                    padding: '9px 11px',
                    fontSize: '0.74rem',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div>{testOtpNotice.message}</div>
                  <div style={{ marginTop: '4px', fontWeight: '800', color: 'var(--accent-text)' }}>
                    Test-Mode Sandbox Code: {testOtpNotice.code}
                  </div>
                </div>
              )}

              {(!subscriber?.verified || requiresOtpLogin) && (
                <form onSubmit={handleConfirmOtp} style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Enter 6-digit OTP"
                    style={{ ...inputStyle, flex: 1 }}
                  />
                  <button
                    type="submit"
                    disabled={loadingKey === 'otp_confirm'}
                    style={primaryBtn}
                  >
                    {loadingKey === 'otp_confirm' ? 'Verifying...' : 'Verify OTP'}
                  </button>
                </form>
              )}

              {subscriber && !requiresOtpLogin && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', paddingTop: '6px', borderTop: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={handleToggleEnabled}
                    disabled={!subscriber.verified || loadingKey === 'toggle'}
                    style={{
                      background: subscriber.enabled ? 'var(--risk-low-bg)' : 'var(--glass-bg)',
                      border: `1px solid ${subscriber.enabled ? 'var(--risk-low)' : 'var(--border-subtle)'}`,
                      color: subscriber.enabled ? 'var(--risk-low)' : 'var(--text-secondary)',
                      borderRadius: '8px',
                      padding: '7px 12px',
                      fontSize: '0.75rem',
                      fontWeight: '700',
                      cursor: subscriber.verified ? 'pointer' : 'not-allowed',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <Bell size={14} />
                    {subscriber.enabled ? 'SMS Alerts: ENABLED' : 'SMS Alerts: DISABLED'}
                  </button>

                  <button
                    type="button"
                    onClick={handleSendSelfTestSms}
                    disabled={!subscriber.verified || loadingKey === 'self_test'}
                    style={secondaryBtn}
                  >
                    <Send size={13} />
                    {loadingKey === 'self_test' ? 'Dispatching...' : 'Send Test SMS'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* CARD 2: LOCATION-BASED SUBSCRIPTIONS */}
        <div style={glassCard}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <div style={{ fontSize: '0.98rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MapPin size={18} style={{ color: 'var(--accent-text)' }} />
              LOCATION-BASED SUBSCRIPTIONS
            </div>
            <span className="tabular-nums" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              {subscriber?.subscriptions?.length || 0} subscribed
            </span>
          </div>

          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
            Subscribe to specific flood zones so emergency approval notifications match your monitored locations when they reach <strong>CRITICAL</strong> flood risk.
          </div>

          {/* Monitored Sensor Stations */}
          <div style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '6px' }}>
            Monitored Sensor Stations
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '8px', marginBottom: '14px' }}>
            {locations.map((loc) => {
              const key = `station:${loc.id}`;
              const subbed = isSubscribedKey(key);
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => handleToggleStationSub(loc)}
                  disabled={loadingKey === `sub_${key}`}
                  style={{
                    textAlign: 'left',
                    background: subbed ? 'var(--accent-soft)' : 'var(--glass-bg-subtle)',
                    border: `1px solid ${subbed ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                    borderRadius: '10px',
                    padding: '9px 11px',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.76rem', fontWeight: '700', color: 'var(--text-primary)' }}>{loc.name}</div>
                    <div className="tabular-nums" style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>
                      Risk: {loc.current_risk_level || 'LOW'} ({loc.current_risk_score ?? 0}/100)
                    </div>
                  </div>
                  <span style={{ fontSize: '0.68rem', fontWeight: '800', color: subbed ? 'var(--accent-text)' : 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {subbed ? 'SUBSCRIBED' : '+ Subscribe'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Saved / Marked Locations */}
          {savedLocations.length > 0 && (
            <div style={{ marginBottom: '14px' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Marked & Saved Map Locations
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {savedLocations.map((ul) => {
                  const key = `userloc:${ul.id}`;
                  const subbed = isSubscribedKey(key);
                  return (
                    <button
                      key={ul.id}
                      type="button"
                      onClick={() => handleToggleSavedLocSub(ul)}
                      style={{
                        background: subbed ? 'var(--accent-soft)' : 'var(--glass-bg-subtle)',
                        border: `1px solid ${subbed ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                        color: subbed ? 'var(--accent-text)' : 'var(--text-secondary)',
                        borderRadius: '8px',
                        padding: '6px 10px',
                        fontSize: '0.73rem',
                        fontWeight: '700',
                        cursor: 'pointer',
                      }}
                    >
                      {subbed ? '✓ ' : '+ '}
                      {ul.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live GPS Coordinate Sector Subscription */}
          <form onSubmit={handleSubscribeGpsSector} style={{ ...innerCard, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.76rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                Subscribe Live GPS / Custom Coordinates
              </span>
              <button type="button" onClick={handleUseDeviceGps} style={{ ...secondaryBtn, padding: '5px 10px', fontSize: '0.7rem' }}>
                <Navigation size={12} />
                {loadingKey === 'gps_detect' ? 'Locating...' : 'Use Current GPS'}
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px 90px 70px', gap: '6px' }}>
              <input
                type="text"
                placeholder="Sector Name"
                value={gpsName}
                onChange={(e) => setGpsName(e.target.value)}
                style={inputStyle}
              />
              <input
                type="number"
                step="any"
                required
                placeholder="Lat"
                value={gpsLat}
                onChange={(e) => setGpsLat(e.target.value)}
                style={inputStyle}
              />
              <input
                type="number"
                step="any"
                required
                placeholder="Lon"
                value={gpsLon}
                onChange={(e) => setGpsLon(e.target.value)}
                style={inputStyle}
              />
              <input
                type="number"
                min="1"
                max="25"
                title="Alert Radius (km)"
                value={gpsRadiusKm}
                onChange={(e) => setGpsRadiusKm(e.target.value)}
                style={inputStyle}
              />
            </div>
            <button type="submit" disabled={loadingKey === 'sub_gps'} style={secondaryBtn}>
              <Plus size={14} /> Subscribe Coordinate Sector
            </button>
          </form>

          {/* Active Subscriptions List */}
          {subscriber?.subscriptions?.length > 0 && (
            <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '700' }}>
                ACTIVE SUBSCRIPTIONS ({subscriber.subscriptions.length})
              </div>
              {subscriber.subscriptions.map((sub) => (
                <div
                  key={sub.id}
                  style={{
                    background: 'var(--glass-bg-subtle)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '8px',
                    padding: '7px 10px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '0.75rem',
                  }}
                >
                  <div>
                    <span style={{ color: 'var(--text-primary)', fontWeight: '700' }}>{sub.locationName}</span>
                    <span style={{ color: 'var(--text-muted)', marginLeft: '8px', fontSize: '0.68rem' }}>
                      [{sub.type.toUpperCase()}]
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUnsubscribeId(sub.id)}
                    style={{ background: 'transparent', border: 'none', color: 'var(--risk-critical)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', fontWeight: '700' }}
                  >
                    <Trash2 size={13} /> Unsubscribe
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* SECTION 3: ADMIN TEXTBEE GATEWAY VALIDATION & TEST MODE CONSOLE */}
      {effectiveAdmin && (
      <div style={glassCard}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
          <div style={{ fontSize: '0.98rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            {hasOperatorUnlock ? <Unlock size={18} style={{ color: 'var(--risk-low)' }} /> : <Lock size={18} style={{ color: 'var(--risk-moderate)' }} />}
            GATEWAY DIAGNOSTICS, TEST MODE & DUPLICATE COOLDOWN CONTROLS
          </div>
          {hasOperatorUnlock && (
            <button
              type="button"
              onClick={handleCheckGateway}
              disabled={loadingKey === 'gw_check'}
              style={secondaryBtn}
            >
              <Activity size={14} />
              {loadingKey === 'gw_check' ? 'Checking TextBee...' : 'Test TextBee Auth & Device'}
            </button>
          )}
        </div>

        {!hasOperatorUnlock ? (
          <form onSubmit={handleAdminAuth} style={{ ...innerCard, display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: '240px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              {adminAuthStatus?.canClaimInitialPasscode
                ? 'First-run setup: create an Operator Passcode (min 6 chars) to unlock TextBee gateway diagnostics, Test Mode controls, and system-wide masked SMS logs.'
                : 'Enter Operator Passcode to unlock TextBee gateway tests, Test Mode settings, and full SMS dispatch logs.'}
            </div>
            <input
              type="password"
              required
              minLength={adminAuthStatus?.canClaimInitialPasscode ? 6 : 1}
              value={adminPasscodeInput}
              onChange={(e) => setAdminPasscodeInput(e.target.value)}
              placeholder={adminAuthStatus?.canClaimInitialPasscode ? 'Set new operator passcode' : 'Operator passcode'}
              style={{ ...inputStyle, maxWidth: '230px' }}
            />
            <button type="submit" disabled={loadingKey === 'admin_auth'} style={primaryBtn}>
              <Lock size={14} />
              {adminAuthStatus?.canClaimInitialPasscode ? 'Set Passcode & Unlock' : 'Unlock Console'}
            </button>
          </form>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {gatewayHealth && (
              <div
                style={{
                  ...innerCard,
                  borderColor: gatewayHealth.deviceVerified ? 'var(--risk-low)' : 'var(--risk-critical)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                  fontSize: '0.78rem',
                }}
              >
                <div>
                  <strong style={{ color: 'var(--text-primary)' }}>TextBee API Check:</strong>{' '}
                  <span style={{ color: gatewayHealth.authenticated ? 'var(--risk-low)' : 'var(--risk-critical)', fontWeight: '700' }}>
                    {gatewayHealth.authenticated ? 'Authenticated' : 'Unauthenticated'}
                  </span>{' '}
                  • <strong>Android Device:</strong>{' '}
                  <span style={{ color: gatewayHealth.deviceVerified ? 'var(--risk-low)' : 'var(--risk-critical)', fontWeight: '700' }}>
                    {gatewayHealth.deviceVerified
                      ? `${gatewayHealth.device?.name || 'Verified'} (${gatewayHealth.device?.id})`
                      : 'Not Verified'}
                  </span>
                </div>
                {gatewayHealth.error && (
                  <div style={{ color: 'var(--risk-critical)', fontSize: '0.74rem' }}>{gatewayHealth.error}</div>
                )}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '14px' }}>
              {/* Safety & Cooldown Config */}
              <form onSubmit={handleSaveConfig} style={{ ...innerCard, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: '800', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Sliders size={14} /> Safety, Cooldown & Test Mode
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.76rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={cfgTestMode}
                    onChange={(e) => setCfgTestMode(e.target.checked)}
                    style={{ accentColor: 'var(--accent-primary)' }}
                  />
                  Enable Test Mode (blocks simulated alerts from real citizens)
                </label>
                <div>
                  <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    Allowlisted Test Number {dashboard?.config?.allowlistedTestPhoneMasked ? `(Current: ${dashboard.config.allowlistedTestPhoneMasked})` : ''}
                  </label>
                  <input
                    type="tel"
                    value={cfgAllowlistedPhone}
                    onChange={(e) => setCfgAllowlistedPhone(e.target.value)}
                    placeholder="+919876543210 (leave blank to keep)"
                    style={inputStyle}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                  <div>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>SMS Cooldown (m)</label>
                    <input
                      type="number"
                      min="1"
                      max="1440"
                      value={cfgCooldownMins}
                      onChange={(e) => setCfgCooldownMins(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Alert Dedup (m)</label>
                    <input
                      type="number"
                      min="1"
                      max="1440"
                      value={cfgAlertDedupMins}
                      onChange={(e) => setCfgAlertDedupMins(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Max SMS / hr</label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={cfgRateLimit}
                      onChange={(e) => setCfgRateLimit(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                </div>
                <button type="submit" disabled={loadingKey === 'save_cfg'} style={secondaryBtn}>
                  Save Safety Rules
                </button>
              </form>

              {/* Manual Test SMS & Simulated Critical Validation */}
              <div style={{ ...innerCard, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <form onSubmit={handleAdminTestSms} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: '800', color: 'var(--accent-text)' }}>
                    Send Real Test SMS (TextBee)
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: '8px' }}>
                    <select
                      value={testSmsCountryCode}
                      onChange={(e) => setTestSmsCountryCode(e.target.value)}
                      style={inputStyle}
                    >
                      {countryCodes.map((cc) => (
                        <option key={cc.code} value={cc.code}>
                          {cc.code}
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      required
                      value={testSmsPhone}
                      onChange={(e) => setTestSmsPhone(e.target.value)}
                      placeholder="Test phone (e.g. 9876543210)"
                      style={inputStyle}
                    />
                  </div>
                  <input
                    type="text"
                    value={testSmsLocation}
                    onChange={(e) => setTestSmsLocation(e.target.value)}
                    placeholder="Location name in alert"
                    style={inputStyle}
                  />
                  <button type="submit" disabled={loadingKey === 'admin_test_sms'} style={primaryBtn}>
                    <Send size={14} /> Send Test SMS via TextBee
                  </button>
                </form>

                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                    Create CRITICAL Approval Alert (Does Not Auto-Send SMS)
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <select
                      value={simStationId}
                      onChange={(e) => setSimStationId(e.target.value)}
                      style={{ ...inputStyle, flex: 1 }}
                    >
                      {locations.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleSimulateCriticalTrigger}
                      disabled={loadingKey === 'sim_critical'}
                      style={secondaryBtn}
                    >
                      Queue Alert
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* SECTION 4: SMS MANAGEMENT DASHBOARD */}
      <div style={glassCard}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <div style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-primary)' }}>
              SMS MANAGEMENT DASHBOARD
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              Delivery tracking uses genuine TextBee batch status queries—accepted batches remain PENDING/DISPATCHED until carrier confirmation.
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleSyncDeliveryStatus}
              disabled={loadingKey === 'sync_status'}
              style={secondaryBtn}
            >
              <RefreshCw size={14} className={loadingKey === 'sync_status' ? 'animate-spin' : ''} />
              Refresh Delivery Status
            </button>
            <button type="button" onClick={loadAll} style={secondaryBtn}>
              <RefreshCw size={14} /> Reload
            </button>
          </div>
        </div>

        {/* KPI Counters */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '18px' }}>
          {[
            { label: 'TOTAL SMS SUBMITTED', val: stats.totalSubmitted, color: 'var(--accent-text)', icon: Send },
            { label: 'DELIVERED MESSAGES', val: stats.delivered, color: 'var(--risk-low)', icon: CheckCircle2 },
            { label: 'PENDING / DISPATCHED', val: stats.pending, color: 'var(--risk-moderate)', icon: Clock },
            { label: 'FAILED MESSAGES', val: stats.failed, color: 'var(--risk-critical)', icon: XCircle },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div key={kpi.label} style={innerCard}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700' }}>
                  <span>{kpi.label}</span>
                  <Icon size={14} style={{ color: kpi.color }} />
                </div>
                <div className="tabular-nums" style={{ fontSize: '1.6rem', fontWeight: '900', color: kpi.color, marginTop: '6px' }}>
                  {kpi.val}
                </div>
              </div>
            );
          })}
        </div>

        {/* Recent SMS History Table */}
        <div style={{ fontSize: '0.82rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '10px' }}>
          Recent SMS Notification History{' '}
          {effectiveAdmin
            ? '(All Masked Records)'
            : hasSubscriberAccess
            ? '(Your Masked History)'
            : '(Verify phone above to view your history)'}
        </div>

        {history.length === 0 ? (
          <div style={{ ...innerCard, textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem', padding: '24px' }}>
            {effectiveAdmin
              ? 'No SMS notification attempts recorded across the platform yet.'
              : hasSmsDashboardAuth
              ? 'No personal SMS alerts have been dispatched to your verified phone yet.'
              : 'Register and verify your mobile number above to inspect your personal SMS alert history.'}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ fontSize: '0.76rem' }}>
              <thead>
                <tr>
                  <th>Recipient</th>
                  <th>Flood Location</th>
                  <th>Risk</th>
                  <th>Batch ID</th>
                  <th>Timestamp</th>
                  <th>Delivery Status</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => {
                  const badge = getStatusBadge(item.providerStatus);
                  return (
                    <tr key={item.id}>
                      <td className="tabular-nums" style={{ color: 'var(--text-primary)', fontWeight: '700', whiteSpace: 'nowrap' }}>
                        {item.maskedRecipient}
                      </td>
                      <td>
                        <div style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{item.locationName}</div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                          {item.triggerType}
                          {item.testMode ? ' • TEST MODE' : ''}
                        </div>
                      </td>
                      <td className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                        <span style={{ fontWeight: '800', color: item.riskLevel === 'CRITICAL' ? 'var(--risk-critical)' : 'var(--accent-text)' }}>
                          {item.riskScore}/100
                        </span>
                        <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>{item.riskLevel}</div>
                      </td>
                      <td style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>
                        {item.smsBatchId || '—'}
                      </td>
                      <td className="tabular-nums" style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                        {new Date(item.createdAt).toLocaleString()}
                      </td>
                      <td>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontSize: '0.68rem',
                            fontWeight: '800',
                            background: badge.bg,
                            border: `1px solid ${badge.border}`,
                            color: badge.color,
                          }}
                        >
                          {badge.label}
                        </span>
                        {item.errorMessage && (
                          <div style={{ fontSize: '0.68rem', color: 'var(--risk-critical)', marginTop: '3px', maxWidth: '240px' }}>
                            {item.errorMessage}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
