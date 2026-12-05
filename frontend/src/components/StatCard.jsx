import React from 'react';

export default function StatCard({
  title,
  value,
  unit,
  subtitle,
  badgeText,
  badgeClass,
  riskBorderClass,
  icon: Icon
}) {
  return (
    <div className={`stat-card ${riskBorderClass || ''}`}>
      <div className="stat-header">
        <span>{title}</span>
        {Icon && <Icon size={18} style={{ color: 'var(--text-muted)' }} />}
      </div>
      <div className="stat-value">
        <span>{value}</span>
        {unit && <span className="stat-unit">{unit}</span>}
        {badgeText && (
          <span className={`badge-risk ${badgeClass}`} style={{ marginLeft: 'auto' }}>
            {badgeText}
          </span>
        )}
      </div>
      {subtitle && <div className="stat-footer">{subtitle}</div>}
    </div>
  );
}
