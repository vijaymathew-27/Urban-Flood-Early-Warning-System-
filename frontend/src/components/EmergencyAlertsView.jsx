import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  AlertOctagon,
  Send,
  XCircle,
  RefreshCw,
  CheckCircle2,
  Clock,
  Phone,
  MapPin,
  RotateCcw,
  Filter,
  ShieldCheck,
  Lock,
  ArrowRight,
  AlertTriangle,
  Megaphone,
  Users,
  X,
  ChevronDown,
  ChevronUp,
  Activity,
  Droplets,
  CloudRain,
  Radio,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

const HISTORY_FILTERS = [
  { id: 'all', label: 'All alerts' },
  { id: 'pending_approval', label: 'Pending approval' },
  { id: 'sms_sent', label: 'SMS sent' },
  { id: 'dismissed', label: 'Dismissed' },
  { id: 'failed', label: 'Failed' },
];

function formatDateTime(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return String(isoStr);
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function getSmsStatusBadge(status) {
  const s = String(status || 'not_sent').toLowerCase();
  if (s === 'delivered') {
    return {
      bg: 'rgba(34, 197, 94, 0.14)',
      border: 'rgba(34, 197, 94, 0.45)',
      color: 'var(--risk-low)',
      label: 'DELIVERED',
    };
  }
  if (s === 'sent') {
    return {
      bg: 'rgba(56, 189, 248, 0.15)',
      border: 'rgba(56, 189, 248, 0.45)',
      color: '#0284c7',
      label: 'SENT',
    };
  }
  if (s === 'dispatched' || s === 'submitted' || s === 'pending') {
    return {
      bg: 'rgba(234, 179, 8, 0.14)',
      border: 'rgba(234, 179, 8, 0.45)',
      color: 'var(--risk-moderate)',
      label: s.toUpperCase(),
    };
  }
  if (s === 'failed') {
    return {
      bg: 'rgba(239, 68, 68, 0.14)',
      border: 'rgba(239, 68, 68, 0.45)',
      color: 'var(--risk-critical)',
      label: 'FAILED',
    };
  }
  return {
    bg: 'var(--glass-bg-subtle)',
    border: 'var(--border-subtle)',
    color: 'var(--text-secondary)',
    label: 'NOT SENT',
  };
}

function getApprovalBadge(status) {
  if (status === 'approved') {
    return {
      bg: 'rgba(34, 197, 94, 0.14)',
      border: 'rgba(34, 197, 94, 0.45)',
      color: 'var(--risk-low)',
      label: 'APPROVED',
    };
  }
  if (status === 'dismissed') {
    return {
      bg: 'rgba(148, 163, 184, 0.14)',
      border: 'rgba(148, 163, 184, 0.4)',
      color: 'var(--text-muted)',
      label: 'DISMISSED',
    };
  }
  return {
    bg: 'rgba(239, 68, 68, 0.14)',
    border: 'rgba(239, 68, 68, 0.45)',
    color: 'var(--risk-critical)',
    label: 'PENDING APPROVAL',
  };
}

export default function EmergencyAlertsView({
  mode = 'user',
  viewKind = 'notifications', // 'management' | 'advisories' | 'notifications'
  emergencyState,
  onReloadEmergencyAlerts,
  onNavigateToSmsSettings,
  locations = [],
  advisories = [],
}) {
  const {
    isAdmin: roleIsAdmin,
    activeAuthToken,
    subscriber,
    isAuthenticated,
    isFirebaseAuthenticated,
  } = useAuth();

  const effectiveAdmin = Boolean(roleIsAdmin && mode === 'admin');
  const isAdvisoriesView = !effectiveAdmin && viewKind === 'advisories';
  const isUserNotificationsView = !effectiveAdmin && viewKind !== 'advisories';
  const hasDispatchAccess = effectiveAdmin;
  const hasAnySession = Boolean(activeAuthToken || isFirebaseAuthenticated);

  const [historyFilter, setHistoryFilter] = useState('all');
  const [busyAlertId, setBusyAlertId] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [simLoading, setSimLoading] = useState(false);
  const [simStationId, setSimStationId] = useState(locations[0]?.id || 1);
  const [feedback, setFeedback] = useState(null);

  // Admin Broadcast Composer & Subscriber Review State
  const [adminSubscribers, setAdminSubscribers] = useState([]);
  const [communityReports, setCommunityReports] = useState([]);
  const [expandedCommandAlertId, setExpandedCommandAlertId] = useState(null);
  const [broadcastStationId, setBroadcastStationId] = useState(locations[0]?.id || '');
  const [broadcastLocationName, setBroadcastLocationName] = useState(
    locations[0]?.name || 'Central Railway Underpass'
  );
  const [broadcastRiskLevel, setBroadcastRiskLevel] = useState('CRITICAL');
  const [broadcastScope, setBroadcastScope] = useState('all_verified');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [broadcastSending, setBroadcastSending] = useState(false);

  const loadSubscribersForAdmin = useCallback(async () => {
    if (!effectiveAdmin) return;
    try {
      const [subRes, repRes] = await Promise.allSettled([
        api.getAdminSubscribers(),
        api.getCommunityReportsScoped('all', ''),
      ]);
      if (subRes.status === 'fulfilled') {
        setAdminSubscribers(subRes.value?.subscribers || []);
      }
      if (repRes.status === 'fulfilled' && Array.isArray(repRes.value)) {
        setCommunityReports(repRes.value);
      }
    } catch {
      // Non-blocking
    }
  }, [effectiveAdmin]);

  useEffect(() => {
    loadSubscribersForAdmin();
  }, [loadSubscribersForAdmin]);

  const matchStationForAlert = useCallback(
    (alert) => {
      if (!alert || !locations?.length) return null;
      return (
        locations.find(
          (l) =>
            (alert.stationId && String(l.id) === String(alert.stationId)) ||
            (alert.locationName &&
              l.name?.toLowerCase().includes(alert.locationName.toLowerCase()))
        ) || null
      );
    },
    [locations]
  );

  const matchReportsForAlert = useCallback(
    (alert) => {
      if (!alert || !communityReports.length) return [];
      const needle = String(alert.locationName || '').toLowerCase();
      return communityReports
        .filter((r) => {
          const rLoc = String(r.location_name || '').toLowerCase();
          const rTitle = String(r.title || '').toLowerCase();
          return needle && (rLoc.includes(needle) || needle.includes(rLoc) || rTitle.includes(needle));
        })
        .slice(0, 3);
    },
    [communityReports]
  );

  useEffect(() => {
    if (!broadcastStationId && locations.length > 0) {
      setBroadcastStationId(locations[0].id);
      setBroadcastLocationName(locations[0].name);
    }
  }, [locations, broadcastStationId]);

  const eligibleSubscribers = useMemo(
    () =>
      adminSubscribers.filter((s) => {
        if (!s.verified || !s.enabled || !s.consentGiven) return false;
        if (broadcastScope === 'location_matched' && broadcastStationId) {
          return (s.subscriptions || []).some(
            (sub) =>
              sub.locationKey === `station:${broadcastStationId}` ||
              sub.locationName.toLowerCase().includes(broadcastLocationName.toLowerCase())
          );
        }
        return true;
      }),
    [adminSubscribers, broadcastScope, broadcastStationId, broadcastLocationName]
  );

  const defaultComposedMessage = useMemo(() => {
    const loc = broadcastLocationName.trim() || 'Monitored Flood Zone';
    return (
      broadcastMessage.trim() ||
      `FLOOD EMERGENCY ALERT (${broadcastRiskLevel}): Severe flood conditions detected at ${loc}. Avoid low-lying roads and move to higher ground immediately.`
    );
  }, [broadcastLocationName, broadcastRiskLevel, broadcastMessage]);

  const pendingAlerts = emergencyState?.pendingAlerts || [];
  const allHistory = emergencyState?.history || [];
  const counts = emergencyState?.counts || {
    total: 0,
    pending: 0,
    sent: 0,
    dismissed: 0,
    failed: 0,
  };

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'all') return allHistory;
    if (historyFilter === 'pending_approval') {
      return allHistory.filter((a) => a.approvalStatus === 'pending_approval');
    }
    if (historyFilter === 'sms_sent') {
      return allHistory.filter(
        (a) =>
          a.approvalStatus === 'approved' &&
          a.smsStatus !== 'failed' &&
          a.smsStatus !== 'not_sent'
      );
    }
    if (historyFilter === 'dismissed') {
      return allHistory.filter((a) => a.approvalStatus === 'dismissed');
    }
    if (historyFilter === 'failed') {
      return allHistory.filter((a) => a.smsStatus === 'failed');
    }
    return allHistory;
  }, [allHistory, historyFilter]);

  const handleApproveAndSend = async (alert) => {
    if (!effectiveAdmin || busyAlertId) return;
    setBusyAlertId(alert.id);
    setFeedback(null);
    const idempotencyKey = `approve_${alert.id}_${Date.now()}`;
    try {
      const res = await api.approveEmergencyAlert(
        alert.id,
        activeAuthToken,
        { subscriberId: subscriber?.id },
        idempotencyKey
      );
      if (res.alreadyApproved) {
        setFeedback({
          type: 'success',
          text: `Emergency SMS for ${alert.locationName} was already approved and submitted (duplicate send prevented).`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: `Emergency SMS submitted via TextBee to ${res.log?.maskedRecipient || alert.maskedRecipient} for ${alert.locationName} (Batch ID: ${res.log?.smsBatchId || 'pending'}, Status: ${String(res.log?.providerStatus || 'dispatched').toUpperCase()}).`,
        });
      }
      await onReloadEmergencyAlerts?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to dispatch emergency SMS.' });
      await onReloadEmergencyAlerts?.();
    } finally {
      setBusyAlertId('');
    }
  };

  const handleDismissAlert = async (alert) => {
    if (!effectiveAdmin || busyAlertId) return;
    setBusyAlertId(alert.id);
    setFeedback(null);
    try {
      await api.dismissEmergencyAlert(alert.id, activeAuthToken);
      setFeedback({
        type: 'success',
        text: `Alert for ${alert.locationName} dismissed without sending any SMS.`,
      });
      await onReloadEmergencyAlerts?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to dismiss alert.' });
    } finally {
      setBusyAlertId('');
    }
  };

  const handleRetryFailed = async (alert) => {
    if (!effectiveAdmin || busyAlertId) return;
    setBusyAlertId(alert.id);
    setFeedback(null);
    try {
      const res = await api.retryEmergencyAlert(alert.id, activeAuthToken, {
        subscriberId: subscriber?.id,
      });
      setFeedback({
        type: 'success',
        text: `Retry submitted via TextBee for ${alert.locationName} (Batch ID: ${res.log?.smsBatchId || 'pending'}).`,
      });
      await onReloadEmergencyAlerts?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Retry failed.' });
      await onReloadEmergencyAlerts?.();
    } finally {
      setBusyAlertId('');
    }
  };

  const handleSyncDelivery = async () => {
    if (!hasAnySession) return;
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await api.syncEmergencyAlertsStatus(activeAuthToken);
      setFeedback({
        type: res.errors?.length ? 'error' : 'success',
        text: res.errors?.length
          ? `Checked ${res.checkedBatches} batch(es). ${res.errors.join('; ')}`
          : `Checked ${res.checkedBatches} TextBee batch(es); updated ${res.updatedLogs} delivery record(s).`,
      });
      await onReloadEmergencyAlerts?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to sync delivery status.' });
    } finally {
      setSyncing(false);
    }
  };

  const handleTriggerCriticalTest = async () => {
    if (!effectiveAdmin) return;
    setSimLoading(true);
    setFeedback(null);
    try {
      const res = await api.testCriticalSmsSimulation(Number(simStationId), activeAuthToken);
      setFeedback({
        type: 'success',
        text: res.notes?.[0] || 'Critical flood alert approval request created (SMS not auto-sent).',
      });
      await onReloadEmergencyAlerts?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to trigger critical scenario.' });
    } finally {
      setSimLoading(false);
    }
  };

  const handleConfirmBroadcast = async () => {
    if (!effectiveAdmin || broadcastSending) return;
    setBroadcastSending(true);
    setFeedback(null);
    const idempotencyKey = `broadcast_${Date.now()}`;
    try {
      const res = await api.sendAdminEmergencyBroadcast(
        {
          confirmed: true,
          locationName: broadcastLocationName.trim() || 'Monitored Flood Zone',
          stationId: broadcastStationId ? Number(broadcastStationId) : undefined,
          riskLevel: broadcastRiskLevel,
          message: defaultComposedMessage,
          scope: broadcastScope,
        },
        idempotencyKey
      );
      setConfirmModalOpen(false);
      setBroadcastMessage('');
      setFeedback({
        type: 'success',
        text: `Emergency broadcast processed: ${res.submittedCount ?? res.dispatchedCount ?? 0} recipient(s) submitted via TextBee${res.failedCount ? `, ${res.failedCount} failed` : ''}.`,
      });
      await onReloadEmergencyAlerts?.();
      await loadSubscribersForAdmin();
    } catch (err) {
      setConfirmModalOpen(false);
      setFeedback({ type: 'error', text: err.message || 'Emergency broadcast failed.' });
    } finally {
      setBroadcastSending(false);
    }
  };

  // =========================================================================
  // PUBLIC USER VIEW A: OFFICIAL PUBLIC ADVISORIES (READ-ONLY)
  // =========================================================================
  if (isAdvisoriesView) {
    const elevatedZones = (locations || []).filter(
      (loc) => loc.current_risk_level === 'CRITICAL' || loc.current_risk_level === 'HIGH'
    );
    const publishedAlerts = allHistory.filter((a) => a.approvalStatus === 'approved');

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div
          className="glass-panel"
          style={{
            padding: '22px 24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '14px',
            borderColor: elevatedZones.length > 0 ? 'rgba(245, 158, 11, 0.45)' : 'var(--glass-border)',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--accent-text)', fontWeight: '900', fontSize: '1.18rem' }}>
              <Megaphone size={22} style={{ color: 'var(--risk-moderate)' }} />
              PUBLIC FLOOD ADVISORIES
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              Official public safety bulletins, elevated flood zones, and verified emergency advisories issued by city authorities.
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateToSmsSettings?.()}
            className="glass-btn-primary"
          >
            <Phone size={14} />
            My SMS Settings
          </button>
        </div>

        {/* Elevated Flood Zones */}
        <section className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ fontSize: '0.96rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertOctagon size={18} style={{ color: elevatedZones.length > 0 ? 'var(--risk-critical)' : 'var(--risk-low)' }} />
            Active High &amp; Critical Flood Zones ({elevatedZones.length})
          </div>
          {elevatedZones.length === 0 ? (
            <div className="glass-card" style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
              All monitored hydrological zones are currently within normal or moderate levels.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: '12px' }}>
              {elevatedZones.map((zone) => (
                <div
                  key={zone.id}
                  className="glass-card"
                  style={{
                    padding: '14px',
                    borderColor: zone.current_risk_level === 'CRITICAL' ? 'rgba(239, 68, 68, 0.45)' : 'rgba(249, 115, 22, 0.4)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ fontSize: '0.86rem', color: 'var(--text-primary)' }}>{zone.name}</strong>
                    <span className={`badge-risk ${zone.current_risk_level || 'HIGH'}`} style={{ fontSize: '0.67rem' }}>
                      {zone.current_risk_level} ({Math.round(zone.current_risk_score || 0)}/100)
                    </span>
                  </div>
                  <div className="tabular-nums" style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '6px' }}>
                    Rainfall: {zone.current_rainfall_rate_mm_h ?? 0} mm/h · Water Level: {zone.current_water_level_cm ?? 0} cm
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Official Advisories */}
        <section className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ fontSize: '0.96rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldAlert size={18} style={{ color: 'var(--risk-moderate)' }} />
            Official Flood Safety Bulletins ({advisories.length})
          </div>
          {advisories.length === 0 ? (
            <div className="glass-card" style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
              No active flood advisories at this time. Subscribe to SMS alerts in My SMS Settings for instant critical notifications.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '12px' }}>
              {advisories.map((adv) => (
                <div key={adv.id} className="glass-card" style={{ padding: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ fontSize: '0.85rem', color: 'var(--text-primary)' }}>{adv.locationName}</strong>
                    <span className={`badge-risk ${adv.riskLevel || 'HIGH'}`} style={{ fontSize: '0.66rem' }}>
                      {adv.riskLevel} ({adv.riskScore}/100)
                    </span>
                  </div>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '8px 0' }}>{adv.message}</p>
                  <div className="tabular-nums" style={{ fontSize: '0.69rem', color: 'var(--text-muted)' }}>
                    Issued: {formatDateTime(adv.issuedAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Published Emergency Bulletins */}
        {publishedAlerts.length > 0 && (
          <section className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '12px' }}>
              Verified Emergency Broadcasts ({publishedAlerts.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {publishedAlerts.slice(0, 12).map((item) => (
                <div key={item.id} className="glass-card" style={{ padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--text-primary)' }}>{item.locationName}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '2px' }}>{item.condition}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="badge-risk CRITICAL" style={{ fontSize: '0.66rem' }}>{item.riskLevel} ({item.riskScore}/100)</span>
                    <div className="tabular-nums" style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      {formatDateTime(item.approvedAt || item.detectedAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  // =========================================================================
  // PUBLIC USER VIEW B: PERSONAL EMERGENCY NOTIFICATIONS (READ-ONLY)
  // =========================================================================
  if (isUserNotificationsView) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div
          className="glass-panel"
          style={{
            padding: '22px 24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '14px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--accent-text)', fontWeight: '900', fontSize: '1.18rem' }}>
              <ShieldAlert size={22} />
              EMERGENCY NOTIFICATIONS
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              Track approved city emergency flood alerts and SMS delivery status for your verified phone subscription.
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateToSmsSettings?.()}
            className="glass-btn-primary"
          >
            <Phone size={14} />
            Manage My SMS Settings
          </button>
        </div>

        {/* Subscription Status Banner */}
        <div className="glass-panel" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-primary)' }}>
              Personal SMS Delivery Status
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              {subscriber?.verified
                ? `Verified mobile ${subscriber.maskedPhone} • ${subscriber.enabled ? 'SMS Alerts Active' : 'SMS Alerts Paused'} • ${subscriber.subscriptions?.length || 0} zone subscription(s)`
                : 'No verified mobile number linked yet. Verify your phone in My SMS Settings to receive critical flood SMS notifications.'}
            </div>
          </div>
          <span
            style={{
              padding: '4px 10px',
              borderRadius: '7px',
              fontSize: '0.7rem',
              fontWeight: '800',
              background: subscriber?.verified && subscriber?.enabled ? 'var(--risk-low-bg)' : 'var(--risk-moderate-bg)',
              border: `1px solid ${subscriber?.verified && subscriber?.enabled ? 'var(--risk-low)' : 'var(--risk-moderate)'}`,
              color: subscriber?.verified && subscriber?.enabled ? 'var(--risk-low)' : 'var(--risk-moderate)',
            }}
          >
            {subscriber?.verified ? (subscriber?.enabled ? 'SUBSCRIBED' : 'PAUSED') : 'NOT VERIFIED'}
          </span>
        </div>

        {/* Notification Feed */}
        <section className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ fontSize: '0.96rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={18} style={{ color: 'var(--accent-text)' }} />
            Emergency Notification History ({allHistory.length})
          </div>

          {allHistory.length === 0 ? (
            <div className="glass-card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
              No approved emergency notifications or personal SMS alerts recorded yet.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table" style={{ fontSize: '0.78rem' }}>
                <thead>
                  <tr>
                    <th>Location &amp; Condition</th>
                    <th>Risk Score</th>
                    <th>Timestamp</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {allHistory.map((item) => {
                    const smsBadge = getSmsStatusBadge(item.smsStatus);
                    return (
                      <tr key={item.id}>
                        <td>
                          <div style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{item.locationName}</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>{item.condition}</div>
                        </td>
                        <td className="tabular-nums">
                          <span style={{ fontWeight: '800', color: 'var(--risk-critical)' }}>{item.riskScore}/100</span>
                          <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>{item.riskLevel}</div>
                        </td>
                        <td className="tabular-nums" style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {formatDateTime(item.approvedAt || item.detectedAt)}
                        </td>
                        <td>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 8px',
                              borderRadius: '6px',
                              fontSize: '0.68rem',
                              fontWeight: '800',
                              background: smsBadge.bg,
                              border: `1px solid ${smsBadge.border}`,
                              color: smsBadge.color,
                            }}
                          >
                            {smsBadge.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    );
  }

  // =========================================================================
  // ADMIN VIEW: EMERGENCY ALERT APPROVALS, BROADCAST & DELIVERY LOGS
  // =========================================================================
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header Panel */}
      <div
        className="glass-panel"
        style={{
          padding: '22px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
          borderColor: pendingAlerts.length > 0 ? 'rgba(239, 68, 68, 0.45)' : 'var(--glass-border)',
        }}
      >
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              color: pendingAlerts.length > 0 ? 'var(--risk-critical)' : 'var(--accent-text)',
              fontWeight: '900',
              fontSize: '1.22rem',
              letterSpacing: '0.02em',
            }}
          >
            <ShieldAlert size={22} />
            EMERGENCY ALERT MANAGEMENT
            {pendingAlerts.length > 0 && (
              <span
                className="tabular-nums"
                style={{
                  fontSize: '0.72rem',
                  fontWeight: '800',
                  padding: '3px 9px',
                  borderRadius: '6px',
                  background: 'var(--risk-critical-bg)',
                  border: '1px solid rgba(239, 68, 68, 0.5)',
                  color: 'var(--risk-critical)',
                }}
              >
                {pendingAlerts.length} PENDING APPROVAL
              </span>
            )}
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Review critical station detections, compose custom emergency SMS broadcasts with mandatory confirmation, and track TextBee carrier delivery.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleSyncDelivery}
            disabled={syncing}
            className="glass-btn-secondary"
            style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Checking TextBee...' : 'Refresh Delivery Status'}
          </button>

          <button
            type="button"
            onClick={() => onNavigateToSmsSettings?.()}
            className="glass-btn-primary"
            style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            <Phone size={14} />
            SMS Management
          </button>
        </div>
      </div>

      {/* Inline Feedback Notice */}
      {feedback && (
        <div
          role="status"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            padding: '12px 16px',
            borderRadius: '12px',
            fontSize: '0.82rem',
            fontWeight: '600',
            background: feedback.type === 'error' ? 'var(--risk-critical-bg)' : 'var(--risk-low-bg)',
            border: `1px solid ${feedback.type === 'error' ? 'rgba(239, 68, 68, 0.45)' : 'rgba(34, 197, 94, 0.45)'}`,
            color: feedback.type === 'error' ? 'var(--risk-critical)' : 'var(--risk-low)',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {feedback.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} style={{ color: 'inherit', fontWeight: '800', fontSize: '0.75rem' }}>
            Dismiss
          </button>
        </div>
      )}

      {/* Summary KPI Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '12px' }}>
        {[
          { label: 'PENDING APPROVAL', value: counts.pending, color: 'var(--risk-critical)' },
          { label: 'SMS SUBMITTED / SENT', value: counts.sent, color: 'var(--risk-low)' },
          { label: 'DISMISSED ALERTS', value: counts.dismissed, color: 'var(--text-secondary)' },
          { label: 'FAILED DISPATCHES', value: counts.failed, color: 'var(--risk-high)' },
        ].map((item) => (
          <div key={item.label} className="glass-panel" style={{ padding: '14px 16px' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--text-muted)', letterSpacing: '0.04em' }}>
              {item.label}
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.65rem', fontWeight: '900', color: item.color, marginTop: '4px' }}>
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Admin Emergency SMS Composer & Broadcast Panel */}
      <section className="glass-panel" style={{ padding: '20px', borderColor: 'rgba(239, 68, 68, 0.35)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
          <div>
            <h2 style={{ fontSize: '0.98rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Megaphone size={18} style={{ color: 'var(--risk-critical)' }} />
              Compose & Dispatch Emergency Alert Broadcast (TextBee)
            </h2>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Select affected area, customize alert message, and review recipients in the confirmation dialog before sending.
            </div>
          </div>
          <span className="tabular-nums" style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--accent-text)' }}>
            <Users size={13} style={{ display: 'inline', marginRight: '4px' }} />
            {eligibleSubscribers.length} Eligible Verified Recipient(s)
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', marginBottom: '12px' }}>
          <div>
            <label style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
              Monitored Station (Optional Preset)
            </label>
            <select
              value={broadcastStationId}
              onChange={(e) => {
                const val = e.target.value;
                setBroadcastStationId(val);
                const found = locations.find((l) => String(l.id) === String(val));
                if (found) setBroadcastLocationName(found.name);
              }}
              className="glass-input"
            >
              <option value="">Custom Location</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name} ({loc.current_risk_level || 'LOW'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
              Affected Location Name
            </label>
            <input
              type="text"
              value={broadcastLocationName}
              onChange={(e) => setBroadcastLocationName(e.target.value)}
              className="glass-input"
              placeholder="Affected flood sector"
            />
          </div>

          <div>
            <label style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
              Risk Classification
            </label>
            <select
              value={broadcastRiskLevel}
              onChange={(e) => setBroadcastRiskLevel(e.target.value)}
              className="glass-input"
            >
              <option value="CRITICAL">CRITICAL</option>
              <option value="HIGH">HIGH</option>
            </select>
          </div>

          <div>
            <label style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
              Recipient Scope
            </label>
            <select
              value={broadcastScope}
              onChange={(e) => setBroadcastScope(e.target.value)}
              className="glass-input"
            >
              <option value="all_verified">All Verified Opted-In Subscribers</option>
              <option value="location_matched">Matched Location Subscribers</option>
            </select>
          </div>
        </div>

        <div style={{ marginBottom: '12px' }}>
          <label style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
            Emergency SMS Message Content
          </label>
          <textarea
            rows={2}
            value={broadcastMessage}
            onChange={(e) => setBroadcastMessage(e.target.value)}
            placeholder={defaultComposedMessage}
            className="glass-input"
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
            Duplicate identical broadcasts within 2 minutes are automatically prevented.
          </div>
          <button
            type="button"
            onClick={() => setConfirmModalOpen(true)}
            disabled={eligibleSubscribers.length === 0}
            style={{
              background: '#dc2626',
              color: '#ffffff',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: '9px',
              padding: '9px 16px',
              fontSize: '0.78rem',
              fontWeight: '800',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              opacity: eligibleSubscribers.length === 0 ? 0.55 : 1,
            }}
          >
            <Send size={14} />
            Review &amp; Send Emergency Alert
          </button>
        </div>
      </section>

      {/* Pending Critical Alert Approval Cards */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <h2 style={{ fontSize: '0.96rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertOctagon size={18} style={{ color: 'var(--risk-critical)' }} />
            CRITICAL FLOOD APPROVAL QUEUE ({pendingAlerts.length})
          </h2>

          {isAuthenticated && locations.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <select
                value={simStationId}
                onChange={(e) => setSimStationId(e.target.value)}
                className="glass-input"
                style={{ width: 'auto', minWidth: '200px', padding: '6px 10px', fontSize: '0.76rem' }}
                aria-label="Select station for critical test alert"
              >
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleTriggerCriticalTest}
                disabled={simLoading}
                className="glass-btn-secondary"
                style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
              >
                <ShieldAlert size={13} />
                {simLoading ? 'Creating...' : 'Simulate Critical Alert'}
              </button>
            </div>
          )}
        </div>

        {pendingAlerts.length === 0 ? (
          <div className="glass-panel" style={{ padding: '24px 20px', textAlign: 'center', color: 'var(--text-secondary)' }}>
            <ShieldCheck size={28} style={{ color: 'var(--risk-low)', margin: '0 auto 8px auto', display: 'block' }} />
            <div style={{ fontSize: '0.92rem', fontWeight: '800', color: 'var(--text-primary)' }}>
              No Pending Critical Flood Approvals
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
              Automatic critical station detections will queue here for administrator approval before SMS dispatch.
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '16px' }}>
            {pendingAlerts.map((alert) => {
              const smsBadge = getSmsStatusBadge(alert.smsStatus);
              const isBusy = busyAlertId === alert.id;
              const isExpanded = expandedCommandAlertId === alert.id;
              const matchedStation = matchStationForAlert(alert);
              const matchedReports = matchReportsForAlert(alert);
              const verifiedOptInCount = adminSubscribers.filter(
                (s) => s.verified && s.enabled && s.consentGiven
              ).length;
              const maskedDisplay =
                subscriber?.maskedPhone ||
                alert.maskedRecipient ||
                'Registered Subscribers';

              return (
                <article
                  key={alert.id}
                  className={`glass-panel ${isExpanded ? 'emergency-command-glow' : 'interactive-card-lift'}`}
                  style={{
                    padding: '20px',
                    borderColor: isExpanded ? 'rgba(239, 68, 68, 0.78)' : 'rgba(239, 68, 68, 0.5)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '14px',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <AlertOctagon size={18} style={{ color: 'var(--risk-critical)', flexShrink: 0 }} />
                        <span style={{ fontSize: '0.82rem', fontWeight: '900', letterSpacing: '0.04em', color: 'var(--risk-critical)' }}>
                          CRITICAL FLOOD CONDITION DETECTED
                        </span>
                      </div>
                      <span className="badge-risk CRITICAL badge-pulse-alert" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                        CRITICAL
                      </span>
                    </div>

                    <div className="glass-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.8rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Location:</span>
                        <strong style={{ color: 'var(--text-primary)', textAlign: 'right' }}>{alert.locationName}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Risk Score:</span>
                        <strong className="tabular-nums" style={{ color: 'var(--risk-critical)' }}>{alert.riskScore}/100</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                        <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>Condition:</span>
                        <span style={{ color: 'var(--text-primary)', textAlign: 'right' }}>{alert.condition}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Time:</span>
                        <span className="tabular-nums" style={{ color: 'var(--text-secondary)', textAlign: 'right' }}>
                          {formatDateTime(alert.detectedAt)}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Recipient:</span>
                        <strong className="tabular-nums" style={{ color: 'var(--accent-text)', textAlign: 'right' }}>
                          {maskedDisplay}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <span style={{ color: 'var(--text-muted)' }}>SMS Status:</span>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: '800',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            background: smsBadge.bg,
                            border: `1px solid ${smsBadge.border}`,
                            color: smsBadge.color,
                          }}
                        >
                          {smsBadge.label}
                        </span>
                      </div>
                    </div>

                    {/* Expandable Critical Incident Command Drawer */}
                    {isExpanded && (
                      <div
                        className="glass-card fade-slide-enter"
                        style={{
                          marginTop: '12px',
                          padding: '12px 14px',
                          borderColor: 'rgba(239, 68, 68, 0.4)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                          fontSize: '0.75rem',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: '900', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Radio size={13} /> INCIDENT COMMAND TELEMETRY
                          </span>
                          <span style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>
                            ID: {String(alert.id).slice(0, 12)}
                          </span>
                        </div>

                        {matchedStation ? (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                            <div style={{ padding: '7px 9px', borderRadius: '7px', background: 'var(--glass-bg-subtle)' }}>
                              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Water Level</div>
                              <div className="tabular-nums" style={{ fontWeight: '800', color: 'var(--risk-critical)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Droplets size={11} />
                                {matchedStation.current_water_level_cm ?? '—'} / {matchedStation.danger_water_level_cm ?? '—'} cm
                              </div>
                            </div>
                            <div style={{ padding: '7px 9px', borderRadius: '7px', background: 'var(--glass-bg-subtle)' }}>
                              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Rainfall Rate</div>
                              <div className="tabular-nums" style={{ fontWeight: '800', color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <CloudRain size={11} />
                                {matchedStation.current_rainfall_rate_mm_h ?? '—'} mm/h
                              </div>
                            </div>
                            <div style={{ padding: '7px 9px', borderRadius: '7px', background: 'var(--glass-bg-subtle)' }}>
                              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Live Score</div>
                              <div className="tabular-nums" style={{ fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Activity size={11} />
                                {Math.round(matchedStation.current_risk_score ?? alert.riskScore ?? 0)}/100
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            Live hydrological station record unavailable for exact match; alert triggered from ingested risk event.
                          </div>
                        )}

                        <div style={{ padding: '8px 10px', borderRadius: '7px', background: 'var(--glass-bg-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                          <span style={{ color: 'var(--text-secondary)' }}>
                            Eligible Opted-In SMS Subscribers: <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>{verifiedOptInCount}</strong>
                          </span>
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                            Gateway: TextBee Manual Approval Gate
                          </span>
                        </div>

                        <div>
                          <div style={{ fontSize: '0.7rem', fontWeight: '800', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                            Nearby Citizen Reports ({matchedReports.length})
                          </div>
                          {matchedReports.length === 0 ? (
                            <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>
                              No matching citizen flood reports submitted for {alert.locationName}.
                            </div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                              {matchedReports.map((rep) => (
                                <div key={rep.id} style={{ fontSize: '0.71rem', padding: '5px 8px', borderRadius: '6px', background: 'var(--glass-bg-subtle)', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                                  <span style={{ color: 'var(--text-primary)', fontWeight: '600' }}>{rep.title || rep.location_name}</span>
                                  <span style={{ color: rep.status === 'VERIFIED' ? 'var(--risk-low)' : 'var(--risk-moderate)', fontWeight: '800' }}>{rep.status}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => handleApproveAndSend(alert)}
                      disabled={isBusy}
                      style={{
                        flex: 1,
                        minWidth: '160px',
                        background: '#dc2626',
                        color: '#ffffff',
                        border: '1px solid rgba(255, 255, 255, 0.2)',
                        borderRadius: '9px',
                        padding: '10px 12px',
                        fontWeight: '800',
                        fontSize: '0.76rem',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '7px',
                        opacity: isBusy ? 0.65 : 1,
                      }}
                    >
                      <Send size={14} />
                      {isBusy ? 'SENDING SMS...' : 'SEND EMERGENCY SMS'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCommandAlertId((prev) => (prev === alert.id ? null : alert.id))
                      }
                      className="glass-btn-secondary"
                      style={{ padding: '10px 11px', fontSize: '0.74rem' }}
                    >
                      {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      {isExpanded ? 'Hide Command' : 'Command View'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDismissAlert(alert)}
                      disabled={isBusy}
                      className="glass-btn-secondary"
                      style={{ padding: '10px 12px' }}
                    >
                      <XCircle size={14} />
                      DISMISS
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Emergency Alert History Section */}
      <section className="glass-panel" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <h2 style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Clock size={18} style={{ color: 'var(--accent-text)' }} />
              Emergency Alert History
            </h2>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Complete audit log of critical flood detections, admin broadcasts, approvals, and TextBee delivery status.
            </div>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            <Filter size={14} style={{ color: 'var(--text-muted)' }} />
            {HISTORY_FILTERS.map((f) => {
              const active = historyFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHistoryFilter(f.id)}
                  style={{
                    background: active ? 'var(--accent-soft)' : 'var(--glass-bg-subtle)',
                    border: `1px solid ${active ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                    color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                    padding: '6px 11px',
                    borderRadius: '8px',
                    fontSize: '0.74rem',
                    fontWeight: active ? '800' : '600',
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="glass-card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
            No emergency alert records match the selected filter.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ fontSize: '0.78rem' }}>
              <thead>
                <tr>
                  <th>Location</th>
                  <th>Risk Score</th>
                  <th>Date / Time</th>
                  <th>Approval Status</th>
                  <th>SMS Status</th>
                  <th>Recipient</th>
                  <th>Admin Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredHistory.map((item) => {
                  const appBadge = getApprovalBadge(item.approvalStatus);
                  const smsBadge = getSmsStatusBadge(item.smsStatus);
                  const isBusy = busyAlertId === item.id;
                  return (
                    <tr key={item.id}>
                      <td>
                        <div style={{ fontWeight: '700', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <MapPin size={13} style={{ color: 'var(--risk-critical)', flexShrink: 0 }} />
                          <span>{item.locationName}</span>
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>{item.condition}</div>
                      </td>
                      <td className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                        <span style={{ fontWeight: '800', color: 'var(--risk-critical)' }}>{item.riskScore}/100</span>
                        <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>{item.riskLevel}</div>
                      </td>
                      <td className="tabular-nums" style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                        {formatDateTime(item.detectedAt)}
                      </td>
                      <td>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontSize: '0.68rem',
                            fontWeight: '800',
                            background: appBadge.bg,
                            border: `1px solid ${appBadge.border}`,
                            color: appBadge.color,
                          }}
                        >
                          {appBadge.label}
                        </span>
                      </td>
                      <td>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontSize: '0.68rem',
                            fontWeight: '800',
                            background: smsBadge.bg,
                            border: `1px solid ${smsBadge.border}`,
                            color: smsBadge.color,
                          }}
                        >
                          {smsBadge.label}
                        </span>
                        {item.smsBatchId && (
                          <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: '2px' }}>
                            {item.smsBatchId}
                          </div>
                        )}
                      </td>
                      <td className="tabular-nums" style={{ whiteSpace: 'nowrap', fontWeight: '700' }}>
                        {item.maskedRecipient || '—'}
                      </td>
                      <td>
                        {item.approvalStatus === 'pending_approval' ? (
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => handleApproveAndSend(item)}
                              disabled={isBusy}
                              style={{
                                background: '#dc2626',
                                color: '#ffffff',
                                borderRadius: '6px',
                                padding: '5px 9px',
                                fontSize: '0.7rem',
                                fontWeight: '800',
                              }}
                            >
                              Send SMS
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDismissAlert(item)}
                              disabled={isBusy}
                              className="glass-btn-secondary"
                              style={{ padding: '5px 9px', fontSize: '0.7rem' }}
                            >
                              Dismiss
                            </button>
                          </div>
                        ) : item.smsStatus === 'failed' ? (
                          <button
                            type="button"
                            onClick={() => handleRetryFailed(item)}
                            disabled={isBusy}
                            className="glass-btn-secondary"
                            style={{
                              padding: '5px 10px',
                              fontSize: '0.7rem',
                              color: 'var(--risk-critical)',
                              borderColor: 'rgba(239, 68, 68, 0.45)',
                            }}
                          >
                            <RotateCcw size={12} />
                            Retry SMS
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            {item.approvedByActor || item.dismissedByActor || 'Recorded'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Active Public Advisories */}
      {advisories.length > 0 && (
        <section className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Megaphone size={17} style={{ color: 'var(--risk-moderate)' }} />
            Active Public Advisories ({advisories.length})
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
            {advisories.map((adv) => (
              <div key={adv.id} className="glass-card" style={{ padding: '12px 14px', borderLeft: '4px solid var(--risk-critical)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <strong style={{ fontSize: '0.84rem', color: 'var(--text-primary)' }}>{adv.locationName}</strong>
                  <span className={`badge-risk ${adv.riskLevel || 'CRITICAL'}`} style={{ fontSize: '0.66rem' }}>
                    {adv.riskLevel} ({adv.riskScore}/100)
                  </span>
                </div>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', margin: '6px 0' }}>{adv.message}</p>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                  Issued: {formatDateTime(adv.issuedAt)}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Subscriber SMS Preferences Review (Masked Phones Only) */}
      <section className="glass-panel" style={{ padding: '20px' }}>
        <div style={{ fontSize: '0.92rem', fontWeight: '800', color: 'var(--text-primary)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Users size={16} style={{ color: 'var(--accent-text)' }} />
          Registered SMS Subscribers Policy Summary ({adminSubscribers.length})
        </div>
        {adminSubscribers.length === 0 ? (
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>No SMS subscribers registered yet.</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '10px' }}>
            {adminSubscribers.map((sub) => (
              <div key={sub.id} className="glass-card" style={{ padding: '10px 12px', fontSize: '0.75rem' }}>
                <div style={{ fontWeight: '800', color: 'var(--text-primary)' }}>{sub.name}</div>
                <div className="tabular-nums" style={{ color: 'var(--accent-text)', fontWeight: '700' }}>{sub.maskedPhone}</div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.68rem', marginTop: '3px' }}>
                  {sub.verified ? 'Verified' : 'Unverified'} • {sub.enabled ? 'Alerts ON' : 'Paused'} •{' '}
                  {sub.subscriptions?.length || 0} zone(s)
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* CONFIRM EMERGENCY ALERT MODAL */}
      {confirmModalOpen && (
        <div className="modal-overlay" onClick={() => !broadcastSending && setConfirmModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--risk-critical)' }}>
                <AlertOctagon size={19} />
                <span>CONFIRM EMERGENCY ALERT</span>
              </div>
              <button type="button" onClick={() => !broadcastSending && setConfirmModalOpen(false)} style={{ color: 'var(--text-muted)' }}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.82rem' }}>
              <div className="glass-card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div><strong>Affected Location:</strong> {broadcastLocationName}</div>
                <div><strong>Risk Classification:</strong> <span style={{ color: 'var(--risk-critical)', fontWeight: '800' }}>{broadcastRiskLevel}</span></div>
                <div><strong>Verified Recipients:</strong> <span className="tabular-nums" style={{ fontWeight: '800' }}>{eligibleSubscribers.length}</span> subscriber(s)</div>
              </div>
              <div>
                <div style={{ fontSize: '0.73rem', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '4px' }}>
                  Exact SMS Dispatch Message:
                </div>
                <div className="glass-card" style={{ padding: '10px 12px', fontSize: '0.78rem', color: 'var(--text-primary)', lineHeight: '1.45' }}>
                  {defaultComposedMessage}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                disabled={broadcastSending}
                onClick={() => setConfirmModalOpen(false)}
                className="glass-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={broadcastSending || eligibleSubscribers.length === 0}
                onClick={handleConfirmBroadcast}
                style={{
                  background: '#dc2626',
                  color: '#ffffff',
                  borderRadius: '8px',
                  padding: '8px 16px',
                  fontSize: '0.78rem',
                  fontWeight: '800',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Send size={14} />
                {broadcastSending ? 'Dispatching...' : 'CONFIRM & SEND SMS'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
