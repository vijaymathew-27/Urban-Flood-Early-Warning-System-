import React, { useEffect, useState } from 'react';
import { Activity, Clock, RefreshCw } from 'lucide-react';
import RiskHistoryChart from './RiskHistoryChart';
import { api } from '../services/api';

export default function HistoryPage({ locations = [] }) {
  const [locationId, setLocationId] = useState('');
  const [hours, setHours] = useState(24);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api.getRiskHistory({ locationId: locationId || undefined, hours, limit: 1000 })
      .then((data) => { if (active) setHistory(Array.isArray(data) ? data : []); })
      .catch((err) => { if (active) setError(err.message || 'Unable to load risk history.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [locationId, hours]);

  return (
    <main className="main-content">
      <section className="panel-container">
        <div className="panel-header">
          <div className="panel-title"><Activity size={16} style={{ color: 'var(--color-primary-light)' }} /><span>Flood Risk History</span></div>
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
            <label htmlFor="history-location" style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Area</label>
            <select id="history-location" className="form-input" value={locationId} onChange={(event) => setLocationId(event.target.value)} style={{ width: 220, padding: '0.35rem' }}>
              <option value="">All monitored areas</option>
              {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
            </select>
            <label htmlFor="history-hours" style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Period</label>
            <select id="history-hours" className="form-input" value={hours} onChange={(event) => setHours(Number(event.target.value))} style={{ width: 120, padding: '0.35rem' }}>
              <option value={24}>24 hours</option><option value={72}>3 days</option><option value={168}>7 days</option><option value={720}>30 days</option>
            </select>
          </div>
        </div>
        <div className="panel-body">
          {error && <div style={{ color: '#fca5a5', marginBottom: '0.75rem' }}>{error}</div>}
          {loading ? <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', padding: '2rem', color: 'var(--text-muted)' }}><RefreshCw size={16} className="spin" /> Loading risk history…</div> : <RiskHistoryChart history={history} />}
          <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.75rem' }}><Clock size={12} /> Risk assessments are recorded by the monitoring cycle.</div>
        </div>
      </section>
    </main>
  );
}
