import React, { useState } from 'react';
import { RefreshCw, ArrowRight, Users, Plus, Search, X } from 'lucide-react';
import type { AuctionFormat, PublicRoomSummary } from '../shared/types.ts';
import { SET_LABELS } from '../shared/types.ts';

interface LiveRoomsViewProps {
  rooms: PublicRoomSummary[];
  loading: boolean;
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
  onRefresh,
  onJoinRoom,
  onOpenCreate,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<'ALL' | AuctionFormat>('ALL');

  const handleDirectJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (cleaned.length < 4) {
      setCodeError('Enter a valid room code.');
      return;
    }
    setCodeError(null);
    onJoinRoom(cleaned);
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredRooms = rooms.filter((r) => {
    if (formatFilter !== 'ALL' && r.format !== formatFilter) return false;
    if (q) {
      return r.roomName.toLowerCase().includes(q) || r.roomId.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <main className="mx-auto max-w-[1320px] px-4 pb-24 pt-5 sm:px-8 sm:pt-8 md:pb-20">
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

        <div className="flex flex-wrap items-start gap-2.5">
          <form onSubmit={handleDirectJoin} className="flex flex-1 flex-col sm:flex-initial">
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={8}
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value.toUpperCase());
                  if (codeError) setCodeError(null);
                }}
                placeholder="Room code"
                aria-label="Private room code"
                className="font-mono min-h-[44px] w-full sm:w-40 rounded-lg border border-input-line bg-surface px-3.5 text-sm uppercase tracking-widest text-ink placeholder-placeholder transition-colors focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                className="cursor-pointer min-h-[44px] whitespace-nowrap rounded-lg bg-subtle px-4 text-sm font-semibold text-ink transition-colors hover:bg-subtle-hover active:scale-[0.98]"
              >
                Join
              </button>
            </div>
            {codeError && (
              <span className="mt-1 text-xs font-medium text-crimson-strong">{codeError}</span>
            )}
          </form>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="cursor-pointer min-h-[44px] inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-alt active:scale-[0.98] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={onOpenCreate}
            className="cursor-pointer min-h-[44px] inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-accent px-5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            Host Room
          </button>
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
            className="min-h-[38px] w-full rounded-lg border border-line bg-surface pl-9 pr-8 text-sm text-ink placeholder-placeholder transition-colors focus:border-accent focus:outline-none"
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
          {filteredRooms.map((room) => {
            const phaseInfo = PHASE_LABEL[room.phase] || PHASE_LABEL.LOBBY;
            const progressPct =
              room.totalPoolSize > 0
                ? Math.round((room.soldCount / room.totalPoolSize) * 100)
                : 0;
            const occupancyPct = Math.round((room.humanCount / room.teamCount) * 100);

            return (
              <div
                key={room.roomId}
                className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-6 transition-colors hover:border-input-line"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span className={phaseInfo.color}>{phaseInfo.label}</span>
                    <span className="font-mono tracking-wider text-muted">
                      {room.roomId}
                    </span>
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
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                        <div
                          className="h-full rounded-full bg-ink-soft"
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
                          className="h-full rounded-full bg-accent"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onJoinRoom(room.roomId)}
                  className="cursor-pointer mt-6 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.98]"
                >
                  <span>Enter Room</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
};
