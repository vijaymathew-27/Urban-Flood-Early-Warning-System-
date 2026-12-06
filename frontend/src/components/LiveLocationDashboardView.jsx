import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Navigation,
  MapPin,
  Crosshair,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  Save,
  Trash2,
  GitCompare,
  Activity,
  Radio,
  ShieldAlert,
  Info,
  ScanSearch,
} from 'lucide-react';
import { api } from '../services/api';
import GoogleFloodMapPanel, { getRiskSemanticColor } from './GoogleFloodMapPanel';
import RiskFingerprintModal from './RiskFingerprintModal';

export default function LiveLocationDashboardView({
  onSelectStation,
  onNavigateToTwin,
  onRunFingerprint,
  initialTab = 'current',
}) {
  // 1. Live GPS detection state
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState(null);
  const [gpsData, setGpsData] = useState(null); // { latitude, longitude, accuracy, altitude, timestamp }
  const [currentGpsAssessment, setCurrentGpsAssessment] = useState(null);
  const [isContinuousTracking, setIsContinuousTracking] = useState(false);
  const watchIdRef = useRef(null);

  // 2. Marked / Searched Location State ("MARK & ASSESS LOCATION")
  const [isMarkModeActive, setIsMarkModeActive] = useState(false);
  const [markedPoint, setMarkedPoint] = useState(null); // { latitude, longitude, address }
  const [markedAssessment, setMarkedAssessment] = useState(null);
  const [markedLoading, setMarkedLoading] = useState(false);
  const [markedCustomName, setMarkedCustomName] = useState('');

  // 3. Saved Monitored Locations & Panel Tabs
  const [savedLocations, setSavedLocations] = useState([]);
  const [activeTab, setActiveTab] = useState(initialTab); // 'current' | 'marked' | 'compare' | 'saved'
  const [saveSuccessMsg, setSaveSuccessMsg] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [localFingerprintAssessment, setLocalFingerprintAssessment] = useState(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // 4. Comparison State
  const [compareTargetLocation, setCompareTargetLocation] = useState(null);

  // 5. Google Map Layers & Camera Control
  const [searchRadiusMeters, setSearchRadiusMeters] = useState(2000);
  const [showNearbyHotspots, setShowNearbyHotspots] = useState(true);
  const [showWaterBodies, setShowWaterBodies] = useState(true);
  const [showFloodReports, setShowFloodReports] = useState(true);
  const [showCoordinatesOverlay, setShowCoordinatesOverlay] = useState(true);
  const [cameraTarget, setCameraTarget] = useState({ lat: 12.9716, lng: 77.5946, zoom: 13 });
  const [cameraSeq, setCameraSeq] = useState(0);

  const focusMapCamera = useCallback((lat, lng, zoom = 15) => {
    setCameraTarget({ lat, lng, zoom });
    setCameraSeq((prev) => prev + 1);
  }, []);

  const loadSavedLocations = useCallback(async () => {
    try {
      const locs = await api.getUserMonitoredLocations();
      setSavedLocations(locs || []);
    } catch (err) {
      console.warn('Failed to fetch user saved locations:', err);
    }
  }, []);

  useEffect(() => {
    loadSavedLocations();
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [loadSavedLocations]);

  // High-accuracy GPS detection
  const detectPreciseLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }

    setGpsLoading(true);
    setGpsError(null);
    setActionError(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude, accuracy, altitude } = pos.coords;
        const acc = accuracy ? Math.round(accuracy) : null;
        const alt = altitude !== null && altitude !== undefined ? Math.round(altitude) : null;
        const ts = new Date(pos.timestamp || Date.now()).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        setGpsData({
          latitude,
          longitude,
          accuracy: acc,
          altitude: alt,
          timestamp: ts,
        });
        focusMapCamera(latitude, longitude, 15);

        try {
          const analysis = await api.getLiveGpsAnalysis(latitude, longitude, acc, 'live_gps');
          setCurrentGpsAssessment(analysis);
          setActiveTab('current');
          if (onSelectStation) {
            onSelectStation({
              id: 'gps_live',
              name: analysis?.address?.city || 'My Current Location',
              latitude,
              longitude,
              elevation_m: analysis?.elevation_meters,
            });
          }
        } catch (err) {
          console.error('Error during GPS flood assessment:', err);
          setGpsError(
            `Failed to analyze flood risk for your coordinates: ${err.message || 'API error'}`
          );
        } finally {
          setGpsLoading(false);
        }
      },
      (err) => {
        setGpsLoading(false);
        let msg = 'Failed to obtain device GPS location.';
        if (err.code === 1) {
          msg =
            'Location permission denied. Allow browser location access or click "MARK & ASSESS LOCATION" to select any point on Google Maps.';
        } else if (err.code === 2) {
          msg = 'Location position unavailable. Ensure GPS/Wi-Fi location services are active.';
        } else if (err.code === 3) {
          msg = 'Location request timed out. Try refreshing or manually pinning a point on the map.';
        }
        setGpsError(msg);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }, [focusMapCamera, onSelectStation]);

  // Continuous live watch toggle
  const toggleContinuousTracking = () => {
    if (isContinuousTracking) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsContinuousTracking(false);
      return;
    }

    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }

    setGpsError(null);
    setIsContinuousTracking(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const { latitude, longitude, accuracy, altitude } = pos.coords;
        const acc = accuracy ? Math.round(accuracy) : null;
        setGpsData({
          latitude,
          longitude,
          accuracy: acc,
          altitude: altitude !== null && altitude !== undefined ? Math.round(altitude) : null,
          timestamp: new Date().toLocaleTimeString(),
        });
        focusMapCamera(latitude, longitude, 15);
        try {
          const analysis = await api.getLiveGpsAnalysis(latitude, longitude, acc, 'live_gps');
          setCurrentGpsAssessment(analysis);
        } catch (err) {
          console.warn('Watch position analysis error:', err);
        }
      },
      (err) => {
        console.warn('Watch position error:', err);
        setGpsError(err.message || 'Continuous GPS tracking interrupted.');
        setIsContinuousTracking(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  };

  // Click anywhere on Google Map to mark & assess (triggerSms: false on backend)
  const handleMapSelectPoint = useCallback(
    async (lat, lon) => {
      setMarkedLoading(true);
      setMarkedAssessment(null);
      setActionError(null);
      setIsMarkModeActive(false);

      setMarkedPoint({
        latitude: lat,
        longitude: lon,
        address: { display_name: `Resolving address (${lat.toFixed(5)}, ${lon.toFixed(5)})...` },
      });
      setActiveTab('marked');
      focusMapCamera(lat, lon, 15);

      try {
        const analysis = await api.assessLocation({
          latitude: lat,
          longitude: lon,
          source: 'map_selection',
        });
        setMarkedPoint({
          latitude: lat,
          longitude: lon,
          address: analysis?.address || {
            display_name: `Point (${lat.toFixed(5)}, ${lon.toFixed(5)})`,
          },
        });
        const addr = analysis?.address;
        const autoName = addr?.city
          ? `${addr.street || addr.locality || 'Selected Sector'}, ${addr.city}`
          : `Point ${lat.toFixed(4)}, ${lon.toFixed(4)}`;
        setMarkedCustomName(autoName);
        setMarkedAssessment(analysis);
      } catch (err) {
        setActionError(`Failed to assess selected point: ${err.message || 'Backend error'}`);
      } finally {
        setMarkedLoading(false);
      }
    },
    [focusMapCamera]
  );

  // Select location from Google Places search bar
  const handleSelectSearchLocation = useCallback(
    async (loc) => {
      if (!loc || loc.latitude === undefined || loc.longitude === undefined) return;
      setMarkedLoading(true);
      setMarkedAssessment(null);
      setActionError(null);
      setIsMarkModeActive(false);

      const displayName = loc.name || loc.address || `Location (${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)})`;
      setMarkedPoint({
        latitude: loc.latitude,
        longitude: loc.longitude,
        address: { display_name: loc.address || displayName },
      });
      setMarkedCustomName(displayName);
      setActiveTab('marked');
      focusMapCamera(loc.latitude, loc.longitude, 15);

      try {
        const analysis = await api.assessLocation({
          latitude: loc.latitude,
          longitude: loc.longitude,
          name: displayName,
          source: 'map_search',
        });
        setMarkedPoint({
          latitude: loc.latitude,
          longitude: loc.longitude,
          address: analysis?.address || { display_name: loc.address || displayName },
        });
        setMarkedAssessment(analysis);
        if (onSelectStation) {
          onSelectStation({
            id: `search_${loc.latitude.toFixed(3)}_${loc.longitude.toFixed(3)}`,
            name: displayName,
            latitude: loc.latitude,
            longitude: loc.longitude,
            elevation_m: analysis?.elevation_meters,
          });
        }
      } catch (err) {
        setActionError(`Search location assessment failed: ${err.message || 'API error'}`);
      } finally {
        setMarkedLoading(false);
      }
    },
    [focusMapCamera, onSelectStation]
  );

  // Explicit reassessment of marked point
  const handleAssessMarkedLocation = async () => {
    if (!markedPoint) return;
    setMarkedLoading(true);
    setActionError(null);
    try {
      const analysis = await api.assessLocation({
        latitude: markedPoint.latitude,
        longitude: markedPoint.longitude,
        name: markedCustomName,
        source: 'map_selection',
      });
      setMarkedAssessment(analysis);
      setActiveTab('marked');
    } catch (err) {
      setActionError(`Reassessment failed: ${err.message}`);
    } finally {
      setMarkedLoading(false);
    }
  };

  // Save current GPS or marked location to Monitored Locations
  const handleSaveLocation = async (isGps = false) => {
    const targetData = isGps ? currentGpsAssessment : markedAssessment;
    const targetCoords = isGps ? gpsData : markedPoint;
    if (!targetData || !targetCoords) return;

    setActionError(null);
    try {
      const defaultName = isGps
        ? targetData.address?.city
          ? `GPS • ${targetData.address.city}`
          : 'My GPS Spot'
        : markedCustomName || 'Marked Spot';

      const payload = {
        name: defaultName,
        latitude: targetCoords.latitude,
        longitude: targetCoords.longitude,
        elevation_m: targetData.elevation_meters ?? 0,
        risk_score: targetData.estimated_flood_risk?.score ?? 15.0,
        risk_level: targetData.estimated_flood_risk?.level || 'LOW',
        is_favorite: true,
        address: targetData.address?.display_name || '',
        accuracy_m: isGps ? targetCoords.accuracy : null,
        is_gps_origin: isGps,
        notes: `Assessed on ${new Date().toLocaleDateString()}`,
      };

      await api.addUserMonitoredLocation(payload);
      setSaveSuccessMsg(`Saved "${payload.name}" to your monitored locations.`);
      window.setTimeout(() => setSaveSuccessMsg(null), 4500);
      loadSavedLocations();
    } catch (err) {
      setActionError(`Save failed: ${err.message}`);
    }
  };

  const handleDeleteSavedLocation = async (id, e) => {
    e.stopPropagation();
    setActionError(null);
    try {
      await api.deleteUserMonitoredLocation(id);
      loadSavedLocations();
    } catch (err) {
      setActionError(`Delete failed: ${err.message}`);
    }
  };

  const renderRiskAssessmentCard = (assessment, label) => {
    const score = assessment?.estimated_flood_risk?.score ?? 0;
    const level = assessment?.estimated_flood_risk?.level || 'LOW';
    const color = getRiskSemanticColor(level);
    const completeness = assessment?.data_completeness;
    const actions = assessment?.precautionary_actions || [];

    return (
      <>
        {completeness?.is_partial && (
          <div
            style={{
              background: 'rgba(234, 179, 8, 0.14)',
              border: '1px solid rgba(234, 179, 8, 0.5)',
              borderRadius: '10px',
              padding: '10px 12px',
              fontSize: '0.74rem',
              color: 'var(--text-primary)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
            }}
          >
            <Info size={15} style={{ color: '#eab308', flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong>Partial Real-Time Telemetry:</strong>{' '}
              {!completeness.has_live_weather && 'Live rainfall feed temporarily unavailable. '}
              {!completeness.has_elevation && 'Elevation DEM feed unavailable. '}
              {!completeness.has_nearest_station && 'No city gauge station within close proximity; score relies on local terrain & weather.'}
            </div>
          </div>
        )}

        <div
          className="glass-card"
          style={{
            borderColor: color,
            borderWidth: '1px',
            padding: '16px',
            boxShadow: `0 0 22px ${color}22`,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <div style={{ fontSize: '0.73rem', fontWeight: '800', color: 'var(--text-muted)' }}>
              {label}
            </div>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: '900',
                color,
                background: `${color}1c`,
                padding: '3px 9px',
                borderRadius: '6px',
                border: `1px solid ${color}`,
              }}
            >
              {level}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '10px' }}>
            <span style={{ fontSize: '2.35rem', fontWeight: '900', color }}>{score}</span>
            <span style={{ fontSize: '1.05rem', color: 'var(--text-muted)', fontWeight: '700' }}>/ 100</span>
          </div>

          <div
            style={{
              width: '100%',
              height: '8px',
              background: 'var(--border-subtle)',
              borderRadius: '4px',
              overflow: 'hidden',
              marginBottom: '12px',
            }}
          >
            <div
              style={{
                width: `${score}%`,
                height: '100%',
                background: color,
                transition: 'width 0.5s ease',
              }}
            />
          </div>

          <div
            style={{
              fontSize: '0.78rem',
              color: 'var(--text-secondary)',
              lineHeight: '1.45',
              background: 'var(--glass-bg-subtle)',
              padding: '10px 12px',
              borderRadius: '8px',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <strong style={{ color: 'var(--text-primary)' }}>Assessment:</strong>{' '}
            {assessment?.estimated_flood_risk?.explanation}
          </div>

          <button
            type="button"
            onClick={() => {
              if (onRunFingerprint) {
                onRunFingerprint({ assessment });
              } else {
                setLocalFingerprintAssessment(assessment);
              }
            }}
            className="glass-btn-primary"
            style={{
              width: '100%',
              marginTop: '10px',
              padding: '8px 12px',
              fontSize: '0.76rem',
            }}
          >
            <ScanSearch size={14} /> Run Risk Fingerprint AI & Explainable Breakdown
          </button>
        </div>

        <div className="glass-card" style={{ padding: '14px 16px' }}>
          <div
            style={{
              fontSize: '0.75rem',
              fontWeight: '800',
              color: 'var(--text-primary)',
              marginBottom: '10px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Activity size={14} style={{ color: 'var(--accent-text)' }} /> Key Contributing Factors
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
            {assessment?.estimated_flood_risk?.contributing_factors?.map((f, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  fontSize: '0.74rem',
                  color: 'var(--text-secondary)',
                }}
              >
                <span style={{ color: 'var(--accent-text)', fontWeight: '800' }}>•</span>
                <span>{f}</span>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: '12px',
              paddingTop: '10px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
              gap: '8px',
              fontSize: '0.72rem',
            }}
          >
            <div>
              <div style={{ color: 'var(--text-muted)' }}>Rain Intensity</div>
              <div style={{ fontWeight: '800', color: 'var(--text-primary)' }}>
                {assessment?.weather?.rain_mm ?? 0} mm/h
              </div>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)' }}>3-Hr Accum</div>
              <div style={{ fontWeight: '800', color: 'var(--text-primary)' }}>
                {assessment?.accumulated_3h_mm ?? 0} mm
              </div>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)' }}>Condition</div>
              <div style={{ fontWeight: '800', color: 'var(--text-primary)' }}>
                {assessment?.weather?.condition || 'N/A'}
              </div>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)' }}>Elevation</div>
              <div style={{ fontWeight: '800', color: 'var(--text-primary)' }}>
                {assessment?.elevation_meters !== null && assessment?.elevation_meters !== undefined
                  ? `${assessment.elevation_meters} m`
                  : 'N/A'}
              </div>
            </div>
          </div>
        </div>

        {actions.length > 0 && (
          <div className="glass-card" style={{ padding: '14px 16px' }}>
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: '800',
                color: color,
                marginBottom: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <ShieldAlert size={14} /> Precautionary Guidance
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {actions.map((step, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: '0.73rem',
                    color: 'var(--text-secondary)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '7px',
                  }}
                >
                  <span style={{ color, fontWeight: '800' }}>{i + 1}.</span>
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {assessment?.nearest_station_telemetry?.name && (
          <div className="glass-card" style={{ padding: '12px 14px' }}>
            <div style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--accent-text)', marginBottom: '4px' }}>
              Nearest Sensor Station: {assessment.nearest_station_telemetry.name} (~
              {assessment.nearest_station_telemetry.distance_km} km)
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              Canal Water Level:{' '}
              <strong style={{ color: 'var(--text-primary)' }}>
                {assessment.nearest_station_telemetry.water_level_cm !== null
                  ? `${assessment.nearest_station_telemetry.water_level_cm} cm`
                  : 'Unavailable'}
              </strong>{' '}
              (Danger: {assessment.nearest_station_telemetry.danger_water_level_cm} cm) • Surge:{' '}
              {assessment.nearest_station_telemetry.rate_of_rise_cm_h} cm/h
            </div>
          </div>
        )}
      </>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minHeight: 'calc(100vh - 120px)' }}>
      {/* Section Header & Primary GPS/Mark Actions */}
      <div
        className="glass-panel"
        style={{
          padding: '16px 20px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'var(--accent-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-contrast)',
              boxShadow: '0 0 18px var(--accent-glow)',
            }}
          >
            <Navigation size={22} />
          </div>
          <div>
            <div
              style={{
                fontSize: '1.12rem',
                fontWeight: '900',
                color: 'var(--text-primary)',
                letterSpacing: '0.03em',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              LIVE LOCATION FLOOD RISK ANALYSIS
              <span
                style={{
                  fontSize: '0.66rem',
                  background: 'var(--accent-soft)',
                  border: '1px solid var(--accent-primary)',
                  color: 'var(--accent-text)',
                  padding: '2px 8px',
                  borderRadius: '10px',
                }}
              >
                GOOGLE MAPS + STREET VIEW
              </span>
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
              Interactive Google Maps with Normal, Satellite & Street View layers, live browser geolocation, global search & point assessment.
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={detectPreciseLocation}
            disabled={gpsLoading}
            className="glass-btn-primary"
            style={{ padding: '10px 16px', fontSize: '0.82rem' }}
          >
            <Crosshair size={16} />
            {gpsLoading ? 'ACQUIRING GPS...' : 'DETECT MY CURRENT LOCATION'}
          </button>

          <button
            type="button"
            onClick={() => setIsMarkModeActive((prev) => !prev)}
            style={{
              background: isMarkModeActive ? '#f59e0b' : 'var(--glass-bg-subtle)',
              color: isMarkModeActive ? '#060b13' : '#f59e0b',
              border: '1px solid #f59e0b',
              borderRadius: '10px',
              padding: '10px 14px',
              fontSize: '0.8rem',
              fontWeight: '800',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              boxShadow: isMarkModeActive ? '0 0 16px rgba(245, 158, 11, 0.4)' : 'none',
            }}
          >
            <MapPin size={15} />
            {isMarkModeActive ? 'CLICK MAP TO MARK PIN' : 'MARK LOCATION FOR ASSESSMENT'}
          </button>

          <button
            type="button"
            onClick={toggleContinuousTracking}
            className="glass-btn-secondary"
            style={{
              borderColor: isContinuousTracking ? '#22c55e' : 'var(--border-subtle)',
              color: isContinuousTracking ? '#22c55e' : 'var(--text-secondary)',
              background: isContinuousTracking ? 'rgba(34, 197, 94, 0.14)' : 'var(--glass-bg-subtle)',
              padding: '10px 13px',
              fontSize: '0.76rem',
            }}
          >
            <Radio size={14} />
            {isContinuousTracking ? 'Live Tracking: ON' : 'Live Tracking: OFF'}
          </button>
        </div>
      </div>

      {/* Status & Guidance Banners */}
      {gpsError && (
        <div
          style={{
            background: 'rgba(239, 68, 68, 0.14)',
            border: '1px solid #ef4444',
            borderRadius: '10px',
            padding: '11px 16px',
            fontSize: '0.8rem',
            color: 'var(--risk-critical)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={17} />
            <span>{gpsError}</span>
          </div>
          <button
            type="button"
            onClick={() => setIsMarkModeActive(true)}
            style={{
              background: '#ef4444',
              color: '#ffffff',
              padding: '5px 10px',
              borderRadius: '6px',
              fontSize: '0.72rem',
              fontWeight: '700',
            }}
          >
            Pin Location Manually
          </button>
        </div>
      )}

      {actionError && (
        <div
          style={{
            background: 'rgba(239, 68, 68, 0.14)',
            border: '1px solid #ef4444',
            borderRadius: '10px',
            padding: '10px 16px',
            fontSize: '0.78rem',
            color: 'var(--risk-critical)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            style={{ color: 'var(--risk-critical)', fontWeight: '700', fontSize: '0.74rem' }}
          >
            Dismiss
          </button>
        </div>
      )}

      {gpsData?.accuracy > 100 && (
        <div
          style={{
            background: 'rgba(234, 179, 8, 0.14)',
            border: '1px solid rgba(234, 179, 8, 0.45)',
            borderRadius: '10px',
            padding: '9px 14px',
            fontSize: '0.76rem',
            color: 'var(--text-primary)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <AlertTriangle size={15} style={{ color: '#eab308', flexShrink: 0 }} />
          <span>
            Low browser GPS precision detected (±{gpsData.accuracy}m). You can refine your exact street using Google Maps Search or "MARK LOCATION FOR ASSESSMENT".
          </span>
        </div>
      )}

      {saveSuccessMsg && (
        <div
          style={{
            background: 'rgba(34, 197, 94, 0.14)',
            border: '1px solid #22c55e',
            borderRadius: '10px',
            padding: '10px 16px',
            fontSize: '0.8rem',
            color: 'var(--risk-low)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <CheckCircle size={16} />
          <span>{saveSuccessMsg}</span>
        </div>
      )}

      {/* Main Split Workspace: Left Google Maps Viewport + Right Assessment Details */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '20px',
          flex: 1,
        }}
      >
        {/* LEFT PANEL: Google Maps Interface */}
        <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', minHeight: '610px' }}>
          <GoogleFloodMapPanel
            gpsData={gpsData}
            currentGpsAssessment={currentGpsAssessment}
            markedPoint={markedPoint}
            markedAssessment={markedAssessment}
            markedCustomName={markedCustomName}
            savedLocations={savedLocations}
            isMarkModeActive={isMarkModeActive}
            onToggleMarkMode={() => setIsMarkModeActive((p) => !p)}
            onMapSelectPoint={handleMapSelectPoint}
            onSelectSearchLocation={handleSelectSearchLocation}
            onDetectLocation={detectPreciseLocation}
            onRefreshActive={() => {
              if (activeTab === 'marked' && markedPoint) {
                handleAssessMarkedLocation();
              } else {
                detectPreciseLocation();
              }
            }}
            searchRadiusMeters={searchRadiusMeters}
            onChangeSearchRadius={setSearchRadiusMeters}
            showNearbyHotspots={showNearbyHotspots}
            onToggleNearbyHotspots={setShowNearbyHotspots}
            showWaterBodies={showWaterBodies}
            onToggleWaterBodies={setShowWaterBodies}
            showFloodReports={showFloodReports}
            onToggleFloodReports={setShowFloodReports}
            showCoordinatesOverlay={showCoordinatesOverlay}
            onToggleCoordinatesOverlay={() => setShowCoordinatesOverlay((p) => !p)}
            onNavigateToTwin={onNavigateToTwin}
            cameraTarget={cameraTarget}
            cameraSeq={cameraSeq}
            onSwitchInfoTab={(tab) => setActiveTab(tab)}
          />
        </div>

        {/* RIGHT PANEL: Real-Time Flood Risk Assessment & Details */}
        <div
          className="glass-panel"
          style={{
            padding: '18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            overflowY: 'auto',
          }}
        >
          {/* Tabs */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '6px',
              paddingBottom: '10px',
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            {[
              { id: 'current', label: 'Current GPS', icon: Navigation },
              { id: 'marked', label: 'Marked / Searched', icon: MapPin },
              { id: 'compare', label: 'Compare', icon: GitCompare },
              { id: 'saved', label: `Saved (${savedLocations.length})`, icon: Save },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    background: active ? 'var(--accent-soft)' : 'transparent',
                    border: active ? '1px solid var(--accent-primary)' : '1px solid transparent',
                    color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                    borderRadius: '8px',
                    padding: '6px 11px',
                    fontSize: '0.76rem',
                    fontWeight: '700',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Icon size={13} />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: CURRENT GPS */}
          {activeTab === 'current' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {!currentGpsAssessment && !gpsLoading && (
                <div
                  className="glass-card"
                  style={{
                    padding: '28px 18px',
                    textAlign: 'center',
                    borderStyle: 'dashed',
                    borderColor: 'var(--border-highlight)',
                  }}
                >
                  <Navigation size={34} style={{ color: 'var(--accent-text)', margin: '0 auto 10px auto' }} />
                  <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '6px' }}>
                    NO CURRENT GPS LOCATION DETECTED
                  </div>
                  <div
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--text-secondary)',
                      maxWidth: '330px',
                      margin: '0 auto 16px auto',
                    }}
                  >
                    Detect your current coordinates for real-time flood risk scoring, or search/click any point on Google Maps.
                  </div>
                  <button type="button" onClick={detectPreciseLocation} className="glass-btn-primary">
                    <Crosshair size={15} /> DETECT MY CURRENT LOCATION
                  </button>
                </div>
              )}

              {gpsLoading && (
                <div style={{ padding: '36px 20px', textAlign: 'center', color: 'var(--accent-text)' }}>
                  <Crosshair size={30} style={{ margin: '0 auto 10px auto' }} />
                  <div style={{ fontSize: '0.9rem', fontWeight: '800' }}>Acquiring High-Accuracy GPS Position...</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Resolving address & running hydrologic risk engine
                  </div>
                </div>
              )}

              {currentGpsAssessment && gpsData && (
                <>
                  <div className="glass-card" style={{ padding: '14px 16px', borderColor: 'var(--border-highlight)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                      <div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--accent-text)', fontWeight: '800', letterSpacing: '0.05em' }}>
                          CURRENT LOCATION DETECTED
                        </div>
                        <div style={{ fontSize: '0.92rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '2px' }}>
                          {currentGpsAssessment.address?.display_name || 'Your Device GPS Coordinate'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveLocation(true)}
                        className="glass-btn-secondary"
                        style={{ fontSize: '0.72rem', padding: '6px 10px', whiteSpace: 'nowrap' }}
                      >
                        <Save size={13} /> Save
                      </button>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                        gap: '8px',
                        marginTop: '12px',
                        paddingTop: '10px',
                        borderTop: '1px solid var(--border-subtle)',
                        fontSize: '0.72rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <div>
                        Lat: <strong style={{ color: 'var(--text-primary)' }}>{gpsData.latitude.toFixed(6)}</strong>
                      </div>
                      <div>
                        Lon: <strong style={{ color: 'var(--text-primary)' }}>{gpsData.longitude.toFixed(6)}</strong>
                      </div>
                      <div>
                        Accuracy:{' '}
                        <strong style={{ color: gpsData.accuracy && gpsData.accuracy < 30 ? 'var(--risk-low)' : 'var(--risk-moderate)' }}>
                          ±{gpsData.accuracy || 'N/A'} m
                        </strong>
                      </div>
                      <div>
                        Updated: <strong style={{ color: 'var(--text-primary)' }}>{gpsData.timestamp}</strong>
                      </div>
                    </div>
                  </div>

                  {renderRiskAssessmentCard(currentGpsAssessment, 'LIVE GPS FLOOD RISK SCORE')}
                </>
              )}
            </div>
          )}

          {/* TAB 2: MARKED OR SEARCHED LOCATION */}
          {activeTab === 'marked' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {!markedPoint && !markedLoading && (
                <div
                  className="glass-card"
                  style={{
                    padding: '28px 18px',
                    textAlign: 'center',
                    borderStyle: 'dashed',
                    borderColor: '#f59e0b',
                  }}
                >
                  <MapPin size={34} style={{ color: '#f59e0b', margin: '0 auto 10px auto' }} />
                  <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '6px' }}>
                    SEARCH OR MARK ANY LOCATION
                  </div>
                  <div
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--text-secondary)',
                      maxWidth: '330px',
                      margin: '0 auto 16px auto',
                    }}
                  >
                    Use the Google Places search bar above the map, or click below and drop a pin anywhere on the map to assess flood risk.
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMarkModeActive(true)}
                    style={{
                      background: '#f59e0b',
                      color: '#060b13',
                      borderRadius: '8px',
                      padding: '10px 18px',
                      fontSize: '0.82rem',
                      fontWeight: '800',
                    }}
                  >
                    SELECT POINT ON GOOGLE MAP
                  </button>
                </div>
              )}

              {markedLoading && (
                <div style={{ padding: '36px 20px', textAlign: 'center', color: '#f59e0b' }}>
                  <Crosshair size={30} style={{ margin: '0 auto 10px auto' }} />
                  <div style={{ fontSize: '0.9rem', fontWeight: '800' }}>Evaluating Selected Coordinate...</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Resolving address, elevation, weather & hydrological risk
                  </div>
                </div>
              )}

              {markedPoint && markedAssessment && !markedLoading && (
                <>
                  <div className="glass-card" style={{ padding: '14px 16px', borderColor: '#f59e0b' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: '0.68rem', color: '#f59e0b', fontWeight: '800', letterSpacing: '0.05em' }}>
                          SELECTED LOCATION FOR ASSESSMENT
                        </div>
                        <input
                          type="text"
                          value={markedCustomName}
                          onChange={(e) => setMarkedCustomName(e.target.value)}
                          placeholder="Custom location label..."
                          className="glass-input"
                          style={{ marginTop: '6px', fontWeight: '700', padding: '7px 10px' }}
                        />
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '5px' }}>
                          {markedAssessment.address?.display_name}
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => handleSaveLocation(false)}
                          style={{
                            background: 'rgba(245, 158, 11, 0.16)',
                            border: '1px solid #f59e0b',
                            color: '#f59e0b',
                            padding: '6px 10px',
                            borderRadius: '6px',
                            fontSize: '0.72rem',
                            fontWeight: '700',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <Save size={13} /> Save
                        </button>
                        <button
                          type="button"
                          onClick={handleAssessMarkedLocation}
                          className="glass-btn-secondary"
                          style={{ fontSize: '0.7rem', padding: '5px 8px' }}
                        >
                          <RefreshCw size={11} /> Reassess
                        </button>
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))',
                        gap: '8px',
                        marginTop: '12px',
                        paddingTop: '10px',
                        borderTop: '1px solid var(--border-subtle)',
                        fontSize: '0.72rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <div>
                        Lat: <strong style={{ color: 'var(--text-primary)' }}>{markedPoint.latitude.toFixed(6)}</strong>
                      </div>
                      <div>
                        Lon: <strong style={{ color: 'var(--text-primary)' }}>{markedPoint.longitude.toFixed(6)}</strong>
                      </div>
                      <div>
                        Area:{' '}
                        <strong style={{ color: 'var(--text-primary)' }}>
                          {markedAssessment.address?.city || markedAssessment.address?.district || 'Global Sector'}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {renderRiskAssessmentCard(markedAssessment, 'MARKED LOCATION FLOOD RISK SCORE')}

                  <button
                    type="button"
                    onClick={() => {
                      setCompareTargetLocation({
                        name: markedCustomName || 'Marked Point',
                        assessment: markedAssessment,
                        coords: markedPoint,
                      });
                      setActiveTab('compare');
                    }}
                    className="glass-btn-secondary"
                    style={{ width: '100%', padding: '10px' }}
                  >
                    <GitCompare size={15} /> Compare With Current GPS Location
                  </button>
                </>
              )}
            </div>
          )}

          {/* TAB 3: COMPARE */}
          {activeTab === 'compare' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <div style={{ fontSize: '0.85rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                  LOCATION FLOOD RISK COMPARISON
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                  Compare live GPS readings with marked or saved locations side-by-side.
                </div>
              </div>

              {!currentGpsAssessment || (!markedAssessment && savedLocations.length === 0) ? (
                <div className="glass-card" style={{ padding: '22px', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  Detect your current GPS location and mark a point on Google Maps (or save a location) to compare flood risk metrics.
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Compare With:</span>
                    <select
                      className="glass-input"
                      style={{ flex: 1, padding: '6px 10px', fontSize: '0.75rem' }}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'marked' && markedAssessment) {
                          setCompareTargetLocation({
                            name: markedCustomName || 'Marked Point',
                            assessment: markedAssessment,
                            coords: markedPoint,
                          });
                        } else {
                          const found = savedLocations.find((l) => String(l.id) === val);
                          if (found) {
                            setCompareTargetLocation({
                              name: found.name,
                              assessment: {
                                estimated_flood_risk: { score: found.risk_score, level: found.risk_level },
                                elevation_meters: found.elevation_m,
                                weather: { rain_mm: 0 },
                              },
                              coords: { latitude: found.latitude, longitude: found.longitude },
                            });
                          }
                        }
                      }}
                    >
                      {markedAssessment && <option value="marked">Currently Marked Point</option>}
                      {savedLocations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name} (Saved)
                        </option>
                      ))}
                    </select>
                  </div>

                  {(() => {
                    const locB =
                      compareTargetLocation ||
                      (markedAssessment
                        ? {
                            name: markedCustomName || 'Marked Point',
                            assessment: markedAssessment,
                            coords: markedPoint,
                          }
                        : null);
                    if (!locB) return null;

                    const scoreA = currentGpsAssessment?.estimated_flood_risk?.score ?? 0;
                    const scoreB = locB.assessment?.estimated_flood_risk?.score ?? 0;

                    return (
                      <div className="glass-card" style={{ padding: '14px', overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                          <thead>
                            <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                              <th style={{ padding: '8px', color: 'var(--text-muted)' }}>Parameter</th>
                              <th style={{ padding: '8px', color: 'var(--accent-text)' }}>Current GPS</th>
                              <th style={{ padding: '8px', color: '#f59e0b' }}>{locB.name}</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '8px', color: 'var(--text-secondary)' }}>Risk Score</td>
                              <td style={{ padding: '8px', fontWeight: '800', color: getRiskSemanticColor(scoreA) }}>
                                {scoreA}/100
                              </td>
                              <td style={{ padding: '8px', fontWeight: '800', color: getRiskSemanticColor(scoreB) }}>
                                {scoreB}/100
                              </td>
                            </tr>
                            <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '8px', color: 'var(--text-secondary)' }}>Category</td>
                              <td style={{ padding: '8px', fontWeight: '700', color: getRiskSemanticColor(scoreA) }}>
                                {currentGpsAssessment?.estimated_flood_risk?.level}
                              </td>
                              <td style={{ padding: '8px', fontWeight: '700', color: getRiskSemanticColor(scoreB) }}>
                                {locB.assessment?.estimated_flood_risk?.level}
                              </td>
                            </tr>
                            <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '8px', color: 'var(--text-secondary)' }}>Rainfall</td>
                              <td style={{ padding: '8px', color: 'var(--text-primary)' }}>
                                {currentGpsAssessment?.weather?.rain_mm ?? 0} mm/h
                              </td>
                              <td style={{ padding: '8px', color: 'var(--text-primary)' }}>
                                {locB.assessment?.weather?.rain_mm ?? 0} mm/h
                              </td>
                            </tr>
                            <tr>
                              <td style={{ padding: '8px', color: 'var(--text-secondary)' }}>Elevation</td>
                              <td style={{ padding: '8px', color: 'var(--text-primary)' }}>
                                {currentGpsAssessment?.elevation_meters ?? 'N/A'} m
                              </td>
                              <td style={{ padding: '8px', color: 'var(--text-primary)' }}>
                                {locB.assessment?.elevation_meters ?? 'N/A'} m
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          )}

          {/* TAB 4: SAVED LOCATIONS */}
          {activeTab === 'saved' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                  SAVED MONITORED LOCATIONS ({savedLocations.length})
                </div>
                <button
                  type="button"
                  onClick={loadSavedLocations}
                  style={{ color: 'var(--accent-text)', fontSize: '0.73rem', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <RefreshCw size={12} /> Reload
                </button>
              </div>

              {savedLocations.length === 0 ? (
                <div className="glass-card" style={{ padding: '22px', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  No saved locations yet. Detect GPS or mark any point on Google Maps and click Save.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {savedLocations.map((loc) => {
                    const color = getRiskSemanticColor(loc.risk_level || loc.risk_score || 0);
                    return (
                      <div
                        key={loc.id}
                        onClick={() => focusMapCamera(loc.latitude, loc.longitude, 15)}
                        className="glass-card"
                        style={{
                          padding: '10px 14px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                              {loc.name}
                            </span>
                            {loc.is_gps_origin && (
                              <span
                                style={{
                                  fontSize: '0.62rem',
                                  background: 'var(--accent-soft)',
                                  color: 'var(--accent-text)',
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  fontWeight: '700',
                                }}
                              >
                                GPS
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                            {loc.latitude.toFixed(4)}, {loc.longitude.toFixed(4)} • Elev: {loc.elevation_m}m
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '0.84rem', fontWeight: '900', color }}>
                              {loc.risk_score}/100
                            </div>
                            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                              {loc.risk_level}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteSavedLocation(loc.id, e)}
                            title="Remove saved location"
                            style={{ color: 'var(--risk-critical)', padding: '4px' }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {!onRunFingerprint && (
        <RiskFingerprintModal
          isOpen={Boolean(localFingerprintAssessment)}
          assessment={localFingerprintAssessment}
          onClose={() => setLocalFingerprintAssessment(null)}
        />
      )}
    </div>
  );
}
