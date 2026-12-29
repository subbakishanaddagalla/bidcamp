import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
  const spotRef = useRef<HTMLDivElement | null>(null);

  // Apply CSS custom properties + persist whenever preferences change
  useEffect(() => {
    applyThemeToDocument(prefs);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage quota errors
    }
  }, [prefs]);

  // Smooth compositor-only pointer floodlight tracking (no React re-renders)
  useEffect(() => {
    if (!prefs.spotlight) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let raf = 0;
    let nextX = window.innerWidth * 0.5;
    let nextY = window.innerHeight * 0.28;

    const commit = () => {
      raf = 0;
      if (spotRef.current) {
        spotRef.current.style.transform = `translate3d(${nextX}px, ${nextY}px, 0) translate(-50%, -50%)`;
      }
    };

    const handleMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      nextX = e.clientX;
      nextY = e.clientY;
      if (!raf) raf = window.requestAnimationFrame(commit);
    };

    commit();
    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handleMove);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [prefs.spotlight]);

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
      const otherThemes = THEME_PRESETS.filter((t) => t.id !== prev.theme);
      const nextTheme = otherThemes[Math.floor(Math.random() * otherThemes.length)]?.id ?? 'daylight';
      const choices: AccentChoice[] = ['default', ...DEFAULT_TEAM_ORDER];
      const nextAccent = choices[Math.floor(Math.random() * choices.length)];
      return { ...prev, theme: nextTheme, accent: nextAccent };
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
      {/* Interactive radial stadium floodlight overlay (compositor-only, click-through) */}
      {prefs.spotlight && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          <div
            ref={spotRef}
            className="bc-cursor-spotlight absolute left-0 top-0 h-[560px] w-[560px] rounded-full will-change-transform"
          />
        </div>
      )}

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
