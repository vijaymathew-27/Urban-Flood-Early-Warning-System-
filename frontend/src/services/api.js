// Centralized API client for Urban Flood Early Warning System
import { getCurrentFirebaseToken } from './firebase';

// Configurable API base URL: defaults to empty string in development (proxied by Vite)
// In production on Vercel, set VITE_API_BASE_URL to your backend host (e.g., https://your-backend.onrender.com)
const RAW_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';
const BACKEND_BASE = RAW_BASE_URL.replace(/\/+$/, '');
const API_BASE = `${BACKEND_BASE}/api/v1`;

function resolveUrl(endpoint) {
  if (endpoint.startsWith('http://') || endpoint.startsWith('https://')) {
    return endpoint;
  }
  if (!BACKEND_BASE) {
    return endpoint;
  }
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  if (cleanEndpoint.startsWith(BACKEND_BASE)) {
    return cleanEndpoint;
  }
  return `${BACKEND_BASE}${cleanEndpoint}`;
}

function isJwtToken(value) {
  return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(String(value || '').trim());
}

async function buildAuthHeaders(customHeaders = {}, forceRefreshFirebase = false) {
  const merged = {
    'Content-Type': 'application/json',
    ...customHeaders,
  };

  const rawAuth = merged.Authorization || merged.authorization;
  if (typeof rawAuth === 'string' && rawAuth.startsWith('Bearer ')) {
    const passedToken = rawAuth.slice(7).trim();
    if (passedToken && !isJwtToken(passedToken) && !merged['X-Sms-Session']) {
      merged['X-Sms-Session'] = passedToken;
    }
  }

  const firebaseToken = await getCurrentFirebaseToken(forceRefreshFirebase);
  if (firebaseToken) {
    merged.Authorization = `Bearer ${firebaseToken}`;
  }

  return merged;
}

async function fetchJson(endpoint, options = {}, hasRetriedAuth = false) {
  const url = resolveUrl(endpoint);
  try {
    const { headers: customHeaders, ...restOptions } = options;
    const headers = await buildAuthHeaders(customHeaders, hasRetriedAuth);

    const res = await fetch(url, {
      ...restOptions,
      headers,
    });

    if (res.status === 401 && !hasRetriedAuth) {
      const refreshedToken = await getCurrentFirebaseToken(true);
      if (refreshedToken) {
        return fetchJson(endpoint, options, true);
      }
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const message = errBody.detail || errBody.message || `HTTP Error ${res.status}`;
      const error = new Error(message);
      error.status = res.status;
      error.code = errBody.code || '';
      throw error;
    }

    return await res.json();
  } catch (err) {
    console.error(`API Error on ${url}:`, err);
    throw err;
  }
}

export const api = {
  getHealth: () => fetchJson('/health'),
  getBootstrapStatus: () => fetchJson(`${API_BASE}/auth/bootstrap-status`),
  bootstrapInitialAdmin: (secret = '') =>
    fetchJson(`${API_BASE}/auth/bootstrap-admin`, {
      method: 'POST',
      body: JSON.stringify({ secret }),
    }),
  getAuthMe: () => fetchJson(`${API_BASE}/auth/me`),
  updateAuthMe: (payload) =>
    fetchJson(`${API_BASE}/auth/me`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getAdminOverview: () => fetchJson(`${API_BASE}/admin/overview`),
  getAdminUsers: (query = '') =>
    fetchJson(`${API_BASE}/admin/users${query ? `?q=${encodeURIComponent(query)}` : ''}`),
  updateAdminUserStatus: (uid, status) =>
    fetchJson(`${API_BASE}/admin/users/${encodeURIComponent(uid)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  updateAdminUserRole: (uid, role) =>
    fetchJson(`${API_BASE}/admin/users/${encodeURIComponent(uid)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  getAdminSubscribers: () => fetchJson(`${API_BASE}/admin/subscribers`),
  sendAdminEmergencyBroadcast: (payload, idempotencyKey) =>
    fetchJson(`${API_BASE}/admin/emergency-broadcast`, {
      method: 'POST',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : {},
      body: JSON.stringify(payload),
    }),
  getAdminSettings: () => fetchJson(`${API_BASE}/admin/settings`),
  updateAdminSettings: (payload) =>
    fetchJson(`${API_BASE}/admin/settings`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getAdminAuditLogs: () => fetchJson(`${API_BASE}/admin/audit-logs`),
  getUserOverview: () => fetchJson(`${API_BASE}/user/overview`),
  getPublicAdvisories: () => fetchJson(`${API_BASE}/advisories`),
  getDashboardSummary: () => fetchJson(`${API_BASE}/dashboard/summary`),
  getLocations: () => fetchJson(`${API_BASE}/locations`),
  getRiskAssessments: () => fetchJson(`${API_BASE}/risk`),
  getThreats: (activeOnly = true) => fetchJson(`${API_BASE}/threats?active_only=${activeOnly}`),
  getAlerts: () => fetchJson(`${API_BASE}/alerts`),
  acknowledgeAlert: (id, payload) => fetchJson(`${API_BASE}/alerts/${id}/acknowledge`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  resolveAlert: (id, payload) => fetchJson(`${API_BASE}/alerts/${id}/resolve`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  calculateWhatIfRisk: (payload) => fetchJson(`${API_BASE}/risk/calculate`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  getSimulationScenarios: () => fetchJson(`${API_BASE}/simulation/scenarios`),
  estimateAreaImpact: (payload) => fetchJson(`${API_BASE}/simulation/impact-estimate`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  injectSimulationScenario: (payload) => fetchJson(`${API_BASE}/simulation/scenario`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  resetSimulation: () => fetchJson(`${API_BASE}/simulation/reset`, {
    method: 'POST',
  }),
  getMlModelInfo: () => fetchJson(`${API_BASE}/risk/model-info`),
  getWeatherStatus: (locationId) => fetchJson(`${API_BASE}/weather/status${locationId ? `?location_id=${locationId}` : ''}`),
  getWeatherReadings: (locationId) => fetchJson(`${API_BASE}/weather${locationId ? `?location_id=${locationId}` : ''}`),
  getWeather: (lat, lon, locationId) => {
    const params = new URLSearchParams();
    if (lat !== undefined && lat !== null) params.append('lat', lat);
    if (lon !== undefined && lon !== null) params.append('lon', lon);
    if (locationId) params.append('location_id', locationId);
    return fetchJson(`/api/weather?${params.toString()}`);
  },
  estimateFloodRisk: (payload) => fetchJson('/api/risk/estimate', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  syncWeather: (locationId) => fetchJson(`${API_BASE}/weather/sync${locationId ? `/${locationId}` : ''}`, {
    method: 'POST',
  }),
  getRiskAlerts: (locationId) => fetchJson(`${API_BASE}/risk-alerts${locationId ? `?location_id=${locationId}` : ''}`),
  getRiskAlertStatus: () => fetchJson(`${API_BASE}/risk-alerts/status`),
  getRiskHistory: ({ locationId, hours, limit } = {}) => {
    const params = new URLSearchParams();
    if (locationId) params.append('location_id', locationId);
    if (hours) params.append('hours', hours);
    if (limit) params.append('limit', limit);
    const qs = params.toString();
    return fetchJson(`${API_BASE}/risk-history${qs ? `?${qs}` : ''}`);
  },
  registerNotificationToken: (payload) => fetchJson(`${API_BASE}/notifications/register`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }),

  // Advanced Intelligence Extensions
  getDigitalTwinTopology: (locationId, lat, lon) => {
    const params = new URLSearchParams();
    if (locationId) params.append('location_id', locationId);
    if (lat) params.append('lat', lat);
    if (lon) params.append('lon', lon);
    const qs = params.toString();
    return fetchJson(`${API_BASE}/intelligence/twin/topology${qs ? `?${qs}` : ''}`);
  },
  runWhatIfScenario: (payload) => fetchJson(`${API_BASE}/intelligence/simulation/what-if`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  searchLocations: (query) => fetchJson(`${API_BASE}/intelligence/geocode?q=${encodeURIComponent(query)}`),
  reverseGeocode: (lat, lon) => fetchJson(`${API_BASE}/intelligence/reverse-geocode?lat=${lat}&lon=${lon}`),
  getLiveGpsAnalysis: (lat, lon, accuracy = null, source = 'live_gps') => {
    const params = new URLSearchParams();
    params.append('lat', lat);
    params.append('lon', lon);
    if (accuracy !== null && accuracy !== undefined) params.append('accuracy', accuracy);
    if (source) params.append('source', source);
    return fetchJson(`${API_BASE}/intelligence/live-gps-analysis?${params.toString()}`);
  },
  assessLocation: ({ latitude, longitude, accuracy = null, name = '', source = 'map_selection' }) =>
    fetchJson(`${API_BASE}/location/assess`, {
      method: 'POST',
      body: JSON.stringify({ latitude, longitude, accuracy, name, source }),
    }),
  getUserPreferences: (profileId = 'default') =>
    fetchJson(`${API_BASE}/user/preferences`, {
      headers: profileId ? { 'X-Preference-Profile': profileId } : {},
    }),
  saveUserPreferences: (preferences, profileId = 'default') =>
    fetchJson(`${API_BASE}/user/preferences`, {
      method: 'PUT',
      headers: profileId ? { 'X-Preference-Profile': profileId } : {},
      body: JSON.stringify(preferences),
    }),
  getUserMonitoredLocations: () => fetchJson(`${API_BASE}/intelligence/user-locations`),
  addUserMonitoredLocation: (payload) => fetchJson(`${API_BASE}/intelligence/user-locations`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  deleteUserMonitoredLocation: (locId) => fetchJson(`${API_BASE}/intelligence/user-locations/${locId}`, {
    method: 'DELETE',
  }),
  askAiAssistant: (query, locationId) => fetchJson(`${API_BASE}/intelligence/assistant/query`, {
    method: 'POST',
    body: JSON.stringify({ query, location_id: locationId }),
  }),
  getSatelliteScenes: () => fetchJson(`${API_BASE}/intelligence/satellite/scenes`),
  getCommunityReports: (statusFilter) =>
    fetchJson(`${API_BASE}/intelligence/community/reports${statusFilter ? `?status_filter=${statusFilter}` : ''}`),
  getCommunityReportsScoped: (scope = 'public', statusFilter = '') => {
    const params = new URLSearchParams();
    if (scope) params.append('scope', scope);
    if (statusFilter) params.append('status_filter', statusFilter);
    const qs = params.toString();
    return fetchJson(`${API_BASE}/intelligence/community/reports${qs ? `?${qs}` : ''}`);
  },
  submitCommunityReport: (payload) => fetchJson(`${API_BASE}/intelligence/community/reports`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  moderateCommunityReport: (reportId, payload) => fetchJson(`${API_BASE}/intelligence/community/reports/${reportId}/moderate`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  }),
  getEmergencyIntelligence: (lat, lon) => fetchJson(`${API_BASE}/intelligence/emergency/intelligence?lat=${lat || 12.9716}&lon=${lon || 77.5946}`),
  getInfrastructureImpact: (riskScore) => fetchJson(`${API_BASE}/intelligence/impact/assessment?risk_score=${riskScore || 75}`),
  getRankedHotspots: () => fetchJson(`${API_BASE}/intelligence/hotspots`),
  getHistoricalEvents: () => fetchJson(`${API_BASE}/intelligence/history/events`),
  getAdminSystemOverview: () => fetchJson(`${API_BASE}/intelligence/admin/system-overview`),

  // TextBee Automatic SMS Flood Alert Endpoints
  getSmsCountryCodes: () => fetchJson(`${API_BASE}/sms/country-codes`),
  getSmsAuthStatus: (token) =>
    fetchJson(`${API_BASE}/sms/auth/status`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  claimSmsAdminPasscode: (passcode) =>
    fetchJson(`${API_BASE}/sms/auth/admin-claim`, {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),
  loginSmsAdminPasscode: (passcode) =>
    fetchJson(`${API_BASE}/sms/auth/admin-login`, {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),
  registerSmsSubscriber: (payload, token) =>
    fetchJson(`${API_BASE}/sms/register`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  requestSmsVerificationOtp: (subscriberId, token) =>
    fetchJson(`${API_BASE}/sms/verify/request`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify({ subscriberId }),
    }),
  confirmSmsVerificationOtp: (subscriberId, code, token) =>
    fetchJson(`${API_BASE}/sms/verify/confirm`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify({ subscriberId, code }),
    }),
  getSmsProfile: (token) =>
    fetchJson(`${API_BASE}/sms/profile`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  updateSmsProfile: (payload, token) =>
    fetchJson(`${API_BASE}/sms/profile`, {
      method: 'PUT',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  addSmsSubscription: (payload, token) =>
    fetchJson(`${API_BASE}/sms/subscriptions`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  removeSmsSubscription: (subId, token) =>
    fetchJson(`${API_BASE}/sms/subscriptions/${encodeURIComponent(subId)}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  getSmsDashboard: (token) =>
    fetchJson(`${API_BASE}/sms/dashboard`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  checkSmsGatewayHealth: (token) =>
    fetchJson(`${API_BASE}/sms/gateway-check`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  sendTestSms: (payload, token) =>
    fetchJson(`${API_BASE}/sms/test-sms`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  testCriticalSmsSimulation: (stationId, token) =>
    fetchJson(`${API_BASE}/sms/test-critical-simulation`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify({ stationId }),
    }),
  syncSmsDeliveryStatus: (token) =>
    fetchJson(`${API_BASE}/sms/sync-status`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  updateSmsConfig: (payload, token) =>
    fetchJson(`${API_BASE}/sms/config`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  logoutSmsSession: (token) =>
    fetchJson(`${API_BASE}/sms/logout`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),

  // Smart Emergency Flood Alert Approval System
  getEmergencyAlerts: (token, filter = 'all') =>
    fetchJson(`${API_BASE}/emergency-alerts?filter=${encodeURIComponent(filter)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  approveEmergencyAlert: (alertId, token, payload = {}, idempotencyKey) =>
    fetchJson(`${API_BASE}/emergency-alerts/${encodeURIComponent(alertId)}/approve`, {
      method: 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify(payload),
    }),
  dismissEmergencyAlert: (alertId, token) =>
    fetchJson(`${API_BASE}/emergency-alerts/${encodeURIComponent(alertId)}/dismiss`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  retryEmergencyAlert: (alertId, token, payload = {}) =>
    fetchJson(`${API_BASE}/emergency-alerts/${encodeURIComponent(alertId)}/retry`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(payload),
    }),
  syncEmergencyAlertsStatus: (token) =>
    fetchJson(`${API_BASE}/emergency-alerts/sync-status`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),

  // IoT Sensor Data Monitoring API
  getSensorOverview: ({ mode = 'live', category = '', locationId = '', includeInactive = false } = {}) => {
    const params = new URLSearchParams();
    params.append('mode', mode);
    if (category) params.append('category', category);
    if (locationId) params.append('locationId', locationId);
    if (includeInactive) params.append('includeInactive', 'true');
    return fetchJson(`${API_BASE}/sensors/overview?${params.toString()}`);
  },
  getSensorHistory: (sensorId, { mode = 'live', range = '24h', from = '', to = '' } = {}) => {
    const params = new URLSearchParams();
    params.append('mode', mode);
    params.append('range', range);
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    return fetchJson(`${API_BASE}/sensors/${encodeURIComponent(sensorId)}/history?${params.toString()}`);
  },
  compareSensors: (sensorIds = [], { mode = 'live', range = '24h', from = '', to = '' } = {}) => {
    const params = new URLSearchParams();
    params.append('ids', sensorIds.join(','));
    params.append('mode', mode);
    params.append('range', range);
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    return fetchJson(`${API_BASE}/sensors/compare?${params.toString()}`);
  },
  getSensorAlerts: ({ mode = 'live', severity = '' } = {}) => {
    const params = new URLSearchParams();
    params.append('mode', mode);
    if (severity) params.append('severity', severity);
    return fetchJson(`${API_BASE}/sensors/alerts?${params.toString()}`);
  },
  registerSensor: (payload) =>
    fetchJson(`${API_BASE}/sensors`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSensor: (sensorId, payload) =>
    fetchJson(`${API_BASE}/sensors/${encodeURIComponent(sensorId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSensor: (sensorId, { mode = 'live', soft = false } = {}) =>
    fetchJson(
      `${API_BASE}/sensors/${encodeURIComponent(sensorId)}?mode=${encodeURIComponent(mode)}&soft=${soft ? 'true' : 'false'}`,
      { method: 'DELETE' }
    ),
  ingestLiveSensorReading: (payload) =>
    fetchJson(`${API_BASE}/sensors/ingest`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

