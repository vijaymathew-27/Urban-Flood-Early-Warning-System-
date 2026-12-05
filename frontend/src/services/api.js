// Centralized API client for Urban Flood Early Warning System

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

async function fetchJson(endpoint, options = {}) {
  const url = resolveUrl(endpoint);
  try {
    const res = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const message = errBody.detail || errBody.message || `HTTP Error ${res.status}`;
      throw new Error(message);
    }

    return await res.json();
  } catch (err) {
    console.error(`API Error on ${url}:`, err);
    throw err;
  }
}

export const api = {
  getHealth: () => fetchJson('/health'),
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
  getLiveGpsAnalysis: (lat, lon, accuracy = null) => {
    const params = new URLSearchParams();
    params.append('lat', lat);
    params.append('lon', lon);
    if (accuracy !== null && accuracy !== undefined) params.append('accuracy', accuracy);
    return fetchJson(`${API_BASE}/intelligence/live-gps-analysis?${params.toString()}`);
  },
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
  getCommunityReports: (statusFilter) => fetchJson(`${API_BASE}/intelligence/community/reports${statusFilter ? `?status_filter=${statusFilter}` : ''}`),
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
};
