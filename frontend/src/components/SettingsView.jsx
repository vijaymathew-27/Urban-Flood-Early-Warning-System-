import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Palette,
  Sun,
  Moon,
  Sparkles,
  Check,
  RotateCcw,
  X,
  Sliders,
  Eye,
  Shield,
  MapPin,
  Droplets,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import {
  useTheme,
  clamp,
  hexToRgb,
  rgbToHex,
  rgbToHsv,
  hsvToRgb,
  computeThemeCssVars,
} from '../context/ThemeContext';

const PRESET_SWATCHES = [
  { name: 'Cyber Cyan', hex: '#00f5ff' },
  { name: 'Azure Core', hex: '#0284c7' },
  { name: 'Electric Violet', hex: '#8b5cf6' },
  { name: 'Emerald Pulse', hex: '#10b981' },
  { name: 'Solar Amber', hex: '#f59e0b' },
  { name: 'Crimson Neon', hex: '#f43f5e' },
  { name: 'Cobalt Indigo', hex: '#4f46e5' },
  { name: 'Mint Horizon', hex: '#14b8a6' },
];

const GLASS_PRESETS = {
  subtle: { blurPx: 8, transparency: 90, borderOpacity: 16 },
  medium: { blurPx: 16, transparency: 82, borderOpacity: 24 },
  high: { blurPx: 26, transparency: 68, borderOpacity: 36 },
};

function DragRgbColorPicker({ accentRgb, accentHex, onChangeRgb }) {
  const [hsv, setHsv] = useState(() => rgbToHsv(accentRgb));
  const [hexInput, setHexInput] = useState(accentHex);
  const svBoxRef = useRef(null);
  const hueBarRef = useRef(null);
  const draggingSvRef = useRef(false);
  const draggingHueRef = useRef(false);

  // Sync external color updates (like presets or Reset Default)
  useEffect(() => {
    setHexInput(accentHex);
    const currentComputedHex = rgbToHex(hsvToRgb(hsv));
    if (currentComputedHex.toLowerCase() !== accentHex.toLowerCase()) {
      setHsv(rgbToHsv(accentRgb));
    }
  }, [accentHex, accentRgb]);

  const commitHsv = useCallback(
    (nextHsv) => {
      setHsv(nextHsv);
      const nextRgb = hsvToRgb(nextHsv);
      onChangeRgb(nextRgb);
    },
    [onChangeRgb]
  );

  const updateSvFromPointer = useCallback(
    (clientX, clientY) => {
      const box = svBoxRef.current;
      if (!box) return;
      const rect = box.getBoundingClientRect();
      const s = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
      const v = clamp((1 - (clientY - rect.top) / rect.height) * 100, 0, 100);
      commitHsv({ ...hsv, s: Math.round(s), v: Math.round(v) });
    },
    [hsv, commitHsv]
  );

  const updateHueFromPointer = useCallback(
    (clientX) => {
      const bar = hueBarRef.current;
      if (!bar) return;
      const rect = bar.getBoundingClientRect();
      const h = clamp(((clientX - rect.left) / rect.width) * 360, 0, 359);
      commitHsv({ ...hsv, h: Math.round(h) });
    },
    [hsv, commitHsv]
  );

  const handleHexChange = (val) => {
    setHexInput(val);
    const parsed = hexToRgb(val);
    if (parsed) {
      setHsv(rgbToHsv(parsed));
      onChangeRgb(parsed);
    }
  };

  const handleChannelChange = (channel, rawVal) => {
    const val = clamp(Number(rawVal || 0), 0, 255);
    const next = { ...accentRgb, [channel]: val };
    setHsv(rgbToHsv(next));
    onChangeRgb(next);
  };

  const hueColor = `hsl(${hsv.h}, 100%, 50%)`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* 2D Drag Saturation / Brightness Gradient Canvas */}
      <div
        ref={svBoxRef}
        role="slider"
        aria-label="Color Saturation and Brightness Canvas"
        tabIndex={0}
        onPointerDown={(e) => {
          draggingSvRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateSvFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (draggingSvRef.current) {
            updateSvFromPointer(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          draggingSvRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        style={{
          position: 'relative',
          width: '100%',
          height: '180px',
          borderRadius: '12px',
          cursor: 'crosshair',
          touchAction: 'none',
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${hueColor})`,
          border: '1px solid var(--border-subtle)',
          boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: `${hsv.s}%`,
            top: `${100 - hsv.v}%`,
            width: '18px',
            height: '18px',
            borderRadius: '50%',
            transform: 'translate(-50%, -50%)',
            border: '2.5px solid #ffffff',
            background: accentHex,
            boxShadow: '0 0 0 1.5px rgba(0,0,0,0.7), 0 4px 10px rgba(0,0,0,0.45)',
            pointerEvents: 'none',
          }}
        />
      </div>

      {/* Horizontal Drag Hue Slider */}
      <div
        ref={hueBarRef}
        role="slider"
        aria-label="Color Hue Slider"
        aria-valuenow={hsv.h}
        aria-valuemin={0}
        aria-valuemax={360}
        tabIndex={0}
        onPointerDown={(e) => {
          draggingHueRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateHueFromPointer(e.clientX);
        }}
        onPointerMove={(e) => {
          if (draggingHueRef.current) {
            updateHueFromPointer(e.clientX);
          }
        }}
        onPointerUp={(e) => {
          draggingHueRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        style={{
          position: 'relative',
          width: '100%',
          height: '18px',
          borderRadius: '999px',
          cursor: 'ew-resize',
          touchAction: 'none',
          background:
            'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: `${(hsv.h / 360) * 100}%`,
            top: '50%',
            width: '20px',
            height: '20px',
            borderRadius: '50%',
            transform: 'translate(-50%, -50%)',
            background: hueColor,
            border: '2.5px solid #ffffff',
            boxShadow: '0 2px 6px rgba(0,0,0,0.55)',
            pointerEvents: 'none',
          }}
        />
      </div>

      {/* Swatch + HEX + R/G/B Numeric Inputs */}
      <div style={{ display: 'grid', gridTemplateColumns: '48px 1.2fr 0.7fr 0.7fr 0.7fr', gap: '8px', alignItems: 'end' }}>
        <div
          title={`Selected Accent: ${accentHex}`}
          style={{
            width: '44px',
            height: '38px',
            borderRadius: '10px',
            background: accentHex,
            border: '2px solid var(--border-highlight)',
            boxShadow: `0 0 16px rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, 0.45)`,
          }}
        />
        <div>
          <label style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: '700' }}>
            HEX
          </label>
          <input
            type="text"
            value={hexInput}
            onChange={(e) => handleHexChange(e.target.value)}
            maxLength={7}
            className="glass-input"
            style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', padding: '7px 9px' }}
          />
        </div>
        {(['r', 'g', 'b']).map((ch) => (
          <div key={ch}>
            <label style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: '700', textTransform: 'uppercase' }}>
              {ch}
            </label>
            <input
              type="number"
              min={0}
              max={255}
              value={accentRgb[ch]}
              onChange={(e) => handleChannelChange(ch, e.target.value)}
              className="glass-input"
              style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', padding: '7px 8px' }}
            />
          </div>
        ))}
      </div>

      {/* Quick Curated Futuristic Swatches */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '600' }}>Presets:</span>
        {PRESET_SWATCHES.map((swatch) => {
          const active = swatch.hex.toLowerCase() === accentHex.toLowerCase();
          return (
            <button
              key={swatch.hex}
              type="button"
              title={swatch.name}
              onClick={() => {
                const rgb = hexToRgb(swatch.hex);
                if (rgb) {
                  setHsv(rgbToHsv(rgb));
                  onChangeRgb(rgb);
                }
              }}
              style={{
                width: '24px',
                height: '24px',
                borderRadius: '7px',
                background: swatch.hex,
                border: active ? '2px solid var(--text-primary)' : '1px solid rgba(255,255,255,0.25)',
                boxShadow: active ? `0 0 12px ${swatch.hex}` : 'none',
                transform: active ? 'scale(1.12)' : 'scale(1)',
                transition: 'transform 0.15s ease',
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

export default function SettingsView({ embedded = false } = {}) {
  const {
    draftTheme,
    updateDraft,
    applyDraftTheme,
    cancelDraftChanges,
    resetDefaultTheme,
    hasUnsavedChanges,
    isSaving,
    saveNotice,
  } = useTheme();

  // Compute scoped CSS custom properties purely for the isolated Live Preview Card
  const previewCssVars = computeThemeCssVars(draftTheme);

  const handleModeSelect = (mode) => {
    updateDraft((prev) => {
      let nextAccentRgb = prev.accentRgb;
      let nextAccentHex = prev.accentHex;
      if (mode === 'light' && prev.accentHex.toLowerCase() === '#00f5ff') {
        nextAccentRgb = { r: 2, g: 132, b: 199 };
        nextAccentHex = '#0284c7';
      } else if (mode === 'dark' && prev.accentHex.toLowerCase() === '#0284c7') {
        nextAccentRgb = { r: 0, g: 245, b: 255 };
        nextAccentHex = '#00f5ff';
      }
      return {
        ...prev,
        themeMode: mode,
        basePolarity: mode === 'light' ? 'light' : mode === 'dark' ? 'dark' : prev.basePolarity,
        accentRgb: nextAccentRgb,
        accentHex: nextAccentHex,
      };
    });
  };

  const handleGlassPreset = (presetKey) => {
    const preset = GLASS_PRESETS[presetKey];
    if (!preset) return;
    updateDraft((prev) => ({
      ...prev,
      glassmorphism: {
        ...prev.glassmorphism,
        enabled: true,
        intensity: presetKey,
        ...preset,
      },
    }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '1440px', margin: '0 auto' }}>
      {/* Header Banner */}
      <div
        className="glass-panel"
        style={{
          padding: '18px 22px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'var(--accent-primary)',
              color: 'var(--accent-contrast)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 18px var(--accent-glow)',
            }}
          >
            <Palette size={22} />
          </div>
          <div>
            <h1 style={{ fontSize: embedded ? '1rem' : '1.15rem', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '0.02em' }}>
              PERSONALIZED UI/UX &amp; GLASSMORPHISM SETTINGS
            </h1>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              Customize Light Mode, Dark Mode, live drag RGB accent colors, and frosted glass depth. Test changes in the live preview before applying.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {hasUnsavedChanges && (
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: '700',
                padding: '5px 10px',
                borderRadius: '8px',
                background: 'var(--risk-moderate-bg)',
                color: 'var(--risk-moderate)',
                border: '1px solid var(--risk-moderate)',
              }}
            >
              Unsaved Preview Changes
            </span>
          )}
          <button type="button" onClick={resetDefaultTheme} className="glass-btn-secondary">
            <RotateCcw size={14} /> RESET DEFAULT
          </button>
          <button
            type="button"
            onClick={cancelDraftChanges}
            disabled={!hasUnsavedChanges}
            className="glass-btn-secondary"
            style={{ opacity: hasUnsavedChanges ? 1 : 0.5 }}
          >
            <X size={14} /> CANCEL
          </button>
          <button
            type="button"
            onClick={applyDraftTheme}
            disabled={isSaving}
            className="glass-btn-primary"
          >
            <Check size={15} /> {isSaving ? 'SAVING...' : 'APPLY THEME'}
          </button>
        </div>
      </div>

      {saveNotice && (
        <div
          className="glass-panel"
          style={{
            padding: '10px 16px',
            borderColor: saveNotice.type === 'success' ? 'var(--risk-low)' : 'var(--accent-primary)',
            color: saveNotice.type === 'success' ? 'var(--risk-low)' : 'var(--accent-text)',
            fontSize: '0.8rem',
            fontWeight: '600',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <CheckCircle2 size={16} />
          <span>{saveNotice.text}</span>
        </div>
      )}

      {/* Main Two-Column Settings Layout */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px', alignItems: 'start' }}>
        {/* LEFT COLUMN: Controls (Theme Mode, RGB Picker, Glassmorphism) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* 1. Theme Mode Selector */}
          <section className="glass-panel" style={{ padding: '18px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <Sparkles size={16} style={{ color: 'var(--accent-text)' }} />
              <h2 style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                1. APPEARANCE MODE
              </h2>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
              {[
                { id: 'light', label: 'LIGHT MODE', desc: 'Crisp high-daylight surfaces', icon: Sun },
                { id: 'dark', label: 'DARK MODE', desc: 'Command-room obsidian glass', icon: Moon },
                { id: 'custom', label: 'RGB CUSTOM', desc: 'Dynamic custom accent spectrum', icon: Palette },
              ].map((m) => {
                const Icon = m.icon;
                const selected = draftTheme.themeMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleModeSelect(m.id)}
                    style={{
                      textAlign: 'left',
                      padding: '12px',
                      borderRadius: '12px',
                      background: selected ? 'var(--accent-soft)' : 'var(--glass-bg-subtle)',
                      border: selected ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Icon size={17} style={{ color: selected ? 'var(--accent-text)' : 'var(--text-secondary)' }} />
                      {selected && <Check size={14} style={{ color: 'var(--accent-text)' }} />}
                    </div>
                    <div style={{ fontSize: '0.76rem', fontWeight: '800' }}>{m.label}</div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', lineHeight: '1.3' }}>{m.desc}</div>
                  </button>
                );
              })}
            </div>

            {draftTheme.themeMode === 'custom' && (
              <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: '10px', background: 'var(--glass-bg-subtle)', border: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
                  Base Canvas Surface
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {(['dark', 'light']).map((pol) => (
                    <button
                      key={pol}
                      type="button"
                      onClick={() => updateDraft((p) => ({ ...p, basePolarity: pol }))}
                      style={{
                        padding: '5px 11px',
                        borderRadius: '7px',
                        fontSize: '0.72rem',
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        background: draftTheme.basePolarity === pol ? 'var(--accent-primary)' : 'transparent',
                        color: draftTheme.basePolarity === pol ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      {pol}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 2. Interactive Drag-Based RGB Color Picker */}
          <section className="glass-panel" style={{ padding: '18px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sliders size={16} style={{ color: 'var(--accent-text)' }} />
                <h2 style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                  2. INTERACTIVE RGB ACCENT PICKER
                </h2>
              </div>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                Drag canvas & hue bar
              </span>
            </div>

            <DragRgbColorPicker
              accentRgb={draftTheme.accentRgb}
              accentHex={draftTheme.accentHex}
              onChangeRgb={(nextRgb) =>
                updateDraft((prev) => ({
                  ...prev,
                  themeMode: 'custom',
                  accentRgb: nextRgb,
                  accentHex: rgbToHex(nextRgb),
                }))
              }
            />
          </section>

          {/* 3. Glassmorphism Controls */}
          <section className="glass-panel" style={{ padding: '18px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Layers size={16} style={{ color: 'var(--accent-text)' }} />
                <h2 style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                  3. GLASSMORPHISM CONTROLS
                </h2>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.76rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={draftTheme.glassmorphism.enabled}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      glassmorphism: { ...prev.glassmorphism, enabled: e.target.checked },
                    }))
                  }
                />
                Enable Frosted Glass
              </label>
            </div>

            {/* Intensity Presets */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '14px' }}>
              {(['subtle', 'medium', 'high']).map((preset) => {
                const active = draftTheme.glassmorphism.intensity === preset && draftTheme.glassmorphism.enabled;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleGlassPreset(preset)}
                    style={{
                      padding: '8px',
                      borderRadius: '8px',
                      fontSize: '0.74rem',
                      fontWeight: '700',
                      textTransform: 'capitalize',
                      background: active ? 'var(--accent-soft)' : 'var(--glass-bg-subtle)',
                      border: active ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                    }}
                  >
                    {preset} Glass
                  </button>
                );
              })}
            </div>

            {/* Sliders */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', opacity: draftTheme.glassmorphism.enabled ? 1 : 0.45 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', marginBottom: '4px' }}>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: '600' }}>Backdrop Blur</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-text)', fontWeight: '700' }}>
                    {draftTheme.glassmorphism.blurPx}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={32}
                  disabled={!draftTheme.glassmorphism.enabled}
                  value={draftTheme.glassmorphism.blurPx}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      glassmorphism: { ...prev.glassmorphism, blurPx: Number(e.target.value) },
                    }))
                  }
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', marginBottom: '4px' }}>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: '600' }}>Panel Surface Opacity</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-text)', fontWeight: '700' }}>
                    {draftTheme.glassmorphism.transparency}%
                  </span>
                </div>
                <input
                  type="range"
                  min={55}
                  max={98}
                  disabled={!draftTheme.glassmorphism.enabled}
                  value={draftTheme.glassmorphism.transparency}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      glassmorphism: { ...prev.glassmorphism, transparency: Number(e.target.value) },
                    }))
                  }
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', marginBottom: '4px' }}>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: '600' }}>Border Glow Luminance</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-text)', fontWeight: '700' }}>
                    {draftTheme.glassmorphism.borderOpacity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={65}
                  disabled={!draftTheme.glassmorphism.enabled}
                  value={draftTheme.glassmorphism.borderOpacity}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      glassmorphism: { ...prev.glassmorphism, borderOpacity: Number(e.target.value) },
                    }))
                  }
                  style={{ width: '100%' }}
                />
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Dedicated Live Theme Preview Container */}
        <section
          className="glass-panel"
          style={{
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Eye size={16} style={{ color: 'var(--accent-text)' }} />
              <h2 style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                LIVE THEME PREVIEW
              </h2>
            </div>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              Reflects draft edits before applying
            </span>
          </div>

          {/* Isolated Preview Canvas */}
          <div
            style={{
              ...previewCssVars,
              background: previewCssVars['--bg-app-gradient'],
              borderRadius: '14px',
              border: `1px solid ${previewCssVars['--glass-accent-border']}`,
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              color: previewCssVars['--text-primary'],
              boxShadow: previewCssVars['--glass-shadow'],
            }}
          >
            {/* Preview Mini Header + Active Nav Tab */}
            <div
              style={{
                background: previewCssVars['--glass-header-bg'],
                backdropFilter: `blur(${previewCssVars['--glass-blur']})`,
                WebkitBackdropFilter: `blur(${previewCssVars['--glass-blur']})`,
                border: `1px solid ${previewCssVars['--glass-border']}`,
                borderRadius: '12px',
                padding: '10px 12px',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '7px',
                    background: previewCssVars['--accent-primary'],
                    color: previewCssVars['--accent-contrast'],
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Shield size={14} />
                </div>
                <span style={{ fontSize: '0.78rem', fontWeight: '800', color: previewCssVars['--text-primary'] }}>
                  FLOOD <span style={{ color: previewCssVars['--accent-text'] }}>INTELLIGENCE</span>
                </span>
              </div>

              <div style={{ display: 'flex', gap: '6px' }}>
                <span
                  style={{
                    padding: '4px 10px',
                    borderRadius: '7px',
                    fontSize: '0.7rem',
                    fontWeight: '700',
                    background: previewCssVars['--accent-soft'],
                    border: `1px solid ${previewCssVars['--accent-primary']}`,
                    color: previewCssVars['--accent-text'],
                  }}
                >
                  Live Location
                </span>
                <span
                  style={{
                    padding: '4px 10px',
                    borderRadius: '7px',
                    fontSize: '0.7rem',
                    fontWeight: '600',
                    color: previewCssVars['--text-muted'],
                  }}
                >
                  Overview
                </span>
              </div>
            </div>

            {/* Preview Dashboard Cards Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div
                style={{
                  background: previewCssVars['--glass-bg'],
                  backdropFilter: `blur(${previewCssVars['--glass-blur']})`,
                  WebkitBackdropFilter: `blur(${previewCssVars['--glass-blur']})`,
                  borderTop: `1px solid ${previewCssVars['--glass-border']}`,
                  borderRight: `1px solid ${previewCssVars['--glass-border']}`,
                  borderBottom: `1px solid ${previewCssVars['--glass-border']}`,
                  borderLeft: `4px solid ${previewCssVars['--risk-high']}`,
                  borderRadius: '12px',
                  padding: '12px',
                }}
              >
                <div style={{ fontSize: '0.66rem', color: previewCssVars['--text-muted'], fontWeight: '700' }}>
                  SENSOR RISK SCORE
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '4px' }}>
                  <span style={{ fontSize: '1.5rem', fontWeight: '800', fontFamily: 'var(--font-mono)', color: previewCssVars['--text-primary'] }}>
                    68.4
                  </span>
                  <span
                    style={{
                      fontSize: '0.65rem',
                      fontWeight: '800',
                      padding: '2px 7px',
                      borderRadius: '5px',
                      background: previewCssVars['--risk-high-bg'],
                      color: previewCssVars['--risk-high'],
                      border: `1px solid ${previewCssVars['--risk-high']}`,
                    }}
                  >
                    HIGH
                  </span>
                </div>
                <div style={{ fontSize: '0.68rem', color: previewCssVars['--text-secondary'], marginTop: '4px' }}>
                  Semantic risk colors remain fixed
                </div>
              </div>

              <div
                style={{
                  background: previewCssVars['--glass-bg'],
                  backdropFilter: `blur(${previewCssVars['--glass-blur']})`,
                  WebkitBackdropFilter: `blur(${previewCssVars['--glass-blur']})`,
                  border: `1px solid ${previewCssVars['--glass-border']}`,
                  borderRadius: '12px',
                  padding: '12px',
                }}
              >
                <div style={{ fontSize: '0.66rem', color: previewCssVars['--text-muted'], fontWeight: '700', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Droplets size={12} style={{ color: previewCssVars['--accent-text'] }} /> CANAL HYDROGRAPH
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '46px', marginTop: '10px' }}>
                  {[35, 52, 74, 61, 88, 45].map((pct, i) => (
                    <div
                      key={i}
                      style={{
                        flex: 1,
                        height: `${pct}%`,
                        borderRadius: '4px 4px 2px 2px',
                        background:
                          pct >= 80
                            ? previewCssVars['--risk-critical']
                            : pct >= 60
                            ? previewCssVars['--risk-high']
                            : previewCssVars['--accent-primary'],
                        opacity: 0.9,
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Preview Map Control Strip + Action Buttons */}
            <div
              style={{
                background: previewCssVars['--glass-bg'],
                backdropFilter: `blur(${previewCssVars['--glass-blur']})`,
                WebkitBackdropFilter: `blur(${previewCssVars['--glass-blur']})`,
                border: `1px solid ${previewCssVars['--glass-accent-border']}`,
                borderRadius: '12px',
                padding: '12px',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MapPin size={15} style={{ color: previewCssVars['--accent-text'] }} />
                <span style={{ fontSize: '0.75rem', fontWeight: '700', color: previewCssVars['--text-primary'] }}>
                  Google Maps Layer Control
                </span>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <span
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    fontSize: '0.72rem',
                    fontWeight: '800',
                    background: previewCssVars['--accent-primary'],
                    color: previewCssVars['--accent-contrast'],
                    boxShadow: `0 0 12px ${previewCssVars['--accent-glow']}`,
                  }}
                >
                  Detect GPS
                </span>
                <span
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    fontSize: '0.72rem',
                    fontWeight: '700',
                    background: previewCssVars['--accent-soft'],
                    border: `1px solid ${previewCssVars['--accent-primary']}`,
                    color: previewCssVars['--accent-text'],
                  }}
                >
                  Street View
                </span>
              </div>
            </div>

            {/* Semantic Legend Confirmation Strip */}
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '0.68rem', color: previewCssVars['--text-secondary'] }}>
              <span>Flood Risk Indicators (Fixed):</span>
              <div style={{ display: 'flex', gap: '10px', fontWeight: '700' }}>
                <span style={{ color: previewCssVars['--risk-low'] }}>● LOW</span>
                <span style={{ color: previewCssVars['--risk-moderate'] }}>● MODERATE</span>
                <span style={{ color: previewCssVars['--risk-high'] }}>● HIGH</span>
                <span style={{ color: previewCssVars['--risk-critical'] }}>● CRITICAL</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
