import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { api } from '../services/api';
import { useAuth } from './AuthContext';

const STORAGE_KEY = 'ufews_theme_preferences_v2';
const PROFILE_STORAGE_KEY = 'ufews_preference_profile_id_v1';

export const DEFAULT_THEME = {
  themeMode: 'dark', // 'dark' | 'light' | 'custom'
  basePolarity: 'dark', // 'dark' | 'light'
  accentHex: '#00f5ff',
  accentRgb: { r: 0, g: 245, b: 255 },
  glassmorphism: {
    enabled: true,
    intensity: 'medium', // 'subtle' | 'medium' | 'high'
    blurPx: 16,
    transparency: 82, // surface opacity % (55 - 98)
    borderOpacity: 24, // border opacity % (8 - 65)
  },
};

export function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

export function rgbToHex({ r, g, b }) {
  const toHex = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hexToRgb(hex) {
  const clean = String(hex || '').trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHsv({ r, g, b }) {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h: Math.round(h), s: Math.round(s), v: Math.round(v) };
}

export function hsvToRgb({ h, s, v }) {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = vn - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hn < 60) { r1 = c; g1 = x; b1 = 0; }
  else if (hn < 120) { r1 = x; g1 = c; b1 = 0; }
  else if (hn < 180) { r1 = 0; g1 = c; b1 = x; }
  else if (hn < 240) { r1 = 0; g1 = x; b1 = c; }
  else if (hn < 300) { r1 = x; g1 = 0; b1 = c; }
  else { r1 = c; g1 = 0; b1 = x; }

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

function getRelativeLuminance({ r, g, b }) {
  const toLinear = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastTextForRgb(rgb) {
  const lum = getRelativeLuminance(rgb);
  return lum > 0.36 ? '#06101c' : '#ffffff';
}

// Derive an accessible accent text color when placed on light or dark glass surfaces
function getAccessibleAccentOnSurface(rgb, isLight) {
  const lum = getRelativeLuminance(rgb);
  if (isLight && lum > 0.32) {
    // Deepen bright neon hues on light backgrounds to maintain WCAG >= 4.5:1 legibility
    const factor = 0.56;
    return rgbToHex({
      r: rgb.r * factor,
      g: rgb.g * factor,
      b: rgb.b * factor,
    });
  }
  if (!isLight && lum < 0.14) {
    // Lift very dark shades on dark backgrounds so labels/icons remain readable
    const lift = 120;
    return rgbToHex({
      r: Math.min(255, rgb.r + lift),
      g: Math.min(255, rgb.g + lift),
      b: Math.min(255, rgb.b + lift),
    });
  }
  return rgbToHex(rgb);
}

export function normalizeTheme(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const themeMode =
    input.themeMode === 'light' || input.themeMode === 'custom' || input.themeMode === 'dark'
      ? input.themeMode
      : DEFAULT_THEME.themeMode;

  const basePolarity =
    themeMode === 'light'
      ? 'light'
      : themeMode === 'dark'
      ? 'dark'
      : input.basePolarity === 'light'
      ? 'light'
      : 'dark';

  let accentRgb = DEFAULT_THEME.accentRgb;
  if (themeMode === 'light' && !input.accentHex && !input.accentRgb) {
    accentRgb = { r: 2, g: 132, b: 199 };
  } else if (input.accentHex && hexToRgb(input.accentHex)) {
    accentRgb = hexToRgb(input.accentHex);
  } else if (input.accentRgb && typeof input.accentRgb === 'object') {
    accentRgb = {
      r: clamp(Number(input.accentRgb.r ?? 0), 0, 255),
      g: clamp(Number(input.accentRgb.g ?? 245), 0, 255),
      b: clamp(Number(input.accentRgb.b ?? 255), 0, 255),
    };
  }
  const accentHex = rgbToHex(accentRgb);

  const g = input.glassmorphism && typeof input.glassmorphism === 'object' ? input.glassmorphism : {};
  const intensity =
    g.intensity === 'subtle' || g.intensity === 'high' || g.intensity === 'medium'
      ? g.intensity
      : DEFAULT_THEME.glassmorphism.intensity;

  return {
    themeMode,
    basePolarity,
    accentHex,
    accentRgb,
    glassmorphism: {
      enabled: typeof g.enabled === 'boolean' ? g.enabled : DEFAULT_THEME.glassmorphism.enabled,
      intensity,
      blurPx: clamp(Number(g.blurPx ?? DEFAULT_THEME.glassmorphism.blurPx), 0, 32),
      transparency: clamp(Number(g.transparency ?? DEFAULT_THEME.glassmorphism.transparency), 55, 98),
      borderOpacity: clamp(Number(g.borderOpacity ?? DEFAULT_THEME.glassmorphism.borderOpacity), 8, 65),
    },
  };
}

export function computeThemeCssVars(rawTheme) {
  const theme = normalizeTheme(rawTheme);
  const isLight = theme.themeMode === 'light' || (theme.themeMode === 'custom' && theme.basePolarity === 'light');
  const { r, g, b } = theme.accentRgb;
  const accentText = getAccessibleAccentOnSurface(theme.accentRgb, isLight);
  const accentContrast = getContrastTextForRgb(theme.accentRgb);

  const glassEnabled = theme.glassmorphism.enabled;
  const blurPx = glassEnabled ? theme.glassmorphism.blurPx : 0;
  const surfaceAlpha = glassEnabled
    ? Number((theme.glassmorphism.transparency / 100).toFixed(2))
    : 1;
  const strongAlpha = glassEnabled ? Math.min(0.98, Number((surfaceAlpha + 0.1).toFixed(2))) : 1;
  const subtleAlpha = glassEnabled ? Math.max(0.45, Number((surfaceAlpha - 0.14).toFixed(2))) : 1;
  const borderAlpha = Number((theme.glassmorphism.borderOpacity / 100).toFixed(2));

  if (isLight) {
    return {
      '--bg-app': '#edf2f7',
      '--bg-app-gradient': `radial-gradient(circle at 12% 10%, rgba(${r}, ${g}, ${b}, 0.14), transparent 46%), radial-gradient(circle at 88% 12%, rgba(56, 189, 248, 0.12), transparent 42%), linear-gradient(180deg, #f8fafc 0%, #e6eef7 100%)`,
      '--bg-panel': `rgba(255, 255, 255, ${surfaceAlpha})`,
      '--bg-panel-hover': `rgba(241, 245, 249, ${strongAlpha})`,
      '--bg-card': `rgba(248, 250, 252, ${strongAlpha})`,
      '--bg-input': `rgba(255, 255, 255, 0.94)`,
      '--glass-bg': `rgba(255, 255, 255, ${surfaceAlpha})`,
      '--glass-bg-strong': `rgba(255, 255, 255, ${strongAlpha})`,
      '--glass-bg-subtle': `rgba(241, 245, 249, ${subtleAlpha})`,
      '--glass-header-bg': `rgba(255, 255, 255, ${Math.max(0.82, surfaceAlpha)})`,
      '--glass-blur': `${blurPx}px`,
      '--glass-border': `rgba(15, 23, 42, ${Math.min(0.26, borderAlpha * 0.6)})`,
      '--glass-accent-border': `rgba(${r}, ${g}, ${b}, ${Math.max(0.32, borderAlpha)})`,
      '--glass-shadow': '0 10px 30px rgba(15, 23, 42, 0.08)',
      '--border-subtle': 'rgba(15, 23, 42, 0.11)',
      '--border-highlight': `rgba(${r}, ${g}, ${b}, 0.45)`,
      '--text-primary': '#0f172a',
      '--text-secondary': '#334155',
      '--text-muted': '#64748b',
      '--accent-primary': theme.accentHex,
      '--accent-rgb': `${r}, ${g}, ${b}`,
      '--accent-text': accentText,
      '--accent-contrast': accentContrast,
      '--accent-soft': `rgba(${r}, ${g}, ${b}, 0.14)`,
      '--accent-glow': `rgba(${r}, ${g}, ${b}, 0.28)`,
      '--color-primary': theme.accentHex,
      '--color-primary-light': accentText,
      '--risk-low': '#16a34a',
      '--risk-low-bg': 'rgba(34, 197, 94, 0.14)',
      '--risk-moderate': '#ca8a04',
      '--risk-moderate-bg': 'rgba(234, 179, 8, 0.16)',
      '--risk-high': '#ea580c',
      '--risk-high-bg': 'rgba(249, 115, 22, 0.16)',
      '--risk-critical': '#dc2626',
      '--risk-critical-bg': 'rgba(239, 68, 68, 0.16)',
    };
  }

  return {
    '--bg-app': '#060b13',
    '--bg-app-gradient': `radial-gradient(circle at 12% 8%, rgba(${r}, ${g}, ${b}, 0.14), transparent 44%), radial-gradient(circle at 86% 14%, rgba(59, 130, 246, 0.1), transparent 40%), linear-gradient(180deg, #060b13 0%, #0b1322 100%)`,
    '--bg-panel': `rgba(15, 23, 42, ${surfaceAlpha})`,
    '--bg-panel-hover': `rgba(24, 36, 58, ${strongAlpha})`,
    '--bg-card': `rgba(10, 17, 30, ${strongAlpha})`,
    '--bg-input': 'rgba(6, 11, 19, 0.86)',
    '--glass-bg': `rgba(15, 23, 42, ${surfaceAlpha})`,
    '--glass-bg-strong': `rgba(11, 18, 32, ${strongAlpha})`,
    '--glass-bg-subtle': `rgba(6, 11, 19, ${subtleAlpha})`,
    '--glass-header-bg': `rgba(6, 11, 19, ${Math.max(0.84, surfaceAlpha)})`,
    '--glass-blur': `${blurPx}px`,
    '--glass-border': `rgba(255, 255, 255, ${Math.min(0.32, borderAlpha * 0.55)})`,
    '--glass-accent-border': `rgba(${r}, ${g}, ${b}, ${Math.max(0.28, borderAlpha)})`,
    '--glass-shadow': `0 12px 36px rgba(0, 0, 0, 0.42)`,
    '--border-subtle': 'rgba(148, 163, 184, 0.16)',
    '--border-highlight': `rgba(${r}, ${g}, ${b}, 0.48)`,
    '--text-primary': '#f1f5f9',
    '--text-secondary': '#cbd5e1',
    '--text-muted': '#94a3b8',
    '--accent-primary': theme.accentHex,
    '--accent-rgb': `${r}, ${g}, ${b}`,
    '--accent-text': accentText,
    '--accent-contrast': accentContrast,
    '--accent-soft': `rgba(${r}, ${g}, ${b}, 0.16)`,
    '--accent-glow': `rgba(${r}, ${g}, ${b}, 0.35)`,
    '--color-primary': theme.accentHex,
    '--color-primary-light': accentText,
    '--risk-low': '#22c55e',
    '--risk-low-bg': 'rgba(34, 197, 94, 0.14)',
    '--risk-moderate': '#eab308',
    '--risk-moderate-bg': 'rgba(234, 179, 8, 0.15)',
    '--risk-high': '#f97316',
    '--risk-high-bg': 'rgba(249, 115, 22, 0.16)',
    '--risk-critical': '#ef4444',
    '--risk-critical-bg': 'rgba(239, 68, 68, 0.18)',
  };
}

function getOrCreateProfileId() {
  try {
    let id = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!id) {
      id = `usr_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(PROFILE_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return 'default';
  }
}

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const { firebaseUser, authStatus } = useAuth();
  const [guestProfileId] = useState(getOrCreateProfileId);
  const activeUid = authStatus === 'authenticated' && firebaseUser?.uid ? firebaseUser.uid : null;
  const storageKey = activeUid ? `${STORAGE_KEY}:${activeUid}` : STORAGE_KEY;
  const profileId = activeUid ? `firebase:${activeUid}` : guestProfileId;

  const [activeTheme, setActiveTheme] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return normalizeTheme(JSON.parse(saved));
    } catch {
      // Ignore storage error
    }
    return DEFAULT_THEME;
  });
  const [draftTheme, setDraftTheme] = useState(activeTheme);
  const [isSaving, setIsSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState(null);

  // Sync persisted preferences from backend on mount & whenever authenticated user changes
  useEffect(() => {
    let mounted = true;
    try {
      const cached = localStorage.getItem(storageKey);
      if (cached) {
        const parsed = normalizeTheme(JSON.parse(cached));
        setActiveTheme(parsed);
        setDraftTheme(parsed);
      }
    } catch {
      // Ignore localStorage read failure
    }

    api
      .getUserPreferences(profileId)
      .then((res) => {
        if (!mounted || !res?.preferences) return;
        const normalized = normalizeTheme(res.preferences);
        setActiveTheme((prev) => {
          try {
            const hasLocal = Boolean(localStorage.getItem(storageKey));
            if (!hasLocal || res.preferences.updatedAt) {
              localStorage.setItem(storageKey, JSON.stringify(normalized));
              setDraftTheme(normalized);
              return normalized;
            }
          } catch {
            // ignore
          }
          return prev;
        });
      })
      .catch(() => {
        // Offline/local fallback already loaded from localStorage
      });
    return () => {
      mounted = false;
    };
  }, [profileId, storageKey]);

  // Apply active theme CSS variables directly to :root
  useEffect(() => {
    const vars = computeThemeCssVars(activeTheme);
    const root = document.documentElement;
    const isLight =
      activeTheme.themeMode === 'light' ||
      (activeTheme.themeMode === 'custom' && activeTheme.basePolarity === 'light');
    root.setAttribute('data-theme', isLight ? 'light' : 'dark');
    root.setAttribute('data-theme-mode', activeTheme.themeMode);
    for (const [key, val] of Object.entries(vars)) {
      root.style.setProperty(key, String(val));
    }
  }, [activeTheme]);

  const updateDraft = useCallback((updater) => {
    setDraftTheme((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      return normalizeTheme(next);
    });
    setSaveNotice(null);
  }, []);

  const applyDraftTheme = useCallback(async () => {
    const committed = normalizeTheme(draftTheme);
    setActiveTheme(committed);
    try {
      localStorage.setItem(storageKey, JSON.stringify(committed));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(committed));
    } catch {
      // ignore
    }
    setIsSaving(true);
    try {
      await api.saveUserPreferences(committed, profileId);
      setSaveNotice({ type: 'success', text: 'Theme applied & saved across sessions.' });
    } catch {
      setSaveNotice({ type: 'success', text: 'Theme applied locally (server sync offline).' });
    } finally {
      setIsSaving(false);
    }
  }, [draftTheme, profileId, storageKey]);

  const cancelDraftChanges = useCallback(() => {
    setDraftTheme(activeTheme);
    setSaveNotice({ type: 'info', text: 'Unapplied theme edits discarded.' });
  }, [activeTheme]);

  const resetDefaultTheme = useCallback(async () => {
    const reset = normalizeTheme(DEFAULT_THEME);
    setDraftTheme(reset);
    setActiveTheme(reset);
    try {
      localStorage.setItem(storageKey, JSON.stringify(reset));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(reset));
    } catch {
      // ignore
    }
    setIsSaving(true);
    try {
      await api.saveUserPreferences(reset, profileId);
      setSaveNotice({ type: 'success', text: 'Default futuristic theme restored.' });
    } catch {
      setSaveNotice({ type: 'success', text: 'Default theme restored locally.' });
    } finally {
      setIsSaving(false);
    }
  }, [profileId, storageKey]);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(activeTheme) !== JSON.stringify(draftTheme),
    [activeTheme, draftTheme]
  );

  const isLightMode =
    activeTheme.themeMode === 'light' ||
    (activeTheme.themeMode === 'custom' && activeTheme.basePolarity === 'light');

  const value = useMemo(
    () => ({
      activeTheme,
      draftTheme,
      isLightMode,
      setDraftTheme,
      updateDraft,
      applyDraftTheme,
      cancelDraftChanges,
      resetDefaultTheme,
      hasUnsavedChanges,
      isSaving,
      saveNotice,
      setSaveNotice,
      computeThemeCssVars,
    }),
    [
      activeTheme,
      draftTheme,
      isLightMode,
      updateDraft,
      applyDraftTheme,
      cancelDraftChanges,
      resetDefaultTheme,
      hasUnsavedChanges,
      isSaving,
      saveNotice,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
