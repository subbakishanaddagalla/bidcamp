import React, { useMemo } from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { PLAYER_MAP } from '../data/players.ts';
import { estimatePlayerMarketValue } from '../shared/tradeValuation.ts';
import {
  ROLE_LABELS,
  SET_LABELS,
  formatCompactCurrency,
  type AuctionSetId,
  type PlayerRole,
  type RoomState,
} from '../shared/types.ts';
import { TeamCrest } from './TeamCrest.tsx';

interface SpendAnalyticsPanelProps {
  room: RoomState;
}

const SET_COLORS: Record<AuctionSetId, string> = {
  MARQUEE: '#f5b82e',
  BATTERS: '#38bdf8',
  ALL_ROUNDERS: '#34d399',
  WICKETKEEPERS: '#a78bfa',
  FAST_BOWLERS: '#fb7185',
  SPINNERS: '#2dd4bf',
  UNCAPPED: '#94a3b8',
  UNCAPPED_BAT: '#7dd3fc',
  UNCAPPED_WK: '#c4b5fd',
  UNCAPPED_AR: '#6ee7b7',
  UNCAPPED_FAST: '#fda4af',
  UNCAPPED_SPIN: '#5eead4',
  ACCELERATED: '#fb923c',
};

const SET_ORDER: AuctionSetId[] = [
  'MARQUEE',
  'BATTERS',
  'ALL_ROUNDERS',
  'WICKETKEEPERS',
  'FAST_BOWLERS',
  'SPINNERS',
  'UNCAPPED_BAT',
  'UNCAPPED_AR',
  'UNCAPPED_WK',
  'UNCAPPED_FAST',
  'UNCAPPED_SPIN',
  'UNCAPPED',
  'ACCELERATED',
];

export const SpendAnalyticsPanel: React.FC<SpendAnalyticsPanelProps> = ({ room }) => {
  const spendRows = useMemo(() => {
    return room.teams
      .map((team) => {
        const bySet: Partial<Record<AuctionSetId, number>> = {};
        let totalSpent = 0;
        for (const p of team.players) {
          bySet[p.setId] = (bySet[p.setId] ?? 0) + p.priceLakhs;
          totalSpent += p.priceLakhs;
        }
        return {
          team,
          bySet,
          totalSpent,
          purseLeft: team.purseLakhs,
          initial: Math.max(1, team.initialPurseLakhs),
        };
      })
      .sort((a, b) => b.totalSpent - a.totalSpent);
  }, [room.teams]);

  const roleInflation = useMemo(() => {
    const roles: PlayerRole[] = ['BAT', 'BOWL', 'AR', 'WK'];
    const map = new Map<PlayerRole, { count: number; soldSum: number; fairSum: number }>();
    for (const r of roles) map.set(r, { count: 0, soldSum: 0, fairSum: 0 });

    for (const sold of room.soldHistory) {
      if (sold.isRetained) continue;
      const full = PLAYER_MAP[sold.playerId];
      const fair = estimatePlayerMarketValue(full ?? sold);
      const bucket = map.get(sold.role);
      if (bucket) {
        bucket.count += 1;
        bucket.soldSum += sold.priceLakhs;
        bucket.fairSum += fair;
      }
    }

    return roles.map((role) => {
      const b = map.get(role)!;
      const avgSold = b.count > 0 ? Math.round(b.soldSum / b.count) : 0;
      const avgFair = b.count > 0 ? Math.round(b.fairSum / b.count) : 0;
      const deltaPct =
        b.count > 0 && avgFair > 0 ? Math.round(((avgSold - avgFair) / avgFair) * 100) : 0;
      return { role, count: b.count, avgSold, avgFair, deltaPct };
    });
  }, [room.soldHistory]);

  const overallSold = room.soldHistory.filter((s) => !s.isRetained);
  const overallTotals = overallSold.reduce(
    (acc, s) => {
      const full = PLAYER_MAP[s.playerId];
      acc.sold += s.priceLakhs;
      acc.fair += estimatePlayerMarketValue(full ?? s);
      return acc;
    },
    { sold: 0, fair: 0 }
  );
  const overallInflationPct =
    overallSold.length > 0 && overallTotals.fair > 0
      ? Math.round(((overallTotals.sold - overallTotals.fair) / overallTotals.fair) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Inflation Ticker */}
      <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
          <div>
            <h3 className="font-display text-2xl font-bold text-ink">
              Room Inflation Tracker
            </h3>
            <p className="text-xs text-muted">
              Comparing live hammer prices against estimated fair market value ({overallSold.length} auction sales)
            </p>
          </div>
          <div
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${
              overallInflationPct >= 10
                ? 'bg-crimson-soft text-crimson-strong'
                : overallInflationPct <= -10
                  ? 'bg-accent-soft text-accent-text'
                  : 'bg-subtle text-ink'
            }`}
          >
            {overallInflationPct > 2 ? (
              <TrendingUp className="h-4 w-4" />
            ) : overallInflationPct < -2 ? (
              <TrendingDown className="h-4 w-4" />
            ) : (
              <Minus className="h-4 w-4" />
            )}
            <span>
              {overallInflationPct > 0 ? `+${overallInflationPct}%` : `${overallInflationPct}%`} Room Index
            </span>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {roleInflation.map((row) => (
            <div key={row.role} className="rounded-xl border border-subtle bg-canvas p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-ink">{ROLE_LABELS[row.role]}s</span>
                <span className="font-mono text-[11px] text-muted">{row.count} sold</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="font-mono text-lg font-bold tabular-nums text-ink">
                  {row.count > 0 ? formatCompactCurrency(row.avgSold) : '—'}
                </span>
                {row.count > 0 && (
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      row.deltaPct >= 8
                        ? 'text-crimson-strong'
                        : row.deltaPct <= -8
                          ? 'text-accent-text'
                          : 'text-gold'
                    }`}
                  >
                    {row.deltaPct > 0 ? `+${row.deltaPct}%` : `${row.deltaPct}%`}
                  </span>
                )}
              </div>
              <div className="mt-1 text-[11px] text-muted">
                Avg Fair: {row.count > 0 ? formatCompactCurrency(row.avgFair) : '—'}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Stacked Purse Spend by Set */}
      <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
          <div>
            <h3 className="font-display text-2xl font-bold text-ink">
              Purse Spend Pace by Set
            </h3>
            <p className="text-xs text-muted">
              Breakdown of every franchise&apos;s spend across auction sets vs remaining purse
            </p>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] text-muted">
            {SET_ORDER.map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: SET_COLORS[s] }}
                />
                {SET_LABELS[s].replace(' Set', '').replace(' Round', '')}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {spendRows.map(({ team, bySet, totalSpent, purseLeft, initial }) => (
            <div key={team.teamCode} className="grid grid-cols-12 items-center gap-2.5">
              <div className="col-span-3 flex items-center gap-2 sm:col-span-2">
                <TeamCrest teamCode={team.teamCode} size="xs" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-ink">{team.teamCode}</div>
                  <div className="font-mono text-[10px] text-muted">
                    {team.players.length} ply
                  </div>
                </div>
              </div>

              <div className="col-span-6 sm:col-span-8">
                <div className="flex h-6 w-full overflow-hidden rounded-md bg-canvas ring-1 ring-subtle">
                  {SET_ORDER.map((setId) => {
                    const amt = bySet[setId] ?? 0;
                    if (amt <= 0) return null;
                    const pct = Math.max(0.8, (amt / initial) * 100);
                    return (
                      <div
                        key={setId}
                        title={`${SET_LABELS[setId]}: ${formatCompactCurrency(amt)}`}
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: SET_COLORS[setId],
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="col-span-3 text-right font-mono text-[11px] tabular-nums sm:col-span-2">
                <div className="font-bold text-ink">{formatCompactCurrency(totalSpent)}</div>
                <div className="text-[10px] text-accent-text">
                  {formatCompactCurrency(purseLeft)} left
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
