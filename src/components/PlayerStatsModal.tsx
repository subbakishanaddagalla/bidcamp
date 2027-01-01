import React, { useEffect } from 'react';
import { Award, Crown, Star, Trophy, X } from 'lucide-react';
import {
  ROLE_LABELS,
  SET_LABELS,
  formatLakhsToCrores,
  type BoughtPlayer,
  type Player,
  type TeamSlotState,
} from '../shared/types.ts';
import { evaluateLiveBidValue } from '../shared/tradeValuation.ts';
import { FRANCHISE_MAP } from '../data/teams.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { TeamCrest } from './TeamCrest.tsx';

interface PlayerStatsModalProps {
  player: Player | null;
  onClose: () => void;
  soldRecord?: BoughtPlayer | null;
  roomTeams?: TeamSlotState[];
  roomSoldHistory?: BoughtPlayer[];
  isStarred?: boolean;
  onToggleWatchlist?: (playerId: string) => void;
  maxBidLakhs?: number;
  onSetMaxBidLakhs?: (playerId: string, maxBidLakhs?: number) => void;
}

export const PlayerStatsModal: React.FC<PlayerStatsModalProps> = ({
  player,
  onClose,
  soldRecord = null,
  roomTeams,
  roomSoldHistory,
  isStarred = false,
  onToggleWatchlist,
  maxBidLakhs,
  onSetMaxBidLakhs,
}) => {
  useEffect(() => {
    if (!player) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [player, onClose]);

  if (!player) return null;

  const isAR = player.role === 'AR';
  const isBowl = player.role === 'BOWL';
  const valuation = !soldRecord
    ? evaluateLiveBidValue(player, player.basePriceLakhs, roomTeams ?? [], roomSoldHistory ?? [])
    : null;

  const latestFranchise =
    soldRecord?.teamCode ?? player.franchises[player.franchises.length - 1];
  const accentHex =
    (latestFranchise && FRANCHISE_MAP[latestFranchise]?.primaryColor) || '#00f0ff';

  const statTiles: { label: string; value: string }[] = [
    { label: 'Matches', value: String(player.stats.matches) },
  ];

  if (isAR) {
    statTiles.push(
      { label: 'Runs', value: player.stats.runs.toLocaleString() },
      { label: 'Strike Rate', value: player.stats.strikeRate.toFixed(1) },
      { label: 'Wickets', value: String(player.stats.wickets) },
      {
        label: 'Economy',
        value: player.stats.economy > 0 ? player.stats.economy.toFixed(1) : '—',
      }
    );
  } else if (isBowl) {
    statTiles.push(
      { label: 'Wickets', value: String(player.stats.wickets) },
      {
        label: 'Economy',
        value: player.stats.economy > 0 ? player.stats.economy.toFixed(1) : '—',
      },
      { label: 'Runs', value: player.stats.runs.toLocaleString() }
    );
  } else {
    statTiles.push(
      { label: 'Runs', value: player.stats.runs.toLocaleString() },
      { label: 'Strike Rate', value: player.stats.strikeRate.toFixed(1) }
    );
    if (player.stats.wickets > 0) {
      statTiles.push({ label: 'Wickets', value: String(player.stats.wickets) });
    }
  }

  const hasFooter =
    player.franchises.length > 0 ||
    player.captain ||
    player.wonTitle ||
    player.orangeCap ||
    player.purpleCap;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-0 backdrop-blur-md sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 pb-sheet shadow-[0_24px_64px_rgba(0,0,0,0.78)] sm:rounded-2xl sm:p-7 sm:pb-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top broadcast hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
          style={{
            background: `linear-gradient(90deg, transparent, ${accentHex}, transparent)`,
          }}
        />

        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-input-line sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
            <PlayerAvatar
              playerId={player.id}
              name={player.name}
              role={player.role}
              size="lg"
              className="shrink-0 ring-1 ring-white/15"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold">
                <span className="text-accent-text">{ROLE_LABELS[player.role]}</span>
                <span className="text-white/25">·</span>
                <span className="text-muted">
                  {player.country}
                  {player.overseas ? ' (OS)' : ''}
                </span>
                <span className="text-white/25">·</span>
                <span className="text-muted">{player.capped ? 'Capped' : 'Uncapped'}</span>
              </div>

              <h3 className="font-display mt-1 text-[1.75rem] font-bold leading-[0.95] text-ink sm:text-4xl">
                {player.name}
              </h3>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                <span>Age {player.age}</span>
                <span className="text-white/25">·</span>
                <span>{SET_LABELS[player.setId]}</span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-2">
            <div className="flex items-center gap-1">
              {onToggleWatchlist && (
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(player.id)}
                  aria-label={isStarred ? 'Remove from targets' : 'Add to targets'}
                  className={`cursor-pointer flex h-10 w-10 items-center justify-center rounded-full transition-colors sm:h-9 sm:w-9 ${
                    isStarred
                      ? 'bg-gold-soft text-gold'
                      : 'text-muted hover:bg-subtle hover:text-gold'
                  }`}
                >
                  <Star className={`h-4.5 w-4.5 ${isStarred ? 'fill-current' : ''}`} />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close player stats"
                className="cursor-pointer flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-ink sm:h-9 sm:w-9"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-baseline gap-1 pr-1">
              <span className="font-display text-2xl font-bold leading-none tabular-nums text-gold sm:text-3xl">
                {player.rating}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                OVR
              </span>
            </div>
          </div>
        </div>

        {/* Specialty & Playing Style (unboxed typographic row) */}
        <div className="mt-4 border-t border-subtle pt-4">
          <div className="text-sm font-semibold text-ink">{player.specialty}</div>
          <div className="mt-0.5 text-xs text-muted">
            {player.battingStyle}
            {player.bowlingStyle && player.bowlingStyle !== 'None'
              ? ` · ${player.bowlingStyle}`
              : ''}
          </div>
        </div>

        {/* Career Stats Hairline Ledger */}
        <div className="mt-5">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
            Career Stats
          </div>
          <div
            className={`grid gap-px overflow-hidden rounded-xl border border-line bg-line ${
              statTiles.length >= 5
                ? 'grid-cols-2 sm:grid-cols-5'
                : statTiles.length === 4
                  ? 'grid-cols-2 sm:grid-cols-4'
                  : 'grid-cols-3'
            }`}
          >
            {statTiles.map((tile, idx) => (
              <div
                key={tile.label}
                className={`bg-canvas px-2.5 py-3 text-center ${
                  statTiles.length >= 5 && idx === 0 ? 'col-span-2 sm:col-span-1' : ''
                }`}
              >
                <div className="font-display text-2xl font-bold leading-none tabular-nums text-ink sm:text-[1.75rem]">
                  {tile.value}
                </div>
                <div className="mt-1 text-[11px] text-muted">{tile.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Auction Price & Valuation Ledger */}
        <div className="mt-4 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3 bg-canvas px-4 py-3 sm:block">
            <div className="text-xs text-muted">Base Price</div>
            <div className="font-display text-xl font-bold leading-none tabular-nums text-ink sm:mt-1 sm:text-2xl">
              {formatLakhsToCrores(player.basePriceLakhs)}
            </div>
          </div>

          {soldRecord ? (
            <div className="flex items-center justify-between gap-3 bg-accent-soft px-4 py-3 sm:block">
              <div className="text-xs text-muted">
                {soldRecord.isRetained
                  ? 'Retained By'
                  : soldRecord.viaRtm
                    ? 'Signed via RTM'
                    : 'Signed By'}
              </div>
              <div className="flex items-center gap-2 sm:mt-1">
                <TeamCrest teamCode={soldRecord.teamCode} size="xs" />
                <span className="font-display text-xl font-bold leading-none tabular-nums text-accent-text sm:text-2xl">
                  {soldRecord.teamCode} · {formatLakhsToCrores(soldRecord.priceLakhs)}
                </span>
              </div>
            </div>
          ) : valuation ? (
            <div className="flex items-center justify-between gap-3 bg-canvas px-4 py-3 sm:block">
              <div className="text-xs text-muted">Est. Auction Value</div>
              <div className="font-display text-lg font-bold leading-none tabular-nums text-gold sm:mt-1 sm:text-2xl">
                {formatLakhsToCrores(valuation.estimatedMinLakhs)} –{' '}
                {formatLakhsToCrores(valuation.estimatedMaxLakhs)}
              </div>
            </div>
          ) : null}
        </div>

        {/* Watchlist Max Bid Input (when starred in live room) */}
        {isStarred && onSetMaxBidLakhs && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-gold/30 bg-gold-soft px-4 py-2.5 text-xs">
            <span className="font-semibold text-gold">Target Max Bid Ceiling</span>
            <label className="flex items-center gap-1.5 font-mono text-ink">
              <span>₹</span>
              <input
                type="number"
                min={0.2}
                max={40}
                step="any"
                inputMode="decimal"
                value={maxBidLakhs ? String(maxBidLakhs / 100) : ''}
                placeholder="Cr"
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  onSetMaxBidLakhs(
                    player.id,
                    Number.isFinite(v) && v > 0 ? Math.round(v * 100) : undefined
                  );
                }}
                className="min-h-[38px] w-20 rounded-md border border-input-line bg-surface px-2 py-1 text-right font-mono text-base text-gold focus:border-gold focus:outline-none sm:min-h-[32px] sm:w-16 sm:text-xs"
              />
              <span className="text-muted">Cr</span>
            </label>
          </div>
        )}

        {/* Franchises & Accolades Footer (unboxed) */}
        {hasFooter && (
          <div className="mt-5 space-y-3 border-t border-subtle pt-4">
            {player.franchises.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
                <span className="text-muted">Franchises</span>
                {player.franchises.map((code) => (
                  <span
                    key={code}
                    className="inline-flex items-center gap-1.5 font-semibold text-ink"
                  >
                    <TeamCrest teamCode={code} size="xs" />
                    <span>{code}</span>
                  </span>
                ))}
              </div>
            )}

            {(player.captain || player.wonTitle || player.orangeCap || player.purpleCap) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold">
                {player.wonTitle && (
                  <span className="inline-flex items-center gap-1.5 text-gold">
                    <Trophy className="h-3.5 w-3.5" /> Champion
                  </span>
                )}
                {player.captain && (
                  <span className="inline-flex items-center gap-1.5 text-accent-text">
                    <Crown className="h-3.5 w-3.5" /> Captain
                  </span>
                )}
                {player.orangeCap && (
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <Award className="h-3.5 w-3.5" /> Orange Cap
                  </span>
                )}
                {player.purpleCap && (
                  <span className="inline-flex items-center gap-1.5 text-purple-300">
                    <Award className="h-3.5 w-3.5" /> Purple Cap
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
