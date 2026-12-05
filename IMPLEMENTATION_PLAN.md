# Implementation Plan & Deployment Guide
## Urban Flood Early Warning System with Integrated Automatic Threat Detector

---

### 1. Requirements Breakdown & Module Traceability Matrix

The system maps the 14 core modules directly to tangible backend services and frontend views:

| # | System Module | Backend Components | Frontend Implementation |
| :-: | :--- | :--- | :--- |
| **1** | **Dashboard** | `/risk/current`, `/threats/active`, `/analytics/summary` | `DashboardPage.jsx`, City Risk Gauge, Active Alerts Banner, KPI Cards |
| **2** | **Live Weather Monitoring** | `weather_adapter.py`, `/weather/live`, `/weather/forecast` | `WeatherPage.jsx`, Weather metrics, Radar/Precipitation forecast chart |
| **3** | **Rainfall Monitoring** | `telemetry_service.py`, `/telemetry/rainfall` | `SensorsPage.jsx`, Intensity vs 3h Accumulation bar charts |
| **4** | **Water-Level Monitoring** | `telemetry_service.py`, `/telemetry/water-level` | `SensorsPage.jsx`, Water level vs Warning/Danger thresholds |
| **5** | **Location Management** | `models/location.py`, `/locations` CRUD | `AdminPage.jsx`, Map pins, Zone & elevation manager |
| **6** | **Flood Risk Engine** | `services/risk_engine.py`, `ml/` inference | Risk breakdown cards, Factor contribution radar/bar chart |
| **7** | **Automatic Threat Detector**| `services/threat_detector.py`, `scheduler.py` | Auto-triggering threat indicators, Hysteresis recovery tracking |
| **8** | **Alert Management** | `services/alert_service.py`, `/alerts` endpoints | `AlertsPage.jsx`, `AlertBanner.jsx`, Acknowledge/Resolve modals |
| **9** | **Map Visualization** | Leaflet geo-coordinates, `/locations` geojson | `FloodMap.jsx`, dynamic colored pins, catchment rings, popups |
| **10**| **Historical Data** | Historical telemetry & assessments in SQLite | `AnalyticsPage.jsx`, Time-series zoomable line charts |
| **11**| **Analytics** | `/analytics/summary`, `/analytics/correlation` | Rainfall-to-water-rise lag time correlation chart |
| **12**| **Admin / Configuration** | `models/config.py`, `/config/thresholds` | Threshold sliders for weights, danger levels, surge rates |
| **13**| **System Health / API Status**| `/health`, `/status` | Status pill in header, DB ping, Weather API latency display |
| **14**| **Authentication / Roles** | `core/security.py`, `/auth/login` | Simple Operator login toggle for acknowledging alerts |

---

### 2. Phased Implementation Roadmap

```mermaid
gantt
    title System Implementation Roadmap
    dateFormat  YYYY-MM-DD
    section Phase 1: Foundation
    FastAPI scaffold & SQLite ORM         :done, p1_1, 2026-10-06, 1d
    Seed data & Location Models           :done, p1_2, after p1_1, 1d
    section Phase 2: Ingestion & Adapters
    Open-Meteo Weather Client & Mock      :p2_1, after p1_2, 1d
    Sensor Telemetry Ingestion API        :p2_2, after p2_1, 1d
    section Phase 3: Core Engines
    Multi-Factor Flood Risk Engine        :p3_1, after p2_2, 2d
    Scikit-Learn ML Model & Feature Pipe  :p3_2, after p3_1, 1d
    Automatic Threat Detector & Scheduler :p3_3, after p3_2, 1d
    section Phase 4: Alert Pipeline & APIs
    Alert State Machine & Endpoints       :p4_1, after p3_3, 1d
    Simulation Scenario Injector (Viva)   :p4_2, after p4_1, 1d
    section Phase 5: Modern Frontend
    React + Leaflet Dark Cockpit Map      :p5_1, after p4_2, 2d
    Charts & Sensor Telemetry Feed        :p5_2, after p5_1, 1d
    Alert Center & Viva Demo Controls     :p5_3, after p5_2, 1d
    section Phase 6: Testing & Polish
    Pytest suite & E2E Demo Validation    :p6_1, after p5_3, 1d
```

---

### 3. Step-by-Step Execution Plan

#### Phase 1: Backend Foundation & Database Models
1. **Initialize Project Environment**:
   - Create Python `virtualenv` and install core dependencies: `fastapi`, `uvicorn`, `pydantic`, `sqlalchemy`, `httpx`, `pandas`, `numpy`, `scikit-learn`, `joblib`.
2. **Setup SQLite ORM Layer**:
   - Implement `core/database.py` with SQLAlchemy async/sync engine for SQLite.
   - Define all 8 database models in `app/models/` (`Location`, `WeatherReading`, `WaterLevelReading`, `FloodRiskAssessment`, `ThreatEvent`, `Alert`, `SystemConfig`, `User`).
3. **Database Seeding**:
   - Write automatic seeder in `app/core/database.py` that populates the 6 representative Bangalore/urban testbed locations and baseline configuration settings on first run.

#### Phase 2: Weather Ingestion & Telemetry Pipelines
1. **Weather Ingestion Adapter (`services/weather_adapter.py`)**:
   - Query Open-Meteo REST API using `httpx` for real coordinates.
   - Implement transparent fallback to synthetic / mock weather data if offline or rate-limited.
2. **Telemetry Ingestion Service (`services/telemetry_service.py`)**:
   - Ingest rainfall and water level observations.
   - Calculate rolling metrics:
     - 1-hour and 3-hour cumulative precipitation.
     - Water level rate of rise $\Delta h / \Delta t = \frac{h_t - h_{t-\Delta t}}{\Delta t}$ (cm/hr).

#### Phase 3: Risk Engine & Automatic Threat Detector
1. **Multi-Factor Risk Engine (`services/risk_engine.py`)**:
   - Implement normalized scoring model across the 5 weighted factors:
     - Current Rainfall Intensity ($w_1 = 0.25$)
     - 3-Hour Cumulative Rainfall ($w_2 = 0.20$)
     - Water Level vs Danger Mark ($w_3 = 0.30$)
     - Rate of Rise ($w_4 = 0.15$)
     - Location Vulnerability Index ($w_5 = 0.10$)
   - Compute final risk score $R \in [0, 100]$ and assign category: `LOW`, `MODERATE`, `HIGH`, `CRITICAL`.
2. **Scikit-Learn ML Layer (`app/ml/`)**:
   - Implement `baseline_model.py` using `RandomForestClassifier`.
   - Feature engineering pipeline taking `[rain_rate, rain_3h, water_level, rise_rate, elevation, vuln_score]`.
   - Provide pre-trained weights in `ml/weights/flood_risk_model.joblib` and a standalone retrainer `train.py`.
3. **Automatic Threat Detector (`services/threat_detector.py`)**:
   - Implements non-blocking scanning loop.
   - Evaluates:
     - Strict danger mark breach $\rightarrow$ `CRITICAL`.
     - Rapid surge $\ge 20 \text{ cm/h}$ + level $\ge 70\%$ of warning mark $\rightarrow$ `HIGH`.
     - Torrential cloudburst $\ge 40 \text{ mm/h}$ in vulnerable zone $\rightarrow$ `HIGH`.
     - Composite risk score $\ge 80 \rightarrow$ `CRITICAL`.
   - Built-in hysteresis prevents false alarms and flapping.
4. **Async Task Scheduler (`services/scheduler.py`)**:
   - Periodic loop executing threat assessment every 15 seconds.

#### Phase 4: Alert Pipeline & Simulation Engine
1. **Alert Lifecycle (`services/alert_service.py`)**:
   - Deduplication: Prevents spamming alerts for the same continuous threat event.
   - State machine: `ACTIVE` $\rightarrow$ `ACKNOWLEDGED` $\rightarrow$ `RESOLVED`.
   - Automatic de-escalation when water level drops below recovery threshold.
2. **Viva Simulation Engine (`services/simulation_service.py`)**:
   - Allows examiners to see the system in action with zero waiting.
   - Presets:
     - **Normal Day**: Dry, calm water levels, all locations `LOW`.
     - **Monsoon Cloudburst**: Simulates a sudden 60 mm/hr cloudburst at the Central Underpass, triggering rapid rise and `CRITICAL` alerts within seconds.
     - **Receding Water**: Simulates post-storm drainage, demonstrating auto-resolution.

#### Phase 5: Modern Dark Cockpit Frontend (React + Leaflet)
1. **Setup React Application with Vite**:
   - Fast, zero-bloat modern stack.
   - Leaflet.js with CartoDB Dark Matter tiles.
2. **UI Components & Styling**:
   - Design System in `index.css`: Glassmorphic panels, CSS variables, vibrant hazard colors (`#10B981`, `#F59E0B`, `#F97316`, `#EF4444`).
   - Top Header with live clock, city risk badge, and system status indicator.
   - Floating **Viva Simulation Toolbar** for rapid demonstration.
3. **Interactive Map (`FloodMap.jsx`)**:
   - Real-time pins showing location status.
   - Pulsing beacon on high/critical stations.
   - Interactive popups with live sparklines and quick risk breakdown.
4. **Sensor & Trend Analytics (`SensorsPage.jsx`, `AnalyticsPage.jsx`)**:
   - Visual gauges and interactive charts (Rainfall vs Water level vs Danger mark).
5. **Alert Action Center (`AlertFeed.jsx`)**:
   - Live alert drawer with one-click "Acknowledge" and "Resolve" workflows for operators.

#### Phase 6: Testing, Polish & Demo Script
1. **Automated Pytest Suite**:
   - Test risk score boundaries.
   - Test threat triggers and hysteresis.
   - Test API serialization.
2. **Viva Presentation Preparation**:
   - Verified single-command startup script.
   - Documented step-by-step oral demonstration script.

---

### 4. Local Deployment & Run Instructions

#### 4.1 System Prerequisites
- **Python**: Version 3.10+ (Check with `python --version`)
- **Node.js**: Version 18+ (Check with `node -v`)
- **Git** (optional)
- No Docker or database server required! Runs on embedded SQLite out of the box.

---

#### 4.2 Backend Setup (Terminal 1)

```bash
# Navigate to backend directory
cd backend

# Create Python virtual environment
python -m venv venv

# Activate virtual environment
# Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# Windows (Command Prompt):
.\venv\Scripts\activate.bat
# Linux / macOS:
source venv/bin/activate

# Install backend dependencies
pip install -r requirements.txt

# Run database setup and train initial ML baseline model (if needed)
python -m app.ml.train

# Start FastAPI development server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
- Backend API will be available at: **`http://localhost:8000`**
- Interactive Swagger API docs: **`http://localhost:8000/docs`**

---

#### 4.3 Frontend Setup (Terminal 2)

```bash
# Open a new terminal and navigate to frontend directory
cd frontend

# Install Node dependencies
npm install

# Start Vite dev server
npm run dev
```
- Frontend Web App will be available at: **`http://localhost:5173`**

---

#### 4.4 One-Click Launch (Windows)
For maximum ease during local college demonstrations, a single script `run_demo.bat` will be provided at the project root:
```bat
@echo off
echo Starting Urban Flood Early Warning System...
start "Backend" cmd /k "cd backend && call venv\Scripts\activate && uvicorn app.main:app --reload --port 8000"
start "Frontend" cmd /k "cd frontend && npm run dev"
timeout /t 3
start http://localhost:5173
```

---

### 5. Step-by-Step Viva / College Demonstration Script

When presenting the mini-project to professors and evaluators, follow this exact sequence:

1. **Step 1: Introduction & Architecture Overview (1 min)**
   - Open `http://localhost:5173`.
   - Explain the 3-tier architecture: FastAPI backend, SQLite database, React + Leaflet frontend, and Scikit-Learn ML engine.
   - Highlight the **System Health Pill** in the top navigation showing `DB: Connected`, `Weather API: Online`, `Threat Engine: Active`.

2. **Step 2: Normal City Condition Baseline (1 min)**
   - Show the Leaflet map with all 6 monitored urban points colored **Green (LOW)**.
   - Show that rainfall is 0-2 mm/h, water levels are well below warning marks, and composite risk scores are $< 25/100$.

3. **Step 3: Triggering a Realistic Threat Scenario (2 mins)**
   - Click the floating **"Simulation Controls"** button on the bottom-right.
   - Select **"Scenario: Severe Monsoon Cloudburst"** targeting *Central Railway Underpass*.
   - Click **"Inject Scenario"**.
   - Within 10 seconds:
     - Watch rainfall intensity jump to 55 mm/hr.
     - Watch the water level rapidly surge by $+28 \text{ cm/hr}$.
     - Observe the location marker on Leaflet switch to **CRITICAL RED** with an animated pulsing beacon.
     - Observe the **Top Alert Banner** blink with:  
       `CRITICAL THREAT: Impending Flooding at Central Railway Underpass (Water: 115cm / Danger: 110cm)`.

4. **Step 4: Explaining the Multi-Factor Risk Calculation & ML (2 mins)**
   - Click on the flashing underpass marker on the map to open the **Risk Breakdown Panel**.
   - Show the professors the mathematical factor decomposition:
     - Rainfall Intensity Factor: 25%
     - 3-Hour Cumulative Rain: 20%
     - Water Level vs Danger Mark: 30%
     - Rate of Rise Surge: 15%
     - Location Vulnerability Index: 10%
   - Show the **ML Model Inference output**: RandomForest Confidence: 94% `CRITICAL`.
   - Explain why this avoids false positives while detecting rapid flash surges earlier than traditional daily forecasts.

5. **Step 5: Alert Acknowledgment & Resolution Workflow (1 min)**
   - Switch to the **Alerts** tab.
   - Click **"Acknowledge Alert"**, enter operator name *"Control Room Duty Officer"*, and submit.
   - Show that the alert transitions to `ACKNOWLEDGED`.
   - Click **"Reset Simulation"** to simulate the storm passing.
   - Show the water level recede and the Threat Engine automatically mark the threat as `RESOLVED`.
