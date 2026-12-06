import fs from 'node:fs';
import path from 'node:path';
import {
  AlertRecord,
  AuditActivityLog,
  CommunityFloodReport,
  FloodRiskAssessment,
  LocationRecord,
  LocationResponse,
  RainfallReading,
  RiskAlertEvent,
  RiskHistoryPoint,
  SatelliteScene,
  SystemEvent,
  ThreatEvent,
  UserMonitoredLocation,
  WaterLevelReading,
  WeatherReading,
} from './types.js';
import {
  calculateRiskFactors,
  evaluateThreatDetection,
  RISK_CONFIG,
  RiskLevel,
} from './riskEngine.js';
import { smsService } from './smsService.js';

export const DEMO_TAG = 'DEMO / SIMULATED DATASET';

const HIGH_THRESHOLD = Number(process.env.RISK_ALERT_HIGH_THRESHOLD || 61);
const VERY_HIGH_THRESHOLD = Number(process.env.RISK_ALERT_VERY_HIGH_THRESHOLD || 81);
const STALE_MINUTES = Number(process.env.WEATHER_STALE_THRESHOLD_MINUTES || 60);

class TelemetryStore {
  locations: LocationRecord[] = [];
  weatherReadings: WeatherReading[] = [];
  rainfallReadings: RainfallReading[] = [];
  waterLevelReadings: WaterLevelReading[] = [];
  riskAssessments: FloodRiskAssessment[] = [];
  threats: ThreatEvent[] = [];
  alerts: AlertRecord[] = [];
  riskAlerts: RiskAlertEvent[] = [];
  riskHistory: RiskHistoryPoint[] = [];
  userLocations: UserMonitoredLocation[] = [];
  communityReports: CommunityFloodReport[] = [];
  satelliteScenes: SatelliteScene[] = [];
  auditLogs: AuditActivityLog[] = [];
  systemEvents: SystemEvent[] = [];

  private nextId = {
    location: 1,
    weather: 1,
    rainfall: 1,
    waterLevel: 1,
    risk: 1,
    threat: 1,
    alert: 1,
    riskAlert: 1,
    riskHistory: 1,
    userLocation: 1,
    communityReport: 1,
    satellite: 1,
    auditLog: 1,
    systemEvent: 1,
  };

  constructor() {
    this.seedInitialDemoData();
  }

  private nowIso(offsetMs = 0): string {
    return new Date(Date.now() + offsetMs).toISOString();
  }

  seedInitialDemoData() {
    if (this.locations.length > 0) return;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const locationsSeed: Array<Omit<LocationRecord, 'id' | 'created_at' | 'updated_at'>> = [
      {
        name: 'Central Railway Underpass',
        zone_code: 'ZN-CTR-01',
        latitude: 12.9716,
        longitude: 77.5946,
        elevation_m: 890.5,
        drainage_capacity_score: 3.0,
        vulnerability_index: 9.0,
        warning_water_level_cm: 70.0,
        danger_water_level_cm: 110.0,
        description: 'Deep vehicular subway prone to rapid flash pooling during high precipitation.',
      },
      {
        name: 'South Lake Spillway Basin',
        zone_code: 'ZN-STH-02',
        latitude: 12.9352,
        longitude: 77.6245,
        elevation_m: 875.0,
        drainage_capacity_score: 4.5,
        vulnerability_index: 7.5,
        warning_water_level_cm: 140.0,
        danger_water_level_cm: 200.0,
        description: 'Downstream lake discharge outlet adjacent to dense residential zone.',
      },
      {
        name: 'Tech Corridor Arterial Drain',
        zone_code: 'ZN-EST-03',
        latitude: 12.985,
        longitude: 77.726,
        elevation_m: 910.0,
        drainage_capacity_score: 6.0,
        vulnerability_index: 6.0,
        warning_water_level_cm: 90.0,
        danger_water_level_cm: 150.0,
        description: 'Commercial IT corridor channel with heavy runoff from impermeable surfaces.',
      },
      {
        name: 'Old City Market Culvert',
        zone_code: 'ZN-WST-04',
        latitude: 12.966,
        longitude: 77.57,
        elevation_m: 885.0,
        drainage_capacity_score: 3.5,
        vulnerability_index: 8.5,
        warning_water_level_cm: 60.0,
        danger_water_level_cm: 95.0,
        description: 'Heritage masonry stormwater channel susceptible to urban silt obstruction.',
      },
      {
        name: 'Northern Ring Road Junction',
        zone_code: 'ZN-NTH-05',
        latitude: 13.0358,
        longitude: 77.597,
        elevation_m: 930.0,
        drainage_capacity_score: 7.0,
        vulnerability_index: 4.0,
        warning_water_level_cm: 50.0,
        danger_water_level_cm: 85.0,
        description: 'Grade separator with lateral natural slope drainage; lower flood susceptibility.',
      },
      {
        name: 'Riverfront Lowland Settlement',
        zone_code: 'ZN-RIV-06',
        latitude: 12.91,
        longitude: 77.56,
        elevation_m: 860.0,
        drainage_capacity_score: 2.5,
        vulnerability_index: 9.5,
        warning_water_level_cm: 180.0,
        danger_water_level_cm: 260.0,
        description: 'Low-lying floodplain settlement vulnerable to compound river swelling.',
      },
    ];

    for (const locData of locationsSeed) {
      this.locations.push({
        id: this.nextId.location++,
        ...locData,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }

    const sensorProfiles = [
      {
        locIdx: 0,
        temp: 23.5,
        humidity: 94.0,
        rainRate: 32.0,
        cond: 'Thunderstorm',
        waterLevel: 88.5,
        riseRate: 18.2,
        riskScore: 74.5,
        riskLevel: 'HIGH' as RiskLevel,
        hasThreat: true,
        threatType: 'RAPID_SURGE_DETECTED',
        threatSev: 'HIGH',
        threatMsg:
          'Rapid water level rise (+18.2 cm/h) at Central Underpass approaching danger mark.',
      },
      {
        locIdx: 1,
        temp: 24.1,
        humidity: 88.0,
        rainRate: 14.0,
        cond: 'Moderate Rain',
        waterLevel: 148.0,
        riseRate: 6.5,
        riskScore: 52.0,
        riskLevel: 'MODERATE' as RiskLevel,
        hasThreat: false,
      },
      {
        locIdx: 2,
        temp: 25.0,
        humidity: 82.0,
        rainRate: 6.5,
        cond: 'Light Rain',
        waterLevel: 62.0,
        riseRate: 2.0,
        riskScore: 28.5,
        riskLevel: 'LOW' as RiskLevel,
        hasThreat: false,
      },
      {
        locIdx: 3,
        temp: 24.5,
        humidity: 89.0,
        rainRate: 18.0,
        cond: 'Moderate Rain',
        waterLevel: 58.0,
        riseRate: 8.0,
        riskScore: 54.0,
        riskLevel: 'MODERATE' as RiskLevel,
        hasThreat: false,
      },
      {
        locIdx: 4,
        temp: 25.4,
        humidity: 78.0,
        rainRate: 2.0,
        cond: 'Partly Cloudy',
        waterLevel: 25.0,
        riseRate: 0.5,
        riskScore: 15.0,
        riskLevel: 'LOW' as RiskLevel,
        hasThreat: false,
      },
      {
        locIdx: 5,
        temp: 23.8,
        humidity: 92.0,
        rainRate: 24.0,
        cond: 'Heavy Rain',
        waterLevel: 215.0,
        riseRate: 12.0,
        riskScore: 71.0,
        riskLevel: 'HIGH' as RiskLevel,
        hasThreat: true,
        threatType: 'WATER_LEVEL_WARNING_EXCEEDED',
        threatSev: 'HIGH',
        threatMsg: 'Water level reached 215cm (warning mark 180cm) in low-lying floodplain.',
      },
    ];

    for (const p of sensorProfiles) {
      const loc = this.locations[p.locIdx];

      for (let hoursAgo = 6; hoursAgo >= 0; hoursAgo--) {
        const tsIso = new Date(nowMs - hoursAgo * 3600_000).toISOString();
        const ratio = (6 - hoursAgo) / 6.0;
        const histWater = Math.round(p.waterLevel * (0.6 + 0.4 * ratio) * 10) / 10;
        const histRain = Math.round(p.rainRate * (0.4 + 0.6 * ratio) * 10) / 10;

        this.weatherReadings.push({
          id: this.nextId.weather++,
          location_id: loc.id,
          location_name: loc.name,
          timestamp: tsIso,
          temperature_c: p.temp,
          humidity_pct: p.humidity,
          precipitation_mm: Math.round(histRain * 0.5 * 10) / 10,
          rain_rate_mm_h: histRain,
          wind_speed_kmh: 14.5,
          weather_condition: p.cond,
          weather_code: null,
          is_simulated: true,
          data_source: DEMO_TAG,
          created_at: tsIso,
        });

        this.rainfallReadings.push({
          id: this.nextId.rainfall++,
          location_id: loc.id,
          location_name: loc.name,
          sensor_id: `ARG-${loc.zone_code}`,
          timestamp: tsIso,
          rainfall_rate_mm_h: histRain,
          cumulative_1h_mm: Math.round(histRain * 0.8 * 10) / 10,
          cumulative_3h_mm: Math.round(histRain * 2.1 * 10) / 10,
          cumulative_24h_mm: Math.round(histRain * 4.5 * 10) / 10,
          sensor_status: 'ONLINE',
          is_simulated: true,
          data_source: DEMO_TAG,
          created_at: tsIso,
        });

        this.waterLevelReadings.push({
          id: this.nextId.waterLevel++,
          location_id: loc.id,
          location_name: loc.name,
          sensor_id: `WLS-${loc.zone_code}`,
          timestamp: tsIso,
          water_level_cm: histWater,
          rate_of_rise_cm_h: p.riseRate,
          battery_pct: 96,
          sensor_status: 'ONLINE',
          is_simulated: true,
          data_source: DEMO_TAG,
          created_at: tsIso,
        });

        // Seed history curve points so the Historical Records chart is immediately rich
        const histScore = Math.round(p.riskScore * (0.65 + 0.35 * ratio) * 10) / 10;
        const histLevel =
          histScore >= 80 ? 'CRITICAL' : histScore >= 60 ? 'HIGH' : histScore >= 35 ? 'MODERATE' : 'LOW';
        this.riskHistory.push({
          id: this.nextId.riskHistory++,
          location_id: loc.id,
          location_name: loc.name,
          latitude: loc.latitude,
          longitude: loc.longitude,
          rainfall_mm_h: histRain,
          risk_score: histScore,
          risk_level: histLevel,
          timestamp: tsIso,
        });
      }

      const rainFactor = Math.round(Math.min(100, (p.rainRate / 50.0) * 100) * 10) / 10;
      const wlFactor = Math.round(Math.min(100, (p.waterLevel / loc.danger_water_level_cm) * 100) * 10) / 10;
      const riseFactor = Math.round(Math.min(100, (Math.max(0, p.riseRate) / 30.0) * 100) * 10) / 10;
      const vulnFactor = loc.vulnerability_index * 10.0;
      const breakdown = {
        rainfall_intensity_factor: rainFactor,
        water_level_factor: wlFactor,
        rise_rate_factor: riseFactor,
        vulnerability_factor: vulnFactor,
      };

      this.riskAssessments.push({
        id: this.nextId.risk++,
        location_id: loc.id,
        location_name: loc.name,
        timestamp: nowIso,
        risk_score: p.riskScore,
        risk_level: p.riskLevel,
        rainfall_factor: rainFactor,
        rain_accum_factor: Math.round(Math.min(100, p.rainRate * 1.5) * 10) / 10,
        water_level_factor: wlFactor,
        rise_rate_factor: riseFactor,
        vulnerability_factor: vulnFactor,
        factors_json: JSON.stringify(breakdown),
        breakdown,
        is_simulated: true,
        data_source: DEMO_TAG,
      });

      if (p.hasThreat && p.threatType && p.threatSev && p.threatMsg) {
        const threatCreated = new Date(nowMs - 15 * 60_000).toISOString();
        const threat: ThreatEvent = {
          id: this.nextId.threat++,
          location_id: loc.id,
          location_name: loc.name,
          zone_code: loc.zone_code,
          threat_type: p.threatType,
          severity: p.threatSev,
          trigger_reason: p.threatMsg,
          initial_risk_score: p.riskScore,
          peak_water_level_cm: p.waterLevel,
          is_active: true,
          is_simulated: true,
          detected_at: threatCreated,
          resolved_at: null,
          created_at: threatCreated,
        };
        this.threats.push(threat);

        this.alerts.push({
          id: this.nextId.alert++,
          threat_event_id: threat.id,
          location_id: loc.id,
          location_name: loc.name,
          zone_code: loc.zone_code,
          severity: p.threatSev,
          headline: `THREAT ADVISORY: ${loc.name}`,
          message: p.threatMsg,
          recommended_action:
            'Deploy traffic diversion barricades and activate auxiliary drainage pumps.',
          status: 'ACTIVE',
          is_simulated: true,
          created_at: threatCreated,
          acknowledged_at: null,
          acknowledged_by: null,
          resolved_at: null,
          resolution_notes: null,
        });

        this.riskAlerts.push({
          id: this.nextId.riskAlert++,
          location_id: loc.id,
          location_name: loc.name,
          severity: p.riskScore >= VERY_HIGH_THRESHOLD ? 'VERY HIGH' : 'HIGH',
          risk_score: p.riskScore,
          headline: `Flood Risk Alert: ${loc.name}`,
          message: p.threatMsg,
          contributing_factors: [
            `Rainfall ${p.rainRate} mm/h`,
            `Water level ${p.waterLevel} cm`,
            `Rate of rise +${p.riseRate} cm/h`,
          ],
          channel: 'in_app',
          created_at: threatCreated,
        });
      }
    }

    // Seed Satellite Scenes
    this.satelliteScenes = [
      {
        id: this.nextId.satellite++,
        mission: 'Sentinel-1 SAR',
        sensor_type: 'C-Band Synthetic Aperture Radar',
        region_name: 'Metropolitan Basin & Floodway Sector',
        acquisition_date: this.nowIso(-8 * 3600_000),
        flood_extent_sqkm: 14.8,
        confidence_pct: 94.2,
        pre_event_url:
          'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&auto=format&fit=crop&q=60',
        post_event_url:
          'https://images.unsplash.com/photo-1547683905-f686c993aae5?w=800&auto=format&fit=crop&q=60',
        provider_info: 'ESA Copernicus Sentinel Hub (Level-1 GRD)',
        is_cloud_compromised: false,
        radar_water_mask_detected: true,
      },
      {
        id: this.nextId.satellite++,
        mission: 'Sentinel-2 MSI',
        sensor_type: 'Multi-Spectral Instrument (Optical)',
        region_name: 'East Valley Waterways & Wetland Buffer',
        acquisition_date: this.nowIso(-48 * 3600_000),
        flood_extent_sqkm: 6.3,
        confidence_pct: 88.0,
        pre_event_url:
          'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=800&auto=format&fit=crop&q=60',
        post_event_url:
          'https://images.unsplash.com/photo-1518495973542-4542c06a5843?w=800&auto=format&fit=crop&q=60',
        provider_info: 'Copernicus Open Access Hub / ESA',
        is_cloud_compromised: true,
        radar_water_mask_detected: true,
      },
    ];

    // Seed initial community flood reports
    this.communityReports = [
      {
        id: this.nextId.communityReport++,
        location_name: 'KR Circle Vehicular Underpass Approach',
        latitude: 12.9742,
        longitude: 77.5881,
        severity: 'HIGH',
        water_depth_cm: 42.0,
        road_blocked: true,
        description:
          'Stormwater backflow pooling across eastern approach lane; two-wheeler movement halted.',
        photo_url:
          'https://images.unsplash.com/photo-1547683905-f686c993aae5?w=600&auto=format&fit=crop&q=60',
        status: 'VERIFIED',
        reporter_name: 'Field Responder #14',
        created_at: this.nowIso(-42 * 60_000),
        verified_at: this.nowIso(-30 * 60_000),
        moderator_notes: 'Confirmed by municipal patrol CCTV feed.',
      },
      {
        id: this.nextId.communityReport++,
        location_name: 'Bellandur Lake Feeder Culvert',
        latitude: 12.9368,
        longitude: 77.6289,
        severity: 'MODERATE',
        water_depth_cm: 22.0,
        road_blocked: false,
        description: 'Grating partially clogged by debris; surface runoff rising slowly.',
        photo_url:
          'https://images.unsplash.com/photo-1518495973542-4542c06a5843?w=600&auto=format&fit=crop&q=60',
        status: 'PENDING',
        reporter_name: 'Citizen Observer',
        created_at: this.nowIso(-18 * 60_000),
        verified_at: null,
        moderator_notes: null,
      },
    ];

    this.auditLogs.push({
      id: this.nextId.auditLog++,
      action_type: 'SYSTEM_INIT',
      actor: 'System',
      details: 'Urban Flood Early Warning System initialized with 6 telemetry stations.',
      timestamp: nowIso,
    });

    this.systemEvents.push({
      id: this.nextId.systemEvent++,
      event_type: 'SYSTEM_INITIALIZATION',
      severity: 'INFO',
      source_module: 'INGESTION',
      message: 'Urban Flood Early Warning System initialized with demonstration dataset.',
      timestamp: nowIso,
    });
  }

  getLatestWaterLevel(locationId: number): WaterLevelReading | null {
    for (let i = this.waterLevelReadings.length - 1; i >= 0; i--) {
      if (this.waterLevelReadings[i].location_id === locationId) return this.waterLevelReadings[i];
    }
    return null;
  }

  getLatestRainfall(locationId: number): RainfallReading | null {
    for (let i = this.rainfallReadings.length - 1; i >= 0; i--) {
      if (this.rainfallReadings[i].location_id === locationId) return this.rainfallReadings[i];
    }
    return null;
  }

  getLatestWeather(locationId?: number): WeatherReading | null {
    for (let i = this.weatherReadings.length - 1; i >= 0; i--) {
      if (!locationId || this.weatherReadings[i].location_id === locationId) {
        return this.weatherReadings[i];
      }
    }
    return null;
  }

  getLatestRiskAssessment(locationId: number): FloodRiskAssessment | null {
    for (let i = this.riskAssessments.length - 1; i >= 0; i--) {
      if (this.riskAssessments[i].location_id === locationId) return this.riskAssessments[i];
    }
    return null;
  }

  determineWeatherFreshness(reading: WeatherReading | null): 'LIVE DATA' | 'DEMO DATA' | 'STALE DATA' | 'DATA UNAVAILABLE' {
    if (!reading) return 'DATA UNAVAILABLE';
    if (reading.is_simulated) return 'DEMO DATA';
    const ageMinutes = (Date.now() - new Date(reading.timestamp).getTime()) / 60_000;
    return ageMinutes <= STALE_MINUTES ? 'LIVE DATA' : 'STALE DATA';
  }

  getWeatherStatus(locationId?: number) {
    const latest = this.getLatestWeather(locationId);
    const freshness = this.determineWeatherFreshness(latest);

    let lastUpdatedHuman = 'Never';
    if (latest) {
      const secs = Math.max(0, Math.floor((Date.now() - new Date(latest.timestamp).getTime()) / 1000));
      if (secs < 60) lastUpdatedHuman = 'Just now';
      else if (secs < 3600) lastUpdatedHuman = `${Math.floor(secs / 60)}m ago`;
      else if (secs < 86400) lastUpdatedHuman = `${Math.floor(secs / 3600)}h ago`;
      else lastUpdatedHuman = `${Math.floor(secs / 86400)}d ago`;
    }

    return {
      status: freshness,
      provider: process.env.WEATHER_API_KEY ? 'WeatherAPI' : 'Open-Meteo',
      last_updated: latest ? latest.timestamp : null,
      last_updated_human: lastUpdatedHuman,
      is_live: freshness === 'LIVE DATA',
      is_demo: freshness === 'DEMO DATA',
      is_stale: freshness === 'STALE DATA',
      is_available: freshness !== 'DATA UNAVAILABLE',
      observation: latest,
    };
  }

  getAllLocationsWithStatus(): LocationResponse[] {
    return this.locations.map((loc) => {
      const wl = this.getLatestWaterLevel(loc.id);
      const rf = this.getLatestRainfall(loc.id);
      const weather = this.getLatestWeather(loc.id);
      const risk = this.getLatestRiskAssessment(loc.id);
      const activeThreat = this.threats.some((t) => t.location_id === loc.id && t.is_active);
      const wStatus = this.determineWeatherFreshness(weather);

      return {
        ...loc,
        current_water_level_cm: wl ? wl.water_level_cm : null,
        current_rate_of_rise_cm_h: wl ? wl.rate_of_rise_cm_h : 0,
        current_rainfall_rate_mm_h: rf ? rf.rainfall_rate_mm_h : null,
        current_temperature_c: weather ? weather.temperature_c : null,
        current_weather_condition: weather ? weather.weather_condition : null,
        weather_status: wStatus,
        weather_last_updated: weather ? weather.timestamp : null,
        current_risk_level: risk ? risk.risk_level : 'LOW',
        current_risk_score: risk ? risk.risk_score : 0,
        latest_risk_level: risk ? risk.risk_level : 'LOW',
        latest_risk_score: risk ? risk.risk_score : 0,
        has_active_threat: activeThreat,
      };
    });
  }

  addLocation(input: Partial<LocationRecord>): LocationRecord {
    const now = this.nowIso();
    const loc: LocationRecord = {
      id: this.nextId.location++,
      name: String(input.name || 'New Monitoring Station'),
      zone_code: String(input.zone_code || `ZN-${String(this.nextId.location).padStart(2, '0')}`),
      latitude: Number(input.latitude ?? 12.9716),
      longitude: Number(input.longitude ?? 77.5946),
      elevation_m: Number(input.elevation_m ?? 900.0),
      drainage_capacity_score: Number(input.drainage_capacity_score ?? 5.0),
      vulnerability_index: Number(input.vulnerability_index ?? 5.0),
      warning_water_level_cm: Number(input.warning_water_level_cm ?? 60.0),
      danger_water_level_cm: Number(input.danger_water_level_cm ?? 100.0),
      description: input.description ?? null,
      created_at: now,
      updated_at: now,
    };
    this.locations.push(loc);
    return loc;
  }

  updateLocation(locationId: number, patch: Partial<LocationRecord>): LocationRecord | null {
    const loc = this.locations.find((l) => l.id === locationId);
    if (!loc) return null;
    if (patch.name !== undefined) loc.name = patch.name;
    if (patch.elevation_m !== undefined) loc.elevation_m = Number(patch.elevation_m);
    if (patch.drainage_capacity_score !== undefined)
      loc.drainage_capacity_score = Number(patch.drainage_capacity_score);
    if (patch.vulnerability_index !== undefined)
      loc.vulnerability_index = Number(patch.vulnerability_index);
    if (patch.warning_water_level_cm !== undefined)
      loc.warning_water_level_cm = Number(patch.warning_water_level_cm);
    if (patch.danger_water_level_cm !== undefined)
      loc.danger_water_level_cm = Number(patch.danger_water_level_cm);
    if (patch.description !== undefined) loc.description = patch.description;
    loc.updated_at = this.nowIso();
    return loc;
  }

  deleteLocation(locationId: number): boolean {
    const idx = this.locations.findIndex((l) => l.id === locationId);
    if (idx === -1) return false;
    this.locations.splice(idx, 1);
    return true;
  }

  recordWeatherReading(input: {
    location_id: number;
    temperature_c?: number | null;
    humidity_pct?: number | null;
    precipitation_mm?: number | null;
    rain_rate_mm_h?: number | null;
    wind_speed_kmh?: number | null;
    weather_condition?: string | null;
    weather_code?: number | null;
    is_simulated?: boolean;
    data_source?: string;
    timestamp?: string;
  }): WeatherReading | null {
    const loc = this.locations.find((l) => l.id === input.location_id);
    if (!loc) return null;
    const now = this.nowIso();
    const reading: WeatherReading = {
      id: this.nextId.weather++,
      location_id: loc.id,
      location_name: loc.name,
      timestamp: input.timestamp || now,
      temperature_c: input.temperature_c ?? null,
      humidity_pct: input.humidity_pct ?? null,
      precipitation_mm: input.precipitation_mm ?? 0,
      rain_rate_mm_h: input.rain_rate_mm_h ?? 0,
      wind_speed_kmh: input.wind_speed_kmh ?? null,
      weather_condition: input.weather_condition ?? null,
      weather_code: input.weather_code ?? null,
      is_simulated: input.is_simulated ?? false,
      data_source: input.data_source || 'External Weather API',
      created_at: now,
    };
    this.weatherReadings.push(reading);
    this.evaluateLocationRisk(loc.id, { isSimulated: reading.is_simulated });
    this.evaluateAutomaticThreatsForLocation(loc.id);
    return reading;
  }

  recordRainfallReading(input: {
    location_id: number;
    sensor_id?: string;
    rainfall_rate_mm_h: number;
    cumulative_1h_mm?: number;
    cumulative_3h_mm?: number;
    cumulative_24h_mm?: number;
    is_simulated?: boolean;
    data_source?: string;
    timestamp?: string;
  }): RainfallReading | null {
    const loc = this.locations.find((l) => l.id === input.location_id);
    if (!loc) return null;
    const now = this.nowIso();
    const rate = Number(input.rainfall_rate_mm_h ?? 0);
    const reading: RainfallReading = {
      id: this.nextId.rainfall++,
      location_id: loc.id,
      location_name: loc.name,
      sensor_id: input.sensor_id || `ARG-${loc.zone_code}`,
      timestamp: input.timestamp || now,
      rainfall_rate_mm_h: rate,
      cumulative_1h_mm: Number(input.cumulative_1h_mm ?? rate * 0.7),
      cumulative_3h_mm: Number(input.cumulative_3h_mm ?? rate * 1.5),
      cumulative_24h_mm: Number(input.cumulative_24h_mm ?? rate * 2.5),
      sensor_status: 'ONLINE',
      is_simulated: input.is_simulated ?? false,
      data_source: input.data_source || 'TELEMETRY-INGEST',
      created_at: now,
    };
    this.rainfallReadings.push(reading);
    this.evaluateLocationRisk(loc.id, { isSimulated: reading.is_simulated });
    this.evaluateAutomaticThreatsForLocation(loc.id);
    return reading;
  }

  recordWaterLevelReading(input: {
    location_id: number;
    sensor_id?: string;
    water_level_cm: number;
    rate_of_rise_cm_h?: number;
    battery_pct?: number;
    is_simulated?: boolean;
    data_source?: string;
    timestamp?: string;
  }): WaterLevelReading | null {
    const loc = this.locations.find((l) => l.id === input.location_id);
    if (!loc) return null;
    const now = this.nowIso();
    const reading: WaterLevelReading = {
      id: this.nextId.waterLevel++,
      location_id: loc.id,
      location_name: loc.name,
      sensor_id: input.sensor_id || `WLS-${loc.zone_code}`,
      timestamp: input.timestamp || now,
      water_level_cm: Number(input.water_level_cm ?? 0),
      rate_of_rise_cm_h: Number(input.rate_of_rise_cm_h ?? 0),
      battery_pct: Number(input.battery_pct ?? 95),
      sensor_status: 'ONLINE',
      is_simulated: input.is_simulated ?? false,
      data_source: input.data_source || 'TELEMETRY-INGEST',
      created_at: now,
    };
    this.waterLevelReadings.push(reading);
    this.evaluateLocationRisk(loc.id, { isSimulated: reading.is_simulated });
    this.evaluateAutomaticThreatsForLocation(loc.id);
    return reading;
  }

  evaluateLocationRisk(
    locationId: number,
    options?: { isSimulated?: boolean; skipSmsTrigger?: boolean }
  ): FloodRiskAssessment | null {
    const loc = this.locations.find((l) => l.id === locationId);
    if (!loc) return null;

    const latestWl = this.getLatestWaterLevel(locationId);
    const latestRf = this.getLatestRainfall(locationId);
    const latestWeather = this.getLatestWeather(locationId);

    let effectiveRainfall: number | null = latestRf ? latestRf.rainfall_rate_mm_h : null;
    if (latestWeather && (latestWeather.rain_rate_mm_h || latestWeather.precipitation_mm)) {
      const wRain =
        (latestWeather.rain_rate_mm_h ?? 0) > 0
          ? latestWeather.rain_rate_mm_h ?? 0
          : latestWeather.precipitation_mm ?? 0;
      if (latestRf) {
        if (!latestWeather.is_simulated || latestWeather.timestamp >= latestRf.timestamp) {
          effectiveRainfall =
            wRain > 0 ? Math.max(wRain, latestRf.rainfall_rate_mm_h) : latestRf.rainfall_rate_mm_h;
        }
      } else {
        effectiveRainfall = wRain;
      }
    }

    let effectiveAccum: number | null = latestRf ? latestRf.cumulative_3h_mm : null;
    if (latestWeather) {
      const cutoff = new Date(latestWeather.timestamp).getTime() - 3 * 3600_000;
      const weatherAccum = this.weatherReadings
        .filter((w) => w.location_id === locationId && new Date(w.timestamp).getTime() >= cutoff)
        .reduce((sum, w) => sum + (w.precipitation_mm ?? 0), 0);
      if (weatherAccum > 0) {
        effectiveAccum = Math.max(effectiveAccum ?? 0, Math.round(weatherAccum * 10) / 10);
      }
    }

    const result = calculateRiskFactors(
      {
        rainfall_rate_mm_h: effectiveRainfall,
        cumulative_3h_mm: effectiveAccum,
        water_level_cm: latestWl ? latestWl.water_level_cm : null,
        rate_of_rise_cm_h: latestWl ? latestWl.rate_of_rise_cm_h : null,
        weather_condition: latestWeather?.weather_condition ?? null,
      },
      {
        location_id: loc.id,
        name: loc.name,
        vulnerability_index: loc.vulnerability_index,
        warning_water_level_cm: loc.warning_water_level_cm,
        danger_water_level_cm: loc.danger_water_level_cm,
        drainage_capacity_score: loc.drainage_capacity_score,
      }
    );

    const isSimulatedEval =
      options?.isSimulated !== undefined
        ? options.isSimulated
        : Boolean(
            (latestWl ? latestWl.is_simulated : true) &&
              (latestRf ? latestRf.is_simulated : true) &&
              (latestWeather ? latestWeather.is_simulated : true)
          );

    const nowIso = this.nowIso();
    const assessment: FloodRiskAssessment = {
      id: this.nextId.risk++,
      location_id: loc.id,
      location_name: loc.name,
      timestamp: nowIso,
      risk_score: result.score,
      risk_level: result.level,
      rainfall_factor: Number(result.breakdown.rainfall_intensity_factor ?? 0),
      rain_accum_factor: Number(result.breakdown.rain_accumulation_factor ?? 0),
      water_level_factor: Number(result.breakdown.water_level_factor ?? 0),
      rise_rate_factor: Number(result.breakdown.rise_rate_factor ?? 0),
      vulnerability_factor: Number(result.breakdown.vulnerability_factor ?? 0),
      factors_json: JSON.stringify(result.breakdown),
      breakdown: result.breakdown,
      is_simulated: isSimulatedEval,
      data_source:
        !isSimulatedEval
          ? `RISK-ENGINE (${latestWeather?.data_source || 'LIVE TELEMETRY'})`
          : 'AUTOMATED-RISK-ENGINE',
    };

    this.riskAssessments.push(assessment);
    if (this.riskAssessments.length > 500) {
      this.riskAssessments = this.riskAssessments.slice(-300);
    }

    // Stage 8 Risk History
    this.riskHistory.push({
      id: this.nextId.riskHistory++,
      location_id: loc.id,
      location_name: loc.name,
      latitude: loc.latitude,
      longitude: loc.longitude,
      rainfall_mm_h: effectiveRainfall,
      risk_score: result.score,
      risk_level: result.level,
      timestamp: nowIso,
    });
    if (this.riskHistory.length > 2000) {
      this.riskHistory = this.riskHistory.slice(-1500);
    }

    // Stage 7 Risk Alerts
    this.evaluateRiskAlert(loc, result.score, result.contributing_factors);

    // Stage 9: Automatic CRITICAL Flood Alert Approval Request (NEVER auto-send SMS)
    if (!options?.skipSmsTrigger) {
      const condParts: string[] = [];
      if (effectiveRainfall !== null && effectiveRainfall > 0) {
        condParts.push(`Rain ${effectiveRainfall.toFixed(1)} mm/h`);
      }
      if (latestWl) {
        const riseTxt =
          latestWl.rate_of_rise_cm_h > 0
            ? ` (+${latestWl.rate_of_rise_cm_h.toFixed(1)} cm/h)`
            : '';
        condParts.push(`Water ${latestWl.water_level_cm.toFixed(1)} cm${riseTxt}`);
      }
      if (latestWeather?.weather_condition) {
        condParts.push(latestWeather.weather_condition);
      }
      const detectedCondition =
        condParts.join(', ') ||
        result.contributing_factors[0] ||
        'Critical flood risk threshold exceeded';

      smsService.createOrUpdateCriticalAlertApproval({
        locationKey: `station:${loc.id}`,
        locationName: loc.name,
        stationId: loc.id,
        latitude: loc.latitude,
        longitude: loc.longitude,
        riskScore: result.score,
        riskLevel: result.level,
        condition: detectedCondition,
        timestampIso: nowIso,
        isSimulated: isSimulatedEval,
        triggerType: isSimulatedEval ? 'SIMULATED_TEST' : 'AUTOMATIC_CRITICAL',
      });
    }

    return assessment;
  }

  evaluateRiskAlert(loc: LocationRecord, riskScore: number, contributingFactors: string[]) {
    if (riskScore < HIGH_THRESHOLD) return;
    const severity: 'HIGH' | 'VERY HIGH' = riskScore >= VERY_HIGH_THRESHOLD ? 'VERY HIGH' : 'HIGH';

    // Deduplicate consecutive alerts of same severity per location
    for (let i = this.riskAlerts.length - 1; i >= 0; i--) {
      if (this.riskAlerts[i].location_id === loc.id) {
        if (this.riskAlerts[i].severity === severity) return;
        break;
      }
    }

    const nowIso = this.nowIso();
    this.riskAlerts.push({
      id: this.nextId.riskAlert++,
      location_id: loc.id,
      location_name: loc.name,
      severity,
      risk_score: riskScore,
      headline: `${severity} Flood Risk Alert: ${loc.name}`,
      message: `Composite flood risk at ${loc.name} reached ${riskScore.toFixed(1)}/100 (${severity}).`,
      contributing_factors: contributingFactors,
      channel: 'in_app',
      created_at: nowIso,
    });
  }

  evaluateAutomaticThreatsForLocation(locationId: number): ThreatEvent | null {
    const loc = this.locations.find((l) => l.id === locationId);
    if (!loc) return null;

    const latestWl = this.getLatestWaterLevel(locationId);
    const latestRf = this.getLatestRainfall(locationId);
    const latestWeather = this.getLatestWeather(locationId);
    const latestRisk = this.getLatestRiskAssessment(locationId);

    if (!latestWl && !latestRf && !latestWeather) return null;

    let effectiveRain: number | null = latestRf ? latestRf.rainfall_rate_mm_h : null;
    if (latestWeather && (latestWeather.rain_rate_mm_h || latestWeather.precipitation_mm)) {
      const wRain =
        (latestWeather.rain_rate_mm_h ?? 0) > 0
          ? latestWeather.rain_rate_mm_h ?? 0
          : latestWeather.precipitation_mm ?? 0;
      effectiveRain = effectiveRain !== null ? Math.max(effectiveRain, wRain) : wRain;
    }

    const riskScore = latestRisk ? latestRisk.risk_score : null;
    const detection = evaluateThreatDetection(
      {
        rainfall_rate_mm_h: effectiveRain,
        cumulative_3h_mm: latestRf ? latestRf.cumulative_3h_mm : null,
        water_level_cm: latestWl ? latestWl.water_level_cm : null,
        rate_of_rise_cm_h: latestWl ? latestWl.rate_of_rise_cm_h : null,
        weather_condition: latestWeather?.weather_condition ?? null,
      },
      {
        location_id: loc.id,
        name: loc.name,
        vulnerability_index: loc.vulnerability_index,
        warning_water_level_cm: loc.warning_water_level_cm,
        danger_water_level_cm: loc.danger_water_level_cm,
      },
      riskScore
    );

    const activeThreat = this.threats.find((t) => t.location_id === loc.id && t.is_active) || null;
    const wlValue = latestWl ? latestWl.water_level_cm : 0;

    if (detection.triggered) {
      if (!activeThreat) {
        const nowIso = this.nowIso();
        const threat: ThreatEvent = {
          id: this.nextId.threat++,
          location_id: loc.id,
          location_name: loc.name,
          zone_code: loc.zone_code,
          threat_type: detection.threat_type,
          severity: detection.severity,
          trigger_reason: detection.trigger_reason,
          initial_risk_score: riskScore ?? 0,
          peak_water_level_cm: wlValue,
          is_active: true,
          is_simulated: true,
          detected_at: nowIso,
          resolved_at: null,
          created_at: nowIso,
        };
        this.threats.push(threat);

        this.alerts.push({
          id: this.nextId.alert++,
          threat_event_id: threat.id,
          location_id: loc.id,
          location_name: loc.name,
          zone_code: loc.zone_code,
          severity: threat.severity,
          headline: `THREAT ADVISORY: ${loc.name}`,
          message: threat.trigger_reason,
          recommended_action: RISK_CONFIG.recommended_actions[detection.severity],
          status: 'ACTIVE',
          is_simulated: true,
          created_at: nowIso,
          acknowledged_at: null,
          acknowledged_by: null,
          resolved_at: null,
          resolution_notes: null,
        });
        return threat;
      } else {
        if (wlValue > activeThreat.peak_water_level_cm) {
          activeThreat.peak_water_level_cm = wlValue;
        }
        return activeThreat;
      }
    } else if (activeThreat && detection.deescalate) {
      const nowIso = this.nowIso();
      activeThreat.is_active = false;
      activeThreat.resolved_at = nowIso;
      for (const a of this.alerts) {
        if (a.threat_event_id === activeThreat.id && a.status !== 'RESOLVED') {
          a.status = 'RESOLVED';
          a.resolved_at = nowIso;
          a.resolution_notes = 'Auto-resolved: water levels receded below warning margin.';
        }
      }
    }

    return null;
  }

  getDashboardSummary() {
    const locations = this.getAllLocationsWithStatus();
    const activeThreats = this.threats
      .filter((t) => t.is_active)
      .sort((a, b) => new Date(b.detected_at).getTime() - new Date(a.detected_at).getTime());
    const recentAlerts = [...this.alerts]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 10);

    const distribution: Record<string, number> = {
      LOW: 0,
      MODERATE: 0,
      HIGH: 0,
      CRITICAL: 0,
    };
    const scores: number[] = [];
    let maxRainfall = 0;
    let highestWl = 0;

    for (const loc of locations) {
      const lvl = loc.current_risk_level || 'LOW';
      distribution[lvl] = (distribution[lvl] || 0) + 1;
      if (loc.current_risk_score !== null) scores.push(loc.current_risk_score);
      if ((loc.current_rainfall_rate_mm_h ?? 0) > maxRainfall) {
        maxRainfall = loc.current_rainfall_rate_mm_h ?? 0;
      }
      if ((loc.current_water_level_cm ?? 0) > highestWl) {
        highestWl = loc.current_water_level_cm ?? 0;
      }
    }

    let overallLevel = 'LOW';
    if (distribution.CRITICAL > 0) overallLevel = 'CRITICAL';
    else if (distribution.HIGH > 0) overallLevel = 'HIGH';
    else if (distribution.MODERATE > 0) overallLevel = 'MODERATE';

    const avgScore =
      scores.length > 0 ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : 0;

    const targetLoc = this.locations.find((l) => l.id === 1) || this.locations[0] || null;
    const recentTrends = targetLoc
      ? this.waterLevelReadings
          .filter((r) => r.location_id === targetLoc.id)
          .slice(-10)
          .map((wl) => {
            const rf = this.rainfallReadings.find(
              (r) => r.location_id === targetLoc.id && r.timestamp === wl.timestamp
            );
            const d = new Date(wl.timestamp);
            const hh = String(d.getHours()).padStart(2, '0');
            const mm = String(d.getMinutes()).padStart(2, '0');
            return {
              timestamp: `${hh}:${mm}`,
              rainfall_mm_h: rf ? rf.rainfall_rate_mm_h : 0,
              water_level_cm: wl.water_level_cm,
              location_name: targetLoc.name,
            };
          })
      : [];

    const weatherSummary = this.getWeatherStatus();
    const freshnessStatus = weatherSummary.status;
    let notice =
      'DEMO / SIMULATED DATASET: All sensor readings are synthetically modeled for academic evaluation.';
    if (freshnessStatus === 'LIVE DATA') {
      notice =
        'LIVE TELEMETRY (DEMO / SIMULATED BASELINE): Real-time observations active from external meteorological API.';
    } else if (freshnessStatus === 'STALE DATA') {
      notice =
        'STALE DATA (DEMO / SIMULATED DATASET): External weather feed exceeds freshness threshold. Showing last recorded observations.';
    }

    return {
      generated_at: this.nowIso(),
      is_demo_dataset: true,
      dataset_notice: notice,
      data_freshness_status: freshnessStatus,
      last_updated: weatherSummary.last_updated,
      last_updated_human: weatherSummary.last_updated_human,
      weather_summary: weatherSummary,
      overall_city_risk_level: overallLevel,
      overall_city_risk_score: avgScore,
      monitored_locations_count: locations.length,
      active_threats_count: activeThreats.length,
      active_alerts_count: recentAlerts.filter((a) => a.status === 'ACTIVE').length,
      max_current_rainfall_mm_h: maxRainfall,
      peak_rainfall_intensity_mmh: maxRainfall,
      highest_water_level_cm: highestWl,
      max_water_level_m: Math.round((highestWl / 100) * 100) / 100,
      risk_distribution: distribution,
      locations,
      active_threats: activeThreats,
      recent_alerts: recentAlerts,
      recent_trends: recentTrends,
    };
  }

  getAvailableScenarios() {
    return [
      {
        id: 'monsoon_cloudburst',
        name: 'Severe Monsoon Cloudburst (Flash Flood)',
        severity: 'CRITICAL',
        description:
          'Simulates a sudden 65 mm/h cloudburst over the Central Railway Underpass. Water level rapidly surges past the strict danger mark (+32 cm/h), triggering instant CRITICAL risk and automatic threat alarm.',
        target_location: 'Central Railway Underpass',
        expected_result:
          'Composite risk score jumps to >90/100, critical alarm sirens trigger, red pulsating marker on map.',
      },
      {
        id: 'moderate_storm',
        name: 'Widespread Moderate Storm',
        severity: 'HIGH',
        description:
          'Simulates steady intense rainfall (32 mm/h) across arterial corridors (Silk Board Junction and Bellandur Spillway). Water levels rise to 85% of danger threshold.',
        target_location: 'Silk Board Junction & Bellandur Spillway',
        expected_result: 'Locations transition to HIGH risk with rapid surge warnings.',
      },
      {
        id: 'receding_water',
        name: 'Post-Storm Drainage & Recovery',
        severity: 'LOW',
        description:
          'Simulates storm cessation (rainfall drops to 0.5 mm/h) with active drainage pumping. Water levels recede by -18 cm/h comfortably below warning mark.',
        target_location: 'All monitored locations',
        expected_result:
          'Active threats de-escalate, alerts auto-resolve, and risk levels normalize to LOW.',
      },
      {
        id: 'reset_baseline',
        name: 'Nominal Dry Baseline',
        severity: 'LOW',
        description:
          'Restores all 6 urban stations to safe, dry baseline conditions (0-1.5 mm/h rain, safe water levels, 0 active threats).',
        target_location: 'Citywide',
        expected_result: 'All stations show green nominal status on map and gauges.',
      },
    ];
  }

  estimateAreaImpact(params: {
    location_id: number;
    rainfall_rate_mm_h: number;
    cumulative_3h_mm: number;
    water_level_cm: number;
    rate_of_rise_cm_h: number;
    affected_area_km2: number;
  }) {
    const location = this.locations.find((l) => l.id === params.location_id);
    if (!location) {
      throw new Error(`Location ${params.location_id} was not found.`);
    }

    const res = calculateRiskFactors(
      {
        rainfall_rate_mm_h: params.rainfall_rate_mm_h,
        cumulative_3h_mm: params.cumulative_3h_mm,
        water_level_cm: params.water_level_cm,
        rate_of_rise_cm_h: params.rate_of_rise_cm_h,
      },
      {
        vulnerability_index: location.vulnerability_index,
        danger_water_level_cm: location.danger_water_level_cm,
        drainage_capacity_score: location.drainage_capacity_score,
      }
    );

    const hazardFraction = Math.max(0, Math.min(1, res.score / 100));
    const vulnerability = Math.max(0, Math.min(1, location.vulnerability_index / 10));
    const drainageModifier =
      1.2 - ((Math.max(1, Math.min(10, location.drainage_capacity_score)) - 1) / 9) * 0.4;
    const exposedFraction = Math.max(
      0,
      Math.min(1, hazardFraction * (0.65 + 0.35 * vulnerability) * drainageModifier)
    );
    const exposedArea = Math.round(params.affected_area_km2 * exposedFraction * 100) / 100;
    const impactIndex = Math.round(exposedFraction * 100);
    const impactLevel =
      impactIndex >= 80
        ? 'CRITICAL'
        : impactIndex >= 60
        ? 'HIGH'
        : impactIndex >= 35
        ? 'MODERATE'
        : 'LOW';

    return {
      location_id: location.id,
      location_name: location.name,
      risk_score: Math.round(res.score * 10) / 10,
      risk_level: res.level,
      impact_index: impactIndex,
      impact_level: impactLevel,
      affected_area_km2: params.affected_area_km2,
      estimated_exposed_area_km2: exposedArea,
      estimated_exposed_area_pct: Math.round(exposedFraction * 1000) / 10,
      proxy_exposure_units: Math.round(exposedArea * 100),
      breakdown: res.breakdown,
      assumptions: [
        'This is a screening simulation based on the project risk score, site vulnerability, drainage capacity, and user supplied area.',
        'Proxy exposure units equal estimated exposed area in hectares; they are not people, buildings, or damage counts.',
        'No flood-depth terrain model, census population, building inventory, or asset valuation dataset is connected.',
      ],
      is_simulated: true,
    };
  }

  injectScenario(scenarioId: string, locationId?: number | null) {
    const nowIso = this.nowIso();
    if (this.locations.length === 0) {
      throw new Error('No monitored locations found in database.');
    }

    if (scenarioId === 'monsoon_cloudburst') {
      const target =
        (locationId ? this.locations.find((l) => l.id === locationId) : null) ||
        this.locations.find((l) => l.name.includes('Underpass')) ||
        this.locations[0];

      const danger = target.danger_water_level_cm;
      const criticalWl = Math.round((danger + 15.0) * 10) / 10;
      const rainRate = 62.5;
      const rainAccum = 85.0;
      const riseRate = 32.0;

      this.rainfallReadings.push({
        id: this.nextId.rainfall++,
        location_id: target.id,
        location_name: target.name,
        sensor_id: `ARG-${target.zone_code}-01`,
        timestamp: nowIso,
        rainfall_rate_mm_h: rainRate,
        cumulative_1h_mm: 42.0,
        cumulative_3h_mm: rainAccum,
        cumulative_24h_mm: 110.0,
        sensor_status: 'ONLINE',
        is_simulated: true,
        data_source: 'VIVA-DEMO-SIMULATION',
        created_at: nowIso,
      });

      this.waterLevelReadings.push({
        id: this.nextId.waterLevel++,
        location_id: target.id,
        location_name: target.name,
        sensor_id: `WL-${target.zone_code}-01`,
        timestamp: nowIso,
        water_level_cm: criticalWl,
        rate_of_rise_cm_h: riseRate,
        battery_pct: 94,
        sensor_status: 'ONLINE',
        is_simulated: true,
        data_source: 'VIVA-DEMO-SIMULATION',
        created_at: nowIso,
      });

      const assessment = this.evaluateLocationRisk(target.id, { isSimulated: true });
      const threat = this.evaluateAutomaticThreatsForLocation(target.id);

      this.auditLogs.push({
        id: this.nextId.auditLog++,
        action_type: 'SCENARIO_INJECT',
        actor: 'Operator',
        details: `Injected monsoon_cloudburst at ${target.name}`,
        timestamp: nowIso,
      });

      return {
        scenario: scenarioId,
        status: 'APPLIED',
        message: `Cloudburst injected at ${target.name}! Water level is ${criticalWl} cm (Danger: ${danger} cm).`,
        location_name: target.name,
        risk_score: assessment?.risk_score ?? 90.0,
        risk_level: assessment?.risk_level ?? 'CRITICAL',
        active_threat_triggered: threat !== null,
      };
    }

    if (scenarioId === 'moderate_storm') {
      let affectedCount = 0;
      for (const loc of this.locations) {
        const isVulnerable =
          loc.vulnerability_index >= 7.0 ||
          loc.name.includes('Junction') ||
          loc.name.includes('Spillway');
        const rain = isVulnerable ? 34.0 : 18.0;
        const accum = isVulnerable ? 52.0 : 24.0;
        const wlLevel = Math.round(0.85 * loc.danger_water_level_cm * 10) / 10;
        const rise = isVulnerable ? 16.0 : 6.0;

        this.rainfallReadings.push({
          id: this.nextId.rainfall++,
          location_id: loc.id,
          location_name: loc.name,
          sensor_id: `ARG-${loc.zone_code}-01`,
          timestamp: nowIso,
          rainfall_rate_mm_h: rain,
          cumulative_1h_mm: Math.round(rain * 0.7 * 10) / 10,
          cumulative_3h_mm: accum,
          cumulative_24h_mm: Math.round(accum * 1.5 * 10) / 10,
          sensor_status: 'ONLINE',
          is_simulated: true,
          data_source: 'VIVA-DEMO-SIMULATION',
          created_at: nowIso,
        });

        this.waterLevelReadings.push({
          id: this.nextId.waterLevel++,
          location_id: loc.id,
          location_name: loc.name,
          sensor_id: `WL-${loc.zone_code}-01`,
          timestamp: nowIso,
          water_level_cm: wlLevel,
          rate_of_rise_cm_h: rise,
          battery_pct: 95,
          sensor_status: 'ONLINE',
          is_simulated: true,
          data_source: 'VIVA-DEMO-SIMULATION',
          created_at: nowIso,
        });
        affectedCount++;
      }

      for (const loc of this.locations) {
        this.evaluateLocationRisk(loc.id, { isSimulated: true });
        this.evaluateAutomaticThreatsForLocation(loc.id);
      }

      return {
        scenario: scenarioId,
        status: 'APPLIED',
        message: `Widespread moderate storm simulated across ${affectedCount} monitoring stations.`,
        locations_affected: affectedCount,
      };
    }

    if (scenarioId === 'receding_water') {
      for (const loc of this.locations) {
        const safeWl = Math.round(0.4 * loc.warning_water_level_cm * 10) / 10;
        this.rainfallReadings.push({
          id: this.nextId.rainfall++,
          location_id: loc.id,
          location_name: loc.name,
          sensor_id: `ARG-${loc.zone_code}-01`,
          timestamp: nowIso,
          rainfall_rate_mm_h: 0.4,
          cumulative_1h_mm: 0.4,
          cumulative_3h_mm: 3.5,
          cumulative_24h_mm: 25.0,
          sensor_status: 'ONLINE',
          is_simulated: true,
          data_source: 'VIVA-DEMO-SIMULATION',
          created_at: nowIso,
        });
        this.waterLevelReadings.push({
          id: this.nextId.waterLevel++,
          location_id: loc.id,
          location_name: loc.name,
          sensor_id: `WL-${loc.zone_code}-01`,
          timestamp: nowIso,
          water_level_cm: safeWl,
          rate_of_rise_cm_h: -18.0,
          battery_pct: 96,
          sensor_status: 'ONLINE',
          is_simulated: true,
          data_source: 'VIVA-DEMO-SIMULATION',
          created_at: nowIso,
        });
      }

      for (const loc of this.locations) {
        this.evaluateLocationRisk(loc.id, { isSimulated: true });
        this.evaluateAutomaticThreatsForLocation(loc.id);
      }

      return {
        scenario: scenarioId,
        status: 'APPLIED',
        message:
          'Storm receded and flood drainage activated. Threats successfully de-escalated.',
      };
    }

    if (scenarioId === 'reset_baseline') {
      return this.resetToDryBaseline();
    }

    throw new Error(`Unknown scenario ID '${scenarioId}'.`);
  }

  resetToDryBaseline() {
    const nowIso = this.nowIso();
    let threatsResolved = 0;
    let alertsResolved = 0;

    for (const t of this.threats) {
      if (t.is_active) {
        t.is_active = false;
        t.resolved_at = nowIso;
        threatsResolved++;
      }
    }

    for (const a of this.alerts) {
      if (a.status === 'ACTIVE' || a.status === 'ACKNOWLEDGED') {
        a.status = 'RESOLVED';
        a.resolved_at = nowIso;
        a.resolution_notes = 'Simulation reset to dry baseline.';
        alertsResolved++;
      }
    }

    for (const loc of this.locations) {
      this.rainfallReadings.push({
        id: this.nextId.rainfall++,
        location_id: loc.id,
        location_name: loc.name,
        sensor_id: `ARG-${loc.zone_code}-01`,
        timestamp: nowIso,
        rainfall_rate_mm_h: 0.0,
        cumulative_1h_mm: 0.0,
        cumulative_3h_mm: 0.0,
        cumulative_24h_mm: 1.2,
        sensor_status: 'ONLINE',
        is_simulated: true,
        data_source: 'BASELINE-RESET',
        created_at: nowIso,
      });

      this.waterLevelReadings.push({
        id: this.nextId.waterLevel++,
        location_id: loc.id,
        location_name: loc.name,
        sensor_id: `WL-${loc.zone_code}-01`,
        timestamp: nowIso,
        water_level_cm: Math.round(0.25 * loc.warning_water_level_cm * 10) / 10,
        rate_of_rise_cm_h: 0.0,
        battery_pct: 98,
        sensor_status: 'ONLINE',
        is_simulated: true,
        data_source: 'BASELINE-RESET',
        created_at: nowIso,
      });

      this.evaluateLocationRisk(loc.id, { isSimulated: true, skipSmsTrigger: true });
    }

    return {
      scenario: 'reset_baseline',
      status: 'APPLIED',
      message: 'All 6 monitored stations successfully restored to nominal dry baseline.',
      active_threats_resolved: threatsResolved,
      active_alerts_resolved: alertsResolved,
    };
  }

  acknowledgeAlert(alertId: number, operatorName: string, notes?: string): AlertRecord | null {
    const alert = this.alerts.find((a) => a.id === alertId);
    if (!alert) return null;
    alert.status = 'ACKNOWLEDGED';
    alert.acknowledged_at = this.nowIso();
    alert.acknowledged_by = operatorName || 'Operator';
    if (notes) alert.resolution_notes = notes;
    return alert;
  }

  resolveAlert(alertId: number, _operatorName: string, resolutionNotes: string): AlertRecord | null {
    const alert = this.alerts.find((a) => a.id === alertId);
    if (!alert) return null;
    const nowIso = this.nowIso();
    alert.status = 'RESOLVED';
    alert.resolved_at = nowIso;
    alert.resolution_notes = resolutionNotes || 'Incident resolved.';
    if (alert.threat_event_id) {
      const threat = this.threats.find((t) => t.id === alert.threat_event_id);
      if (threat && threat.is_active) {
        threat.is_active = false;
        threat.resolved_at = nowIso;
      }
    }
    return alert;
  }

  getUserLocationsForUser(ownerUid?: string): UserMonitoredLocation[] {
    if (!ownerUid) return this.userLocations;
    return this.userLocations.filter((l) => l.ownerUid === ownerUid);
  }

  addUserLocation(
    payload: Record<string, unknown>,
    ownerUid?: string,
    actorName?: string
  ): UserMonitoredLocation {
    const nowIso = this.nowIso();
    const loc: UserMonitoredLocation = {
      id: this.nextId.userLocation++,
      ownerUid: ownerUid || null,
      name: String(payload.name || 'Assessed Location'),
      latitude: Number(payload.latitude ?? 12.9716),
      longitude: Number(payload.longitude ?? 77.5946),
      elevation_m: Number(payload.elevation_m ?? 900.0),
      risk_score: Number(payload.risk_score ?? 15.0),
      risk_level: String(payload.risk_level || 'LOW'),
      is_favorite: Boolean(payload.is_favorite ?? false),
      notes: String(payload.notes || ''),
      address: String(payload.address || ''),
      accuracy_m:
        payload.accuracy_m !== undefined && payload.accuracy_m !== null
          ? Number(payload.accuracy_m)
          : null,
      is_gps_origin: Boolean(payload.is_gps_origin ?? false),
      assessment_data: String(payload.assessment_data || ''),
      created_at: nowIso,
    };
    this.userLocations.unshift(loc);
    this.auditLogs.push({
      id: this.nextId.auditLog++,
      action_type: 'CREATE_LOCATION',
      actor: actorName || 'Operator',
      details: `Saved monitored location: ${loc.name} (${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)})`,
      timestamp: nowIso,
    });
    return loc;
  }

  deleteUserLocation(
    locId: number,
    ownerUid?: string
  ): { ok: boolean; name?: string; forbidden?: boolean } {
    const idx = this.userLocations.findIndex((l) => l.id === locId);
    if (idx === -1) return { ok: false };
    const existing = this.userLocations[idx];
    if (ownerUid && existing.ownerUid && existing.ownerUid !== ownerUid) {
      return { ok: false, forbidden: true };
    }
    if (ownerUid && !existing.ownerUid) {
      return { ok: false, forbidden: true };
    }
    const name = existing.name;
    this.userLocations.splice(idx, 1);
    this.auditLogs.push({
      id: this.nextId.auditLog++,
      action_type: 'DELETE_LOCATION',
      actor: ownerUid || 'Operator',
      details: `Removed custom location ID ${locId} (${name})`,
      timestamp: this.nowIso(),
    });
    return { ok: true, name };
  }

  getCommunityReportsScoped(options: {
    isAdmin: boolean;
    uid?: string;
    scope?: string;
    statusFilter?: string;
  }): CommunityFloodReport[] {
    const scope = String(options.scope || 'public').toLowerCase();
    const statusFilter = options.statusFilter ? String(options.statusFilter).toUpperCase() : '';

    return this.communityReports.filter((r) => {
      if (options.isAdmin) {
        if (scope === 'mine' && options.uid) {
          if (r.reporter_uid !== options.uid) return false;
        }
        return !statusFilter || r.status === statusFilter;
      }

      // Public USER role scoping:
      if (scope === 'mine') {
        if (!options.uid || r.reporter_uid !== options.uid) return false;
        return !statusFilter || r.status === statusFilter;
      }

      // Public verified hazard feed (+ own reports if explicitly requested)
      const isPublicVerified = r.status === 'VERIFIED' || r.status === 'RESOLVED';
      const isOwn = Boolean(options.uid && r.reporter_uid === options.uid);
      if (scope === 'all_visible') {
        if (!isPublicVerified && !isOwn) return false;
      } else if (!isPublicVerified) {
        return false;
      }
      return !statusFilter || r.status === statusFilter;
    });
  }

  private sanitizePhotoUrl(raw: unknown): string {
    const val = String(raw || '').trim();
    if (!val) {
      return 'https://images.unsplash.com/photo-1547683905-f686c993aae5?w=600&auto=format&fit=crop&q=60';
    }
    if (/^https?:\/\//i.test(val) && val.length <= 1500) {
      return val;
    }
    if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(val) && val.length <= 750_000) {
      return val;
    }
    return 'https://images.unsplash.com/photo-1547683905-f686c993aae5?w=600&auto=format&fit=crop&q=60';
  }

  addCommunityReport(
    payload: Record<string, unknown>,
    reporterUid?: string,
    actorName?: string
  ): CommunityFloodReport {
    const nowIso = this.nowIso();
    const cleanTitle = String(payload.title || payload.location_name || 'Urban Flood Observation')
      .trim()
      .slice(0, 120);
    const report: CommunityFloodReport = {
      id: this.nextId.communityReport++,
      title: cleanTitle,
      reporter_uid: reporterUid || null,
      location_name: String(payload.location_name || 'Urban Locus').trim().slice(0, 120),
      latitude: Number(payload.latitude ?? 12.9716),
      longitude: Number(payload.longitude ?? 77.5946),
      severity: String(payload.severity || 'MODERATE').toUpperCase(),
      water_depth_cm: Math.max(0, Math.min(500, Number(payload.water_depth_cm ?? 20.0))),
      road_blocked: Boolean(payload.road_blocked ?? false),
      description: String(payload.description || 'Water accumulating on street.').trim().slice(0, 1200),
      photo_url: this.sanitizePhotoUrl(payload.photo_url),
      status: 'PENDING',
      reporter_name: String(payload.reporter_name || actorName || 'Citizen Observer').trim().slice(0, 80),
      incident_timestamp:
        typeof payload.incident_timestamp === 'string' && payload.incident_timestamp.trim()
          ? payload.incident_timestamp.trim()
          : nowIso,
      created_at: nowIso,
      verified_at: null,
      reviewed_by: null,
      reviewed_at: null,
      moderator_notes: null,
    };
    this.communityReports.unshift(report);
    this.auditLogs.push({
      id: this.nextId.auditLog++,
      action_type: 'SUBMIT_COMMUNITY_REPORT',
      actor: report.reporter_name,
      details: `Submitted Report #${report.id}: ${report.title} at ${report.location_name}`,
      timestamp: nowIso,
    });
    return report;
  }

  moderateCommunityReport(
    reportId: number,
    status: string,
    notes?: string,
    reviewerEmail?: string
  ): CommunityFloodReport | null {
    const report = this.communityReports.find((r) => r.id === reportId);
    if (!report) return null;
    const rawStatus = String(status || 'VERIFIED').trim().toUpperCase();
    const normalizedMap: Record<string, CommunityFloodReport['status']> = {
      PENDING: 'PENDING',
      UNDER_REVIEW: 'UNDER_REVIEW',
      UNDER_INVESTIGATION: 'UNDER_REVIEW',
      VERIFIED: 'VERIFIED',
      CONFIRMED: 'VERIFIED',
      REJECTED: 'REJECTED',
      RESOLVED: 'RESOLVED',
    };
    const nextStatus = normalizedMap[rawStatus] || 'VERIFIED';
    const nowIso = this.nowIso();
    report.status = nextStatus;
    report.moderator_notes =
      notes !== undefined && String(notes).trim()
        ? String(notes).trim().slice(0, 600)
        : nextStatus === 'VERIFIED'
        ? 'Confirmed via control room telemetry.'
        : nextStatus === 'UNDER_REVIEW'
        ? 'Escalated for field verification.'
        : nextStatus === 'REJECTED'
        ? 'Insufficient evidence or duplicate report.'
        : 'Updated by administrator.';
    report.reviewed_by = reviewerEmail || 'Administrator';
    report.reviewed_at = nowIso;
    if (nextStatus === 'VERIFIED') {
      report.verified_at = nowIso;
    }
    this.auditLogs.push({
      id: this.nextId.auditLog++,
      action_type: 'MODERATE_REPORT',
      actor: reviewerEmail || 'Admin',
      details: `Moderated Report #${reportId} (${report.location_name}) to ${nextStatus}`,
      timestamp: nowIso,
    });
    return report;
  }

  getPlatformSettings(): import('./types.js').PlatformSettings {
    if (!this.platformSettingsCache) {
      this.platformSettingsCache = this.loadPlatformSettings();
    }
    const c = this.platformSettingsCache;
    const mod = c.moderateRiskThreshold ?? 35;
    const mins = Math.max(1, Math.round((c.monitoringIntervalSec || 60) / 60));
    return {
      ...c,
      moderateRiskThreshold: mod,
      monitoringIntervalMinutes: c.monitoringIntervalMinutes ?? mins,
      allowUserRegistration: c.publicRegistrationEnabled,
      allowPublicReporting: c.publicReportingEnabled,
      smsAlertsEnabled: c.smsAlertsGloballyEnabled,
      maintenanceMessage: c.maintenanceBanner,
      thresholds: {
        moderate: mod,
        high: c.highRiskThreshold,
        critical: c.criticalRiskThreshold,
      },
    };
  }

  updatePlatformSettings(
    patch: Partial<import('./types.js').PlatformSettings>,
    actorEmail: string
  ): import('./types.js').PlatformSettings {
    const cur = this.getPlatformSettings();
    const clamp = (val: unknown, min: number, max: number, fallback: number) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.max(min, Math.min(max, Math.round(n)));
    };
    const nextModerate = clamp(
      patch.thresholds?.moderate ?? patch.moderateRiskThreshold,
      10,
      60,
      cur.moderateRiskThreshold ?? 35
    );
    const nextHigh = clamp(
      patch.thresholds?.high ?? patch.highRiskThreshold,
      Math.max(nextModerate + 5, 30),
      85,
      cur.highRiskThreshold
    );
    const nextCrit = clamp(
      patch.thresholds?.critical ?? patch.criticalRiskThreshold,
      Math.max(nextHigh + 5, 50),
      99,
      cur.criticalRiskThreshold
    );

    const intervalMins = patch.monitoringIntervalMinutes !== undefined
      ? clamp(patch.monitoringIntervalMinutes, 1, 120, cur.monitoringIntervalMinutes ?? 15)
      : cur.monitoringIntervalMinutes ?? Math.max(1, Math.round(cur.monitoringIntervalSec / 60));
    const intervalSec = patch.monitoringIntervalSec !== undefined
      ? clamp(patch.monitoringIntervalSec, 10, 7200, cur.monitoringIntervalSec)
      : intervalMins * 60;

    const regEnabled =
      patch.allowUserRegistration !== undefined
        ? Boolean(patch.allowUserRegistration)
        : patch.publicRegistrationEnabled !== undefined
        ? Boolean(patch.publicRegistrationEnabled)
        : cur.publicRegistrationEnabled;

    const reportEnabled =
      patch.allowPublicReporting !== undefined
        ? Boolean(patch.allowPublicReporting)
        : patch.publicReportingEnabled !== undefined
        ? Boolean(patch.publicReportingEnabled)
        : cur.publicReportingEnabled;

    const smsEnabled =
      patch.smsAlertsEnabled !== undefined
        ? Boolean(patch.smsAlertsEnabled)
        : patch.smsAlertsGloballyEnabled !== undefined
        ? Boolean(patch.smsAlertsGloballyEnabled)
        : cur.smsAlertsGloballyEnabled;

    const bannerText =
      typeof patch.maintenanceMessage === 'string'
        ? patch.maintenanceMessage.trim().slice(0, 220)
        : typeof patch.maintenanceBanner === 'string'
        ? patch.maintenanceBanner.trim().slice(0, 220)
        : cur.maintenanceBanner;

    const next: import('./types.js').PlatformSettings = {
      warningWaterLevelPct: clamp(patch.warningWaterLevelPct, 40, 95, cur.warningWaterLevelPct),
      moderateRiskThreshold: nextModerate,
      highRiskThreshold: nextHigh,
      criticalRiskThreshold: nextCrit,
      monitoringIntervalSec: intervalSec,
      monitoringIntervalMinutes: intervalMins,
      weatherSyncEnabled:
        patch.weatherSyncEnabled !== undefined ? Boolean(patch.weatherSyncEnabled) : cur.weatherSyncEnabled,
      publicRegistrationEnabled: regEnabled,
      publicReportingEnabled: reportEnabled,
      smsAlertsGloballyEnabled: smsEnabled,
      allowUserRegistration: regEnabled,
      allowPublicReporting: reportEnabled,
      smsAlertsEnabled: smsEnabled,
      maintenanceMode:
        patch.maintenanceMode !== undefined ? Boolean(patch.maintenanceMode) : cur.maintenanceMode,
      maintenanceBanner: bannerText,
      maintenanceMessage: bannerText,
      thresholds: {
        moderate: nextModerate,
        high: nextHigh,
        critical: nextCrit,
      },
      updatedAt: this.nowIso(),
      updatedBy: actorEmail || 'Authorized User',
    };
    this.platformSettingsCache = next;
    this.savePlatformSettings(next);
    this.auditLogs.push({
      id: this.nextId.auditLog++,
      action_type: 'UPDATE_PLATFORM_SETTINGS',
      actor: actorEmail || 'Authorized User',
      details: `Updated platform thresholds (Moderate: ${nextModerate}, High: ${nextHigh}, Critical: ${nextCrit}, Maintenance: ${next.maintenanceMode ? 'ON' : 'OFF'})`,
      timestamp: this.nowIso(),
    });
    return { ...next };
  }

  private platformSettingsCache: import('./types.js').PlatformSettings | null = null;

  private loadPlatformSettings(): import('./types.js').PlatformSettings {
    const defaults: import('./types.js').PlatformSettings = {
      warningWaterLevelPct: 75,
      moderateRiskThreshold: 35,
      highRiskThreshold: HIGH_THRESHOLD,
      criticalRiskThreshold: VERY_HIGH_THRESHOLD,
      monitoringIntervalSec: 900,
      monitoringIntervalMinutes: 15,
      weatherSyncEnabled: true,
      publicRegistrationEnabled: true,
      publicReportingEnabled: true,
      smsAlertsGloballyEnabled: true,
      allowUserRegistration: true,
      allowPublicReporting: true,
      smsAlertsEnabled: true,
      maintenanceMode: false,
      maintenanceBanner: '',
      maintenanceMessage: '',
      thresholds: {
        moderate: 35,
        high: HIGH_THRESHOLD,
        critical: VERY_HIGH_THRESHOLD,
      },
      updatedAt: this.nowIso(),
      updatedBy: 'System Default',
    };
    try {
      const settingsPath = path.resolve(process.cwd(), 'data', 'platform-settings.json');
      if (fs.existsSync(settingsPath)) {
        const parsed = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
        return { ...defaults, ...parsed };
      }
    } catch {
      // Ignore corrupt file and fall back to defaults
    }
    return defaults;
  }

  private savePlatformSettings(settings: import('./types.js').PlatformSettings) {
    try {
      const settingsPath = path.resolve(process.cwd(), 'data', 'platform-settings.json');
      const dir = path.dirname(settingsPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to persist platform settings:', err);
    }
  }

  getRiskAlerts(locationId?: number, limit = 50) {
    return [...this.riskAlerts]
      .filter((a) => !locationId || a.location_id === locationId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, limit);
  }

  getRiskAlertStatus() {
    const cfg = this.getPlatformSettings();
    return {
      alert_channel: 'in_app',
      fcm_enabled: false,
      high_threshold: cfg.highRiskThreshold,
      very_high_threshold: cfg.criticalRiskThreshold,
    };
  }

  getRiskHistory(locationId?: number, hours?: number, limit = 500) {
    const cutoff = hours ? Date.now() - hours * 3600_000 : null;
    return [...this.riskHistory]
      .filter((p) => (!locationId || p.location_id === locationId))
      .filter((p) => !cutoff || new Date(p.timestamp).getTime() >= cutoff)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
      .slice(-limit);
  }
}

export const store = new TelemetryStore();
