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
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121816]/55 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-surface p-5 shadow-[0_24px_60px_rgba(18,24,22,0.22)] sm:rounded-2xl sm:p-6 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-input-line sm:hidden" />
        <div className="flex items-start justify-between border-b border-subtle pb-4">
          <div>
            <h3 className="font-display flex items-center gap-2 text-3xl font-bold text-ink">
              <ArrowLeftRight className="h-5 w-5 text-accent-text" />
              Trade Desk
            </h3>
            <p className="mt-1 text-xs text-muted">
              {room.settings.includeAiPlayers
                ? 'Swap players or purse cash. AI teams review fairness automatically.'
                : 'Swap players or purse cash with other human managers.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trade desk"
            className="cursor-pointer rounded-full p-2 text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {incomingPending.length > 0 && (
          <div className="mt-4 space-y-2">
            <div className="text-xs font-semibold text-gold">Incoming Offers</div>
            {incomingPending.map((t) => {
              const from = room.teams.find((x) => x.teamCode === t.fromTeam);
              const offP = from?.players.find((p) => p.playerId === t.offerPlayerId);
              const reqP = myTeam.players.find((p) => p.playerId === t.requestPlayerId);
              return (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold/30 bg-gold-soft p-3 text-sm text-ink"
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
                      className="cursor-pointer rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondTrade(t.id, false)}
                      className="cursor-pointer rounded-lg bg-subtle px-3 py-1.5 text-xs font-semibold text-ink"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {otherTeams.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">
            No other human managers have joined this room yet.
          </p>
        ) : myTeam.players.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">
            Sign at least one player before proposing a trade.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-ink">Your player to offer</label>
                <select
                  value={offerPlayerId || myTeam.players[0]?.playerId}
                  onChange={(e) => setOfferPlayerId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-input-line bg-surface px-3 py-2 text-base sm:text-sm text-ink"
                >
                  {myTeam.players.map((p) => (
                    <option key={p.playerId} value={p.playerId}>
                      {p.name} ({p.role} · Rtg {p.rating})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink">Trade partner</label>
                <select
                  value={targetTeam?.teamCode ?? targetCode}
                  onChange={(e) => {
                    setTargetCode(e.target.value as TeamCode);
                    setRequestPlayerId('');
                  }}
                  className="mt-1 w-full rounded-lg border border-input-line bg-surface px-3 py-2 text-base sm:text-sm text-ink"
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
                <label className="block text-xs font-semibold text-ink">Request player (optional)</label>
                <select
                  value={requestPlayerId}
                  onChange={(e) => setRequestPlayerId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-input-line bg-surface px-3 py-2 text-base sm:text-sm text-ink"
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
                <label className="block text-xs font-semibold text-ink">
                  Cash (+Cr pay / −Cr ask)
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
                  className="mt-1 w-full rounded-lg border border-input-line bg-surface px-3 py-2 text-base sm:text-sm font-mono text-ink"
                />
              </div>
            </div>

            <button
              type="submit"
              className="cursor-pointer min-h-[46px] w-full rounded-xl bg-accent py-2.5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              Send Trade Proposal
            </button>
          </form>
        )}

        {room.trades.length > 0 && (
          <div className="mt-6 border-t border-subtle pt-4">
            <div className="text-xs font-semibold text-muted">Recent Deals</div>
            <div className="mt-2 space-y-1.5 text-xs">
              {room.trades.slice(0, 6).map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-lg bg-canvas px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <TeamCrest teamCode={t.fromTeam} size="xs" />
                    <span className="font-medium text-ink">
                      {t.fromTeam} → {t.toTeam}
                    </span>
                  </div>
                  <span
                    className={
                      t.status === 'ACCEPTED'
                        ? 'font-semibold text-accent-text'
                        : t.status === 'REJECTED'
                          ? 'font-semibold text-crimson'
                          : 'font-semibold text-gold'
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
