import React, { useEffect } from 'react';
import { X, Check, Shuffle, RotateCcw, Sun, Moon, Sunset, Shield } from 'lucide-react';
import { FRANCHISES } from '../data/teams.ts';
import { THEME_PRESETS, type ThemeId } from '../theme/themeConfig.ts';
import { useTheme } from '../theme/ThemeProvider.tsx';

const THEME_ICONS: Record<ThemeId, React.ComponentType<{ className?: string }>> = {
  daylight: Sun,
  night: Moon,
  sunset: Sunset,
  heritage: Shield,
};

interface ToggleRowProps {
  title: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ title, description, checked, onToggle }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={onToggle}
    className="cursor-pointer flex w-full items-center justify-between gap-4 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-subtle/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
  >
    <div className="min-w-0">
      <div className="text-sm font-semibold text-ink">{title}</div>
      <div className="text-xs text-muted">{description}</div>
    </div>
    <span
      aria-hidden="true"
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ${
        checked ? 'bg-accent' : 'bg-input-line'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </span>
  </button>
);

export const ThemeStudioModal: React.FC = () => {
  const {
    prefs,
    studioOpen,
    closeStudio,
    setTheme,
    setAccent,
    toggleSpotlight,
    togglePitchPattern,
    toggleAutoSyncTeam,
    shuffleVibe,
    resetDefaults,
  } = useTheme();

  useEffect(() => {
    if (!studioOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeStudio();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [studioOpen, closeStudio]);

  if (!studioOpen) return null;

  const activePreset = THEME_PRESETS.find((t) => t.id === prefs.theme) ?? THEME_PRESETS[0];
  const activeFranchise =
    prefs.accent === 'default' ? null : FRANCHISES.find((f) => f.code === prefs.accent) ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end"
      onClick={closeStudio}
    >
      {/* Subtle veil so user still sees the whole site change live behind it */}
      <div aria-hidden="true" className="absolute inset-0 bg-black/20 sm:bg-black/10" />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Theme Studio"
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up sm:animate-step-right relative flex max-h-[82vh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-line bg-surface shadow-2xl sm:max-h-full sm:w-[360px] sm:rounded-none sm:border-l sm:border-t-0"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-input-line sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 className="font-display text-2xl font-bold leading-none text-ink">
              Theme Studio
            </h2>
            <p className="mt-1 text-xs text-muted">
              {activePreset.name} · {activeFranchise ? `${activeFranchise.code} accent` : 'Default accent'}
            </p>
          </div>
          <button
            type="button"
            onClick={closeStudio}
            aria-label="Close theme studio"
            className="cursor-pointer rounded-lg p-2 text-muted transition-colors hover:bg-subtle hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* Live Interactive Mini Preview */}
          <div className="overflow-hidden rounded-xl border border-line bg-canvas p-3">
            <div className="rounded-lg bg-stage p-3.5 text-white">
              <div className="flex items-center justify-between text-[11px] text-stage-muted">
                <span>Live Preview</span>
                <span className="font-mono font-semibold text-stage-highlight">LOT 01</span>
              </div>
              <div className="mt-2 flex items-end justify-between gap-2">
                <div>
                  <div className="font-display text-xl font-bold leading-none">
                    Matchday Stage
                  </div>
                  <div className="mt-1 font-mono text-xs text-stage-gold tabular-nums">
                    ₹14.50 Cr
                  </div>
                </div>
                <span className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-ink">
                  Raise Bid
                </span>
              </div>
            </div>
          </div>

          {/* 1. Matchday Themes */}
          <div>
            <div className="mb-2.5 text-xs font-semibold text-muted">Matchday mood</div>
            <div className="grid grid-cols-2 gap-2.5">
              {THEME_PRESETS.map((preset) => {
                const Icon = THEME_ICONS[preset.id];
                const active = prefs.theme === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setTheme(preset.id)}
                    className={`cursor-pointer group flex flex-col rounded-xl border p-3 text-left transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      active
                        ? 'border-accent bg-accent-soft shadow-sm'
                        : 'border-line bg-surface-alt hover:border-input-line'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-black/10"
                        style={{
                          backgroundColor: preset.swatches.surface,
                          color: preset.swatches.accent,
                        }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      {active && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-accent-ink">
                          <Check className="h-3 w-3 stroke-[2.6]" />
                        </span>
                      )}
                    </div>
                    <div className="mt-2.5 text-xs font-bold leading-tight text-ink">
                      {preset.name}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug text-muted">
                      {preset.subtitle}
                    </div>
                    {/* Color swatch bar */}
                    <div className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full border border-black/10">
                      <span className="flex-1" style={{ backgroundColor: preset.swatches.canvas }} />
                      <span className="flex-1" style={{ backgroundColor: preset.swatches.surface }} />
                      <span className="flex-1" style={{ backgroundColor: preset.swatches.stage }} />
                      <span className="flex-1" style={{ backgroundColor: preset.swatches.accent }} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Franchise Accent Colors */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-muted">Team color accent</span>
              <span className="text-xs font-medium text-ink">
                {activeFranchise ? activeFranchise.shortName : activePreset.name}
              </span>
            </div>
            <div className="grid grid-cols-6 gap-2">
              {/* Default theme accent */}
              <button
                type="button"
                onClick={() => setAccent('default')}
                title="Theme default color"
                className={`cursor-pointer flex aspect-square flex-col items-center justify-center rounded-xl border text-[10px] font-bold transition-transform active:scale-95 ${
                  prefs.accent === 'default'
                    ? 'scale-105 border-ink ring-2 ring-accent/40'
                    : 'border-line hover:border-input-line'
                }`}
                style={{
                  backgroundColor: activePreset.defaultAccent.base,
                  color: activePreset.defaultAccent.ink,
                }}
              >
                {prefs.accent === 'default' ? <Check className="h-4 w-4 stroke-[2.5]" /> : 'Std'}
              </button>

              {FRANCHISES.map((team) => {
                const active = prefs.accent === team.code;
                const isBright = team.code === 'CSK';
                return (
                  <button
                    key={team.code}
                    type="button"
                    onClick={() => setAccent(team.code)}
                    title={`${team.name} accent`}
                    className={`cursor-pointer flex aspect-square items-center justify-center rounded-xl border font-mono text-[10px] font-bold transition-transform active:scale-95 ${
                      active
                        ? 'scale-105 border-ink ring-2 ring-accent/40'
                        : 'border-black/10 hover:scale-105'
                    }`}
                    style={{
                      backgroundColor: team.primaryColor,
                      color: isBright ? '#121816' : '#FFFFFF',
                    }}
                  >
                    {active ? <Check className="h-4 w-4 stroke-[2.5]" /> : team.code}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Interactive Atmosphere Toggles */}
          <div className="border-t border-line pt-4">
            <div className="mb-1.5 text-xs font-semibold text-muted">Atmosphere & effects</div>
            <div className="space-y-1">
              <ToggleRow
                title="Cursor floodlight"
                description="Soft stadium glow tracks your pointer"
                checked={prefs.spotlight}
                onToggle={toggleSpotlight}
              />
              <ToggleRow
                title="Mowed pitch stripes"
                description="Subtle cricket outfield pattern on canvas"
                checked={prefs.pitchPattern}
                onToggle={togglePitchPattern}
              />
              <ToggleRow
                title="Auto-sync my team"
                description="Match colors when you pick a franchise"
                checked={prefs.autoSyncTeam}
                onToggle={toggleAutoSyncTeam}
              />
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex items-center gap-2.5 border-t border-line bg-surface-alt px-5 py-3.5 pb-safe">
          <button
            type="button"
            onClick={shuffleVibe}
            className="cursor-pointer inline-flex flex-1 min-h-[42px] items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.98]"
          >
            <Shuffle className="h-4 w-4" />
            Shuffle Vibe
          </button>
          <button
            type="button"
            onClick={resetDefaults}
            title="Reset to default theme"
            className="cursor-pointer inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-input-line bg-surface px-3.5 py-2 text-sm font-semibold text-ink transition-colors hover:bg-subtle active:scale-[0.98]"
          >
            <RotateCcw className="h-4 w-4" />
            Reset
          </button>
        </div>
      </aside>
    </div>
  );
};
