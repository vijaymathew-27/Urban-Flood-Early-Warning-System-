import { store } from './store.js';
import type {
  DrainageBlockageStatus,
  IotSensorRecord,
  SensorCategory,
  SensorDataMode,
  SensorDiagnosticAlert,
  SensorEnrichedSnapshot,
  SensorOperationalStatus,
  SensorReadingPoint,
  SensorThresholdDirection,
  SensorTrend,
} from './types.js';

export const SENSOR_CATEGORIES: ReadonlyArray<SensorCategory> = [
  'water_level',
  'rainfall',
  'water_flow',
  'soil_moisture',
  'drainage',
];

const CATEGORY_DEFAULT_UNITS: Record<SensorCategory, string> = {
  water_level: 'cm',
  rainfall: 'mm/h',
  water_flow: 'm/s',
  soil_moisture: '%',
  drainage: '%',
};

const VALID_SENSOR_ID_REGEX = /^[A-Za-z0-9_-]{2,48}$/;
const MAX_POINTS_PER_SENSOR = 1200;

interface SensorStoreBucket {
  sensors: Map<string, IotSensorRecord>;
  readings: Map<string, SensorReadingPoint[]>;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function normalizeMode(raw?: unknown): SensorDataMode {
  return String(raw || '').toLowerCase() === 'demo' ? 'demo' : 'live';
}

function computeStatusForValue(
  sensor: IotSensorRecord,
  value: number | null,
  lastSeenAt: string | null
): SensorOperationalStatus {
  if (!sensor.isActive) return 'Offline';
  if (value === null || !lastSeenAt) return 'Offline';

  const ageMs = Date.now() - new Date(lastSeenAt).getTime();
  if (Number.isNaN(ageMs) || ageMs > sensor.offlineTimeoutMinutes * 60_000) {
    return 'Offline';
  }

  if (sensor.thresholdDirection === 'below') {
    if (value <= sensor.criticalThreshold) return 'Critical';
    if (value <= sensor.warningThreshold) return 'Warning';
    return 'Active';
  }

  if (value >= sensor.criticalThreshold) return 'Critical';
  if (value >= sensor.warningThreshold) return 'Warning';
  return 'Active';
}

function computeTrend(points: SensorReadingPoint[]): {
  trend: SensorTrend;
  deltaFromPrevious: number | null;
} {
  if (!points || points.length < 2) {
    return { trend: 'Stable', deltaFromPrevious: null };
  }
  const latest = points[points.length - 1];
  const prev = points[points.length - 2];
  const delta = round2(latest.value - prev.value);
  const threshold = Math.max(0.2, Math.abs(prev.value) * 0.015);
  if (delta > threshold) return { trend: 'Increasing', deltaFromPrevious: delta };
  if (delta < -threshold) return { trend: 'Decreasing', deltaFromPrevious: delta };
  return { trend: 'Stable', deltaFromPrevious: delta };
}

function deriveBlockageStatus(
  sensorType: SensorCategory,
  value: number | null,
  explicit?: DrainageBlockageStatus | null
): DrainageBlockageStatus | null {
  if (sensorType !== 'drainage') return null;
  if (explicit) return explicit;
  if (value === null) return null;
  if (value >= 75) return 'Blocked';
  if (value >= 45) return 'Partial Blockage';
  return 'Clear';
}

class SensorService {
  // Strictly isolated storage buckets: live hardware sensors vs demo preview dataset
  private liveBucket: SensorStoreBucket = {
    sensors: new Map(),
    readings: new Map(),
  };

  private demoBucket: SensorStoreBucket = {
    sensors: new Map(),
    readings: new Map(),
  };

  private demoTickTimer: NodeJS.Timeout | null = null;
  private pointCounter = 1;

  constructor() {
    this.seedDemoDataset();
  }

  private getBucket(mode: SensorDataMode): SensorStoreBucket {
    return mode === 'demo' ? this.demoBucket : this.liveBucket;
  }

  private nextPointId(prefix: string): string {
    return `${prefix}-${Date.now()}-${this.pointCounter++}`;
  }

  private seedDemoDataset() {
    if (this.demoBucket.sensors.size > 0) return;

    const nowMs = Date.now();
    const locFor = (id: number, fallback: string) =>
      store.locations.find((l) => l.id === id)?.name || fallback;

    const demoSpecs: Array<{
      sensorId: string;
      name: string;
      sensorType: SensorCategory;
      locationId: number;
      unit: string;
      warningThreshold: number;
      criticalThreshold: number;
      thresholdDirection: SensorThresholdDirection;
      baseValue: number;
      amplitude: number;
      slopePerStep: number;
      offline?: boolean;
      description: string;
    }> = [
      {
        sensorId: 'DEMO-WLS-CTR01',
        name: 'Central Underpass Ultrasonic Level',
        sensorType: 'water_level',
        locationId: 1,
        unit: 'cm',
        warningThreshold: 70,
        criticalThreshold: 110,
        thresholdDirection: 'above',
        baseValue: 86,
        amplitude: 8,
        slopePerStep: 0.45,
        description: 'Demo ultrasonic bridge-deck gauge tracking underpass pooling depth.',
      },
      {
        sensorId: 'DEMO-WLS-RIV06',
        name: 'Riverfront Settlement Staff Gauge',
        sensorType: 'water_level',
        locationId: 6,
        unit: 'cm',
        warningThreshold: 180,
        criticalThreshold: 260,
        thresholdDirection: 'above',
        baseValue: 218,
        amplitude: 12,
        slopePerStep: 0.65,
        description: 'Demo compound river-basin level telemetry.',
      },
      {
        sensorId: 'DEMO-ARG-CTR01',
        name: 'Central Tipping-Bucket Rain Gauge',
        sensorType: 'rainfall',
        locationId: 1,
        unit: 'mm/h',
        warningThreshold: 25,
        criticalThreshold: 50,
        thresholdDirection: 'above',
        baseValue: 33,
        amplitude: 7,
        slopePerStep: 0.25,
        description: 'Demo high-resolution precipitation intensity gauge.',
      },
      {
        sensorId: 'DEMO-ARG-STH02',
        name: 'South Spillway Optical Disdrometer',
        sensorType: 'rainfall',
        locationId: 2,
        unit: 'mm/h',
        warningThreshold: 25,
        criticalThreshold: 50,
        thresholdDirection: 'above',
        baseValue: 16,
        amplitude: 4.5,
        slopePerStep: -0.1,
        description: 'Demo basin catchment rainfall sensor.',
      },
      {
        sensorId: 'DEMO-FLW-STH02',
        name: 'South Spillway Doppler Velocity',
        sensorType: 'water_flow',
        locationId: 2,
        unit: 'm/s',
        warningThreshold: 2.8,
        criticalThreshold: 4.2,
        thresholdDirection: 'above',
        baseValue: 3.1,
        amplitude: 0.45,
        slopePerStep: 0.03,
        description: 'Demo acoustic Doppler channel velocity sensor.',
      },
      {
        sensorId: 'DEMO-FLW-EST03',
        name: 'Tech Corridor Channel Flowmeter',
        sensorType: 'water_flow',
        locationId: 3,
        unit: 'm/s',
        warningThreshold: 2.5,
        criticalThreshold: 4.0,
        thresholdDirection: 'above',
        baseValue: 1.7,
        amplitude: 0.25,
        slopePerStep: 0.01,
        description: 'Demo arterial stormwater velocity node.',
      },
      {
        sensorId: 'DEMO-SOIL-EST03',
        name: 'East Basin Tensiometer Probe',
        sensorType: 'soil_moisture',
        locationId: 3,
        unit: '%',
        warningThreshold: 75,
        criticalThreshold: 90,
        thresholdDirection: 'above',
        baseValue: 68,
        amplitude: 4,
        slopePerStep: 0.2,
        description: 'Demo subsurface saturation & infiltration capacity probe.',
      },
      {
        sensorId: 'DEMO-SOIL-NTH05',
        name: 'Northern Ridge Percolation Sensor',
        sensorType: 'soil_moisture',
        locationId: 5,
        unit: '%',
        warningThreshold: 75,
        criticalThreshold: 90,
        thresholdDirection: 'above',
        baseValue: 49,
        amplitude: 3,
        slopePerStep: -0.05,
        offline: true,
        description: 'Demo slope moisture probe (simulated heartbeat timeout for diagnostics).',
      },
      {
        sensorId: 'DEMO-DRN-WST04',
        name: 'Old City Culvert Silt & Blockage Load',
        sensorType: 'drainage',
        locationId: 4,
        unit: '%',
        warningThreshold: 55,
        criticalThreshold: 80,
        thresholdDirection: 'above',
        baseValue: 82,
        amplitude: 4,
        slopePerStep: 0.25,
        description: 'Demo grate occlusion & stormwater backpressure monitor (% blocked).',
      },
      {
        sensorId: 'DEMO-DRN-CTR01',
        name: 'Underpass Pump Sump Occlusion Gauge',
        sensorType: 'drainage',
        locationId: 1,
        unit: '%',
        warningThreshold: 50,
        criticalThreshold: 78,
        thresholdDirection: 'above',
        baseValue: 59,
        amplitude: 5,
        slopePerStep: 0.15,
        description: 'Demo intake screen debris blockage monitor (% blocked).',
      },
    ];

    // Seed 7 days of interval telemetry so 1h, 6h, 24h, 7d, and custom ranges all have clean curves
    const stepMinutes = 15;
    const totalSteps = 140; // ~35 hours at 15m + sparse 7d anchor points

    for (const spec of demoSpecs) {
      const locationName = locFor(spec.locationId, `Station #${spec.locationId}`);
      const lastOffsetMs = spec.offline ? -45 * 60_000 : -60_000;
      const lastSeenIso = new Date(nowMs + lastOffsetMs).toISOString();

      const record: IotSensorRecord = {
        sensorId: spec.sensorId,
        name: spec.name,
        sensorType: spec.sensorType,
        locationId: spec.locationId,
        locationName,
        unit: spec.unit,
        warningThreshold: spec.warningThreshold,
        criticalThreshold: spec.criticalThreshold,
        thresholdDirection: spec.thresholdDirection,
        isActive: true,
        isDemo: true,
        offlineTimeoutMinutes: 15,
        description: spec.description,
        createdAt: new Date(nowMs - 7 * 86_400_000).toISOString(),
        updatedAt: lastSeenIso,
        lastSeenAt: lastSeenIso,
      };

      const pts: SensorReadingPoint[] = [];

      // Earlier 7-day baseline every 3 hours from -7d to -36h
      for (let h = 168; h >= 36; h -= 3) {
        const tsIso = new Date(nowMs - h * 3600_000).toISOString();
        const wave = Math.sin(h * 0.22 + spec.locationId) * spec.amplitude * 0.55;
        const val = Math.max(0, round2(spec.baseValue * 0.72 + wave));
        const status = computeStatusForValue(record, val, nowMsIsoSafe(nowMs));
        pts.push({
          id: this.nextPointId('demo'),
          sensorId: spec.sensorId,
          value: val,
          unit: spec.unit,
          timestamp: tsIso,
          status,
          isDemo: true,
          blockageStatus: deriveBlockageStatus(spec.sensorType, val),
          source: 'DEMO_SAMPLE_GENERATOR',
        });
      }

      // High-density recent points (last 35 hours -> covers 1h, 6h, 24h cleanly)
      for (let i = totalSteps; i >= 0; i--) {
        const offsetMs = (spec.offline ? -45 * 60_000 : 0) - i * stepMinutes * 60_000;
        const tsIso = new Date(nowMs + offsetMs).toISOString();
        const progress = (totalSteps - i) / totalSteps;
        const wave =
          Math.sin(i * 0.35 + spec.locationId) * spec.amplitude * 0.45 +
          Math.cos(i * 0.17) * spec.amplitude * 0.25;
        const rawVal = spec.baseValue - spec.slopePerStep * 18 + progress * spec.slopePerStep * 28 + wave;
        const boundedVal =
          spec.unit === '%' ? Math.max(5, Math.min(100, round1(rawVal))) : Math.max(0, round2(rawVal));
        const status = computeStatusForValue(record, boundedVal, nowMsIsoSafe(nowMs));
        pts.push({
          id: this.nextPointId('demo'),
          sensorId: spec.sensorId,
          value: boundedVal,
          unit: spec.unit,
          timestamp: tsIso,
          status,
          isDemo: true,
          blockageStatus: deriveBlockageStatus(spec.sensorType, boundedVal),
          source: 'DEMO_SAMPLE_GENERATOR',
        });
      }

      this.demoBucket.sensors.set(spec.sensorId, record);
      this.demoBucket.readings.set(spec.sensorId, pts);
    }

    if (!this.demoTickTimer) {
      this.demoTickTimer = setInterval(() => {
        this.advanceDemoReadings();
      }, 20_000);
      this.demoTickTimer.unref();
    }
  }

  private advanceDemoReadings() {
    const nowIso = new Date().toISOString();
    for (const [sensorId, sensor] of this.demoBucket.sensors.entries()) {
      if (!sensor.isActive) continue;
      // Keep the intentionally offline diagnostic demo sensor offline
      if (sensorId === 'DEMO-SOIL-NTH05') continue;

      const list = this.demoBucket.readings.get(sensorId) || [];
      const latest = list[list.length - 1];
      const base = latest ? latest.value : sensor.warningThreshold * 0.7;
      const jitterRange = Math.max(0.15, sensor.warningThreshold * 0.035);
      const jitter = (Math.random() - 0.48) * jitterRange;
      let nextVal = round2(base + jitter);
      if (sensor.unit === '%') {
        nextVal = Math.max(5, Math.min(99, round1(nextVal)));
      } else {
        nextVal = Math.max(0, nextVal);
      }

      sensor.lastSeenAt = nowIso;
      sensor.updatedAt = nowIso;
      const status = computeStatusForValue(sensor, nextVal, nowIso);

      list.push({
        id: this.nextPointId('demo'),
        sensorId,
        value: nextVal,
        unit: sensor.unit,
        timestamp: nowIso,
        status,
        isDemo: true,
        blockageStatus: deriveBlockageStatus(sensor.sensorType, nextVal),
        source: 'DEMO_SAMPLE_GENERATOR',
      });

      if (list.length > MAX_POINTS_PER_SENSOR) {
        this.demoBucket.readings.set(sensorId, list.slice(-MAX_POINTS_PER_SENSOR));
      } else {
        this.demoBucket.readings.set(sensorId, list);
      }
    }
  }

  private enrichSensor(sensor: IotSensorRecord, readings: SensorReadingPoint[]): SensorEnrichedSnapshot {
    const latest = readings.length > 0 ? readings[readings.length - 1] : null;
    const currentValue = latest ? latest.value : null;
    const status = computeStatusForValue(sensor, currentValue, sensor.lastSeenAt);
    const { trend, deltaFromPrevious } = computeTrend(readings);
    const blockageStatus = deriveBlockageStatus(
      sensor.sensorType,
      currentValue,
      latest?.blockageStatus ?? null
    );

    return {
      ...sensor,
      currentValue,
      status,
      trend,
      deltaFromPrevious,
      blockageStatus,
      readingCount: readings.length,
      lastUpdated: latest?.timestamp || sensor.lastSeenAt,
    };
  }

  private buildAlerts(sensors: SensorEnrichedSnapshot[], bucket: SensorStoreBucket): SensorDiagnosticAlert[] {
    const alerts: SensorDiagnosticAlert[] = [];

    for (const s of sensors) {
      const readings = bucket.readings.get(s.sensorId) || [];
      const latestTs = s.lastUpdated || s.updatedAt;

      if (!s.isActive) continue;

      if (s.status === 'Offline') {
        alerts.push({
          id: `offline-${s.sensorId}`,
          sensorId: s.sensorId,
          sensorName: s.name,
          sensorType: s.sensorType,
          locationName: s.locationName,
          severity: 'Offline',
          alertType: 'SENSOR_OFFLINE',
          message:
            s.readingCount === 0
              ? `Sensor ${s.sensorId} is registered and awaiting first hardware telemetry packet.`
              : `No heartbeat from ${s.name} within ${s.offlineTimeoutMinutes} min timeout window.`,
          value: s.currentValue,
          unit: s.unit,
          timestamp: latestTs,
          isDemo: s.isDemo,
          isAdvisoryOnly: true,
          triggersEmergencySms: false,
        });
        continue;
      }

      if (s.status === 'Critical' || s.status === 'Warning') {
        const threshold = s.status === 'Critical' ? s.criticalThreshold : s.warningThreshold;
        const alertType =
          s.sensorType === 'drainage' && s.blockageStatus && s.blockageStatus !== 'Clear'
            ? 'DRAINAGE_BLOCKAGE'
            : 'THRESHOLD_BREACH';
        alerts.push({
          id: `threshold-${s.sensorId}-${s.status}`,
          sensorId: s.sensorId,
          sensorName: s.name,
          sensorType: s.sensorType,
          locationName: s.locationName,
          severity: s.status,
          alertType,
          message: `${s.name} reading ${s.currentValue} ${s.unit} ${
            s.thresholdDirection === 'below' ? 'dropped below' : 'exceeded'
          } ${s.status.toLowerCase()} threshold (${threshold} ${s.unit}).`,
          value: s.currentValue,
          unit: s.unit,
          timestamp: latestTs,
          isDemo: s.isDemo,
          isAdvisoryOnly: true,
          triggersEmergencySms: false,
        });
      } else if (
        readings.length >= 2 &&
        s.deltaFromPrevious !== null &&
        Math.abs(s.deltaFromPrevious) > Math.max(5, s.warningThreshold * 0.22)
      ) {
        alerts.push({
          id: `spike-${s.sensorId}`,
          sensorId: s.sensorId,
          sensorName: s.name,
          sensorType: s.sensorType,
          locationName: s.locationName,
          severity: 'Warning',
          alertType: 'RAPID_SPIKE',
          message: `Abnormal reading shift detected (${s.deltaFromPrevious > 0 ? '+' : ''}${s.deltaFromPrevious} ${s.unit} step change).`,
          value: s.currentValue,
          unit: s.unit,
          timestamp: latestTs,
          isDemo: s.isDemo,
          isAdvisoryOnly: true,
          triggersEmergencySms: false,
        });
      }
    }

    const severityWeight: Record<SensorDiagnosticAlert['severity'], number> = {
      Critical: 4,
      Warning: 3,
      Offline: 2,
      Normal: 1,
    };
    return alerts.sort((a, b) => severityWeight[b.severity] - severityWeight[a.severity]);
  }

  getOverview(params: {
    mode?: unknown;
    category?: unknown;
    locationId?: unknown;
    includeInactive?: boolean;
  }) {
    const dataMode = normalizeMode(params.mode);
    const bucket = this.getBucket(dataMode);
    const category =
      typeof params.category === 'string' &&
      SENSOR_CATEGORIES.includes(params.category as SensorCategory)
        ? (params.category as SensorCategory)
        : null;
    const locationId =
      params.locationId !== undefined && params.locationId !== '' && !Number.isNaN(Number(params.locationId))
        ? Number(params.locationId)
        : null;

    const allEnriched = Array.from(bucket.sensors.values()).map((s) =>
      this.enrichSensor(s, bucket.readings.get(s.sensorId) || [])
    );

    const activePool = params.includeInactive
      ? allEnriched
      : allEnriched.filter((s) => s.isActive);

    const totalSensors = activePool.length;
    const activeSensors = activePool.filter((s) => s.status !== 'Offline').length;
    const offlineSensors = activePool.filter((s) => s.status === 'Offline').length;
    const warningSensors = activePool.filter((s) => s.status === 'Warning').length;
    const criticalSensors = activePool.filter((s) => s.status === 'Critical').length;
    const abnormalSensors = warningSensors + criticalSensors;

    const latestUpdateTimestamp =
      activePool
        .map((s) => s.lastUpdated)
        .filter((ts): ts is string => Boolean(ts))
        .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null;

    let overallStatus: 'Operational' | 'Attention Required' | 'Critical Threshold' | 'Degraded' | 'Awaiting Live Telemetry' =
      'Operational';
    if (totalSensors === 0) {
      overallStatus = 'Awaiting Live Telemetry';
    } else if (criticalSensors > 0) {
      overallStatus = 'Critical Threshold';
    } else if (warningSensors > 0) {
      overallStatus = 'Attention Required';
    } else if (offlineSensors > 0) {
      overallStatus = offlineSensors === totalSensors ? 'Awaiting Live Telemetry' : 'Degraded';
    }

    const filteredSensors = activePool.filter((s) => {
      if (category && s.sensorType !== category) return false;
      if (locationId !== null && s.locationId !== locationId) return false;
      return true;
    });

    const alerts = this.buildAlerts(activePool, bucket);

    return {
      dataMode,
      isDemoMode: dataMode === 'demo',
      summary: {
        totalSensors,
        activeSensors,
        offlineSensors,
        abnormalSensors,
        warningSensors,
        criticalSensors,
        latestUpdateTimestamp,
        overallStatus,
      },
      sensors: filteredSensors,
      alerts,
      locations: store.locations.map((l) => ({
        id: l.id,
        name: l.name,
        zone_code: l.zone_code,
      })),
    };
  }

  private filterPointsByRange(
    points: SensorReadingPoint[],
    range: string,
    fromIso?: string,
    toIso?: string
  ): SensorReadingPoint[] {
    const now = Date.now();
    let fromMs = now - 6 * 3600_000;
    let toMs = now;

    if (range === '1h') fromMs = now - 3600_000;
    else if (range === '6h') fromMs = now - 6 * 3600_000;
    else if (range === '24h') fromMs = now - 24 * 3600_000;
    else if (range === '7d') fromMs = now - 7 * 86_400_000;
    else if (range === 'custom') {
      const parsedFrom = fromIso ? new Date(fromIso).getTime() : NaN;
      const parsedTo = toIso ? new Date(toIso).getTime() : NaN;
      if (!Number.isNaN(parsedFrom)) fromMs = parsedFrom;
      if (!Number.isNaN(parsedTo)) toMs = parsedTo;
      if (fromMs > toMs) [fromMs, toMs] = [toMs, fromMs];
    }

    return points
      .filter((p) => {
        const ts = new Date(p.timestamp).getTime();
        return ts >= fromMs && ts <= toMs;
      })
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }

  getSensorHistory(params: {
    sensorId: string;
    mode?: unknown;
    range?: string;
    from?: string;
    to?: string;
  }) {
    const dataMode = normalizeMode(params.mode);
    const bucket = this.getBucket(dataMode);
    const sensor = bucket.sensors.get(params.sensorId);
    if (!sensor) return null;

    const allPoints = bucket.readings.get(sensor.sensorId) || [];
    const range = params.range || '24h';
    const filtered = this.filterPointsByRange(allPoints, range, params.from, params.to);
    const enriched = this.enrichSensor(sensor, allPoints);

    const values = filtered.map((p) => p.value);
    const min = values.length ? round2(Math.min(...values)) : null;
    const max = values.length ? round2(Math.max(...values)) : null;
    const average = values.length
      ? round2(values.reduce((acc, v) => acc + v, 0) / values.length)
      : null;

    const { trend, deltaFromPrevious } = computeTrend(filtered);

    return {
      dataMode,
      isDemoMode: dataMode === 'demo',
      range,
      sensor: enriched,
      points: filtered,
      stats: {
        current: enriched.currentValue,
        min,
        max,
        average,
        trend,
        deltaFromPrevious,
        pointCount: filtered.length,
      },
      thresholds: {
        warning: sensor.warningThreshold,
        critical: sensor.criticalThreshold,
        direction: sensor.thresholdDirection,
        unit: sensor.unit,
      },
    };
  }

  compareSensors(params: {
    sensorIds: string[];
    mode?: unknown;
    range?: string;
    from?: string;
    to?: string;
  }) {
    const dataMode = normalizeMode(params.mode);
    const bucket = this.getBucket(dataMode);
    const range = params.range || '24h';
    const uniqueIds = Array.from(new Set(params.sensorIds.filter(Boolean))).slice(0, 8);

    const byUnit = new Map<
      string,
      {
        unit: string;
        sensorTypes: string[];
        warningThreshold: number | null;
        criticalThreshold: number | null;
        series: Array<{
          sensor: SensorEnrichedSnapshot;
          points: SensorReadingPoint[];
        }>;
      }
    >();

    for (const id of uniqueIds) {
      const sensor = bucket.sensors.get(id);
      if (!sensor) continue;
      const allPts = bucket.readings.get(id) || [];
      const filtered = this.filterPointsByRange(allPts, range, params.from, params.to);
      const enriched = this.enrichSensor(sensor, allPts);

      const unitKey = sensor.unit;
      let group = byUnit.get(unitKey);
      if (!group) {
        group = {
          unit: unitKey,
          sensorTypes: [sensor.sensorType],
          warningThreshold: sensor.warningThreshold,
          criticalThreshold: sensor.criticalThreshold,
          series: [],
        };
        byUnit.set(unitKey, group);
      } else if (!group.sensorTypes.includes(sensor.sensorType)) {
        group.sensorTypes.push(sensor.sensorType);
      }

      group.series.push({
        sensor: enriched,
        points: filtered,
      });
    }

    const unitGroups = Array.from(byUnit.values());
    return {
      dataMode,
      isDemoMode: dataMode === 'demo',
      range,
      hasMultipleUnits: unitGroups.length > 1,
      unitGroups,
    };
  }

  getAlerts(params: { mode?: unknown; severity?: string }) {
    const dataMode = normalizeMode(params.mode);
    const bucket = this.getBucket(dataMode);
    const sensors = Array.from(bucket.sensors.values())
      .filter((s) => s.isActive)
      .map((s) => this.enrichSensor(s, bucket.readings.get(s.sensorId) || []));
    const allAlerts = this.buildAlerts(sensors, bucket);
    const sevFilter = params.severity ? params.severity.toLowerCase() : '';
    const alerts = sevFilter
      ? allAlerts.filter((a) => a.severity.toLowerCase() === sevFilter)
      : allAlerts;

    return {
      dataMode,
      isDemoMode: dataMode === 'demo',
      alerts,
    };
  }

  registerSensor(input: {
    sensorId?: unknown;
    name?: unknown;
    sensorType?: unknown;
    locationId?: unknown;
    unit?: unknown;
    warningThreshold?: unknown;
    criticalThreshold?: unknown;
    thresholdDirection?: unknown;
    offlineTimeoutMinutes?: unknown;
    description?: unknown;
    mode?: unknown;
  }): { ok: boolean; error?: string; statusCode?: number; sensor?: SensorEnrichedSnapshot } {
    const dataMode = normalizeMode(input.mode);
    const bucket = this.getBucket(dataMode);

    const sensorId = String(input.sensorId || '').trim();
    if (!VALID_SENSOR_ID_REGEX.test(sensorId)) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Sensor ID must be 2-48 characters using letters, numbers, hyphens, or underscores.',
      };
    }

    if (bucket.sensors.has(sensorId)) {
      return {
        ok: false,
        statusCode: 409,
        error: `Sensor ${sensorId} is already registered in ${dataMode.toUpperCase()} mode.`,
      };
    }

    const name = String(input.name || '').trim();
    if (name.length < 2 || name.length > 80) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Sensor name must be between 2 and 80 characters.',
      };
    }

    const sensorType = String(input.sensorType || '').trim() as SensorCategory;
    if (!SENSOR_CATEGORIES.includes(sensorType)) {
      return {
        ok: false,
        statusCode: 400,
        error: `Invalid sensor type. Allowed: ${SENSOR_CATEGORIES.join(', ')}.`,
      };
    }

    const locationId =
      input.locationId !== undefined && input.locationId !== null && input.locationId !== ''
        ? Number(input.locationId)
        : null;
    const loc = locationId !== null ? store.locations.find((l) => l.id === locationId) : null;
    if (locationId !== null && !loc) {
      return { ok: false, statusCode: 404, error: `Monitored location #${locationId} not found.` };
    }

    const unit = String(input.unit || CATEGORY_DEFAULT_UNITS[sensorType]).trim().slice(0, 16);
    const warningThreshold = Number(input.warningThreshold);
    const criticalThreshold = Number(input.criticalThreshold);
    if (!Number.isFinite(warningThreshold) || !Number.isFinite(criticalThreshold)) {
      return { ok: false, statusCode: 400, error: 'Warning and critical thresholds must be valid numbers.' };
    }

    const thresholdDirection: SensorThresholdDirection =
      input.thresholdDirection === 'below' ? 'below' : 'above';

    const offlineTimeoutMinutes = Math.max(
      1,
      Math.min(1440, Number(input.offlineTimeoutMinutes ?? 15) || 15)
    );
    const nowIso = new Date().toISOString();

    const record: IotSensorRecord = {
      sensorId,
      name,
      sensorType,
      locationId: loc ? loc.id : null,
      locationName: loc ? loc.name : 'Unassigned Sector',
      unit,
      warningThreshold,
      criticalThreshold,
      thresholdDirection,
      isActive: true,
      isDemo: dataMode === 'demo',
      offlineTimeoutMinutes,
      description: typeof input.description === 'string' ? input.description.trim().slice(0, 240) : '',
      createdAt: nowIso,
      updatedAt: nowIso,
      lastSeenAt: null,
    };

    bucket.sensors.set(sensorId, record);
    bucket.readings.set(sensorId, []);

    return {
      ok: true,
      sensor: this.enrichSensor(record, []),
    };
  }

  updateSensor(
    sensorId: string,
    patch: {
      name?: unknown;
      sensorType?: unknown;
      locationId?: unknown;
      unit?: unknown;
      warningThreshold?: unknown;
      criticalThreshold?: unknown;
      thresholdDirection?: unknown;
      offlineTimeoutMinutes?: unknown;
      isActive?: unknown;
      description?: unknown;
      mode?: unknown;
    }
  ): { ok: boolean; error?: string; statusCode?: number; sensor?: SensorEnrichedSnapshot } {
    const dataMode = normalizeMode(patch.mode);
    const bucket = this.getBucket(dataMode);
    const sensor = bucket.sensors.get(sensorId);
    if (!sensor) {
      return { ok: false, statusCode: 404, error: `Sensor ${sensorId} not found in ${dataMode} mode.` };
    }

    if (patch.name !== undefined) {
      const name = String(patch.name).trim();
      if (name.length < 2 || name.length > 80) {
        return { ok: false, statusCode: 400, error: 'Sensor name must be 2-80 characters.' };
      }
      sensor.name = name;
    }

    if (patch.sensorType !== undefined) {
      const st = String(patch.sensorType).trim() as SensorCategory;
      if (!SENSOR_CATEGORIES.includes(st)) {
        return { ok: false, statusCode: 400, error: 'Invalid sensor type.' };
      }
      sensor.sensorType = st;
    }

    if (patch.locationId !== undefined) {
      if (patch.locationId === null || patch.locationId === '') {
        sensor.locationId = null;
        sensor.locationName = 'Unassigned Sector';
      } else {
        const locId = Number(patch.locationId);
        const loc = store.locations.find((l) => l.id === locId);
        if (!loc) {
          return { ok: false, statusCode: 404, error: `Monitored location #${locId} not found.` };
        }
        sensor.locationId = loc.id;
        sensor.locationName = loc.name;
      }
    }

    if (patch.unit !== undefined) {
      const unit = String(patch.unit).trim().slice(0, 16);
      if (!unit) return { ok: false, statusCode: 400, error: 'Unit cannot be empty.' };
      sensor.unit = unit;
    }

    if (patch.warningThreshold !== undefined) {
      const w = Number(patch.warningThreshold);
      if (!Number.isFinite(w)) {
        return { ok: false, statusCode: 400, error: 'Invalid warning threshold.' };
      }
      sensor.warningThreshold = w;
    }

    if (patch.criticalThreshold !== undefined) {
      const c = Number(patch.criticalThreshold);
      if (!Number.isFinite(c)) {
        return { ok: false, statusCode: 400, error: 'Invalid critical threshold.' };
      }
      sensor.criticalThreshold = c;
    }

    if (patch.thresholdDirection !== undefined) {
      sensor.thresholdDirection = patch.thresholdDirection === 'below' ? 'below' : 'above';
    }

    if (patch.offlineTimeoutMinutes !== undefined) {
      const mins = Number(patch.offlineTimeoutMinutes);
      if (Number.isFinite(mins)) {
        sensor.offlineTimeoutMinutes = Math.max(1, Math.min(1440, mins));
      }
    }

    if (patch.isActive !== undefined) {
      sensor.isActive = Boolean(patch.isActive);
    }

    if (patch.description !== undefined) {
      sensor.description = String(patch.description).trim().slice(0, 240);
    }

    sensor.updatedAt = new Date().toISOString();
    const readings = bucket.readings.get(sensorId) || [];
    return {
      ok: true,
      sensor: this.enrichSensor(sensor, readings),
    };
  }

  deleteSensor(
    sensorId: string,
    options: { mode?: unknown; soft?: boolean } = {}
  ): { ok: boolean; error?: string; statusCode?: number; removed: boolean; deactivated: boolean } {
    const dataMode = normalizeMode(options.mode);
    const bucket = this.getBucket(dataMode);
    const sensor = bucket.sensors.get(sensorId);
    if (!sensor) {
      return {
        ok: false,
        statusCode: 404,
        error: `Sensor ${sensorId} not found.`,
        removed: false,
        deactivated: false,
      };
    }

    if (options.soft) {
      sensor.isActive = false;
      sensor.updatedAt = new Date().toISOString();
      return { ok: true, removed: false, deactivated: true };
    }

    bucket.sensors.delete(sensorId);
    bucket.readings.delete(sensorId);
    return { ok: true, removed: true, deactivated: false };
  }

  /**
   * Real hardware ingestion endpoint (writes ONLY to live bucket; NEVER triggers emergency SMS)
   */
  ingestLiveReading(input: {
    sensorId?: unknown;
    value?: unknown;
    unit?: unknown;
    timestamp?: unknown;
    blockageStatus?: unknown;
    source?: unknown;
  }): {
    ok: boolean;
    error?: string;
    statusCode?: number;
    reading?: SensorReadingPoint;
    sensor?: SensorEnrichedSnapshot;
  } {
    const sensorId = String(input.sensorId || '').trim();
    if (!VALID_SENSOR_ID_REGEX.test(sensorId)) {
      return { ok: false, statusCode: 400, error: 'Valid sensorId is required.' };
    }

    const sensor = this.liveBucket.sensors.get(sensorId);
    if (!sensor) {
      return {
        ok: false,
        statusCode: 404,
        error: `Live sensor '${sensorId}' is not registered. Register it in Live Hardware mode first.`,
      };
    }

    if (!sensor.isActive) {
      return {
        ok: false,
        statusCode: 409,
        error: `Sensor '${sensorId}' is currently deactivated.`,
      };
    }

    const numericVal = Number(input.value);
    if (!Number.isFinite(numericVal)) {
      return { ok: false, statusCode: 400, error: 'Numeric reading value is required.' };
    }

    let tsIso = new Date().toISOString();
    if (typeof input.timestamp === 'string' && input.timestamp.trim()) {
      const parsed = new Date(input.timestamp.trim());
      if (Number.isNaN(parsed.getTime())) {
        return { ok: false, statusCode: 400, error: 'Invalid ISO timestamp.' };
      }
      tsIso = parsed.toISOString();
    }

    const explicitBlockage =
      input.blockageStatus === 'Clear' ||
      input.blockageStatus === 'Partial Blockage' ||
      input.blockageStatus === 'Blocked'
        ? (input.blockageStatus as DrainageBlockageStatus)
        : null;

    sensor.lastSeenAt = tsIso;
    sensor.updatedAt = new Date().toISOString();

    const status = computeStatusForValue(sensor, numericVal, tsIso);
    const point: SensorReadingPoint = {
      id: this.nextPointId('live'),
      sensorId: sensor.sensorId,
      value: round2(numericVal),
      unit: typeof input.unit === 'string' && input.unit.trim() ? input.unit.trim().slice(0, 16) : sensor.unit,
      timestamp: tsIso,
      status,
      isDemo: false,
      blockageStatus: deriveBlockageStatus(sensor.sensorType, numericVal, explicitBlockage),
      source: typeof input.source === 'string' && input.source.trim() ? input.source.trim().slice(0, 60) : 'HARDWARE_INGEST',
    };

    const existing = this.liveBucket.readings.get(sensor.sensorId) || [];
    existing.push(point);
    existing.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    this.liveBucket.readings.set(
      sensor.sensorId,
      existing.length > MAX_POINTS_PER_SENSOR ? existing.slice(-MAX_POINTS_PER_SENSOR) : existing
    );

    return {
      ok: true,
      reading: point,
      sensor: this.enrichSensor(sensor, this.liveBucket.readings.get(sensor.sensorId) || []),
    };
  }
}

function nowMsIsoSafe(ms: number): string {
  return new Date(ms).toISOString();
}

export const sensorService = new SensorService();
