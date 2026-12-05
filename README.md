# Urban Flood Early Warning System with Integrated Automatic Threat Detector

A demonstration-ready, modular web application designed for urban flood risk estimation, early warning detection, geospatial visualization, and threat alerting.

---

## 🌦️ Weather API Integration & Configuration Guide

The system features a dedicated **`WeatherService`** with a decoupled **API Adapter Layer** (`BaseWeatherAdapter`) that connects live meteorological telemetry directly into the **Flood Risk Engine**.

### 1. Environment Variables Configuration

Configure your external weather credentials in `backend/.env`. **Never hardcode API keys into source code or commit them to version control.**

```env
# ==========================================
# Weather API Integration Configuration
# ==========================================

# Active provider: 'open_meteo' (default) or 'open_weather'
WEATHER_PROVIDER="open_meteo"

# External API Credentials (never exposed to React frontend)
WEATHER_API_KEY=""
WEATHER_API_BASE_URL="https://api.open-meteo.com/v1"

# Network & Resilience Parameters
WEATHER_API_TIMEOUT_SECONDS=5.0
WEATHER_STALE_THRESHOLD_MINUTES=30
DEFAULT_WEATHER_LOCATION_ID=1

# Simulated Baseline Mode
DEMO_MODE=true
```

### 2. Supported Weather Providers

#### Provider A: Open-Meteo (Default — Free, No Key Required)
- **Base URL**: `https://api.open-meteo.com/v1`
- **Key Requirement**: Free tier requires no key; commercial customers can set `WEATHER_API_KEY` to attach their `apikey` parameter.
- **Configuration**:
  ```env
  WEATHER_PROVIDER="open_meteo"
  WEATHER_API_KEY=""
  WEATHER_API_BASE_URL="https://api.open-meteo.com/v1"
  ```

#### Provider B: OpenWeatherMap (Requires API Key)
- **Base URL**: `https://api.openweathermap.org/data/2.5`
- **Key Requirement**: Sign up at [openweathermap.org](https://openweathermap.org/api) and copy your free 32-character API key.
- **Configuration**:
  ```env
  WEATHER_PROVIDER="open_weather"
  WEATHER_API_KEY="your_actual_openweathermap_api_key_here"
  WEATHER_API_BASE_URL="https://api.openweathermap.org/data/2.5"
  ```

---

## 🛡️ Telemetry Freshness & Error Handling Architecture

The system guarantees that **the dashboard will never crash** when an external weather API is degraded or unreachable, and **will never fabricate fake weather values on API failures**.

### Data Status Classification:
1. **`LIVE DATA`**: Real-time physical observation fetched from external weather API within the last `WEATHER_STALE_THRESHOLD_MINUTES` (default: 30 minutes).
2. **`DEMO DATA`**: Synthetic observations generated for student presentation / academic simulation testing (`is_simulated=True`).
3. **`STALE DATA`**: Valid physical observation previously recorded from external API, but exceeding the freshness threshold (> 30 minutes).
4. **`DATA UNAVAILABLE`**: External API returned an error (timeout, network down, rate limit, invalid key) and no reading could be fetched. An explicit "Data unavailable" state card is shown.

### Error Handling Guarantees:
- **API Timeout**: Requests timeout safely after `WEATHER_API_TIMEOUT_SECONDS` without blocking server execution.
- **API Unavailable**: HTTP 5xx or connection losses are caught, logged, and surfaced gracefully.
- **Invalid API Key**: HTTP 401/403 errors are caught without leaking credentials.
- **Rate Limits**: HTTP 429 Too Many Requests errors trigger backoff warnings without interrupting local sensor monitoring.
- **Malformed & Missing Fields**: Handled safely with fallback defaults or clean domain exceptions (`WeatherApiMissingFieldError`).

---

## 🌊 Flood Risk Engine Connection

When live weather observations are ingested:
1. Observations (`temperature_c`, `humidity_pct`, `precipitation_mm`, `rain_rate_mm_h`, `wind_speed_kmh`, `weather_condition`, `weather_code`) are persisted to `weather_readings` with UTC timestamps.
2. The `FloodRiskEngine` evaluates location risk using real-time rainfall rate and 3-hour cumulative precipitation.
3. The resulting `FloodRiskAssessment` is tagged with `is_simulated=False` and references the live external weather source.
4. If the weather reports severe precipitation or thunderstorms, the `ThreatDetector` automatically evaluates emergency triggers and flags potential flash floods.

---

## 🚀 Running the Application

### 1. Backend Server
```powershell
# From project root
cd backend
venv\Scripts\activate
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
API Documentation will be available at: `http://localhost:8000/docs`

### 2. Frontend Dashboard
```powershell
# From project root
cd frontend
npm run dev
```
Dashboard will be available at: `http://localhost:5173`

### 3. Running Backend Tests (Mocked API Responses)
```powershell
cd backend
venv\Scripts\pytest
```

---

## 📚 Project Documentation Index

1. **[System Architecture Specification](file:///c:/Users/admin/Desktop/Urban%20Flood/ARCHITECTURE.md)** (`ARCHITECTURE.md`)
2. **[REST API Specification](file:///c:/Users/admin/Desktop/Urban%20Flood/API_SPEC.md)** (`API_SPEC.md`)
3. **[Database Schema & Models](file:///c:/Users/admin/Desktop/Urban%20Flood/DATABASE_SCHEMA.md)** (`DATABASE_SCHEMA.md`)
4. **[Implementation Plan & Deployment Guide](file:///c:/Users/admin/Desktop/Urban%20Flood/IMPLEMENTATION_PLAN.md)** (`IMPLEMENTATION_PLAN.md`)
