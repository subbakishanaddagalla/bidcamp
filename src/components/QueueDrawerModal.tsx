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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up w-full max-w-2xl max-h-[88vh] flex flex-col rounded-t-2xl sm:rounded-xl border border-white/[0.12] bg-[#111A2E] p-5 sm:p-6 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/[0.15] sm:hidden" />
        <div className="flex items-start justify-between border-b border-white/[0.08] pb-4">
          <div>
            <h3 className="font-display text-3xl font-bold text-[#F8FAFC]">Player Pool Queue</h3>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Search upcoming lots or review unsold players waiting for the accelerated round.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close queue"
            className="cursor-pointer rounded-md p-2 text-[#94A3B8] hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#0B1120] p-1">
            <button
              type="button"
              onClick={() => setTab('upcoming')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === 'upcoming' ? 'bg-[#18233C] text-[#F59E0B]' : 'text-[#94A3B8]'
              }`}
            >
              Upcoming ({Math.max(0, room.queueIds.length - room.currentPlayerIndex - 1)})
            </button>
            <button
              type="button"
              onClick={() => setTab('unsold')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === 'unsold' ? 'bg-[#18233C] text-[#EF4444]' : 'text-[#94A3B8]'
              }`}
            >
              Unsold ({room.unsoldIds.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player..."
                className="w-40 rounded-md border border-white/[0.1] bg-[#0B1120] py-1.5 pl-8 pr-2.5 text-base sm:text-xs text-white focus:border-[#F59E0B] focus:outline-none"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'ALL' | PlayerRole)}
              className="rounded-md border border-white/[0.1] bg-[#0B1120] px-2.5 py-1.5 text-base sm:text-xs text-white"
            >
              <option value="ALL">All Roles</option>
              <option value="BAT">Batters</option>
              <option value="WK">Keepers</option>
              <option value="AR">All-Rounders</option>
              <option value="BOWL">Bowlers</option>
            </select>
          </div>
        </div>

        <ul className="mt-4 flex-1 divide-y divide-white/[0.05] overflow-y-auto pr-1">
          {list.length === 0 ? (
            <li className="py-10 text-center text-sm text-[#64748B]">No players match.</li>
          ) : (
            list.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatar playerId={p.id} name={p.name} role={p.role} size="sm" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[#F8FAFC]">
                      {p.name}
                      {p.overseas && (
                        <span className="ml-1.5 text-[10px] text-[#F59E0B]">OS</span>
                      )}
                    </div>
                    <div className="text-xs text-[#94A3B8]">
                      {SET_LABELS[p.setId]} · {ROLE_LABELS[p.role]} · {p.country}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="tabular-nums font-mono text-xs font-semibold text-[#10B981]">
                    {formatLakhsToCrores(p.basePriceLakhs)}
                  </div>
                  <div className="text-[11px] text-[#64748B]">Rtg {p.rating}</div>
                </div>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
};
