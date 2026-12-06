# REST API Specification
## Urban Flood Early Warning System with Integrated Automatic Threat Detector

---

### 1. General Principles

- **Base URL**: `/api/v1`
- **Protocol**: HTTP/1.1 (JSON payload encoding `application/json`)
- **Default Port**: `8000` (FastAPI backend)
- **Standard Date Format**: ISO 8601 (`YYYY-MM-DDTHH:MM:SSZ`)
- **Risk Level Enum**: `LOW`, `MODERATE`, `HIGH`, `CRITICAL`
- **Alert Status Enum**: `ACTIVE`, `ACKNOWLEDGED`, `RESOLVED`

#### Standard Error Response Format
```json
{
  "success": false,
  "error": {
    "code": "LOCATION_NOT_FOUND",
    "message": "Location with ID 4 does not exist",
    "details": null
  },
  "timestamp": "2026-10-06T00:30:00Z"
}
```

---

### 2. Endpoints Summary Table

| Category | Method | Endpoint | Description |
| :--- | :--- | :--- | :--- |
| **System** | `GET` | `/health` | Basic service health check |
| **System** | `GET` | `/status` | Subsystems status (DB, Weather API, Threat Engine) |
| **Locations** | `GET` | `/locations` | List all monitored urban locations with latest risk summary |
| **Locations** | `POST` | `/locations` | Register a new monitoring location |
| **Locations** | `GET` | `/locations/{id}` | Detailed location profile, elevation & sensors |
| **Locations** | `PUT` | `/locations/{id}` | Update location metadata and thresholds |
| **Locations** | `DELETE`| `/locations/{id}` | Delete a monitoring location |
| **Weather** | `GET` | `/weather/live` | Current weather observations across locations |
| **Weather** | `GET` | `/weather/forecast` | Short-term precipitation & weather forecast |
| **Weather** | `POST` | `/weather/refresh` | Force sync from external Weather API |
| **Telemetry** | `POST` | `/telemetry/rainfall` | Ingest rainfall gauge reading |
| **Telemetry** | `POST` | `/telemetry/water-level`| Ingest water-level sensor reading |
| **Telemetry** | `GET` | `/telemetry/history` | Historical time-series telemetry for charts |
| **Flood Risk** | `GET` | `/risk/current` | City-wide real-time risk assessment overview |
| **Flood Risk** | `GET` | `/risk/location/{id}` | Multi-factor risk breakdown for specific location |
| **Flood Risk** | `POST` | `/risk/calculate` | On-demand "What-If" scenario risk calculation |
| **Threats** | `GET` | `/threats/active` | Current active detected threats |
| **Threats** | `GET` | `/threats/history` | Historical threat events log |
| **Threats** | `POST` | `/threats/evaluate` | Manually trigger threat detector evaluation loop |
| **Alerts** | `GET` | `/alerts` | Query alerts (filterable by status & severity) |
| **Alerts** | `GET` | `/alerts/active` | Active alert feed for UI ticker & banner |
| **Alerts** | `POST` | `/alerts/{id}/acknowledge`| Acknowledge alert by operator |
| **Alerts** | `POST` | `/alerts/{id}/resolve` | Resolve alert with resolution notes |
| **Analytics** | `GET` | `/analytics/summary` | City-wide aggregated statistics & KPIs |
| **Analytics** | `GET` | `/analytics/correlation` | Rainfall vs water-level correlation dataset |
| **Simulation**| `POST` | `/simulation/scenario` | Inject demo scenario (Cloudburst, Surge, Normal) |
| **Simulation**| `POST` | `/simulation/reset` | Reset simulation state to baseline |
| **Simulation**| `GET` | `/simulation/status` | Current simulation status and progress |
| **Config** | `GET` | `/config/thresholds` | Global risk and alert thresholds |
| **Config** | `PUT` | `/config/thresholds` | Update dynamic danger marks & weights |

---

### 3. Detailed Endpoint Contracts

#### 3.1 System Health & Diagnostics

##### `GET /api/v1/health`
Returns quick ping status.
- **Response `200 OK`**:
```json
{
  "status": "healthy",
  "app_name": "Urban Flood Early Warning System",
  "version": "1.0.0",
  "uptime_seconds": 3600
}
```

##### `GET /api/v1/status`
Comprehensive component health status.
- **Response `200 OK`**:
```json
{
  "database": {
    "status": "connected",
    "type": "sqlite",
    "latency_ms": 2.1
  },
  "weather_provider": {
    "name": "Open-Meteo",
    "status": "online",
    "last_synced_at": "2026-10-06T00:25:00Z"
  },
  "threat_engine": {
    "status": "running",
    "cycle_interval_seconds": 15,
    "last_evaluation_at": "2026-10-06T00:29:45Z"
  },
  "simulation_mode": false
}
```

---

#### 3.2 Location Management

##### `GET /api/v1/locations`
Lists all monitored locations with current risk badge and danger thresholds.
- **Response `200 OK`**:
```json
[
  {
    "id": 1,
    "name": "Central Railway Underpass",
    "zone_code": "ZN-CENTRAL-01",
    "latitude": 12.9716,
    "longitude": 77.5946,
    "elevation_m": 890.5,
    "drainage_capacity_score": 3.5,
    "vulnerability_index": 8.5,
    "warning_water_level_cm": 80.0,
    "danger_water_level_cm": 120.0,
    "current_status": {
      "water_level_cm": 95.4,
      "rainfall_rate_mm_h": 28.5,
      "risk_level": "HIGH",
      "risk_score": 72.4,
      "last_updated": "2026-10-06T00:28:10Z"
    }
  }
]
```

##### `POST /api/v1/locations`
Create a new urban monitoring point.
- **Request Body**:
```json
{
  "name": "East Lake Spillway Outlet",
  "zone_code": "ZN-EAST-04",
  "latitude": 12.9620,
  "longitude": 77.6320,
  "elevation_m": 875.0,
  "drainage_capacity_score": 5.0,
  "vulnerability_index": 7.0,
  "warning_water_level_cm": 150.0,
  "danger_water_level_cm": 220.0,
  "description": "Culvert bottleneck near arterial junction"
}
```
- **Response `201 Created`**: Returns created location object with generated `id`.

---

#### 3.3 Live Weather Monitoring

##### `GET /api/v1/weather/live`
- **Query Params**:
  - `location_id` (optional): Filter by specific location ID.
- **Response `200 OK`**:
```json
{
  "source": "Open-Meteo (Real-Time Ingest)",
  "retrieved_at": "2026-10-06T00:28:00Z",
  "readings": [
    {
      "location_id": 1,
      "location_name": "Central Railway Underpass",
      "temperature_c": 24.2,
      "relative_humidity_pct": 92.0,
      "precipitation_current_mm": 14.2,
      "rainfall_intensity_mm_h": 32.0,
      "wind_speed_kmh": 22.4,
      "weather_condition": "Heavy Thunderstorm Rain",
      "weather_code": 65
    }
  ]
}
```

##### `GET /api/v1/weather/forecast`
- **Query Params**:
  - `location_id` (required): Target location ID.
  - `hours` (optional, default: 24, max: 72)
- **Response `200 OK`**:
```json
{
  "location_id": 1,
  "hourly_forecast": [
    {
      "timestamp": "2026-10-06T01:00:00Z",
      "expected_precipitation_mm": 18.5,
      "rain_probability_pct": 90,
      "weather_condition": "Torrential Rain"
    },
    {
      "timestamp": "2026-10-06T02:00:00Z",
      "expected_precipitation_mm": 12.0,
      "rain_probability_pct": 75,
      "weather_condition": "Moderate Rain"
    }
  ]
}
```

---

#### 3.4 Telemetry (Rainfall & Water Level)

##### `POST /api/v1/telemetry/rainfall`
Sensor ingestion endpoint for automatic rain gauge (ARG).
- **Request Body**:
```json
{
  "location_id": 1,
  "sensor_id": "ARG-01-RAIN",
  "timestamp": "2026-10-06T00:28:00Z",
  "rainfall_rate_mm_h": 35.0,
  "cumulative_1h_mm": 32.4,
  "cumulative_3h_mm": 78.1
}
```
- **Response `202 Accepted`**:
```json
{
  "status": "ingested",
  "location_id": 1,
  "risk_evaluation_scheduled": true
}
```

##### `POST /api/v1/telemetry/water-level`
Sensor ingestion endpoint for ultrasonic / pressure transducer water level sensor.
- **Request Body**:
```json
{
  "location_id": 1,
  "sensor_id": "WLS-01-LEVEL",
  "timestamp": "2026-10-06T00:28:00Z",
  "water_level_cm": 115.6,
  "rate_of_rise_cm_h": 24.5,
  "battery_pct": 94,
  "signal_quality_pct": 98
}
```
- **Response `202 Accepted`**:
```json
{
  "status": "ingested",
  "location_id": 1,
  "danger_threshold_exceeded": false,
  "warning_threshold_exceeded": true
}
```

##### `GET /api/v1/telemetry/history`
Query sensor timeseries for Leaflet popup sparklines and trend charts.
- **Query Params**:
  - `location_id` (required, int)
  - `metric` (optional: `all`, `water_level`, `rainfall`; default: `all`)
  - `time_window` (optional: `1h`, `6h`, `24h`, `7d`; default: `6h`)
- **Response `200 OK`**:
```json
{
  "location_id": 1,
  "time_window": "6h",
  "data_points": [
    {
      "timestamp": "2026-10-05T18:30:00Z",
      "water_level_cm": 42.0,
      "rainfall_rate_mm_h": 5.0,
      "rate_of_rise_cm_h": 2.0
    },
    {
      "timestamp": "2026-10-06T00:28:00Z",
      "water_level_cm": 115.6,
      "rainfall_rate_mm_h": 35.0,
      "rate_of_rise_cm_h": 24.5
    }
  ]
}
```

---

#### 3.5 Flood Risk Engine

##### `GET /api/v1/risk/current`
Get current evaluated risk across all stations.
- **Response `200 OK`**:
```json
{
  "evaluated_at": "2026-10-06T00:28:30Z",
  "overall_city_risk_level": "HIGH",
  "high_or_critical_count": 2,
  "locations": [
    {
      "location_id": 1,
      "location_name": "Central Railway Underpass",
      "risk_score": 84.5,
      "risk_level": "CRITICAL",
      "primary_contributing_factors": [
        "Water level reached 96% of danger mark",
        "Rapid surge rate of 24.5 cm/h",
        "High vulnerability drainage basin"
      ],
      "ml_model_assessment": {
        "predicted_class": "CRITICAL",
        "confidence": 0.91,
        "model_version": "RandomForest-v1.0"
      }
    }
  ]
}
```

##### `GET /api/v1/risk/location/{id}`
Deep-dive multi-factor breakdown for an individual site.
- **Response `200 OK`**:
```json
{
  "location_id": 1,
  "location_name": "Central Railway Underpass",
  "evaluated_at": "2026-10-06T00:28:30Z",
  "composite_risk_score": 84.5,
  "risk_level": "CRITICAL",
  "weights_and_factors": {
    "rainfall_intensity": {
      "raw_value_mm_h": 35.0,
      "normalized_factor": 70.0,
      "weight": 0.25,
      "contribution": 17.5
    },
    "rainfall_accumulation_3h": {
      "raw_value_mm": 78.1,
      "normalized_factor": 78.1,
      "weight": 0.20,
      "contribution": 15.62
    },
    "water_level": {
      "raw_value_cm": 115.6,
      "danger_threshold_cm": 120.0,
      "normalized_factor": 96.3,
      "weight": 0.30,
      "contribution": 28.89
    },
    "rate_of_rise": {
      "raw_value_cm_h": 24.5,
      "normalized_factor": 81.6,
      "weight": 0.15,
      "contribution": 12.24
    },
    "location_vulnerability": {
      "vulnerability_index_10": 8.5,
      "normalized_factor": 85.0,
      "weight": 0.10,
      "contribution": 8.5
    }
  },
  "ml_inference": {
    "is_anomaly": true,
    "predicted_level": "CRITICAL",
    "probability_distribution": {
      "LOW": 0.01,
      "MODERATE": 0.03,
      "HIGH": 0.05,
      "CRITICAL": 0.91
    }
  }
}
```

##### `POST /api/v1/risk/calculate`
What-if calculator (used in viva to demonstrate how risk score responds to changing variables).
- **Request Body**:
```json
{
  "rainfall_rate_mm_h": 60.0,
  "recent_rain_3h_mm": 95.0,
  "water_level_cm": 125.0,
  "danger_level_cm": 120.0,
  "rate_of_rise_cm_h": 32.0,
  "vulnerability_index": 9.0
}
```
- **Response `200 OK`**:
```json
{
  "calculated_risk_score": 96.2,
  "risk_level": "CRITICAL",
  "is_threat_triggered": true,
  "trigger_reasons": [
    "Water level strictly exceeded danger mark (125.0cm >= 120.0cm)",
    "Flash surge rate >= 20.0 cm/h",
    "Severe cloudburst intensity >= 50 mm/h"
  ]
}
```

---

#### 3.6 Automatic Threat Detector & Alerts

##### `GET /api/v1/threats/active`
Returns all currently flagged threat events.
- **Response `200 OK`**:
```json
[
  {
    "threat_id": 12,
    "location_id": 1,
    "location_name": "Central Railway Underpass",
    "threat_type": "WATER_LEVEL_DANGER_SURGE",
    "severity": "CRITICAL",
    "detected_at": "2026-10-06T00:25:12Z",
    "duration_minutes": 5,
    "trigger_metric": "Water level 115.6 cm with +24.5 cm/h surge",
    "is_active": true
  }
]
```

##### `GET /api/v1/alerts`
- **Query Params**:
  - `status` (optional: `ACTIVE`, `ACKNOWLEDGED`, `RESOLVED`)
  - `severity` (optional: `LOW`, `MODERATE`, `HIGH`, `CRITICAL`)
  - `limit` (default: 50)
- **Response `200 OK`**:
```json
[
  {
    "id": 101,
    "threat_id": 12,
    "location_id": 1,
    "location_name": "Central Railway Underpass",
    "severity": "CRITICAL",
    "headline": "CRITICAL THREAT: Impending Flooding at Central Railway Underpass",
    "message": "Water level is at 115.6 cm, nearing the 120 cm danger mark with a surge rate of 24.5 cm/hr.",
    "recommended_actions": [
      "Activate barrier closure",
      "Deploy auxiliary stormwater pumps",
      "Notify traffic police for arterial diversion"
    ],
    "status": "ACTIVE",
    "created_at": "2026-10-06T00:25:15Z",
    "acknowledged_at": null,
    "acknowledged_by": null,
    "resolved_at": null
  }
]
```

##### `POST /api/v1/alerts/{id}/acknowledge`
- **Request Body**:
```json
{
  "operator_name": "Supervisor Sharma",
  "notes": "Traffic division dispatched to erect warning barricades."
}
```
- **Response `200 OK`**: Returns updated alert with status `ACKNOWLEDGED`.

##### `POST /api/v1/alerts/{id}/resolve`
- **Request Body**:
```json
{
  "operator_name": "Supervisor Sharma",
  "resolution_notes": "Water level receded to 65cm; pumps functioned properly."
}
```
- **Response `200 OK`**: Returns updated alert with status `RESOLVED`.

---

#### 3.7 Demonstration & Simulation Controls (Viva Engine)

##### `POST /api/v1/simulation/scenario`
Allows the user to trigger immediate, vivid scenarios during evaluation.
- **Request Body**:
```json
{
  "scenario_key": "monsoon_cloudburst",
  "target_location_id": 1,
  "intensity_multiplier": 1.5,
  "duration_seconds": 300
}
```
*Supported Scenarios:*
1. `dry_clear`: Calms all rainfall to 0, water levels slowly drain.
2. `moderate_monsoon`: Steady rain (15 mm/h), water levels rise to ~60-70cm (MODERATE/HIGH).
3. `monsoon_cloudburst`: Extreme storm (55 mm/h), water level spikes to 130cm within 30 seconds, firing automatic CRITICAL threats.
4. `drainage_failure`: Normal rain, but drainage capacity degraded to 1.0, demonstrating vulnerability impact.

- **Response `200 OK`**:
```json
{
  "status": "scenario_activated",
  "scenario_name": "Monsoon Cloudburst Flash Flood",
  "target_location_id": 1,
  "duration_seconds": 300,
  "message": "Telemetry injector will stream synthetic cloudburst data."
}
```

##### `POST /api/v1/simulation/reset`
- **Response `200 OK`**:
```json
{
  "status": "reset_successful",
  "message": "Simulation halted, telemetry returned to baseline values."
}
```

---

#### 3.8 IoT Sensor Data Monitoring (`/api/v1/sensors/*`)

Supports `water_level`, `rainfall`, `water_flow`, `soil_moisture`, and `drainage` sensors with strict separation between `mode=live` (real hardware sensors) and `mode=demo` (simulated preview dataset).

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/sensors/overview?mode=live\|demo` | Overview summary counts, active sensors, diagnostics alerts, and assigned locations |
| `GET` | `/api/v1/sensors/{sensorId}/history?mode=live\|demo&range=1h\|6h\|24h\|7d\|custom&from=&to=` | Time-series readings, min/max/avg/current/trend stats, and thresholds |
| `GET` | `/api/v1/sensors/compare?ids=ID1,ID2&mode=live\|demo&range=24h` | Multi-sensor series grouped automatically by compatible measurement unit |
| `GET` | `/api/v1/sensors/alerts?mode=live\|demo` | Threshold crossing, offline heartbeat, rapid spike, and drainage blockage alerts |
| `POST` | `/api/v1/sensors` | Register a new sensor (`sensorId`, `name`, `sensorType`, `locationId`, `unit`, `warningThreshold`, `criticalThreshold`) |
| `PUT` | `/api/v1/sensors/{sensorId}` | Update sensor metadata, assigned location, thresholds, or active status |
| `DELETE` | `/api/v1/sensors/{sensorId}?mode=live\|demo&soft=true\|false` | Deactivate or permanently delete a sensor |
| `POST` | `/api/v1/sensors/ingest` | Real hardware telemetry packet ingestion (`X-Sensor-Key: <SENSOR_INGEST_API_KEY>` or authenticated operator Bearer token) |

##### `POST /api/v1/sensors/ingest` Hardware Payload
```json
{
  "sensorId": "WLS-HW-01",
  "value": 84.6,
  "unit": "cm",
  "timestamp": "2026-12-06T09:15:00Z",
  "blockageStatus": "Clear"
}
```

