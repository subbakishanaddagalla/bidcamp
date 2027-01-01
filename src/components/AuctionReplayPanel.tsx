import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Gavel,
  History,
  Pause,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  ROLE_LABELS,
  SET_LABELS,
  formatCompactCurrency,
  formatLakhsToCrores,
  type LotReplayEntry,
  type LotReplayStep,
  type TeamCode,
} from '../shared/types.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { TeamCrest } from './TeamCrest.tsx';

interface AuctionReplayPanelProps {
  lots: LotReplayEntry[];
  onInspectPlayer?: (playerId: string) => void;
}

type LotFilter = 'all' | 'wars' | 'rtm' | 'unsold';

function describeStep(step: LotReplayStep, prevAmount: number): { label: string; deltaText: string } {
  const delta = step.amountLakhs - prevAmount;
  const deltaText =
    step.type === 'BID' || step.type === 'RTM_HIKE'
      ? delta > 0
        ? `+${formatCompactCurrency(delta)}`
        : 'Base'
      : '';

  switch (step.type) {
    case 'OPEN':
      return { label: 'Lot opened on block', deltaText: 'Base' };
    case 'BID':
      return {
        label: `${step.teamCode ?? 'Team'} raised paddle`,
        deltaText,
      };
    case 'RTM_CALL':
      return {
        label: `${step.teamCode ?? 'Team'} invoked RTM card`,
        deltaText: 'RTM',
      };
    case 'RTM_HIKE':
      return {
        label: `${step.teamCode ?? 'Team'} submitted final hike`,
        deltaText,
      };
    case 'RTM_MATCH':
      return {
        label: `${step.teamCode ?? 'Team'} matched final bid`,
        deltaText: 'Matched',
      };
    case 'RTM_DECLINE':
      return {
        label: `${step.teamCode ?? 'Team'} declined RTM`,
        deltaText: 'Passed',
      };
    case 'SEALED_WIN':
      return {
        label: `${step.teamCode ?? 'Team'} won sealed envelope`,
        deltaText: 'Secret',
      };
    case 'SOLD':
      return {
        label: `Gavel down · Sold to ${step.teamCode ?? 'Winner'}`,
        deltaText: 'Final',
      };
    case 'UNSOLD':
      return {
        label: 'Passed unsold (no bids)',
        deltaText: 'Unsold',
      };
  }
}

export const AuctionReplayPanel: React.FC<AuctionReplayPanelProps> = ({
  lots,
  onInspectPlayer,
}) => {
  const [filter, setFilter] = useState<LotFilter>('all');
  const [query, setQuery] = useState('');
  const [selectedLotId, setSelectedLotId] = useState<string>(
    lots[lots.length - 1]?.id ?? ''
  );
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [playing, setPlaying] = useState(false);

  const filteredLots = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lots.filter((lot) => {
      if (filter === 'wars' && lot.bidCount < 4) return false;
      if (filter === 'rtm' && lot.status !== 'RTM' && !lot.steps.some((s) => s.type.startsWith('RTM_'))) {
        return false;
      }
      if (filter === 'unsold' && lot.status !== 'UNSOLD') return false;
      if (q) {
        const hitName = lot.playerName.toLowerCase().includes(q);
        const hitTeam = lot.teamsInvolved.some((t) => t.toLowerCase().includes(q));
        if (!hitName && !hitTeam) return false;
      }
      return true;
    });
  }, [lots, filter, query]);

  const activeLotIndex = useMemo(() => {
    const idx = filteredLots.findIndex((l) => l.id === selectedLotId);
    return idx >= 0 ? idx : Math.max(0, filteredLots.length - 1);
  }, [filteredLots, selectedLotId]);

  const activeLot = filteredLots[activeLotIndex] ?? null;

  useEffect(() => {
    if (!activeLot) return;
    setActiveStepIdx(Math.max(0, activeLot.steps.length - 1));
    setPlaying(false);
  }, [activeLot?.id]);

  useEffect(() => {
    if (!playing || !activeLot) return;
    const maxStep = Math.max(0, activeLot.steps.length - 1);
    if (activeStepIdx >= maxStep) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setActiveStepIdx((s) => Math.min(maxStep, s + 1));
    }, 650);
    return () => window.clearTimeout(timer);
  }, [playing, activeStepIdx, activeLot]);

  if (lots.length === 0) {
    return (
      <section className="mt-6 rounded-2xl border border-line bg-surface p-6 text-center">
        <History className="mx-auto h-8 w-8 text-muted" />
        <h2 className="font-display mt-2 text-2xl font-bold text-ink">
          Auction Replay &amp; Bid Timeline
        </h2>
        <p className="mt-1 text-xs text-muted">
          Completed lots will appear here for bid-by-bid playback once the hammer drops.
        </p>
      </section>
    );
  }

  const maxStepIdx = activeLot ? Math.max(0, activeLot.steps.length - 1) : 0;
  const clampedStepIdx = Math.min(activeStepIdx, maxStepIdx);
  const currentStep = activeLot?.steps[clampedStepIdx] ?? null;

  // Determine highest bid per team & where non-winners dropped out
  const dropoutList = useMemo(() => {
    if (!activeLot) return [];
    const maxByTeam = new Map<TeamCode, number>();
    for (const s of activeLot.steps) {
      if ((s.type === 'BID' || s.type === 'RTM_HIKE') && s.teamCode) {
        const prev = maxByTeam.get(s.teamCode) ?? 0;
        if (s.amountLakhs > prev) maxByTeam.set(s.teamCode, s.amountLakhs);
      }
    }
    return Array.from(maxByTeam.entries())
      .map(([teamCode, lastBidLakhs]) => ({
        teamCode,
        lastBidLakhs,
        won: teamCode === activeLot.winnerTeam,
      }))
      .sort((a, b) => Number(b.won) - Number(a.won) || b.lastBidLakhs - a.lastBidLakhs);
  }, [activeLot]);

  const startTs = activeLot?.steps[0]?.timestamp ?? 0;

  return (
    <section className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-6">
      {/* Section Header + Filters */}
      <div className="flex flex-col gap-3 border-b border-subtle pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2.5">
          <History className="h-5 w-5 text-accent-text" />
          <div>
            <h2 className="font-display text-2xl font-bold leading-none text-ink sm:text-3xl">
              Auction Replay &amp; Bid Timeline
            </h2>
            <p className="mt-1 text-xs text-muted">
              Scrub through {lots.length} completed lot{lots.length === 1 ? '' : 's'} · see who dropped out &amp; RTM twists
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-lg bg-subtle p-1">
            {(
              [
                { id: 'all', label: `All (${lots.length})` },
                { id: 'wars', label: `Wars (${lots.filter((l) => l.bidCount >= 4).length})` },
                {
                  id: 'rtm',
                  label: `RTM (${lots.filter((l) => l.status === 'RTM' || l.steps.some((s) => s.type.startsWith('RTM_'))).length})`,
                },
                { id: 'unsold', label: `Unsold (${lots.filter((l) => l.status === 'UNSOLD').length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filter === f.id
                    ? 'bg-surface text-ink shadow-sm'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-52">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Player or team..."
              className="min-h-[38px] w-full rounded-lg border border-input-line bg-canvas pl-8 pr-3 text-base sm:text-xs text-ink placeholder-placeholder focus:border-accent focus:outline-none"
            />
          </div>
        </div>
      </div>

      {filteredLots.length === 0 ? (
        <div className="py-10 text-center text-xs text-muted">
          No lots match the current filter.
        </div>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          {/* Left Rail: Selectable Lots */}
          <div className="lg:col-span-5">
            <div className="mb-2.5 flex items-center justify-between text-xs text-muted">
              <span>Lot Scrubber</span>
              <span className="font-mono tabular-nums">
                #{activeLotIndex + 1} / {filteredLots.length}
              </span>
            </div>

            {filteredLots.length > 1 && (
              <div className="mb-3 flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeLotIndex <= 0}
                  onClick={() => setSelectedLotId(filteredLots[activeLotIndex - 1].id)}
                  aria-label="Previous lot"
                  className="cursor-pointer flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-ink hover:bg-subtle disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <input
                  type="range"
                  min={0}
                  max={filteredLots.length - 1}
                  value={activeLotIndex}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    if (filteredLots[idx]) setSelectedLotId(filteredLots[idx].id);
                  }}
                  aria-label="Scrub completed lots"
                  className="h-2 flex-1 cursor-pointer accent-[var(--bc-accent)]"
                />
                <button
                  type="button"
                  disabled={activeLotIndex >= filteredLots.length - 1}
                  onClick={() => setSelectedLotId(filteredLots[activeLotIndex + 1].id)}
                  aria-label="Next lot"
                  className="cursor-pointer flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-ink hover:bg-subtle disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {filteredLots.map((lot) => {
                const selected = lot.id === activeLot?.id;
                return (
                  <button
                    key={lot.id}
                    type="button"
                    onClick={() => setSelectedLotId(lot.id)}
                    className={`cursor-pointer flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      selected
                        ? 'border-accent bg-accent-soft text-ink'
                        : 'border-subtle bg-canvas text-ink-soft hover:border-input-line'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="font-mono w-6 shrink-0 text-[11px] text-muted tabular-nums">
                        #{lot.lotNumber}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-ink">
                          {lot.playerName}
                        </div>
                        <div className="truncate text-[11px] text-muted">
                          {ROLE_LABELS[lot.role]} · {lot.bidCount} bid{lot.bidCount === 1 ? '' : 's'}
                          {lot.status === 'RTM' ? ' · RTM' : ''}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {lot.winnerTeam ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <TeamCrest teamCode={lot.winnerTeam} size="xs" />
                          <span className="font-mono text-xs font-bold tabular-nums text-accent-text">
                            {formatLakhsToCrores(lot.finalPriceLakhs)}
                          </span>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] font-semibold text-crimson">
                          UNSOLD
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Panel: Interactive Step-by-Step Replay */}
          {activeLot && (
            <div className="rounded-2xl border border-line bg-canvas p-4 sm:p-5 lg:col-span-7">
              {/* Lot Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle pb-3.5">
                <button
                  type="button"
                  onClick={() => onInspectPlayer?.(activeLot.playerId)}
                  className="group flex min-w-0 cursor-pointer items-center gap-3 text-left"
                >
                  <PlayerAvatar
                    playerId={activeLot.playerId}
                    name={activeLot.playerName}
                    role={activeLot.role}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="font-display truncate text-2xl font-bold leading-none text-ink group-hover:text-accent-text">
                      {activeLot.playerName}
                    </div>
                    <div className="mt-1 text-xs text-muted">
                      Lot #{activeLot.lotNumber} · {SET_LABELS[activeLot.setId]} · Base{' '}
                      <span className="font-mono text-ink-soft">
                        {formatLakhsToCrores(activeLot.basePriceLakhs)}
                      </span>
                    </div>
                  </div>
                </button>

                <div className="text-right">
                  {activeLot.winnerTeam ? (
                    <div className="flex items-center justify-end gap-2">
                      <TeamCrest teamCode={activeLot.winnerTeam} size="xs" />
                      <span className="font-display text-2xl font-bold tabular-nums text-gold">
                        {activeLot.winnerTeam} · {formatLakhsToCrores(activeLot.finalPriceLakhs)}
                      </span>
                    </div>
                  ) : (
                    <span className="font-display text-2xl font-bold text-crimson">
                      Went Unsold
                    </span>
                  )}
                </div>
              </div>

              {/* Rival Dropouts Strip */}
              {dropoutList.length > 0 && (
                <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                  <span className="text-muted">Bidders:</span>
                  {dropoutList.map((d) => (
                    <span key={d.teamCode} className="inline-flex items-center gap-1.5">
                      <TeamCrest teamCode={d.teamCode} size="xs" />
                      <span className={d.won ? 'font-bold text-gold' : 'font-semibold text-ink'}>
                        {d.teamCode}
                      </span>
                      <span className="font-mono text-[11px] text-muted tabular-nums">
                        {d.won
                          ? `won ${formatLakhsToCrores(d.lastBidLakhs)}`
                          : `out @ ${formatLakhsToCrores(d.lastBidLakhs)}`}
                      </span>
                    </span>
                  ))}
                </div>
              )}

              {/* Playback Scrubber Bar */}
              <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (playing) {
                      setPlaying(false);
                    } else {
                      if (clampedStepIdx >= maxStepIdx) setActiveStepIdx(0);
                      setPlaying(true);
                    }
                  }}
                  aria-label={playing ? 'Pause replay' : 'Play bid timeline'}
                  className="cursor-pointer flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-ink hover:bg-accent-hover"
                >
                  {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setActiveStepIdx(0);
                  }}
                  aria-label="Reset replay to base price"
                  className="cursor-pointer flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-muted hover:text-ink"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <input
                  type="range"
                  min={0}
                  max={maxStepIdx}
                  value={clampedStepIdx}
                  onChange={(e) => {
                    setPlaying(false);
                    setActiveStepIdx(Number(e.target.value));
                  }}
                  aria-label="Scrub bid steps"
                  className="h-2 flex-1 cursor-pointer accent-[var(--bc-accent)]"
                />
                <span className="font-mono shrink-0 text-xs font-bold tabular-nums text-ink">
                  {currentStep ? formatLakhsToCrores(currentStep.amountLakhs) : '—'}
                </span>
              </div>

              {/* Step-by-Step Timeline */}
              <div className="mt-3.5 max-h-60 space-y-1.5 overflow-y-auto pr-1">
                {activeLot.steps.slice(0, clampedStepIdx + 1).map((step, i) => {
                  const prevAmt = i > 0 ? activeLot.steps[i - 1].amountLakhs : activeLot.basePriceLakhs;
                  const info = describeStep(step, prevAmt);
                  const isActive = i === clampedStepIdx;
                  const offsetSec = Math.max(0, (step.timestamp - startTs) / 1000).toFixed(1);
                  const isRtm = step.type.startsWith('RTM_');
                  const isSold = step.type === 'SOLD' || step.type === 'SEALED_WIN';

                  return (
                    <button
                      key={`${step.stepIndex}-${step.type}`}
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        setActiveStepIdx(i);
                      }}
                      className={`cursor-pointer flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                        isActive
                          ? 'border-accent/60 bg-accent-soft text-ink'
                          : 'border-subtle bg-surface text-ink-soft hover:border-input-line'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="font-mono w-10 shrink-0 text-[10px] text-muted tabular-nums">
                          +{offsetSec}s
                        </span>
                        {step.teamCode ? (
                          <TeamCrest teamCode={step.teamCode} size="xs" />
                        ) : isRtm ? (
                          <ShieldAlert className="h-4 w-4 shrink-0 text-gold" />
                        ) : isSold ? (
                          <Gavel className="h-4 w-4 shrink-0 text-gold" />
                        ) : (
                          <Flame className="h-4 w-4 shrink-0 text-muted" />
                        )}
                        <span
                          className={`truncate ${
                            isRtm
                              ? 'font-semibold text-gold'
                              : isSold
                                ? 'font-bold text-accent-text'
                                : 'font-medium text-ink'
                          }`}
                        >
                          {info.label}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
                        {info.deltaText && (
                          <span className="text-[10px] text-muted">{info.deltaText}</span>
                        )}
                        <span className="text-xs font-bold text-ink">
                          {formatLakhsToCrores(step.amountLakhs)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
