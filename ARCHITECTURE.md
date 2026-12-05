# Architecture Blueprint
## Urban Flood Early Warning System with Integrated Automatic Threat Detector

---

### 1. System Overview & Problem Statement

Urban flooding occurs rapidly due to high-intensity precipitation, poor natural infiltration, compromised stormwater drainage, and sudden river/drain overflow. Traditional hydrological forecasts are often too coarse or delayed for micro-urban environments like underpasses, low-lying arterial corridors, and dense settlements.

This project delivers a **demonstration-ready, modular, and realistic Urban Flood Early Warning System**. The system continuously monitors weather, rainfall, and water levels across identified urban locations, applies a multi-factor risk estimation algorithm combined with an extensible Machine Learning (ML) inference layer, automatically detects threshold breaches and rapid rise anomalies, displays risk geospatially on an interactive Leaflet map, and generates structured early warnings.

> **Key Architectural Principle: Realistic Semantics**  
> The system **does not** claim deterministic "flood prediction". It performs **risk assessment**, **early warning**, **threat detection**, and **risk estimation** with quantifiable confidence levels.

---

### 2. High-Level System Architecture

The system is organized into a clean 3-tier modular architecture optimized for local development and live academic demonstration.

```mermaid
graph TD
    subgraph Data Sources & Ingestion
        W_API[External Weather API / Open-Meteo] --> ADAPT[Weather API Adapter]
        SIM[Demo Telemetry Simulator / Mock Sensors] --> ADAPT_S[Sensor Telemetry Ingestion]
        MAN[Manual / Admin Injection] --> ADAPT_S
    end

    subgraph Backend Core (FastAPI)
        ADAPT --> INGEST_SVC[Ingestion & Normalization Service]
        ADAPT_S --> INGEST_SVC
        INGEST_SVC --> DB[(SQLite / PostgreSQL)]
        
        DB --> RISK_ENG[Flood Risk Engine]
        ML_MOD[Scikit-Learn ML Model / Pipeline] <--> RISK_ENG
        
        RISK_ENG --> THREAT_DET[Automatic Threat Detector]
        THREAT_DET --> ALERT_SVC[Alert Management Engine]
        ALERT_SVC --> DB
        
        API_LAYER[FastAPI REST API Layer]
        API_LAYER <--> DB
        API_LAYER <--> RISK_ENG
        API_LAYER <--> ALERT_SVC
        
        SCHED[Background Task Scheduler / Poller] --> INGEST_SVC
        SCHED --> THREAT_DET
    end

    subgraph Frontend Client (React + Leaflet)
        API_LAYER --> API_CLIENT[Axios / Fetch API Client]
        API_CLIENT --> STATE[React State / Context]
        STATE --> DASH[Operational Dashboard]
        STATE --> MAP[Leaflet Geospatial Map]
        STATE --> CHARTS[Rainfall & Water Trends Charts]
        STATE --> ALERTS_UI[Threat Alerts & Action Center]
        STATE --> SIM_PANEL[Viva Demonstration Control Panel]
    end
```

---

### 3. Complete Folder Structure

```
urban-flood-system/
│
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                     # FastAPI application entrypoint & lifespan
│   │   ├── config.py                   # Pydantic BaseSettings (env, database URL, polling intervals)
│   │   │
│   │   ├── api/                        # REST API routes grouped by domain
│   │   │   ├── __init__.py
│   │   │   ├── v1/
│   │   │   │   ├── __init__.py
│   │   │   │   ├── router.py           # Master v1 router aggregating all endpoints
│   │   │   │   ├── locations.py        # Location CRUD & vulnerability profiles
│   │   │   │   ├── weather.py          # Current weather, forecasts, weather station data
│   │   │   │   ├── telemetry.py        # Rainfall & water-level sensor telemetry ingest/query
│   │   │   │   ├── risk.py             # Flood risk assessment & calculation endpoints
│   │   │   │   ├── threats.py          # Threat detector status & threat records
│   │   │   │   ├── alerts.py           # Alert generation, acknowledgement, resolution
│   │   │   │   ├── analytics.py        # Trend analysis, historical stats, risk metrics
│   │   │   │   ├── simulation.py       # Live demo controls (inject flash storm, dry spell, sensor fault)
│   │   │   │   ├── health.py           # System status, DB health, external API liveness
│   │   │   │   └── auth.py             # Simple token authentication for operator actions
│   │   │
│   │   ├── core/                       # Core utilities and shared contracts
│   │   │   ├── __init__.py
│   │   │   ├── database.py             # SQLAlchemy engine, session maker, base model
│   │   │   ├── security.py             # Password hashing, JWT token handling (optional demo auth)
│   │   │   └── constants.py            # Risk levels (LOW, MODERATE, HIGH, CRITICAL), default thresholds
│   │   │
│   │   ├── models/                     # SQLAlchemy ORM Database models
│   │   │   ├── __init__.py
│   │   │   ├── location.py             # Location, coordinates, elevation, drainage index
│   │   │   ├── weather.py              # Weather observations
│   │   │   ├── telemetry.py            # Rainfall & water-level sensor readings
│   │   │   ├── risk.py                 # Historical risk assessments & factor breakdowns
│   │   │   ├── threat.py               # Detected threat events
│   │   │   ├── alert.py                # Broadcast alerts, status lifecycle
│   │   │   ├── config.py               # Dynamic threshold settings
│   │   │   └── user.py                 # Admin/operator credentials
│   │   │
│   │   ├── schemas/                    # Pydantic v2 validation models
│   │   │   ├── __init__.py
│   │   │   ├── location.py
│   │   │   ├── weather.py
│   │   │   ├── telemetry.py
│   │   │   ├── risk.py
│   │   │   ├── threat.py
│   │   │   ├── alert.py
│   │   │   └── simulation.py
│   │   │
│   │   ├── services/                   # Business logic layer
│   │   │   ├── __init__.py
│   │   │   ├── weather_adapter.py      # Weather API client (Open-Meteo) with fallback mock
│   │   │   ├── telemetry_service.py    # Sensor ingestion, smoothing, window aggregations
│   │   │   ├── risk_engine.py          # Multi-factor mathematical scoring model
│   │   │   ├── threat_detector.py      # Anomaly & rate-of-rise threat detection algorithm
│   │   │   ├── alert_service.py        # Alert state machine, deduplication, resolution
│   │   │   ├── simulation_service.py   # Demonstration scenarios (monsoon, cloudburst, normal)
│   │   │   └── scheduler.py            # Async background tasks for periodic ingestion & threat scan
│   │   │
│   │   └── ml/                         # Machine learning inference & training pipeline
│   │       ├── __init__.py
│   │       ├── model_interface.py      # Abstract base class / protocol for risk predictors
│   │       ├── baseline_model.py       # Scikit-learn Classifier (Random Forest / Logistic Regression)
│   │       ├── feature_engineering.py  # Feature extraction from rainfall, water rise, vulnerability
│   │       ├── train.py                # Standalone script to train & export model (.joblib)
│   │       └── weights/                # Saved trained model artifacts
│   │           └── flood_risk_model.joblib
│   │
│   ├── tests/
│   │   ├── __init__.py
│   │   ├── test_risk_engine.py         # Unit tests for multi-factor calculation
│   │   ├── test_threat_detector.py     # Unit tests for anomaly & threshold triggers
│   │   ├── test_api_endpoints.py       # Integration tests for FastAPI endpoints
│   │   └── test_weather_adapter.py     # Weather client mock tests
│   │
│   ├── data/
│   │   ├── seed_locations.json         # Seed urban monitoring locations (e.g. low-lying points)
│   │   └── sample_historical.csv       # Historical dataset for initial model training
│   │
│   ├── requirements.txt                # Python dependencies (pinned versions)
│   └── run.py                          # Convenient python run script
│
├── frontend/
│   ├── public/
│   │   ├── favicon.ico
│   │   └── markers/                    # Custom map pin icons for risk levels
│   │
│   ├── src/
│   │   ├── assets/                     # Icons, logos, style variables
│   │   ├── components/                 # Reusable UI components
│   │   │   ├── common/
│   │   │   │   ├── Header.jsx          # Top navigation bar, system health pill, clock
│   │   │   │   ├── Sidebar.jsx         # Navigation menu (Dashboard, Map, Sensors, Alerts, Admin)
│   │   │   │   ├── StatCard.jsx        # Metric display card with trends
│   │   │   │   ├── Badge.jsx           # Risk badge (LOW, MODERATE, HIGH, CRITICAL)
│   │   │   │   └── Modal.jsx           # Details & alert acknowledgement modal
│   │   │   ├── map/
│   │   │   │   ├── FloodMap.jsx        # Leaflet interactive map with layers
│   │   │   │   ├── LocationMarker.jsx  # Dynamic colored pulse pin for each location
│   │   │   │   ├── HotspotCircle.jsx   # Visual risk radius / catchment zone circle
│   │   │   │   └── MapLegend.jsx       # Color-coded risk legend
│   │   │   ├── charts/
│   │   │   │   ├── RainfallChart.jsx   # Precipitation intensity & cumulative chart
│   │   │   │   ├── WaterLevelChart.jsx # Water level vs danger mark threshold line
│   │   │   │   └── RiskGauge.jsx       # Visual speedometer/gauge for composite risk score
│   │   │   ├── alerts/
│   │   │   │   ├── AlertBanner.jsx     # High-priority blinking banner for CRITICAL threats
│   │   │   │   ├── AlertFeed.jsx       # Chronological list of active and resolved alerts
│   │   │   │   └── AlertActionModal.jsx# Operator acknowledge/resolve form
│   │   │   └── simulation/
│   │   │       └── DemoControlModal.jsx# Button panel to trigger viva demonstration scenarios
│   │   │
│   │   ├── pages/
│   │   │   ├── DashboardPage.jsx       # Main executive overview (Map + Alerts + Stats)
│   │   │   ├── WeatherPage.jsx         # Live weather details & radar/forecast
│   │   │   ├── SensorsPage.jsx         # Detailed rainfall and water-level telemetry feeds
│   │   │   ├── AlertsPage.jsx          # Full alert history, filter by severity and zone
│   │   │   ├── AnalyticsPage.jsx       # Multi-sensor comparison, correlation charts
│   │   │   ├── AdminPage.jsx           # Threshold configurations & location manager
│   │   │   └── SystemHealthPage.jsx    # API latency, DB status, sensor heartbeat matrix
│   │   │
│   │   ├── services/
│   │   │   ├── api.js                  # Centralized Axios client with base URL & error handler
│   │   │   ├── locationService.js      # Location API calls
│   │   │   ├── weatherService.js       # Weather API calls
│   │   │   ├── telemetryService.js     # Rainfall and water-level data calls
│   │   │   ├── riskService.js          # Risk calculation & threat queries
│   │   │   └── alertService.js         # Alert acknowledge/resolve calls
│   │   │
│   │   ├── hooks/
│   │   │   ├── useInterval.js          # Reliable polling hook for real-time updates
│   │   │   └── useLiveTelemetry.js     # Hook orchestrating real-time telemetry fetching
│   │   │
│   │   ├── styles/
│   │   │   ├── index.css               # Core design system (CSS variables, reset, typography)
│   │   │   ├── dashboard.css           # Grid layouts and dashboard glassmorphic cards
│   │   │   ├── map.css                 # Leaflet overrides, pulse animations
│   │   │   └── components.css          # Modular component styling
│   │   │
│   │   ├── App.jsx                     # Router, layout shell, active threat banner wrapper
│   │   └── main.jsx                    # React 18 DOM mount
│   │
│   ├── package.json                    # NPM dependencies (React, Leaflet, Chart.js / Recharts)
│   ├── vite.config.js                  # Vite bundler configuration & proxy to backend
│   └── index.html                      # HTML5 entry with meta tags and Google fonts
│
├── docs/
│   ├── ARCHITECTURE.md                 # System architecture specification (this file)
│   ├── API_SPEC.md                     # REST API reference documentation
│   ├── DATABASE_SCHEMA.md              # Relational database schema & ER diagram
│   └── IMPLEMENTATION_PLAN.md          # Phased execution plan & local setup instructions
│
├── README.md                           # Quickstart guide and viva demonstration notes
└── run_demo.bat                        # One-click Windows launch script (starts backend + frontend)
```

---

### 4. Frontend Architecture

#### 4.1 Design Philosophy & Aesthetics
- **Theme**: High-contrast, sleek Dark Cockpit theme (`#0B0F19` background) accented with deep blues, cyan telemetry highlights, and standardized hazard colors:
  - `LOW` Risk: Emerald Green (`#10B981`)
  - `MODERATE` Risk: Amber Gold (`#F59E0B`)
  - `HIGH` Risk: Tangerine Orange (`#F97316`)
  - `CRITICAL` Threat: Crimson Neon (`#EF4444`) with subtle pulse animation.
- **Modern Typography**: Inter / Outfit fonts for high readability of numerical readouts and sensor data.
- **Glassmorphism**: Subtle backdrop blur, 1px translucent borders (`rgba(255, 255, 255, 0.08)`), crisp typography.
- **Performance & Simplicity**: Built on standard **Vanilla CSS** with CSS Custom Properties (Variables) avoiding dependency lock-in, fully responsive.

#### 4.2 State Management & Real-Time Strategy
- **Polling Loop with Live Indicator**: In a college project environment, WebSockets can be brittle across corporate/college proxies. The frontend uses a robust **staggered HTTP polling cycle** (default 10s interval, user-configurable to 5s or manual refresh) via a custom `useInterval` hook.
- **Central Telemetry Context**: Stores latest sensor readings, active alerts, selected active location, and system health status.
- **Demonstration Control Overlay**: A quick floating "Viva Demo Toolbar" allowing the presenter to switch between scenarios (*Normal Monsoon*, *Rapid Cloudburst*, *Dry Spell*, *Sensor Outage*) with a single click.

#### 4.3 Geospatial Map Layer (Leaflet.js)
- Base layer: CartoDB Dark Matter / OpenStreetMap tiles.
- Interactive location markers:
  - Color dynamically driven by latest risk level (`LOW` -> `CRITICAL`).
  - Pulsing beacon effect when water level rise rate > 15 cm/hr or status is `CRITICAL`.
  - Tooltip: Location name, Current Water Level, Rainfall Rate, Risk Level.
  - On-Click Popup: Miniature sparkline chart of recent 6-hour water level, elevation, and direct button to view full sensor analytics.
- Risk Hotspot Catchment Rings: Semi-transparent concentric circles indicating low-lying drainage basins.

---

### 5. Backend Architecture (FastAPI)

#### 5.1 Service-Layer Pattern
FastAPI routes do not talk directly to database tables. They invoke dedicated service modules:
1. `WeatherAdapter`: Handles outbound calls to external meteorology providers (Open-Meteo) with error caching and simulation fallback.
2. `TelemetryService`: Ingests sensor data, computes running window statistics (e.g. 1-hour sum, 3-hour sum, rate of rise $\Delta h / \Delta t$).
3. `RiskEngine`: Orchestrates mathematical factor weighting and optional ML predictor inference.
4. `ThreatDetector`: Continuous rule/heuristic evaluation engine that monitors rate-of-rise and critical thresholds to flag threats.
5. `AlertService`: Generates, persists, deduplicates, and resolves user-facing alerts.
6. `SimulationService`: Injects controlled synthetic data waves for viva demonstrations.

#### 5.2 Background Processing
- Utilizes FastAPI's native `lifespan` event loop along with `asyncio.create_task` or `APScheduler` to run a non-blocking background heartbeat:
  - Every 60 seconds: Fetch fresh external weather observations.
  - Every 15 seconds: Run automatic threat detector across all active sensor locations.
  - Every 10 seconds: If simulation mode is active, advance simulated sensor telemetry.

---

### 6. Data Flow & Pipeline Architecture

```mermaid
sequenceDiagram
    autonumber
    participant Sens as Sensors / Simulated Feed
    participant WApi as External Weather API
    participant Ingest as Ingestion Service
    participant DB as SQLite / PostgreSQL
    participant Risk as Risk Engine
    participant Threat as Threat Detector
    participant Alert as Alert Service
    participant UI as React Frontend

    loop Periodic / Continuous
        Sens->>Ingest: POST /telemetry (Rainfall mm/h, Water Level cm)
        WApi->>Ingest: Fetch Weather (Rain, Wind, Humidity, Forecast)
        Ingest->>DB: Store Raw Observations & Update Location State
        
        Ingest->>Risk: Trigger Risk Evaluation(location_id)
        Risk->>DB: Query 1h/3h Rolling Rainfall, Water Rise Rate, Vulnerability
        Risk-->>Risk: Compute Composite Score (0-100) & ML Class
        Risk->>DB: Save FloodRiskAssessment Record
        
        Risk->>Threat: Evaluate Threat Rules(risk_score, water_level, rise_rate)
        alt Threat Threshold Breached
            Threat->>Alert: Emit Threat Event (CRITICAL / HIGH)
            Alert->>DB: Check Deduplication & Create Alert Record
        else Threat Cleared & Under Recovery Threshold
            Threat->>Alert: Mark Threat as Normal / Auto-Resolve Alert
        end
    end

    UI->>DB: GET /api/v1/risk/current (Polling every 10s)
    UI->>DB: GET /api/v1/alerts?status=ACTIVE
    UI-->>UI: Update Leaflet Map Pins, Charts, and Alert Banner
```

---

### 7. Flood-Risk Calculation & Scoring Model

The risk calculation uses a **transparent, multi-factor weighted index** combined with an **ML inference layer**. This ensures explainability during viva questioning while providing modern machine learning integration.

#### 7.1 Multi-Factor Risk Formulation
The overall risk score $R \in [0, 100]$ for a given location is computed as:

$$R = \min\left(100, \; w_1 \cdot F_{\text{rain\_intensity}} + w_2 \cdot F_{\text{rain\_accum}} + w_3 \cdot F_{\text{water\_level}} + w_4 \cdot F_{\text{rise\_rate}} + w_5 \cdot F_{\text{vulnerability}}\right)$$

Where the standard baseline weights sum to $1.0$:
- $w_1 = 0.25$ (Current Rainfall Intensity factor)
- $w_2 = 0.20$ (Recent Cumulative Rainfall factor - 3-hour rolling sum)
- $w_3 = 0.30$ (Current Water Level vs Location Danger Threshold)
- $w_4 = 0.15$ (Water-Level Rate of Rise factor - $\text{cm}/\text{hr}$)
- $w_5 = 0.10$ (Location Vulnerability Index: elevation deficit + drainage bottleneck rating)

#### 7.2 Sub-factor Normalization Functions

| Factor | Parameter | Formula / Normalization Scale |
| :--- | :--- | :--- |
| **$F_{\text{rain\_intensity}}$** | Current Rainfall $r$ in mm/hr | $0$ if $r < 2.5$; $\min(100, \frac{r}{50} \times 100)$ (50 mm/hr = violent torrential rain) |
| **$F_{\text{rain\_accum}}$** | 3-hr Cumulative $A_{3h}$ in mm | $\min(100, \frac{A_{3h}}{100} \times 100)$ (100 mm in 3 hrs = extreme urban buildup) |
| **$F_{\text{water\_level}}$** | Water Level $h$ vs Danger Mark $h_{\text{danger}}$ | $\min(100, \frac{h}{h_{\text{danger}}} \times 100)$ |
| **$F_{\text{rise\_rate}}$** | Rate of Rise $\frac{\Delta h}{\Delta t}$ in cm/hr | $0$ if $\frac{\Delta h}{\Delta t} \le 0$; $\min(100, \frac{\Delta h / \Delta t}{30} \times 100)$ (30 cm/hr = rapid flash surge) |
| **$F_{\text{vulnerability}}$** | Location static profile $V \in [1, 10]$ | $V \times 10$ (Accounts for natural depression, low elevation, paved surface ratio) |

#### 7.3 Risk Level Classification

| Risk Score ($R$) | Risk Classification | System Action | UI Presentation |
| :---: | :---: | :--- | :--- |
| $0 \le R < 35$ | **LOW** | Routine monitoring, standard 60s background telemetry. | Green marker, stable status. |
| $35 \le R < 60$ | **MODERATE** | Advisory status. Elevated sensor logging frequency. | Amber marker, advisory note. |
| $60 \le R < 80$ | **HIGH** | Threat warning. Drainage gates alert, traffic advisory. | Orange marker, flashing icon. |
| $80 \le R \le 100$ | **CRITICAL** | Immediate flash flood threat alert, audible alarm in UI. | Red pulsing marker, top banner alert. |

#### 7.4 Machine Learning Integration Pipeline
- **Role of ML**: Complements the rule-based formula by learning non-linear compound interactions (e.g. moderate rain + sudden spike in drainage basin = high risk).
- **Interface**: Implements `RiskPredictor` interface with methods:
  - `predict_risk(features: dict) -> (predicted_level: str, confidence_score: float)`
- **Model Choice**: Scikit-Learn `RandomForestClassifier` or `GradientBoostingClassifier` trained on historical/synthetic urban flood hydrological feature vectors:
  - Features: `[rainfall_rate, rain_3h_accum, water_level, water_rise_rate, elevation_m, drainage_capacity, soil_saturation_est]`
- **Hybrid Blending**:
  $$\text{Final Level} = \max(\text{Rule-Based Level}, \; \text{ML Level if Confidence} > 0.85)$$
  This guarantees fail-safe operation: a clear physical danger mark breach will **never** be silenced by an ML model misclassification, yet complex anomalies are flagged early.

---

### 8. Automatic Threat-Detection Logic

The **Integrated Automatic Threat Detector** runs autonomously in the background and evaluates **compound threat conditions**:

```mermaid
flowchart TD
    START([Telemetry Event Received]) --> C1{Water Level >= Danger Mark?}
    C1 -- Yes --> THREAT_CRIT[Trigger Threat: CRITICAL - WATER_LEVEL_EXCEEDED]
    C1 -- No --> C2{"Rate of Rise >= 20 cm/hr AND Water Level >= 70% Warning?"}
    C2 -- Yes --> THREAT_HIGH[Trigger Threat: HIGH - RAPID_SURGE_DETECTED]
    C2 -- No --> C3{"Rainfall >= 40 mm/hr AND Low Elevation / Vulnerable?"}
    C3 -- Yes --> THREAT_FLASH[Trigger Threat: HIGH - CLOUDBURST_VULNERABILITY]
    C3 -- No --> C4{Composite Risk Score >= 80?}
    C4 -- Yes --> THREAT_COMP[Trigger Threat: CRITICAL - COMPOUND_RISK_SPIKE]
    C4 -- No --> C5{Composite Risk Score >= 60?}
    C5 -- Yes --> THREAT_MOD[Trigger Threat: MODERATE - ELEVATED_FLOOD_RISK]
    C5 -- No --> NORMAL[Status: NORMAL / NO ACTIVE THREAT]
    
    THREAT_CRIT --> DEDUP[Alert Deduplication & Cooldown Check]
    THREAT_HIGH --> DEDUP
    THREAT_FLASH --> DEDUP
    THREAT_COMP --> DEDUP
    THREAT_MOD --> DEDUP
    
    DEDUP --> EMIT[Emit or Update Active Alert]
```

#### 8.1 Hysteresis & Anti-Flapping Logic
To prevent rapid toggling between alert states when a water sensor fluctuates around a boundary (e.g., 99.8 cm vs 100.1 cm):
- **Activation Threshold**: Level $\ge 100 \text{ cm}$.
- **De-escalation Threshold**: Requires water level to drop $\ge 10\%$ below the trigger threshold (e.g. $< 90 \text{ cm}$) **and** rate of rise $\le 0 \text{ cm/hr}$ for two consecutive evaluation cycles before automatically resolving the threat.

---

### 9. External Weather API Ingestion & Adapters

#### 9.1 Primary Provider: Open-Meteo API
- **Why Open-Meteo?** Free, open, **no API key required**, provides precise latitude/longitude queries for hourly precipitation, current weather codes, humidity, and forecasts. Perfect for student and evaluation environments.
- Endpoint queried: `https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current=temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m`

#### 9.2 Adapter Architecture & Demonstration Fallback
To ensure live demos work 100% reliably even if internet connectivity drops during an evaluation:
1. `WeatherAdapter` checks for internet / API responsiveness.
2. If the external API fails, it automatically engages `MockWeatherProvider`, logging a graceful fallback notice while keeping the entire UI and risk engine fully operational.
3. Provides an explicit `SimulationWeatherProvider` controllable via the demo toolbar.

---

### 10. Alert Pipeline & State Machine

```mermaid
stateDiagram-v2
    [*] --> NEW: Threat Detector fires breach
    NEW --> ACTIVE: Alert record created & broadcasted
    ACTIVE --> ACKNOWLEDGED: Operator clicks 'Acknowledge' in UI
    ACKNOWLEDGED --> RESOLVED: Threat cleared automatically OR Operator resolves
    ACTIVE --> RESOLVED: De-escalation condition met
    RESOLVED --> [*]
```

- **Alert Record Properties**:
  - `id`: Unique identifier
  - `location_id`: Affected urban ward/sensor
  - `severity`: `LOW`, `MODERATE`, `HIGH`, `CRITICAL`
  - `headline`: e.g. *"Critical Flash Flood Warning: Central Underpass"*
  - `message`: Specific reason (e.g. *"Water level reached 145cm (danger mark 120cm) with rise rate of 28cm/hr"*).
  - `recommended_action`: e.g. *"Close underpass barrier, redirect traffic, activate stormwater pumps"*.
  - `status`: `ACTIVE`, `ACKNOWLEDGED`, `RESOLVED`.
  - `timestamp`: UTC datetime.

---

### 11. Testing & Validation Strategy

1. **Unit Tests (`pytest`)**:
   - `test_risk_engine`: Verifies mathematical output across boundary conditions (0 rain, max rain, negative rise rates).
   - `test_threat_detector`: Verifies hysteresis, rate-of-rise alarms, and de-escalation cycles.
2. **API Integration Tests**:
   - Tests telemetry ingestion endpoints, alert queries, location CRUD.
3. **End-to-End Simulation Test**:
   - A standalone test script (`tests/test_simulation_pipeline.py`) that runs a 10-step simulated storm scenario through the API and asserts that alerts transition from `LOW` $\rightarrow$ `HIGH` $\rightarrow$ `CRITICAL` $\rightarrow$ `RESOLVED`.

---

### 12. Local Deployment Blueprint

- **Zero-Dependency Quickstart**:
  - Backend: Standard Python virtual environment (`python -m venv venv`), installs requirements in 1 minute, runs with `uvicorn`.
  - Database: Default `sqlite:///./urban_flood.db` (auto-created on startup, seeded automatically with 6 representative urban locations).
  - Frontend: `npm install` and `npm run dev` (Vite dev server at `http://localhost:5173`, proxying `/api` requests to `http://localhost:8000`).
  - Single-click start via `run_demo.bat` for Windows presentation.
