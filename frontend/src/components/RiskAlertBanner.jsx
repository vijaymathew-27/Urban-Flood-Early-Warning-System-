import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { AlertTriangle, AlertOctagon, X, MapPin, Gauge, Clock, CloudRain } from 'lucide-react';

const DISMISS_KEY = 'dismissedRiskAlertIds';

function loadDismissed() {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(DISMISS_KEY) || '[]'));
  } catch {
    return new Set();
  }
}

function timeAgo(iso) {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (isNaN(then)) return '';
  const mins = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (mins < 1) return 'just now';
  if (mins === 1) return '1 min ago';
  if (mins < 60) return `${mins} mins ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}

export default function RiskAlertBanner() {
  const [alerts, setAlerts] = useState([]);
  const [channel, setChannel] = useState(null);
  const [dismissed, setDismissed] = useState(loadDismissed);

  const fetchAlerts = useCallback(async () => {
    try {
      const [events, status] = await Promise.all([
        api.getRiskAlerts(),
        api.getRiskAlertStatus().catch(() => null),
      ]);
      setAlerts(Array.isArray(events) ? events : []);
      if (status) setChannel(status.alert_channel || 'in_app');
    } catch {
      // Alert polling must never surface errors to the operator.
    }
  }, []);

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 10000);
    return () => clearInterval(interval);
  }, [fetchAlerts]);

  const dismiss = (id) => {
    setDismissed((prev) => {
      const next = new Set(prev);
      next.add(id);
      try {
        sessionStorage.setItem(DISMISS_KEY, JSON.stringify(Array.from(next)));
      } catch {
        // sessionStorage may be unavailable; dismissal still applies for this render.
      }
      return next;
    });
  };

  // Keep only the newest event per location, hide dismissed ones.
  const latestByLocation = new Map();
  alerts.forEach((a) => {
    if (!latestByLocation.has(a.location_id)) latestByLocation.set(a.location_id, a);
  });
  const visible = Array.from(latestByLocation.values())
    .filter((a) => !dismissed.has(a.id))
    .sort((a, b) => {
      const rank = { 'VERY HIGH': 0, HIGH: 1 };
      return (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9);
    });

  if (visible.length === 0) return null;

  return (
    <div className="risk-alert-stack" id="risk-alert-stack" role="alert" aria-live="assertive">
      {visible.map((a) => {
        const critical = a.severity === 'VERY HIGH';
        const Icon = critical ? AlertOctagon : AlertTriangle;
        return (
          <div
            key={a.id}
            className={`risk-alert-banner ${critical ? 'critical' : 'warning'}`}
            id={`risk-alert-${a.id}`}
          >
            <div className="risk-alert-icon">
              <Icon size={20} />
            </div>

            <div className="risk-alert-body">
              <div className="risk-alert-headline-row">
                <span className="risk-alert-headline">{a.headline}</span>
                <span className={`badge-risk ${critical ? 'CRITICAL' : 'HIGH'}`}>
                  {a.severity}
                </span>
              </div>

              <div className="risk-alert-meta">
                <span className="risk-alert-meta-item">
                  <MapPin size={12} />
                  {a.location_name || `Station #${a.location_id}`}
                </span>
                <span className="risk-alert-meta-item">
                  <Gauge size={12} />
                  Score {Math.round(a.risk_score)}/100
                </span>
                <span className="risk-alert-meta-item">
                  <Clock size={12} />
                  {timeAgo(a.created_at)}
                  <span className="risk-alert-meta-time" title={a.created_at}>
                    ({new Date(a.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })})
                  </span>
                </span>
              </div>

              {Array.isArray(a.contributing_factors) && a.contributing_factors.length > 0 && (
                <div className="risk-alert-factors">
                  <CloudRain size={12} style={{ flexShrink: 0 }} />
                  <span className="risk-alert-factors-label">Contributing factors:</span>
                  {a.contributing_factors.map((f) => (
                    <span key={f} className="risk-alert-factor-chip">{f}</span>
                  ))}
                </div>
              )}
            </div>

            <button
              className="risk-alert-dismiss"
              onClick={() => dismiss(a.id)}
              title="Dismiss alert"
              aria-label="Dismiss alert"
            >
              <X size={15} />
            </button>
          </div>
        );
      })}

      {channel === 'in_app' && (
        <div className="risk-alert-channel-note">
          Firebase push not configured — alerts delivered in-app.
        </div>
      )}
    </div>
  );
}
