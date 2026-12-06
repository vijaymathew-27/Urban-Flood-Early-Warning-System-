import React, { useState, useEffect } from 'react';
import MapComponent from './MapComponent';
import {
  MapPin,
  Shield,
  CloudRain,
  Droplets,
  Clock,
  RefreshCw,
  AlertTriangle,
  ExternalLink,
  ChevronRight,
  Sliders,
  CloudLightning,
  Compass,
  X,
  RotateCcw,
  AlertOctagon,
  Route,
  ScanSearch,
} from 'lucide-react';
import { api } from '../services/api';
import EvacuationRouteVisualizer from './EvacuationRouteVisualizer';

export default function RiskMapPage({
  locations = [],
  selectedLocation = null,
  onSelectLocation,
  onOpenStationDetail,
  onExplainRisk,
  onOpenSimulation,
  onSyncWeather,
  isSyncingWeather = false,
  lastUpdated = null,
  dashboardSummary = null,
  canSimulate = true,
}) {
  const [currentLoc, setCurrentLoc] = useState(selectedLocation || null);
  const [locWeather, setLocWeather] = useState(null);
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [isPanelCollapsed, setIsPanelCollapsed] = useState(false);
  const [showEvacRoute, setShowEvacRoute] = useState(false);
  const [evacData, setEvacData] = useState(null);
  const [loadingEvac, setLoadingEvac] = useState(false);

  // Sync with prop when selectedLocation changes externally
  useEffect(() => {
    setCurrentLoc(selectedLocation || null);
  }, [selectedLocation]);

  // Fetch emergency evacuation data when route preview drawer is open
  useEffect(() => {
    if (!showEvacRoute) return;
    let active = true;
    const lat = currentLoc?.latitude || 12.9716;
    const lon = currentLoc?.longitude || 77.5946;
    setLoadingEvac(true);
    api
      .getEmergencyIntelligence(lat, lon)
      .then((res) => {
        if (active) {
          setEvacData(res);
          setLoadingEvac(false);
        }
      })
      .catch(() => {
        if (active) setLoadingEvac(false);
      });
    return () => {
      active = false;
    };
  }, [showEvacRoute, currentLoc?.id, currentLoc?.latitude, currentLoc?.longitude]);

  // Fetch weather for the currently selected location
  useEffect(() => {
    let isMounted = true;
    if (!currentLoc) {
      setLocWeather(null);
      return;
    }

    const fetchWeather = async () => {
      try {
        setLoadingWeather(true);
        const data = await api.getWeather(currentLoc.latitude, currentLoc.longitude, currentLoc.id);
        if (isMounted) {
          setLocWeather(data);
        }
      } catch (err) {
        console.warn('Weather fetch in RiskMapPage:', err);
      } finally {
        if (isMounted) setLoadingWeather(false);
      }
    };

    fetchWeather();
    return () => {
      isMounted = false;
    };
  }, [currentLoc?.id, currentLoc?.latitude, currentLoc?.longitude]);

  const handleSelectLocation = (loc) => {
    setCurrentLoc(loc);
    if (onSelectLocation) {
      onSelectLocation(loc);
    }
  };

  const handleResetToCitywide = () => {
    handleSelectLocation(null);
  };

  const formatTime = (timeInput) => {
    if (!timeInput) {
      const now = new Date();
      return now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }
    try {
      const d = new Date(timeInput);
      if (isNaN(d.getTime())) return timeInput;
      return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    } catch {
      return '7:30 PM';
    }
  };

  const getRiskColor = (level) => {
    const l = String(level || '').toUpperCase();
    if (l.includes('VERY') || l.includes('CRITICAL')) return '#ef4444';
    if (l.includes('HIGH')) return '#f97316';
    if (l.includes('MODERATE')) return '#f59e0b';
    return '#10b981';
  };

  // Station specific metrics (when a station is selected)
  const stationRiskLevel = String(currentLoc?.current_risk_level || 'LOW').toUpperCase();
  const rawRiskScore =
    currentLoc?.current_risk_score !== null && currentLoc?.current_risk_score !== undefined
      ? Math.round(currentLoc.current_risk_score)
      : (locWeather?.estimated_flood_risk?.score || 0);
  const stationRiskScore = Number.isFinite(rawRiskScore) ? rawRiskScore : 0;

  const stationRiskColor = getRiskColor(stationRiskLevel);

  const stationRainfallVal =
    currentLoc?.current_rainfall_rate_mm_h !== null && currentLoc?.current_rainfall_rate_mm_h !== undefined
      ? Math.round(currentLoc.current_rainfall_rate_mm_h)
      : (locWeather?.current?.rainfall !== undefined ? Math.round(locWeather.current.rainfall) : 0);
  const stationRainfallDisplay = `${stationRainfallVal} mm`;

  const stationHumidityVal =
    locWeather?.current?.humidity !== undefined ? locWeather.current.humidity : 86;

  const stationUpdatedDisplay = formatTime(
    currentLoc?.weather_last_updated || locWeather?.current?.lastUpdated || lastUpdated
  );

  // Citywide overview metrics (when no station is selected)
  const cityRiskLevel = String(dashboardSummary?.overall_city_risk_level || 'LOW').toUpperCase();
  const cityRiskScore = dashboardSummary?.overall_city_risk_score !== undefined
    ? Math.round(dashboardSummary.overall_city_risk_score)
    : 18;
  const cityRiskColor = getRiskColor(cityRiskLevel);

  const peakRainfall = dashboardSummary?.max_current_rainfall_mm_h !== undefined
    ? `${dashboardSummary.max_current_rainfall_mm_h.toFixed(1)} mm/h`
    : '0.0 mm/h';

  const highestWaterLevel = dashboardSummary?.highest_water_level_cm !== undefined
    ? `${dashboardSummary.highest_water_level_cm.toFixed(1)} cm`
    : '0.0 cm';

  const activeThreatsCount = dashboardSummary?.active_threats_count || 0;

  return (
    <div className="risk-map-page-wrapper">
      {/* Top Quick Bar: Location Picker, View Reset, & Trigger Controls */}
      <div className="risk-map-top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Compass size={17} style={{ color: 'var(--color-primary-light)' }} />
            <span style={{ fontWeight: '700', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
              Bengaluru Flood Risk Visualization
            </span>
          </div>

          <div className="prototype-badge-pill" title="Research Prototype Rule-Based Risk Engine">
            <span className="prototype-pill-dot" />
            <span>Prototype Estimated Risk</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {/* Location Selector Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <label htmlFor="map-location-select" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Location:
            </label>
            <select
              id="map-location-select"
              className="map-location-select"
              value={currentLoc?.id || ''}
              onChange={(e) => {
                if (!e.target.value) {
                  handleResetToCitywide();
                } else {
                  const found = locations.find((l) => l.id === parseInt(e.target.value, 10));
                  if (found) handleSelectLocation(found);
                }
              }}
            >
              <option value="">-- All Stations (City Overview) --</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name} ({loc.current_risk_level || 'LOW'})
                </option>
              ))}
            </select>
          </div>

          {/* Quick Exit / Reset to Citywide View Button (shown whenever a location is selected) */}
          {currentLoc && (
            <button
              id="btn-map-exit-location"
              className="btn-secondary"
              onClick={handleResetToCitywide}
              title="Come out of this specific location and view all stations across Bengaluru"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.35rem 0.7rem',
                fontSize: '0.75rem',
                background: 'var(--risk-critical-bg)',
                borderColor: 'rgba(239, 68, 68, 0.45)',
                color: 'var(--risk-critical)',
              }}
            >
              <X size={13} />
              <span>Exit Location / View All</span>
            </button>
          )}

          {/* Sync Weather Button */}
          {onSyncWeather && (
            <button
              id="btn-map-sync-weather"
              className="btn-secondary"
              onClick={onSyncWeather}
              disabled={isSyncingWeather}
              title="Sync real-time weather telemetry"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.35rem 0.7rem',
                fontSize: '0.75rem',
              }}
            >
              <RefreshCw size={13} className={isSyncingWeather ? 'spin' : ''} style={{ color: '#38bdf8' }} />
              <span>{isSyncingWeather ? 'Updating...' : 'Sync Weather'}</span>
            </button>
          )}

          {/* Evacuation Route Drawer Toggle */}
          <button
            type="button"
            className={showEvacRoute ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setShowEvacRoute((p) => !p)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.35rem 0.7rem',
              fontSize: '0.75rem',
            }}
          >
            <Route size={13} />
            <span>{showEvacRoute ? 'Hide Evacuation Route' : 'Evacuation Route'}</span>
          </button>

          {/* Viva Scenarios Demonstration Trigger */}
          {canSimulate && onOpenSimulation && (
            <button
              id="btn-map-viva-scenarios"
              className="btn-primary"
              onClick={onOpenSimulation}
              title="Trigger viva cloudburst and storm scenarios"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.35rem 0.75rem',
                fontSize: '0.75rem',
                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
              }}
            >
              <CloudLightning size={13} style={{ color: '#fef08a' }} />
              <span>⚡ Viva Scenarios</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Map Canvas with Floating Info Panel */}
      <div className="risk-map-canvas-container">
        {/* Full Interactive Leaflet Map */}
        <MapComponent
          locations={locations}
          selectedLocation={currentLoc}
          onSelectLocation={handleSelectLocation}
          onDeselect={handleResetToCitywide}
          weatherData={locWeather}
          height="100%"
          showLegend={true}
          autoCenterOnSelect={true}
          scrollWheelZoom={true}
        />

        {/* Small Information Panel */}
        <aside
          className={`risk-map-info-panel ${isPanelCollapsed ? 'collapsed' : ''}`}
          id="risk-map-info-panel"
        >
          {/* Panel Header */}
          <div className="info-panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Shield size={16} style={{ color: currentLoc ? stationRiskColor : cityRiskColor }} />
              <span className="info-panel-title">
                {currentLoc ? 'Location Risk Telemetry' : 'Citywide Risk Overview'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              {currentLoc && (
                <button
                  id="btn-info-panel-exit"
                  className="info-panel-exit-btn"
                  onClick={handleResetToCitywide}
                  title="Deselect station and return to citywide view"
                >
                  <X size={12} />
                  <span>Deselect</span>
                </button>
              )}
              <button
                className="info-panel-toggle-btn"
                onClick={() => setIsPanelCollapsed(!isPanelCollapsed)}
                title={isPanelCollapsed ? 'Expand information panel' : 'Collapse panel'}
              >
                {isPanelCollapsed ? '+' : '−'}
              </button>
            </div>
          </div>

          {!isPanelCollapsed && (
            <div className="info-panel-body">
              {/* Prototype Label */}
              <div className="info-panel-disclaimer-tag">
                <span className="tag-dot" />
                <span>Prototype Estimated Risk</span>
              </div>

              {/* VIEW A: A SPECIFIC STATION IS SELECTED */}
              {currentLoc ? (
                <>
                  {/* 1. Current Location */}
                  <div className="info-panel-row">
                    <div className="info-panel-label">Current Location</div>
                    <div className="info-panel-location-name" id="info-panel-location-name">
                      {currentLoc.name}
                    </div>
                    <div className="info-panel-location-meta">
                      Zone: {currentLoc.zone_code || 'Central'} • Elev: {currentLoc.elevation_m || 920}m • Bengaluru
                    </div>
                  </div>

                  {/* 2. Risk Level & 3. Score */}
                  <div className="info-panel-risk-card" style={{ borderLeftColor: stationRiskColor }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <div className="info-panel-label" style={{ marginBottom: '2px' }}>
                          Estimated Flood Risk:
                        </div>
                        <div
                          className="info-panel-risk-level"
                          id="info-panel-risk-level"
                          style={{ color: stationRiskColor }}
                        >
                          {stationRiskLevel}
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div className="info-panel-label" style={{ marginBottom: '2px' }}>Score:</div>
                        <div className="info-panel-score" id="info-panel-risk-score">
                          <strong style={{ color: stationRiskColor }}>{stationRiskScore}</strong>
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}> / 100</span>
                        </div>
                      </div>
                    </div>

                    {/* Score Progress Bar */}
                    <div className="info-panel-progress-track">
                      <div
                        className="info-panel-progress-fill"
                        style={{
                          width: `${Math.min(100, Math.max(5, stationRiskScore))}%`,
                          backgroundColor: stationRiskColor,
                          boxShadow: `0 0 8px ${stationRiskColor}`,
                        }}
                      />
                    </div>
                  </div>

                  {/* 4. Rainfall & Humidity Grid */}
                  <div className="info-panel-metrics-grid">
                    <div className="info-panel-metric-box">
                      <div className="metric-box-header">
                        <CloudRain size={14} style={{ color: '#38bdf8' }} />
                        <span className="metric-box-title">Rainfall</span>
                      </div>
                      <div className="metric-box-value" id="info-panel-rainfall">
                        {stationRainfallDisplay}
                      </div>
                      <div className="metric-box-sub">Current rate</div>
                    </div>

                    <div className="info-panel-metric-box">
                      <div className="metric-box-header">
                        <Droplets size={14} style={{ color: '#60a5fa' }} />
                        <span className="metric-box-title">Humidity</span>
                      </div>
                      <div className="metric-box-value" id="info-panel-humidity">
                        {stationHumidityVal}%
                      </div>
                      <div className="metric-box-sub">Relative</div>
                    </div>
                  </div>

                  {/* Weather Summary */}
                  <div className="info-panel-weather-summary">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Weather Observation:</span>
                      <span style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
                        {locWeather?.current?.condition || currentLoc?.current_weather_condition || 'Light rain'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.2rem', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      <span>Temp: <strong style={{ color: 'var(--text-primary)' }}>{locWeather?.current?.temperature || currentLoc?.current_temperature_c || 24.0}°C</strong></span>
                      <span>Wind: <strong style={{ color: 'var(--text-primary)' }}>{locWeather?.current?.windSpeed || 15.0} km/h</strong></span>
                    </div>
                  </div>

                  {/* 5. Last Updated */}
                  <div className="info-panel-updated-row">
                    <Clock size={12} style={{ color: 'var(--text-muted)' }} />
                    <span>
                      Last updated: <strong id="info-panel-updated" style={{ color: 'var(--text-secondary)' }}>{stationUpdatedDisplay}</strong>
                    </span>
                  </div>

                  {/* Action Buttons */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.2rem' }}>
                    {onExplainRisk && (
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => onExplainRisk(currentLoc)}
                        style={{
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.75rem',
                          width: '100%',
                          justifyContent: 'center',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                        }}
                      >
                        <ScanSearch size={13} />
                        <span>Run Risk Fingerprint AI</span>
                      </button>
                    )}

                    {onOpenStationDetail && (
                      <button
                        id="btn-info-panel-inspect"
                        className="info-panel-action-btn"
                        onClick={() => onOpenStationDetail(currentLoc)}
                      >
                        <span>Station Details & Choke Point Thresholds</span>
                        <ChevronRight size={13} />
                      </button>
                    )}

                    <button
                      id="btn-info-panel-return-city"
                      className="btn-secondary"
                      onClick={handleResetToCitywide}
                      style={{
                        padding: '0.4rem 0.6rem',
                        fontSize: '0.74rem',
                        width: '100%',
                        justifyContent: 'center',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                      }}
                    >
                      <RotateCcw size={12} />
                      <span>Come Out of Location (Reset View)</span>
                    </button>
                  </div>
                </>
              ) : (
                /* VIEW B: CITYWIDE OVERVIEW (NO SINGLE STATION SELECTED) */
                <>
                  <div className="info-panel-row">
                    <div className="info-panel-label">Basin Overview</div>
                    <div className="info-panel-location-name">Bengaluru Urban Basin</div>
                    <div className="info-panel-location-meta">
                      {locations.length} Monitored Drainage Stations • Citywide Telemetry
                    </div>
                  </div>

                  {/* Citywide Risk Card */}
                  <div className="info-panel-risk-card" style={{ borderLeftColor: cityRiskColor }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <div className="info-panel-label" style={{ marginBottom: '2px' }}>
                          Overall City Risk:
                        </div>
                        <div className="info-panel-risk-level" style={{ color: cityRiskColor }}>
                          {cityRiskLevel}
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div className="info-panel-label" style={{ marginBottom: '2px' }}>Score:</div>
                        <div className="info-panel-score">
                          <strong style={{ color: cityRiskColor }}>{cityRiskScore}</strong>
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}> / 100</span>
                        </div>
                      </div>
                    </div>

                    <div className="info-panel-progress-track">
                      <div
                        className="info-panel-progress-fill"
                        style={{
                          width: `${Math.min(100, Math.max(5, cityRiskScore))}%`,
                          backgroundColor: cityRiskColor,
                          boxShadow: `0 0 8px ${cityRiskColor}`,
                        }}
                      />
                    </div>
                  </div>

                  {/* City Peak Metrics */}
                  <div className="info-panel-metrics-grid">
                    <div className="info-panel-metric-box">
                      <div className="metric-box-header">
                        <CloudRain size={14} style={{ color: '#38bdf8' }} />
                        <span className="metric-box-title">Peak Rainfall</span>
                      </div>
                      <div className="metric-box-value" style={{ fontSize: '1rem' }}>
                        {peakRainfall}
                      </div>
                      <div className="metric-box-sub">Across all gauges</div>
                    </div>

                    <div className="info-panel-metric-box">
                      <div className="metric-box-header">
                        <Droplets size={14} style={{ color: '#60a5fa' }} />
                        <span className="metric-box-title">Max Water Level</span>
                      </div>
                      <div className="metric-box-value" style={{ fontSize: '1rem' }}>
                        {highestWaterLevel}
                      </div>
                      <div className="metric-box-sub">Peak choke point</div>
                    </div>
                  </div>

                  {/* Active Automatic Threats */}
                  <div
                    style={{
                      background: 'var(--glass-bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      padding: '0.55rem 0.75rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.74rem' }}>
                      <AlertOctagon size={14} style={{ color: activeThreatsCount > 0 ? 'var(--risk-critical)' : 'var(--risk-low)' }} />
                      <span style={{ color: 'var(--text-secondary)' }}>Active Critical Threats:</span>
                    </div>
                    <span
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: '700',
                        color: activeThreatsCount > 0 ? 'var(--risk-critical)' : 'var(--risk-low)',
                      }}
                    >
                      {activeThreatsCount} Flagged
                    </span>
                  </div>

                  {/* Instructional guide */}
                  <div
                    style={{
                      background: 'var(--accent-soft)',
                      border: '1px solid var(--glass-accent-border)',
                      padding: '0.55rem 0.7rem',
                      borderRadius: '6px',
                      fontSize: '0.72rem',
                      color: 'var(--accent-text)',
                      lineHeight: '1.4',
                    }}
                  >
                    💡 <strong>Tip:</strong> Click any station marker on the map or select from the dropdown above to inspect localized choke point telemetry. Click empty map space or "Reset View" at any time to return here.
                  </div>
                </>
              )}

              {/* Academic Disclaimer */}
              <div className="info-panel-notice">
                Notice: Prototype Estimated Risk model. Does not imply officially declared municipal flood zones.
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Collapsible Smart Evacuation Route Drawer */}
      {showEvacRoute && (
        <div className="fade-slide-enter" style={{ marginTop: '14px' }}>
          {loadingEvac && !evacData ? (
            <div className="glass-panel" style={{ padding: '20px', textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Computing elevated evacuation corridor for {currentLoc?.name || 'Bengaluru City Center'}...
            </div>
          ) : (
            <EvacuationRouteVisualizer
              selectedLocation={currentLoc}
              locations={locations}
              emergencyData={evacData}
              height="310px"
            />
          )}
        </div>
      )}
    </div>
  );
}
