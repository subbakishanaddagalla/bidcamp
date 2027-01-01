import React, { useEffect, useState } from 'react';
import { Gavel, TrendingUp, X } from 'lucide-react';
import { FRANCHISE_MAP } from '../data/teams.ts';
import {
  ROLE_LABELS,
  formatLakhsToCrores,
  type RoomState,
  type SaleVoteChoice,
  type SaleVoteSummary,
} from '../shared/types.ts';
import { makeSaleKey } from '../utils/auctionInsights.ts';
import { GlassShatterOverlay } from './GlassShatterOverlay.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { TeamCrest } from './TeamCrest.tsx';

interface HammerDownOverlayProps {
  lastSale: NonNullable<RoomState['lastSale']>;
  phase: RoomState['phase'];
  lotBidCount?: number;
  saleVote?: SaleVoteSummary | null;
  myVote?: SaleVoteChoice | null;
  onVoteSale?: (saleKey: string, vote: SaleVoteChoice) => void;
  impactKind?: 'hit1' | 'hit2' | 'break' | null;
  cracked?: boolean;
}

export const HammerDownOverlay: React.FC<HammerDownOverlayProps> = ({
  lastSale,
  phase,
  lotBidCount = 0,
  saleVote = null,
  myVote = null,
  onVoteSale,
  impactKind = null,
  cracked = false,
}) => {
  const saleKey = makeSaleKey(lastSale);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  useEffect(() => {
    setDismissedKey(null);
  }, [saleKey]);

  if ((phase !== 'SOLD' && phase !== 'UNSOLD') || dismissedKey === saleKey) {
    return null;
  }

  const isSold = lastSale.status === 'SOLD' && lastSale.teamCode !== null;
  const { player, amountLakhs, teamCode, viaRtm } = lastSale;
  const franchise = teamCode ? FRANCHISE_MAP[teamCode] : null;
  const diffLakhs = amountLakhs - player.basePriceLakhs;
  const pctGain =
    player.basePriceLakhs > 0 ? Math.round((diffLakhs / player.basePriceLakhs) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md md:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={isSold ? `${player.name} sold` : `${player.name} unsold`}
      onClick={() => setDismissedKey(saleKey)}
    >
      <div
        data-gavel-target="mobile"
        className={`relative w-full max-w-[390px] overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_24px_60px_rgba(0,0,0,0.7)] will-change-transform ${
          impactKind === 'hit1'
            ? 'bc-card-slam-1'
            : impactKind === 'hit2'
              ? 'bc-card-slam-2'
              : impactKind === 'break'
                ? 'bc-card-slam-break'
                : 'animate-gavel-slam'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`h-1.5 w-full ${
            isSold ? (viaRtm ? 'bg-gold' : 'bg-accent') : 'bg-crimson'
          }`}
        />

        {cracked && (
          <GlassShatterOverlay
            stage={impactKind === 'hit1' ? 'hairline' : 'shattered'}
            variant={isSold ? 'sold' : 'unsold'}
            className="z-20"
          />
        )}

        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                <Gavel
                  className={`h-3.5 w-3.5 ${
                    isSold ? (viaRtm ? 'text-gold' : 'text-accent-text') : 'text-crimson'
                  }`}
                />
                <span>Hammer down</span>
              </div>
              <h2
                className={`font-display mt-1.5 text-4xl font-bold leading-none tracking-wide ${
                  isSold ? (viaRtm ? 'text-gold' : 'text-accent-text') : 'text-crimson'
                }`}
              >
                {isSold ? (viaRtm ? 'RTM Exercised!' : 'Sold!') : 'Unsold'}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setDismissedKey(saleKey)}
              aria-label="Dismiss result"
              className="cursor-pointer rounded-full p-2 text-muted transition-colors hover:bg-subtle hover:text-ink"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-5 flex items-start gap-4">
            <PlayerAvatar
              playerId={player.id}
              name={player.name}
              role={player.role}
              size="xl"
              className="!h-[104px] !w-[88px] !rounded-xl border-line"
            />

            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-muted">
                {player.country} · {ROLE_LABELS[player.role]}
              </div>
              <div className="font-display mt-0.5 truncate text-2xl font-bold leading-tight text-ink">
                {player.name}
              </div>

              {player.role === 'AR' ? (
                <div className="mt-3 grid grid-cols-5 gap-1.5 rounded-lg bg-canvas px-2.5 py-2 text-center">
                  <div>
                    <div className="font-mono text-xs font-bold tabular-nums text-ink">
                      {player.stats.matches}
                    </div>
                    <div className="text-[10px] text-muted">Mat</div>
                  </div>
                  <div>
                    <div className="font-mono text-xs font-bold tabular-nums text-ink">
                      {player.stats.runs.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-muted">Runs</div>
                  </div>
                  <div>
                    <div className="font-mono text-xs font-bold tabular-nums text-ink">
                      {player.stats.strikeRate.toFixed(0)}
                    </div>
                    <div className="text-[10px] text-muted">SR</div>
                  </div>
                  <div>
                    <div className="font-mono text-xs font-bold tabular-nums text-ink">
                      {player.stats.wickets}
                    </div>
                    <div className="text-[10px] text-muted">Wkts</div>
                  </div>
                  <div>
                    <div className="font-mono text-xs font-bold tabular-nums text-ink">
                      {player.stats.economy > 0 ? player.stats.economy.toFixed(1) : '—'}
                    </div>
                    <div className="text-[10px] text-muted">Econ</div>
                  </div>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-4 gap-1.5 rounded-lg bg-canvas px-2.5 py-2 text-center">
                  <div>
                    <div className="font-mono text-xs font-bold tabular-nums text-ink">
                      {player.stats.matches}
                    </div>
                    <div className="text-[10px] text-muted">Mat</div>
                  </div>
                  <div>
                    <div className="font-mono text-xs font-bold tabular-nums text-ink">
                      {player.role === 'BOWL'
                        ? player.stats.wickets
                        : player.stats.runs.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-muted">
                      {player.role === 'BOWL' ? 'Wkts' : 'Runs'}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-xs font-bold tabular-nums text-ink">
                      {player.role === 'BOWL'
                        ? player.stats.economy.toFixed(1)
                        : player.stats.strikeRate.toFixed(1)}
                    </div>
                    <div className="text-[10px] text-muted">
                      {player.role === 'BOWL' ? 'Econ' : 'SR'}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-xs font-bold tabular-nums text-ink">
                      {player.age}
                    </div>
                    <div className="text-[10px] text-muted">Age</div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {isSold && franchise ? (
            <div className="mt-5 space-y-2.5">
              <div className="rounded-xl bg-canvas p-4">
                <div className="text-xs font-medium text-muted">Final price</div>
                <div
                  className={`font-display mt-0.5 text-4xl font-bold leading-none tabular-nums ${
                    viaRtm ? 'text-gold' : 'text-accent-text'
                  }`}
                >
                  {formatLakhsToCrores(amountLakhs)}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-muted">
                  {diffLakhs > 0 ? (
                    <>
                      <span className="inline-flex items-center gap-1">
                        <TrendingUp className="h-3.5 w-3.5 text-accent-text" />
                        <span className="font-mono font-semibold text-accent-text">
                          +{formatLakhsToCrores(diffLakhs)} ({pctGain}%)
                        </span>
                      </span>
                      <span>over base</span>
                    </>
                  ) : (
                    <span>Sold at base ({formatLakhsToCrores(player.basePriceLakhs)})</span>
                  )}
                  {lotBidCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-ink tabular-nums">
                        {lotBidCount} {lotBidCount === 1 ? 'bid' : 'bids'}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3.5">
                <TeamCrest teamCode={franchise.code} size="md" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-muted">
                    {viaRtm ? 'Retained via RTM by' : 'Sold to'}
                  </div>
                  <div className="truncate text-base font-bold text-ink">
                    {franchise.name}
                  </div>
                </div>
              </div>

              {onVoteSale && (() => {
                const steal = saleVote?.stealCount ?? 0;
                const overpay = saleVote?.overpayCount ?? 0;
                const total = steal + overpay;
                const stealPct = total > 0 ? Math.round((steal / total) * 100) : 50;
                return (
                  <div className="rounded-xl border border-line bg-canvas p-3">
                    <div className="mb-2 flex items-center justify-between text-[11px] font-semibold">
                      <span className="text-muted">Crowd call: Steal or Overpay?</span>
                      {total > 0 && (
                        <span className="font-mono text-muted tabular-nums">
                          {total} vote{total === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onVoteSale(saleKey, 'STEAL')}
                        className={`cursor-pointer min-h-[42px] rounded-xl border text-xs font-bold transition-all active:scale-95 ${
                          myVote === 'STEAL'
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                            : 'border-line bg-surface text-ink hover:border-emerald-400/50'
                        }`}
                      >
                        💎 Steal{total > 0 ? ` (${steal})` : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => onVoteSale(saleKey, 'OVERPAY')}
                        className={`cursor-pointer min-h-[42px] rounded-xl border text-xs font-bold transition-all active:scale-95 ${
                          myVote === 'OVERPAY'
                            ? 'border-rose-400 bg-rose-500/20 text-rose-300'
                            : 'border-line bg-surface text-ink hover:border-rose-400/50'
                        }`}
                      >
                        🔥 Overpay{total > 0 ? ` (${overpay})` : ''}
                      </button>
                    </div>
                    {total > 0 && (
                      <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full bg-emerald-400 transition-all duration-300"
                          style={{ width: `${stealPct}%` }}
                        />
                        <div className="h-full flex-1 bg-rose-400 transition-all duration-300" />
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          ) : (
            <div className="mt-5 rounded-xl bg-crimson-soft p-4 text-center">
              <div className="text-sm font-semibold text-crimson">No bids placed</div>
              <div className="mt-1 text-xs text-muted">
                Base {formatLakhsToCrores(player.basePriceLakhs)} · Returns in accelerated round
              </div>
            </div>
          )}

          <div className="mt-5 border-t border-subtle pt-3.5 text-center text-xs font-medium text-muted">
            Next lot coming up...
          </div>
        </div>
      </div>
    </div>
  );
};
