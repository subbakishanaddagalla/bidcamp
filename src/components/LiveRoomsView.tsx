import React, { useState } from 'react';
import { RefreshCw, ArrowRight, Users, Plus } from 'lucide-react';
import type { PublicRoomSummary } from '../shared/types.ts';
import { SET_LABELS } from '../shared/types.ts';

interface LiveRoomsViewProps {
  rooms: PublicRoomSummary[];
  loading: boolean;
  onRefresh: () => void;
  onJoinRoom: (roomId: string) => void;
  onOpenCreate: () => void;
}

const PHASE_LABEL: Record<PublicRoomSummary['phase'], string> = {
  LOBBY: 'Waiting in Lobby',
  LIVE: 'Bidding Live',
  RTM_DECISION: 'RTM Card',
  SOLD: 'Hammer Down',
  UNSOLD: 'Hammer Down',
  PAUSED: 'Paused',
  ROUND_BREAK: 'Accelerated Break',
  COMPLETED: 'Finished',
};

export const LiveRoomsView: React.FC<LiveRoomsViewProps> = ({
  rooms,
  loading,
  onRefresh,
  onJoinRoom,
  onOpenCreate,
}) => {
  const [codeInput, setCodeInput] = useState('');

  const handleDirectJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned) return;
    onJoinRoom(cleaned);
  };

  return (
    <main className="mx-auto max-w-[1280px] px-4 pb-24 pt-7 sm:px-8 sm:pt-10 md:pb-20">
      <div className="flex flex-col gap-5 border-b border-white/[0.08] pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-wide text-[#F8FAFC] sm:text-5xl">
            Live Auction Rooms
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[#94A3B8]">
            Join an open public table or enter a private 6-character code shared by a friend.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <form onSubmit={handleDirectJoin} className="flex flex-1 sm:flex-initial items-center gap-2">
            <input
              type="text"
              maxLength={8}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="Room code"
              aria-label="Private room code"
              className="font-mono min-h-[44px] w-full sm:w-36 rounded-lg border border-white/[0.12] bg-[#111A2E] px-3 py-2 text-base sm:text-sm uppercase tracking-widest text-white placeholder-[#64748B] focus:border-[#F59E0B] focus:outline-none"
            />
            <button
              type="submit"
              className="cursor-pointer min-h-[44px] whitespace-nowrap rounded-lg border border-[#F59E0B]/60 bg-[#F59E0B]/15 px-4 py-2 text-sm font-semibold text-[#F59E0B] transition-colors hover:bg-[#F59E0B] hover:text-[#080E1A]"
            >
              Join
            </button>
          </form>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="cursor-pointer min-h-[44px] inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/[0.12] px-3.5 py-2 text-sm font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.05]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={onOpenCreate}
            className="cursor-pointer min-h-[44px] inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#F59E0B] px-4 py-2 text-sm font-semibold text-[#080E1A] transition-colors hover:bg-[#FBBF24]"
          >
            <Plus className="h-4 w-4" />
            Host Room
          </button>
        </div>
      </div>

      {rooms.length === 0 ? (
        <div className="mt-10 rounded-xl border border-white/[0.08] bg-[#111A2E] p-12 text-center">
          <Users className="mx-auto h-9 w-9 text-[#64748B]" />
          <h2 className="font-display mt-4 text-2xl font-bold text-[#F8FAFC]">
            No public rooms open right now
          </h2>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            Create a new room and tick &ldquo;List in Live Rooms&rdquo; so other managers can join.
          </p>
          <button
            type="button"
            onClick={onOpenCreate}
            className="cursor-pointer mt-6 rounded-md bg-[#F59E0B] px-5 py-2.5 text-sm font-semibold text-[#0B1120] transition-colors hover:bg-[#FBBF24]"
          >
            Create Public Room
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {rooms.map((room) => (
            <div
              key={room.roomId}
              className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#111A2E] p-6 transition-colors hover:border-white/[0.18]"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#94A3B8]">
                  <span className="font-mono tracking-wider text-[#F59E0B]">{room.roomId}</span>
                  <span>
                    {room.format} · {PHASE_LABEL[room.phase]}
                  </span>
                </div>
                <h2 className="font-display mt-2 text-2xl font-bold tracking-wide text-[#F8FAFC]">
                  {room.roomName}
                </h2>
                <div className="mt-4 space-y-1.5 text-sm text-[#CBD5E1]">
                  <div className="flex justify-between">
                    <span className="text-[#94A3B8]">Managers</span>
                    <span className="tabular-nums font-mono">
                      {room.humanCount} human · {room.teamCount} seats
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#94A3B8]">Progress</span>
                    <span className="tabular-nums font-mono">
                      {room.soldCount} / {room.totalPoolSize} sold
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#94A3B8]">Current Set</span>
                    <span>{room.currentSet ? SET_LABELS[room.currentSet] : 'Opening Soon'}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onJoinRoom(room.roomId)}
                className="cursor-pointer mt-6 inline-flex w-full items-center justify-center gap-2 rounded-md border border-white/[0.15] bg-[#0B1120] px-4 py-2.5 text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#F59E0B] hover:bg-[#F59E0B] hover:text-[#0B1120]"
              >
                Enter Room
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </main>
  );
};
