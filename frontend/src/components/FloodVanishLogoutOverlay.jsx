import React, { useEffect, useState } from 'react';
import { ShieldCheck, Waves, ArrowRight } from 'lucide-react';
import InteractiveWaterBackground from './InteractiveWaterBackground';

/**
 * Unauthenticated Flood-Vanish Logout Transition Screen.
 * Security contract: AuthContext has ALREADY cleared Firebase session, SMS tokens,
 * URL query routes, and protected state before this public overlay mounts.
 */
export default function FloodVanishLogoutOverlay({ onComplete }) {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const fadeMs = prefersReduced ? 180 : 1220;
    const doneMs = prefersReduced ? 360 : 1520;

    const fadeTimer = window.setTimeout(() => setFadingOut(true), fadeMs);
    const doneTimer = window.setTimeout(() => onComplete?.(), doneMs);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <InteractiveWaterBackground variant="logout">
      <div
        role="status"
        aria-live="polite"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          opacity: fadingOut ? 0 : 1,
          transition: 'opacity 0.28s ease-out',
        }}
      >
        <div
          className="logout-vanish-card"
          style={{
            maxWidth: '420px',
            width: '100%',
            padding: '28px 26px',
            borderRadius: '20px',
            background: 'rgba(6, 15, 30, 0.78)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1px solid rgba(103, 232, 249, 0.26)',
            boxShadow: '0 24px 60px rgba(2, 8, 23, 0.65)',
            textAlign: 'center',
            color: '#f8fafc',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div
            style={{
              width: '54px',
              height: '54px',
              borderRadius: '14px',
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid rgba(52, 211, 153, 0.45)',
              color: '#34d399',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ShieldCheck size={26} />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#67e8f9', fontSize: '0.72rem', fontWeight: '800', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
            <Waves size={14} />
            Urban Flood Control
          </div>

          <h2 style={{ fontSize: '1.35rem', fontWeight: '800', letterSpacing: '-0.02em', color: '#f8fafc' }}>
            Session secured. Stay safe.
          </h2>

          <p style={{ fontSize: '0.82rem', lineHeight: '1.5', color: '#cbd5e1' }}>
            Credentials cleared and telemetry access closed. Returning to sign-in portal...
          </p>

          <div className="logout-drain-bar" aria-hidden="true">
            <div className="logout-drain-bar-fill" />
          </div>

          <button
            type="button"
            onClick={() => onComplete?.()}
            style={{
              marginTop: '4px',
              padding: '8px 14px',
              borderRadius: '9px',
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(148, 163, 184, 0.3)',
              color: '#e2e8f0',
              fontSize: '0.75rem',
              fontWeight: '700',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            Continue to Sign In <ArrowRight size={13} />
          </button>
        </div>
      </div>
    </InteractiveWaterBackground>
  );
}
