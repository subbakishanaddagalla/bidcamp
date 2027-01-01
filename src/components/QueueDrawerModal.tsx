import React, { useEffect, useMemo, useState } from 'react';
import { X, Search, Star } from 'lucide-react';
import { PLAYER_MAP } from '../data/players.ts';
import {
  ROLE_LABELS,
  SET_LABELS,
  formatLakhsToCrores,
  type PlayerRole,
  type RoomState,
} from '../shared/types.ts';
import type { WatchlistMap } from '../utils/watchlist.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';

interface QueueDrawerModalProps {
  open: boolean;
  room: RoomState;
  onClose: () => void;
  watchlist?: WatchlistMap;
  onToggleWatchlist?: (playerId: string) => void;
  onSetWatchlistMaxBid?: (playerId: string, maxBidLakhs?: number) => void;
  onInspectPlayer?: (playerId: string) => void;
}

export const QueueDrawerModal: React.FC<QueueDrawerModalProps> = ({
  open,
  room,
  onClose,
  watchlist = {},
  onToggleWatchlist,
  onSetWatchlistMaxBid,
  onInspectPlayer,
}) => {
  const [tab, setTab] = useState<'upcoming' | 'targets' | 'unsold'>('upcoming');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL');

  const resolve = (id: string) =>
    PLAYER_MAP[id] || room.customPlayers.find((p) => p.id === id) || null;

  const targetIds = useMemo(() => Object.keys(watchlist), [watchlist]);

  const list = useMemo(() => {
    const ids =
      tab === 'upcoming'
        ? room.queueIds.slice(room.currentPlayerIndex + 1)
        : tab === 'targets'
          ? targetIds
          : room.unsoldIds;
    const q = search.trim().toLowerCase();
    return ids
      .map(resolve)
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .filter((p) => (roleFilter === 'ALL' ? true : p.role === roleFilter))
      .filter((p) =>
        q ? p.name.toLowerCase().includes(q) || p.country.toLowerCase().includes(q) : true
      );
  }, [
    tab,
    room.queueIds,
    room.currentPlayerIndex,
    room.unsoldIds,
    room.customPlayers,
    targetIds,
    search,
    roleFilter,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up flex max-h-[88vh] w-full max-w-2xl flex-col rounded-t-2xl border border-line bg-surface p-5 pb-sheet shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:rounded-2xl sm:p-6 sm:pb-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-input-line sm:hidden" />
        <div className="flex items-start justify-between border-b border-subtle pb-4">
          <div>
            <h3 className="font-display text-3xl font-bold text-ink">Queue &amp; Cheat Sheet</h3>
            <p className="mt-0.5 text-xs text-muted">
              Star target players with an optional max-bid ceiling (₹ Cr) for live alerts on the block.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close queue"
            className="cursor-pointer rounded-full p-2 text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 rounded-lg bg-subtle p-1">
              <button
                type="button"
                onClick={() => setTab('upcoming')}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'upcoming' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                Upcoming ({Math.max(0, room.queueIds.length - room.currentPlayerIndex - 1)})
              </button>
              <button
                type="button"
                onClick={() => setTab('targets')}
                className={`cursor-pointer inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'targets' ? 'bg-surface text-gold shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                <Star className="h-3 w-3 fill-current" />
                Targets ({targetIds.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('unsold')}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'unsold' ? 'bg-surface text-crimson shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                Unsold ({room.unsoldIds.length})
              </button>
            </div>

            <div className="relative flex-1 min-w-[180px] sm:max-w-[230px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player or country..."
                className="w-full rounded-lg border border-input-line bg-canvas py-1.5 pl-8 pr-8 text-base sm:text-xs text-ink placeholder-placeholder focus:border-accent focus:bg-surface focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by role">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'BAT', label: 'BAT' },
                { id: 'AR', label: 'AR' },
                { id: 'WK', label: 'WK' },
                { id: 'BOWL', label: 'BOWL' },
              ] as const
            ).map((opt) => {
              const active = roleFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRoleFilter(opt.id)}
                  className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-accent bg-accent-soft text-accent-text'
                      : 'border-line bg-canvas text-muted hover:border-input-line hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <ul className="mt-4 flex-1 divide-y divide-divider overflow-y-auto pr-1">
          {list.length === 0 ? (
            <li className="py-10 text-center text-sm text-muted">
              {tab === 'targets'
                ? 'No targets pinned yet. Star players from Upcoming to build your cheat sheet.'
                : 'No players match.'}
            </li>
          ) : (
            list.map((p) => {
              const entry = watchlist[p.id];
              const isStarred = Boolean(entry);
              const soldRecord = room.soldHistory.find((s) => s.playerId === p.id);
              const maxCrValue = entry?.maxBidLakhs ? String(entry.maxBidLakhs / 100) : '';
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2.5 py-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    {onToggleWatchlist && (
                      <button
                        type="button"
                        onClick={() => onToggleWatchlist(p.id)}
                        aria-label={isStarred ? `Remove ${p.name} from targets` : `Add ${p.name} to targets`}
                        className={`cursor-pointer shrink-0 rounded-lg p-1.5 transition-colors ${
                          isStarred
                            ? 'bg-gold-soft text-gold'
                            : 'text-muted hover:bg-subtle hover:text-gold'
                        }`}
                      >
                        <Star className={`h-4 w-4 ${isStarred ? 'fill-current' : ''}`} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onInspectPlayer?.(p.id)}
                      className="group flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                    >
                      <PlayerAvatar playerId={p.id} name={p.name} role={p.role} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-ink transition-colors group-hover:text-accent-text">
                          {p.name}
                          {p.overseas && (
                            <span className="ml-1.5 text-[10px] font-semibold text-gold">OS</span>
                          )}
                        </div>
                        <div className="text-xs text-muted">
                          {SET_LABELS[p.setId]} · {ROLE_LABELS[p.role]} · {p.country}
                          {soldRecord && (
                            <span className="ml-1.5 font-semibold text-accent-text">
                              · Sold to {soldRecord.teamCode} ({formatLakhsToCrores(soldRecord.priceLakhs)})
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    {isStarred && onSetWatchlistMaxBid && (
                      <label className="flex items-center gap-1 text-[10px] font-semibold text-muted">
                        <span>Max ₹</span>
                        <input
                          type="number"
                          min={0.2}
                          max={40}
                          step="any"
                          inputMode="decimal"
                          value={maxCrValue}
                          placeholder="Cr"
                          onChange={(e) => {
                            const v = parseFloat(e.target.value);
                            onSetWatchlistMaxBid(
                              p.id,
                              Number.isFinite(v) && v > 0 ? Math.round(v * 100) : undefined
                            );
                          }}
                          className="w-14 rounded-md border border-input-line bg-canvas px-1.5 py-1 text-right font-mono text-xs text-gold focus:border-gold focus:outline-none"
                        />
                      </label>
                    )}
                    <div className="text-right">
                      <div className="tabular-nums font-mono text-xs font-semibold text-accent-text">
                        {formatLakhsToCrores(p.basePriceLakhs)}
                      </div>
                      <div className="text-[11px] text-muted">Rtg {p.rating}</div>
                    </div>
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
};
