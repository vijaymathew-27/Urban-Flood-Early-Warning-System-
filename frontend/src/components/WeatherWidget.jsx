import React, { useState, useEffect, useCallback } from 'react';
import {
  CloudRain,
  Sun,
  Cloud,
  Wind,
  Droplets,
  CloudLightning,
  AlertTriangle,
  RefreshCw,
  Radio,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Calendar,
  Thermometer,
  Compass,
  Shield,
  Layers
} from 'lucide-react';
import { api } from '../services/api';

export default function WeatherWidget({
  selectedLocation,
  locations = [],
  onSelectLocation,
}) {
  const [weatherData, setWeatherData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Fetch weather data from GET /api/weather?lat=...&lon=...
  const fetchWeather = useCallback(async (isManualRefresh = false) => {
    if (!selectedLocation && locations.length === 0) return;

    const loc = selectedLocation || locations[0];
    if (!loc || loc.latitude === undefined || loc.longitude === undefined) return;

    try {
      if (isManualRefresh) {
        setIsRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const data = await api.getWeather(loc.latitude, loc.longitude, loc.id);
      setWeatherData(data);
    } catch (err) {
      console.error('Failed to fetch WeatherAPI data:', err);
      // Requirement: If WeatherAPI fails: "Weather data is temporarily unavailable."
      // Do not expose API errors or secrets.
      setError('Weather data is temporarily unavailable.');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [selectedLocation, locations]);

  useEffect(() => {
    fetchWeather(false);
  }, [fetchWeather]);

  const activeLoc = selectedLocation || locations[0] || {};
  const current = weatherData?.current;
  const forecast = weatherData?.forecast || [];
  const isMock = weatherData?.is_mock === true || weatherData?.status === 'DEMO DATA';
  const statusText = isMock ? 'DEMO DATA' : 'LIVE DATA';

  const getWeatherIcon = (condition, isLarge = false) => {
    const size = isLarge ? 28 : 22;
    const c = String(condition || '').toLowerCase();
    if (c.includes('thunder') || c.includes('storm')) {
      return <CloudLightning size={size} style={{ color: '#fef08a' }} />;
    }
    if (c.includes('rain') || c.includes('drizzle') || c.includes('shower')) {
      return <CloudRain size={size} style={{ color: '#38bdf8' }} />;
    }
    if (c.includes('clear') || c.includes('sunny')) {
      return <Sun size={size} style={{ color: '#facc15' }} />;
    }
    return <Cloud size={size} style={{ color: '#94a3b8' }} />;
  };

  const getStatusBadge = () => {
    if (isMock) {
      return (
        <span
          id="badge-weather-mock"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            background: 'rgba(234, 179, 8, 0.18)',
            border: '1px solid rgba(234, 179, 8, 0.5)',
            color: '#facc15',
            padding: '0.25rem 0.65rem',
            borderRadius: '9999px',
            fontSize: '0.74rem',
            fontWeight: '700',
            letterSpacing: '0.04em',
          }}
        >
          <AlertTriangle size={13} />
          DEMO DATA
        </span>
      );
    }

    return (
      <span
        id="badge-weather-live"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
          background: 'rgba(16, 185, 129, 0.18)',
          border: '1px solid rgba(16, 185, 129, 0.5)',
          color: '#34d399',
          padding: '0.25rem 0.65rem',
          borderRadius: '9999px',
          fontSize: '0.74rem',
          fontWeight: '700',
          letterSpacing: '0.04em',
        }}
      >
        <span
          style={{
            width: '7px',
            height: '7px',
            borderRadius: '50%',
            background: '#10b981',
            boxShadow: '0 0 6px #10b981',
          }}
        />
        LIVE DATA
      </span>
    );
  };

  const getRiskColor = (level) => {
    const l = String(level || '').toUpperCase();
    if (l.includes('VERY') || l.includes('CRITICAL')) return '#ef4444';
    if (l.includes('HIGH')) return '#f97316';
    if (l.includes('MODERATE')) return '#f59e0b';
    return '#10b981';
  };

  const getRiskBg = (level) => {
    const l = String(level || '').toUpperCase();
    if (l.includes('VERY') || l.includes('CRITICAL')) return 'rgba(239, 68, 68, 0.16)';
    if (l.includes('HIGH')) return 'rgba(249, 115, 22, 0.16)';
    if (l.includes('MODERATE')) return 'rgba(245, 158, 11, 0.16)';
    return 'rgba(16, 185, 129, 0.16)';
  };

  const estimatedRisk = weatherData?.estimated_flood_risk || {
    score: current?.rainfall > 15 ? 72 : current?.rainfall > 5 ? 45 : 12,
    level: current?.rainfall > 15 ? 'HIGH' : current?.rainfall > 5 ? 'MODERATE' : 'LOW',
    factors: current?.rainfall > 15 ? ['Heavy rainfall', 'High forecast precipitation'] : ['Minimal observed precipitation']
  };

  return (
    <div
      className="panel-container"
      style={{
        background: 'linear-gradient(145deg, rgba(15, 23, 42, 0.9) 0%, rgba(30, 41, 59, 0.75) 100%)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '10px',
        overflow: 'hidden',
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.3)',
      }}
    >
      {/* Top Header Row with Location Selector & Actions */}
      <div
        className="panel-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '0.85rem 1.25rem',
          borderBottom: '1px solid var(--border-subtle)',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Radio size={18} style={{ color: 'var(--color-primary-light)' }} />
            <span style={{ fontWeight: '700', fontSize: '0.95rem', color: '#fff', letterSpacing: '0.02em' }}>
              WeatherAPI Live Telemetry
            </span>
          </div>

          {/* Location Selector Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(15, 23, 42, 0.7)', padding: '0.2rem 0.5rem', borderRadius: '6px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <MapPin size={14} style={{ color: 'var(--color-primary-light)' }} />
            <select
              value={activeLoc.id || ''}
              onChange={(e) => {
                const target = locations.find((l) => l.id === Number(e.target.value));
                if (target && onSelectLocation) {
                  onSelectLocation(target);
                }
              }}
              style={{
                background: 'transparent',
                color: '#fff',
                border: 'none',
                fontSize: '0.8rem',
                fontWeight: '600',
                outline: 'none',
                cursor: 'pointer',
              }}
            >
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id} style={{ background: '#0f172a', color: '#fff' }}>
                  {loc.name} ({loc.latitude?.toFixed(2)}°, {loc.longitude?.toFixed(2)}°)
                </option>
              ))}
            </select>
          </div>

          {/* Status Badge */}
          {!loading && !error && getStatusBadge()}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Provider: <strong style={{ color: 'var(--text-secondary)' }}>WeatherAPI.com</strong>
          </span>

          {/* Refresh Button */}
          <button
            id="btn-refresh-weather"
            className="btn-secondary"
            onClick={() => fetchWeather(true)}
            disabled={loading || isRefreshing}
            title="Request fresh weather information from WeatherAPI"
            style={{
              fontSize: '0.76rem',
              padding: '0.35rem 0.75rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              borderRadius: '6px',
              fontWeight: '600',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              background: 'rgba(56, 189, 248, 0.08)',
              color: 'var(--color-primary-light)',
            }}
          >
            <RefreshCw size={13} className={loading || isRefreshing ? 'spin' : ''} />
            <span>{loading || isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      <div style={{ padding: '1.25rem' }}>
        {/* LOADING STATE */}
        {loading && (
          <div
            id="weather-loading-state"
            style={{
              padding: '2.5rem 1rem',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '1rem',
              color: 'var(--text-secondary)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <RefreshCw size={24} className="spin" style={{ color: 'var(--color-primary-light)' }} />
              <span style={{ fontSize: '1.05rem', fontWeight: '600', color: '#fff' }}>
                Loading weather data...
              </span>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Querying WeatherAPI telemetry for {activeLoc.name || 'selected coordinates'}...
            </div>
          </div>
        )}

        {/* ERROR STATE */}
        {!loading && error && (
          <div
            id="weather-error-state"
            style={{
              padding: '1.5rem',
              borderRadius: '8px',
              background: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1.25rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <AlertCircle size={32} style={{ color: '#f87171', flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: '700', color: '#fca5a5', fontSize: '0.98rem' }}>
                  Weather data is temporarily unavailable.
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                  The hydrological flood model remains operational using local station gauge sensors.
                </div>
              </div>
            </div>

            <button
              className="btn-secondary"
              onClick={() => fetchWeather(true)}
              style={{
                fontSize: '0.78rem',
                padding: '0.4rem 0.85rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
              }}
            >
              <RefreshCw size={13} />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* DATA LOADED VIEW */}
        {!loading && !error && current && (
          <div>
            {/* Stage 5: Dedicated Estimated Flood Risk Panel */}
            <div
              id="estimated-flood-risk-panel"
              style={{
                background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.85) 0%, rgba(15, 23, 42, 0.95) 100%)',
                border: `1px solid ${getRiskColor(estimatedRisk.level)}40`,
                borderLeft: `5px solid ${getRiskColor(estimatedRisk.level)}`,
                borderRadius: '8px',
                padding: '1.1rem 1.25rem',
                marginBottom: '1.25rem',
                boxShadow: '0 4px 18px rgba(0, 0, 0, 0.25)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '1rem',
                  marginBottom: '0.85rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div
                    style={{
                      background: getRiskBg(estimatedRisk.level),
                      color: getRiskColor(estimatedRisk.level),
                      padding: '0.65rem',
                      borderRadius: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Shield size={24} />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: '700', letterSpacing: '0.04em' }}>
                      Stage 5 Engine • Academic Prototype
                    </div>
                    <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#fff', letterSpacing: '0.01em' }}>
                      Estimated Flood Risk:{' '}
                      <span style={{ color: getRiskColor(estimatedRisk.level) }}>{estimatedRisk.level}</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      Calculated Value
                    </div>
                    <div
                      id="estimated-risk-score-display"
                      style={{
                        fontSize: '1.5rem',
                        fontWeight: '900',
                        color: getRiskColor(estimatedRisk.level),
                        fontFamily: 'var(--font-mono)',
                      }}
                    >
                      {estimatedRisk.score !== undefined && estimatedRisk.score !== null ? (
                        <span>Score: <strong style={{ color: '#fff' }}>{estimatedRisk.score}</strong> / 100</span>
                      ) : (
                        <span>Score: -- / 100</span>
                      )}
                    </div>
                  </div>

                  <span
                    className={`badge-risk ${estimatedRisk.level?.replace(/\s+/g, '_')}`}
                    style={{
                      fontSize: '0.85rem',
                      padding: '0.35rem 0.8rem',
                      borderRadius: '6px',
                      fontWeight: '800',
                    }}
                  >
                    {estimatedRisk.level}
                  </span>
                </div>
              </div>

              {/* Main Contributing Factors */}
              <div
                style={{
                  background: 'rgba(15, 23, 42, 0.6)',
                  borderRadius: '6px',
                  padding: '0.75rem 1rem',
                  border: '1px solid rgba(255, 255, 255, 0.05)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                    Main Contributing Factors:
                  </span>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    Formula: 50% Rain • 30% Forecast • 10% Condition • 10% Humidity
                  </span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {estimatedRisk.factors && estimatedRisk.factors.length > 0 ? (
                    estimatedRisk.factors.map((factor, idx) => (
                      <span
                        key={idx}
                        style={{
                          fontSize: '0.78rem',
                          fontWeight: '600',
                          padding: '0.25rem 0.65rem',
                          borderRadius: '4px',
                          background: 'rgba(56, 189, 248, 0.1)',
                          border: '1px solid rgba(56, 189, 248, 0.25)',
                          color: '#38bdf8',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                        }}
                      >
                        <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#38bdf8' }} />
                        {factor}
                      </span>
                    ))
                  ) : (
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      Evaluating meteorological factors...
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.6rem', fontSize: '0.71rem', color: 'var(--text-muted)', flexWrap: 'wrap', gap: '0.4rem' }}>
                <span>Notice: Academic prototype rule-based estimate. Does not produce probability claims (e.g. "72% probability").</span>
                <span style={{ fontStyle: 'italic' }}>Scale: 0–30 LOW • 31–60 MODERATE • 61–80 HIGH • 81–100 VERY HIGH</span>
              </div>
            </div>

            {/* Live Weather Observation Cards */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: '1rem',
                marginBottom: '1.25rem',
              }}
            >
              {/* 1. Temperature */}
              <div
                style={{
                  background: 'rgba(15, 23, 42, 0.65)',
                  padding: '1rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.85rem',
                }}
              >
                <div
                  style={{
                    color: '#fb923c',
                    padding: '0.5rem',
                    background: 'rgba(251, 146, 60, 0.12)',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Thermometer size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Temperature
                  </div>
                  <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#fff', marginTop: '0.1rem' }}>
                    {current.temperature !== null && current.temperature !== undefined
                      ? `${current.temperature} °C`
                      : 'N/A'}
                  </div>
                </div>
              </div>

              {/* 2. Rainfall */}
              <div
                style={{
                  background: 'rgba(15, 23, 42, 0.65)',
                  padding: '1rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.85rem',
                }}
              >
                <div
                  style={{
                    color: '#38bdf8',
                    padding: '0.5rem',
                    background: 'rgba(56, 189, 248, 0.12)',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <CloudRain size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Rainfall
                  </div>
                  <div style={{ fontSize: '1.25rem', fontWeight: '800', color: current.rainfall > 10 ? '#f87171' : '#fff', marginTop: '0.1rem' }}>
                    {current.rainfall !== undefined ? `${current.rainfall} mm` : '0 mm'}
                  </div>
                </div>
              </div>

              {/* 3. Humidity */}
              <div
                style={{
                  background: 'rgba(15, 23, 42, 0.65)',
                  padding: '1rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.85rem',
                }}
              >
                <div
                  style={{
                    color: '#60a5fa',
                    padding: '0.5rem',
                    background: 'rgba(96, 165, 250, 0.12)',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Droplets size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Humidity
                  </div>
                  <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#fff', marginTop: '0.1rem' }}>
                    {current.humidity !== null && current.humidity !== undefined
                      ? `${current.humidity}%`
                      : 'N/A'}
                  </div>
                </div>
              </div>

              {/* 4. Wind Speed */}
              <div
                style={{
                  background: 'rgba(15, 23, 42, 0.65)',
                  padding: '1rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.85rem',
                }}
              >
                <div
                  style={{
                    color: '#a78bfa',
                    padding: '0.5rem',
                    background: 'rgba(167, 139, 250, 0.12)',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Wind size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Wind Speed
                  </div>
                  <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#fff', marginTop: '0.1rem' }}>
                    {current.windSpeed !== null && current.windSpeed !== undefined
                      ? `${current.windSpeed} km/h`
                      : 'N/A'}
                  </div>
                </div>
              </div>

              {/* 5. Weather Condition */}
              <div
                style={{
                  background: 'rgba(15, 23, 42, 0.65)',
                  padding: '1rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.85rem',
                }}
              >
                <div
                  style={{
                    padding: '0.5rem',
                    background: 'rgba(56, 189, 248, 0.1)',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {getWeatherIcon(current.condition, true)}
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Weather Condition
                  </div>
                  <div style={{ fontSize: '1.1rem', fontWeight: '800', color: '#fff', marginTop: '0.1rem' }}>
                    {current.condition || 'Clear'}
                  </div>
                </div>
              </div>
            </div>

            {/* Forecast Section */}
            {forecast.length > 0 && (
              <div
                style={{
                  background: 'rgba(15, 23, 42, 0.5)',
                  border: '1px solid rgba(255, 255, 255, 0.05)',
                  borderRadius: '8px',
                  padding: '1rem',
                  marginTop: '0.75rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '0.85rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <Calendar size={15} style={{ color: 'var(--color-primary-light)' }} />
                    <span style={{ fontWeight: '700', fontSize: '0.84rem', color: '#fff' }}>
                      WeatherAPI Multi-Day Precipitation & Threat Forecast
                    </span>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Location: {weatherData.location?.name || activeLoc.name}
                  </span>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: '0.85rem',
                  }}
                >
                  {forecast.map((f, idx) => {
                    const isHighRain = f.rainfall > 10 || f.chanceOfRain > 70;
                    return (
                      <div
                        key={f.date || idx}
                        style={{
                          background: 'rgba(30, 41, 59, 0.6)',
                          border: isHighRain ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid rgba(255, 255, 255, 0.05)',
                          borderRadius: '6px',
                          padding: '0.85rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.5rem',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: '700', fontSize: '0.82rem', color: '#fff' }}>
                            {idx === 0 ? 'Today' : idx === 1 ? 'Tomorrow' : f.date}
                          </span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{f.date}</span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          {getWeatherIcon(f.condition)}
                          <div style={{ fontSize: '0.82rem', fontWeight: '600', color: '#cbd5e1' }}>
                            {f.condition}
                          </div>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                          <span>Temp: <strong style={{ color: '#fff' }}>{f.minTemp}° – {f.maxTemp}°C</strong></span>
                          <span>Rain: <strong style={{ color: isHighRain ? '#f87171' : '#38bdf8' }}>{f.rainfall} mm</strong></span>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          <span>Chance: <strong style={{ color: '#cbd5e1' }}>{f.chanceOfRain}%</strong></span>
                          <span>Wind: <strong style={{ color: '#cbd5e1' }}>{f.windSpeed} km/h</strong></span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Bottom Telemetry Sync Bar */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '1rem',
                paddingTop: '0.75rem',
                borderTop: '1px solid rgba(255, 255, 255, 0.05)',
                fontSize: '0.74rem',
                color: 'var(--text-muted)',
                flexWrap: 'wrap',
                gap: '0.5rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <CheckCircle2 size={13} style={{ color: '#34d399' }} />
                <span>
                  Observation coordinates: <strong>{weatherData.location?.lat}° N, {weatherData.location?.lon}° E</strong> • Feeds directly into Flood Risk Engine
                </span>
              </div>
              <div>
                Last Updated: <strong style={{ color: 'var(--text-secondary)' }}>{current.lastUpdated || 'Just now'}</strong>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
