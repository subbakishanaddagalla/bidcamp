import React, { useMemo, useState } from 'react';
import { X, Search } from 'lucide-react';
import { PLAYER_MAP } from '../data/players.ts';
import {
  ROLE_LABELS,
  SET_LABELS,
  formatLakhsToCrores,
  type PlayerRole,
  type RoomState,
} from '../shared/types.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';

interface QueueDrawerModalProps {
  open: boolean;
  room: RoomState;
  onClose: () => void;
}

export const QueueDrawerModal: React.FC<QueueDrawerModalProps> = ({ open, room, onClose }) => {
  const [tab, setTab] = useState<'upcoming' | 'unsold'>('upcoming');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL');

  const resolve = (id: string) =>
    PLAYER_MAP[id] || room.customPlayers.find((p) => p.id === id) || null;

  const list = useMemo(() => {
    const ids =
      tab === 'upcoming' ? room.queueIds.slice(room.currentPlayerIndex + 1) : room.unsoldIds;
    const q = search.trim().toLowerCase();
    return ids
      .map(resolve)
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .filter((p) => (roleFilter === 'ALL' ? true : p.role === roleFilter))
      .filter((p) =>
        q ? p.name.toLowerCase().includes(q) || p.country.toLowerCase().includes(q) : true
      );
  }, [tab, room.queueIds, room.currentPlayerIndex, room.unsoldIds, room.customPlayers, search, roleFilter]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121816]/55 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up flex max-h-[88vh] w-full max-w-2xl flex-col rounded-t-2xl bg-surface p-5 shadow-[0_24px_60px_rgba(18,24,22,0.22)] sm:rounded-2xl sm:p-6 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-input-line sm:hidden" />
        <div className="flex items-start justify-between border-b border-subtle pb-4">
          <div>
            <h3 className="font-display text-3xl font-bold text-ink">Player Pool Queue</h3>
            <p className="mt-0.5 text-xs text-muted">
              Browse upcoming lots or review unsold players waiting for the accelerated round.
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

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-subtle p-1">
            <button
              type="button"
              onClick={() => setTab('upcoming')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'upcoming' ? 'bg-surface text-ink shadow-sm' : 'text-muted'
              }`}
            >
              Upcoming ({Math.max(0, room.queueIds.length - room.currentPlayerIndex - 1)})
            </button>
            <button
              type="button"
              onClick={() => setTab('unsold')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'unsold' ? 'bg-surface text-crimson shadow-sm' : 'text-muted'
              }`}
            >
              Unsold ({room.unsoldIds.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player..."
                className="w-40 rounded-lg border border-input-line bg-surface py-1.5 pl-8 pr-2.5 text-base sm:text-xs text-ink placeholder-placeholder focus:border-accent focus:outline-none"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'ALL' | PlayerRole)}
              className="rounded-lg border border-input-line bg-surface px-2.5 py-1.5 text-base sm:text-xs text-ink"
            >
              <option value="ALL">All Roles</option>
              <option value="BAT">Batters</option>
              <option value="WK">Keepers</option>
              <option value="AR">All-Rounders</option>
              <option value="BOWL">Bowlers</option>
            </select>
          </div>
        </div>

        <ul className="mt-4 flex-1 divide-y divide-divider overflow-y-auto pr-1">
          {list.length === 0 ? (
            <li className="py-10 text-center text-sm text-muted">No players match.</li>
          ) : (
            list.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  <PlayerAvatar playerId={p.id} name={p.name} role={p.role} size="sm" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-ink">
                      {p.name}
                      {p.overseas && (
                        <span className="ml-1.5 text-[10px] font-semibold text-gold">OS</span>
                      )}
                    </div>
                    <div className="text-xs text-muted">
                      {SET_LABELS[p.setId]} · {ROLE_LABELS[p.role]} · {p.country}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="tabular-nums font-mono text-xs font-semibold text-accent-text">
                    {formatLakhsToCrores(p.basePriceLakhs)}
                  </div>
                  <div className="text-[11px] text-muted">Rtg {p.rating}</div>
                </div>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
};
