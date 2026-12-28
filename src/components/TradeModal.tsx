import React, { useEffect, useMemo, useState } from 'react';
import { X, ArrowLeftRight } from 'lucide-react';
import {
  formatLakhsToCrores,
  type RoomState,
  type TeamCode,
  type TeamSlotState,
} from '../shared/types.ts';
import { TeamCrest } from './TeamCrest.tsx';

interface TradeModalProps {
  open: boolean;
  room: RoomState;
  myTeam: TeamSlotState;
  onClose: () => void;
  onProposeTrade: (payload: {
    toTeam: TeamCode;
    offerPlayerId: string;
    requestPlayerId: string | null;
    cashFromSenderLakhs: number;
  }) => void;
  onRespondTrade: (tradeId: string, accept: boolean) => void;
}

export const TradeModal: React.FC<TradeModalProps> = ({
  open,
  room,
  myTeam,
  onClose,
  onProposeTrade,
  onRespondTrade,
}) => {
  const otherTeams = useMemo(
    () =>
      room.teams.filter(
        (t) => t.teamCode !== myTeam.teamCode && (room.settings.includeAiPlayers || !t.isAI)
      ),
    [room.teams, room.settings.includeAiPlayers, myTeam.teamCode]
  );
  const [targetCode, setTargetCode] = useState<TeamCode>(otherTeams[0]?.teamCode ?? 'CSK');
  const [offerPlayerId, setOfferPlayerId] = useState<string>(myTeam.players[0]?.playerId ?? '');
  const [requestPlayerId, setRequestPlayerId] = useState<string>('');
  const [cashCrores, setCashCrores] = useState<number>(0);

  useEffect(() => {
    if (!open) return;
    if (otherTeams.length > 0 && !otherTeams.some((t) => t.teamCode === targetCode)) {
      setTargetCode(otherTeams[0].teamCode);
      setRequestPlayerId('');
    }
    if (myTeam.players.length > 0 && !myTeam.players.some((p) => p.playerId === offerPlayerId)) {
      setOfferPlayerId(myTeam.players[0].playerId);
    }
  }, [open, otherTeams, targetCode, myTeam.players, offerPlayerId]);

  if (!open) return null;

  const targetTeam = otherTeams.find((t) => t.teamCode === targetCode) ?? otherTeams[0];
  const incomingPending = room.trades.filter(
    (t) => t.toTeam === myTeam.teamCode && t.status === 'PENDING'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenOffer = offerPlayerId || myTeam.players[0]?.playerId;
    if (!chosenOffer || !targetTeam) return;
    onProposeTrade({
      toTeam: targetTeam.teamCode,
      offerPlayerId: chosenOffer,
      requestPlayerId: requestPlayerId || null,
      cashFromSenderLakhs: Math.round(cashCrores * 100),
    });
    setCashCrores(0);
    setRequestPlayerId('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-xl border border-white/[0.12] bg-[#111A2E] p-5 sm:p-6 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/[0.15] sm:hidden" />
        <div className="flex items-start justify-between border-b border-white/[0.08] pb-4">
          <div>
            <h3 className="font-display flex items-center gap-2 text-3xl font-bold text-[#F8FAFC]">
              <ArrowLeftRight className="h-5 w-5 text-[#F59E0B]" />
              Franchise Trade Desk
            </h3>
            <p className="mt-1 text-xs text-[#94A3B8]">
              {room.settings.includeAiPlayers
                ? 'Swap players or purse cash. AI franchises evaluate fairness automatically.'
                : 'Swap players or purse cash with other human managers in this room.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trade desk"
            className="cursor-pointer rounded-md p-2 text-[#94A3B8] hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Incoming offers */}
        {incomingPending.length > 0 && (
          <div className="mt-4 space-y-2">
            <div className="text-xs font-semibold text-[#F59E0B]">Incoming Offers</div>
            {incomingPending.map((t) => {
              const from = room.teams.find((x) => x.teamCode === t.fromTeam);
              const offP = from?.players.find((p) => p.playerId === t.offerPlayerId);
              const reqP = myTeam.players.find((p) => p.playerId === t.requestPlayerId);
              return (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3 text-sm"
                >
                  <div>
                    <strong>{t.fromTeam}</strong> offers <strong>{offP?.name ?? t.offerPlayerId}</strong>
                    {t.cashFromSenderLakhs !== 0 &&
                      ` (${t.cashFromSenderLakhs > 0 ? '+' : ''}${formatLakhsToCrores(t.cashFromSenderLakhs)})`}
                    {reqP ? ` for ${reqP.name}` : ''}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onRespondTrade(t.id, true)}
                      className="cursor-pointer rounded bg-[#10B981] px-3 py-1 text-xs font-bold text-[#0B1120]"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondTrade(t.id, false)}
                      className="cursor-pointer rounded bg-white/[0.08] px-3 py-1 text-xs text-[#CBD5E1]"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Propose form */}
        {otherTeams.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#94A3B8]">
            No other human managers have joined this humans-only room yet.
          </p>
        ) : myTeam.players.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#94A3B8]">
            Sign at least one player before proposing a trade.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1]">Your player to offer</label>
                <select
                  value={offerPlayerId || myTeam.players[0]?.playerId}
                  onChange={(e) => setOfferPlayerId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-white/[0.1] bg-[#0B1120] px-3 py-2 text-base sm:text-sm text-white"
                >
                  {myTeam.players.map((p) => (
                    <option key={p.playerId} value={p.playerId}>
                      {p.name} ({p.role} · Rtg {p.rating})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1]">Trade partner</label>
                <select
                  value={targetTeam?.teamCode ?? targetCode}
                  onChange={(e) => {
                    setTargetCode(e.target.value as TeamCode);
                    setRequestPlayerId('');
                  }}
                  className="mt-1 w-full rounded-md border border-white/[0.1] bg-[#0B1120] px-3 py-2 text-base sm:text-sm text-white"
                >
                  {otherTeams.map((t) => (
                    <option key={t.teamCode} value={t.teamCode}>
                      {t.teamCode} — {t.managerName} ({t.players.length} players)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1]">Request player (optional)</label>
                <select
                  value={requestPlayerId}
                  onChange={(e) => setRequestPlayerId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-white/[0.1] bg-[#0B1120] px-3 py-2 text-base sm:text-sm text-white"
                >
                  <option value="">All-cash transfer</option>
                  {(targetTeam?.players ?? []).map((p) => (
                    <option key={p.playerId} value={p.playerId}>
                      {p.name} ({p.role} · Rtg {p.rating})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1]">
                  Cash sweetener (+Cr you pay / −Cr you ask)
                </label>
                <input
                  type="number"
                  step={0.5}
                  min={-15}
                  max={15}
                  value={Number.isFinite(cashCrores) ? cashCrores : 0}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setCashCrores(Number.isFinite(next) ? next : 0);
                  }}
                  className="mt-1 w-full rounded-md border border-white/[0.1] bg-[#0B1120] px-3 py-2 text-base sm:text-sm font-mono text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              className="cursor-pointer w-full rounded-md bg-[#F59E0B] py-2.5 text-sm font-bold text-[#0B1120] hover:bg-[#FBBF24]"
            >
              Send Trade Proposal
            </button>
          </form>
        )}

        {/* Recent trades */}
        {room.trades.length > 0 && (
          <div className="mt-6 border-t border-white/[0.08] pt-4">
            <div className="text-xs font-semibold text-[#94A3B8]">Recent Deals</div>
            <div className="mt-2 space-y-1.5 text-xs">
              {room.trades.slice(0, 6).map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded bg-[#0B1120] px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <TeamCrest teamCode={t.fromTeam} size="xs" />
                    <span className="text-[#CBD5E1]">
                      {t.fromTeam} → {t.toTeam}
                    </span>
                  </div>
                  <span
                    className={
                      t.status === 'ACCEPTED'
                        ? 'font-semibold text-[#10B981]'
                        : t.status === 'REJECTED'
                          ? 'text-[#EF4444]'
                          : 'text-[#F59E0B]'
                    }
                  >
                    {t.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
