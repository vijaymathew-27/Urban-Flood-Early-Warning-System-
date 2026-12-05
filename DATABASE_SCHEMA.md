# Database Schema Specification
## Urban Flood Early Warning System with Integrated Automatic Threat Detector

---

### 1. Database Overview & Strategy

The database architecture is built using **SQLAlchemy ORM** to ensure dual compatibility:
- **Default (Local Demo)**: Single-file SQLite (`urban_flood.db`), requiring **zero** external database installations.
- **Production / Scale**: PostgreSQL (configured effortlessly by changing `DATABASE_URL=postgresql://user:pass@localhost:5432/urban_flood`).

All timestamps are stored in UTC format. Foreign key constraints are enforced in SQLite using the `PRAGMA foreign_keys = ON;` connection hook.

---

### 2. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    LOCATIONS ||--o{ WEATHER_READINGS : "records"
    LOCATIONS ||--o{ WATER_LEVEL_READINGS : "measures"
    LOCATIONS ||--o{ FLOOD_RISK_ASSESSMENTS : "evaluated for"
    LOCATIONS ||--o{ THREAT_EVENTS : "experiences"
    LOCATIONS ||--o{ ALERTS : "targeted by"
    THREAT_EVENTS ||--o{ ALERTS : "originates"

    LOCATIONS {
        int id PK
        string name
        string zone_code
        float latitude
        float longitude
        float elevation_m
        float drainage_capacity_score
        float vulnerability_index
        float warning_water_level_cm
        float danger_water_level_cm
        text description
        datetime created_at
        datetime updated_at
    }

    WEATHER_READINGS {
        int id PK
        int location_id FK
        datetime timestamp
        float temperature_c
        float humidity_pct
        float precipitation_mm
        float rain_rate_mm_h
        float wind_speed_kmh
        string weather_condition
        int weather_code
        string source
    }

    WATER_LEVEL_READINGS {
        int id PK
        int location_id FK
        string sensor_id
        datetime timestamp
        float water_level_cm
        float rate_of_rise_cm_h
        int battery_pct
        string sensor_status
    }

    FLOOD_RISK_ASSESSMENTS {
        int id PK
        int location_id FK
        datetime timestamp
        float risk_score
        string risk_level
        float rainfall_factor
        float rain_accum_factor
        float water_level_factor
        float rise_rate_factor
        float vulnerability_factor
        string ml_predicted_level
        float ml_confidence
        text factors_json
    }

    THREAT_EVENTS {
        int id PK
        int location_id FK
        string threat_type
        string severity
        text trigger_reason
        float initial_risk_score
        float peak_water_level_cm
        boolean is_active
        datetime detected_at
        datetime resolved_at
    }

    ALERTS {
        int id PK
        int threat_event_id FK
        int location_id FK
        string severity
        string headline
        text message
        text recommended_action
        string status
        datetime created_at
        datetime acknowledged_at
        string acknowledged_by
        datetime resolved_at
        text resolution_notes
    }

    SYSTEM_CONFIGURATIONS {
        int id PK
        string config_key UK
        string config_value
        text description
        datetime updated_at
    }

    USERS {
        int id PK
        string username UK
        string hashed_password
        string role
        datetime created_at
    }
```

---

### 3. Detailed Table Definitions & DDL

#### 3.1 `locations`
Stores physical and hydrological profiles of monitored urban points (underpasses, stormwater canal outlets, residential floodplains).

```sql
CREATE TABLE locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(150) NOT NULL,
    zone_code VARCHAR(50) NOT NULL UNIQUE,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    elevation_m REAL NOT NULL,
    drainage_capacity_score REAL NOT NULL DEFAULT 5.0,  -- 1.0 (severely clogged) to 10.0 (high capacity culvert)
    vulnerability_index REAL NOT NULL DEFAULT 5.0,       -- 1.0 (least prone) to 10.0 (extreme flash point)
    warning_water_level_cm REAL NOT NULL DEFAULT 60.0,   -- Water level in cm triggering advisory
    danger_water_level_cm REAL NOT NULL DEFAULT 100.0,   -- Water level in cm triggering critical threat
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_locations_zone ON locations(zone_code);
CREATE INDEX idx_locations_coords ON locations(latitude, longitude);
```

---

#### 3.2 `weather_readings`
Records incoming meteorological observations (from Open-Meteo or local automatic weather stations).

```sql
CREATE TABLE weather_readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    timestamp TIMESTAMP NOT NULL,
    temperature_c REAL,
    humidity_pct REAL,
    precipitation_mm REAL NOT NULL DEFAULT 0.0,
    rain_rate_mm_h REAL NOT NULL DEFAULT 0.0,
    wind_speed_kmh REAL,
    weather_condition VARCHAR(100),
    weather_code INTEGER,
    source VARCHAR(50) NOT NULL DEFAULT 'open-meteo',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_weather_loc_time ON weather_readings(location_id, timestamp DESC);
```

---

#### 3.3 `water_level_readings`
High-frequency sensor telemetry measuring stormwater drain and canal levels.

```sql
CREATE TABLE water_level_readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    sensor_id VARCHAR(50) NOT NULL,
    timestamp TIMESTAMP NOT NULL,
    water_level_cm REAL NOT NULL,
    rate_of_rise_cm_h REAL NOT NULL DEFAULT 0.0,
    battery_pct INTEGER DEFAULT 100,
    sensor_status VARCHAR(20) NOT NULL DEFAULT 'ONLINE', -- ONLINE, DEGRADED, OFFLINE
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_water_level_loc_time ON water_level_readings(location_id, timestamp DESC);
CREATE INDEX idx_water_level_sensor ON water_level_readings(sensor_id);
```

---

#### 3.4 `flood_risk_assessments`
Chronological record of multi-factor risk scores computed by the Risk Engine.

```sql
CREATE TABLE flood_risk_assessments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    timestamp TIMESTAMP NOT NULL,
    risk_score REAL NOT NULL,                          -- 0.0 to 100.0
    risk_level VARCHAR(20) NOT NULL,                   -- LOW, MODERATE, HIGH, CRITICAL
    rainfall_factor REAL NOT NULL,                     -- 0.0 to 100.0
    rain_accum_factor REAL NOT NULL,                   -- 0.0 to 100.0
    water_level_factor REAL NOT NULL,                  -- 0.0 to 100.0
    rise_rate_factor REAL NOT NULL,                    -- 0.0 to 100.0
    vulnerability_factor REAL NOT NULL,                -- 0.0 to 100.0
    ml_predicted_level VARCHAR(20),
    ml_confidence REAL,
    factors_json TEXT,                                 -- Detailed JSON breakdown of weights and raw values
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_risk_loc_time ON flood_risk_assessments(location_id, timestamp DESC);
CREATE INDEX idx_risk_level ON flood_risk_assessments(risk_level);
```

---

#### 3.5 `threat_events`
Stores threat detection records when criteria (danger mark breach, rapid surge, or composite spike) are fulfilled.

```sql
CREATE TABLE threat_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    threat_type VARCHAR(50) NOT NULL,                  -- WATER_LEVEL_EXCEEDED, RAPID_SURGE_DETECTED, etc.
    severity VARCHAR(20) NOT NULL,                     -- LOW, MODERATE, HIGH, CRITICAL
    trigger_reason TEXT NOT NULL,
    initial_risk_score REAL NOT NULL,
    peak_water_level_cm REAL NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT 1,
    detected_at TIMESTAMP NOT NULL,
    resolved_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_threats_active ON threat_events(is_active);
CREATE INDEX idx_threats_loc ON threat_events(location_id, detected_at DESC);
```

---

#### 3.6 `alerts`
Operator-facing and civilian early warning alerts dispatched from detected threats.

```sql
CREATE TABLE alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    threat_event_id INTEGER REFERENCES threat_events(id) ON DELETE SET NULL,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    severity VARCHAR(20) NOT NULL,                     -- LOW, MODERATE, HIGH, CRITICAL
    headline VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    recommended_action TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',      -- ACTIVE, ACKNOWLEDGED, RESOLVED
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    acknowledged_at TIMESTAMP,
    acknowledged_by VARCHAR(100),
    resolved_at TIMESTAMP,
    resolution_notes TEXT
);

CREATE INDEX idx_alerts_status ON alerts(status);
CREATE INDEX idx_alerts_severity ON alerts(severity);
CREATE INDEX idx_alerts_created ON alerts(created_at DESC);
```

---

#### 3.7 `system_configurations`
Key-value store allowing dynamic runtime tuning of detection thresholds without code changes.

```sql
CREATE TABLE system_configurations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    config_key VARCHAR(100) NOT NULL UNIQUE,
    config_value TEXT NOT NULL,
    description TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Default seeds:
-- 'risk_weight_rain_intensity': '0.25'
-- 'risk_weight_rain_accum': '0.20'
-- 'risk_weight_water_level': '0.30'
-- 'risk_weight_rise_rate': '0.15'
-- 'risk_weight_vulnerability': '0.10'
-- 'threat_rapid_surge_threshold_cm_h': '20.0'
-- 'threat_hysteresis_recovery_pct': '10.0'
```

---

#### 3.8 `users`
Lightweight administrative and operator credentials for college viva and role demonstration.

```sql
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username VARCHAR(50) NOT NULL UNIQUE,
    hashed_password VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'OPERATOR',      -- ADMIN, OPERATOR, VIEWER
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

### 4. Default Seed Data (Representative Urban Testbed)

To provide an immediate, compelling live demo, the system is pre-seeded with 6 diverse urban points representing typical flood vulnerability archetypes:

| ID | Location Name | Zone Code | Lat, Lon | Elevation | Vuln. | Warning Mark | Danger Mark | Archetype Description |
| :-: | :--- | :--- | :--- | :-: | :-: | :-: | :-: | :--- |
| **1** | **Central Railway Underpass** | `ZN-CTR-01` | 12.9716, 77.5946 | 890m | 9.0 | 70 cm | 110 cm | Deep vehicular subway; flash submergence hazard during storms. |
| **2** | **South Lake Spillway Basin** | `ZN-STH-02` | 12.9352, 77.6245 | 875m | 7.5 | 140 cm | 200 cm | Downstream reservoir overflow point near residential colony. |
| **3** | **Tech Corridor Arterial Drain** | `ZN-EST-03` | 12.9850, 77.7260 | 910m | 6.0 | 90 cm | 150 cm | High-density IT corridor with high impermeable paved surface ratio. |
| **4** | **Old City Market Culvert** | `ZN-WST-04` | 12.9660, 77.5700 | 885m | 8.5 | 60 cm | 95 cm | Aging underground masonry stormwater channel prone to clogging. |
| **5** | **Northern Ring Road Junction** | `ZN-NTH-05` | 13.0358, 77.5970 | 930m | 4.0 | 50 cm | 85 cm | Modern grade separator with decent lateral natural runoff. |
| **6** | **Riverfront Lowland Settlement** | `ZN-RIV-06` | 12.9100, 77.5600 | 860m | 9.5 | 180 cm | 260 cm | Fluvial riverbank flood plain susceptible to prolonged pooling. |
