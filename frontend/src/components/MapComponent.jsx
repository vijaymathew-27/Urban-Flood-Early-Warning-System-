import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';

export default function MapComponent({
  locations = [],
  selectedLocation = null,
  onSelectLocation,
  onDeselect,
  weatherData = null,
  height = '480px',
  showLegend = true,
  autoCenterOnSelect = true,
  scrollWheelZoom = false,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);
  const circlesLayerRef = useRef(null);
  const dataRef = useRef(new Map()); // id -> { marker, circle, loc }
  const prevSelectedIdRef = useRef(null);

  // Keep callback refs fresh so event listeners always call the latest functions
  const onSelectLocationRef = useRef(onSelectLocation);
  onSelectLocationRef.current = onSelectLocation;

  const onDeselectRef = useRef(onDeselect);
  onDeselectRef.current = onDeselect;

  const [scrollZoomEnabled, setScrollZoomEnabled] = useState(scrollWheelZoom);

  // Sync scrollZoomEnabled if prop changes externally
  useEffect(() => {
    setScrollZoomEnabled(scrollWheelZoom);
  }, [scrollWheelZoom]);

  // Apply scrollWheelZoom enable/disable on the Leaflet instance
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    if (scrollZoomEnabled) {
      mapInstanceRef.current.scrollWheelZoom.enable();
    } else {
      mapInstanceRef.current.scrollWheelZoom.disable();
    }
  }, [scrollZoomEnabled]);

  // Helper for color coding
  const getRiskColor = (level) => {
    const l = String(level || '').toUpperCase();
    if (l.includes('VERY') || l.includes('CRITICAL')) return '#ef4444'; // Red
    if (l.includes('HIGH')) return '#f97316'; // Orange
    if (l.includes('MODERATE')) return '#f59e0b'; // Amber / Yellow
    return '#10b981'; // Green (LOW)
  };

  const getRiskInitials = (level) => {
    const l = String(level || '').toUpperCase();
    if (l.includes('VERY') || l.includes('CRITICAL')) return 'VH';
    if (l.includes('HIGH')) return 'H';
    if (l.includes('MODERATE')) return 'M';
    return 'L';
  };

  const formatTime = (dateInput) => {
    if (!dateInput) {
      const now = new Date();
      return now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }
    try {
      const d = new Date(dateInput);
      if (isNaN(d.getTime())) {
        return dateInput;
      }
      return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    } catch {
      return '7:30 PM';
    }
  };

  const buildMarkerHtml = (loc, isSelected) => {
    const riskLevel = String(loc.current_risk_level || 'LOW').toUpperCase();
    const riskScore =
      loc.current_risk_score !== null && loc.current_risk_score !== undefined
        ? Math.round(loc.current_risk_score)
        : 0;
    const riskColor = getRiskColor(riskLevel);
    const riskInitials = getRiskInitials(riskLevel);
    const isCriticalOrHigh = riskLevel === 'CRITICAL' || riskLevel === 'HIGH' || riskLevel === 'VERY HIGH';

    return `
      <div class="risk-map-marker-wrapper ${isSelected ? 'selected' : ''}" id="map-marker-loc-${loc.id}">
        ${isCriticalOrHigh ? `<div class="marker-pulse-ring" style="background-color: ${riskColor};"></div>` : ''}
        ${isSelected ? `<div class="marker-selection-ring"></div>` : ''}
        <div class="custom-risk-pin ${riskLevel.replace(/\s+/g, '_')}" style="background-color: ${riskColor};">
          <span class="marker-code">${riskInitials}</span>
          <span class="marker-score">${riskScore}</span>
        </div>
      </div>
    `;
  };

  const buildPopupHtml = (loc, isSelected, weather) => {
    const riskLevel = String(loc.current_risk_level || 'LOW').toUpperCase();
    const riskScore =
      loc.current_risk_score !== null && loc.current_risk_score !== undefined
        ? Math.round(loc.current_risk_score)
        : 0;
    const riskColor = getRiskColor(riskLevel);

    const locRainVal =
      loc.current_rainfall_rate_mm_h !== null && loc.current_rainfall_rate_mm_h !== undefined
        ? Math.round(loc.current_rainfall_rate_mm_h)
        : (weather && isSelected ? Math.round(weather.current?.rainfall || 0) : 0);
    const rainfallDisplay = `${locRainVal} mm`;

    const humidityVal =
      weather && isSelected && weather.current?.humidity !== undefined
        ? weather.current.humidity
        : 86;
    const humidityDisplay = `${humidityVal}%`;

    const updatedTimeDisplay = formatTime(
      loc.weather_last_updated || (isSelected && weather?.current?.lastUpdated) || new Date()
    );

    return `
      <div class="risk-popup-card" id="popup-content-${loc.id}">
        <div class="risk-popup-location-name">${loc.name || 'Station'}</div>
        <div class="risk-popup-city">Bengaluru</div>

        <div class="risk-popup-section">
          <div class="risk-popup-label">Estimated Flood Risk:</div>
          <div class="risk-popup-level" style="color: ${riskColor};">${riskLevel}</div>
        </div>

        <div class="risk-popup-section">
          <div class="risk-popup-label">Score:</div>
          <div class="risk-popup-value"><strong>${riskScore}</strong> / 100</div>
        </div>

        <div class="risk-popup-grid">
          <div class="risk-popup-item">
            <div class="risk-popup-label">Rainfall:</div>
            <div class="risk-popup-value">${rainfallDisplay}</div>
          </div>
          <div class="risk-popup-item">
            <div class="risk-popup-label">Humidity:</div>
            <div class="risk-popup-value">${humidityDisplay}</div>
          </div>
        </div>

        <div class="risk-popup-section" style="margin-top: 6px;">
          <div class="risk-popup-label">Updated:</div>
          <div class="risk-popup-value">${updatedTimeDisplay}</div>
        </div>

        <div class="risk-popup-disclaimer">
          Prototype Estimated Risk • Academic Model
        </div>

        ${
          isSelected
            ? `<button id="btn-popup-deselect-${loc.id}" class="risk-popup-btn secondary">
                ✕ Deselect (Reset City View)
              </button>`
            : `<button id="btn-popup-select-${loc.id}" class="risk-popup-btn">
                Select Location →
              </button>`
        }
      </div>
    `;
  };

  const handleResetToCity = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.closePopup();
      if (locations.length > 0) {
        const bounds = L.latLngBounds(locations.map((l) => [l.latitude, l.longitude]));
        mapInstanceRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 13, animate: true });
      } else {
        mapInstanceRef.current.setView([12.955, 77.61], 12);
      }
    }
    if (onDeselectRef.current) {
      onDeselectRef.current();
    }
  };

  // 1. Initialize Leaflet map once on mount
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [12.955, 77.61],
        zoom: 12,
        zoomControl: true,
        attributionControl: false,
        scrollWheelZoom: scrollWheelZoom,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        subdomains: 'abc',
      }).addTo(map);

      L.control.attribution({ position: 'bottomright' })
        .addAttribution('&copy; OpenStreetMap contributors')
        .addTo(map);

      // Deselect ONLY when clicking directly on the map canvas background (not on a marker, popup, or control)
      map.on('click', (e) => {
        const target = e.originalEvent?.target;
        if (
          target &&
          (target.closest('.leaflet-marker-pane') ||
           target.closest('.leaflet-popup') ||
           target.closest('.leaflet-control') ||
           target.closest('.map-controls-overlay') ||
           target.closest('.risk-map-marker-wrapper') ||
           target.closest('.risk-popup-card'))
        ) {
          return;
        }
        if (onDeselectRef.current) {
          onDeselectRef.current();
        }
      });

      circlesLayerRef.current = L.layerGroup().addTo(map);
      markersLayerRef.current = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;

      setTimeout(() => { map.invalidateSize(); }, 50);
      setTimeout(() => { map.invalidateSize(); }, 250);
      setTimeout(() => { map.invalidateSize(); }, 600);
    }

    const handleResize = () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // 2. Build markers and circles ONLY when locations list actually changes
  useEffect(() => {
    if (!mapInstanceRef.current || !markersLayerRef.current || !circlesLayerRef.current) return;
    if (!locations || locations.length === 0) return;

    const markersLayer = markersLayerRef.current;
    const circlesLayer = circlesLayerRef.current;

    markersLayer.clearLayers();
    circlesLayer.clearLayers();
    dataRef.current.clear();

    locations.forEach((loc) => {
      const isSelected = selectedLocation && selectedLocation.id === loc.id;
      const riskLevel = String(loc.current_risk_level || 'LOW').toUpperCase();
      const riskColor = getRiskColor(riskLevel);

      const catchmentRadius =
        riskLevel === 'CRITICAL' || riskLevel === 'VERY HIGH'
          ? 1200
          : riskLevel === 'HIGH'
          ? 950
          : riskLevel === 'MODERATE'
          ? 750
          : 500;

      const circle = L.circle([loc.latitude, loc.longitude], {
        radius: catchmentRadius,
        color: riskColor,
        weight: isSelected ? 2 : 1,
        dashArray: isSelected ? undefined : '3, 6',
        fillColor: riskColor,
        fillOpacity: isSelected ? 0.22 : 0.12,
      });
      circlesLayer.addLayer(circle);

      const customIcon = L.divIcon({
        className: 'leaflet-risk-marker-container',
        html: buildMarkerHtml(loc, isSelected),
        iconSize: [42, 42],
        iconAnchor: [21, 21],
        popupAnchor: [0, -22],
      });

      const marker = L.marker([loc.latitude, loc.longitude], {
        icon: customIcon,
        zIndexOffset: isSelected ? 1000 : 100,
      }).bindPopup(buildPopupHtml(loc, isSelected, weatherData), {
        className: 'custom-leaflet-risk-popup',
        maxWidth: 260,
      });

      marker.on('popupopen', () => {
        const btnSelect = document.getElementById(`btn-popup-select-${loc.id}`);
        if (btnSelect) {
          btnSelect.onclick = (e) => {
            e.stopPropagation();
            if (onSelectLocationRef.current) onSelectLocationRef.current(loc);
          };
        }
        const btnDeselect = document.getElementById(`btn-popup-deselect-${loc.id}`);
        if (btnDeselect) {
          btnDeselect.onclick = (e) => {
            e.stopPropagation();
            if (onDeselectRef.current) onDeselectRef.current();
          };
        }
      });

      marker.on('click', (e) => {
        if (e.originalEvent) {
          e.originalEvent.stopPropagation();
        }
        if (onSelectLocationRef.current) {
          onSelectLocationRef.current(loc);
        }
      });

      markersLayer.addLayer(marker);
      dataRef.current.set(loc.id, { marker, circle, loc });
    });
  }, [locations]);

  // 3. Smoothly update selection state without destroying/clearing markers
  useEffect(() => {
    if (!mapInstanceRef.current || dataRef.current.size === 0) return;

    const activeId = selectedLocation ? selectedLocation.id : null;
    const isNewSelection = activeId !== prevSelectedIdRef.current;
    prevSelectedIdRef.current = activeId;

    // Update marker and circle styles in-place without rebuilding DOM
    dataRef.current.forEach(({ marker, circle, loc }, id) => {
      const isSelected = activeId === id;

      circle.setStyle({
        weight: isSelected ? 2 : 1,
        fillOpacity: isSelected ? 0.22 : 0.12,
        dashArray: isSelected ? undefined : '3, 6',
      });

      marker.setZIndexOffset(isSelected ? 1000 : 100);
      marker.setIcon(
        L.divIcon({
          className: 'leaflet-risk-marker-container',
          html: buildMarkerHtml(loc, isSelected),
          iconSize: [42, 42],
          iconAnchor: [21, 21],
          popupAnchor: [0, -22],
        })
      );

      marker.setPopupContent(buildPopupHtml(loc, isSelected, weatherData));
    });

    if (activeId && dataRef.current.has(activeId)) {
      const { marker, loc } = dataRef.current.get(activeId);
      if (isNewSelection) {
        if (autoCenterOnSelect && mapInstanceRef.current) {
          mapInstanceRef.current.panTo([loc.latitude, loc.longitude], {
            animate: true,
            duration: 0.5,
          });
        }
        if (!marker.isPopupOpen()) {
          marker.openPopup();
        }
      }
    } else if (!activeId && isNewSelection) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.closePopup();
        if (locations.length > 0) {
          const bounds = L.latLngBounds(locations.map((l) => [l.latitude, l.longitude]));
          mapInstanceRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 13, animate: true });
        }
      }
    }
  }, [selectedLocation, autoCenterOnSelect]);

  // 4. Update active popup content silently when live weather telemetry loads
  useEffect(() => {
    if (!weatherData || !selectedLocation || dataRef.current.size === 0) return;
    const item = dataRef.current.get(selectedLocation.id);
    if (item) {
      item.marker.setPopupContent(buildPopupHtml(item.loc, true, weatherData));
    }
  }, [weatherData]);

  // 5. Adjust Leaflet size when height prop changes
  useEffect(() => {
    const timer = setTimeout(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [height]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: height,
        minHeight: height === '100%' ? '100%' : '480px',
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        ref={mapContainerRef}
        style={{
          width: '100%',
          height: '100%',
          minHeight: height === '100%' ? '100%' : '480px',
          flex: 1,
          borderRadius: '8px',
          overflow: 'hidden',
        }}
      />

      {/* Floating Map Controls: Scroll Zoom Mode Toggle & Citywide View Reset */}
      <div className="map-controls-overlay">
        <button
          type="button"
          className={`map-ctrl-btn ${scrollZoomEnabled ? 'active' : ''}`}
          onClick={() => setScrollZoomEnabled(!scrollZoomEnabled)}
          title={
            scrollZoomEnabled
              ? 'Scroll wheel zoom is ON. Click to disable (allows smooth page scrolling without map zoom interference).'
              : 'Scroll wheel zoom is OFF (smooth page scrolling enabled). Click to enable wheel zoom.'
          }
        >
          {scrollZoomEnabled ? '🔓 Wheel Zoom: ON' : '🔒 Wheel Zoom: OFF'}
        </button>
        <button
          type="button"
          className="map-ctrl-btn"
          onClick={handleResetToCity}
          title="Reset map view to show all Bengaluru monitoring stations"
        >
          🌐 Reset View
        </button>
      </div>

      {/* Legend Component */}
      {showLegend && (
        <div className="risk-map-legend">
          <div className="legend-header">
            <span className="legend-tag">Prototype Estimated Risk</span>
          </div>

          <div className="legend-items">
            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: '#10b981', boxShadow: '0 0 6px rgba(16, 185, 129, 0.6)' }} />
              <div className="legend-label-group">
                <span className="legend-title">LOW</span>
                <span className="legend-range">0 – 30</span>
              </div>
            </div>

            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: '#f59e0b', boxShadow: '0 0 6px rgba(245, 158, 11, 0.6)' }} />
              <div className="legend-label-group">
                <span className="legend-title">MODERATE</span>
                <span className="legend-range">31 – 60</span>
              </div>
            </div>

            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: '#f97316', boxShadow: '0 0 6px rgba(249, 115, 22, 0.6)' }} />
              <div className="legend-label-group">
                <span className="legend-title">HIGH</span>
                <span className="legend-range">61 – 80</span>
              </div>
            </div>

            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: '#ef4444', boxShadow: '0 0 6px rgba(239, 68, 68, 0.8)' }} />
              <div className="legend-label-group">
                <span className="legend-title">VERY HIGH</span>
                <span className="legend-range">81 – 100</span>
              </div>
            </div>
          </div>

          <div className="legend-disclaimer">
            Does not represent officially declared flood zones.
          </div>
        </div>
      )}
    </div>
  );
}
