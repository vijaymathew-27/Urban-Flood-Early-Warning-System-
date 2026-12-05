import React, { useState, useEffect } from 'react';
import {
  Search,
  MapPin,
  Navigation,
  Star,
  Trash2,
  Plus,
  CloudRain,
  Compass,
  AlertTriangle,
  ExternalLink,
  ShieldAlert,
  Droplets,
  Layers
} from 'lucide-react';
import { api } from '../services/api';

export default function GlobalLocationIntelligenceBar({
  onSelectLocation = () => {},
  selectedLocation = null,
  onOpenLiveLocation = () => {},
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [userLocations, setUserLocations] = useState([]);
  
  // GPS State
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsAnalysis, setGpsAnalysis] = useState(null);
  const [gpsError, setGpsError] = useState(null);

  // Fetch saved custom locations
  const fetchUserLocations = async () => {
    try {
      const locs = await api.getUserMonitoredLocations();
      setUserLocations(locs || []);
    } catch (err) {
      console.error('Failed to load user locations:', err);
    }
  };

  useEffect(() => {
    fetchUserLocations();
  }, []);

  // Global Nominatim Search
  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim() || searchQuery.length < 2) return;
    try {
      setIsSearching(true);
      const res = await api.searchLocations(searchQuery);
      setSearchResults(res?.results || []);
    } catch (err) {
      console.error('Search error:', err);
    } finally {
      setIsSearching(false);
    }
  };

  // Device GPS Location Trigger
  const handleRequestLiveGps = () => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const analysis = await api.getLiveGpsAnalysis(lat, lon);
          setGpsAnalysis(analysis);
          onSelectLocation({
            id: 'gps_live',
            name: `My Current Device Location`,
            latitude: lat,
            longitude: lon,
            elevation: analysis?.elevation_meters,
            is_gps: true,
          });
        } catch (err) {
          setGpsError('Failed to fetch surrounding flood telemetry.');
        } finally {
          setGpsLoading(false);
        }
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(err.message || 'Permission to access location was denied.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Save current search result to monitored locations
  const handleSaveLocation = async (item) => {
    try {
      await api.addUserMonitoredLocation({
        name: item.display_name.split(',')[0],
        latitude: item.latitude,
        longitude: item.longitude,
        elevation_m: 900.0,
        risk_score: 20.0,
        risk_level: 'LOW',
        is_favorite: true,
      });
      fetchUserLocations();
    } catch (err) {
      alert(`Failed to save location: ${err.message}`);
    }
  };

  // Delete saved location
  const handleDeleteLocation = async (id, e) => {
    e.stopPropagation();
    try {
      await api.deleteUserMonitoredLocation(id);
      fetchUserLocations();
    } catch (err) {
      alert(`Failed to remove location: ${err.message}`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '16px' }}>
      
      {/* Search Bar & GPS Trigger Row */}
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
        
        {/* Global Search Form */}
        <form onSubmit={handleSearch} style={{ flex: 1, minWidth: '280px', display: 'flex', position: 'relative' }}>
          <input
            type="text"
            placeholder="Search worldwide countries, cities, districts, neighborhoods, or streets..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              background: 'rgba(15, 23, 42, 0.85)',
              border: '1px solid rgba(0, 245, 255, 0.3)',
              borderRadius: '10px',
              padding: '10px 16px 10px 38px',
              color: '#fff',
              fontSize: '0.82rem',
              outline: 'none',
              backdropFilter: 'blur(8px)',
            }}
          />
          <Search size={16} color="#00f5ff" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
          <button
            type="submit"
            disabled={isSearching}
            style={{
              position: 'absolute',
              right: '6px',
              top: '50%',
              transform: 'translateY(-50%)',
              background: '#00f5ff',
              color: '#060b13',
              border: 'none',
              borderRadius: '6px',
              padding: '6px 12px',
              fontSize: '0.75rem',
              fontWeight: '700',
              cursor: 'pointer',
            }}
          >
            {isSearching ? 'Searching...' : 'Explore'}
          </button>
        </form>

        {/* Live GPS Locate Button */}
        <button
          onClick={onOpenLiveLocation}
          style={{
            background: 'linear-gradient(135deg, #00f5ff, #0284c7)',
            border: '1px solid rgba(0, 245, 255, 0.4)',
            color: '#060b13',
            borderRadius: '10px',
            padding: '10px 16px',
            fontSize: '0.8rem',
            fontWeight: '800',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 0 16px rgba(0, 245, 255, 0.35)'
          }}
        >
          <Navigation size={15} />
          DETECT PRECISE LIVE GPS & RISK
        </button>

      </div>

      {/* GPS Error Alert */}
      {gpsError && (
        <div style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid #ef4444', borderRadius: '8px', padding: '8px 12px', fontSize: '0.75rem', color: '#ef4444' }}>
          {gpsError}
        </div>
      )}

      {/* Live GPS Surrounding Telemetry Card */}
      {gpsAnalysis && (
        <div style={{ background: 'rgba(6, 11, 19, 0.95)', border: '1px solid #00f5ff', borderRadius: '12px', padding: '16px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '14px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#00f5ff', fontSize: '0.85rem', fontWeight: '800' }}>
              <Navigation size={15} /> SURROUNDING GPS FLOOD INTELLIGENCE
            </div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '2px' }}>
              Coords: {gpsAnalysis.device_coordinates.latitude.toFixed(4)}, {gpsAnalysis.device_coordinates.longitude.toFixed(4)} • Elevation: {gpsAnalysis.elevation_meters}m
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>LIVE PRECIPITATION</div>
              <div style={{ fontSize: '1.05rem', fontWeight: '800', color: '#fff' }}>
                {gpsAnalysis.weather.rain_mm} mm/h
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>ESTIMATED SURROUNDING RISK</div>
              <div style={{ fontSize: '1.05rem', fontWeight: '800', color: gpsAnalysis.estimated_flood_risk.score > 60 ? '#ef4444' : '#22c55e' }}>
                {gpsAnalysis.estimated_flood_risk.level} ({gpsAnalysis.estimated_flood_risk.score}/100)
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Search Results Dropdown List */}
      {searchResults.length > 0 && (
        <div style={{ background: 'rgba(15, 23, 42, 0.95)', border: '1px solid rgba(0, 245, 255, 0.3)', borderRadius: '10px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px', zIndex: 20 }}>
          <div style={{ fontSize: '0.72rem', color: '#00f5ff', fontWeight: '700', padding: '4px 8px' }}>SEARCH RESULTS:</div>
          {searchResults.map((item, idx) => (
            <div
              key={idx}
              onClick={() => {
                onSelectLocation({
                  name: item.display_name.split(',')[0],
                  latitude: item.latitude,
                  longitude: item.longitude,
                  display_name: item.display_name,
                });
                setSearchResults([]);
              }}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '8px 12px',
                borderRadius: '6px',
                cursor: 'pointer',
                background: 'rgba(255, 255, 255, 0.04)',
                fontSize: '0.78rem',
                color: '#e2e8f0',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MapPin size={14} color="#00f5ff" />
                <span>{item.display_name}</span>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleSaveLocation(item);
                }}
                style={{ background: 'rgba(0, 245, 255, 0.15)', border: '1px solid #00f5ff', color: '#00f5ff', padding: '3px 8px', borderRadius: '4px', fontSize: '0.7rem', cursor: 'pointer' }}
              >
                + Monitor
              </button>
            </div>
          ))}
        </div>
      )}

      {/* User Monitored Saved Locations Pills */}
      {userLocations.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
          <span style={{ fontSize: '0.72rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>Monitored Sectors:</span>
          {userLocations.map((loc) => {
            const isSelected = selectedLocation?.name === loc.name;
            return (
              <div
                key={loc.id}
                onClick={() => onSelectLocation(loc)}
                style={{
                  background: isSelected ? 'rgba(0, 245, 255, 0.2)' : 'rgba(15, 23, 42, 0.7)',
                  border: isSelected ? '1px solid #00f5ff' : '1px solid rgba(255, 255, 255, 0.1)',
                  padding: '4px 10px',
                  borderRadius: '16px',
                  fontSize: '0.75rem',
                  color: isSelected ? '#00f5ff' : '#cbd5e1',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap'
                }}
              >
                <Star size={12} color="#eab308" />
                <span>{loc.name}</span>
                <Trash2
                  size={12}
                  color="#94a3b8"
                  onClick={(e) => handleDeleteLocation(loc.id, e)}
                  style={{ cursor: 'pointer', marginLeft: '4px' }}
                />
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}
