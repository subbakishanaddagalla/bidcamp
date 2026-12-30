import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  applyThemeToDocument,
  DEFAULT_THEME_PREFS,
  getPreset,
  loadThemePreferences,
  THEME_PRESETS,
  THEME_STORAGE_KEY,
  type AccentChoice,
  type ThemeId,
  type ThemePreferences,
} from './themeConfig.ts';
import { DEFAULT_TEAM_ORDER } from '../data/teams.ts';
import type { TeamCode } from '../shared/types.ts';
import { CursorEffects } from '../components/CursorEffects.tsx';

interface ThemeContextValue {
  prefs: ThemePreferences;
  isDark: boolean;
  studioOpen: boolean;
  openStudio: () => void;
  closeStudio: () => void;
  setTheme: (theme: ThemeId) => void;
  setAccent: (accent: AccentChoice) => void;
  syncTeamAccent: (teamCode: TeamCode) => void;
  toggleSpotlight: () => void;
  togglePitchPattern: () => void;
  toggleAutoSyncTeam: () => void;
  shuffleVibe: () => void;
  resetDefaults: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<ThemePreferences>(() => loadThemePreferences());
  const [studioOpen, setStudioOpen] = useState(false);
  const [morphKey, setMorphKey] = useState(0);

  // Apply CSS custom properties + persist whenever preferences change
  useEffect(() => {
    applyThemeToDocument(prefs);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage quota errors
    }
  }, [prefs]);

  const pulseMorph = useCallback(() => {
    setMorphKey((k) => k + 1);
  }, []);

  const setTheme = useCallback(
    (theme: ThemeId) => {
      setPrefs((prev) => (prev.theme === theme ? prev : { ...prev, theme }));
      pulseMorph();
    },
    [pulseMorph]
  );

  const setAccent = useCallback(
    (accent: AccentChoice) => {
      setPrefs((prev) => (prev.accent === accent ? prev : { ...prev, accent }));
      pulseMorph();
    },
    [pulseMorph]
  );

  const syncTeamAccent = useCallback((teamCode: TeamCode) => {
    setPrefs((prev) => {
      if (!prev.autoSyncTeam || prev.accent === teamCode) return prev;
      return { ...prev, accent: teamCode };
    });
  }, []);

  const toggleSpotlight = useCallback(() => {
    setPrefs((prev) => ({ ...prev, spotlight: !prev.spotlight }));
  }, []);

  const togglePitchPattern = useCallback(() => {
    setPrefs((prev) => ({ ...prev, pitchPattern: !prev.pitchPattern }));
  }, []);

  const toggleAutoSyncTeam = useCallback(() => {
    setPrefs((prev) => ({ ...prev, autoSyncTeam: !prev.autoSyncTeam }));
  }, []);

  const shuffleVibe = useCallback(() => {
    setPrefs((prev) => {
      const choices: AccentChoice[] = ['default', ...DEFAULT_TEAM_ORDER];
      const nextAccent = choices[Math.floor(Math.random() * choices.length)];
      return { ...prev, theme: 'neon', accent: nextAccent };
    });
    pulseMorph();
  }, [pulseMorph]);

  const resetDefaults = useCallback(() => {
    setPrefs(DEFAULT_THEME_PREFS);
    pulseMorph();
  }, [pulseMorph]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      prefs,
      isDark: getPreset(prefs.theme).isDark,
      studioOpen,
      openStudio: () => setStudioOpen(true),
      closeStudio: () => setStudioOpen(false),
      setTheme,
      setAccent,
      syncTeamAccent,
      toggleSpotlight,
      togglePitchPattern,
      toggleAutoSyncTeam,
      shuffleVibe,
      resetDefaults,
    }),
    [
      prefs,
      studioOpen,
      setTheme,
      setAccent,
      syncTeamAccent,
      toggleSpotlight,
      togglePitchPattern,
      toggleAutoSyncTeam,
      shuffleVibe,
      resetDefaults,
    ]
  );

  return (
    <ThemeContext.Provider value={value}>
      {/* Interactive cursor motion system: floodlight, comet ribbon, reticle, ripples & sparks */}
      <CursorEffects enabled={prefs.spotlight} />

      {/* Subtle one-shot radial pulse when switching themes */}
      {morphKey > 0 && (
        <div
          key={morphKey}
          aria-hidden="true"
          className="bc-theme-ripple pointer-events-none fixed inset-0 z-50"
        />
      )}

      <div className="relative z-[1]">{children}</div>
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
