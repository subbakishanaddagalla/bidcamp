import type { TeamCode } from '../shared/types.ts';
import { FRANCHISE_MAP } from '../data/teams.ts';

export type ThemeId = 'neon';

export type AccentChoice = 'default' | TeamCode;

export interface ThemePreferences {
  theme: ThemeId;
  accent: AccentChoice;
  spotlight: boolean;
  pitchPattern: boolean;
  autoSyncTeam: boolean;
}

export interface ThemePreset {
  id: ThemeId;
  name: string;
  subtitle: string;
  isDark: boolean;
  swatches: {
    canvas: string;
    surface: string;
    stage: string;
    accent: string;
    ink: string;
  };
  defaultAccent: {
    base: string;
    hover: string;
    soft: string;
    softDark: string;
    ink: string;
    stageHighlight: string;
  };
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'neon',
    name: 'Cyber Neon Stadium',
    subtitle: 'Electric cyan, laser green & deep cyber midnight',
    isDark: true,
    swatches: {
      canvas: '#06090F',
      surface: '#0D121F',
      stage: '#03060B',
      accent: '#00F0FF',
      ink: '#FFFFFF',
    },
    defaultAccent: {
      base: '#00F0FF',
      hover: '#38F4FF',
      soft: 'rgba(0, 240, 255, 0.14)',
      softDark: 'rgba(0, 240, 255, 0.18)',
      ink: '#050811',
      stageHighlight: '#00FF9D',
    },
  },
];

export const DEFAULT_THEME_PREFS: ThemePreferences = {
  theme: 'neon',
  accent: 'default',
  spotlight: true,
  pitchPattern: false,
  autoSyncTeam: true,
};

export const THEME_STORAGE_KEY = 'bidcamp_theme_v1';

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

function adjustLightness(hex: string, factor: number): string {
  const { r, g, b } = hexToRgb(hex);
  if (factor < 0) {
    const f = 1 + factor;
    return rgbToHex(r * f, g * f, b * f);
  }
  return rgbToHex(r + (255 - r) * factor, g + (255 - g) * factor, b + (255 - b) * factor);
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const chan = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

export interface ComputedAccentVars {
  accent: string;
  accentText: string;
  accentHover: string;
  accentSoft: string;
  accentInk: string;
  stageHighlight: string;
  spotRgb: string;
}

export function getPreset(themeId: ThemeId): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === themeId) ?? THEME_PRESETS[0];
}

export function computeAccentVars(themeId: ThemeId, accent: AccentChoice): ComputedAccentVars {
  const preset = getPreset(themeId);
  const franchise = accent !== 'default' && accent in FRANCHISE_MAP ? FRANCHISE_MAP[accent as TeamCode] : null;
  if (!franchise) {
    const rgb = hexToRgb(preset.defaultAccent.base);
    return {
      accent: preset.defaultAccent.base,
      accentText: preset.defaultAccent.base,
      accentHover: preset.defaultAccent.hover,
      accentSoft: preset.isDark ? preset.defaultAccent.softDark : preset.defaultAccent.soft,
      accentInk: preset.defaultAccent.ink,
      stageHighlight: preset.defaultAccent.stageHighlight,
      spotRgb: `${rgb.r}, ${rgb.g}, ${rgb.b}`,
    };
  }

  const raw = franchise.primaryColor;
  const lum = relativeLuminance(raw);
  const rgb = hexToRgb(raw);

  // Guard contrast: yellow/bright accents darken for text on light themes, lighten on dark themes
  let accentText = raw;
  if (!preset.isDark && lum > 0.42) {
    accentText = adjustLightness(raw, -0.42);
  } else if (preset.isDark && lum < 0.18) {
    accentText = adjustLightness(raw, 0.36);
  }

  const buttonFill = !preset.isDark && lum > 0.55 ? adjustLightness(raw, -0.1) : raw;
  const buttonLum = relativeLuminance(buttonFill);
  const accentInk = buttonLum > 0.42 ? '#121816' : '#FFFFFF';
  const accentHover = adjustLightness(buttonFill, buttonLum > 0.42 ? -0.12 : -0.16);
  const accentSoft = preset.isDark
    ? `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.18)`
    : `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.10)`;
  const stageHighlight = lum < 0.25 ? adjustLightness(raw, 0.45) : adjustLightness(raw, 0.28);

  return {
    accent: buttonFill,
    accentText,
    accentHover,
    accentSoft,
    accentInk,
    stageHighlight,
    spotRgb: `${rgb.r}, ${rgb.g}, ${rgb.b}`,
  };
}

export function loadThemePreferences(): ThemePreferences {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_PREFS;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_THEME_PREFS;
    const validTheme = THEME_PRESETS.some((t) => t.id === parsed.theme)
      ? (parsed.theme as ThemeId)
      : DEFAULT_THEME_PREFS.theme;
    const validAccent =
      parsed.accent === 'default' || (typeof parsed.accent === 'string' && parsed.accent in FRANCHISE_MAP)
        ? (parsed.accent as AccentChoice)
        : DEFAULT_THEME_PREFS.accent;
    return {
      theme: validTheme,
      accent: validAccent,
      spotlight: typeof parsed.spotlight === 'boolean' ? parsed.spotlight : true,
      pitchPattern: typeof parsed.pitchPattern === 'boolean' ? parsed.pitchPattern : false,
      autoSyncTeam: typeof parsed.autoSyncTeam === 'boolean' ? parsed.autoSyncTeam : true,
    };
  } catch {
    return DEFAULT_THEME_PREFS;
  }
}

export function applyThemeToDocument(prefs: ThemePreferences): void {
  const root = document.documentElement;
  const preset = getPreset(prefs.theme);
  const accentVars = computeAccentVars(prefs.theme, prefs.accent);

  root.dataset.theme = prefs.theme;
  root.dataset.pitch = prefs.pitchPattern ? 'on' : 'off';
  root.classList.toggle('dark', preset.isDark);

  root.style.setProperty('--bc-accent', accentVars.accent);
  root.style.setProperty('--bc-accent-text', accentVars.accentText);
  root.style.setProperty('--bc-accent-hover', accentVars.accentHover);
  root.style.setProperty('--bc-accent-soft', accentVars.accentSoft);
  root.style.setProperty('--bc-accent-ink', accentVars.accentInk);
  root.style.setProperty('--bc-stage-highlight', accentVars.stageHighlight);
  root.style.setProperty('--bc-spot-rgb', accentVars.spotRgb);
}
