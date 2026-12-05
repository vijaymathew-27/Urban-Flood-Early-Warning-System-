import React, { useState, useEffect } from 'react';
import {
  Users,
  Camera,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  Send,
  Filter
} from 'lucide-react';
import { api } from '../services/api';

export default function CommunityReportsView() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');

  // Form State
  const [locName, setLocName] = useState('');
  const [waterDepth, setWaterDepth] = useState(25);
  const [severity, setSeverity] = useState('HIGH');
  const [roadBlocked, setRoadBlocked] = useState(true);
  const [description, setDescription] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successNotice, setSuccessNotice] = useState(null);

  const fetchReports = async () => {
    try {
      setLoading(true);
      const data = await api.getCommunityReports(statusFilter);
      setReports(data || []);
    } catch (err) {
      console.error('Failed to load reports:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [statusFilter]);

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!locName.trim() || !description.trim()) {
      alert('Please fill in location name and description.');
      return;
    }
    try {
      setSubmitting(true);
      await api.submitCommunityReport({
        location_name: locName,
        latitude: 12.9716,
        longitude: 77.5946,
        severity: severity,
        water_depth_cm: waterDepth,
        road_blocked: roadBlocked,
        description: description,
        reporter_name: reporterName || 'Citizen Contributor',
      });
      setSuccessNotice('Report submitted successfully! Placed into Pending Verification queue.');
      setLocName('');
      setDescription('');
      fetchReports();
    } catch (err) {
      alert(`Submission error: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleModerate = async (reportId, newStatus) => {
    try {
      await api.moderateCommunityReport(reportId, {
        status: newStatus,
        moderator_notes: `Processed by Operations Desk: ${newStatus}`,
      });
      fetchReports();
    } catch (err) {
      alert(`Moderation failed: ${err.message}`);
    }
  };

  const getStatusBadge = (st) => {
    switch (st) {
      case 'VERIFIED': return { bg: 'rgba(34, 197, 94, 0.15)', border: '#22c55e', text: '#22c55e' };
      case 'REJECTED': return { bg: 'rgba(239, 68, 68, 0.15)', border: '#ef4444', text: '#ef4444' };
      case 'UNDER_REVIEW': return { bg: 'rgba(234, 179, 8, 0.15)', border: '#eab308', text: '#eab308' };
      default: return { bg: 'rgba(148, 163, 184, 0.15)', border: '#94a3b8', text: '#94a3b8' };
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Header Banner */}
      <div style={{ background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(6, 11, 19, 0.98))', border: '1px solid rgba(0, 245, 255, 0.3)', borderRadius: '16px', padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#00f5ff', fontWeight: '800', fontSize: '1.25rem' }}>
            <Users size={22} />
            CITIZEN COMMUNITY FLOOD REPORTING & MODERATION
          </div>
          <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: '4px' }}>
            Crowdsourced ground hazard reports verified by control room operations.
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px' }}>
        
        {/* Submit Report Form */}
        <div style={{ background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255, 255, 255, 0.12)', borderRadius: '16px', padding: '20px' }}>
          <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#fff', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Camera size={18} color="#00f5ff" /> Submit New Flood Hazard Report
          </div>

          {successNotice && (
            <div style={{ background: 'rgba(34, 197, 94, 0.15)', border: '1px solid #22c55e', color: '#22c55e', padding: '10px 14px', borderRadius: '8px', fontSize: '0.78rem', marginBottom: '14px' }}>
              {successNotice}
            </div>
          )}

          <form onSubmit={handleSubmitReport} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ fontSize: '0.75rem', color: '#cbd5e1', display: 'block', marginBottom: '4px' }}>Location / Street Name *</label>
              <input
                type="text"
                required
                placeholder="e.g., 5th Cross Road, Sony World Junction"
                value={locName}
                onChange={(e) => setLocName(e.target.value)}
                style={{ width: '100%', background: 'rgba(6, 11, 19, 0.8)', border: '1px solid rgba(255, 255, 255, 0.15)', borderRadius: '8px', padding: '10px', color: '#fff', fontSize: '0.8rem' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '0.75rem', color: '#cbd5e1', display: 'block', marginBottom: '4px' }}>Severity Level</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  style={{ width: '100%', background: 'rgba(6, 11, 19, 0.8)', border: '1px solid rgba(255, 255, 255, 0.15)', borderRadius: '8px', padding: '10px', color: '#fff', fontSize: '0.8rem' }}
                >
                  <option value="LOW">LOW</option>
                  <option value="MODERATE">MODERATE</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', color: '#cbd5e1', display: 'block', marginBottom: '4px' }}>Est. Water Depth (cm)</label>
                <input
                  type="number"
                  min="0"
                  max="300"
                  value={waterDepth}
                  onChange={(e) => setWaterDepth(parseFloat(e.target.value))}
                  style={{ width: '100%', background: 'rgba(6, 11, 19, 0.8)', border: '1px solid rgba(255, 255, 255, 0.15)', borderRadius: '8px', padding: '10px', color: '#fff', fontSize: '0.8rem' }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem', color: '#cbd5e1', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={roadBlocked}
                  onChange={(e) => setRoadBlocked(e.target.checked)}
                  style={{ accentColor: '#ef4444' }}
                />
                Is vehicular traffic or road passage blocked?
              </label>
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', color: '#cbd5e1', display: 'block', marginBottom: '4px' }}>Description & Observations *</label>
              <textarea
                required
                rows={3}
                placeholder="Describe water accumulation, open drains, or stuck vehicles..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                style={{ width: '100%', background: 'rgba(6, 11, 19, 0.8)', border: '1px solid rgba(255, 255, 255, 0.15)', borderRadius: '8px', padding: '10px', color: '#fff', fontSize: '0.8rem' }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', color: '#cbd5e1', display: 'block', marginBottom: '4px' }}>Reporter Name / Call-sign (Optional)</label>
              <input
                type="text"
                placeholder="Anonymous Citizen"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                style={{ width: '100%', background: 'rgba(6, 11, 19, 0.8)', border: '1px solid rgba(255, 255, 255, 0.15)', borderRadius: '8px', padding: '10px', color: '#fff', fontSize: '0.8rem' }}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              style={{ background: 'linear-gradient(135deg, #00f5ff, #0284c7)', color: '#060b13', border: 'none', borderRadius: '8px', padding: '12px', fontWeight: '800', fontSize: '0.85rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              <Send size={16} /> {submitting ? 'Submitting...' : 'Transmit Report'}
            </button>
          </form>
        </div>

        {/* Reports Feed & Admin Moderation Table */}
        <div style={{ background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255, 255, 255, 0.12)', borderRadius: '16px', padding: '20px', display: 'flex', flexDirection: 'column' }}>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ fontSize: '0.95rem', fontWeight: '700', color: '#fff' }}>
              Citizen Incident Reports ({reports.length})
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              {['', 'PENDING', 'VERIFIED'].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  style={{
                    background: statusFilter === st ? 'rgba(0, 245, 255, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                    border: statusFilter === st ? '1px solid #00f5ff' : '1px solid rgba(255, 255, 255, 0.1)',
                    color: statusFilter === st ? '#00f5ff' : '#94a3b8',
                    borderRadius: '6px',
                    padding: '4px 10px',
                    fontSize: '0.72rem',
                    cursor: 'pointer',
                  }}
                >
                  {st || 'ALL'}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto', maxHeight: '520px' }}>
            {reports.map((r) => {
              const badge = getStatusBadge(r.status);
              return (
                <div key={r.id} style={{ background: 'rgba(6, 11, 19, 0.75)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '12px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontWeight: '700', color: '#fff', fontSize: '0.85rem' }}>{r.location_name}</div>
                      <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                        By {r.reporter_name} • {new Date(r.created_at).toLocaleTimeString()}
                      </div>
                    </div>
                    <span style={{ ...badge, padding: '2px 8px', borderRadius: '4px', fontSize: '0.68rem', fontWeight: '700', border: `1px solid ${badge.border}` }}>
                      {r.status}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.78rem', color: '#cbd5e1', lineHeight: '1.4' }}>
                    {r.description}
                  </div>

                  <div style={{ display: 'flex', gap: '14px', fontSize: '0.72rem', color: '#94a3b8' }}>
                    <span>Depth: <strong style={{ color: '#00f5ff' }}>{r.water_depth_cm} cm</strong></span>
                    <span>Road Blocked: <strong style={{ color: r.road_blocked ? '#ef4444' : '#22c55e' }}>{r.road_blocked ? 'YES' : 'NO'}</strong></span>
                  </div>

                  {/* Admin Moderation Buttons */}
                  <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid rgba(255, 255, 255, 0.06)', paddingTop: '8px', marginTop: '4px' }}>
                    <span style={{ fontSize: '0.68rem', color: '#64748b', alignSelf: 'center' }}>Admin Action:</span>
                    <button
                      onClick={() => handleModerate(r.id, 'VERIFIED')}
                      style={{ background: 'rgba(34, 197, 94, 0.15)', border: '1px solid #22c55e', color: '#22c55e', padding: '3px 8px', borderRadius: '4px', fontSize: '0.68rem', cursor: 'pointer' }}
                    >
                      ✓ Verify
                    </button>
                    <button
                      onClick={() => handleModerate(r.id, 'REJECTED')}
                      style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid #ef4444', color: '#ef4444', padding: '3px 8px', borderRadius: '4px', fontSize: '0.68rem', cursor: 'pointer' }}
                    >
                      ✕ Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

        </div>

      </div>

    </div>
  );
}
