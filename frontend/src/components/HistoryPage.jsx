import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Clock, RefreshCw, Play, Pause, Calendar, AlertTriangle } from 'lucide-react';
import RiskHistoryChart from './RiskHistoryChart';
import { api } from '../services/api';
import { useVisibilityPause } from '../hooks/useVisibilityPause';

export default function HistoryPage({ locations = [] }) {
  const [locationId, setLocationId] = useState('');
  const [hours, setHours] = useState(24);
  const [history, setHistory] = useState([]);
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [playIdx, setPlayIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const { isVisible } = useVisibilityPause();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      api.getRiskHistory({ locationId: locationId || undefined, hours, limit: 1000 }),
      api.getHistoricalEvents().catch(() => ({ events: [] })),
    ])
      .then(([histData, evtData]) => {
        if (!active) return;
        const rows = Array.isArray(histData) ? histData : [];
        setHistory(rows);
        setPlayIdx(Math.max(0, rows.length - 1));
        const evList = evtData?.events || [];
        setEvents(evList);
        if (evList.length > 0 && !selectedEventId) {
          setSelectedEventId(evList[0].id);
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load risk history.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [locationId, hours]);

  const sortedHistory = useMemo(
    () => [...history].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp)),
    [history]
  );

  useEffect(() => {
    if (!isPlaying || !isVisible || sortedHistory.length <= 1) return undefined;
    const timer = setInterval(() => {
      setPlayIdx((prev) => {
        if (prev + 1 >= sortedHistory.length) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 550);
    return () => clearInterval(timer);
  }, [isPlaying, isVisible, sortedHistory.length]);

  const activePoint = sortedHistory[Math.min(playIdx, Math.max(0, sortedHistory.length - 1))] || null;
  const startPoint = sortedHistory[0] || null;
  const peakPoint = useMemo(() => {
    if (!sortedHistory.length) return null;
    return sortedHistory.reduce(
      (best, cur) => (Number(cur.risk_score || 0) > Number(best.risk_score || 0) ? cur : best),
      sortedHistory[0]
    );
  }, [sortedHistory]);

  const selectedEvent = events.find((e) => e.id === selectedEventId) || events[0] || null;

  return (
    <main className="main-content" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <section className="panel-container">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: '10px' }}>
          <div className="panel-title">
            <Activity size={16} style={{ color: 'var(--color-primary-light)' }} />
            <span>Historical Flood Playback &amp; Risk Telemetry</span>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <label htmlFor="history-location" style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Area</label>
            <select
              id="history-location"
              className="form-input"
              value={locationId}
              onChange={(event) => setLocationId(event.target.value)}
              style={{ width: 210, padding: '0.35rem' }}
            >
              <option value="">All monitored areas</option>
              {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
            </select>
            <label htmlFor="history-hours" style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Period</label>
            <select
              id="history-hours"
              className="form-input"
              value={hours}
              onChange={(event) => setHours(Number(event.target.value))}
              style={{ width: 115, padding: '0.35rem' }}
            >
              <option value={24}>24 hours</option>
              <option value={72}>3 days</option>
              <option value={168}>7 days</option>
              <option value={720}>30 days</option>
            </select>
          </div>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {error && <div style={{ color: '#fca5a5' }}>{error}</div>}
          {loading ? (
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
              <RefreshCw size={16} className="spin" /> Loading risk history…
            </div>
          ) : (
            <>
              <RiskHistoryChart
                history={sortedHistory}
                highlightTimestamp={activePoint?.timestamp || null}
              />

              {/* Timeline Playback Scrubber & Before vs After Progression */}
              {sortedHistory.length > 0 && (
                <div className="glass-card" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => {
                        if (playIdx >= sortedHistory.length - 1) setPlayIdx(0);
                        setIsPlaying((p) => !p);
                      }}
                      className="glass-btn-primary"
                      style={{ padding: '6px 12px', fontSize: '0.74rem' }}
                    >
                      {isPlaying ? <Pause size={13} /> : <Play size={13} />}
                      <span>{isPlaying ? 'Pause Playback' : 'Playback History'}</span>
                    </button>

                    <input
                      type="range"
                      aria-label="Scrub historical telemetry timeline"
                      min="0"
                      max={Math.max(0, sortedHistory.length - 1)}
                      step="1"
                      value={playIdx}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setPlayIdx(Number(e.target.value));
                      }}
                      style={{ flex: 1, minWidth: '180px', accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                    />

                    <span className="tabular-nums" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: '700' }}>
                      {activePoint ? new Date(activePoint.timestamp).toLocaleString() : '—'}
                    </span>
                  </div>

                  {/* Active Snapshot & Before vs Peak Comparison */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '10px' }}>
                    <div className="glass-panel" style={{ padding: '10px 12px', borderRadius: '8px' }}>
                      <div style={{ fontSize: '0.66rem', fontWeight: '700', color: 'var(--text-muted)' }}>WINDOW START (BEFORE)</div>
                      <div className="tabular-nums" style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '2px' }}>
                        Risk {Math.round(startPoint?.risk_score ?? 0)}/100 · {startPoint?.risk_level || 'LOW'}
                      </div>
                    </div>

                    <div className="glass-panel" style={{ padding: '10px 12px', borderRadius: '8px', borderColor: 'var(--glass-accent-border)' }}>
                      <div style={{ fontSize: '0.66rem', fontWeight: '700', color: 'var(--accent-text)' }}>
                        SCRUBBED POINT ({activePoint?.location_name || 'Station'})
                      </div>
                      <div className="tabular-nums" style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--accent-text)', marginTop: '2px' }}>
                        Risk {Math.round(activePoint?.risk_score ?? 0)}/100 · {activePoint?.rainfall_rate_mm_h !== undefined ? `${activePoint.rainfall_rate_mm_h} mm/h` : 'Rain N/A'}
                      </div>
                    </div>

                    <div className="glass-panel" style={{ padding: '10px 12px', borderRadius: '8px' }}>
                      <div style={{ fontSize: '0.66rem', fontWeight: '700', color: 'var(--risk-high)' }}>WINDOW PEAK RECORDED</div>
                      <div className="tabular-nums" style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--risk-high)', marginTop: '2px' }}>
                        Risk {Math.round(peakPoint?.risk_score ?? 0)}/100 · {peakPoint?.location_name || 'Peak'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Clock size={12} /> Risk assessments are recorded automatically by the hydrological monitoring cycle.
          </div>
        </div>
      </section>

      {/* Archival Flood Benchmark Events Selector */}
      {events.length > 0 && (
        <section className="glass-panel" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.92rem', fontWeight: '800', color: 'var(--text-primary)' }}>
              <Calendar size={16} style={{ color: 'var(--accent-text)' }} />
              <span>Historical Benchmark Flood Events Archive</span>
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {events.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedEventId(ev.id)}
                  className={selectedEvent?.id === ev.id ? 'glass-btn-primary' : 'glass-btn-secondary'}
                  style={{ padding: '5px 10px', fontSize: '0.72rem' }}
                >
                  {ev.title}
                </button>
              ))}
            </div>
          </div>

          {selectedEvent && (
            <div className="glass-card fade-slide-enter" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <div style={{ fontSize: '0.98rem', fontWeight: '900', color: 'var(--text-primary)' }}>{selectedEvent.title}</div>
                  <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>Event Date: {selectedEvent.date}</div>
                </div>
                <span className="badge-risk CRITICAL" style={{ fontSize: '0.68rem' }}>
                  {selectedEvent.damage_severity || 'ARCHIVAL RECORD'}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
                <div className="glass-panel" style={{ padding: '9px 12px', borderRadius: '8px' }}>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '700' }}>TOTAL RAINFALL</div>
                  <div className="tabular-nums" style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--accent-text)' }}>
                    {selectedEvent.rainfall_total_mm ?? 'Unavailable'} mm
                  </div>
                </div>
                <div className="glass-panel" style={{ padding: '9px 12px', borderRadius: '8px' }}>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '700' }}>PEAK INUNDATION DEPTH</div>
                  <div className="tabular-nums" style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--risk-critical)' }}>
                    {selectedEvent.peak_depth_cm ?? 'Unavailable'} cm
                  </div>
                </div>
                <div className="glass-panel" style={{ padding: '9px 12px', borderRadius: '8px' }}>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '700' }}>PRIMARY AFFECTED ZONES</div>
                  <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-primary)', marginTop: '2px' }}>
                    {Array.isArray(selectedEvent.primary_affected_zones)
                      ? selectedEvent.primary_affected_zones.join(', ')
                      : selectedEvent.primary_affected_zones || 'Not specified'}
                  </div>
                </div>
              </div>

              {selectedEvent.summary && (
                <p style={{ fontSize: '0.77rem', color: 'var(--text-secondary)', margin: 0, lineHeight: '1.45' }}>
                  {selectedEvent.summary}
                </p>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.69rem', color: 'var(--text-muted)' }}>
                <AlertTriangle size={12} style={{ color: 'var(--risk-moderate)' }} />
                <span>Archival benchmark summary — hourly sensor sub-intervals are unavailable for pre-deployment events.</span>
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

