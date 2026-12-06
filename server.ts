import path from 'node:path';
import crypto from 'node:crypto';
import express, { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { store } from './server/store.js';
import { smsService, SUPPORTED_COUNTRY_CODES } from './server/smsService.js';
import { preferencesService } from './server/preferencesService.js';
import {
  firebaseAdminProjectId,
  isOwnerAdminEmail,
  userProfileStore,
  VerifiedFirebaseUser,
  verifyFirebaseBearerHeader,
} from './server/firebaseAuth.js';
import type { PersistedUserProfile } from './server/types.js';
import {
  calculateRiskFactors,
  MODEL_METADATA,
  riskEngine,
} from './server/riskEngine.js';
import {
  getWeatherForCoordinates,
  syncAllLocationsWeather,
  syncWeatherForLocation,
} from './server/weatherService.js';
import {
  answerAssistantQuery,
  executeWhatIfScenario,
  getAdminSystemOverview,
  getDigitalTwinTopology,
  getEmergencyIntelligence,
  getHistoricalFloodEvents,
  getInfrastructureImpact,
  getLiveGpsAnalysis,
  getRankedHotspots,
  reverseGeocodeCoordinates,
  searchGlobalLocations,
} from './server/intelligenceService.js';
import { sensorService } from './server/sensorService.js';

interface AuthedRequest extends Request {
  firebaseUser?: VerifiedFirebaseUser;
  userProfile?: PersistedUserProfile;
}

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const PROJECT_NAME = process.env.PROJECT_NAME || 'Urban Flood Early Warning System';
const API_V1 = '/api/v1';

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // ---------------------------------------------------------------------------
  // Top-level & v1 Health endpoints
  // ---------------------------------------------------------------------------
  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      backend: 'UP',
      database: 'UP',
      demo_mode: true,
      notice: 'DEMO / SIMULATED DATASET ENABLED',
    });
  });

  app.get(`${API_V1}/health`, (_req: Request, res: Response) => {
    const settings = store.getPlatformSettings();
    res.json({
      status: settings.maintenanceMode ? 'maintenance' : 'healthy',
      timestamp: new Date().toISOString(),
      project: PROJECT_NAME,
      environment: process.env.NODE_ENV || 'development',
      maintenance_mode: settings.maintenanceMode,
      maintenance_banner: settings.maintenanceBanner,
      components: {
        backend_server: { status: 'UP', version: '2.0.0' },
        database: { status: 'UP', type: 'in-memory' },
        firebase_auth: { status: firebaseAdminProjectId ? 'CONFIGURED' : 'UNAVAILABLE' },
        data_source_mode: {
          demo_mode: true,
          label: 'DEMO / SIMULATED DATASET',
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Firebase ID Token Verification & Active-User RBAC Middleware
  // ---------------------------------------------------------------------------
  const isPublicApiRoute = (req: Request): boolean => {
    const fullPath = `${req.baseUrl || ''}${req.path || ''}`.replace(/\/+$/, '') || '/';
    if (fullPath === '/health' || fullPath === `${API_V1}/health`) return true;
    if (fullPath === `${API_V1}/auth/bootstrap-status` && req.method === 'GET') return true;
    if (fullPath === `${API_V1}/sms/country-codes` && req.method === 'GET') return true;
    if (fullPath === `${API_V1}/sms/webhook` && req.method === 'POST') return true;
    if (fullPath === `${API_V1}/sms/logout` && req.method === 'POST') return true;
    if (fullPath === `${API_V1}/user/preferences` && req.method === 'GET') return true;
    if (fullPath === `${API_V1}/sensors/ingest` && req.method === 'POST' && Boolean(req.headers['x-sensor-key'])) return true;
    return false;
  };

  app.use('/api', async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const authResult = await verifyFirebaseBearerHeader(req.headers.authorization);
    if (authResult.ok) {
      req.firebaseUser = authResult.user;
      const fullPath = `${req.baseUrl || ''}${req.path || ''}`.replace(/\/+$/, '') || '/';
      const existingProfile = userProfileStore.getByUid(authResult.user.uid);
      if (existingProfile?.accountStatus === 'deactivated') {
        res.status(403).json({
          detail: 'Your account has been deactivated by an administrator. Contact support for assistance.',
          code: 'account_deactivated',
        });
        return;
      }

      if (!existingProfile && !isOwnerAdminEmail(authResult.user.email)) {
        const settings = store.getPlatformSettings();
        if (!settings.publicRegistrationEnabled) {
          res.status(403).json({
            detail: 'New public user registration is currently disabled by an administrator.',
            code: 'registration_disabled',
          });
          return;
        }
      }

      if (fullPath !== `${API_V1}/auth/bootstrap-admin`) {
        req.userProfile = userProfileStore.upsertFromToken(authResult.user);
      } else if (existingProfile) {
        req.userProfile = existingProfile;
      }

      next();
      return;
    }

    if (isPublicApiRoute(req)) {
      next();
      return;
    }

    res.status(authResult.statusCode).json({
      detail: authResult.error,
      code: authResult.reason,
    });
  });

  const requireAdmin = (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.firebaseUser || !req.userProfile) {
      res.status(401).json({ detail: 'Authentication required.' });
      return;
    }
    if (req.userProfile.accountStatus === 'deactivated') {
      res.status(403).json({ detail: 'Account deactivated. Contact support for assistance.' });
      return;
    }
    if (req.userProfile.role !== 'admin') {
      res.status(403).json({
        detail: 'Administrator privileges required to perform this action.',
        code: 'admin_required',
      });
      return;
    }
    next();
  };

  // ---------------------------------------------------------------------------
  // Initial Admin Bootstrap Status & One-Time Setup + User Profile Sync
  // ---------------------------------------------------------------------------
  app.get(`${API_V1}/auth/bootstrap-status`, (_req: Request, res: Response) => {
    const status = userProfileStore.getBootstrapStatus();
    const settings = store.getPlatformSettings();
    res.json({
      ...status,
      publicRegistrationEnabled: settings.publicRegistrationEnabled,
    });
  });

  app.post(`${API_V1}/auth/bootstrap-admin`, (req: AuthedRequest, res: Response) => {
    const fbUser = req.firebaseUser;
    if (!fbUser) {
      res.status(401).json({ detail: 'Firebase authentication required.' });
      return;
    }
    const providedSecret =
      typeof req.body?.bootstrapSecret === 'string' ? req.body.bootstrapSecret : '';
    const result = userProfileStore.bootstrapInitialAdmin(fbUser, providedSecret);
    if (!result.ok || !result.user) {
      res.status(result.statusCode || 403).json({ detail: result.error });
      return;
    }

    req.userProfile = result.user;
    store.auditLogs.push({
      id: store.auditLogs.length + 1,
      action_type: 'INITIAL_ADMIN_BOOTSTRAPPED',
      actor: result.user.email || result.user.uid,
      details: 'Primary administrator account established via one-time server bootstrap.',
      timestamp: new Date().toISOString(),
    });

    res.json({
      success: true,
      user: result.user,
    });
  });

  app.get(`${API_V1}/auth/me`, (req: AuthedRequest, res: Response) => {
    const fbUser = req.firebaseUser;
    if (!fbUser) {
      res.status(401).json({ detail: 'Firebase authentication required.' });
      return;
    }
    const profile = req.userProfile || userProfileStore.upsertFromToken(fbUser);
    const linkedSubscriber = smsService.getSubscriberByFirebaseUid(fbUser.uid);
    const preferences = preferencesService.getPreferences(`firebase:${fbUser.uid}`);
    const settings = store.getPlatformSettings();
    res.json({
      user: profile,
      role: profile.role,
      isAdmin: profile.role === 'admin',
      linkedSubscriber,
      preferences,
      platformFlags: {
        publicReportingEnabled: settings.publicReportingEnabled,
        maintenanceMode: settings.maintenanceMode,
        maintenanceBanner: settings.maintenanceBanner,
      },
    });
  });

  app.put(`${API_V1}/auth/me`, (req: AuthedRequest, res: Response) => {
    const fbUser = req.firebaseUser;
    if (!fbUser) {
      res.status(401).json({ detail: 'Firebase authentication required.' });
      return;
    }
    const displayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName : undefined;
    const profile = userProfileStore.upsertFromToken(fbUser, { displayName });
    res.json({
      success: true,
      user: profile,
    });
  });

  // ---------------------------------------------------------------------------
  // Direct Weather & Stage 5 Risk Estimation endpoints (Read/Compute)
  // ---------------------------------------------------------------------------
  app.get('/api/weather', async (req: Request, res: Response) => {
    let lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
    let lon = req.query.lon !== undefined ? Number(req.query.lon) : undefined;
    const locationId =
      req.query.location_id !== undefined ? Number(req.query.location_id) : undefined;
    let locName: string | null = null;

    if ((lat === undefined || lon === undefined || Number.isNaN(lat) || Number.isNaN(lon)) && locationId) {
      const loc = store.locations.find((l) => l.id === locationId);
      if (loc) {
        lat = loc.latitude;
        lon = loc.longitude;
        locName = loc.name;
      }
    }

    if (lat === undefined || lon === undefined || Number.isNaN(lat) || Number.isNaN(lon)) {
      res.status(400).json({
        detail: 'Latitude and longitude are required query parameters (e.g. ?lat=12.97&lon=77.59).',
      });
      return;
    }

    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({
        detail:
          'Invalid coordinates. Latitude must be between -90 and 90, and longitude between -180 and 180.',
      });
      return;
    }

    try {
      const payload = await getWeatherForCoordinates(lat, lon, locName);
      res.json(payload);
    } catch {
      res.status(503).json({ detail: 'Weather data is temporarily unavailable.' });
    }
  });

  app.get('/api/risk/estimate', (req: Request, res: Response) => {
    const rainfall = Number(req.query.rainfall ?? 0);
    const forecast = Number(req.query.forecast ?? 0);
    const humidity = Number(req.query.humidity ?? 50);
    const condition = String(req.query.condition ?? 'Clear');
    res.json(riskEngine.calculateEstimatedFloodRisk(rainfall, forecast, humidity, condition));
  });

  app.post('/api/risk/estimate', (req: Request, res: Response) => {
    const body = req.body || {};
    const currRf = Number(body.current_rainfall ?? body.rainfall ?? 0);
    const fcRf = Number(body.forecast_rainfall ?? body.forecast ?? 0);
    const hum = Number(body.humidity ?? 50);
    const cond = String(body.weather_condition ?? body.condition ?? 'Clear');
    res.json(riskEngine.calculateEstimatedFloodRisk(currRf, fcRf, hum, cond));
  });

  // ---------------------------------------------------------------------------
  // Dashboard Summary & Public Advisories / User Overview
  // ---------------------------------------------------------------------------
  app.get(`${API_V1}/dashboard/summary`, (_req: Request, res: Response) => {
    res.json(store.getDashboardSummary());
  });

  app.get(`${API_V1}/advisories`, (_req: Request, res: Response) => {
    const summary = store.getDashboardSummary();
    const stations = store.getAllLocationsWithStatus();
    const settings = store.getPlatformSettings();
    const verifiedReports = store
      .getCommunityReportsScoped({ isAdmin: false, scope: 'public' })
      .slice(0, 12);
    const publishedAlerts = smsService
      .getEmergencyAlertsState({ isAdmin: false, filter: 'sms_sent' })
      .history.slice(0, 10);

    const highOrCriticalZones = stations.filter(
      (s) => s.current_risk_level === 'CRITICAL' || s.current_risk_level === 'HIGH'
    );

    const advisories = [
      ...summary.active_threats.map((t) => ({
        id: `threat-${t.id}`,
        locationName: t.location_name || `Zone #${t.location_id}`,
        riskLevel: t.severity || 'CRITICAL',
        riskScore: Math.round(t.initial_risk_score || 85),
        message: t.trigger_reason,
        issuedAt: t.detected_at || t.created_at,
      })),
      ...highOrCriticalZones.map((s) => ({
        id: `station-${s.id}`,
        locationName: s.name,
        riskLevel: s.current_risk_level || 'HIGH',
        riskScore: Math.round(s.current_risk_score || 70),
        message: `Water level at ${s.current_water_level_cm ?? 0} cm (danger mark ${s.danger_water_level_cm} cm), rainfall ${s.current_rainfall_rate_mm_h ?? 0} mm/h.`,
        issuedAt: s.weather_last_updated || summary.generated_at,
      })),
    ].slice(0, 16);

    res.json({
      timestamp: new Date().toISOString(),
      overall_risk_level: summary.overall_city_risk_level,
      overall_risk_score: summary.overall_city_risk_score,
      maintenanceMode: settings.maintenanceMode,
      maintenanceMessage: settings.maintenanceBanner || '',
      advisories,
      active_threats: summary.active_threats,
      elevated_zones: highOrCriticalZones.map((s) => ({
        id: s.id,
        name: s.name,
        zone_code: s.zone_code,
        risk_level: s.current_risk_level,
        risk_score: s.current_risk_score,
        rainfall_mm_h: s.current_rainfall_rate_mm_h,
      })),
      verified_reports: verifiedReports,
      published_emergency_alerts: publishedAlerts,
    });
  });

  app.get(`${API_V1}/user/overview`, (req: AuthedRequest, res: Response) => {
    const uid = req.firebaseUser?.uid;
    const isAdmin = req.userProfile?.role === 'admin';
    const summary = store.getDashboardSummary();
    const myLocations = store.getUserLocationsForUser(uid);
    const myReports = store.getCommunityReportsScoped({
      isAdmin,
      uid,
      scope: 'mine',
    });
    const verifiedReports = store.getCommunityReportsScoped({
      isAdmin,
      uid,
      scope: 'public',
    });
    const alertsState = smsService.getEmergencyAlertsState({
      isAdmin,
      firebaseUid: uid,
    });
    const linkedSubscriber = uid ? smsService.getSubscriberByFirebaseUid(uid) : null;
    const advisories = summary.active_threats.slice(0, 6).map((t) => ({
      id: `threat-${t.id}`,
      locationName: t.location_name || `Zone #${t.location_id}`,
      riskLevel: t.severity || 'HIGH',
      riskScore: Math.round(t.initial_risk_score || 80),
      message: t.trigger_reason,
      issuedAt: t.detected_at || t.created_at,
    }));

    res.json({
      profile: req.userProfile,
      cityRisk: {
        level: summary.overall_city_risk_level,
        score: summary.overall_city_risk_score,
        peakRainfallMmH: summary.peak_rainfall_intensity_mmh,
        activeThreatsCount: summary.active_threats.length,
        lastUpdated: summary.last_updated_human,
      },
      savedLocationsCount: myLocations.length,
      savedLocations: myLocations.slice(0, 6),
      myReportsCount: myReports.length,
      recentMyReports: myReports.slice(0, 5),
      verifiedPublicReportsCount: verifiedReports.length,
      advisories,
      recentAdvisories: summary.active_threats.slice(0, 5),
      recentEmergencyNotifications: alertsState.history.slice(0, 6),
      smsSummary: linkedSubscriber
        ? {
            maskedPhone: linkedSubscriber.maskedPhone,
            verified: linkedSubscriber.verified,
            enabled: linkedSubscriber.enabled,
            subscriptionsCount: linkedSubscriber.subscriptions?.length || 0,
          }
        : null,
    });
  });

  // ---------------------------------------------------------------------------
  // Locations CRUD (Reads open to authenticated users; Mutations ADMIN-ONLY)
  // ---------------------------------------------------------------------------
  app.get(`${API_V1}/locations`, (_req: Request, res: Response) => {
    res.json(store.getAllLocationsWithStatus());
  });

  app.post(`${API_V1}/locations`, requireAdmin, (req: Request, res: Response) => {
    const created = store.addLocation(req.body || {});
    res.status(201).json(created);
  });

  app.get(`${API_V1}/locations/:id`, (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const loc = store.getAllLocationsWithStatus().find((l) => l.id === id);
    if (!loc) {
      res.status(404).json({ detail: `Location ${id} not found` });
      return;
    }
    res.json(loc);
  });

  app.put(`${API_V1}/locations/:id`, requireAdmin, (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const updated = store.updateLocation(id, req.body || {});
    if (!updated) {
      res.status(404).json({ detail: `Location ${id} not found` });
      return;
    }
    res.json(updated);
  });

  app.delete(`${API_V1}/locations/:id`, requireAdmin, (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!store.deleteLocation(id)) {
      res.status(404).json({ detail: `Location ${id} not found` });
      return;
    }
    res.status(204).send();
  });

  // ---------------------------------------------------------------------------
  // Weather v1 endpoints (Reads open; Telemetry Ingestion / Sync ADMIN-ONLY)
  // ---------------------------------------------------------------------------
  app.get(`${API_V1}/weather`, (req: Request, res: Response) => {
    const locationId =
      req.query.location_id !== undefined ? Number(req.query.location_id) : undefined;
    const list = [...store.weatherReadings]
      .filter((r) => !locationId || r.location_id === locationId)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 20);
    res.json(list);
  });

  app.get(`${API_V1}/weather/live`, async (req: Request, res: Response) => {
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : 12.9716;
    const lon = req.query.lon !== undefined ? Number(req.query.lon) : 77.5946;
    const locationId =
      req.query.location_id !== undefined ? Number(req.query.location_id) : undefined;
    const loc = locationId ? store.locations.find((l) => l.id === locationId) : null;
    try {
      const payload = await getWeatherForCoordinates(
        loc ? loc.latitude : lat,
        loc ? loc.longitude : lon,
        loc?.name
      );
      res.json(payload);
    } catch {
      res.status(503).json({ detail: 'Weather data is temporarily unavailable.' });
    }
  });

  app.get(`${API_V1}/weather/status`, (req: Request, res: Response) => {
    const locationId =
      req.query.location_id !== undefined ? Number(req.query.location_id) : undefined;
    res.json(store.getWeatherStatus(locationId));
  });

  app.post(`${API_V1}/weather`, requireAdmin, (req: Request, res: Response) => {
    const reading = store.recordWeatherReading(req.body || {});
    if (!reading) {
      res.status(404).json({ detail: 'Location not found' });
      return;
    }
    res.status(201).json(reading);
  });

  app.post(`${API_V1}/weather/sync/:locationId`, requireAdmin, async (req: Request, res: Response) => {
    const locationId = Number(req.params.locationId);
    const loc = store.locations.find((l) => l.id === locationId);
    if (!loc) {
      res.status(404).json({ detail: 'Location not found' });
      return;
    }
    const { reading } = await syncWeatherForLocation(loc);
    res.json(reading);
  });

  app.post(`${API_V1}/weather/sync`, requireAdmin, async (_req: Request, res: Response) => {
    const result = await syncAllLocationsWeather();
    res.json(result);
  });

  // ---------------------------------------------------------------------------
  // Rainfall & Water Levels
  // ---------------------------------------------------------------------------
  app.get(`${API_V1}/rainfall`, (req: Request, res: Response) => {
    const locationId =
      req.query.location_id !== undefined ? Number(req.query.location_id) : undefined;
    const limit = Number(req.query.limit ?? 50);
    const list = [...store.rainfallReadings]
      .filter((r) => !locationId || r.location_id === locationId)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);
    res.json(list);
  });

  app.post(`${API_V1}/rainfall`, requireAdmin, (req: Request, res: Response) => {
    const reading = store.recordRainfallReading(req.body || {});
    if (!reading) {
      res.status(404).json({ detail: 'Location not found' });
      return;
    }
    res.status(201).json(reading);
  });

  app.get(`${API_V1}/water-levels`, (req: Request, res: Response) => {
    const locationId =
      req.query.location_id !== undefined ? Number(req.query.location_id) : undefined;
    const limit = Number(req.query.limit ?? 50);
    const list = [...store.waterLevelReadings]
      .filter((r) => !locationId || r.location_id === locationId)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);
    res.json(list);
  });

  app.post(`${API_V1}/water-levels`, requireAdmin, (req: Request, res: Response) => {
    const reading = store.recordWaterLevelReading(req.body || {});
    if (!reading) {
      res.status(404).json({ detail: 'Location not found' });
      return;
    }
    res.status(201).json(reading);
  });

  // ---------------------------------------------------------------------------
  // Flood Risk Engine endpoints
  // ---------------------------------------------------------------------------
  app.get(`${API_V1}/risk`, (req: Request, res: Response) => {
    const locationId =
      req.query.location_id !== undefined ? Number(req.query.location_id) : undefined;
    const locs = locationId
      ? store.locations.filter((l) => l.id === locationId)
      : store.locations;
    const results = locs
      .map((l) => store.getLatestRiskAssessment(l.id))
      .filter((r): r is NonNullable<typeof r> => r !== null);
    res.json(results);
  });

  app.get(`${API_V1}/risk/model-info`, (_req: Request, res: Response) => {
    res.json({ success: true, data: MODEL_METADATA });
  });

  app.get(`${API_V1}/risk/estimate`, (req: Request, res: Response) => {
    const rainfall = Number(req.query.rainfall ?? 0);
    const forecast = Number(req.query.forecast ?? 0);
    const humidity = Number(req.query.humidity ?? 50);
    const condition = String(req.query.condition ?? 'Clear');
    res.json(riskEngine.calculateEstimatedFloodRisk(rainfall, forecast, humidity, condition));
  });

  app.post(`${API_V1}/risk/estimate`, (req: Request, res: Response) => {
    const body = req.body || {};
    const currRf = Number(body.current_rainfall ?? body.rainfall ?? 0);
    const fcRf = Number(body.forecast_rainfall ?? body.forecast ?? 0);
    const hum = Number(body.humidity ?? 50);
    const cond = String(body.weather_condition ?? body.condition ?? 'Clear');
    res.json(riskEngine.calculateEstimatedFloodRisk(currRf, fcRf, hum, cond));
  });

  app.post(`${API_V1}/risk/calculate`, (req: Request, res: Response) => {
    const body = req.body || {};
    const result = calculateRiskFactors(
      {
        rainfall_rate_mm_h: Number(body.rainfall_rate_mm_h ?? 0),
        cumulative_3h_mm: Number(body.cumulative_3h_mm ?? 0),
        water_level_cm: Number(body.water_level_cm ?? 0),
        rate_of_rise_cm_h: Number(body.rate_of_rise_cm_h ?? 0),
      },
      {
        danger_water_level_cm: Number(body.danger_water_level_cm ?? 100),
        vulnerability_index: Number(body.vulnerability_index ?? 5),
      }
    );
    res.json({
      calculated_risk_score: result.score,
      risk_level: result.level,
      breakdown: result.breakdown,
    });
  });

  app.post(`${API_V1}/risk/evaluate/:locationId`, requireAdmin, (req: Request, res: Response) => {
    const id = Number(req.params.locationId);
    const assessment = store.evaluateLocationRisk(id);
    if (!assessment) {
      res.status(404).json({ detail: 'Location not found' });
      return;
    }
    res.json(assessment);
  });

  // ---------------------------------------------------------------------------
  // Threats & Alerts (Admin-only mutations)
  // ---------------------------------------------------------------------------
  app.get(`${API_V1}/threats`, (req: Request, res: Response) => {
    const activeOnly = String(req.query.active_only ?? 'true').toLowerCase() !== 'false';
    const locationId =
      req.query.location_id !== undefined ? Number(req.query.location_id) : undefined;
    const list = [...store.threats]
      .filter((t) => (!activeOnly || t.is_active) && (!locationId || t.location_id === locationId))
      .sort((a, b) => new Date(b.detected_at).getTime() - new Date(a.detected_at).getTime());
    res.json(list);
  });

  app.post(`${API_V1}/threats/evaluate/:locationId`, requireAdmin, (req: Request, res: Response) => {
    const id = Number(req.params.locationId);
    const loc = store.locations.find((l) => l.id === id);
    if (!loc) {
      res.status(404).json({ detail: 'Location not found' });
      return;
    }
    const threat = store.evaluateAutomaticThreatsForLocation(id);
    if (threat) {
      res.json({
        status: 'threat_flagged',
        threat_id: threat.id,
        threat_type: threat.threat_type,
        severity: threat.severity,
        reason: threat.trigger_reason,
      });
      return;
    }
    res.json({
      status: 'nominal',
      message: `No active threat conditions detected for ${loc.name}.`,
    });
  });

  app.get(`${API_V1}/alerts`, (req: Request, res: Response) => {
    const statusFilter = req.query.status ? String(req.query.status) : undefined;
    const severityFilter = req.query.severity ? String(req.query.severity) : undefined;
    const locationId =
      req.query.location_id !== undefined ? Number(req.query.location_id) : undefined;
    const limit = Number(req.query.limit ?? 50);

    const list = [...store.alerts]
      .filter((a) => (!statusFilter || a.status === statusFilter))
      .filter((a) => (!severityFilter || a.severity === severityFilter))
      .filter((a) => (!locationId || a.location_id === locationId))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, limit);
    res.json(list);
  });

  app.post(`${API_V1}/alerts/:id/acknowledge`, requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    const body = req.body || {};
    const actor = req.userProfile?.displayName || body.operator_name || 'Administrator';
    const updated = store.acknowledgeAlert(id, actor, body.notes);
    if (!updated) {
      res.status(404).json({ detail: 'Alert not found' });
      return;
    }
    res.json(updated);
  });

  app.post(`${API_V1}/alerts/:id/resolve`, requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    const body = req.body || {};
    const actor = req.userProfile?.displayName || body.operator_name || 'Administrator';
    const updated = store.resolveAlert(
      id,
      actor,
      body.resolution_notes || 'Resolved.'
    );
    if (!updated) {
      res.status(404).json({ detail: 'Alert not found' });
      return;
    }
    res.json(updated);
  });

  // ---------------------------------------------------------------------------
  // Stage 7 & 8: Risk Alerts & Risk History
  // ---------------------------------------------------------------------------
  app.get(`${API_V1}/risk-alerts`, (req: Request, res: Response) => {
    const locationId =
      req.query.location_id !== undefined ? Number(req.query.location_id) : undefined;
    const limit = Number(req.query.limit ?? 50);
    res.json(store.getRiskAlerts(locationId, limit));
  });

  app.get(`${API_V1}/risk-alerts/status`, (_req: Request, res: Response) => {
    res.json(store.getRiskAlertStatus());
  });

  app.post(`${API_V1}/notifications/register`, (_req: Request, res: Response) => {
    res.json({
      success: true,
      fcm_enabled: false,
      token_registered: false,
      message: 'In-app and TextBee SMS notifications remain active.',
    });
  });

  app.get(`${API_V1}/risk-history`, (req: Request, res: Response) => {
    const locationId =
      req.query.location_id !== undefined ? Number(req.query.location_id) : undefined;
    const hours = req.query.hours !== undefined ? Number(req.query.hours) : undefined;
    const limit = Number(req.query.limit ?? 500);
    res.json(store.getRiskHistory(locationId, hours, limit));
  });

  // ---------------------------------------------------------------------------
  // Simulation Controls (Global scenario injection / reset ADMIN-ONLY)
  // ---------------------------------------------------------------------------
  app.get(`${API_V1}/simulation/scenarios`, (_req: Request, res: Response) => {
    res.json(store.getAvailableScenarios());
  });

  app.post(`${API_V1}/simulation/impact-estimate`, (req: Request, res: Response) => {
    const b = req.body || {};
    try {
      const data = store.estimateAreaImpact({
        location_id: Number(b.location_id),
        rainfall_rate_mm_h: Number(b.rainfall_rate_mm_h ?? 40),
        cumulative_3h_mm: Number(b.cumulative_3h_mm ?? 50),
        water_level_cm: Number(b.water_level_cm ?? 100),
        rate_of_rise_cm_h: Number(b.rate_of_rise_cm_h ?? 20),
        affected_area_km2: Number(b.affected_area_km2 ?? 1),
      });
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(404).json({ detail: err?.message || 'Location not found' });
    }
  });

  app.post(`${API_V1}/simulation/scenario`, requireAdmin, (req: Request, res: Response) => {
    const b = req.body || {};
    try {
      const data = store.injectScenario(
        String(b.scenario || ''),
        b.location_id ? Number(b.location_id) : null
      );
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(400).json({ detail: err?.message || 'Invalid scenario' });
    }
  });

  app.post(`${API_V1}/simulation/reset`, requireAdmin, (_req: Request, res: Response) => {
    res.json({ success: true, data: store.resetToDryBaseline() });
  });

  // ---------------------------------------------------------------------------
  // Advanced Intelligence Extensions (/api/v1/intelligence/*)
  // ---------------------------------------------------------------------------
  app.get(`${API_V1}/intelligence/twin/topology`, (req: Request, res: Response) => {
    const locationId =
      req.query.location_id !== undefined ? Number(req.query.location_id) : undefined;
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
    const lon = req.query.lon !== undefined ? Number(req.query.lon) : undefined;
    res.json(getDigitalTwinTopology(locationId, lat, lon));
  });

  app.post(`${API_V1}/intelligence/simulation/what-if`, (req: Request, res: Response) => {
    res.json(executeWhatIfScenario(req.body || {}));
  });

  app.get(`${API_V1}/intelligence/geocode`, async (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      res.json({ results: [] });
      return;
    }
    res.json(await searchGlobalLocations(q));
  });

  app.get(`${API_V1}/intelligence/reverse-geocode`, async (req: Request, res: Response) => {
    const lat = Number(req.query.lat ?? 12.9716);
    const lon = Number(req.query.lon ?? 77.5946);
    res.json(await reverseGeocodeCoordinates(lat, lon));
  });

  app.get(`${API_V1}/intelligence/live-gps-analysis`, async (req: AuthedRequest, res: Response) => {
    const lat = Number(req.query.lat ?? 12.9716);
    const lon = Number(req.query.lon ?? 77.5946);
    if (Number.isNaN(lat) || Number.isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ detail: 'Invalid coordinates. Latitude (-90..90) and longitude (-180..180) required.' });
      return;
    }
    const accuracy =
      req.query.accuracy !== undefined ? Number(req.query.accuracy) : null;
    const source = typeof req.query.source === 'string' ? req.query.source : 'live_gps';
    const triggerSms = source === 'live_gps' || source === 'live_gps_alert';
    res.json(await getLiveGpsAnalysis(lat, lon, accuracy, { triggerSms, source }));
  });

  app.get(`${API_V1}/location/assess`, async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (Number.isNaN(lat) || Number.isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ detail: 'Valid latitude (-90..90) and longitude (-180..180) are required.' });
      return;
    }
    const accuracy = req.query.accuracy !== undefined ? Number(req.query.accuracy) : null;
    const source = typeof req.query.source === 'string' ? req.query.source : 'map_selection';
    res.json(await getLiveGpsAnalysis(lat, lon, accuracy, { triggerSms: false, source }));
  });

  app.post(`${API_V1}/location/assess`, async (req: Request, res: Response) => {
    const b = req.body || {};
    const lat = Number(b.latitude ?? b.lat);
    const lon = Number(b.longitude ?? b.lon);
    if (Number.isNaN(lat) || Number.isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ detail: 'Valid latitude (-90..90) and longitude (-180..180) are required.' });
      return;
    }
    const accuracy = b.accuracy !== undefined && b.accuracy !== null ? Number(b.accuracy) : null;
    const source = typeof b.source === 'string' ? b.source : 'map_selection';
    const result = await getLiveGpsAnalysis(lat, lon, accuracy, { triggerSms: false, source });
    if (b.name && typeof b.name === 'string' && b.name.trim()) {
      result.address = { ...result.address, custom_name: b.name.trim() } as typeof result.address & { custom_name?: string };
    }
    res.json(result);
  });

  // User UI/UX Theme & Glassmorphism Preferences (strictly scoped by authenticated Firebase UID)
  const resolvePreferenceProfile = (req: AuthedRequest): string => {
    if (req.firebaseUser?.uid) {
      return `firebase:${req.firebaseUser.uid}`;
    }
    return 'default';
  };

  app.get(`${API_V1}/user/preferences`, (req: AuthedRequest, res: Response) => {
    const profileKey = resolvePreferenceProfile(req);
    res.json({
      profile: profileKey,
      preferences: preferencesService.getPreferences(profileKey),
    });
  });

  app.put(`${API_V1}/user/preferences`, (req: AuthedRequest, res: Response) => {
    if (!req.firebaseUser?.uid) {
      res.status(401).json({ detail: 'Authentication required to save preferences.' });
      return;
    }
    const profileKey = resolvePreferenceProfile(req);
    const saved = preferencesService.setPreferences(profileKey, req.body || {});
    res.json({
      success: true,
      profile: profileKey,
      preferences: saved,
    });
  });

  app.get(`${API_V1}/intelligence/user-locations`, (req: AuthedRequest, res: Response) => {
    res.json(store.getUserLocationsForUser(req.firebaseUser?.uid));
  });

  app.post(`${API_V1}/intelligence/user-locations`, (req: AuthedRequest, res: Response) => {
    const actorName = req.userProfile?.displayName || req.firebaseUser?.name || req.firebaseUser?.email || 'Citizen';
    const loc = store.addUserLocation(req.body || {}, req.firebaseUser?.uid, actorName);
    res.json({
      message: 'Location saved successfully',
      location: { id: loc.id, name: loc.name },
    });
  });

  app.delete(`${API_V1}/intelligence/user-locations/:locId`, (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.locId);
    const result = store.deleteUserLocation(id, req.firebaseUser?.uid);
    if (result.forbidden) {
      res.status(403).json({ detail: 'You are not authorized to delete this saved location.' });
      return;
    }
    if (!result.ok) {
      res.status(404).json({ detail: 'Location not found' });
      return;
    }
    res.json({ message: `Location ${result.name} removed` });
  });

  app.post(`${API_V1}/intelligence/assistant/query`, async (req: AuthedRequest, res: Response) => {
    const query = String(req.body?.query || '');
    const locId = req.body?.location_id ? Number(req.body.location_id) : undefined;
    if (!query.trim()) {
      res.status(400).json({ detail: 'Query cannot be empty.' });
      return;
    }
    const mode = req.userProfile?.role === 'admin' ? 'admin' : 'user';
    res.json(await answerAssistantQuery(query, locId, mode));
  });

  app.get(`${API_V1}/intelligence/satellite/scenes`, (_req: Request, res: Response) => {
    res.json(store.satelliteScenes);
  });

  // Public Reports (Admin sees moderation queues; User sees own + verified public reports)
  app.get(`${API_V1}/intelligence/community/reports`, (req: AuthedRequest, res: Response) => {
    const statusFilter = req.query.status_filter ? String(req.query.status_filter) : undefined;
    const scope = req.query.scope ? String(req.query.scope) : 'all';
    const isAdmin = req.userProfile?.role === 'admin';
    const list = store.getCommunityReportsScoped({
      isAdmin,
      uid: req.firebaseUser?.uid,
      scope,
      statusFilter,
    });
    res.json(list);
  });

  app.post(`${API_V1}/intelligence/community/reports`, (req: AuthedRequest, res: Response) => {
    const isAdmin = req.userProfile?.role === 'admin';
    if (!isAdmin && !store.getPlatformSettings().publicReportingEnabled) {
      res.status(403).json({
        detail: 'Public flood reporting is currently paused by an administrator.',
        code: 'reporting_disabled',
      });
      return;
    }
    const actorName = req.userProfile?.displayName || req.firebaseUser?.name || req.firebaseUser?.email || undefined;
    const report = store.addCommunityReport(req.body || {}, req.firebaseUser?.uid, actorName);
    res.status(201).json({ message: 'Report submitted for verification.', report_id: report.id, report });
  });

  app.patch(
    `${API_V1}/intelligence/community/reports/:reportId/moderate`,
    requireAdmin,
    (req: AuthedRequest, res: Response) => {
      const reportId = Number(req.params.reportId);
      const b = req.body || {};
      const reviewer = req.userProfile?.email || req.userProfile?.displayName || 'Administrator';
      const updated = store.moderateCommunityReport(
        reportId,
        String(b.status || 'VERIFIED'),
        b.moderator_notes,
        reviewer
      );
      if (!updated) {
        res.status(404).json({ detail: 'Report not found' });
        return;
      }
      res.json({ message: `Report #${reportId} updated to ${updated.status}`, report: updated });
    }
  );

  app.get(`${API_V1}/intelligence/emergency/intelligence`, (req: Request, res: Response) => {
    const lat = Number(req.query.lat ?? 12.9716);
    const lon = Number(req.query.lon ?? 77.5946);
    res.json(getEmergencyIntelligence(lat, lon));
  });

  app.get(`${API_V1}/intelligence/impact/assessment`, (req: Request, res: Response) => {
    const riskScore = Number(req.query.risk_score ?? 75.0);
    res.json(getInfrastructureImpact(riskScore));
  });

  app.get(`${API_V1}/intelligence/hotspots`, (_req: Request, res: Response) => {
    res.json(getRankedHotspots());
  });

  app.get(`${API_V1}/intelligence/history/events`, (_req: Request, res: Response) => {
    res.json(getHistoricalFloodEvents());
  });

  app.get(`${API_V1}/intelligence/admin/system-overview`, requireAdmin, (_req: Request, res: Response) => {
    res.json(getAdminSystemOverview());
  });

  // ---------------------------------------------------------------------------
  // ADMIN PANEL MANAGEMENT APIs (Strictly requireAdmin)
  // ---------------------------------------------------------------------------
  app.get(`${API_V1}/admin/overview`, requireAdmin, (_req: Request, res: Response) => {
    const userCounts = userProfileStore.getSummaryCounts();
    const stations = store.getAllLocationsWithStatus();
    const riskCounts = {
      CRITICAL: stations.filter((s) => s.current_risk_level === 'CRITICAL').length,
      HIGH: stations.filter((s) => s.current_risk_level === 'HIGH').length,
      MODERATE: stations.filter((s) => s.current_risk_level === 'MODERATE').length,
      LOW: stations.filter((s) => s.current_risk_level === 'LOW').length,
    };
    const emergencyState = smsService.getEmergencyAlertsState({ isAdmin: true });
    const smsDash = smsService.getDashboardData({ isAdmin: true });
    const activeThreats = store.threats.filter((t) => t.is_active);
    const reports = store.communityReports;
    const settings = store.getPlatformSettings();

    const mapsConfigured = Boolean(
      (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim()
    );
    const geminiConfigured = Boolean((process.env.GEMINI_API_KEY || '').trim());

    res.json({
      timestamp: new Date().toISOString(),
      users: {
        total: userCounts.totalUsers,
        active: userCounts.activeUsers,
        deactivated: userCounts.deactivatedUsers,
        admins: userCounts.adminCount,
        publicUsers: userCounts.userCount,
      },
      monitoring: {
        monitoredLocations: stations.length,
        activeAlerts: activeThreats.length,
        riskDistribution: riskCounts,
      },
      monitoredLocationsCount: stations.length,
      riskClassificationCounts: riskCounts,
      activeThreatsCount: activeThreats.length,
      emergencyAlerts: {
        pending: emergencyState.pendingCount,
        total: emergencyState.counts.total,
        sent: emergencyState.counts.sent,
        failed: emergencyState.counts.failed,
        pendingApprovals: emergencyState.pendingCount,
        totalAlerts: emergencyState.counts.total,
        sentAlerts: emergencyState.counts.sent,
        failedAlerts: emergencyState.counts.failed,
      },
      sms: smsDash.stats,
      smsStats: smsDash.stats,
      smsGateway: smsDash.gateway,
      reports: {
        total: reports.length,
        pending: reports.filter((r) => r.status === 'PENDING').length,
        underReview: reports.filter((r) => r.status === 'UNDER_REVIEW').length,
        verified: reports.filter((r) => r.status === 'VERIFIED').length,
        rejected: reports.filter((r) => r.status === 'REJECTED').length,
      },
      reportsSummary: {
        total: reports.length,
        pending: reports.filter((r) => r.status === 'PENDING').length,
        underReview: reports.filter((r) => r.status === 'UNDER_REVIEW').length,
        verified: reports.filter((r) => r.status === 'VERIFIED').length,
        rejected: reports.filter((r) => r.status === 'REJECTED').length,
      },
      recentReports: reports.slice(0, 8),
      services: {
        firebaseAuthConfigured: Boolean(firebaseAdminProjectId),
        textbeeConfigured: Boolean(smsDash.gateway.isConfigured),
        googleMapsConfigured: mapsConfigured,
        geminiConfigured,
      },
      systemHealth: {
        backend: 'OPERATIONAL',
        firebaseAuth: firebaseAdminProjectId ? 'CONFIGURED' : 'UNAVAILABLE',
        textbeeSms: smsDash.gateway.isConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
        googleMapsKey: mapsConfigured ? 'CONFIGURED' : 'DEMO_OR_UNSET',
        geminiAi: geminiConfigured ? 'CONFIGURED' : 'FALLBACK_ACTIVE',
        maintenanceMode: settings.maintenanceMode,
      },
    });
  });

  app.get(`${API_V1}/admin/users`, requireAdmin, (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const users = userProfileStore.listUsers(q);
    const allSubs = smsService.getSubscribersSummaryForAdmin();
    const counts = userProfileStore.getSummaryCounts();
    const enriched = users.map((u) => {
      const sub = allSubs.find((s) => s.firebaseUid === u.uid) || null;
      const submittedReports = store.communityReports.filter((r) => r.reporter_uid === u.uid);
      const savedLocations = store.getUserLocationsForUser(u.uid);
      const smsObj = sub
        ? {
            subscriberId: sub.id,
            maskedPhone: sub.maskedPhone,
            verified: sub.verified,
            enabled: sub.enabled,
            consentGiven: sub.consentGiven,
            subscriptionsCount: sub.subscriptionsCount,
          }
        : null;
      const recentList = submittedReports.slice(0, 5).map((r) => ({
        id: r.id,
        title: r.title || r.location_name,
        location_name: r.location_name,
        status: r.status,
        severity: r.severity,
        water_depth_cm: r.water_depth_cm,
        created_at: r.created_at,
      }));
      return {
        ...u,
        reportsCount: submittedReports.length,
        savedLocationsCount: savedLocations.length,
        smsSummary: smsObj,
        smsPreferences: smsObj,
        reports: recentList,
        recentReports: recentList,
      };
    });
    res.json({
      summary: {
        total: counts.totalUsers,
        active: counts.activeUsers,
        deactivated: counts.deactivatedUsers,
        admins: counts.adminCount,
      },
      counts,
      users: enriched,
    });
  });

  app.patch(`${API_V1}/admin/users/:uid/status`, requireAdmin, (req: AuthedRequest, res: Response) => {
    const targetUid = String(req.params.uid || '').trim();
    const status = String(req.body?.status || '').toLowerCase();
    if (status !== 'active' && status !== 'deactivated') {
      res.status(400).json({ detail: 'Status must be "active" or "deactivated".' });
      return;
    }
    const actor = {
      uid: req.userProfile!.uid,
      email: req.userProfile!.email || req.userProfile!.displayName,
    };
    const result = userProfileStore.setUserStatus(targetUid, status, actor);
    if (!result.ok) {
      res.status(result.statusCode || 400).json({ detail: result.error });
      return;
    }
    res.json({ success: true, user: result.user });
  });

  app.patch(`${API_V1}/admin/users/:uid/role`, requireAdmin, (req: AuthedRequest, res: Response) => {
    const targetUid = String(req.params.uid || '').trim();
    const role = String(req.body?.role || '').toLowerCase();
    if (role !== 'admin' && role !== 'user') {
      res.status(400).json({ detail: 'Role must be "admin" or "user".' });
      return;
    }
    const actor = {
      uid: req.userProfile!.uid,
      email: req.userProfile!.email || req.userProfile!.displayName,
    };
    const result = userProfileStore.setUserRole(targetUid, role, actor);
    if (!result.ok) {
      res.status(result.statusCode || 400).json({ detail: result.error });
      return;
    }
    res.json({ success: true, user: result.user });
  });

  app.get(`${API_V1}/admin/subscribers`, requireAdmin, (_req: Request, res: Response) => {
    res.json({ subscribers: smsService.getSubscribersSummaryForAdmin() });
  });

  app.post(`${API_V1}/admin/emergency-broadcast`, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const b = req.body || {};
    const idempotencyHeader = req.headers['x-idempotency-key'];
    const idempotencyKey =
      typeof idempotencyHeader === 'string' && idempotencyHeader.trim()
        ? idempotencyHeader.trim()
        : typeof b.idempotencyKey === 'string'
        ? b.idempotencyKey.trim()
        : undefined;

    const result = await smsService.composeAndBroadcastEmergencyAlert({
      locationName: String(b.locationName || ''),
      locationKey: typeof b.locationKey === 'string' ? b.locationKey : undefined,
      stationId: b.stationId !== undefined ? Number(b.stationId) : undefined,
      latitude: b.latitude !== undefined ? Number(b.latitude) : undefined,
      longitude: b.longitude !== undefined ? Number(b.longitude) : undefined,
      riskScore: b.riskScore !== undefined ? Number(b.riskScore) : 92,
      riskLevel: typeof b.riskLevel === 'string' ? b.riskLevel : 'CRITICAL',
      condition: typeof b.condition === 'string' ? b.condition : undefined,
      customMessage: String(b.message || b.customMessage || ''),
      recipientScope: b.recipientScope || b.scope || 'all_verified',
      targetSubscriberIds: Array.isArray(b.targetSubscriberIds) ? b.targetSubscriberIds : undefined,
      confirmed: Boolean(b.confirmed),
      actorName: req.userProfile?.email || req.userProfile?.displayName || 'Authorized User',
      idempotencyKey,
    });

    if (!result.ok) {
      res.status(result.statusCode || 400).json({
        detail: result.error,
        alert: result.alert,
        logs: result.logs,
      });
      return;
    }

    res.json({
      success: true,
      dispatchedCount: result.dispatchedCount,
      submittedCount: result.dispatchedCount,
      failedCount: result.failedCount,
      recipientCount: result.recipientCount,
      alert: result.alert,
      logs: result.logs,
    });
  });

  app.get(`${API_V1}/admin/settings`, requireAdmin, (_req: Request, res: Response) => {
    res.json({
      settings: store.getPlatformSettings(),
      smsConfig: smsService.getConfig(),
    });
  });

  app.put(`${API_V1}/admin/settings`, requireAdmin, (req: AuthedRequest, res: Response) => {
    const actor = req.userProfile?.email || req.userProfile?.displayName || 'Authorized User';
    const updated = store.updatePlatformSettings(req.body || {}, actor);
    res.json({
      success: true,
      settings: updated,
    });
  });

  app.get(`${API_V1}/admin/audit-logs`, requireAdmin, (_req: Request, res: Response) => {
    const rbacAuditEvents = userProfileStore.getAuditEvents(60);
    const systemAuditLogs = [...store.auditLogs].reverse().slice(0, 60);
    const unifiedLogs = [
      ...rbacAuditEvents.map((evt) => ({
        id: evt.id,
        action: evt.action,
        details: evt.details,
        timestamp: evt.timestamp,
      })),
      ...systemAuditLogs.map((log) => ({
        id: `sys_${log.id}`,
        action: log.action_type,
        details: `${log.actor}: ${log.details}`,
        timestamp: log.timestamp,
      })),
    ]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 80);

    res.json({
      logs: unifiedLogs,
      rbacAuditEvents,
      systemAuditLogs,
    });
  });

  // ---------------------------------------------------------------------------
  // TextBee Automatic SMS Flood Alert Endpoints (/api/v1/sms/*)
  // ---------------------------------------------------------------------------
  const getSession = (req: AuthedRequest) => {
    const isAdmin = req.userProfile?.role === 'admin';
    const explicitSession = smsService.resolveRequestSession(req.headers);
    if (explicitSession) {
      if (!isAdmin && explicitSession.role === 'admin') {
        return null;
      }
      if (
        explicitSession.role === 'subscriber' &&
        explicitSession.subscriberId &&
        req.firebaseUser?.uid &&
        !isAdmin &&
        !smsService.canAccessSubscriber(explicitSession.subscriberId, req.firebaseUser.uid)
      ) {
        return null;
      }
      return explicitSession;
    }
    if (req.firebaseUser?.uid) {
      const linked = smsService.getFirebaseLinkedSession(req.firebaseUser.uid);
      if (isAdmin) {
        return linked?.subscriberId
          ? { role: 'admin' as const, subscriberId: linked.subscriberId, firebaseUid: req.firebaseUser.uid }
          : { role: 'admin' as const, firebaseUid: req.firebaseUser.uid };
      }
      if (linked?.subscriberId) {
        return {
          role: 'subscriber' as const,
          subscriberId: linked.subscriberId,
          firebaseUid: req.firebaseUser.uid,
        };
      }
      return { role: 'subscriber' as const, firebaseUid: req.firebaseUser.uid };
    }
    return null;
  };

  app.get(`${API_V1}/sms/country-codes`, (_req: Request, res: Response) => {
    res.json({
      country_codes: SUPPORTED_COUNTRY_CODES.map((c) => ({
        code: c.code,
        label: c.label,
        hint: c.hint,
      })),
    });
  });

  app.get(`${API_V1}/sms/auth/status`, (req: AuthedRequest, res: Response) => {
    const isAdmin = req.userProfile?.role === 'admin';
    const session = getSession(req);
    res.json({
      admin: isAdmin
        ? smsService.getAdminAuthStatus()
        : {
            passcodeClaimed: false,
            passcodeConfigured: false,
            authenticatedAsAdmin: false,
          },
      sessionRole: isAdmin ? 'admin' : 'subscriber',
      isAdmin,
      subscriberId: session?.subscriberId || null,
    });
  });

  app.post(`${API_V1}/sms/auth/admin-claim`, requireAdmin, (req: AuthedRequest, res: Response) => {
    const passcode = String(req.body?.passcode || '');
    const result = smsService.claimAdminPasscode(passcode);
    if (!result.ok) {
      res.status(400).json({ detail: result.error });
      return;
    }
    store.auditLogs.push({
      id: store.auditLogs.length + 1,
      action_type: 'SMS_ADMIN_CLAIMED',
      actor: req.firebaseUser?.email || 'Admin',
      details: 'Initial SMS Gateway operator passcode configured.',
      timestamp: new Date().toISOString(),
    });
    res.json({ success: true, token: result.token, role: 'admin' });
  });

  app.post(`${API_V1}/sms/auth/admin-login`, requireAdmin, (req: Request, res: Response) => {
    const passcode = String(req.body?.passcode || '');
    const result = smsService.loginAdminPasscode(passcode);
    if (!result.ok) {
      res.status(401).json({ detail: result.error });
      return;
    }
    res.json({ success: true, token: result.token, role: 'admin' });
  });

  app.post(`${API_V1}/sms/logout`, (req: Request, res: Response) => {
    const revoked = smsService.revokeRequestSession(req.headers);
    res.json({ success: true, revoked });
  });

  app.post(`${API_V1}/sms/register`, (req: AuthedRequest, res: Response) => {
    const b = req.body || {};
    const session = getSession(req);
    const existingSubscriberId = session?.subscriberId || undefined;

    const result = smsService.registerOrUpdateSubscriber({
      name: b.name || req.userProfile?.displayName || req.firebaseUser?.name || undefined,
      countryCode: b.countryCode || '+91',
      phoneNumber: String(b.phoneNumber || ''),
      consentGiven: Boolean(b.consentGiven),
      existingSubscriberId,
      firebaseUid: req.firebaseUser?.uid,
    });

    if (!result.ok) {
      res.status(400).json({ detail: result.error });
      return;
    }

    res.json({
      success: true,
      requiresOtpLogin: Boolean(result.requiresOtpLogin),
      subscriberId: result.subscriberId,
      token: result.token || null,
      subscriber: result.subscriber,
    });
  });

  app.post(`${API_V1}/sms/verify/request`, async (req: AuthedRequest, res: Response) => {
    const session = getSession(req);
    const subscriberId = String(
      req.body?.subscriberId || session?.subscriberId || ''
    ).trim();

    if (!subscriberId) {
      res.status(400).json({ detail: 'Subscriber ID is required to request verification.' });
      return;
    }

    const isAdmin = req.userProfile?.role === 'admin';
    if (
      !isAdmin &&
      req.firebaseUser?.uid &&
      !smsService.canAccessSubscriber(subscriberId, req.firebaseUser.uid)
    ) {
      res.status(403).json({
        detail: 'You are not authorized to request verification for this subscriber.',
      });
      return;
    }

    const result = await smsService.requestVerificationOtp(subscriberId);
    if (!result.ok) {
      res.status(result.error?.includes('not found') ? 404 : 503).json({
        detail: result.error || result.message,
        ...result,
      });
      return;
    }
    res.json(result);
  });

  app.post(`${API_V1}/sms/verify/confirm`, (req: AuthedRequest, res: Response) => {
    const session = getSession(req);
    const subscriberId = String(
      req.body?.subscriberId || session?.subscriberId || ''
    ).trim();
    const code = String(req.body?.code || '').trim();

    if (!subscriberId || !code) {
      res.status(400).json({ detail: 'Subscriber ID and 6-digit verification code are required.' });
      return;
    }

    const isAdmin = req.userProfile?.role === 'admin';
    if (
      !isAdmin &&
      req.firebaseUser?.uid &&
      !smsService.canAccessSubscriber(subscriberId, req.firebaseUser.uid)
    ) {
      res.status(403).json({
        detail: 'You are not authorized to confirm verification for this subscriber.',
      });
      return;
    }

    const result = smsService.confirmVerificationOtp(
      subscriberId,
      code,
      req.firebaseUser?.uid
    );
    if (!result.ok) {
      res.status(400).json({ detail: result.error });
      return;
    }
    res.json({
      success: true,
      token: result.token,
      subscriber: result.subscriber,
    });
  });

  app.get(`${API_V1}/sms/profile`, (req: AuthedRequest, res: Response) => {
    const session = getSession(req);
    const subId = session?.subscriberId || (req.firebaseUser?.uid ? smsService.getSubscriberByFirebaseUid(req.firebaseUser.uid)?.id : undefined);
    if (!subId) {
      res.status(404).json({ detail: 'No mobile subscriber profile linked yet.' });
      return;
    }
    const profile = smsService.getSubscriberById(subId);
    if (!profile) {
      res.status(404).json({ detail: 'Subscriber profile not found.' });
      return;
    }
    res.json({ subscriber: profile });
  });

  app.put(`${API_V1}/sms/profile`, (req: AuthedRequest, res: Response) => {
    const session = getSession(req);
    const subId = session?.subscriberId || (req.firebaseUser?.uid ? smsService.getSubscriberByFirebaseUid(req.firebaseUser.uid)?.id : undefined);
    if (!subId) {
      res.status(401).json({ detail: 'Subscriber registration required.' });
      return;
    }
    const b = req.body || {};

    if (b.phoneNumber !== undefined) {
      const phoneRes = smsService.registerOrUpdateSubscriber({
        name: b.name,
        countryCode: b.countryCode || '+91',
        phoneNumber: String(b.phoneNumber),
        consentGiven: b.consentGiven !== undefined ? Boolean(b.consentGiven) : true,
        existingSubscriberId: subId,
        firebaseUid: req.firebaseUser?.uid,
      });
      if (!phoneRes.ok) {
        res.status(400).json({ detail: phoneRes.error });
        return;
      }
      res.json({ success: true, subscriber: phoneRes.subscriber });
      return;
    }

    const result = smsService.updateSubscriberSettings(subId, {
      enabled: b.enabled,
      name: b.name,
      consentGiven: b.consentGiven,
    });
    if (!result.ok) {
      res.status(400).json({ detail: result.error });
      return;
    }
    res.json({ success: true, subscriber: result.subscriber });
  });

  app.post(`${API_V1}/sms/subscriptions`, (req: AuthedRequest, res: Response) => {
    const session = getSession(req);
    const subId = session?.subscriberId || (req.firebaseUser?.uid ? smsService.getSubscriberByFirebaseUid(req.firebaseUser.uid)?.id : undefined);
    if (!subId) {
      res.status(401).json({ detail: 'Register a mobile phone number before adding location subscriptions.' });
      return;
    }
    const b = req.body || {};
    const type = String(b.type || 'station') as 'station' | 'user_location' | 'gps_sector';

    let locationName = String(b.locationName || '');
    let latitude = b.latitude !== undefined ? Number(b.latitude) : undefined;
    let longitude = b.longitude !== undefined ? Number(b.longitude) : undefined;
    const stationId = b.stationId !== undefined ? Number(b.stationId) : undefined;
    const userLocationId =
      b.userLocationId !== undefined ? Number(b.userLocationId) : undefined;

    if (type === 'station' && stationId) {
      const st = store.locations.find((l) => l.id === stationId);
      if (!st) {
        res.status(404).json({ detail: 'Monitored station not found.' });
        return;
      }
      locationName = st.name;
      latitude = st.latitude;
      longitude = st.longitude;
    } else if (type === 'user_location' && userLocationId) {
      const ul = store.getUserLocationsForUser(req.firebaseUser?.uid).find(
        (l) => l.id === userLocationId
      );
      if (!ul) {
        res.status(404).json({ detail: 'Saved location not found.' });
        return;
      }
      locationName = ul.name;
      latitude = ul.latitude;
      longitude = ul.longitude;
    }

    const result = smsService.addLocationSubscription(subId, {
      type,
      locationName,
      stationId,
      userLocationId,
      latitude,
      longitude,
      radiusKm: b.radiusKm !== undefined ? Number(b.radiusKm) : undefined,
    });

    if (!result.ok) {
      res.status(400).json({ detail: result.error });
      return;
    }
    res.status(201).json({
      success: true,
      subscription: result.subscription,
      subscriber: result.subscriber,
    });
  });

  app.delete(`${API_V1}/sms/subscriptions/:subId`, (req: AuthedRequest, res: Response) => {
    const session = getSession(req);
    const subId = session?.subscriberId || (req.firebaseUser?.uid ? smsService.getSubscriberByFirebaseUid(req.firebaseUser.uid)?.id : undefined);
    if (!subId) {
      res.status(401).json({ detail: 'Subscriber authentication required.' });
      return;
    }
    const result = smsService.removeLocationSubscription(
      subId,
      String(req.params.subId || '')
    );
    if (!result.ok) {
      res.status(404).json({ detail: result.error });
      return;
    }
    res.json({ success: true, subscriber: result.subscriber });
  });

  app.get(`${API_V1}/sms/dashboard`, (req: AuthedRequest, res: Response) => {
    const session = getSession(req);
    const isAdmin = req.userProfile?.role === 'admin';
    res.json(
      smsService.getDashboardData({
        isAdmin,
        subscriberId: session?.subscriberId,
        firebaseUid: req.firebaseUser?.uid,
      })
    );
  });

  app.get(`${API_V1}/sms/gateway-check`, requireAdmin, async (_req: AuthedRequest, res: Response) => {
    const health = await smsService.checkTextBeeHealth();
    res.json(health);
  });

  app.post(`${API_V1}/sms/test-sms`, async (req: AuthedRequest, res: Response) => {
    const session = getSession(req);
    const isAdmin = req.userProfile?.role === 'admin';
    const b = req.body || {};
    const phoneTrimmed = String(b.phoneNumber || '').trim();

    if (!phoneTrimmed) {
      const subId =
        session?.subscriberId ||
        (req.firebaseUser?.uid ? smsService.getSubscriberByFirebaseUid(req.firebaseUser.uid)?.id : undefined);
      if (!subId) {
        res.status(400).json({ detail: 'Register and verify your mobile number first to run a self-test SMS.' });
        return;
      }
      const result = await smsService.sendSubscriberSelfTestSms(subId, b.locationName);
      if (!result.ok) {
        const status = result.error?.includes('Verify') ? 403 : 503;
        res.status(status).json({ detail: result.error, log: result.log });
        return;
      }
      res.json({ success: true, log: result.log });
      return;
    }

    if (!isAdmin) {
      res.status(403).json({
        detail: 'Administrator privileges required to dispatch manual test SMS to arbitrary phone numbers.',
      });
      return;
    }

    const result = await smsService.sendManualTestSms({
      countryCode: b.countryCode || '+91',
      phoneNumber: phoneTrimmed,
      locationName: b.locationName,
      riskScore: b.riskScore !== undefined ? Number(b.riskScore) : 92,
      condition: b.condition,
    });
    if (!result.ok) {
      res.status(result.error?.includes('Invalid') ? 400 : 503).json({
        detail: result.error,
        log: result.log,
      });
      return;
    }
    res.json({ success: true, log: result.log });
  });

  app.post(`${API_V1}/sms/test-critical-simulation`, requireAdmin, (req: AuthedRequest, res: Response) => {
    const stationId = Number(req.body?.stationId || 1);
    const loc = store.locations.find((l) => l.id === stationId) || store.locations[0];
    if (!loc) {
      res.status(404).json({ detail: 'No monitored station available.' });
      return;
    }

    const result = smsService.createOrUpdateCriticalAlertApproval({
      locationKey: `station:${loc.id}`,
      locationName: loc.name,
      stationId: loc.id,
      latitude: loc.latitude,
      longitude: loc.longitude,
      riskScore: Number(req.body?.riskScore || 94.5),
      riskLevel: 'CRITICAL',
      condition:
        String(req.body?.condition || '').trim() ||
        'Simulated Cloudburst: Rain 65.0 mm/h, Water exceeding danger mark (+32 cm/h)',
      timestampIso: new Date().toISOString(),
      isSimulated: true,
      triggerType: 'SIMULATED_TEST',
    });

    res.json({
      success: true,
      dispatchedCount: 0,
      suppressedCount: 0,
      failedCount: 0,
      ...result,
    });
  });

  // ---------------------------------------------------------------------------
  // Smart Emergency Flood Alert Approval System (/api/v1/emergency-alerts/*)
  // Role-scoped: Admin sees approval queue & all logs; User sees approved advisories & own notifications
  // ---------------------------------------------------------------------------
  app.get(`${API_V1}/emergency-alerts`, (req: AuthedRequest, res: Response) => {
    const session = getSession(req);
    const isAdmin = req.userProfile?.role === 'admin';
    const filter = req.query.filter ? String(req.query.filter) : 'all';
    res.json(
      smsService.getEmergencyAlertsState({
        isAdmin,
        subscriberId: session?.subscriberId,
        firebaseUid: req.firebaseUser?.uid,
        filter,
      })
    );
  });

  app.post(`${API_V1}/emergency-alerts/sync-status`, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const summary = await smsService.syncBatchDeliveryStatuses();
    const state = smsService.getEmergencyAlertsState({
      isAdmin: true,
      firebaseUid: req.firebaseUser?.uid,
    });
    res.json({ success: true, ...summary, ...state });
  });

  app.post(`${API_V1}/emergency-alerts/:id/approve`, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const idempotencyHeader = req.headers['x-idempotency-key'];
    const idempotencyKey =
      typeof idempotencyHeader === 'string' && idempotencyHeader.trim()
        ? idempotencyHeader.trim()
        : typeof req.body?.idempotencyKey === 'string'
        ? req.body.idempotencyKey.trim()
        : undefined;

    const result = await smsService.approveAndSendEmergencyAlert({
      alertId: String(req.params.id || ''),
      session: {
        role: 'admin',
        firebaseUid: req.firebaseUser?.uid,
        expiresAt: Date.now() + 3600_000,
      } as any,
      subscriberId: req.body?.subscriberId ? String(req.body.subscriberId) : undefined,
      idempotencyKey,
    });

    if (!result.ok) {
      res.status(result.statusCode || 400).json({
        detail: result.error,
        alert: result.alert,
        log: result.log,
      });
      return;
    }

    res.json({
      success: true,
      alreadyApproved: Boolean(result.alreadyApproved),
      idempotentReplay: Boolean(result.idempotentReplay),
      alert: result.alert,
      log: result.log,
    });
  });

  app.post(`${API_V1}/emergency-alerts/:id/retry`, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const result = await smsService.retryEmergencyAlertSms({
      alertId: String(req.params.id || ''),
      session: {
        role: 'admin',
        firebaseUid: req.firebaseUser?.uid,
        expiresAt: Date.now() + 3600_000,
      } as any,
      subscriberId: req.body?.subscriberId ? String(req.body.subscriberId) : undefined,
    });

    if (!result.ok) {
      res.status(result.statusCode || 400).json({
        detail: result.error,
        alert: result.alert,
        log: result.log,
      });
      return;
    }

    res.json({
      success: true,
      alert: result.alert,
      log: result.log,
    });
  });

  app.post(`${API_V1}/emergency-alerts/:id/dismiss`, requireAdmin, (req: AuthedRequest, res: Response) => {
    const result = smsService.dismissEmergencyAlert({
      alertId: String(req.params.id || ''),
      session: {
        role: 'admin',
        firebaseUid: req.firebaseUser?.uid,
        expiresAt: Date.now() + 3600_000,
      } as any,
    });
    if (!result.ok) {
      res.status(result.statusCode || 400).json({ detail: result.error });
      return;
    }
    res.json({ success: true, alert: result.alert });
  });

  app.post(`${API_V1}/sms/sync-status`, requireAdmin, async (_req: AuthedRequest, res: Response) => {
    const summary = await smsService.syncBatchDeliveryStatuses();
    res.json({ success: true, ...summary });
  });

  app.post(`${API_V1}/sms/config`, requireAdmin, (req: AuthedRequest, res: Response) => {
    const result = smsService.updateConfig(req.body || {});
    if (!result.ok) {
      res.status(400).json({ detail: result.error });
      return;
    }
    res.json({ success: true, config: result.config });
  });

  app.post(`${API_V1}/sms/webhook`, (req: Request, res: Response) => {
    const expectedSecret = (process.env.TEXTBEE_WEBHOOK_SECRET || '').trim();
    if (!expectedSecret) {
      res.status(503).json({ detail: 'TEXTBEE_WEBHOOK_SECRET is not configured on server.' });
      return;
    }
    const provided = String(
      req.headers['x-webhook-secret'] || req.headers['x-signature'] || ''
    ).trim();
    const a = Buffer.from(provided);
    const b = Buffer.from(expectedSecret);
    if (!provided || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ detail: 'Invalid webhook secret.' });
      return;
    }
    const outcome = smsService.handleWebhookEvent(req.body || {});
    res.json({ success: true, ...outcome });
  });

  // ---------------------------------------------------------------------------
  // IoT Sensor Data Monitoring Endpoints (/api/v1/sensors/*)
  // Strict Live Hardware vs Demo Preview isolation; never auto-triggers SMS
  // ---------------------------------------------------------------------------
  app.get(`${API_V1}/sensors/overview`, (req: AuthedRequest, res: Response) => {
    const overview = sensorService.getOverview({
      mode: req.query.mode,
      category: req.query.category,
      locationId: req.query.locationId,
      includeInactive: String(req.query.includeInactive || '') === 'true',
    });
    res.json(overview);
  });

  app.get(`${API_V1}/sensors/alerts`, (req: AuthedRequest, res: Response) => {
    res.json(
      sensorService.getAlerts({
        mode: req.query.mode,
        severity: typeof req.query.severity === 'string' ? req.query.severity : undefined,
      })
    );
  });

  app.get(`${API_V1}/sensors/compare`, (req: AuthedRequest, res: Response) => {
    const rawIds = typeof req.query.ids === 'string' ? req.query.ids : '';
    const sensorIds = rawIds
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    res.json(
      sensorService.compareSensors({
        sensorIds,
        mode: req.query.mode,
        range: typeof req.query.range === 'string' ? req.query.range : '24h',
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined,
      })
    );
  });

  app.get(`${API_V1}/sensors/:sensorId/history`, (req: AuthedRequest, res: Response) => {
    const sensorId = String(req.params.sensorId || '').trim();
    const history = sensorService.getSensorHistory({
      sensorId,
      mode: req.query.mode,
      range: typeof req.query.range === 'string' ? req.query.range : '24h',
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
    });
    if (!history) {
      res.status(404).json({ detail: `Sensor '${sensorId}' not found.` });
      return;
    }
    res.json(history);
  });

  app.post(`${API_V1}/sensors`, requireAdmin, (req: AuthedRequest, res: Response) => {
    const result = sensorService.registerSensor(req.body || {});
    if (!result.ok) {
      res.status(result.statusCode || 400).json({ detail: result.error });
      return;
    }
    store.auditLogs.push({
      id: store.auditLogs.length + 1,
      action_type: 'SENSOR_REGISTERED',
      actor: req.userProfile?.email || req.userProfile?.displayName || 'Operator',
      details: `Registered ${result.sensor?.isDemo ? 'demo' : 'live'} sensor ${result.sensor?.sensorId} (${result.sensor?.sensorType})`,
      timestamp: new Date().toISOString(),
    });
    res.status(201).json({ success: true, sensor: result.sensor });
  });

  app.put(`${API_V1}/sensors/:sensorId`, requireAdmin, (req: AuthedRequest, res: Response) => {
    const sensorId = String(req.params.sensorId || '').trim();
    const result = sensorService.updateSensor(sensorId, req.body || {});
    if (!result.ok) {
      res.status(result.statusCode || 400).json({ detail: result.error });
      return;
    }
    res.json({ success: true, sensor: result.sensor });
  });

  app.delete(`${API_V1}/sensors/:sensorId`, requireAdmin, (req: AuthedRequest, res: Response) => {
    const sensorId = String(req.params.sensorId || '').trim();
    const soft = String(req.query.soft || '') === 'true';
    const result = sensorService.deleteSensor(sensorId, {
      mode: req.query.mode,
      soft,
    });
    if (!result.ok) {
      res.status(result.statusCode || 404).json({ detail: result.error });
      return;
    }
    res.json({
      success: true,
      removed: result.removed,
      deactivated: result.deactivated,
    });
  });

  app.post(`${API_V1}/sensors/ingest`, (req: AuthedRequest, res: Response) => {
    const providedKey = typeof req.headers['x-sensor-key'] === 'string' ? req.headers['x-sensor-key'].trim() : '';
    const expectedKey = (process.env.SENSOR_INGEST_API_KEY || '').trim();

    if (providedKey) {
      if (!expectedKey) {
        res.status(503).json({ detail: 'SENSOR_INGEST_API_KEY is not configured on server.' });
        return;
      }
      const a = Buffer.from(providedKey);
      const b = Buffer.from(expectedKey);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ detail: 'Invalid hardware sensor ingestion API key.' });
        return;
      }
    } else if (!req.firebaseUser) {
      res.status(401).json({ detail: 'Authentication or valid X-Sensor-Key required.' });
      return;
    } else if (req.userProfile?.role !== 'admin') {
      res.status(403).json({
        detail: 'Administrator privileges or hardware ingestion key required to ingest live sensor telemetry.',
        code: 'admin_required',
      });
      return;
    }

    const result = sensorService.ingestLiveReading(req.body || {});
    if (!result.ok) {
      res.status(result.statusCode || 400).json({ detail: result.error });
      return;
    }
    res.status(202).json({
      success: true,
      reading: result.reading,
      sensor: result.sensor,
    });
  });

  // Periodic background risk & threat evaluation every 30s (creates approval requests if CRITICAL, never auto-sends SMS)
  setInterval(() => {
    for (const loc of store.locations) {
      store.evaluateLocationRisk(loc.id, { skipSmsTrigger: false });
      store.evaluateAutomaticThreatsForLocation(loc.id);
    }
  }, 30_000).unref();

  // Error handler for API routes
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({ detail: 'Internal server error' });
  });

  // ---------------------------------------------------------------------------
  // Frontend Serving: Vite dev middleware OR static build in production
  // ---------------------------------------------------------------------------
  const isProduction = process.env.NODE_ENV === 'production';
  const frontendDir = path.resolve(process.cwd(), 'frontend');
  const distDir = path.resolve(frontendDir, 'dist');

  if (!isProduction) {
    const vite = await createViteServer({
      configFile: path.resolve(frontendDir, 'vite.config.js'),
      root: frontendDir,
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Urban Flood Early Warning System running on http://${HOST}:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
