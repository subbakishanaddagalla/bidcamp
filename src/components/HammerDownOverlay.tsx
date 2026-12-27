import React, { useEffect, useState } from 'react';
import { Gavel, TrendingUp, X } from 'lucide-react';
import { FRANCHISE_MAP } from '../data/teams.ts';
import {
  ROLE_LABELS,
  formatLakhsToCrores,
  type RoomState,
} from '../shared/types.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { TeamCrest } from './TeamCrest.tsx';

interface HammerDownOverlayProps {
  lastSale: NonNullable<RoomState['lastSale']>;
  phase: RoomState['phase'];
}

export const HammerDownOverlay: React.FC<HammerDownOverlayProps> = ({ lastSale, phase }) => {
  const saleKey = `${lastSale.player.id}-${lastSale.status}-${lastSale.amountLakhs}-${lastSale.teamCode ?? 'none'}`;
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  // Reset dismissal whenever a new lot result arrives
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md md:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={isSold ? `${player.name} sold` : `${player.name} unsold`}
      onClick={() => setDismissedKey(saleKey)}
    >
      <div
        className="animate-gavel-slam relative w-full max-w-[390px] overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0F172A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top ambient sheen */}
        <div
          className={`pointer-events-none h-1.5 w-full ${
            isSold
              ? viaRtm
                ? 'bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#F59E0B]'
                : 'bg-gradient-to-r from-[#10B981] via-[#34D399] to-[#10B981]'
              : 'bg-gradient-to-r from-[#EF4444] via-[#F87171] to-[#EF4444]'
          }`}
        />

        <div className="p-5 sm:p-6">
          {/* Header Kicker + Close */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#CBD5E1]">
                <Gavel
                  className={`h-3.5 w-3.5 ${
                    isSold ? (viaRtm ? 'text-[#F59E0B]' : 'text-[#34D399]') : 'text-[#F87171]'
                  }`}
                />
                <span>Hammer down</span>
              </div>
              <h2
                className={`font-display mt-2 text-4xl font-bold leading-none tracking-wide ${
                  isSold ? (viaRtm ? 'text-[#F59E0B]' : 'text-[#34D399]') : 'text-[#F87171]'
                }`}
              >
                {isSold ? (viaRtm ? 'RTM Exercised!' : 'Sold!') : 'Unsold'}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setDismissedKey(saleKey)}
              aria-label="Dismiss result"
              className="cursor-pointer rounded-lg p-2 text-[#94A3B8] transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Player Info + Stats */}
          <div className="mt-5 flex items-start gap-4">
            <PlayerAvatar
              playerId={player.id}
              name={player.name}
              role={player.role}
              size="xl"
              className="!h-[104px] !w-[88px] !rounded-xl border-white/[0.15]"
            />

            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-[#94A3B8]">
                {player.country} · {ROLE_LABELS[player.role]}
              </div>
              <div className="font-display mt-0.5 truncate text-2xl font-bold leading-tight text-[#F8FAFC]">
                {player.name}
              </div>

              <div className="mt-3 grid grid-cols-4 gap-1.5 rounded-lg border border-white/[0.07] bg-[#090F1D] px-2.5 py-2 text-center">
                <div>
                  <div className="font-mono text-xs font-bold tabular-nums text-[#F8FAFC]">
                    {player.stats.matches}
                  </div>
                  <div className="text-[9px] uppercase tracking-wider text-[#64748B]">Mat</div>
                </div>
                <div>
                  <div className="font-mono text-xs font-bold tabular-nums text-[#F8FAFC]">
                    {player.role === 'BOWL'
                      ? player.stats.wickets
                      : player.stats.runs.toLocaleString()}
                  </div>
                  <div className="text-[9px] uppercase tracking-wider text-[#64748B]">
                    {player.role === 'BOWL' ? 'Wkts' : 'Runs'}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-xs font-bold tabular-nums text-[#F8FAFC]">
                    {player.role === 'BOWL'
                      ? player.stats.economy.toFixed(1)
                      : player.stats.strikeRate.toFixed(1)}
                  </div>
                  <div className="text-[9px] uppercase tracking-wider text-[#64748B]">
                    {player.role === 'BOWL' ? 'Econ' : 'SR'}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-xs font-bold tabular-nums text-[#F8FAFC]">
                    {player.age}
                  </div>
                  <div className="text-[9px] uppercase tracking-wider text-[#64748B]">Age</div>
                </div>
              </div>
            </div>
          </div>

          {isSold && franchise ? (
            <div className="mt-5 space-y-2.5">
              {/* Final Price Block */}
              <div className="rounded-xl border border-white/[0.08] bg-[#090F1D] p-4">
                <div className="text-[11px] font-medium text-[#94A3B8]">Final price</div>
                <div
                  className={`font-display mt-0.5 text-4xl font-bold leading-none tabular-nums ${
                    viaRtm ? 'text-[#F59E0B]' : 'text-[#34D399]'
                  }`}
                >
                  {formatLakhsToCrores(amountLakhs)}
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#94A3B8]">
                  {diffLakhs > 0 ? (
                    <>
                      <TrendingUp className="h-3.5 w-3.5 text-[#34D399]" />
                      <span className="font-mono text-[#34D399]">
                        +{formatLakhsToCrores(diffLakhs)} ({pctGain}%)
                      </span>
                      <span>vs base</span>
                    </>
                  ) : (
                    <span>Sold at base price ({formatLakhsToCrores(player.basePriceLakhs)})</span>
                  )}
                </div>
              </div>

              {/* Sold To Franchise Block */}
              <div className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#090F1D] p-3.5">
                <TeamCrest teamCode={franchise.code} size="md" />
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[#94A3B8]">
                    {viaRtm ? 'Retained via RTM by' : 'Sold to'}
                  </div>
                  <div className="truncate text-base font-bold text-[#F8FAFC]">
                    {franchise.name}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-4 text-center">
              <div className="text-sm font-semibold text-[#FCA5A5]">No bids placed</div>
              <div className="mt-1 text-xs text-[#CBD5E1]">
                Base price {formatLakhsToCrores(player.basePriceLakhs)} · Available in accelerated round
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="mt-5 flex items-center justify-center gap-2 border-t border-white/[0.07] pt-3.5 text-xs text-[#94A3B8]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#F59E0B]" />
            <span>Next lot coming up...</span>
          </div>
        </div>
      </div>
    </div>
  );
};
