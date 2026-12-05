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
      setGpsError(null);
      fetchUserLocations();
    } catch (err) {
      setGpsError(`Failed to save location: ${err.message}`);
    }
  };

  // Delete saved location
  const handleDeleteLocation = async (id, e) => {
    e.stopPropagation();
    try {
      await api.deleteUserMonitoredLocation(id);
      setGpsError(null);
      fetchUserLocations();
    } catch (err) {
      setGpsError(`Failed to remove location: ${err.message}`);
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
            className="glass-input"
            style={{
              padding: '10px 84px 10px 38px',
              borderRadius: '10px',
              borderColor: 'var(--glass-accent-border)',
            }}
          />
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--accent-text)',
            }}
          />
          <button
            type="submit"
            disabled={isSearching}
            className="glass-btn-primary"
            style={{
              position: 'absolute',
              right: '6px',
              top: '50%',
              transform: 'translateY(-50%)',
              borderRadius: '6px',
              padding: '6px 12px',
              fontSize: '0.75rem',
            }}
          >
            {isSearching ? 'Searching...' : 'Explore'}
          </button>
        </form>

        {/* Live GPS Locate Button */}
        <button
          onClick={onOpenLiveLocation}
          className="glass-btn-primary"
          style={{
            borderRadius: '10px',
            padding: '10px 16px',
            fontSize: '0.8rem',
          }}
        >
          <Navigation size={15} />
          LIVE LOCATION FLOOD ANALYSIS
        </button>
      </div>

      {/* GPS / Action Error Alert */}
      {gpsError && (
        <div
          style={{
            background: 'rgba(239, 68, 68, 0.14)',
            border: '1px solid #ef4444',
            borderRadius: '8px',
            padding: '8px 12px',
            fontSize: '0.75rem',
            color: 'var(--risk-critical)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{gpsError}</span>
          <button
            type="button"
            onClick={() => setGpsError(null)}
            style={{ color: 'var(--risk-critical)', fontWeight: '700', fontSize: '0.72rem' }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Live GPS Surrounding Telemetry Card */}
      {gpsAnalysis && (
        <div
          className="glass-panel"
          style={{
            borderColor: 'var(--accent-primary)',
            padding: '16px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--accent-text)', fontSize: '0.85rem', fontWeight: '800' }}>
              <Navigation size={15} /> SURROUNDING GPS FLOOD INTELLIGENCE
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              Coords: {gpsAnalysis.device_coordinates.latitude.toFixed(4)}, {gpsAnalysis.device_coordinates.longitude.toFixed(4)} • Elevation: {gpsAnalysis.elevation_meters}m
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>LIVE PRECIPITATION</div>
              <div style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                {gpsAnalysis.weather.rain_mm} mm/h
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>ESTIMATED SURROUNDING RISK</div>
              <div style={{ fontSize: '1.05rem', fontWeight: '800', color: gpsAnalysis.estimated_flood_risk.score > 60 ? 'var(--risk-critical)' : 'var(--risk-low)' }}>
                {gpsAnalysis.estimated_flood_risk.level} ({gpsAnalysis.estimated_flood_risk.score}/100)
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Search Results Dropdown List */}
      {searchResults.length > 0 && (
        <div
          className="glass-panel"
          style={{
            background: 'var(--glass-bg-strong)',
            borderColor: 'var(--glass-accent-border)',
            padding: '8px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            zIndex: 20,
          }}
        >
          <div style={{ fontSize: '0.72rem', color: 'var(--accent-text)', fontWeight: '700', padding: '4px 8px' }}>
            SEARCH RESULTS:
          </div>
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
                background: 'var(--glass-bg-subtle)',
                fontSize: '0.78rem',
                color: 'var(--text-primary)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MapPin size={14} style={{ color: 'var(--accent-text)' }} />
                <span>{item.display_name}</span>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleSaveLocation(item);
                }}
                style={{
                  background: 'var(--accent-soft)',
                  border: '1px solid var(--accent-primary)',
                  color: 'var(--accent-text)',
                  padding: '3px 8px',
                  borderRadius: '4px',
                  fontSize: '0.7rem',
                  cursor: 'pointer',
                }}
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
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Monitored Sectors:</span>
          {userLocations.map((loc) => {
            const isSelected = selectedLocation?.name === loc.name;
            return (
              <div
                key={loc.id}
                onClick={() => onSelectLocation(loc)}
                style={{
                  background: isSelected ? 'var(--accent-soft)' : 'var(--glass-bg)',
                  border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  padding: '4px 10px',
                  borderRadius: '8px',
                  fontSize: '0.75rem',
                  color: isSelected ? 'var(--accent-text)' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                }}
              >
                <Star size={12} color="#eab308" />
                <span>{loc.name}</span>
                <Trash2
                  size={12}
                  style={{ color: 'var(--text-muted)', cursor: 'pointer', marginLeft: '4px' }}
                  onClick={(e) => handleDeleteLocation(loc.id, e)}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
