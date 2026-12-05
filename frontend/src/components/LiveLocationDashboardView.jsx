import React, { useState, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Navigation,
  MapPin,
  Compass,
  Crosshair,
  RefreshCw,
  Layers,
  Shield,
  CloudRain,
  Droplets,
  AlertTriangle,
  CheckCircle,
  HelpCircle,
  Info,
  Save,
  Trash2,
  GitCompare,
  ArrowRight,
  TrendingUp,
  Map as MapIcon,
  Activity,
  Maximize2,
  Clock,
  Radio,
  FileText,
  Sliders,
  ChevronDown,
  ChevronUp,
  Eye,
  X
} from 'lucide-react';
import { api } from '../services/api';

export default function LiveLocationDashboardView({
  onSelectStation,
  onNavigateToTwin,
}) {
  // 1. Detection state
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState(null);
  const [gpsData, setGpsData] = useState(null); // { lat, lon, accuracy, timestamp, altitude }
  const [currentGpsAssessment, setCurrentGpsAssessment] = useState(null);
  const [isContinuousTracking, setIsContinuousTracking] = useState(false);
  const watchIdRef = useRef(null);

  // 2. Marked Location State ("MARK & ASSESS LOCATION")
  const [isMarkModeActive, setIsMarkModeActive] = useState(false);
  const [markedPoint, setMarkedPoint] = useState(null); // { lat, lon, address }
  const [markedAssessment, setMarkedAssessment] = useState(null);
  const [markedLoading, setMarkedLoading] = useState(false);
  const [markedCustomName, setMarkedCustomName] = useState('');

  // 3. Saved Monitored Locations
  const [savedLocations, setSavedLocations] = useState([]);
  const [activeTab, setActiveTab] = useState('current'); // 'current', 'marked', 'compare', 'saved'
  const [saveSuccessMsg, setSaveSuccessMsg] = useState(null);

  // 4. Comparison State
  const [compareTargetLocation, setCompareTargetLocation] = useState(null); // another location to compare

  // 5. Map & Layers State
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const gpsMarkerRef = useRef(null);
  const accuracyCircleRef = useRef(null);
  const markedMarkerRef = useRef(null);
  const nearbyLayersGroupRef = useRef(null);

  // Nearby radius & layer toggles
  const [searchRadiusMeters, setSearchRadiusMeters] = useState(2000); // 500, 1000, 2000, 5000
  const [showNearbyHotspots, setShowNearbyHotspots] = useState(true);
  const [showWaterBodies, setShowWaterBodies] = useState(true);
  const [showFloodReports, setShowFloodReports] = useState(true);
  const [showVulnerableRoads, setShowVulnerableRoads] = useState(true);
  const [is3DMode, setIs3DMode] = useState(false);
  const [showCoordinatesOverlay, setShowCoordinatesOverlay] = useState(true);

  // Load saved locations on mount
  const loadSavedLocations = async () => {
    try {
      const locs = await api.getUserMonitoredLocations();
      setSavedLocations(locs || []);
    } catch (err) {
      console.warn('Failed to fetch user saved locations:', err);
    }
  };

  useEffect(() => {
    loadSavedLocations();
  }, []);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const defaultLat = 12.9716;
    const defaultLon = 77.5946;

    const map = L.map(mapContainerRef.current, {
      center: [defaultLat, defaultLon],
      zoom: 13,
      zoomControl: false,
    });

    // Dark Matter tile layer for premium dark glassmorphism
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://openstreetmap.org">OSM</a> contributors &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    nearbyLayersGroupRef.current = layerGroup;
    mapInstanceRef.current = map;

    // Handle map click when in "Mark Location" mode
    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      handleMapClickInMarkMode(lat, lng);
    });

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Function to perform high accuracy detection
  const detectPreciseLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }

    setGpsLoading(true);
    setGpsError(null);

    const options = {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    };

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = pos.coords;
        const lat = coords.latitude;
        const lon = coords.longitude;
        const acc = coords.accuracy ? Math.round(coords.accuracy) : null;
        const alt = coords.altitude !== null && coords.altitude !== undefined ? Math.round(coords.altitude) : null;
        const ts = new Date(pos.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

        setGpsData({
          latitude: lat,
          longitude: lon,
          accuracy: acc,
          altitude: alt,
          timestamp: ts,
        });

        // Move map camera
        if (mapInstanceRef.current) {
          mapInstanceRef.current.flyTo([lat, lon], 15, { duration: 1.5 });
        }

        // Run automatic flood risk assessment at this exact GPS point
        try {
          const analysis = await api.getLiveGpsAnalysis(lat, lon, acc);
          setCurrentGpsAssessment(analysis);
          setActiveTab('current');
          updateGpsMarkerOnMap(lat, lon, acc, analysis);
        } catch (err) {
          console.error('Error during GPS flood assessment:', err);
          setGpsError('Failed to analyze flood risk for your exact GPS coordinates: ' + (err.message || 'API error'));
        } finally {
          setGpsLoading(false);
        }
      },
      (err) => {
        setGpsLoading(false);
        let msg = 'Failed to obtain device GPS location.';
        if (err.code === 1) msg = 'Location permission denied. Please allow location access or use "MARK LOCATION" manually.';
        else if (err.code === 2) msg = 'Location position unavailable. Please ensure GPS/WiFi location is active.';
        else if (err.code === 3) msg = 'Location detection request timed out. Retrying with high accuracy...';
        setGpsError(msg);
      },
      options
    );
  }, []);

  // Update GPS Marker & Accuracy Circle on Map
  const updateGpsMarkerOnMap = (lat, lon, acc, analysis) => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    // Remove existing
    if (gpsMarkerRef.current) map.removeLayer(gpsMarkerRef.current);
    if (accuracyCircleRef.current) map.removeLayer(accuracyCircleRef.current);

    // Accuracy Circle
    if (acc && acc > 0) {
      const circle = L.circle([lat, lon], {
        radius: acc,
        color: '#00f5ff',
        fillColor: '#00f5ff',
        fillOpacity: 0.12,
        weight: 1.5,
        dashArray: '4, 4',
      }).addTo(map);
      accuracyCircleRef.current = circle;
    }

    // Custom Blue Pulsating Marker
    const iconHtml = `
      <div style="position: relative; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;">
        <div class="gps-pulse-ring" style="position: absolute; width: 100%; height: 100%; border-radius: 50%; background: rgba(0, 245, 255, 0.4); animation: pulse-gps 2s infinite ease-out;"></div>
        <div style="width: 18px; height: 18px; border-radius: 50%; background: #00f5ff; border: 3px solid #060b13; box-shadow: 0 0 12px #00f5ff; z-index: 2;"></div>
      </div>
    `;

    const customIcon = L.divIcon({
      html: iconHtml,
      className: 'gps-custom-icon',
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      popupAnchor: [0, -16],
    });

    const marker = L.marker([lat, lon], { icon: customIcon }).addTo(map);

    const score = analysis?.estimated_flood_risk?.score || 0;
    const category = analysis?.estimated_flood_risk?.level || 'LOW';
    const addressStr = analysis?.address?.display_name || 'Detected Coordinates';

    const popupHtml = `
      <div style="font-family: inherit; color: #fff; min-width: 220px; padding: 4px;">
        <div style="font-size: 0.7rem; color: #00f5ff; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 2px;">
          📍 CURRENT GPS POSITION
        </div>
        <div style="font-size: 0.82rem; font-weight: 700; color: #fff; line-height: 1.3; margin-bottom: 6px;">
          ${addressStr.split(',').slice(0, 3).join(',')}
        </div>
        <div style="font-size: 0.72rem; color: #94a3b8; margin-bottom: 8px;">
          Lat: ${lat.toFixed(5)}, Lon: ${lon.toFixed(5)}<br/>
          Accuracy: ±${acc || 'N/A'}m • Elev: ${analysis?.elevation_meters || 'N/A'}m
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; background: rgba(0, 245, 255, 0.1); padding: 6px 10px; border-radius: 6px; border: 1px solid rgba(0, 245, 255, 0.25);">
          <span style="font-size: 0.75rem; color: #94a3b8;">Risk Score:</span>
          <span style="font-size: 0.85rem; font-weight: 800; color: ${score > 60 ? '#ef4444' : score > 35 ? '#f59e0b' : '#22c55e'};">
            ${category} (${score}/100)
          </span>
        </div>
      </div>
    `;

    marker.bindPopup(popupHtml).openPopup();
    gpsMarkerRef.current = marker;
  };

  // Continuous tracking toggle
  const toggleContinuousTracking = () => {
    if (isContinuousTracking) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsContinuousTracking(false);
    } else {
      if (!navigator.geolocation) {
        setGpsError('Geolocation is not supported by your browser.');
        return;
      }
      setIsContinuousTracking(true);
      watchIdRef.current = navigator.geolocation.watchPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const acc = pos.coords.accuracy ? Math.round(pos.coords.accuracy) : null;
          setGpsData({
            latitude: lat,
            longitude: lon,
            accuracy: acc,
            altitude: pos.coords.altitude ? Math.round(pos.coords.altitude) : null,
            timestamp: new Date().toLocaleTimeString(),
          });
          // Re-evaluate on significant move or periodic update
          try {
            const analysis = await api.getLiveGpsAnalysis(lat, lon, acc);
            setCurrentGpsAssessment(analysis);
            updateGpsMarkerOnMap(lat, lon, acc, analysis);
          } catch (err) {
            console.warn('Watch position analysis error:', err);
          }
        },
        (err) => {
          console.warn('Watch error:', err);
          setIsContinuousTracking(false);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
      );
    }
  };

  // Handle click on map in Mark Mode
  const handleMapClickInMarkMode = async (lat, lon) => {
    // If not in mark mode, do nothing unless user clicks
    setMarkedLoading(true);
    setMarkedAssessment(null);
    setIsMarkModeActive(false); // finish selection mode

    // 1. Reverse-geocode selected point
    let addr = { display_name: `Point (${lat.toFixed(5)}, ${lon.toFixed(5)})` };
    try {
      addr = await api.reverseGeocode(lat, lon);
    } catch (e) {
      console.warn('Reverse geocode error:', e);
    }

    setMarkedPoint({
      latitude: lat,
      longitude: lon,
      address: addr,
    });
    setMarkedCustomName(addr.city ? `${addr.street || addr.locality || 'Selected Sector'}, ${addr.city}` : `Point ${lat.toFixed(4)}, ${lon.toFixed(4)}`);

    // Place temporary interactive draggable marker
    if (mapInstanceRef.current) {
      const map = mapInstanceRef.current;
      if (markedMarkerRef.current) map.removeLayer(markedMarkerRef.current);

      const markerHtml = `
        <div style="position: relative; width: 34px; height: 34px; display: flex; align-items: center; justify-content: center;">
          <div style="width: 24px; height: 24px; border-radius: 50%; background: #f59e0b; border: 3px solid #060b13; box-shadow: 0 0 14px #f59e0b; display: flex; align-items: center; justify-content: center; color: #000; font-weight: 900; font-size: 13px;">
            ✦
          </div>
        </div>
      `;
      const markedIcon = L.divIcon({
        html: markerHtml,
        className: 'marked-pin-icon',
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });

      const marker = L.marker([lat, lon], { icon: markedIcon, draggable: true }).addTo(map);

      marker.on('dragend', async (evt) => {
        const newPos = evt.target.getLatLng();
        handleMapClickInMarkMode(newPos.lat, newPos.lng);
      });

      marker.bindPopup(`
        <div style="color: #fff; font-size: 0.8rem; padding: 4px;">
          <strong style="color: #f59e0b;">📍 MARKED LOCATION</strong><br/>
          ${addr.display_name.split(',').slice(0, 3).join(',')}<br/>
          <span style="font-size: 0.7rem; color: #94a3b8;">(${lat.toFixed(5)}, ${lon.toFixed(5)})</span>
        </div>
      `).openPopup();

      markedMarkerRef.current = marker;
      map.panTo([lat, lon]);
    }

    // Automatically analyze flood risk at this marked point
    try {
      const analysis = await api.getLiveGpsAnalysis(lat, lon);
      setMarkedAssessment(analysis);
      setActiveTab('marked');
    } catch (err) {
      console.error('Failed to assess marked point:', err);
    } finally {
      setMarkedLoading(false);
    }
  };

  // Re-assess marked point explicitly
  const handleAssessMarkedLocation = async () => {
    if (!markedPoint) return;
    setMarkedLoading(true);
    try {
      const analysis = await api.getLiveGpsAnalysis(markedPoint.latitude, markedPoint.longitude);
      setMarkedAssessment(analysis);
      setActiveTab('marked');
    } catch (err) {
      alert(`Assessment failed: ${err.message}`);
    } finally {
      setMarkedLoading(false);
    }
  };

  // Save marked or GPS location to user monitored locations
  const handleSaveLocation = async (isGps = false) => {
    const targetData = isGps ? currentGpsAssessment : markedAssessment;
    const targetCoords = isGps ? gpsData : markedPoint;
    if (!targetData || !targetCoords) return;

    try {
      const payload = {
        name: markedCustomName || (isGps ? 'My GPS Spot' : 'Marked Spot'),
        latitude: targetCoords.latitude,
        longitude: targetCoords.longitude,
        elevation_m: targetData.elevation_meters || 900.0,
        risk_score: targetData.estimated_flood_risk?.score || 15.0,
        risk_level: targetData.estimated_flood_risk?.level || 'LOW',
        is_favorite: true,
        address: targetData.address?.display_name || '',
        accuracy_m: isGps ? targetCoords.accuracy : null,
        is_gps_origin: isGps,
        notes: `Assessed on ${new Date().toLocaleDateString()}`
      };

      await api.addUserMonitoredLocation(payload);
      setSaveSuccessMsg(`Successfully saved "${payload.name}" to your monitored sectors!`);
      setTimeout(() => setSaveSuccessMsg(null), 4000);
      loadSavedLocations();
    } catch (err) {
      alert(`Save failed: ${err.message}`);
    }
  };

  // Delete saved location
  const handleDeleteSavedLocation = async (id, e) => {
    e.stopPropagation();
    try {
      await api.deleteUserMonitoredLocation(id);
      loadSavedLocations();
    } catch (err) {
      alert(`Delete failed: ${err.message}`);
    }
  };

  // Render nearby features on map
  useEffect(() => {
    if (!mapInstanceRef.current || !nearbyLayersGroupRef.current) return;
    const group = nearbyLayersGroupRef.current;
    group.clearLayers();

    const centerLat = gpsData?.latitude || markedPoint?.latitude || 12.9716;
    const centerLon = gpsData?.longitude || markedPoint?.longitude || 77.5946;

    // Radius circle around current active locus
    if (searchRadiusMeters > 0) {
      L.circle([centerLat, centerLon], {
        radius: searchRadiusMeters,
        color: '#6366f1',
        weight: 1,
        fillColor: '#6366f1',
        fillOpacity: 0.04,
        dashArray: '3, 6'
      }).addTo(group);
    }

    const currentAnalysis = currentGpsAssessment || markedAssessment;

    // 1. Water bodies
    if (showWaterBodies && currentAnalysis?.nearby_features?.water_bodies) {
      currentAnalysis.nearby_features.water_bodies.forEach((wb) => {
        const marker = L.circleMarker([wb.latitude, wb.longitude], {
          radius: 8,
          color: '#38bdf8',
          fillColor: '#0284c7',
          fillOpacity: 0.8,
          weight: 2,
        }).addTo(group);
        marker.bindPopup(`
          <div style="color: #fff; font-size: 0.75rem;">
            <strong style="color: #38bdf8;">🌊 Water Body:</strong> ${wb.name}<br/>
            Type: ${wb.type}<br/>
            Distance: ~${wb.distance_km} km
          </div>
        `);
      });
    }

    // 2. Verified Flood Reports
    if (showFloodReports && currentAnalysis?.nearby_features?.flood_reports) {
      currentAnalysis.nearby_features.flood_reports.forEach((rep) => {
        const isCritical = rep.severity === 'CRITICAL' || rep.severity === 'HIGH';
        const color = isCritical ? '#ef4444' : '#f59e0b';
        const iconHtml = `
          <div style="background: ${color}; width: 20px; height: 20px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 8px ${color}; display: flex; align-items: center; justify-content: center; font-size: 11px; color: #fff;">
            ⚠️
          </div>
        `;
        const icon = L.divIcon({ html: iconHtml, className: 'rep-icon', iconSize: [20, 20] });
        const marker = L.marker([rep.latitude, rep.longitude], { icon }).addTo(group);
        marker.bindPopup(`
          <div style="color: #fff; font-size: 0.75rem;">
            <strong style="color: ${color};">Citizen Flood Report</strong> (${rep.status})<br/>
            <strong>${rep.location_name}</strong><br/>
            Severity: ${rep.severity} • Depth: ${rep.water_depth_cm}cm<br/>
            Road Blocked: ${rep.road_blocked ? 'YES' : 'NO'}<br/>
            <em>"${rep.description}"</em>
          </div>
        `);
      });
    }

    // 3. Nearby Monitored Sensor Stations
    if (showNearbyHotspots && currentAnalysis?.nearby_monitored_stations) {
      currentAnalysis.nearby_monitored_stations.forEach((st) => {
        const marker = L.circleMarker([st.latitude, st.longitude], {
          radius: 6,
          color: '#22c55e',
          fillColor: '#15803d',
          fillOpacity: 0.9,
          weight: 1.5,
        }).addTo(group);
        marker.bindPopup(`
          <div style="color: #fff; font-size: 0.75rem;">
            <strong style="color: #22c55e;">Station Sensor:</strong> ${st.name}<br/>
            Distance: ${st.distance_km} km<br/>
            Danger Level: ${st.danger_water_level_cm} cm
          </div>
        `);
      });
    }

  }, [gpsData, markedPoint, currentGpsAssessment, markedAssessment, searchRadiusMeters, showNearbyHotspots, showWaterBodies, showFloodReports]);

  // Recenter Map Helper
  const handleRecenter = () => {
    if (!mapInstanceRef.current) return;
    if (gpsData) {
      mapInstanceRef.current.flyTo([gpsData.latitude, gpsData.longitude], 15);
    } else if (markedPoint) {
      mapInstanceRef.current.flyTo([markedPoint.latitude, markedPoint.longitude], 15);
    } else {
      mapInstanceRef.current.flyTo([12.9716, 77.5946], 13);
    }
  };

  const activeAssessment = activeTab === 'marked' ? markedAssessment : currentGpsAssessment;
  const activeCoordinates = activeTab === 'marked' ? markedPoint : gpsData;

  const getScoreColor = (score) => {
    if (score >= 75) return '#ef4444';
    if (score >= 50) return '#f97316';
    if (score >= 25) return '#f59e0b';
    return '#22c55e';
  };

  return (
    <div className="live-location-container" style={{ display: 'flex', flexDirection: 'column', gap: '16px', minHeight: 'calc(100vh - 120px)' }}>
      
      {/* Top Banner & Quick Controls */}
      <div style={{
        background: 'rgba(15, 23, 42, 0.85)',
        backdropFilter: 'blur(16px)',
        border: '1px solid rgba(0, 245, 255, 0.3)',
        borderRadius: '16px',
        padding: '16px 20px',
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '16px',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)'
      }}>
        
        {/* Title & Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '44px',
            height: '44px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #00f5ff, #0284c7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#060b13',
            boxShadow: '0 0 20px rgba(0, 245, 255, 0.5)'
          }}>
            <Navigation size={24} />
          </div>
          <div>
            <div style={{ fontSize: '1.15rem', fontWeight: '900', color: '#fff', letterSpacing: '0.03em', display: 'flex', alignItems: 'center', gap: '8px' }}>
              PRECISE LIVE GPS & POINT-BASED FLOOD INTELLIGENCE
              <span style={{ fontSize: '0.65rem', background: 'rgba(0, 245, 255, 0.15)', border: '1px solid #00f5ff', color: '#00f5ff', padding: '2px 8px', borderRadius: '12px' }}>
                GEOSPATIAL PRO
              </span>
            </div>
            <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
              Exact device positioning, interactive map pinpointing, instant hydrologic risk calculation & surrounding area analysis.
            </div>
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          
          {/* Big Detect Location Button */}
          <button
            onClick={detectPreciseLocation}
            disabled={gpsLoading}
            style={{
              background: 'linear-gradient(135deg, #00f5ff 0%, #0284c7 100%)',
              color: '#060b13',
              border: 'none',
              borderRadius: '10px',
              padding: '10px 18px',
              fontSize: '0.85rem',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 0 16px rgba(0, 245, 255, 0.4)',
              transition: 'all 0.2s ease',
            }}
          >
            <Crosshair size={17} style={{ animation: gpsLoading ? 'spin 1.5s infinite linear' : 'none' }} />
            {gpsLoading ? 'ACQUIRING DEVICE GPS...' : 'DETECT MY PRECISE LOCATION'}
          </button>

          {/* Mark Location Mode Button */}
          <button
            onClick={() => setIsMarkModeActive(!isMarkModeActive)}
            style={{
              background: isMarkModeActive ? '#f59e0b' : 'rgba(15, 23, 42, 0.9)',
              color: isMarkModeActive ? '#000' : '#f59e0b',
              border: '1px solid #f59e0b',
              borderRadius: '10px',
              padding: '10px 16px',
              fontSize: '0.82rem',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: isMarkModeActive ? '0 0 16px rgba(245, 158, 11, 0.5)' : 'none',
              transition: 'all 0.2s ease',
            }}
          >
            <MapPin size={16} />
            {isMarkModeActive ? 'CLICK MAP TO MARK POINT' : 'MARK & ASSESS LOCATION'}
          </button>

          {/* Continuous Tracking Toggle */}
          <button
            onClick={toggleContinuousTracking}
            style={{
              background: isContinuousTracking ? 'rgba(34, 197, 94, 0.2)' : 'rgba(255, 255, 255, 0.05)',
              border: `1px solid ${isContinuousTracking ? '#22c55e' : 'rgba(255, 255, 255, 0.15)'}`,
              color: isContinuousTracking ? '#22c55e' : '#94a3b8',
              borderRadius: '10px',
              padding: '10px 14px',
              fontSize: '0.78rem',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
            title="Automatically updates as your physical device moves"
          >
            <Radio size={15} style={{ animation: isContinuousTracking ? 'pulse 1s infinite' : 'none' }} />
            {isContinuousTracking ? 'Live Tracking Active' : 'Live Tracking: OFF'}
          </button>

        </div>
      </div>

      {/* Notifications / Alerts / Errors */}
      {gpsError && (
        <div style={{
          background: 'rgba(239, 68, 68, 0.15)',
          border: '1px solid #ef4444',
          borderRadius: '10px',
          padding: '12px 16px',
          fontSize: '0.8rem',
          color: '#ef4444',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={18} />
            <span>{gpsError}</span>
          </div>
          <button
            onClick={() => setIsMarkModeActive(true)}
            style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '4px 10px', borderRadius: '6px', fontSize: '0.72rem', fontWeight: '700', cursor: 'pointer' }}
          >
            Switch to Manual Pinpoint
          </button>
        </div>
      )}

      {isMarkModeActive && (
        <div style={{
          background: 'rgba(245, 158, 11, 0.15)',
          border: '1px solid #f59e0b',
          borderRadius: '10px',
          padding: '10px 16px',
          fontSize: '0.8rem',
          color: '#f59e0b',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Crosshair size={17} style={{ animation: 'spin 3s infinite linear' }} />
            <span><strong>Location Selection Mode Active:</strong> Click any point on the map below to drop a pin and assess its real-time flood risk.</span>
          </div>
          <button
            onClick={() => setIsMarkModeActive(false)}
            style={{ background: 'transparent', border: '1px solid #f59e0b', color: '#f59e0b', padding: '3px 8px', borderRadius: '4px', fontSize: '0.72rem', cursor: 'pointer' }}
          >
            Cancel
          </button>
        </div>
      )}

      {saveSuccessMsg && (
        <div style={{
          background: 'rgba(34, 197, 94, 0.15)',
          border: '1px solid #22c55e',
          borderRadius: '10px',
          padding: '10px 16px',
          fontSize: '0.8rem',
          color: '#22c55e',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <CheckCircle size={16} />
          <span>{saveSuccessMsg}</span>
        </div>
      )}

      {/* Main Grid: Left Map (with HUD controls) vs Right Info Panel */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '20px', flex: 1 }}>
        
        {/* LEFT / MAIN AREA: Interactive Map & Map Controls */}
        <div style={{
          background: 'rgba(15, 23, 42, 0.85)',
          backdropFilter: 'blur(16px)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          borderRadius: '16px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          minHeight: '600px'
        }}>
          
          {/* Map Top Floating Toolbar */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            marginBottom: '12px',
            zIndex: 10
          }}>
            
            {/* Quick Action Buttons on Map */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                onClick={detectPreciseLocation}
                title="Locate me via device GPS"
                style={{
                  background: 'rgba(0, 245, 255, 0.15)',
                  border: '1px solid #00f5ff',
                  color: '#00f5ff',
                  borderRadius: '6px',
                  padding: '6px 10px',
                  fontSize: '0.74rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <Crosshair size={13} /> Locate Me
              </button>
              
              <button
                onClick={handleRecenter}
                title="Recenter camera to active marker"
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  color: '#fff',
                  borderRadius: '6px',
                  padding: '6px 10px',
                  fontSize: '0.74rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <Compass size={13} /> Recenter
              </button>

              <button
                onClick={() => {
                  if (activeTab === 'current') detectPreciseLocation();
                  else if (activeTab === 'marked') handleAssessMarkedLocation();
                }}
                title="Refresh location telemetry"
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  color: '#fff',
                  borderRadius: '6px',
                  padding: '6px 10px',
                  fontSize: '0.74rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <RefreshCw size={13} /> Refresh
              </button>

              <button
                onClick={() => setShowCoordinatesOverlay(!showCoordinatesOverlay)}
                title="Toggle coordinate display bar"
                style={{
                  background: showCoordinatesOverlay ? 'rgba(0, 245, 255, 0.15)' : 'rgba(255, 255, 255, 0.08)',
                  border: `1px solid ${showCoordinatesOverlay ? '#00f5ff' : 'rgba(255, 255, 255, 0.15)'}`,
                  color: showCoordinatesOverlay ? '#00f5ff' : '#94a3b8',
                  borderRadius: '6px',
                  padding: '6px 10px',
                  fontSize: '0.74rem',
                  cursor: 'pointer'
                }}
              >
                Coordinates
              </button>

              {onNavigateToTwin && (
                <button
                  onClick={onNavigateToTwin}
                  title="Switch to 3D Digital Twin view"
                  style={{
                    background: 'rgba(168, 85, 247, 0.15)',
                    border: '1px solid #a855f7',
                    color: '#c084fc',
                    borderRadius: '6px',
                    padding: '6px 10px',
                    fontSize: '0.74rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Maximize2 size={13} /> 3D Twin View
                </button>
              )}
            </div>

            {/* Radius Filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Search Radius:</span>
              {[500, 1000, 2000, 5000].map((r) => (
                <button
                  key={r}
                  onClick={() => setSearchRadiusMeters(r)}
                  style={{
                    background: searchRadiusMeters === r ? '#00f5ff' : 'rgba(255, 255, 255, 0.05)',
                    color: searchRadiusMeters === r ? '#060b13' : '#94a3b8',
                    border: 'none',
                    borderRadius: '4px',
                    padding: '3px 7px',
                    fontSize: '0.7rem',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  {r >= 1000 ? `${r / 1000}km` : `${r}m`}
                </button>
              ))}
            </div>

          </div>

          {/* Leaflet Map Target */}
          <div
            ref={mapContainerRef}
            style={{
              width: '100%',
              flex: 1,
              minHeight: '440px',
              borderRadius: '12px',
              overflow: 'hidden',
              border: isMarkModeActive ? '2px dashed #f59e0b' : '1px solid rgba(0, 245, 255, 0.2)',
              cursor: isMarkModeActive ? 'crosshair' : 'grab'
            }}
          />

          {/* Map Layer Legend & Toggles Bottom Strip */}
          <div style={{
            marginTop: '10px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            fontSize: '0.72rem',
            color: '#94a3b8',
            background: 'rgba(6, 11, 19, 0.7)',
            padding: '8px 12px',
            borderRadius: '8px',
            border: '1px solid rgba(255, 255, 255, 0.06)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: '700', color: '#fff' }}>Surrounding Layers:</span>
              
              <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={showNearbyHotspots}
                  onChange={(e) => setShowNearbyHotspots(e.target.checked)}
                />
                <span style={{ color: '#22c55e' }}>● Sensor Stations</span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={showWaterBodies}
                  onChange={(e) => setShowWaterBodies(e.target.checked)}
                />
                <span style={{ color: '#38bdf8' }}>● Canals & Lakes</span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={showFloodReports}
                  onChange={(e) => setShowFloodReports(e.target.checked)}
                />
                <span style={{ color: '#f59e0b' }}>● Citizen Reports</span>
              </label>
            </div>

            {showCoordinatesOverlay && activeCoordinates && (
              <div style={{ color: '#00f5ff', fontWeight: '700' }}>
                LAT: {activeCoordinates.latitude?.toFixed(5)} • LON: {activeCoordinates.longitude?.toFixed(5)}
                {activeCoordinates.accuracy ? ` • GPS ACCURACY: ±${activeCoordinates.accuracy}m` : ''}
              </div>
            )}
          </div>

        </div>

        {/* RIGHT / INFORMATION PANEL */}
        <div style={{
          background: 'rgba(15, 23, 42, 0.85)',
          backdropFilter: 'blur(16px)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          borderRadius: '16px',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          overflowY: 'auto'
        }}>
          
          {/* View Selection Tabs */}
          <div style={{ display: 'flex', borderBottom: '1px solid rgba(255, 255, 255, 0.1)', paddingBottom: '10px', gap: '8px' }}>
            <button
              onClick={() => setActiveTab('current')}
              style={{
                background: activeTab === 'current' ? 'rgba(0, 245, 255, 0.15)' : 'transparent',
                border: activeTab === 'current' ? '1px solid #00f5ff' : 'none',
                color: activeTab === 'current' ? '#00f5ff' : '#94a3b8',
                borderRadius: '8px',
                padding: '6px 12px',
                fontSize: '0.78rem',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Navigation size={13} /> Current GPS
            </button>

            <button
              onClick={() => setActiveTab('marked')}
              style={{
                background: activeTab === 'marked' ? 'rgba(245, 158, 11, 0.15)' : 'transparent',
                border: activeTab === 'marked' ? '1px solid #f59e0b' : 'none',
                color: activeTab === 'marked' ? '#f59e0b' : '#94a3b8',
                borderRadius: '8px',
                padding: '6px 12px',
                fontSize: '0.78rem',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <MapPin size={13} /> Marked Location
            </button>

            <button
              onClick={() => setActiveTab('compare')}
              style={{
                background: activeTab === 'compare' ? 'rgba(168, 85, 247, 0.15)' : 'transparent',
                border: activeTab === 'compare' ? '1px solid #a855f7' : 'none',
                color: activeTab === 'compare' ? '#c084fc' : '#94a3b8',
                borderRadius: '8px',
                padding: '6px 12px',
                fontSize: '0.78rem',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <GitCompare size={13} /> Compare
            </button>

            <button
              onClick={() => setActiveTab('saved')}
              style={{
                background: activeTab === 'saved' ? 'rgba(34, 197, 94, 0.15)' : 'transparent',
                border: activeTab === 'saved' ? '1px solid #22c55e' : 'none',
                color: activeTab === 'saved' ? '#22c55e' : '#94a3b8',
                borderRadius: '8px',
                padding: '6px 12px',
                fontSize: '0.78rem',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Save size={13} /> Saved ({savedLocations.length})
            </button>
          </div>

          {/* TAB 1: CURRENT GPS LOCATION */}
          {activeTab === 'current' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              {!currentGpsAssessment && !gpsLoading && (
                <div style={{
                  padding: '30px 20px',
                  textAlign: 'center',
                  background: 'rgba(6, 11, 19, 0.6)',
                  borderRadius: '12px',
                  border: '1px dashed rgba(0, 245, 255, 0.3)'
                }}>
                  <Navigation size={36} color="#00f5ff" style={{ margin: '0 auto 12px auto' }} />
                  <div style={{ fontSize: '0.95rem', fontWeight: '800', color: '#fff', marginBottom: '6px' }}>
                    NO GPS LOCATION DETECTED YET
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginBottom: '16px', maxWidth: '320px', margin: '0 auto 16px auto' }}>
                    Click below to grant device location permission and evaluate instant flood risk for your exact geographic coordinates.
                  </div>
                  <button
                    onClick={detectPreciseLocation}
                    style={{
                      background: 'linear-gradient(135deg, #00f5ff, #0284c7)',
                      color: '#060b13',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '10px 20px',
                      fontSize: '0.85rem',
                      fontWeight: '800',
                      cursor: 'pointer'
                    }}
                  >
                    DETECT MY PRECISE LOCATION
                  </button>
                </div>
              )}

              {gpsLoading && (
                <div style={{ padding: '40px 20px', textAlign: 'center', color: '#00f5ff' }}>
                  <Crosshair size={32} style={{ animation: 'spin 1.5s infinite linear', margin: '0 auto 12px auto' }} />
                  <div style={{ fontSize: '0.9rem', fontWeight: '800' }}>Acquiring High-Accuracy GPS Position...</div>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>
                    Querying browser Geolocation API with enableHighAccuracy: true
                  </div>
                </div>
              )}

              {currentGpsAssessment && gpsData && (
                <>
                  {/* Location Header Box */}
                  <div style={{
                    background: 'rgba(6, 11, 19, 0.75)',
                    border: '1px solid rgba(0, 245, 255, 0.3)',
                    borderRadius: '12px',
                    padding: '14px 16px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                      <div>
                        <div style={{ fontSize: '0.68rem', color: '#00f5ff', fontWeight: '800', letterSpacing: '0.05em' }}>
                          CURRENT LOCATION DETECTED
                        </div>
                        <div style={{ fontSize: '0.92rem', fontWeight: '800', color: '#fff', marginTop: '2px', lineHeight: '1.3' }}>
                          {currentGpsAssessment.address?.display_name || 'Your Device GPS Coordinate'}
                        </div>
                      </div>
                      <button
                        onClick={() => handleSaveLocation(true)}
                        title="Save to Monitored Sectors"
                        style={{
                          background: 'rgba(0, 245, 255, 0.15)',
                          border: '1px solid #00f5ff',
                          color: '#00f5ff',
                          padding: '6px 10px',
                          borderRadius: '6px',
                          fontSize: '0.72rem',
                          fontWeight: '700',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <Save size={13} /> Save Location
                      </button>
                    </div>

                    {/* Coordinates & Accuracy Details */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                      gap: '8px',
                      marginTop: '12px',
                      paddingTop: '10px',
                      borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                      fontSize: '0.72rem',
                      color: '#94a3b8'
                    }}>
                      <div>
                        <span style={{ color: '#64748b' }}>Latitude:</span>{' '}
                        <strong style={{ color: '#fff' }}>{gpsData.latitude.toFixed(6)}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>Longitude:</span>{' '}
                        <strong style={{ color: '#fff' }}>{gpsData.longitude.toFixed(6)}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>GPS Accuracy:</span>{' '}
                        <strong style={{ color: gpsData.accuracy && gpsData.accuracy < 30 ? '#22c55e' : '#f59e0b' }}>
                          ±{gpsData.accuracy || 'N/A'} m
                        </strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>Elevation:</span>{' '}
                        <strong style={{ color: '#fff' }}>{currentGpsAssessment.elevation_meters} m ASL</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>Accuracy Status:</span>{' '}
                        <span style={{ color: '#00f5ff', fontWeight: '700' }}>{currentGpsAssessment.accuracy_indicator}</span>
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>Last Updated:</span>{' '}
                        <span style={{ color: '#cbd5e1' }}>{gpsData.timestamp}</span>
                      </div>
                    </div>
                  </div>

                  {/* Prominent Flood Risk Score Card */}
                  <div style={{
                    background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(6, 11, 19, 0.95))',
                    border: `1px solid ${getScoreColor(currentGpsAssessment.estimated_flood_risk?.score || 0)}`,
                    borderRadius: '14px',
                    padding: '16px',
                    boxShadow: `0 0 20px ${getScoreColor(currentGpsAssessment.estimated_flood_risk?.score || 0)}22`
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: '800', color: '#94a3b8' }}>
                        LOCATION-SPECIFIC FLOOD RISK SCORE
                      </div>
                      <span style={{
                        fontSize: '0.72rem',
                        fontWeight: '900',
                        color: getScoreColor(currentGpsAssessment.estimated_flood_risk?.score || 0),
                        background: `${getScoreColor(currentGpsAssessment.estimated_flood_risk?.score || 0)}18`,
                        padding: '3px 8px',
                        borderRadius: '6px',
                        border: `1px solid ${getScoreColor(currentGpsAssessment.estimated_flood_risk?.score || 0)}`
                      }}>
                        {currentGpsAssessment.estimated_flood_risk?.level}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '10px' }}>
                      <span style={{ fontSize: '2.5rem', fontWeight: '900', color: getScoreColor(currentGpsAssessment.estimated_flood_risk?.score || 0) }}>
                        {currentGpsAssessment.estimated_flood_risk?.score}
                      </span>
                      <span style={{ fontSize: '1.1rem', color: '#64748b', fontWeight: '700' }}>/ 100</span>
                    </div>

                    {/* Progress Bar */}
                    <div style={{ width: '100%', height: '8px', background: 'rgba(255, 255, 255, 0.1)', borderRadius: '4px', overflow: 'hidden', marginBottom: '12px' }}>
                      <div style={{
                        width: `${currentGpsAssessment.estimated_flood_risk?.score || 0}%`,
                        height: '100%',
                        background: getScoreColor(currentGpsAssessment.estimated_flood_risk?.score || 0),
                        transition: 'width 0.6s ease'
                      }} />
                    </div>

                    {/* Assessment Explanation */}
                    <div style={{ fontSize: '0.78rem', color: '#cbd5e1', lineHeight: '1.45', background: 'rgba(255, 255, 255, 0.04)', padding: '10px 12px', borderRadius: '8px' }}>
                      <strong>Assessment:</strong> {currentGpsAssessment.estimated_flood_risk?.explanation}
                    </div>
                  </div>

                  {/* Important Contributing Factors List */}
                  <div style={{
                    background: 'rgba(6, 11, 19, 0.6)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    borderRadius: '12px',
                    padding: '14px 16px'
                  }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: '800', color: '#fff', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Activity size={14} color="#00f5ff" /> Key Contributing Factors
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {currentGpsAssessment.estimated_flood_risk?.contributing_factors?.map((f, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.74rem', color: '#cbd5e1' }}>
                          <span style={{ color: '#00f5ff', fontWeight: '800' }}>•</span>
                          <span>{f}</span>
                        </div>
                      ))}
                    </div>

                    {/* Meteorological Readings Bar */}
                    <div style={{
                      marginTop: '12px',
                      paddingTop: '10px',
                      borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
                      gap: '8px',
                      fontSize: '0.72rem'
                    }}>
                      <div>
                        <div style={{ color: '#64748b' }}>Rain Intensity:</div>
                        <div style={{ fontWeight: '800', color: '#fff' }}>{currentGpsAssessment.weather?.rain_mm} mm/h</div>
                      </div>
                      <div>
                        <div style={{ color: '#64748b' }}>3-Hour Rain Accum:</div>
                        <div style={{ fontWeight: '800', color: '#fff' }}>{currentGpsAssessment.accumulated_3h_mm} mm</div>
                      </div>
                      <div>
                        <div style={{ color: '#64748b' }}>Weather:</div>
                        <div style={{ fontWeight: '800', color: '#fff' }}>{currentGpsAssessment.weather?.condition}</div>
                      </div>
                      <div>
                        <div style={{ color: '#64748b' }}>Data Source:</div>
                        <div style={{ fontWeight: '700', color: '#94a3b8', fontSize: '0.65rem' }}>Open-Meteo & DEM</div>
                      </div>
                    </div>
                  </div>

                  {/* Nearby Hydrological Telemetry */}
                  {currentGpsAssessment.nearest_station_telemetry && currentGpsAssessment.nearest_station_telemetry.name && (
                    <div style={{
                      background: 'rgba(6, 11, 19, 0.6)',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      borderRadius: '12px',
                      padding: '12px 14px'
                    }}>
                      <div style={{ fontSize: '0.74rem', fontWeight: '800', color: '#38bdf8', marginBottom: '6px' }}>
                        Nearest Water-Level Sensor: {currentGpsAssessment.nearest_station_telemetry.name} (~{currentGpsAssessment.nearest_station_telemetry.distance_km} km)
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                        Canal Water Level: <strong style={{ color: '#fff' }}>{currentGpsAssessment.nearest_station_telemetry.water_level_cm !== null ? `${currentGpsAssessment.nearest_station_telemetry.water_level_cm} cm` : 'Unavailable'}</strong>{' '}
                        (Danger Mark: {currentGpsAssessment.nearest_station_telemetry.danger_water_level_cm} cm) • Surge Rate: {currentGpsAssessment.nearest_station_telemetry.rate_of_rise_cm_h} cm/h
                      </div>
                    </div>
                  )}

                </>
              )}

            </div>
          )}

          {/* TAB 2: MARKED LOCATION */}
          {activeTab === 'marked' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              {!markedPoint && !markedLoading && (
                <div style={{
                  padding: '30px 20px',
                  textAlign: 'center',
                  background: 'rgba(6, 11, 19, 0.6)',
                  borderRadius: '12px',
                  border: '1px dashed rgba(245, 158, 11, 0.3)'
                }}>
                  <MapPin size={36} color="#f59e0b" style={{ margin: '0 auto 12px auto' }} />
                  <div style={{ fontSize: '0.95rem', fontWeight: '800', color: '#fff', marginBottom: '6px' }}>
                    MARK ANY POINT ON THE MAP
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginBottom: '16px', maxWidth: '320px', margin: '0 auto 16px auto' }}>
                    Click the button below, then click any location on the map to pinpoint an exact coordinate and generate an on-demand flood risk assessment.
                  </div>
                  <button
                    onClick={() => setIsMarkModeActive(true)}
                    style={{
                      background: '#f59e0b',
                      color: '#000',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '10px 20px',
                      fontSize: '0.85rem',
                      fontWeight: '800',
                      cursor: 'pointer'
                    }}
                  >
                    SELECT LOCATION ON MAP
                  </button>
                </div>
              )}

              {markedLoading && (
                <div style={{ padding: '40px 20px', textAlign: 'center', color: '#f59e0b' }}>
                  <Crosshair size={32} style={{ animation: 'spin 1.5s infinite linear', margin: '0 auto 12px auto' }} />
                  <div style={{ fontSize: '0.9rem', fontWeight: '800' }}>Evaluating Selected Geographic Locus...</div>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>
                    Reverse-geocoding coordinates & running hydrologic risk engine
                  </div>
                </div>
              )}

              {markedPoint && markedAssessment && (
                <>
                  {/* Marked Point Header */}
                  <div style={{
                    background: 'rgba(6, 11, 19, 0.75)',
                    border: '1px solid rgba(245, 158, 11, 0.35)',
                    borderRadius: '12px',
                    padding: '14px 16px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: '0.68rem', color: '#f59e0b', fontWeight: '800', letterSpacing: '0.05em' }}>
                          SELECTED POINT FOR ASSESSMENT
                        </div>
                        <input
                          type="text"
                          value={markedCustomName}
                          onChange={(e) => setMarkedCustomName(e.target.value)}
                          placeholder="Give this location a custom name..."
                          style={{
                            width: '100%',
                            background: 'rgba(255, 255, 255, 0.06)',
                            border: '1px solid rgba(255, 255, 255, 0.15)',
                            borderRadius: '6px',
                            color: '#fff',
                            fontSize: '0.85rem',
                            fontWeight: '700',
                            padding: '6px 10px',
                            marginTop: '4px',
                            outline: 'none'
                          }}
                        />
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px' }}>
                          {markedAssessment.address?.display_name}
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <button
                          onClick={() => handleSaveLocation(false)}
                          style={{
                            background: 'rgba(245, 158, 11, 0.15)',
                            border: '1px solid #f59e0b',
                            color: '#f59e0b',
                            padding: '6px 10px',
                            borderRadius: '6px',
                            fontSize: '0.72rem',
                            fontWeight: '700',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <Save size={13} /> Save Point
                        </button>

                        <button
                          onClick={() => setIsMarkModeActive(true)}
                          style={{
                            background: 'transparent',
                            border: '1px solid rgba(255, 255, 255, 0.2)',
                            color: '#cbd5e1',
                            padding: '5px 8px',
                            borderRadius: '6px',
                            fontSize: '0.7rem',
                            cursor: 'pointer'
                          }}
                        >
                          Pick Another
                        </button>
                      </div>
                    </div>

                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                      gap: '8px',
                      marginTop: '12px',
                      paddingTop: '10px',
                      borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                      fontSize: '0.72rem',
                      color: '#94a3b8'
                    }}>
                      <div>Latitude: <strong style={{ color: '#fff' }}>{markedPoint.latitude.toFixed(6)}</strong></div>
                      <div>Longitude: <strong style={{ color: '#fff' }}>{markedPoint.longitude.toFixed(6)}</strong></div>
                      <div>Elevation: <strong style={{ color: '#fff' }}>{markedAssessment.elevation_meters} m ASL</strong></div>
                      <div>City/District: <strong style={{ color: '#fff' }}>{markedAssessment.address?.city || markedAssessment.address?.district || 'Urban Basin'}</strong></div>
                    </div>
                  </div>

                  {/* Marked Risk Score Card */}
                  <div style={{
                    background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(6, 11, 19, 0.95))',
                    border: `1px solid ${getScoreColor(markedAssessment.estimated_flood_risk?.score || 0)}`,
                    borderRadius: '14px',
                    padding: '16px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: '800', color: '#94a3b8' }}>
                        ASSESSMENT RESULT AT SELECTED POINT
                      </div>
                      <span style={{
                        fontSize: '0.72rem',
                        fontWeight: '900',
                        color: getScoreColor(markedAssessment.estimated_flood_risk?.score || 0),
                        background: `${getScoreColor(markedAssessment.estimated_flood_risk?.score || 0)}18`,
                        padding: '3px 8px',
                        borderRadius: '6px',
                        border: `1px solid ${getScoreColor(markedAssessment.estimated_flood_risk?.score || 0)}`
                      }}>
                        {markedAssessment.estimated_flood_risk?.level}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '10px' }}>
                      <span style={{ fontSize: '2.5rem', fontWeight: '900', color: getScoreColor(markedAssessment.estimated_flood_risk?.score || 0) }}>
                        {markedAssessment.estimated_flood_risk?.score}
                      </span>
                      <span style={{ fontSize: '1.1rem', color: '#64748b', fontWeight: '700' }}>/ 100</span>
                    </div>

                    <div style={{ fontSize: '0.78rem', color: '#cbd5e1', lineHeight: '1.45', background: 'rgba(255, 255, 255, 0.04)', padding: '10px 12px', borderRadius: '8px' }}>
                      <strong>Assessment:</strong> {markedAssessment.estimated_flood_risk?.explanation}
                    </div>
                  </div>

                  {/* Contributing Factors */}
                  <div style={{
                    background: 'rgba(6, 11, 19, 0.6)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    borderRadius: '12px',
                    padding: '14px 16px'
                  }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: '800', color: '#fff', marginBottom: '10px' }}>
                      Contributing Factors for Marked Coordinate:
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {markedAssessment.estimated_flood_risk?.contributing_factors?.map((f, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.74rem', color: '#cbd5e1' }}>
                          <span style={{ color: '#f59e0b', fontWeight: '800' }}>•</span>
                          <span>{f}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Compare Button shortcut */}
                  <button
                    onClick={() => {
                      setCompareTargetLocation({
                        name: markedCustomName || 'Marked Point',
                        assessment: markedAssessment,
                        coords: markedPoint
                      });
                      setActiveTab('compare');
                    }}
                    style={{
                      background: 'rgba(168, 85, 247, 0.15)',
                      border: '1px solid #a855f7',
                      color: '#c084fc',
                      padding: '10px 16px',
                      borderRadius: '8px',
                      fontSize: '0.8rem',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px'
                    }}
                  >
                    <GitCompare size={15} /> Compare With Current GPS Position
                  </button>
                </>
              )}

            </div>
          )}

          {/* TAB 3: LOCATION COMPARISON FEATURE */}
          {activeTab === 'compare' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ fontSize: '0.85rem', fontWeight: '800', color: '#fff' }}>
                LOCATION FLOOD RISK COMPARISON
              </div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                Compare hydrologic parameters between your live GPS position and marked/saved sectors.
              </div>

              {(!currentGpsAssessment || (!markedAssessment && savedLocations.length === 0)) ? (
                <div style={{ padding: '24px', textAlign: 'center', background: 'rgba(6, 11, 19, 0.5)', borderRadius: '10px', color: '#94a3b8', fontSize: '0.78rem' }}>
                  Please detect your current GPS location and mark a point on the map (or select a saved location) to perform side-by-side comparison.
                </div>
              ) : (
                <>
                  {/* Selector for Target Comparison */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Compare With:</span>
                    <select
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'marked' && markedAssessment) {
                          setCompareTargetLocation({
                            name: markedCustomName || 'Marked Point',
                            assessment: markedAssessment,
                            coords: markedPoint
                          });
                        } else {
                          const found = savedLocations.find(l => String(l.id) === val);
                          if (found) {
                            setCompareTargetLocation({
                              name: found.name,
                              assessment: {
                                estimated_flood_risk: { score: found.risk_score, level: found.risk_level },
                                elevation_meters: found.elevation_m,
                                weather: { rain_mm: 0.0 },
                              },
                              coords: { latitude: found.latitude, longitude: found.longitude }
                            });
                          }
                        }
                      }}
                      style={{
                        background: 'rgba(15, 23, 42, 0.9)',
                        border: '1px solid rgba(255, 255, 255, 0.2)',
                        color: '#fff',
                        borderRadius: '6px',
                        padding: '6px 10px',
                        fontSize: '0.75rem',
                        outline: 'none'
                      }}
                    >
                      {markedAssessment && <option value="marked">Currently Marked Point</option>}
                      {savedLocations.map((loc) => (
                        <option key={loc.id} value={loc.id}>{loc.name} (Saved)</option>
                      ))}
                    </select>
                  </div>

                  {/* Comparison Table */}
                  {(() => {
                    const locB = compareTargetLocation || (markedAssessment ? {
                      name: markedCustomName || 'Marked Point',
                      assessment: markedAssessment,
                      coords: markedPoint
                    } : null);

                    if (!locB) return null;

                    const scoreA = currentGpsAssessment?.estimated_flood_risk?.score || 0;
                    const scoreB = locB.assessment?.estimated_flood_risk?.score || 0;

                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                          <thead>
                            <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.15)', color: '#94a3b8', textAlign: 'left' }}>
                              <th style={{ padding: '8px' }}>Parameter</th>
                              <th style={{ padding: '8px', color: '#00f5ff' }}>Current GPS Location</th>
                              <th style={{ padding: '8px', color: '#f59e0b' }}>{locB.name}</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}>
                              <td style={{ padding: '8px', color: '#94a3b8' }}>Flood Risk Score</td>
                              <td style={{ padding: '8px', fontWeight: '800', color: getScoreColor(scoreA) }}>{scoreA}/100</td>
                              <td style={{ padding: '8px', fontWeight: '800', color: getScoreColor(scoreB) }}>{scoreB}/100</td>
                            </tr>
                            <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}>
                              <td style={{ padding: '8px', color: '#94a3b8' }}>Risk Category</td>
                              <td style={{ padding: '8px', fontWeight: '700', color: getScoreColor(scoreA) }}>{currentGpsAssessment?.estimated_flood_risk?.level}</td>
                              <td style={{ padding: '8px', fontWeight: '700', color: getScoreColor(scoreB) }}>{locB.assessment?.estimated_flood_risk?.level}</td>
                            </tr>
                            <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}>
                              <td style={{ padding: '8px', color: '#94a3b8' }}>Precipitation Rate</td>
                              <td style={{ padding: '8px', color: '#fff' }}>{currentGpsAssessment?.weather?.rain_mm ?? 0} mm/h</td>
                              <td style={{ padding: '8px', color: '#fff' }}>{locB.assessment?.weather?.rain_mm ?? 0} mm/h</td>
                            </tr>
                            <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}>
                              <td style={{ padding: '8px', color: '#94a3b8' }}>Elevation (ASL)</td>
                              <td style={{ padding: '8px', color: '#fff' }}>{currentGpsAssessment?.elevation_meters} m</td>
                              <td style={{ padding: '8px', color: '#fff' }}>{locB.assessment?.elevation_meters} m</td>
                            </tr>
                            <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}>
                              <td style={{ padding: '8px', color: '#94a3b8' }}>Nearest Canal Sensor</td>
                              <td style={{ padding: '8px', color: '#fff' }}>{currentGpsAssessment?.nearest_station_telemetry?.water_level_cm ? `${currentGpsAssessment.nearest_station_telemetry.water_level_cm} cm` : 'Inferred'}</td>
                              <td style={{ padding: '8px', color: '#fff' }}>{locB.assessment?.nearest_station_telemetry?.water_level_cm ? `${locB.assessment.nearest_station_telemetry.water_level_cm} cm` : 'Inferred'}</td>
                            </tr>
                            <tr>
                              <td style={{ padding: '8px', color: '#94a3b8' }}>Data Timestamp</td>
                              <td style={{ padding: '8px', color: '#94a3b8' }}>{gpsData?.timestamp || 'Live'}</td>
                              <td style={{ padding: '8px', color: '#94a3b8' }}>Synchronized</td>
                            </tr>
                          </tbody>
                        </table>

                        {/* Visual Bar Comparison Chart */}
                        <div style={{ background: 'rgba(6, 11, 19, 0.6)', padding: '14px', borderRadius: '10px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                          <div style={{ fontSize: '0.72rem', fontWeight: '800', color: '#fff', marginBottom: '8px' }}>
                            VISUAL RISK INDEX COMPARISON
                          </div>

                          <div style={{ marginBottom: '8px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: '#00f5ff', marginBottom: '3px' }}>
                              <span>Current Location: {currentGpsAssessment?.address?.city || 'My Device'}</span>
                              <span>{scoreA}/100</span>
                            </div>
                            <div style={{ height: '8px', background: 'rgba(255, 255, 255, 0.1)', borderRadius: '4px', overflow: 'hidden' }}>
                              <div style={{ width: `${scoreA}%`, height: '100%', background: '#00f5ff' }} />
                            </div>
                          </div>

                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: '#f59e0b', marginBottom: '3px' }}>
                              <span>Comparison Target: {locB.name}</span>
                              <span>{scoreB}/100</span>
                            </div>
                            <div style={{ height: '8px', background: 'rgba(255, 255, 255, 0.1)', borderRadius: '4px', overflow: 'hidden' }}>
                              <div style={{ width: `${scoreB}%`, height: '100%', background: '#f59e0b' }} />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </>
              )}

            </div>
          )}

          {/* TAB 4: SAVED & MONITORED LOCATIONS */}
          {activeTab === 'saved' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: '800', color: '#fff' }}>
                  MY ASSESSED LOCATIONS ({savedLocations.length})
                </div>
                <button
                  onClick={loadSavedLocations}
                  style={{ background: 'transparent', border: 'none', color: '#00f5ff', fontSize: '0.72rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <RefreshCw size={12} /> Reload
                </button>
              </div>

              {savedLocations.length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', background: 'rgba(6, 11, 19, 0.5)', borderRadius: '10px', color: '#94a3b8', fontSize: '0.78rem' }}>
                  No saved locations yet. Detect your GPS location or mark a point on the map and click "Save Location".
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {savedLocations.map((loc) => (
                    <div
                      key={loc.id}
                      onClick={() => {
                        if (mapInstanceRef.current) {
                          mapInstanceRef.current.flyTo([loc.latitude, loc.longitude], 15);
                        }
                      }}
                      style={{
                        background: 'rgba(6, 11, 19, 0.7)',
                        border: '1px solid rgba(255, 255, 255, 0.1)',
                        borderRadius: '10px',
                        padding: '10px 14px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        cursor: 'pointer',
                        transition: 'border-color 0.2s ease'
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '0.85rem', fontWeight: '800', color: '#fff' }}>{loc.name}</span>
                          {loc.is_gps_origin && (
                            <span style={{ fontSize: '0.62rem', background: 'rgba(0, 245, 255, 0.15)', color: '#00f5ff', padding: '1px 5px', borderRadius: '4px' }}>
                              GPS
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '2px' }}>
                          Lat: {loc.latitude.toFixed(4)}, Lon: {loc.longitude.toFixed(4)} • Elev: {loc.elevation_m}m
                        </div>
                        {loc.address && (
                          <div style={{ fontSize: '0.68rem', color: '#64748b', marginTop: '2px', maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {loc.address}
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '0.85rem', fontWeight: '900', color: getScoreColor(loc.risk_score || 0) }}>
                            {loc.risk_score}/100
                          </div>
                          <div style={{ fontSize: '0.65rem', color: '#94a3b8' }}>{loc.risk_level}</div>
                        </div>

                        <button
                          onClick={(e) => handleDeleteSavedLocation(loc.id, e)}
                          title="Remove saved location"
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#ef4444',
                            cursor: 'pointer',
                            padding: '4px'
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>

      </div>

    </div>
  );
}
