import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Check, Shuffle, Swords } from 'lucide-react';
import type { Player } from '../shared/types.ts';
import { formatLakhsToCrores, ROLE_LABELS } from '../shared/types.ts';
import { IPL_PLAYERS } from '../data/players.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { TeamCrest } from './TeamCrest.tsx';

const STORAGE_KEY = 'ipl_auction_showdown_picks_v1';

interface ShowdownStats {
  totalPicks: number;
  picksByPlayer: Record<string, number>;
}

function loadStats(): ShowdownStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { totalPicks: 0, picksByPlayer: {} };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { totalPicks: 0, picksByPlayer: {} };
    return {
      totalPicks: typeof parsed.totalPicks === 'number' ? parsed.totalPicks : 0,
      picksByPlayer:
        parsed.picksByPlayer && typeof parsed.picksByPlayer === 'object'
          ? parsed.picksByPlayer
          : {},
    };
  } catch {
    return { totalPicks: 0, picksByPlayer: {} };
  }
}

function saveStats(next: ShowdownStats) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

function getEstimateLakhs(p: Player): number {
  const factor =
    p.rating >= 95 ? 10.5 : p.rating >= 92 ? 8.5 : p.rating >= 88 ? 6.5 : 4.5;
  return Math.max(p.basePriceLakhs, Math.round((p.basePriceLakhs * factor) / 25) * 25);
}

interface PlayerShowdownSectionProps {
  onSendToBlock: (player: Player) => void;
  compact?: boolean;
}

export const PlayerShowdownSection: React.FC<PlayerShowdownSectionProps> = ({
  onSendToBlock,
  compact = false,
}) => {
  const pool = useMemo(() => {
    const ranked = [...IPL_PLAYERS].sort((a, b) => b.rating - a.rating);
    return ranked.slice(0, 28);
  }, []);

  const [leftId, setLeftId] = useState<string>(() => pool[0]?.id ?? 'virat-kohli');
  const [rightId, setRightId] = useState<string>(() => {
    const second = pool.find((p) => p.id === 'jasprit-bumrah') ?? pool[1];
    return second?.id ?? pool[0]?.id ?? 'jasprit-bumrah';
  });
  const [pickedSide, setPickedSide] = useState<'left' | 'right' | null>(null);
  const [stats, setStats] = useState<ShowdownStats>(() => loadStats());

  const left = useMemo(() => pool.find((p) => p.id === leftId) ?? pool[0], [pool, leftId]);
  const right = useMemo(
    () => pool.find((p) => p.id === rightId) ?? pool[1] ?? pool[0],
    [pool, rightId]
  );

  if (!left || !right) return null;

  const handleShuffle = () => {
    if (pool.length < 2) return;
    const i = Math.floor(Math.random() * pool.length);
    let j = Math.floor(Math.random() * (pool.length - 1));
    if (j >= i) j += 1;
    setLeftId(pool[i].id);
    setRightId(pool[j].id);
    setPickedSide(null);
  };

  const handlePick = (side: 'left' | 'right') => {
    const winner = side === 'left' ? left : right;
    setPickedSide(side);
    setStats((prev) => {
      const next: ShowdownStats = {
        totalPicks: prev.totalPicks + 1,
        picksByPlayer: {
          ...prev.picksByPlayer,
          [winner.id]: (prev.picksByPlayer[winner.id] ?? 0) + 1,
        },
      };
      saveStats(next);
      return next;
    });
  };

  const showBatting =
    left.role !== 'BOWL' || right.role !== 'BOWL';
  const showBowling =
    left.stats.wickets >= 25 ||
    right.stats.wickets >= 25 ||
    left.role === 'BOWL' ||
    right.role === 'BOWL' ||
    left.role === 'AR' ||
    right.role === 'AR';

  const metrics: {
    label: string;
    aVal: number;
    bVal: number;
    aText: string;
    bText: string;
    lowerIsBetter?: boolean;
  }[] = [
    {
      label: 'OVR Rating',
      aVal: left.rating,
      bVal: right.rating,
      aText: String(left.rating),
      bText: String(right.rating),
    },
    {
      label: 'Matches',
      aVal: left.stats.matches,
      bVal: right.stats.matches,
      aText: String(left.stats.matches),
      bText: String(right.stats.matches),
    },
  ];

  if (showBatting) {
    metrics.push({
      label: 'Runs',
      aVal: left.stats.runs,
      bVal: right.stats.runs,
      aText: left.stats.runs.toLocaleString(),
      bText: right.stats.runs.toLocaleString(),
    });
    metrics.push({
      label: 'Strike Rate',
      aVal: left.stats.strikeRate,
      bVal: right.stats.strikeRate,
      aText: left.stats.strikeRate.toFixed(1),
      bText: right.stats.strikeRate.toFixed(1),
    });
  }

  if (showBowling) {
    metrics.push({
      label: 'Wickets',
      aVal: left.stats.wickets,
      bVal: right.stats.wickets,
      aText: String(left.stats.wickets),
      bText: String(right.stats.wickets),
    });
    if (left.stats.economy > 0 && right.stats.economy > 0) {
      metrics.push({
        label: 'Economy',
        aVal: left.stats.economy,
        bVal: right.stats.economy,
        aText: left.stats.economy.toFixed(2),
        bText: right.stats.economy.toFixed(2),
        lowerIsBetter: true,
      });
    }
  }

  metrics.push({
    label: 'Est. Value',
    aVal: getEstimateLakhs(left),
    bVal: getEstimateLakhs(right),
    aText: formatLakhsToCrores(getEstimateLakhs(left)),
    bText: formatLakhsToCrores(getEstimateLakhs(right)),
  });

  const renderFighterCard = (player: Player, side: 'left' | 'right') => {
    const isPicked = pickedSide === side;
    const isOtherPicked = pickedSide !== null && pickedSide !== side;
    const pickCount = stats.picksByPlayer[player.id] ?? 0;

    return (
      <div
        data-cursor-glow
        className={`relative flex flex-col justify-between rounded-2xl border p-4 sm:p-5 transition-all duration-300 ${
          isPicked
            ? 'border-accent bg-gradient-to-b from-accent-soft/90 to-[#080d18] shadow-[0_0_32px_rgba(var(--bc-spot-rgb),0.22)]'
            : isOtherPicked
              ? 'border-white/8 bg-white/[0.02] opacity-75'
              : 'border-white/12 bg-white/[0.035] hover:border-white/25'
        }`}
      >
        {isPicked && (
          <span className="bc-stamp-in absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-ink">
            <Check className="h-3 w-3 stroke-[3]" />
            Your Pick
          </span>
        )}

        <div>
          <label className="sr-only" htmlFor={`showdown-${compact ? 'm' : 'd'}-${side}`}>
            Select {side === 'left' ? 'first' : 'second'} player
          </label>
          <select
            id={`showdown-${compact ? 'm' : 'd'}-${side}`}
            value={player.id}
            onChange={(e) => {
              if (side === 'left') setLeftId(e.target.value);
              else setRightId(e.target.value);
              setPickedSide(null);
            }}
            className="mb-3 w-full cursor-pointer rounded-xl border border-white/12 bg-black/45 px-3 py-2 text-base sm:text-xs font-semibold text-white focus:border-accent focus:outline-none"
          >
            {pool.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#0b101b] text-white">
                {p.name} ({p.role} · {p.rating})
              </option>
            ))}
          </select>

          <div className={`flex items-center gap-3 ${compact ? 'flex-col text-center' : ''}`}>
            <PlayerAvatar
              playerId={player.id}
              name={player.name}
              role={player.role}
              size={compact ? 'md' : 'lg'}
              className="shrink-0 ring-2 ring-white/12"
            />
            <div className="min-w-0 flex-1">
              <div
                className={`font-display truncate font-bold leading-none text-white ${
                  compact ? 'text-2xl' : 'text-3xl'
                }`}
              >
                {player.name}
              </div>
              <div
                className={`mt-1 flex items-center gap-1.5 text-xs text-slate-400 ${
                  compact ? 'justify-center' : ''
                }`}
              >
                <span>{ROLE_LABELS[player.role]}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold text-gold tabular-nums">
                  {player.rating} OVR
                </span>
              </div>
              {player.franchises.length > 0 && (
                <div
                  className={`mt-2 flex items-center gap-1 ${
                    compact ? 'justify-center' : ''
                  }`}
                >
                  {player.franchises.slice(0, 3).map((fc) => (
                    <TeamCrest
                      key={fc}
                      teamCode={fc}
                      size="xs"
                      className="!h-5 !w-5 !rounded"
                    />
                  ))}
                  {pickCount > 0 && (
                    <span className="ml-1.5 text-[11px] font-medium text-accent-text tabular-nums">
                      {pickCount}× backed
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => handlePick(side)}
            className={`cursor-pointer flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-bold transition-all active:scale-95 ${
              isPicked
                ? 'bg-accent text-accent-ink'
                : 'bg-white/10 text-white hover:bg-accent hover:text-accent-ink'
            }`}
          >
            {isPicked ? 'Backed' : compact ? 'Pick' : `Back ${player.name.split(' ')[0]}`}
          </button>
          {!compact && (
            <button
              type="button"
              onClick={() => onSendToBlock(player)}
              title="Load player on the hero auction block"
              className="cursor-pointer flex min-h-[44px] items-center justify-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-3.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/35 hover:text-white active:scale-95"
            >
              <span>On block</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <section className={compact ? 'px-4 pt-7' : 'mx-auto max-w-[1560px] border-t border-white/10 mt-12 px-4 pt-10 sm:mt-16 sm:px-8 sm:pt-12'}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            className={`font-display font-bold leading-none tracking-wide text-white ${
              compact ? 'text-3xl' : 'text-4xl sm:text-5xl'
            }`}
          >
            Head-to-head showdown
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-muted">
            Compare any two stars live and call who fetches more under the hammer.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {stats.totalPicks > 0 && (
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {stats.totalPicks} call{stats.totalPicks === 1 ? '' : 's'} made
            </span>
          )}
          <button
            type="button"
            onClick={handleShuffle}
            className="cursor-pointer inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/18 bg-white/[0.06] px-4 text-xs font-semibold text-white transition-colors hover:border-accent/60 hover:bg-accent-soft hover:text-accent-text active:scale-95"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>Shuffle duel</span>
          </button>
        </div>
      </div>

      <div className={`mt-5 grid gap-4 ${compact ? 'grid-cols-2 gap-2.5' : 'lg:grid-cols-12 lg:items-stretch lg:gap-6'}`}>
        <div className={compact ? '' : 'lg:col-span-4'}>{renderFighterCard(left, 'left')}</div>

        {/* Center Live Comparison Tug-of-War */}
        <div
          className={`flex flex-col justify-center rounded-2xl border border-white/10 bg-[#080d18]/80 p-4 sm:p-5 ${
            compact ? 'col-span-2 order-3' : 'lg:col-span-4'
          }`}
        >
          <div className="mb-3 flex items-center justify-center gap-2 text-xs font-semibold text-slate-300">
            <Swords className="h-3.5 w-3.5 text-accent-text" />
            <span>Live stat edge</span>
          </div>

          <div className="space-y-3.5">
            {metrics.map((m) => {
              const total = m.aVal + m.bVal;
              const aPct =
                total <= 0
                  ? 50
                  : m.lowerIsBetter
                    ? Math.round((m.bVal / total) * 100)
                    : Math.round((m.aVal / total) * 100);
              const aWins = m.lowerIsBetter ? m.aVal < m.bVal : m.aVal > m.bVal;
              const bWins = m.lowerIsBetter ? m.bVal < m.aVal : m.bVal > m.aVal;

              return (
                <div key={m.label}>
                  <div className="mb-1 flex items-center justify-between text-xs tabular-nums">
                    <span className={`font-mono font-bold ${aWins ? 'text-accent-text' : 'text-slate-400'}`}>
                      {m.aText}
                    </span>
                    <span className="text-[11px] text-slate-400">{m.label}</span>
                    <span className={`font-mono font-bold ${bWins ? 'text-stage-gold' : 'text-slate-400'}`}>
                      {m.bText}
                    </span>
                  </div>
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-accent transition-all duration-500 ease-out"
                      style={{ width: `${Math.max(8, Math.min(92, aPct))}%` }}
                    />
                    <div className="h-full flex-1 bg-stage-gold/85 transition-all duration-500 ease-out" />
                  </div>
                </div>
              );
            })}
          </div>

          {compact && (
            <button
              type="button"
              onClick={() => onSendToBlock(pickedSide === 'right' ? right : left)}
              className="cursor-pointer mt-4 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] text-xs font-semibold text-white active:scale-95"
            >
              <span>
                Put {(pickedSide === 'right' ? right : left).name.split(' ')[0]} on auction block
              </span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className={compact ? '' : 'lg:col-span-4'}>{renderFighterCard(right, 'right')}</div>
      </div>
    </section>
  );
};
