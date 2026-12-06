export interface LocationRecord {
  id: number;
  name: string;
  zone_code: string;
  latitude: number;
  longitude: number;
  elevation_m: number;
  drainage_capacity_score: number;
  vulnerability_index: number;
  warning_water_level_cm: number;
  danger_water_level_cm: number;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface LocationResponse extends LocationRecord {
  current_water_level_cm: number | null;
  current_rate_of_rise_cm_h: number | null;
  current_rainfall_rate_mm_h: number | null;
  current_temperature_c: number | null;
  current_weather_condition: string | null;
  weather_status: string | null;
  weather_last_updated: string | null;
  current_risk_level: string | null;
  current_risk_score: number | null;
  latest_risk_level: string | null;
  latest_risk_score: number | null;
  has_active_threat: boolean;
}

export interface WeatherReading {
  id: number;
  location_id: number;
  location_name?: string | null;
  timestamp: string;
  temperature_c: number | null;
  humidity_pct: number | null;
  precipitation_mm: number | null;
  rain_rate_mm_h: number | null;
  wind_speed_kmh: number | null;
  weather_condition: string | null;
  weather_code: number | null;
  is_simulated: boolean;
  data_source: string;
  created_at: string;
}

export interface RainfallReading {
  id: number;
  location_id: number;
  location_name?: string | null;
  sensor_id: string;
  timestamp: string;
  rainfall_rate_mm_h: number;
  cumulative_1h_mm: number;
  cumulative_3h_mm: number;
  cumulative_24h_mm: number;
  sensor_status: string;
  is_simulated: boolean;
  data_source: string;
  created_at: string;
}

export interface WaterLevelReading {
  id: number;
  location_id: number;
  location_name?: string | null;
  sensor_id: string;
  timestamp: string;
  water_level_cm: number;
  rate_of_rise_cm_h: number;
  battery_pct: number;
  sensor_status: string;
  is_simulated: boolean;
  data_source: string;
  created_at: string;
}

export interface FloodRiskAssessment {
  id: number;
  location_id: number;
  location_name: string | null;
  timestamp: string;
  risk_score: number;
  risk_level: string;
  rainfall_factor: number;
  rain_accum_factor: number;
  water_level_factor: number;
  rise_rate_factor: number;
  vulnerability_factor: number;
  factors_json: string;
  breakdown?: Record<string, unknown>;
  is_simulated: boolean;
  data_source: string;
}

export interface ThreatEvent {
  id: number;
  location_id: number;
  location_name: string | null;
  zone_code: string | null;
  threat_type: string;
  severity: string;
  trigger_reason: string;
  initial_risk_score: number;
  peak_water_level_cm: number;
  is_active: boolean;
  is_simulated: boolean;
  detected_at: string;
  resolved_at: string | null;
  created_at: string;
}

export interface AlertRecord {
  id: number;
  threat_event_id: number | null;
  location_id: number;
  location_name: string | null;
  zone_code: string | null;
  severity: string;
  headline: string;
  message: string;
  recommended_action: string | null;
  status: 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';
  is_simulated: boolean;
  created_at: string;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
  resolved_at: string | null;
  resolution_notes: string | null;
}

export interface RiskAlertEvent {
  id: number;
  location_id: number;
  location_name: string;
  severity: 'HIGH' | 'VERY HIGH';
  risk_score: number;
  headline: string;
  message: string;
  contributing_factors: string[];
  channel: string;
  created_at: string;
}

export interface RiskHistoryPoint {
  id: number;
  location_id: number;
  location_name: string;
  latitude: number;
  longitude: number;
  rainfall_mm_h: number | null;
  risk_score: number;
  risk_level: string;
  timestamp: string;
}

export interface UserMonitoredLocation {
  id: number;
  ownerUid?: string | null;
  name: string;
  latitude: number;
  longitude: number;
  elevation_m: number;
  risk_score: number;
  risk_level: string;
  is_favorite: boolean;
  notes: string;
  address: string;
  accuracy_m: number | null;
  is_gps_origin: boolean;
  assessment_data: string;
  created_at: string;
}

export type CommunityReportStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'VERIFIED'
  | 'REJECTED'
  | 'RESOLVED';

export interface CommunityFloodReport {
  id: number;
  title?: string;
  reporter_uid?: string | null;
  location_name: string;
  latitude: number;
  longitude: number;
  severity: string;
  water_depth_cm: number;
  road_blocked: boolean;
  description: string;
  photo_url: string;
  status: CommunityReportStatus;
  reporter_name: string;
  incident_timestamp?: string;
  created_at: string;
  verified_at: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  moderator_notes: string | null;
}

export type UserRole = 'user' | 'admin';
export type AccountStatus = 'active' | 'deactivated';

export interface PersistedUserProfile {
  uid: string;
  email: string | null;
  displayName: string;
  photoURL: string | null;
  providerId: string;
  emailVerified: boolean;
  role: UserRole;
  roleSource?: 'env_allowlist' | 'manual_admin' | 'default_user';
  accountStatus: AccountStatus;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string;
  lastActivityAt: string;
  promotedBy?: string | null;
  promotedAt?: string | null;
}

export interface PlatformSettings {
  warningWaterLevelPct: number;
  moderateRiskThreshold?: number;
  highRiskThreshold: number;
  criticalRiskThreshold: number;
  monitoringIntervalSec: number;
  monitoringIntervalMinutes?: number;
  weatherSyncEnabled: boolean;
  publicRegistrationEnabled: boolean;
  publicReportingEnabled: boolean;
  smsAlertsGloballyEnabled: boolean;
  allowUserRegistration?: boolean;
  allowPublicReporting?: boolean;
  smsAlertsEnabled?: boolean;
  maintenanceMode: boolean;
  maintenanceBanner: string;
  maintenanceMessage?: string;
  thresholds?: {
    moderate: number;
    high: number;
    critical: number;
  };
  updatedAt: string;
  updatedBy: string;
}

export interface SatelliteScene {
  id: number;
  mission: string;
  sensor_type: string;
  region_name: string;
  acquisition_date: string;
  flood_extent_sqkm: number;
  confidence_pct: number;
  pre_event_url: string;
  post_event_url: string;
  provider_info: string;
  is_cloud_compromised: boolean;
  radar_water_mask_detected: boolean;
}

export interface AuditActivityLog {
  id: number;
  action_type: string;
  actor: string;
  details: string;
  timestamp: string;
}

export interface SystemEvent {
  id: number;
  event_type: string;
  severity: string;
  source_module: string;
  message: string;
  timestamp: string;
}

export type SmsSubscriptionType = 'station' | 'user_location' | 'gps_sector';

export interface SmsLocationSubscription {
  id: string;
  type: SmsSubscriptionType;
  locationKey: string;
  locationName: string;
  stationId?: number;
  userLocationId?: number;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  createdAt: string;
}

export interface SmsSubscriber {
  id: string;
  firebaseUid?: string | null;
  name: string;
  countryCode: string;
  phoneNumber: string; // Full E.164 e.g. +919876543210
  maskedPhone: string;
  consentGiven: boolean;
  consentTimestamp: string | null;
  verified: boolean;
  verifiedAt: string | null;
  enabled: boolean;
  subscriptions: SmsLocationSubscription[];
  otpHash?: string | null;
  otpExpiresAt?: string | null;
  otpAttempts?: number;
  createdAt: string;
  updatedAt: string;
}

export type SmsDeliveryStatus = 'pending' | 'dispatched' | 'sent' | 'delivered' | 'failed';

export interface SmsNotificationLog {
  id: string;
  subscriberId: string;
  maskedRecipient: string;
  locationKey: string;
  locationName: string;
  riskScore: number;
  riskLevel: string;
  previousRiskLevel: string | null;
  condition: string;
  message: string;
  smsBatchId: string | null;
  providerStatus: SmsDeliveryStatus;
  triggerType: 'AUTOMATIC_CRITICAL' | 'LIVE_GPS_CRITICAL' | 'TEST_SMS' | 'SIMULATED_TEST' | 'VERIFICATION_OTP' | 'ADMIN_BROADCAST';
  testMode: boolean;
  attempts: number;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  deliveredAt: string | null;
}

export interface SmsConfigState {
  testMode: boolean;
  allowlistedTestPhone: string;
  cooldownMinutes: number;
  alertDedupMinutes: number;
  maxRecipientsPerDispatch: number;
  rateLimitPerHour: number;
}

export type EmergencyAlertApprovalStatus = 'pending_approval' | 'approved' | 'dismissed';

export type EmergencyAlertSmsStatus =
  | 'not_sent'
  | 'submitted'
  | 'pending'
  | 'dispatched'
  | 'sent'
  | 'delivered'
  | 'failed';

export interface EmergencyAlertActionEntry {
  action: string;
  actor: string;
  timestamp: string;
  note?: string;
}

export interface EmergencyAlertApprovalRecord {
  id: string;
  dedupKey: string;
  locationKey: string;
  locationName: string;
  stationId?: number;
  userLocationId?: number;
  latitude?: number;
  longitude?: number;
  riskScore: number;
  riskLevel: 'CRITICAL';
  previousRiskLevel: string | null;
  condition: string;
  source: 'AUTOMATIC_CRITICAL' | 'LIVE_GPS_CRITICAL' | 'SIMULATED_TEST' | 'ADMIN_BROADCAST';
  isSimulated: boolean;
  detectedAt: string;
  updatedAt: string;
  approvalStatus: EmergencyAlertApprovalStatus;
  approvedAt: string | null;
  approvedBySubscriberId: string | null;
  approvedByActor: string | null;
  dismissedAt: string | null;
  dismissedByActor: string | null;
  idempotencyKey: string | null;
  smsLogId: string | null;
  smsBatchId: string | null;
  smsStatus: EmergencyAlertSmsStatus;
  maskedRecipient: string | null;
  targetSubscriberId: string | null;
  attempts: number;
  errorMessage: string | null;
  actionsHistory: EmergencyAlertActionEntry[];
}

export type SensorCategory =
  | 'water_level'
  | 'rainfall'
  | 'water_flow'
  | 'soil_moisture'
  | 'drainage';

export type SensorOperationalStatus = 'Active' | 'Offline' | 'Warning' | 'Critical';

export type SensorTrend = 'Increasing' | 'Decreasing' | 'Stable';

export type SensorThresholdDirection = 'above' | 'below';

export type SensorDataMode = 'live' | 'demo';

export type DrainageBlockageStatus = 'Clear' | 'Partial Blockage' | 'Blocked';

export interface IotSensorRecord {
  sensorId: string;
  name: string;
  sensorType: SensorCategory;
  locationId: number | null;
  locationName: string;
  unit: string;
  warningThreshold: number;
  criticalThreshold: number;
  thresholdDirection: SensorThresholdDirection;
  isActive: boolean;
  isDemo: boolean;
  offlineTimeoutMinutes: number;
  description?: string;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string | null;
}

export interface SensorReadingPoint {
  id: string;
  sensorId: string;
  value: number;
  unit: string;
  timestamp: string;
  status: SensorOperationalStatus;
  isDemo: boolean;
  blockageStatus?: DrainageBlockageStatus | null;
  source: string;
}

export interface SensorEnrichedSnapshot extends IotSensorRecord {
  currentValue: number | null;
  status: SensorOperationalStatus;
  trend: SensorTrend;
  deltaFromPrevious: number | null;
  blockageStatus: DrainageBlockageStatus | null;
  readingCount: number;
  lastUpdated: string | null;
}

export interface SensorDiagnosticAlert {
  id: string;
  sensorId: string;
  sensorName: string;
  sensorType: SensorCategory;
  locationName: string;
  severity: 'Normal' | 'Warning' | 'Critical' | 'Offline';
  alertType: 'THRESHOLD_BREACH' | 'SENSOR_OFFLINE' | 'RAPID_SPIKE' | 'DRAINAGE_BLOCKAGE';
  message: string;
  value: number | null;
  unit: string;
  timestamp: string;
  isDemo: boolean;
  isAdvisoryOnly: true;
  triggersEmergencySms: false;
}

