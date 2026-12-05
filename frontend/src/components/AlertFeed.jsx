import React from 'react';
import { Bell, CheckCheck, ShieldAlert } from 'lucide-react';

export default function AlertFeed({ alerts = [], onAcknowledge, onResolve, canModerate = false }) {
  if (!alerts || alerts.length === 0) {
    return (
      <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem', textAlign: 'center', padding: '1rem' }}>
        No recent alerts recorded.
      </div>
    );
  }

  return (
    <div style={{ maxHeight: '340px', overflowY: 'auto' }}>
      {alerts.map((a) => (
        <div key={a.id} className="alert-item">
          <div className="alert-item-header">
            <div className="alert-headline">
              {a.headline}
            </div>
            <span className={`badge-risk ${a.severity}`}>
              {a.severity}
            </span>
          </div>
          <div className="alert-message">
            {a.message}
          </div>
          {a.recommended_action && (
            <div style={{ fontSize: '0.75rem', color: '#93c5fd', marginBottom: '0.5rem', background: 'rgba(30, 58, 138, 0.2)', padding: '0.35rem 0.5rem', borderRadius: '4px' }}>
              <strong>Recommended Action:</strong> {a.recommended_action}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.4rem' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              Status: <strong style={{ color: a.status === 'ACTIVE' ? '#f59e0b' : '#34d399' }}>{a.status}</strong>
              {a.acknowledged_by && ` • Ack by: ${a.acknowledged_by}`}
            </span>

            {canModerate && (
              <div className="alert-actions">
                {a.status === 'ACTIVE' && onAcknowledge && (
                  <button
                    className="btn-secondary"
                    onClick={() => onAcknowledge(a.id)}
                    title="Acknowledge alert as Admin"
                  >
                    <CheckCheck size={12} style={{ marginRight: '4px' }} />
                    Acknowledge
                  </button>
                )}
                {a.status !== 'RESOLVED' && onResolve && (
                  <button
                    className="btn-secondary"
                    onClick={() => onResolve(a.id)}
                    title="Mark incident as resolved"
                    style={{ color: '#34d399' }}
                  >
                    Resolve
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
