import React, { useMemo, useState } from 'react';
import { ArrowRight, RotateCcw, Wallet } from 'lucide-react';
import type { AuctionFormat, Player, PlayerRole } from '../shared/types.ts';
import { formatLakhsToCrores } from '../shared/types.ts';
import { IPL_PLAYERS } from '../data/players.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';

const TOTAL_PURSE_CR = 120;

type Allocation = Record<PlayerRole, number>;

const ROLE_META: {
  role: PlayerRole;
  label: string;
  barClass: string;
  textClass: string;
  hint: string;
}[] = [
  {
    role: 'BAT',
    label: 'Batters',
    barClass: 'bg-accent',
    textClass: 'text-accent-text',
    hint: 'Top order & anchors',
  },
  {
    role: 'AR',
    label: 'All-Rounders',
    barClass: 'bg-stage-gold',
    textClass: 'text-stage-gold',
    hint: 'High-impact finishers',
  },
  {
    role: 'BOWL',
    label: 'Bowlers',
    barClass: 'bg-stage-highlight',
    textClass: 'text-stage-highlight',
    hint: 'Powerplay & death overs',
  },
  {
    role: 'WK',
    label: 'Keepers',
    barClass: 'bg-sky-400',
    textClass: 'text-sky-300',
    hint: 'Gloves + middle order',
  },
];

const PRESETS: { id: string; label: string; alloc: Allocation }[] = [
  {
    id: 'balanced',
    label: 'Balanced XI',
    alloc: { BAT: 36, AR: 30, BOWL: 38, WK: 16 },
  },
  {
    id: 'batheavy',
    label: 'Bat-Heavy',
    alloc: { BAT: 48, AR: 26, BOWL: 28, WK: 18 },
  },
  {
    id: 'bowling',
    label: 'Death Bowling',
    alloc: { BAT: 28, AR: 28, BOWL: 50, WK: 14 },
  },
  {
    id: 'allrounders',
    label: 'All-Rounder Army',
    alloc: { BAT: 26, AR: 46, BOWL: 32, WK: 16 },
  },
];

interface PursePlannerSectionProps {
  onSelectTargetPlayer: (player: Player) => void;
  onLaunchDraft: (format: AuctionFormat) => void;
  compact?: boolean;
}

export const PursePlannerSection: React.FC<PursePlannerSectionProps> = ({
  onSelectTargetPlayer,
  onLaunchDraft,
  compact = false,
}) => {
  const [alloc, setAlloc] = useState<Allocation>(PRESETS[0].alloc);

  const usedCr = alloc.BAT + alloc.AR + alloc.BOWL + alloc.WK;
  const remainingCr = TOTAL_PURSE_CR - usedCr;
  const isOver = remainingCr < 0;
  const isPerfect = remainingCr === 0;

  const dominantRole = useMemo<PlayerRole>(() => {
    const entries = Object.entries(alloc) as [PlayerRole, number][];
    entries.sort((a, b) => b[1] - a[1]);
    return entries[0][0];
  }, [alloc]);

  const activePresetId = useMemo(() => {
    const match = PRESETS.find(
      (pr) =>
        pr.alloc.BAT === alloc.BAT &&
        pr.alloc.AR === alloc.AR &&
        pr.alloc.BOWL === alloc.BOWL &&
        pr.alloc.WK === alloc.WK
    );
    return match?.id ?? null;
  }, [alloc]);

  const strategyTargets = useMemo(() => {
    const rolePlayers = IPL_PLAYERS.filter((p) => p.role === dominantRole).sort(
      (a, b) => b.rating - a.rating
    );
    const budget = alloc[dominantRole];
    if (budget >= 42) return rolePlayers.slice(0, 3);
    if (budget >= 30) return rolePlayers.slice(1, 4);
    return rolePlayers.slice(4, 7);
  }, [dominantRole, alloc]);

  const handleSlider = (role: PlayerRole, nextVal: number) => {
    setAlloc((prev) => ({ ...prev, [role]: nextVal }));
  };

  return (
    <section
      className={
        compact
          ? 'px-4 pt-7'
          : 'mx-auto max-w-[1320px] border-t border-white/10 mt-12 px-4 pt-10 sm:mt-16 sm:px-8 sm:pt-12'
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            className={`font-display font-bold leading-none tracking-wide text-white ${
              compact ? 'text-3xl' : 'text-4xl sm:text-5xl'
            }`}
          >
            Plan your ₹120 Cr split
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-muted">
            Drag the sliders to test auction strategies and see which marquee stars fit your purse.
          </p>
        </div>

        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
          {PRESETS.map((pr) => {
            const active = activePresetId === pr.id;
            return (
              <button
                key={pr.id}
                type="button"
                onClick={() => setAlloc(pr.alloc)}
                className={`cursor-pointer shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all active:scale-95 ${
                  active
                    ? 'border-accent bg-accent-soft text-accent-text'
                    : 'border-white/15 bg-white/[0.04] text-slate-300 hover:border-white/30 hover:text-white'
                }`}
              >
                {pr.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={`mt-5 rounded-2xl border border-white/12 bg-[#080d18]/85 p-4 sm:p-6 ${
          compact ? '' : 'grid gap-8 lg:grid-cols-12 lg:items-center'
        }`}
      >
        {/* Left: Live Segmented Bar + Tactile Sliders */}
        <div className={compact ? '' : 'lg:col-span-7'}>
          <div className="flex items-center justify-between gap-2 pb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
              <Wallet className="h-3.5 w-3.5 text-accent-text" />
              Purse allocation
            </span>
            <span
              className={`font-mono text-xs font-bold tabular-nums transition-colors ${
                isOver
                  ? 'text-crimson-strong'
                  : isPerfect
                    ? 'text-stage-highlight'
                    : 'text-stage-gold'
              }`}
            >
              {isOver
                ? `Over by ₹${Math.abs(remainingCr)} Cr`
                : isPerfect
                  ? '₹120 Cr balanced'
                  : `₹${remainingCr} Cr left`}
            </span>
          </div>

          {/* Segmented Bar */}
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/10">
            {ROLE_META.map((meta) => {
              const pct = (alloc[meta.role] / Math.max(TOTAL_PURSE_CR, usedCr)) * 100;
              return (
                <div
                  key={meta.role}
                  className={`${meta.barClass} h-full transition-all duration-300 ease-out`}
                  style={{ width: `${pct}%` }}
                  title={`${meta.label}: ₹${alloc[meta.role]} Cr`}
                />
              );
            })}
          </div>

          {/* Sliders */}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {ROLE_META.map((meta) => {
              const val = alloc[meta.role];
              const pct = Math.round((val / Math.max(1, usedCr)) * 100);
              return (
                <div key={meta.role}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <label
                      htmlFor={`purse-${compact ? 'm' : 'd'}-${meta.role}`}
                      className="text-xs font-semibold text-white"
                    >
                      {meta.label}
                      <span className="ml-1.5 font-normal text-slate-500">{meta.hint}</span>
                    </label>
                    <span className={`font-mono text-sm font-bold tabular-nums ${meta.textClass}`}>
                      ₹{val} Cr{' '}
                      <span className="text-[10px] font-medium text-slate-400">({pct}%)</span>
                    </span>
                  </div>
                  <input
                    id={`purse-${compact ? 'm' : 'd'}-${meta.role}`}
                    type="range"
                    min={8}
                    max={64}
                    step={2}
                    value={val}
                    onChange={(e) => handleSlider(meta.role, Number(e.target.value))}
                    className="bc-range"
                  />
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onLaunchDraft('MEGA')}
              className="bc-cta-shimmer group cursor-pointer inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-accent px-5 text-xs sm:text-sm font-bold text-accent-ink hover:bg-accent-hover active:scale-95"
            >
              <span>Draft this blueprint</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </button>
            <button
              type="button"
              onClick={() => setAlloc(PRESETS[0].alloc)}
              className="cursor-pointer inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-slate-300 hover:text-white active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Right: Live Recommended Targets */}
        <div
          className={
            compact
              ? 'mt-5 border-t border-white/10 pt-4'
              : 'lg:col-span-5 lg:border-l lg:border-white/10 lg:pl-7'
          }
        >
          <div className="text-xs font-semibold text-slate-300">
            Top fits for your{' '}
            <span className="text-white">
              {ROLE_META.find((m) => m.role === dominantRole)?.label.toLowerCase()}
            </span>{' '}
            focus (₹{alloc[dominantRole]} Cr)
          </div>

          <div className="mt-3 divide-y divide-white/8">
            {strategyTargets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectTargetPlayer(p)}
                className="group cursor-pointer flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-white/[0.03] rounded-lg px-1.5 -mx-1.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <PlayerAvatar playerId={p.id} name={p.name} role={p.role} size="sm" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-white group-hover:text-accent-text transition-colors">
                      {p.name}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {p.rating} OVR · Base {formatLakhsToCrores(p.basePriceLakhs)}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-semibold text-slate-400 group-hover:text-white">
                  Block →
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
