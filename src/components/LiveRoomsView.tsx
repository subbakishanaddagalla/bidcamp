import React, { useState } from 'react';
import { RefreshCw, ArrowRight, Users, Plus, Pin, Search, ShieldCheck, Trash2, X } from 'lucide-react';
import type { AuctionFormat, PublicRoomSummary } from '../shared/types.ts';
import { SET_LABELS } from '../shared/types.ts';
import { RoomCodeInput } from './RoomCodeInput.tsx';

interface LiveRoomsViewProps {
  rooms: PublicRoomSummary[];
  loading: boolean;
  isSiteOwner?: boolean;
  onCloseRoom?: (roomId: string) => Promise<void>;
  onRefresh: () => void;
  onJoinRoom: (roomId: string) => void;
  onOpenCreate: () => void;
}

const PHASE_LABEL: Record<PublicRoomSummary['phase'], { label: string; color: string }> = {
  LOBBY: { label: 'Open lobby', color: 'text-accent-text' },
  RETENTION_ROOM: { label: 'Retention room', color: 'text-gold' },
  LIVE: { label: 'Bidding live', color: 'text-crimson-strong' },
  RTM_DECISION: { label: 'RTM decision', color: 'text-gold' },
  SEALED_BID: { label: 'Sealed bid', color: 'text-gold' },
  SOLD: { label: 'Sold', color: 'text-accent-text' },
  UNSOLD: { label: 'Unsold', color: 'text-crimson-strong' },
  PAUSED: { label: 'Paused', color: 'text-muted' },
  ROUND_BREAK: { label: 'Accelerated round', color: 'text-ink' },
  TRADE_WINDOW: { label: 'Trade window', color: 'text-gold' },
  COMPLETED: { label: 'Completed', color: 'text-muted' },
};

export const LiveRoomsView: React.FC<LiveRoomsViewProps> = ({
  rooms,
  loading,
  isSiteOwner = false,
  onCloseRoom,
  onRefresh,
  onJoinRoom,
  onOpenCreate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<'ALL' | AuctionFormat>('ALL');
  const [confirmCloseId, setConfirmCloseId] = useState<string | null>(null);
  const [closingId, setClosingId] = useState<string | null>(null);

  const q = searchQuery.trim().toLowerCase();
  const filteredRooms = rooms.filter((r) => {
    if (formatFilter !== 'ALL' && r.format !== formatFilter) return false;
    if (q) {
      return r.roomName.toLowerCase().includes(q) || r.roomId.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <main className="bc-view-enter mx-auto max-w-[1560px] px-4 pb-24 pt-5 sm:px-8 sm:pt-8 md:pb-20">
      {/* Header */}
      <div className="flex flex-col gap-5 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-wide text-ink sm:text-5xl">
            Public Draft Rooms
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">
            Join an open table below, or enter a 6-character code to jump into a friend&apos;s private auction.
          </p>
        </div>

        <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:w-auto sm:flex-wrap sm:items-center">
          <RoomCodeInput
            onJoin={onJoinRoom}
            compact
            label=""
            className="w-full sm:w-[280px]"
          />

          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-alt active:scale-[0.98] disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              type="button"
              onClick={onOpenCreate}
              className="bc-cta-shimmer cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-accent px-5 text-sm font-bold text-accent-ink hover:bg-accent-hover active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              Host Room
            </button>
          </div>
        </div>
      </div>

      {/* Filter Bar + Search */}
      <div className="mt-4 flex flex-col gap-3 border-b border-line pb-0 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'ALL', label: 'All Rooms' },
              { id: 'MEGA', label: 'Mega' },
              { id: 'EXPRESS', label: 'Express 80' },
              { id: 'MINI', label: 'Mini' },
              { id: 'LEGENDS', label: 'Legends' },
              { id: 'WPL', label: 'WPL Stars' },
            ] as const
          ).map((tab) => {
            const active = formatFilter === tab.id;
            const count =
              tab.id === 'ALL' ? rooms.length : rooms.filter((r) => r.format === tab.id).length;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFormatFilter(tab.id)}
                className={`cursor-pointer whitespace-nowrap border-b-2 pb-3 pt-1 text-sm font-semibold transition-colors ${
                  active
                    ? 'border-accent text-ink'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                {tab.label}
                {count > 0 && (
                  <span className="ml-1.5 font-mono text-[11px] font-normal text-muted">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="relative mb-3 sm:mb-2 sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by room name or code"
            aria-label="Filter rooms"
            className="min-h-[42px] sm:min-h-[38px] w-full rounded-xl border border-line bg-surface pl-9 pr-8 text-base sm:text-sm text-ink placeholder-placeholder transition-colors focus:border-accent focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Room Grid */}
      {filteredRooms.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-line bg-surface p-10 text-center sm:p-12">
          <Users className="mx-auto h-10 w-10 text-muted" />
          <h2 className="font-display mt-4 text-3xl font-bold text-ink">
            {searchQuery
              ? `No rooms matching "${searchQuery}"`
              : formatFilter === 'ALL'
                ? 'No public rooms right now'
                : `No public ${formatFilter} rooms active`}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            {searchQuery
              ? 'Try another search term or clear the filter to view all open tables.'
              : 'Host a room and turn on "List in Public Rooms" so other managers can join your auction.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="cursor-pointer inline-flex min-h-[44px] items-center rounded-xl border border-input-line bg-canvas px-5 text-sm font-semibold text-ink hover:bg-subtle"
              >
                Clear search
              </button>
            )}
            <button
              type="button"
              onClick={onOpenCreate}
              className="cursor-pointer inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-6 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              <Plus className="h-4 w-4" />
              Host a Room
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredRooms.map((room, idx) => {
            const phaseInfo = PHASE_LABEL[room.phase] || PHASE_LABEL.LOBBY;
            const progressPct =
              room.totalPoolSize > 0
                ? Math.round((room.soldCount / room.totalPoolSize) * 100)
                : 0;
            const occupancyPct = Math.round((room.humanCount / room.teamCount) * 100);
            const isLivePhase = room.phase === 'LIVE' || room.phase === 'RTM_DECISION' || room.phase === 'SEALED_BID';

            return (
              <div
                key={room.roomId}
                data-cursor-glow
                data-cursor-tilt
                data-tilt-max="2"
                className={`bc-rise bc-card-lift flex flex-col justify-between rounded-2xl border bg-surface p-6 ${
                  room.isOfficial
                    ? 'border-gold/55 ring-1 ring-gold/20'
                    : 'border-line hover:border-input-line'
                }`}
                style={{ '--bc-delay': `${Math.min(idx * 55, 360)}ms` } as React.CSSProperties}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`${phaseInfo.color} ${isLivePhase ? 'bc-live-pulse' : ''}`}>
                        {phaseInfo.label}
                      </span>
                      {room.isOfficial && (
                        <span className="inline-flex items-center gap-1 rounded border border-gold/40 bg-gold-soft px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold">
                          <Pin className="h-2.5 w-2.5" />
                          <ShieldCheck className="h-3 w-3" />
                          Official
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono tracking-wider text-muted">
                        {room.roomId}
                      </span>
                      {isSiteOwner && onCloseRoom && (
                        confirmCloseId === room.roomId ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={closingId === room.roomId}
                              onClick={async () => {
                                setClosingId(room.roomId);
                                try {
                                  await onCloseRoom(room.roomId);
                                } finally {
                                  setClosingId(null);
                                  setConfirmCloseId(null);
                                }
                              }}
                              className="cursor-pointer rounded bg-crimson px-1.5 py-0.5 text-[10px] font-bold text-white hover:opacity-90 disabled:opacity-50"
                            >
                              Close
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCloseId(null)}
                              aria-label="Cancel close room"
                              className="cursor-pointer p-0.5 text-muted hover:text-ink"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmCloseId(room.roomId)}
                            title="Close stuck room"
                            aria-label={`Close room ${room.roomId}`}
                            className="cursor-pointer rounded p-1 text-muted transition-colors hover:bg-crimson-soft hover:text-crimson"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <h3 className="font-display mt-2.5 text-2xl font-bold tracking-wide text-ink">
                    {room.roomName}
                  </h3>
                  <div className="mt-0.5 text-xs text-muted">
                    {room.format} · {room.currentSet ? SET_LABELS[room.currentSet] : 'Opening set'}
                  </div>

                  <div className="mt-5 space-y-3 border-t border-subtle pt-4 text-xs">
                    <div>
                      <div className="flex justify-between text-muted">
                        <span>Managers</span>
                        <span className="font-mono font-semibold text-ink tabular-nums">
                          {room.humanCount}/{room.teamCount}
                          {(room.spectatorCount ?? 0) > 0
                            ? ` · ${room.spectatorCount} watching`
                            : ''}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                        <div
                          className="bc-bar-grow h-full rounded-full bg-ink-soft"
                          style={{ width: `${occupancyPct}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-muted">
                        <span>Pool Sold</span>
                        <span className="font-mono font-semibold text-ink tabular-nums">
                          {room.soldCount}/{room.totalPoolSize} ({progressPct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                        <div
                          className="bc-bar-grow h-full rounded-full bg-accent"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onJoinRoom(room.roomId)}
                  className={`bc-cta-shimmer group cursor-pointer mt-6 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full px-4 text-sm font-bold active:scale-[0.98] ${
                    room.humanCount >= room.teamCount
                      ? 'border border-accent/45 bg-accent-soft text-accent-text hover:bg-accent/20'
                      : 'bg-accent text-accent-ink hover:bg-accent-hover'
                  }`}
                >
                  <span>
                    {room.humanCount >= room.teamCount ? 'Spectate Live' : 'Enter Room'}
                  </span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
};
