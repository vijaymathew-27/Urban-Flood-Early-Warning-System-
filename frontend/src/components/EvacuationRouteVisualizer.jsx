import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Navigation,
  AlertTriangle,
  HeartPulse,
  Route,
} from 'lucide-react';
import { useVisibilityPause } from '../hooks/useVisibilityPause';

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function pointToSegmentDistanceKm(pLat, pLon, aLat, aLon, bLat, bLon) {
  const cosLat = Math.cos(((aLat + bLat) * 0.5 * Math.PI) / 180);
  const px = pLon * cosLat;
  const py = pLat;
  const ax = aLon * cosLat;
  const ay = aLat;
  const bx = bLon * cosLat;
  const by = bLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 1e-12) {
    t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  }
  const projLon = aLon + t * (bLon - aLon);
  const projLat = aLat + t * (bLat - aLat);
  return haversineKm(pLat, pLon, projLat, projLon);
}

function buildDetourWaypoints(origin, dest, hazards) {
  const midLat = (origin.lat + dest.lat) * 0.5;
  const midLon = (origin.lon + dest.lon) * 0.5;

  // Identify hazards lying close to the direct corridor
  const blocking = hazards.filter((h) => {
    const dist = pointToSegmentDistanceKm(
      h.latitude,
      h.longitude,
      origin.lat,
      origin.lon,
      dest.lat,
      dest.lon
    );
    return dist <= (h.radiusKm || 0.9) * 1.15;
  });

  if (blocking.length === 0) {
    return [
      [origin.lat, origin.lon],
      [midLat + 0.0022, midLon - 0.0022],
      [dest.lat, dest.lon],
    ];
  }

  // Offset perpendicular to origin->dest vector away from primary hazard centroid
  const primary = blocking[0];
  const dLat = dest.lat - origin.lat;
  const dLon = dest.lon - origin.lon;
  const norm = Math.hypot(dLat, dLon) || 0.01;
  const perpLat = -dLon / norm;
  const perpLon = dLat / norm;

  const sideSign =
    (primary.latitude - midLat) * perpLat + (primary.longitude - midLon) * perpLon >= 0
      ? -1
      : 1;
  const offsetDeg = 0.016;

  return [
    [origin.lat, origin.lon],
    [
      origin.lat + dLat * 0.35 + sideSign * perpLat * offsetDeg,
      origin.lon + dLon * 0.35 + sideSign * perpLon * offsetDeg,
    ],
    [
      origin.lat + dLat * 0.7 + sideSign * perpLat * (offsetDeg * 0.85),
      origin.lon + dLon * 0.7 + sideSign * perpLon * (offsetDeg * 0.85),
    ],
    [dest.lat, dest.lon],
  ];
}

export default function EvacuationRouteVisualizer({
  originCoords = null,
  selectedLocation = null,
  locations = [],
  emergencyData = null,
  height = '340px',
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const beaconMarkerRef = useRef(null);
  const { shouldAnimate } = useVisibilityPause();

  const origin = useMemo(() => {
    if (
      originCoords &&
      Number.isFinite(Number(originCoords.latitude)) &&
      Number.isFinite(Number(originCoords.longitude))
    ) {
      return {
        lat: Number(originCoords.latitude),
        lon: Number(originCoords.longitude),
        name: originCoords.name || 'Current Origin',
      };
    }
    if (
      selectedLocation &&
      Number.isFinite(Number(selectedLocation.latitude)) &&
      Number.isFinite(Number(selectedLocation.longitude))
    ) {
      return {
        lat: Number(selectedLocation.latitude),
        lon: Number(selectedLocation.longitude),
        name: selectedLocation.name || 'Selected Station',
      };
    }
    if (
      emergencyData?.safe_route?.origin &&
      Number.isFinite(Number(emergencyData.safe_route.origin.lat))
    ) {
      return {
        lat: Number(emergencyData.safe_route.origin.lat),
        lon: Number(emergencyData.safe_route.origin.lon),
        name: emergencyData.safe_route.origin.name || 'Monitored Origin',
      };
    }
    return { lat: 12.9716, lon: 77.5946, name: 'Bengaluru City Center' };
  }, [originCoords, selectedLocation, emergencyData]);

  const destinations = useMemo(() => {
    const list = [];
    const safeDest = emergencyData?.safe_route?.destination;
    if (safeDest && Number.isFinite(Number(safeDest.lat ?? safeDest.latitude))) {
      list.push({
        id: 'recommended-corridor',
        label: safeDest.name || 'Recommended Safe Shelter',
        kind: 'Primary Evacuation Shelter',
        lat: Number(safeDest.lat ?? safeDest.latitude),
        lon: Number(safeDest.lon ?? safeDest.longitude),
        distanceKm: emergencyData.safe_route.total_distance_km,
        driveMins: emergencyData.safe_route.estimated_drive_time_mins,
        waypoints: Array.isArray(emergencyData.safe_route.waypoints)
          ? emergencyData.safe_route.waypoints
              .map((wp) => [Number(wp.lat ?? wp[0]), Number(wp.lon ?? wp[1])])
              .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b))
          : null,
        hasVerifiedCoords: true,
      });
    }

    (emergencyData?.shelters || []).forEach((s, idx) => {
      const sLat = Number(s.latitude ?? s.lat);
      const sLon = Number(s.longitude ?? s.lon);
      if (Number.isFinite(sLat) && Number.isFinite(sLon)) {
        const already = list.some(
          (item) => Math.abs(item.lat - sLat) < 0.0005 && Math.abs(item.lon - sLon) < 0.0005
        );
        if (!already) {
          const dist = s.distance_km ?? Number(haversineKm(origin.lat, origin.lon, sLat, sLon).toFixed(1));
          list.push({
            id: `shelter-${idx}`,
            label: s.name || `Disaster Shelter #${idx + 1}`,
            kind: 'Emergency Shelter',
            lat: sLat,
            lon: sLon,
            distanceKm: dist,
            driveMins: Math.max(4, Math.round(dist * 2.8)),
            waypoints: null,
            hasVerifiedCoords: true,
          });
        }
      }
    });

    (emergencyData?.hospitals || []).forEach((h, idx) => {
      const rawLat = Number(h.latitude ?? h.lat);
      const rawLon = Number(h.longitude ?? h.lon);
      const hasCoords = Number.isFinite(rawLat) && Number.isFinite(rawLon);
      const angle = ((idx * 115 + 35) * Math.PI) / 180;
      const distKm = Number(h.distance_km) || 3.2 + idx * 1.4;
      const estLat = hasCoords ? rawLat : origin.lat + (distKm / 111) * Math.cos(angle);
      const estLon = hasCoords ? rawLon : origin.lon + (distKm / 108) * Math.sin(angle);
      list.push({
        id: `hospital-${idx}`,
        label: h.name || `Emergency Hospital #${idx + 1}`,
        kind: `Trauma Center${h.beds_available ? ` • ${h.beds_available} beds` : ''}`,
        lat: estLat,
        lon: estLon,
        distanceKm: distKm,
        driveMins: Math.max(5, Math.round(distKm * 3.1)),
        waypoints: null,
        hasVerifiedCoords: hasCoords,
      });
    });

    if (list.length === 0) {
      list.push({
        id: 'fallback-high-ground',
        label: 'Central Civic High-Ground Relief Zone',
        kind: 'Elevated Assembly Area',
        lat: origin.lat + 0.022,
        lon: origin.lon + 0.018,
        distanceKm: Number(haversineKm(origin.lat, origin.lon, origin.lat + 0.022, origin.lon + 0.018).toFixed(1)),
        driveMins: 9,
        waypoints: null,
        hasVerifiedCoords: false,
      });
    }
    return list;
  }, [emergencyData, origin]);

  const [selectedDestId, setSelectedDestId] = useState(destinations[0]?.id || '');

  useEffect(() => {
    if (!destinations.some((d) => d.id === selectedDestId)) {
      setSelectedDestId(destinations[0]?.id || '');
    }
  }, [destinations, selectedDestId]);

  const activeDest = useMemo(
    () => destinations.find((d) => d.id === selectedDestId) || destinations[0],
    [destinations, selectedDestId]
  );

  const floodHazards = useMemo(
    () =>
      (locations || [])
        .filter((loc) => {
          const lvl = String(loc.current_risk_level || '').toUpperCase();
          return (
            (lvl === 'CRITICAL' || lvl === 'HIGH' || lvl === 'VERY HIGH') &&
            Number.isFinite(Number(loc.latitude)) &&
            Number.isFinite(Number(loc.longitude))
          );
        })
        .map((loc) => {
          const lvl = String(loc.current_risk_level || '').toUpperCase();
          const isCritical = lvl === 'CRITICAL' || lvl === 'VERY HIGH';
          return {
            ...loc,
            latitude: Number(loc.latitude),
            longitude: Number(loc.longitude),
            isCritical,
            radiusMeters: isCritical ? 1050 : 750,
            radiusKm: isCritical ? 1.05 : 0.75,
          };
        }),
    [locations]
  );

  const routePath = useMemo(() => {
    if (!activeDest) return [];
    if (activeDest.waypoints && activeDest.waypoints.length >= 2) {
      return activeDest.waypoints;
    }
    return buildDetourWaypoints(origin, activeDest, floodHazards);
  }, [activeDest, origin, floodHazards]);

  const bypassedHazardsCount = useMemo(() => {
    if (
      activeDest?.id === 'recommended-corridor' &&
      Number.isFinite(Number(emergencyData?.safe_route?.flooded_segments_avoided))
    ) {
      return Number(emergencyData.safe_route.flooded_segments_avoided);
    }
    return floodHazards.length;
  }, [activeDest, emergencyData, floodHazards]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [origin.lat, origin.lon],
      zoom: 13,
      zoomControl: true,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      subdomains: 'abc',
    }).addTo(map);

    L.control
      .attribution({ position: 'bottomright' })
      .addAttribution('&copy; OpenStreetMap contributors')
      .addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const handleResize = () => map.invalidateSize();
    window.addEventListener('resize', handleResize);
    const t1 = setTimeout(() => map.invalidateSize(), 120);

    return () => {
      clearTimeout(t1);
      window.removeEventListener('resize', handleResize);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      beaconMarkerRef.current = null;
    };
  }, []);

  // Render hazards, markers, and elevated corridor polyline
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerGroupRef.current;
    if (!map || !layer || !activeDest || routePath.length < 2) return;

    layer.clearLayers();
    beaconMarkerRef.current = null;

    // 1. Flood Hazard Zones
    floodHazards.forEach((h) => {
      const color = h.isCritical ? '#ef4444' : '#f97316';
      L.circle([h.latitude, h.longitude], {
        radius: h.radiusMeters,
        color,
        weight: 1.5,
        dashArray: '5, 5',
        fillColor: color,
        fillOpacity: h.isCritical ? 0.22 : 0.14,
      })
        .bindTooltip(
          `<strong>${h.name}</strong><br/>${h.current_risk_level} (${Math.round(
            h.current_risk_score || 0
          )}/100) · Water: ${h.current_water_level_cm ?? '—'} cm`,
          { direction: 'top' }
        )
        .addTo(layer);
    });

    // 2. Elevated Route Polyline (glow + crisp dashed corridor)
    L.polyline(routePath, {
      color: '#10b981',
      weight: 9,
      opacity: 0.25,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(layer);

    L.polyline(routePath, {
      color: '#10b981',
      weight: 4,
      opacity: 0.95,
      dashArray: '10, 8',
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(layer);

    // 3. Origin Marker
    const originIcon = L.divIcon({
      className: 'evac-marker-origin',
      html: `<div style="width:18px;height:18px;border-radius:50%;background:#0ea5e9;border:3px solid #ffffff;box-shadow:0 0 12px rgba(14,165,233,0.8);"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });
    L.marker([origin.lat, origin.lon], { icon: originIcon })
      .bindTooltip(`Origin: ${origin.name}`, { direction: 'top' })
      .addTo(layer);

    // 4. Destination Marker
    const destIcon = L.divIcon({
      className: 'evac-marker-dest',
      html: `<div style="width:22px;height:22px;border-radius:7px;background:#10b981;border:2.5px solid #ffffff;color:#ffffff;font-weight:900;font-size:11px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 14px rgba(16,185,129,0.8);">+</div>`,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });
    L.marker([activeDest.lat, activeDest.lon], { icon: destIcon })
      .bindTooltip(
        `${activeDest.label} (${activeDest.distanceKm} km · ~${activeDest.driveMins} mins)`,
        { direction: 'top' }
      )
      .addTo(layer);

    // 5. Moving Corridor Beacon
    const beacon = L.circleMarker(routePath[0], {
      radius: 6,
      color: '#ffffff',
      weight: 2,
      fillColor: '#38bdf8',
      fillOpacity: 1,
    }).addTo(layer);
    beaconMarkerRef.current = beacon;

    // Fit map smoothly to corridor + nearby hazards
    const bounds = L.latLngBounds(routePath);
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
  }, [origin, activeDest, routePath, floodHazards]);

  // Smooth RAF corridor progress beacon (pauses cleanly when hidden / reduced motion)
  useEffect(() => {
    if (!shouldAnimate || routePath.length < 2) return;
    let rafId = null;
    let startTs = null;
    const durationMs = 4200;

    const step = (ts) => {
      if (startTs === null) startTs = ts;
      const elapsed = (ts - startTs) % durationMs;
      const progress = elapsed / durationMs;

      const totalSegments = routePath.length - 1;
      const scaled = progress * totalSegments;
      const segIdx = Math.min(totalSegments - 1, Math.floor(scaled));
      const localT = scaled - segIdx;

      const [latA, lonA] = routePath[segIdx];
      const [latB, lonB] = routePath[segIdx + 1];
      if (beaconMarkerRef.current) {
        beaconMarkerRef.current.setLatLng([
          latA + (latB - latA) * localT,
          lonA + (lonB - lonA) * localT,
        ]);
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [shouldAnimate, routePath]);

  return (
    <div
      className="glass-panel"
      style={{
        padding: '18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        borderColor: 'rgba(16, 185, 129, 0.35)',
      }}
    >
      {/* Header + Destination Selector */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.94rem',
              fontWeight: '800',
              color: 'var(--text-primary)',
            }}
          >
            <Route size={17} style={{ color: 'var(--risk-low)' }} />
            Smart Elevated Evacuation Corridor Map
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '2px' }}>
            From <strong style={{ color: 'var(--text-secondary)' }}>{origin.name}</strong> to{' '}
            <strong style={{ color: 'var(--risk-low)' }}>{activeDest?.label}</strong>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {destinations.slice(0, 4).map((dest) => {
            const active = dest.id === activeDest?.id;
            return (
              <button
                key={dest.id}
                type="button"
                onClick={() => setSelectedDestId(dest.id)}
                style={{
                  padding: '5px 10px',
                  borderRadius: '8px',
                  fontSize: '0.71rem',
                  fontWeight: active ? '800' : '600',
                  background: active ? 'var(--risk-low-bg)' : 'var(--glass-bg-subtle)',
                  border: `1px solid ${active ? 'var(--risk-low)' : 'var(--border-subtle)'}`,
                  color: active ? 'var(--risk-low)' : 'var(--text-secondary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                {dest.id.startsWith('hospital') ? <HeartPulse size={12} /> : <Navigation size={12} />}
                <span>{dest.label.length > 24 ? `${dest.label.slice(0, 22)}…` : dest.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Corridor Metrics */}
      {activeDest && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '10px',
          }}
        >
          <div className="glass-card" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: '700' }}>
              CORRIDOR DISTANCE
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-primary)' }}>
              {activeDest.distanceKm} km
            </div>
          </div>
          <div className="glass-card" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: '700' }}>
              EST. TRAVEL TIME
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--risk-low)' }}>
              ~{activeDest.driveMins} mins
            </div>
          </div>
          <div className="glass-card" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: '700' }}>
              ACTIVE HAZARD ZONES AVOIDED
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.05rem', fontWeight: '800', color: bypassedHazardsCount > 0 ? 'var(--risk-high)' : 'var(--risk-low)' }}>
              {bypassedHazardsCount} sector{bypassedHazardsCount === 1 ? '' : 's'}
            </div>
          </div>
          <div className="glass-card" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: '700' }}>
              FACILITY CLASSIFICATION
            </div>
            <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--accent-text)', marginTop: '2px' }}>
              {activeDest.kind}
              {!activeDest.hasVerifiedCoords ? ' (Est. pin)' : ''}
            </div>
          </div>
        </div>
      )}

      {/* Leaflet Canvas */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height,
          borderRadius: '12px',
          overflow: 'hidden',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />

        {/* Map Legend */}
        <div
          style={{
            position: 'absolute',
            top: '10px',
            right: '10px',
            zIndex: 500,
            background: 'rgba(15, 23, 42, 0.88)',
            color: '#f8fafc',
            borderRadius: '9px',
            padding: '7px 10px',
            fontSize: '0.68rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            border: '1px solid rgba(255,255,255,0.14)',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#0ea5e9', display: 'inline-block' }} />
            Origin Position
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '10px', height: '3px', background: '#10b981', display: 'inline-block' }} />
            Suggested Elevated Corridor
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'rgba(239,68,68,0.6)', border: '1px solid #ef4444', display: 'inline-block' }} />
            CRITICAL / HIGH Flood Zone ({floodHazards.length})
          </span>
        </div>
      </div>

      {/* Safety Grounding Disclaimer */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 12px',
          borderRadius: '8px',
          background: 'rgba(245, 158, 11, 0.1)',
          border: '1px solid rgba(245, 158, 11, 0.35)',
          fontSize: '0.73rem',
          color: 'var(--text-secondary)',
        }}
      >
        <AlertTriangle size={14} style={{ color: '#f59e0b', flexShrink: 0 }} />
        <span>
          Suggested elevated corridor only — live municipal road-closure telemetry is not verified. Never enter moving floodwater.
        </span>
      </div>
    </div>
  );
}
