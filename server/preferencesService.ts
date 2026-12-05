import fs from 'node:fs';
import path from 'node:path';

export type ThemeMode = 'dark' | 'light' | 'custom';
export type GlassIntensity = 'subtle' | 'medium' | 'high';

export interface UserThemePreferences {
  themeMode: ThemeMode;
  basePolarity: 'dark' | 'light';
  accentHex: string;
  accentRgb: { r: number; g: number; b: number };
  glassmorphism: {
    enabled: boolean;
    intensity: GlassIntensity;
    blurPx: number;
    transparency: number;
    borderOpacity: number;
  };
  updatedAt: string;
}

export const DEFAULT_USER_PREFERENCES: UserThemePreferences = {
  themeMode: 'dark',
  basePolarity: 'dark',
  accentHex: '#00f5ff',
  accentRgb: { r: 0, g: 245, b: 255 },
  glassmorphism: {
    enabled: true,
    intensity: 'medium',
    blurPx: 16,
    transparency: 82,
    borderOpacity: 24,
  },
  updatedAt: new Date().toISOString(),
};

function clamp(num: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(num)));
}

function normalizeHexAndRgb(
  hexInput?: unknown,
  rgbInput?: unknown
): { accentHex: string; accentRgb: { r: number; g: number; b: number } } {
  if (typeof hexInput === 'string') {
    const clean = hexInput.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return {
        accentHex: `#${clean.toLowerCase()}`,
        accentRgb: { r, g, b },
      };
    }
  }

  if (rgbInput && typeof rgbInput === 'object') {
    const obj = rgbInput as Record<string, unknown>;
    const r = clamp(Number(obj.r ?? 0), 0, 255);
    const g = clamp(Number(obj.g ?? 245), 0, 255);
    const b = clamp(Number(obj.b ?? 255), 0, 255);
    const toHex = (n: number) => n.toString(16).padStart(2, '0');
    return {
      accentHex: `#${toHex(r)}${toHex(g)}${toHex(b)}`,
      accentRgb: { r, g, b },
    };
  }

  return {
    accentHex: DEFAULT_USER_PREFERENCES.accentHex,
    accentRgb: { ...DEFAULT_USER_PREFERENCES.accentRgb },
  };
}

export function sanitizePreferences(raw: unknown): UserThemePreferences {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const themeMode: ThemeMode =
    input.themeMode === 'light' || input.themeMode === 'custom' || input.themeMode === 'dark'
      ? input.themeMode
      : DEFAULT_USER_PREFERENCES.themeMode;

  const basePolarity: 'dark' | 'light' =
    themeMode === 'light'
      ? 'light'
      : themeMode === 'dark'
      ? 'dark'
      : input.basePolarity === 'light'
      ? 'light'
      : 'dark';

  const { accentHex, accentRgb } = normalizeHexAndRgb(input.accentHex, input.accentRgb);

  const glassRaw =
    input.glassmorphism && typeof input.glassmorphism === 'object'
      ? (input.glassmorphism as Record<string, unknown>)
      : {};

  const intensity: GlassIntensity =
    glassRaw.intensity === 'subtle' || glassRaw.intensity === 'high' || glassRaw.intensity === 'medium'
      ? glassRaw.intensity
      : DEFAULT_USER_PREFERENCES.glassmorphism.intensity;

  return {
    themeMode,
    basePolarity,
    accentHex,
    accentRgb,
    glassmorphism: {
      enabled:
        typeof glassRaw.enabled === 'boolean'
          ? glassRaw.enabled
          : DEFAULT_USER_PREFERENCES.glassmorphism.enabled,
      intensity,
      blurPx: clamp(
        Number(glassRaw.blurPx ?? DEFAULT_USER_PREFERENCES.glassmorphism.blurPx),
        0,
        32
      ),
      transparency: clamp(
        Number(glassRaw.transparency ?? DEFAULT_USER_PREFERENCES.glassmorphism.transparency),
        55,
        98
      ),
      borderOpacity: clamp(
        Number(glassRaw.borderOpacity ?? DEFAULT_USER_PREFERENCES.glassmorphism.borderOpacity),
        8,
        65
      ),
    },
    updatedAt: new Date().toISOString(),
  };
}

class PreferencesService {
  private readonly filePath: string;
  private profiles: Record<string, UserThemePreferences> = {};

  constructor() {
    const dataDir = path.resolve(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    this.filePath = path.join(dataDir, 'user-preferences.json');
    this.load();
  }

  private load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
        if (raw && typeof raw === 'object') {
          for (const [key, val] of Object.entries(raw)) {
            this.profiles[key] = sanitizePreferences(val);
          }
        }
      }
    } catch (err) {
      console.warn('Could not load user preferences file, using defaults:', err);
    }
  }

  private save() {
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(this.profiles, null, 2), 'utf-8');
    } catch (err) {
      console.warn('Failed to persist user preferences:', err);
    }
  }

  getPreferences(profileKey: string): UserThemePreferences {
    const key = profileKey || 'default';
    return this.profiles[key] || { ...DEFAULT_USER_PREFERENCES, updatedAt: new Date().toISOString() };
  }

  setPreferences(profileKey: string, payload: unknown): UserThemePreferences {
    const key = profileKey || 'default';
    const clean = sanitizePreferences(payload);
    this.profiles[key] = clean;
    this.save();
    return clean;
  }
}

export const preferencesService = new PreferencesService();
