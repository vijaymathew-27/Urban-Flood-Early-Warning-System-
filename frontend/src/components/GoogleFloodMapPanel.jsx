import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
  useMapsLibrary,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import {
  Search,
  Map as MapIcon,
  Satellite,
  Eye,
  Crosshair,
  Compass,
  RefreshCw,
  ZoomIn,
  ZoomOut,
  MapPin,
  AlertTriangle,
  ArrowLeft,
  Navigation,
  Maximize2,
} from 'lucide-react';
import { api } from '../services/api';

export function getRiskSemanticColor(levelOrScore) {
  if (typeof levelOrScore === 'number') {
    if (levelOrScore >= 75) return '#ef4444';
    if (levelOrScore >= 50) return '#f97316';
    if (levelOrScore >= 25) return '#eab308';
    return '#22c55e';
  }
  const lvl = String(levelOrScore || '').toUpperCase();
  if (lvl.includes('CRITICAL') || lvl.includes('VERY')) return '#ef4444';
  if (lvl.includes('HIGH')) return '#f97316';
  if (lvl.includes('MODERATE')) return '#eab308';
  return '#22c55e';
}

function checkQuotaError(err) {
  const msg = String(err?.message || err || '');
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429') ||
    msg.includes('QuotaExceeded')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

function AdvancedMarkerWithClick({ position, zIndex, title, onSelect, children }) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  return (
    <AdvancedMarker
      ref={markerRef}
      position={position}
      zIndex={zIndex}
      title={title}
      onClick={() => {
        if (marker && onSelect) onSelect(marker);
      }}
    >
      {children}
    </AdvancedMarker>
  );
}

function MapCameraAndOverlays({
  cameraTarget,
  cameraSeq,
  gpsData,
  searchRadiusMeters,
  activeCenter,
  onRegisterMapActions,
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const accuracyCircleRef = useRef(null);
  const radiusCircleRef = useRef(null);

  useEffect(() => {
    if (!map) return;
    onRegisterMapActions({
      zoomIn: () => map.setZoom((map.getZoom() ?? 13) + 1),
      zoomOut: () => map.setZoom(Math.max(2, (map.getZoom() ?? 13) - 1)),
      panTo: (lat, lng, zoom = 15) => {
        map.panTo({ lat, lng });
        map.setZoom(zoom);
      },
    });
  }, [map, onRegisterMapActions]);

  // Camera update strictly triggered by explicit user cameraSeq increments
  useEffect(() => {
    if (!map || !cameraTarget || cameraSeq === 0) return;
    map.panTo({ lat: cameraTarget.lat, lng: cameraTarget.lng });
    if (cameraTarget.zoom) {
      map.setZoom(cameraTarget.zoom);
    }
  }, [map, cameraSeq]);

  // Imperative GPS accuracy + radius circles stored in useRef
  useEffect(() => {
    if (!map || !mapsLib) return;

    if (accuracyCircleRef.current) {
      accuracyCircleRef.current.setMap(null);
      accuracyCircleRef.current = null;
    }
    if (gpsData?.latitude && gpsData?.longitude && gpsData?.accuracy > 0) {
      accuracyCircleRef.current = new google.maps.Circle({
        map,
        center: { lat: gpsData.latitude, lng: gpsData.longitude },
        radius: gpsData.accuracy,
        strokeColor: '#38bdf8',
        strokeOpacity: 0.75,
        strokeWeight: 1.5,
        fillColor: '#38bdf8',
        fillOpacity: 0.14,
        clickable: false,
      });
    }

    if (radiusCircleRef.current) {
      radiusCircleRef.current.setMap(null);
      radiusCircleRef.current = null;
    }
    if (activeCenter?.lat && activeCenter?.lng && searchRadiusMeters > 0) {
      radiusCircleRef.current = new google.maps.Circle({
        map,
        center: { lat: activeCenter.lat, lng: activeCenter.lng },
        radius: searchRadiusMeters,
        strokeColor: '#6366f1',
        strokeOpacity: 0.5,
        strokeWeight: 1.5,
        fillColor: '#6366f1',
        fillOpacity: 0.05,
        clickable: false,
      });
    }

    return () => {
      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.setMap(null);
        accuracyCircleRef.current = null;
      }
      if (radiusCircleRef.current) {
        radiusCircleRef.current.setMap(null);
        radiusCircleRef.current = null;
      }
    };
  }, [map, mapsLib, gpsData?.latitude, gpsData?.longitude, gpsData?.accuracy, activeCenter?.lat, activeCenter?.lng, searchRadiusMeters]);

  return null;
}

function PlacesSearchBar({ onSelectSearchLocation }) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [fallbackResults, setFallbackResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState(null);

  const sessionTokenRef = useRef(null);
  const lastFetchedKeyRef = useRef(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setFallbackResults([]);
      setSearchError(null);
      lastFetchedKeyRef.current = null;
      return;
    }

    if (!placesLib) return;
    if (lastFetchedKeyRef.current === trimmed) return;

    let cancelled = false;
    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = trimmed;
      setLoading(true);
      setSearchError(null);

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          setSuggestions(res?.suggestions || []);
          setFallbackResults([]);
          setLoading(false);
        })
        .catch(async (err) => {
          if (cancelled) return;
          checkQuotaError(err);
          setSuggestions([]);
          // Graceful backend Geocoding fallback if Places API is disabled/restricted
          try {
            const backendRes = await api.searchLocations(trimmed);
            if (!cancelled) {
              if (backendRes?.quota_exceeded) {
                window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
              }
              setFallbackResults(backendRes?.results || []);
            }
          } catch {
            if (!cancelled) setSearchError('Location search unavailable.');
          } finally {
            if (!cancelled) setLoading(false);
          }
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [placesLib, query]);

  const handleSelectPrediction = async (suggestion) => {
    if (!suggestion?.placePrediction) return;
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
      });
      sessionTokenRef.current = null;
      setSuggestions([]);
      setFallbackResults([]);
      const loc = place.location;
      if (loc) {
        const lat = typeof loc.lat === 'function' ? loc.lat() : loc.lat;
        const lng = typeof loc.lng === 'function' ? loc.lng() : loc.lng;
        const name = place.displayName || place.formattedAddress || 'Selected Location';
        setQuery(name);
        onSelectSearchLocation({
          latitude: lat,
          longitude: lng,
          name,
          address: place.formattedAddress || name,
        });
      }
    } catch (err) {
      checkQuotaError(err);
      setSearchError('Unable to load place details.');
    }
  };

  const handleSubmitFallback = async (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    if (suggestions.length > 0) {
      await handleSelectPrediction(suggestions[0]);
      return;
    }
    try {
      setLoading(true);
      const res = await api.searchLocations(trimmed);
      if (res?.quota_exceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      const first = res?.results?.[0];
      if (first) {
        setFallbackResults([]);
        onSelectSearchLocation({
          latitude: first.latitude,
          longitude: first.longitude,
          name: first.display_name.split(',')[0],
          address: first.display_name,
        });
      } else {
        setSearchError('No matching locations found.');
      }
    } catch {
      setSearchError('Location lookup failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ position: 'relative', flex: '1 1 260px', minWidth: '220px' }}>
      <form onSubmit={handleSubmitFallback} style={{ position: 'relative', display: 'flex' }}>
        <Search
          size={15}
          style={{
            position: 'absolute',
            left: '11px',
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--accent-text)',
            pointerEvents: 'none',
          }}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search any city, street, landmark, or neighborhood..."
          className="glass-input"
          style={{
            paddingLeft: '34px',
            paddingRight: '72px',
            fontSize: '0.78rem',
          }}
        />
        <button
          type="submit"
          disabled={loading}
          className="glass-btn-primary"
          style={{
            position: 'absolute',
            right: '4px',
            top: '50%',
            transform: 'translateY(-50%)',
            padding: '5px 10px',
            fontSize: '0.7rem',
            borderRadius: '6px',
          }}
        >
          {loading ? '...' : 'Assess'}
        </button>
      </form>

      {(suggestions.length > 0 || fallbackResults.length > 0 || searchError) && (
        <div
          className="glass-panel"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            right: 0,
            zIndex: 60,
            padding: '6px',
            maxHeight: '240px',
            overflowY: 'auto',
            background: 'var(--glass-bg-strong)',
          }}
        >
          {searchError && (
            <div style={{ padding: '6px 10px', fontSize: '0.74rem', color: 'var(--risk-critical)' }}>
              {searchError}
            </div>
          )}
          {suggestions.map((s) => {
            const pred = s.placePrediction;
            if (!pred) return null;
            return (
              <button
                key={pred.placeId || pred.text?.text}
                type="button"
                onClick={() => handleSelectPrediction(s)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '8px 10px',
                  borderRadius: '7px',
                  fontSize: '0.76rem',
                  color: 'var(--text-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <MapPin size={13} style={{ color: 'var(--accent-text)', flexShrink: 0 }} />
                <span>{pred.text?.text}</span>
              </button>
            );
          })}
          {fallbackResults.map((item, idx) => (
            <button
              key={`${item.latitude}-${item.longitude}-${idx}`}
              type="button"
              onClick={() => {
                setFallbackResults([]);
                setQuery(item.display_name);
                onSelectSearchLocation({
                  latitude: item.latitude,
                  longitude: item.longitude,
                  name: item.display_name.split(',')[0],
                  address: item.display_name,
                });
              }}
              style={{
                width: '100%',
                textAlign: 'left',
                padding: '8px 10px',
                borderRadius: '7px',
                fontSize: '0.76rem',
                color: 'var(--text-primary)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <MapPin size={13} style={{ color: 'var(--accent-text)', flexShrink: 0 }} />
              <span>{item.display_name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function StreetViewPanel({ targetCoord, targetName, riskInfo, onExitStreetView }) {
  const streetViewLib = useMapsLibrary('streetView');
  const panoContainerRef = useRef(null);
  const panoramaRef = useRef(null);
  const [status, setStatus] = useState('loading'); // 'loading' | 'available' | 'unavailable'
  const [panoAddress, setPanoAddress] = useState('');

  useEffect(() => {
    if (!streetViewLib || !targetCoord) return;
    let cancelled = false;
    setStatus('loading');

    const svc = new streetViewLib.StreetViewService();
    svc.getPanorama(
      {
        location: { lat: targetCoord.lat, lng: targetCoord.lng },
        radius: 150,
      },
      (data, svStatus) => {
        if (cancelled) return;
        if (svStatus === 'OK' && data?.location?.pano && panoContainerRef.current) {
          setStatus('available');
          setPanoAddress(data.location.description || targetName || '');
          if (panoramaRef.current) {
            panoramaRef.current.setPano(data.location.pano);
            panoramaRef.current.setVisible(true);
          } else {
            panoramaRef.current = new streetViewLib.StreetViewPanorama(
              panoContainerRef.current,
              {
                pano: data.location.pano,
                pov: { heading: 0, pitch: 4 },
                visible: true,
                addressControl: true,
                linksControl: true,
                panControl: true,
                zoomControl: true,
                enableCloseButton: false,
              }
            );
          }
        } else {
          setStatus('unavailable');
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, [streetViewLib, targetCoord?.lat, targetCoord?.lng, targetName]);

  const riskColor = getRiskSemanticColor(riskInfo?.level || riskInfo?.score || 'LOW');

  return (
    <div style={{ position: 'relative', width: '100%', height: '480px', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border-highlight)' }}>
      {/* Interactive Panorama Mount */}
      <div
        ref={panoContainerRef}
        style={{
          width: '100%',
          height: '100%',
          display: status === 'unavailable' ? 'none' : 'block',
        }}
      />

      {/* Top Street View Overlay Header */}
      <div
        className="glass-panel"
        style={{
          position: 'absolute',
          top: '12px',
          left: '12px',
          right: '12px',
          zIndex: 20,
          padding: '10px 14px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
        }}
      >
        <div>
          <div style={{ fontSize: '0.68rem', fontWeight: '800', color: 'var(--accent-text)' }}>
            GOOGLE STREET VIEW INSPECTOR
          </div>
          <div style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-primary)' }}>
            {panoAddress || targetName || `(${targetCoord.lat.toFixed(5)}, ${targetCoord.lng.toFixed(5)})`}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {riskInfo && (
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: '800',
                color: riskColor,
                border: `1px solid ${riskColor}`,
                padding: '4px 8px',
                borderRadius: '6px',
                background: `${riskColor}1a`,
              }}
            >
              {riskInfo.level} ({riskInfo.score}/100)
            </span>
          )}
          <button type="button" onClick={onExitStreetView} className="glass-btn-primary">
            <ArrowLeft size={14} /> Exit Street View
          </button>
        </div>
      </div>

      {/* Loading State */}
      {status === 'loading' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--glass-bg-strong)',
            color: 'var(--text-primary)',
            gap: '8px',
            zIndex: 15,
          }}
        >
          <Eye size={28} style={{ color: 'var(--accent-text)' }} />
          <div style={{ fontSize: '0.88rem', fontWeight: '700' }}>Loading Street View Panorama...</div>
        </div>
      )}

      {/* Unavailable State */}
      {status === 'unavailable' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            textAlign: 'center',
            background: 'var(--glass-bg-strong)',
            color: 'var(--text-primary)',
            gap: '10px',
          }}
        >
          <AlertTriangle size={34} style={{ color: 'var(--risk-moderate)' }} />
          <div style={{ fontSize: '0.96rem', fontWeight: '800' }}>
            Street View Imagery Unavailable Here
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', maxWidth: '400px' }}>
            No street-level panorama was found within 150 meters of ({targetCoord.lat.toFixed(5)}, {targetCoord.lng.toFixed(5)}). Switch back to Normal or Satellite View to inspect surrounding drainage and terrain.
          </p>
          <button type="button" onClick={onExitStreetView} className="glass-btn-primary">
            <ArrowLeft size={14} /> Return to Map View
          </button>
        </div>
      )}
    </div>
  );
}

export default function GoogleFloodMapPanel({
  gpsData,
  currentGpsAssessment,
  markedPoint,
  markedAssessment,
  markedCustomName,
  savedLocations = [],
  isMarkModeActive,
  onToggleMarkMode,
  onMapSelectPoint,
  onSelectSearchLocation,
  onDetectLocation,
  onRefreshActive,
  searchRadiusMeters,
  onChangeSearchRadius,
  showNearbyHotspots,
  onToggleNearbyHotspots,
  showWaterBodies,
  onToggleWaterBodies,
  showFloodReports,
  onToggleFloodReports,
  showCoordinatesOverlay,
  onToggleCoordinatesOverlay,
  onNavigateToTwin,
  cameraTarget,
  cameraSeq,
  onSwitchInfoTab,
}) {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const [viewMode, setViewMode] = useState('roadmap'); // 'roadmap' | 'satellite' | 'streetview'
  const [infoBubble, setInfoBubble] = useState(null); // { id, marker, title, subtitle, lat, lng, score, level, rainMm, timestamp, type }
  const mapActionsRef = useRef(null);

  const registerMapActions = useCallback((actions) => {
    mapActionsRef.current = actions;
  }, []);

  const activeAnalysis = markedAssessment || currentGpsAssessment;
  const activeCenter = markedPoint
    ? { lat: markedPoint.latitude, lng: markedPoint.longitude }
    : gpsData
    ? { lat: gpsData.latitude, lng: gpsData.longitude }
    : { lat: 12.9716, lng: 77.5946 };

  const activeRiskInfo = markedAssessment?.estimated_flood_risk || currentGpsAssessment?.estimated_flood_risk;
  const activeTargetName = markedPoint
    ? markedCustomName || markedAssessment?.address?.display_name || 'Marked Assessment Pin'
    : currentGpsAssessment?.address?.display_name || 'Current Device GPS';

  const handleRecenter = () => {
    if (mapActionsRef.current) {
      mapActionsRef.current.panTo(activeCenter.lat, activeCenter.lng, 15);
    }
  };

  if (!apiKey) {
    return (
      <div
        className="glass-panel"
        style={{
          minHeight: '480px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '28px',
          textAlign: 'center',
          gap: '12px',
        }}
      >
        <AlertTriangle size={34} style={{ color: 'var(--risk-moderate)' }} />
        <div style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-primary)' }}>
          Google Maps API Key Not Configured
        </div>
        <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', maxWidth: '460px' }}>
          Configure <code style={{ fontFamily: 'var(--font-mono)' }}>VITE_GOOGLE_MAPS_API_KEY</code> in your environment to enable interactive Normal, Satellite, and Street View flood assessment maps.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey} libraries={['places', 'marker', 'streetView']}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', height: '100%' }}>
        {/* Top Interactive Search + 3-Layer Switcher Bar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between' }}>
          <PlacesSearchBar
            onSelectSearchLocation={(loc) => {
              setViewMode((prev) => (prev === 'streetview' ? 'roadmap' : prev));
              onSelectSearchLocation(loc);
            }}
          />

          {/* Three Viewing Layers: NORMAL | SATELLITE | STREET VIEW */}
          <div
            style={{
              display: 'inline-flex',
              gap: '4px',
              padding: '4px',
              borderRadius: '10px',
              background: 'var(--glass-bg-subtle)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            {[
              { id: 'roadmap', label: 'NORMAL', icon: MapIcon },
              { id: 'satellite', label: 'SATELLITE', icon: Satellite },
              { id: 'streetview', label: 'STREET VIEW', icon: Eye },
            ].map((mode) => {
              const Icon = mode.icon;
              const active = viewMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setViewMode(mode.id)}
                  style={{
                    padding: '6px 11px',
                    borderRadius: '7px',
                    fontSize: '0.73rem',
                    fontWeight: '800',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    background: active ? 'var(--accent-primary)' : 'transparent',
                    color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                    boxShadow: active ? '0 0 12px var(--accent-glow)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <Icon size={13} />
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Map Toolbar Controls */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
            <button type="button" onClick={onDetectLocation} className="glass-btn-secondary" style={{ fontSize: '0.72rem', padding: '5px 9px' }}>
              <Crosshair size={13} /> Locate Me
            </button>
            <button type="button" onClick={handleRecenter} className="glass-btn-secondary" style={{ fontSize: '0.72rem', padding: '5px 9px' }}>
              <Compass size={13} /> Recenter
            </button>
            <button type="button" onClick={onRefreshActive} className="glass-btn-secondary" style={{ fontSize: '0.72rem', padding: '5px 9px' }}>
              <RefreshCw size={13} /> Refresh
            </button>
            {viewMode !== 'streetview' && (
              <>
                <button type="button" onClick={() => mapActionsRef.current?.zoomIn()} title="Zoom In" className="glass-btn-secondary" style={{ padding: '5px 8px' }}>
                  <ZoomIn size={13} />
                </button>
                <button type="button" onClick={() => mapActionsRef.current?.zoomOut()} title="Zoom Out" className="glass-btn-secondary" style={{ padding: '5px 8px' }}>
                  <ZoomOut size={13} />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onToggleCoordinatesOverlay}
              className="glass-btn-secondary"
              style={{
                fontSize: '0.72rem',
                padding: '5px 9px',
                borderColor: showCoordinatesOverlay ? 'var(--accent-primary)' : 'var(--border-subtle)',
              }}
            >
              Coords
            </button>
            {onNavigateToTwin && (
              <button
                type="button"
                onClick={onNavigateToTwin}
                className="glass-btn-secondary"
                style={{ fontSize: '0.72rem', padding: '5px 9px' }}
              >
                <Maximize2 size={13} /> 3D Twin
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '600' }}>Radius:</span>
            {[500, 1000, 2000, 5000].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onChangeSearchRadius(r)}
                style={{
                  background: searchRadiusMeters === r ? 'var(--accent-primary)' : 'var(--glass-bg-subtle)',
                  color: searchRadiusMeters === r ? 'var(--accent-contrast)' : 'var(--text-muted)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '5px',
                  padding: '3px 7px',
                  fontSize: '0.68rem',
                  fontWeight: '700',
                }}
              >
                {r >= 1000 ? `${r / 1000}km` : `${r}m`}
              </button>
            ))}
          </div>
        </div>

        {/* Map Viewport OR Interactive Google Street View Panorama */}
        {viewMode === 'streetview' ? (
          <StreetViewPanel
            targetCoord={activeCenter}
            targetName={activeTargetName}
            riskInfo={activeRiskInfo}
            onExitStreetView={() => setViewMode('roadmap')}
          />
        ) : (
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: '480px',
              borderRadius: '12px',
              overflow: 'hidden',
              border: isMarkModeActive ? '2px dashed #f59e0b' : '1px solid var(--border-highlight)',
              cursor: isMarkModeActive ? 'crosshair' : 'grab',
            }}
          >
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={{ lat: 12.9716, lng: 77.5946 }}
              defaultZoom={13}
              mapTypeId={viewMode === 'satellite' ? 'satellite' : 'roadmap'}
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={false}
              fullscreenControl={true}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              onClick={(ev) => {
                const latLng = ev?.detail?.latLng;
                if (!latLng) return;
                if (isMarkModeActive) {
                  onMapSelectPoint(latLng.lat, latLng.lng);
                } else {
                  setInfoBubble(null);
                }
              }}
              style={{ width: '100%', height: '100%' }}
            >
              <MapCameraAndOverlays
                cameraTarget={cameraTarget}
                cameraSeq={cameraSeq}
                gpsData={gpsData}
                searchRadiusMeters={searchRadiusMeters}
                activeCenter={activeCenter}
                onRegisterMapActions={registerMapActions}
              />

              {/* 1. Current Device GPS Marker */}
              {gpsData && (
                <AdvancedMarkerWithClick
                  position={{ lat: gpsData.latitude, lng: gpsData.longitude }}
                  zIndex={1000}
                  title="Current Device GPS Location"
                  onSelect={(marker) => {
                    const risk = currentGpsAssessment?.estimated_flood_risk;
                    setInfoBubble({
                      id: 'gps-current',
                      marker,
                      type: 'CURRENT GPS POSITION',
                      title: currentGpsAssessment?.address?.display_name || 'Your Device Location',
                      lat: gpsData.latitude,
                      lng: gpsData.longitude,
                      score: risk?.score ?? 0,
                      level: risk?.level || 'LOW',
                      rainMm: currentGpsAssessment?.weather?.rain_mm ?? 0,
                      timestamp: gpsData.timestamp,
                      tab: 'current',
                    });
                  }}
                >
                  <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <div
                      style={{
                        width: '26px',
                        height: '26px',
                        borderRadius: '50%',
                        background: getRiskSemanticColor(currentGpsAssessment?.estimated_flood_risk?.level || 'LOW'),
                        border: '3px solid #ffffff',
                        boxShadow: '0 0 0 5px rgba(56, 189, 248, 0.4), 0 4px 12px rgba(0,0,0,0.55)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#ffffff',
                        fontSize: '10px',
                        fontWeight: '900',
                      }}
                    >
                      GPS
                    </div>
                  </div>
                </AdvancedMarkerWithClick>
              )}

              {/* 2. Manually Marked / Searched Location Marker */}
              {markedPoint && (
                <AdvancedMarkerWithClick
                  position={{ lat: markedPoint.latitude, lng: markedPoint.longitude }}
                  zIndex={950}
                  title={markedCustomName || 'Marked Assessment Location'}
                  onSelect={(marker) => {
                    const risk = markedAssessment?.estimated_flood_risk;
                    setInfoBubble({
                      id: 'marked-point',
                      marker,
                      type: 'MARKED ASSESSMENT PIN',
                      title: markedCustomName || markedAssessment?.address?.display_name || 'Marked Point',
                      lat: markedPoint.latitude,
                      lng: markedPoint.longitude,
                      score: risk?.score ?? 0,
                      level: risk?.level || 'LOW',
                      rainMm: markedAssessment?.weather?.rain_mm ?? 0,
                      timestamp: risk?.timestamp ? new Date(risk.timestamp).toLocaleTimeString() : 'Live',
                      tab: 'marked',
                    });
                  }}
                >
                  <Pin
                    background={getRiskSemanticColor(markedAssessment?.estimated_flood_risk?.level || 'MODERATE')}
                    borderColor="#ffffff"
                    glyphColor="#ffffff"
                    glyphText={
                      markedAssessment?.estimated_flood_risk?.score !== undefined
                        ? String(Math.round(markedAssessment.estimated_flood_risk.score))
                        : '★'
                    }
                  />
                </AdvancedMarkerWithClick>
              )}

              {/* 3. Saved Monitored Locations */}
              {savedLocations.map((loc) => {
                const riskColor = getRiskSemanticColor(loc.risk_level || loc.risk_score || 'LOW');
                return (
                  <AdvancedMarkerWithClick
                    key={`saved-${loc.id}`}
                    position={{ lat: loc.latitude, lng: loc.longitude }}
                    zIndex={800}
                    title={`${loc.name} (${loc.risk_level})`}
                    onSelect={(marker) =>
                      setInfoBubble({
                        id: `saved-${loc.id}`,
                        marker,
                        type: 'SAVED MONITORED LOCATION',
                        title: loc.name,
                        lat: loc.latitude,
                        lng: loc.longitude,
                        score: loc.risk_score ?? 0,
                        level: loc.risk_level || 'LOW',
                        rainMm: null,
                        timestamp: loc.notes || 'Saved Sector',
                        tab: 'saved',
                      })
                    }
                  >
                    <Pin
                      background={riskColor}
                      borderColor="#0f172a"
                      glyphColor="#ffffff"
                      scale={0.85}
                    />
                  </AdvancedMarkerWithClick>
                );
              })}

              {/* 4. Nearby Monitored Sensor Stations */}
              {showNearbyHotspots &&
                activeAnalysis?.nearby_monitored_stations?.map((st) => (
                  <AdvancedMarkerWithClick
                    key={`station-${st.id}`}
                    position={{ lat: st.latitude, lng: st.longitude }}
                    zIndex={650}
                    title={`Station: ${st.name}`}
                    onSelect={(marker) =>
                      setInfoBubble({
                        id: `station-${st.id}`,
                        marker,
                        type: 'MONITORED SENSOR STATION',
                        title: st.name,
                        lat: st.latitude,
                        lng: st.longitude,
                        score: null,
                        level: 'STATION',
                        rainMm: null,
                        timestamp: `${st.distance_km} km away • Danger: ${st.danger_water_level_cm} cm`,
                      })
                    }
                  >
                    <div
                      style={{
                        width: '18px',
                        height: '18px',
                        borderRadius: '50%',
                        background: '#22c55e',
                        border: '2px solid #ffffff',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.5)',
                      }}
                    />
                  </AdvancedMarkerWithClick>
                ))}

              {/* 5. Nearby Water Bodies */}
              {showWaterBodies &&
                activeAnalysis?.nearby_features?.water_bodies?.map((wb, idx) => (
                  <AdvancedMarkerWithClick
                    key={`water-${idx}`}
                    position={{ lat: wb.latitude, lng: wb.longitude }}
                    zIndex={600}
                    title={`Water Body: ${wb.name}`}
                    onSelect={(marker) =>
                      setInfoBubble({
                        id: `water-${idx}`,
                        marker,
                        type: 'WATER BODY / DRAIN',
                        title: wb.name,
                        lat: wb.latitude,
                        lng: wb.longitude,
                        score: null,
                        level: 'HYDROLOGY',
                        rainMm: null,
                        timestamp: `${wb.type} • ~${wb.distance_km} km`,
                      })
                    }
                  >
                    <div
                      style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        background: '#0284c7',
                        border: '2px solid #e0f2fe',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.45)',
                      }}
                    />
                  </AdvancedMarkerWithClick>
                ))}

              {/* 6. Nearby Citizen Flood Reports */}
              {showFloodReports &&
                activeAnalysis?.nearby_features?.flood_reports?.map((rep) => {
                  const color = getRiskSemanticColor(rep.severity);
                  return (
                    <AdvancedMarkerWithClick
                      key={`report-${rep.id}`}
                      position={{ lat: rep.latitude, lng: rep.longitude }}
                      zIndex={700}
                      title={`Citizen Report: ${rep.location_name}`}
                      onSelect={(marker) =>
                        setInfoBubble({
                          id: `report-${rep.id}`,
                          marker,
                          type: `CITIZEN REPORT (${rep.status})`,
                          title: rep.location_name,
                          lat: rep.latitude,
                          lng: rep.longitude,
                          score: null,
                          level: rep.severity || 'MODERATE',
                          rainMm: null,
                          timestamp: `Depth: ${rep.water_depth_cm} cm • ${rep.road_blocked ? 'Road Blocked' : 'Passable'}`,
                        })
                      }
                    >
                      <div
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '50%',
                          background: color,
                          border: '2px solid #ffffff',
                          color: '#ffffff',
                          fontWeight: '900',
                          fontSize: '11px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        !
                      </div>
                    </AdvancedMarkerWithClick>
                  );
                })}

              {/* Anchored Google Maps InfoWindow */}
              {infoBubble?.marker && (
                <InfoWindow anchor={infoBubble.marker} onCloseClick={() => setInfoBubble(null)}>
                  <div style={{ color: '#0f172a', minWidth: '215px', maxWidth: '270px', fontFamily: 'Inter, sans-serif' }}>
                    <div style={{ fontSize: '10px', fontWeight: '800', color: '#0284c7', letterSpacing: '0.04em' }}>
                      {infoBubble.type}
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: '800', margin: '2px 0 4px 0', color: '#0f172a' }}>
                      {infoBubble.title}
                    </div>
                    <div style={{ fontSize: '11px', color: '#475569', marginBottom: '6px' }}>
                      {infoBubble.lat.toFixed(5)}, {infoBubble.lng.toFixed(5)}
                    </div>
                    {infoBubble.score !== null && (
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '5px 8px',
                          borderRadius: '6px',
                          background: '#f1f5f9',
                          borderLeft: `4px solid ${getRiskSemanticColor(infoBubble.level)}`,
                          marginBottom: '6px',
                        }}
                      >
                        <span style={{ fontSize: '11px', fontWeight: '700', color: '#334155' }}>
                          {infoBubble.level}
                        </span>
                        <span style={{ fontSize: '13px', fontWeight: '900', color: getRiskSemanticColor(infoBubble.level) }}>
                          {infoBubble.score}/100
                        </span>
                      </div>
                    )}
                    {infoBubble.timestamp && (
                      <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '8px' }}>
                        {infoBubble.rainMm !== null ? `Rain: ${infoBubble.rainMm} mm/h • ` : ''}
                        {infoBubble.timestamp}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {infoBubble.tab && onSwitchInfoTab && (
                        <button
                          type="button"
                          onClick={() => onSwitchInfoTab(infoBubble.tab)}
                          style={{
                            flex: 1,
                            background: '#0f172a',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '5px',
                            padding: '5px 8px',
                            fontSize: '11px',
                            fontWeight: '700',
                            cursor: 'pointer',
                          }}
                        >
                          Details
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onMapSelectPoint(infoBubble.lat, infoBubble.lng);
                          setViewMode('streetview');
                        }}
                        style={{
                          flex: 1,
                          background: '#0284c7',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '5px',
                          padding: '5px 8px',
                          fontSize: '11px',
                          fontWeight: '700',
                          cursor: 'pointer',
                        }}
                      >
                        Street View
                      </button>
                    </div>
                  </div>
                </InfoWindow>
              )}
            </GoogleMap>

            {/* Mark-Mode Floating Helper Pill */}
            {isMarkModeActive && (
              <div
                style={{
                  position: 'absolute',
                  top: '12px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  background: 'rgba(245, 158, 11, 0.95)',
                  color: '#060b13',
                  padding: '6px 14px',
                  borderRadius: '8px',
                  fontSize: '0.75rem',
                  fontWeight: '800',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
                  pointerEvents: 'none',
                  zIndex: 25,
                }}
              >
                Click anywhere on the Google Map to mark & assess flood risk
              </div>
            )}
          </div>
        )}

        {/* Surrounding Layers & Semantic Flood Risk Legend */}
        <div
          className="glass-card"
          style={{
            padding: '10px 12px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            fontSize: '0.72rem',
            color: 'var(--text-secondary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: '700', color: 'var(--text-primary)' }}>Layers:</span>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input type="checkbox" checked={showNearbyHotspots} onChange={(e) => onToggleNearbyHotspots(e.target.checked)} />
              <span style={{ color: '#22c55e', fontWeight: '600' }}>● Sensor Stations</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input type="checkbox" checked={showWaterBodies} onChange={(e) => onToggleWaterBodies(e.target.checked)} />
              <span style={{ color: '#0284c7', fontWeight: '600' }}>● Water Bodies</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input type="checkbox" checked={showFloodReports} onChange={(e) => onToggleFloodReports(e.target.checked)} />
              <span style={{ color: '#f97316', fontWeight: '600' }}>● Citizen Reports</span>
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', fontWeight: '700' }}>
            <span style={{ color: '#22c55e' }}>● LOW</span>
            <span style={{ color: '#eab308' }}>● MODERATE</span>
            <span style={{ color: '#f97316' }}>● HIGH</span>
            <span style={{ color: '#ef4444' }}>● CRITICAL</span>
          </div>

          {showCoordinatesOverlay && (
            <div style={{ color: 'var(--accent-text)', fontWeight: '700', fontFamily: 'var(--font-mono)' }}>
              {activeCenter.lat.toFixed(5)}, {activeCenter.lng.toFixed(5)}
              {gpsData?.accuracy && !markedPoint ? ` • ±${gpsData.accuracy}m` : ''}
            </div>
          )}
        </div>
      </div>
    </APIProvider>
  );
}
