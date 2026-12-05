import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Camera,
  AlertTriangle,
  CheckCircle2,
  Send,
  MapPin,
  Navigation,
  Clock,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

function compressImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 900;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export default function CommunityReportsView({
  mode = 'user', // 'admin' | 'user'
  section = 'report-flooding', // 'report-flooding' | 'my-reports' | 'moderate'
}) {
  const { isAdmin: roleIsAdmin, userProfile } = useAuth();
  const effectiveAdmin = mode === 'admin' && roleIsAdmin;

  const [userFeedScope, setUserFeedScope] = useState(
    section === 'my-reports' ? 'mine' : 'mine'
  );
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [adminNotesMap, setAdminNotesMap] = useState({});

  // Report Form State
  const [title, setTitle] = useState('');
  const [locName, setLocName] = useState('');
  const [latitude, setLatitude] = useState('12.9716');
  const [longitude, setLongitude] = useState('77.5946');
  const [incidentTime, setIncidentTime] = useState(() =>
    new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  );
  const [waterDepth, setWaterDepth] = useState(25);
  const [severity, setSeverity] = useState('HIGH');
  const [roadBlocked, setRoadBlocked] = useState(true);
  const [description, setDescription] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [reporterName, setReporterName] = useState(userProfile?.displayName || '');
  const [submitting, setSubmitting] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (userProfile?.displayName && !reporterName) {
      setReporterName(userProfile.displayName);
    }
  }, [userProfile?.displayName, reporterName]);

  const fetchReports = useCallback(async () => {
    try {
      setLoading(true);
      const scope = effectiveAdmin ? 'all' : userFeedScope;
      const data = await api.getCommunityReportsScoped(scope, statusFilter);
      setReports(data || []);
    } catch (err) {
      console.error('Failed to load reports:', err);
    } finally {
      setLoading(false);
    }
  }, [effectiveAdmin, userFeedScope, statusFilter]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setFeedback({ type: 'error', text: 'Geolocation is not supported in this browser.' });
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(5));
        setLongitude(pos.coords.longitude.toFixed(5));
        setGpsLoading(false);
        setFeedback({ type: 'success', text: 'Current GPS coordinates attached to report.' });
      },
      (err) => {
        setGpsLoading(false);
        setFeedback({ type: 'error', text: `GPS error: ${err.message}` });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      if (dataUrl.length > 440000) {
        setFeedback({ type: 'error', text: 'Image is too large even after compression. Choose a smaller photo.' });
        return;
      }
      setPhotoUrl(dataUrl);
      setFeedback({ type: 'success', text: `Attached photo "${file.name}".` });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!locName.trim() || !description.trim()) {
      setFeedback({ type: 'error', text: 'Please fill in location name and description.' });
      return;
    }
    const latNum = parseFloat(latitude);
    const lonNum = parseFloat(longitude);
    if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90 || !Number.isFinite(lonNum) || lonNum < -180 || lonNum > 180) {
      setFeedback({ type: 'error', text: 'Enter valid latitude (-90..90) and longitude (-180..180).' });
      return;
    }

    try {
      setSubmitting(true);
      setFeedback(null);
      await api.submitCommunityReport({
        title: title.trim() || `${severity} Flooding at ${locName.trim()}`,
        location_name: locName.trim(),
        latitude: latNum,
        longitude: lonNum,
        incident_timestamp: incidentTime ? new Date(incidentTime).toISOString() : undefined,
        severity,
        water_depth_cm: Number.isFinite(waterDepth) ? waterDepth : 0,
        road_blocked: roadBlocked,
        description: description.trim(),
        photo_url: photoUrl.trim() || undefined,
        reporter_name: reporterName.trim() || userProfile?.displayName || 'Citizen Contributor',
      });
      setFeedback({
        type: 'success',
        text: 'Flood report submitted and queued for administrator verification.',
      });
      setTitle('');
      setLocName('');
      setDescription('');
      setPhotoUrl('');
      fetchReports();
    } catch (err) {
      setFeedback({ type: 'error', text: `Submission error: ${err.message}` });
    } finally {
      setSubmitting(false);
    }
  };

  const handleModerate = async (reportId, newStatus) => {
    if (!effectiveAdmin) return;
    try {
      setFeedback(null);
      const customNote = (adminNotesMap[reportId] || '').trim();
      await api.moderateCommunityReport(reportId, {
        status: newStatus,
        moderator_notes: customNote || `Reviewed by Administrator: ${newStatus}`,
      });
      setFeedback({ type: 'success', text: `Report updated to ${newStatus}.` });
      fetchReports();
    } catch (err) {
      setFeedback({ type: 'error', text: `Moderation failed: ${err.message}` });
    }
  };

  const getStatusBadge = (st) => {
    switch (st) {
      case 'VERIFIED':
        return { background: 'var(--risk-low-bg)', borderColor: 'var(--risk-low)', color: 'var(--risk-low)' };
      case 'REJECTED':
        return { background: 'var(--risk-critical-bg)', borderColor: 'var(--risk-critical)', color: 'var(--risk-critical)' };
      case 'UNDER_REVIEW':
        return { background: 'var(--risk-moderate-bg)', borderColor: 'var(--risk-moderate)', color: 'var(--risk-moderate)' };
      default:
        return { background: 'var(--glass-bg-subtle)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' };
    }
  };

  const showSubmitForm = !effectiveAdmin && section === 'report-flooding';
  const showMyReportsOnly = !effectiveAdmin && section === 'my-reports';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header Banner */}
      <div
        className="glass-panel"
        style={{
          border: '1px solid var(--glass-accent-border)',
          padding: '22px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--accent-text)', fontWeight: '800', fontSize: '1.18rem' }}>
            {effectiveAdmin ? <ShieldCheck size={22} /> : showMyReportsOnly ? <FileText size={22} /> : <Users size={22} />}
            {effectiveAdmin
              ? 'PUBLIC FLOOD REPORTS MODERATION'
              : showMyReportsOnly
              ? 'MY SUBMITTED FLOOD REPORTS'
              : 'REPORT LOCAL FLOODING'}
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {effectiveAdmin
              ? 'Verify, flag under review, or reject citizen flood observations and attach official remarks.'
              : showMyReportsOnly
              ? 'Track verification status and administrator remarks on flood incidents you submitted.'
              : 'Submit flood conditions, water depth, GPS coordinates, and optional photos for rapid response.'}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          style={{
            background: feedback.type === 'error' ? 'var(--risk-critical-bg)' : 'var(--risk-low-bg)',
            border: `1px solid ${feedback.type === 'error' ? 'var(--risk-critical)' : 'var(--risk-low)'}`,
            color: feedback.type === 'error' ? 'var(--risk-critical)' : 'var(--risk-low)',
            padding: '10px 14px',
            borderRadius: '10px',
            fontSize: '0.79rem',
            fontWeight: '600',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {feedback.type === 'error' ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} style={{ color: 'inherit', fontWeight: '800', fontSize: '0.72rem' }}>
            Dismiss
          </button>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: showSubmitForm ? 'repeat(auto-fit, minmax(330px, 1fr))' : '1fr', gap: '20px' }}>
        {/* Submit Report Form (User Report Flooding) */}
        {showSubmitForm && (
          <div className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Camera size={18} style={{ color: 'var(--accent-text)' }} /> Submit Flood Hazard Report
            </div>

            <form onSubmit={handleSubmitReport} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px', fontWeight: '600' }}>
                  Report Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Knee-deep waterlogging blocking underpass"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="glass-input"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px', fontWeight: '600' }}>
                  Location / Street Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., 5th Cross Road, Sony World Junction"
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                  className="glass-input"
                />
              </div>

              {/* Coordinates & GPS Detect */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: '600' }}>
                    Location Coordinates (Lat / Lon)
                  </label>
                  <button
                    type="button"
                    onClick={handleDetectGps}
                    disabled={gpsLoading}
                    style={{ fontSize: '0.7rem', fontWeight: '800', color: 'var(--accent-text)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  >
                    <Navigation size={12} />
                    {gpsLoading ? 'Locating...' : 'Use Live GPS'}
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <input
                    type="number"
                    step="any"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    placeholder="Latitude"
                    className="glass-input"
                  />
                  <input
                    type="number"
                    step="any"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    placeholder="Longitude"
                    className="glass-input"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                <div>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px', fontWeight: '600' }}>
                    Severity
                  </label>
                  <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="glass-input">
                    <option value="LOW">LOW</option>
                    <option value="MODERATE">MODERATE</option>
                    <option value="HIGH">HIGH</option>
                    <option value="CRITICAL">CRITICAL</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px', fontWeight: '600' }}>
                    Depth (cm)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="300"
                    value={Number.isNaN(waterDepth) ? '' : waterDepth}
                    onChange={(e) => setWaterDepth(e.target.value === '' ? 0 : parseFloat(e.target.value))}
                    className="glass-input"
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px', fontWeight: '600' }}>
                    Observed Time
                  </label>
                  <input
                    type="datetime-local"
                    value={incidentTime}
                    onChange={(e) => setIncidentTime(e.target.value)}
                    className="glass-input"
                  />
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={roadBlocked}
                  onChange={(e) => setRoadBlocked(e.target.checked)}
                  style={{ accentColor: 'var(--risk-critical)' }}
                />
                Traffic or pedestrian passage is blocked
              </label>

              <div>
                <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px', fontWeight: '600' }}>
                  Description &amp; Observations *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Describe water accumulation, open drains, or stranded vehicles..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="glass-input"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px', fontWeight: '600' }}>
                  Optional Evidence Photo (Upload or Image URL)
                </label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}
                  />
                  {photoUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoUrl('')}
                      style={{ fontSize: '0.72rem', color: 'var(--risk-critical)', fontWeight: '700' }}
                    >
                      Remove Photo
                    </button>
                  )}
                </div>
              </div>

              <button type="submit" disabled={submitting} className="glass-btn-primary" style={{ padding: '11px', fontSize: '0.84rem' }}>
                <Send size={15} /> {submitting ? 'Submitting...' : 'Submit Flood Report'}
              </button>
            </form>
          </div>
        )}

        {/* Reports Feed / My Reports / Admin Moderation Queue */}
        <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '0.96rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                {effectiveAdmin
                  ? `Moderation Queue (${loading ? '...' : reports.length})`
                  : userFeedScope === 'mine'
                  ? `My Reports (${loading ? '...' : reports.length})`
                  : `Verified Public Observations (${loading ? '...' : reports.length})`}
              </div>

              {!effectiveAdmin && (
                <div style={{ display: 'flex', gap: '6px' }}>
                  {[
                    { id: 'mine', label: 'My Reports' },
                    { id: 'public', label: 'Verified Feed' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setUserFeedScope(tab.id)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '7px',
                        fontSize: '0.72rem',
                        fontWeight: '800',
                        background: userFeedScope === tab.id ? 'var(--accent-soft)' : 'var(--glass-bg-subtle)',
                        border: `1px solid ${userFeedScope === tab.id ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                        color: userFeedScope === tab.id ? 'var(--accent-text)' : 'var(--text-secondary)',
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {(effectiveAdmin
                ? ['', 'PENDING', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED']
                : ['', 'PENDING', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED']
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  style={{
                    background: statusFilter === st ? 'var(--accent-soft)' : 'var(--glass-bg-subtle)',
                    border: statusFilter === st ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                    color: statusFilter === st ? 'var(--accent-text)' : 'var(--text-secondary)',
                    borderRadius: '6px',
                    padding: '4px 10px',
                    fontSize: '0.71rem',
                    fontWeight: '700',
                  }}
                >
                  {st || 'ALL'}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto', maxHeight: '620px' }}>
            {reports.length === 0 ? (
              <div className="glass-card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                {loading
                  ? 'Loading flood reports...'
                  : 'No flood reports found for this filter.'}
              </div>
            ) : (
              reports.map((r) => {
                const badge = getStatusBadge(r.status);
                return (
                  <div key={r.id} className="glass-card" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <div>
                        <div style={{ fontWeight: '800', color: 'var(--text-primary)', fontSize: '0.88rem' }}>
                          {r.title || r.location_name}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '2px' }}>
                          <span><MapPin size={11} style={{ display: 'inline' }} /> {r.location_name} ({Number(r.latitude).toFixed(4)}, {Number(r.longitude).toFixed(4)})</span>
                          <span>• By {r.reporter_name}</span>
                          <span><Clock size={11} style={{ display: 'inline' }} /> {new Date(r.incident_timestamp || r.created_at).toLocaleString()}</span>
                        </div>
                      </div>
                      <span
                        style={{
                          ...badge,
                          padding: '3px 9px',
                          borderRadius: '6px',
                          fontSize: '0.68rem',
                          fontWeight: '800',
                          border: `1px solid ${badge.borderColor}`,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {r.status}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.79rem', color: 'var(--text-secondary)', lineHeight: '1.45' }}>
                      {r.description}
                    </div>

                    {r.photo_url && (
                      <img
                        src={r.photo_url}
                        alt={`Flood evidence at ${r.location_name}`}
                        style={{
                          maxWidth: '280px',
                          maxHeight: '160px',
                          objectFit: 'cover',
                          borderRadius: '8px',
                          border: '1px solid var(--border-subtle)',
                        }}
                      />
                    )}

                    <div className="tabular-nums" style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      <span>Severity: <strong style={{ color: 'var(--text-primary)' }}>{r.severity}</strong></span>
                      <span>Depth: <strong style={{ color: 'var(--accent-text)' }}>{r.water_depth_cm} cm</strong></span>
                      <span>Road Blocked: <strong style={{ color: r.road_blocked ? 'var(--risk-critical)' : 'var(--risk-low)' }}>{r.road_blocked ? 'YES' : 'NO'}</strong></span>
                    </div>

                    {r.moderator_notes && (
                      <div style={{ fontSize: '0.74rem', padding: '7px 10px', borderRadius: '7px', background: 'var(--glass-bg-subtle)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                        <strong>Admin Remarks:</strong> {r.moderator_notes}
                      </div>
                    )}

                    {/* STRICTLY ADMIN-ONLY MODERATION ACTIONS */}
                    {effectiveAdmin && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px', marginTop: '4px' }}>
                        <input
                          type="text"
                          value={adminNotesMap[r.id] ?? ''}
                          onChange={(e) => setAdminNotesMap((p) => ({ ...p, [r.id]: e.target.value }))}
                          placeholder="Optional administrator remarks / verification notes..."
                          className="glass-input"
                          style={{ padding: '6px 10px', fontSize: '0.75rem' }}
                        />
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => handleModerate(r.id, 'VERIFIED')}
                            style={{
                              background: 'var(--risk-low-bg)',
                              border: '1px solid var(--risk-low)',
                              color: 'var(--risk-low)',
                              padding: '5px 11px',
                              borderRadius: '6px',
                              fontSize: '0.72rem',
                              fontWeight: '800',
                            }}
                          >
                            ✓ Confirm / Verify
                          </button>
                          <button
                            type="button"
                            onClick={() => handleModerate(r.id, 'UNDER_REVIEW')}
                            style={{
                              background: 'var(--risk-moderate-bg)',
                              border: '1px solid var(--risk-moderate)',
                              color: 'var(--risk-moderate)',
                              padding: '5px 11px',
                              borderRadius: '6px',
                              fontSize: '0.72rem',
                              fontWeight: '800',
                            }}
                          >
                            ⏳ Under Review
                          </button>
                          <button
                            type="button"
                            onClick={() => handleModerate(r.id, 'REJECTED')}
                            style={{
                              background: 'var(--risk-critical-bg)',
                              border: '1px solid var(--risk-critical)',
                              color: 'var(--risk-critical)',
                              padding: '5px 11px',
                              borderRadius: '6px',
                              fontSize: '0.72rem',
                              fontWeight: '800',
                            }}
                          >
                            ✕ Reject
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
