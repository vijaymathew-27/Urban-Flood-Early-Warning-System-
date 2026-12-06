import React, { useState, useEffect } from 'react';
import {
  LifeBuoy,
  PhoneCall,
  Navigation,
  ShieldCheck,
  HeartPulse,
} from 'lucide-react';
import { api } from '../services/api';
import EvacuationRouteVisualizer from './EvacuationRouteVisualizer';

export default function EmergencyAssistanceView({
  selectedLocation = null,
  locations = [],
}) {
  const [emergencyData, setEmergencyData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchEmergency = async () => {
      try {
        setLoading(true);
        const lat = selectedLocation?.latitude || 12.9716;
        const lon = selectedLocation?.longitude || 77.5946;
        const data = await api.getEmergencyIntelligence(lat, lon);
        if (active) {
          setEmergencyData(data);
          setLoading(false);
        }
      } catch (err) {
        console.error('Failed to load emergency intelligence:', err);
        if (active) setLoading(false);
      }
    };
    fetchEmergency();
    return () => { active = false; };
  }, [selectedLocation]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Banner */}
      <div
        className="glass-panel"
        style={{
          border: '1px solid rgba(239, 68, 68, 0.45)',
          padding: '22px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--risk-critical)', fontWeight: '800', fontSize: '1.2rem' }}>
            <LifeBuoy size={22} />
            EMERGENCY RESPONSE & SAFE ROUTE INTELLIGENCE
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Active elevation routing bypassing flooded street sectors, emergency trauma care units, and disaster shelters.
          </div>
        </div>
      </div>

      {loading && !emergencyData ? (
        <div className="glass-panel" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
          Computing safe evacuation routes and trauma unit capacities...
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <EvacuationRouteVisualizer
            selectedLocation={selectedLocation}
            locations={locations}
            emergencyData={emergencyData}
            height="340px"
          />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
            {/* Safe Evacuation Route Card */}
            <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
              <div>
                <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Navigation size={18} style={{ color: 'var(--accent-text)' }} /> Recommended Flood-Bypass Route
                </div>

                {emergencyData?.safe_route && (
                  <div className="glass-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Destination Facility:</span>
                      <strong style={{ color: 'var(--accent-text)', fontSize: '0.82rem', textAlign: 'right' }}>
                        {emergencyData.safe_route.destination.name}
                      </strong>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div className="glass-panel" style={{ padding: '10px', borderRadius: '8px' }}>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700' }}>DISTANCE</div>
                        <div className="tabular-nums" style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                          {emergencyData.safe_route.total_distance_km} km
                        </div>
                      </div>
                      <div className="glass-panel" style={{ padding: '10px', borderRadius: '8px' }}>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: '700' }}>EST. TRAVEL TIME</div>
                        <div className="tabular-nums" style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--risk-low)' }}>
                          {emergencyData.safe_route.estimated_drive_time_mins} mins
                        </div>
                      </div>
                    </div>

                    <div style={{ background: 'var(--risk-low-bg)', border: '1px solid var(--risk-low)', color: 'var(--risk-low)', padding: '8px 12px', borderRadius: '8px', fontSize: '0.74rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <ShieldCheck size={16} />
                      <span>
                        {emergencyData.safe_route.flooded_segments_avoided ?? 0} elevated flood-bypass segment(s) prioritized along suggested corridor.
                      </span>
                    </div>
                  </div>
                )}

              {/* Safety Protocol Instructions */}
              <div style={{ marginTop: '16px' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '8px' }}>
                  CIVIC SAFETY INSTRUCTIONS:
                </div>
                <ul style={{ paddingLeft: '18px', fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: '1.5' }}>
                  {emergencyData?.safety_instructions?.map((inst, i) => (
                    <li key={i} style={{ marginBottom: '6px' }}>{inst}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontStyle: 'italic', borderTop: '1px solid var(--border-subtle)', paddingTop: '8px' }}>
              * Caution: Never attempt to navigate through moving water. Actual conditions may change rapidly.
            </div>
          </div>

          {/* Emergency Facilities & Hotlines */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="glass-panel" style={{ padding: '18px' }}>
              <div style={{ fontSize: '0.88rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <HeartPulse size={16} style={{ color: 'var(--risk-critical)' }} /> Nearby Emergency Medical Centers
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {emergencyData?.hospitals?.map((h, idx) => (
                  <div key={idx} className="glass-card" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <div>
                      <div style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-primary)' }}>{h.name}</div>
                      <div className="tabular-nums" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        Distance: {h.distance_km} km • Available Beds: {h.beds_available}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        background: h.route_risk === 'SAFE' ? 'var(--risk-low-bg)' : 'var(--risk-moderate-bg)',
                        color: h.route_risk === 'SAFE' ? 'var(--risk-low)' : 'var(--risk-moderate)',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        fontWeight: '800',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {h.route_risk}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '18px' }}>
              <div style={{ fontSize: '0.88rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <PhoneCall size={16} style={{ color: 'var(--accent-text)' }} /> Verified Emergency Response Hotlines
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {emergencyData?.emergency_contacts?.map((c, i) => (
                  <div key={i} className="glass-card" style={{ padding: '10px' }}>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{c.department}</div>
                    <div className="tabular-nums" style={{ fontSize: '0.92rem', fontWeight: '800', color: 'var(--accent-text)', marginTop: '2px' }}>
                      {c.contact}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        </div>
      )}
    </div>
  );
}
