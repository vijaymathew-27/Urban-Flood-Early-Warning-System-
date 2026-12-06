import React from 'react';
import AnimatedCounter from './AnimatedCounter';

export default function StatCard({
  title,
  value,
  unit,
  subtitle,
  badgeText,
  badgeClass,
  riskBorderClass,
  icon: Icon,
  decimals = 0,
}) {
  const isPureNumeric = typeof value === 'number' && Number.isFinite(value);

  return (
    <div className={`stat-card interactive-card-lift ${riskBorderClass || ''}`}>
      <div className="stat-header">
        <span>{title}</span>
        {Icon && <Icon size={18} style={{ color: 'var(--text-muted)' }} />}
      </div>
      <div className="stat-value tabular-nums">
        {isPureNumeric ? (
          <AnimatedCounter value={value} decimals={decimals} />
        ) : (
          <span>{value}</span>
        )}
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

