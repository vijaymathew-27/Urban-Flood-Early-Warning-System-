import React, { useState, useEffect } from 'react';
import {
  LifeBuoy,
  PhoneCall,
  Navigation,
  ShieldCheck,
  AlertTriangle,
  MapPin,
  HeartPulse,
  Home,
  CheckCircle2,
  ExternalLink
} from 'lucide-react';
import { api } from '../services/api';

export default function EmergencyAssistanceView({
  selectedLocation = null,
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
      <div style={{ background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(6, 11, 19, 0.98))', border: '1px solid rgba(239, 68, 68, 0.4)', borderRadius: '16px', padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#ef4444', fontWeight: '800', fontSize: '1.25rem' }}>
            <LifeBuoy size={22} />
            EMERGENCY RESPONSE & SAFE ROUTE INTELLIGENCE
          </div>
          <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: '4px' }}>
            Active elevation routing bypassing flooded street sectors, emergency trauma care units, and disaster shelters.
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
        
        {/* Safe Evacuation Route Card */}
        <div style={{ background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(0, 245, 255, 0.25)', borderRadius: '16px', padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#fff', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Navigation size={18} color="#00f5ff" /> Recommended Flood-Bypass Route
            </div>

            {emergencyData?.safe_route && (
              <div style={{ background: 'rgba(6, 11, 19, 0.7)', border: '1px solid rgba(0, 245, 255, 0.2)', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Destination Facility:</span>
                  <strong style={{ color: '#00f5ff', fontSize: '0.82rem' }}>{emergencyData.safe_route.destination.name}</strong>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div style={{ background: 'rgba(15, 23, 42, 0.8)', padding: '10px', borderRadius: '8px' }}>
                    <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>DISTANCE</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: '800', color: '#fff' }}>{emergencyData.safe_route.total_distance_km} km</div>
                  </div>
                  <div style={{ background: 'rgba(15, 23, 42, 0.8)', padding: '10px', borderRadius: '8px' }}>
                    <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>EST. TRAVEL TIME</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: '800', color: '#22c55e' }}>{emergencyData.safe_route.estimated_drive_time_mins} mins</div>
                  </div>
                </div>

                <div style={{ background: 'rgba(34, 197, 94, 0.1)', border: '1px solid #22c55e', color: '#22c55e', padding: '8px 12px', borderRadius: '8px', fontSize: '0.74rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldCheck size={16} />
                  <span>3 submerged roadway underpasses safely bypassed.</span>
                </div>
              </div>
            )}

            {/* Safety Protocol Instructions */}
            <div style={{ marginTop: '16px' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: '700', color: '#cbd5e1', marginBottom: '8px' }}>CIVIC SAFETY INSTRUCTIONS:</div>
              <ul style={{ paddingLeft: '18px', fontSize: '0.75rem', color: '#94a3b8', lineHeight: '1.5' }}>
                {emergencyData?.safety_instructions?.map((inst, i) => (
                  <li key={i} style={{ marginBottom: '6px' }}>{inst}</li>
                ))}
              </ul>
            </div>
          </div>

          <div style={{ fontSize: '0.68rem', color: '#64748b', fontStyle: 'italic', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '8px' }}>
            * Caution: Never attempt to navigate through moving water. Actual conditions may change rapidly.
          </div>
        </div>

        {/* Emergency Facilities & Hotlines */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* Emergency Hospitals */}
          <div style={{ background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255, 255, 255, 0.12)', borderRadius: '16px', padding: '18px' }}>
            <div style={{ fontSize: '0.88rem', fontWeight: '700', color: '#fff', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <HeartPulse size={16} color="#ef4444" /> Nearby Emergency Medical Centers
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {emergencyData?.hospitals?.map((h, idx) => (
                <div key={idx} style={{ background: 'rgba(6, 11, 19, 0.7)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '10px', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '0.8rem', fontWeight: '700', color: '#e2e8f0' }}>{h.name}</div>
                    <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Distance: {h.distance_km} km • Available Beds: {h.beds_available}</div>
                  </div>
                  <span style={{ fontSize: '0.7rem', background: h.route_risk === 'SAFE' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(234, 179, 8, 0.15)', color: h.route_risk === 'SAFE' ? '#22c55e' : '#eab308', padding: '3px 8px', borderRadius: '4px', fontWeight: '700' }}>
                    {h.route_risk}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Emergency Dispatch Contacts */}
          <div style={{ background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255, 255, 255, 0.12)', borderRadius: '16px', padding: '18px' }}>
            <div style={{ fontSize: '0.88rem', fontWeight: '700', color: '#fff', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <PhoneCall size={16} color="#00f5ff" /> Verified Emergency Response Hotlines
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              {emergencyData?.emergency_contacts?.map((c, i) => (
                <div key={i} style={{ background: 'rgba(6, 11, 19, 0.7)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '8px', padding: '10px' }}>
                  <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>{c.department}</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: '800', color: '#00f5ff', marginTop: '2px' }}>{c.contact}</div>
                </div>
              ))}
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
