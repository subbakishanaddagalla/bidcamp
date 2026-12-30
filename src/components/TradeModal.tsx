import React, { useEffect, useMemo, useState } from 'react';
import { X, ArrowLeftRight, AlertCircle, Sparkles, CheckCircle2 } from 'lucide-react';
import {
  formatCompactCurrency,
  formatLakhsToCrores,
  type RoomState,
  type TeamCode,
  type TeamSlotState,
} from '../shared/types.ts';
import { getFranchisePersonality } from '../shared/franchiseAI.ts';
import { validateAndEvaluateTrade } from '../shared/tradeValuation.ts';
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
  const [cashInput, setCashInput] = useState<string>('0');

  const applyCashValue = (nextCr: number) => {
    const rounded = Number.isFinite(nextCr) ? Number(nextCr.toFixed(2)) : 0;
    setCashCrores(rounded);
    setCashInput(String(rounded));
  };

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

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const targetTeam = otherTeams.find((t) => t.teamCode === targetCode) ?? otherTeams[0];
  const offerPlayer = useMemo(
    () => myTeam.players.find((p) => p.playerId === (offerPlayerId || myTeam.players[0]?.playerId)) ?? null,
    [myTeam.players, offerPlayerId]
  );
  const requestPlayer = useMemo(
    () => (targetTeam?.players.find((p) => p.playerId === requestPlayerId) ?? null),
    [targetTeam, requestPlayerId]
  );

  const evaluation = useMemo(() => {
    if (!targetTeam) return null;
    return validateAndEvaluateTrade(
      myTeam,
      targetTeam,
      offerPlayer,
      requestPlayer,
      Math.round(cashCrores * 100),
      room.trades
    );
  }, [myTeam, targetTeam, offerPlayer, requestPlayer, cashCrores, room.trades]);

  if (!open) return null;

  const incomingPending = room.trades.filter(
    (t) => t.toTeam === myTeam.teamCode && t.status === 'PENDING'
  );
  const partnerPersonality = targetTeam ? getFranchisePersonality(targetTeam.teamCode) : null;

  const minCashCr = targetTeam ? -Number((targetTeam.purseLakhs / 100).toFixed(2)) : 0;
  const maxCashCr = Number((myTeam.purseLakhs / 100).toFixed(2));
  const suggestedCr = evaluation ? Number((evaluation.suggestedCashLakhs / 100).toFixed(2)) : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenOffer = offerPlayerId || myTeam.players[0]?.playerId;
    if (!chosenOffer || !targetTeam || (evaluation && !evaluation.valid)) return;
    onProposeTrade({
      toTeam: targetTeam.teamCode,
      offerPlayerId: chosenOffer,
      requestPlayerId: requestPlayerId || null,
      cashFromSenderLakhs: Math.round(cashCrores * 100),
    });
    applyCashValue(0);
    setRequestPlayerId('');
  };

  const handleSuggestFairCash = () => {
    if (!evaluation) return;
    applyCashValue(evaluation.suggestedCashLakhs / 100);
  };

  const clampToPurses = (val: number) => Math.max(minCashCr, Math.min(maxCashCr, val));

  const fairnessBarPct = evaluation ? evaluation.fairnessScore : 50;
  const fairnessLabel = !evaluation
    ? '—'
    : !evaluation.valid
      ? 'Rule conflict'
      : evaluation.verdict === 'LIKELY_ACCEPT'
        ? targetTeam?.isAI
          ? 'Likely accepted'
          : 'Favors partner'
        : evaluation.verdict === 'BORDERLINE'
          ? 'Close & fair'
          : targetTeam?.isAI
            ? 'Likely declined'
            : 'Favors you';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:rounded-2xl sm:p-6 pb-safe"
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
              Verified purse, overseas cap, squad limit &amp; live market fairness check.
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
                    <div>
                      <strong>{t.fromTeam}</strong> offers <strong>{offP?.name ?? t.offerPlayerId}</strong>
                      {t.cashFromSenderLakhs !== 0 &&
                        ` (${t.cashFromSenderLakhs > 0 ? '+' : ''}${formatLakhsToCrores(t.cashFromSenderLakhs)})`}
                      {reqP ? ` for ${reqP.name}` : ''}
                    </div>
                    {t.evaluationNote && (
                      <div className="mt-0.5 text-[11px] text-muted">{t.evaluationNote}</div>
                    )}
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
          <form noValidate onSubmit={handleSubmit} className="mt-5 space-y-4">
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
                      {p.name} ({p.role}{p.overseas ? '·OS' : ''} · Rtg {p.rating})
                    </option>
                  ))}
                </select>
                <div className="mt-1 text-[11px] text-muted">
                  Purse: <span className="font-mono text-ink-soft">{formatCompactCurrency(myTeam.purseLakhs)}</span>
                  {' · '}OS: <span className="font-mono text-ink-soft">{myTeam.players.filter((p) => p.overseas).length}/{myTeam.maxOverseas}</span>
                </div>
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
                {partnerPersonality && targetTeam && (
                  <div className="mt-1 text-[11px] text-muted">
                    Style: <span className="text-ink-soft">{partnerPersonality.styleLabel}</span>
                    {' · '}Purse: <span className="font-mono text-ink-soft">{formatCompactCurrency(targetTeam.purseLakhs)}</span>
                  </div>
                )}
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
                      {p.name} ({p.role}{p.overseas ? '·OS' : ''} · Rtg {p.rating})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="trade-cash-input" className="block text-xs font-semibold text-ink">
                    Cash (+Cr pay / −Cr ask)
                  </label>
                  <span className="font-mono text-[10px] text-muted tabular-nums">
                    {minCashCr} to +{maxCashCr} Cr
                  </span>
                </div>
                <input
                  id="trade-cash-input"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  min={minCashCr}
                  max={maxCashCr}
                  value={cashInput}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setCashInput(raw);
                    if (raw === '' || raw === '-' || raw === '.' || raw === '-.') {
                      setCashCrores(0);
                      return;
                    }
                    const next = Number(raw);
                    if (Number.isFinite(next)) {
                      setCashCrores(Number(next.toFixed(2)));
                    }
                  }}
                  onBlur={() => {
                    const parsed = Number(cashInput);
                    if (!Number.isFinite(parsed) || cashInput.trim() === '') {
                      applyCashValue(0);
                    } else {
                      applyCashValue(clampToPurses(parsed));
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-input-line bg-surface px-3 py-2 text-base sm:text-sm font-mono tabular-nums text-ink focus:border-accent focus:outline-none"
                />
                {targetTeam && (
                  <div className="mt-1 text-[11px] font-medium text-muted tabular-nums">
                    {cashCrores > 0 ? (
                      <>
                        You pay <strong className="text-ink-soft">{targetTeam.teamCode}</strong>{' '}
                        <span className="font-mono text-ink">{formatCompactCurrency(Math.round(cashCrores * 100))}</span>
                      </>
                    ) : cashCrores < 0 ? (
                      <>
                        <strong className="text-ink-soft">{targetTeam.teamCode}</strong> pays you{' '}
                        <span className="font-mono text-accent-text">{formatCompactCurrency(Math.round(Math.abs(cashCrores) * 100))}</span>
                      </>
                    ) : (
                      <span>No cash added</span>
                    )}
                  </div>
                )}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyCashValue(clampToPurses(cashCrores - 5))}
                    className="cursor-pointer rounded-md border border-line bg-canvas px-2 py-1 font-mono text-[11px] font-semibold text-ink-soft hover:border-input-line hover:text-ink"
                  >
                    −5 Cr
                  </button>
                  <button
                    type="button"
                    onClick={() => applyCashValue(clampToPurses(cashCrores - 1))}
                    className="cursor-pointer rounded-md border border-line bg-canvas px-2 py-1 font-mono text-[11px] font-semibold text-ink-soft hover:border-input-line hover:text-ink"
                  >
                    −1 Cr
                  </button>
                  {cashCrores !== 0 && (
                    <button
                      type="button"
                      onClick={() => applyCashValue(0)}
                      className="cursor-pointer rounded-md border border-line bg-canvas px-2 py-1 font-mono text-[11px] font-semibold text-muted hover:border-input-line hover:text-ink"
                    >
                      0
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => applyCashValue(clampToPurses(cashCrores + 1))}
                    className="cursor-pointer rounded-md border border-line bg-canvas px-2 py-1 font-mono text-[11px] font-semibold text-ink-soft hover:border-input-line hover:text-ink"
                  >
                    +1 Cr
                  </button>
                  <button
                    type="button"
                    onClick={() => applyCashValue(clampToPurses(cashCrores + 5))}
                    className="cursor-pointer rounded-md border border-line bg-canvas px-2 py-1 font-mono text-[11px] font-semibold text-ink-soft hover:border-input-line hover:text-ink"
                  >
                    +5 Cr
                  </button>
                  {evaluation && (
                    <button
                      type="button"
                      onClick={handleSuggestFairCash}
                      className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-accent/40 bg-accent-soft px-2 py-1 text-[11px] font-semibold text-accent-text hover:bg-accent/20"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>
                        Fair Cash ({suggestedCr > 0 ? '+' : ''}
                        {suggestedCr} Cr)
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Live Accuracy & Fairness Gauge */}
            {evaluation && (
              <div className="rounded-xl border border-line bg-canvas p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-ink flex items-center gap-1.5">
                    {evaluation.valid ? (
                      <CheckCircle2
                        className={`h-3.5 w-3.5 ${
                          evaluation.verdict === 'LIKELY_ACCEPT'
                            ? 'text-accent-text'
                            : evaluation.verdict === 'BORDERLINE'
                              ? 'text-gold'
                              : 'text-crimson'
                        }`}
                      />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 text-crimson" />
                    )}
                    <span>{fairnessLabel}</span>
                  </span>
                  <span className="font-mono text-[11px] text-muted tabular-nums">
                    Offer {formatCompactCurrency(evaluation.senderGivesLakhs)} vs Ask{' '}
                    {formatCompactCurrency(evaluation.receiverGivesLakhs)}
                  </span>
                </div>

                <div className="relative h-2 w-full overflow-hidden rounded-full bg-subtle">
                  <div
                    className="absolute inset-y-0 left-1/2 w-px bg-white/30"
                    aria-hidden="true"
                  />
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      !evaluation.valid || evaluation.verdict === 'UNLIKELY'
                        ? 'bg-crimson'
                        : evaluation.verdict === 'BORDERLINE'
                          ? 'bg-gold'
                          : 'bg-accent'
                    }`}
                    style={{ width: `${Math.max(4, Math.min(100, fairnessBarPct))}%` }}
                  />
                </div>

                {evaluation.errors.length > 0 ? (
                  <ul className="space-y-1 text-[11px] font-medium text-crimson-strong">
                    {evaluation.errors.map((err) => (
                      <li key={err}>• {err}</li>
                    ))}
                  </ul>
                ) : (
                  <ul className="space-y-0.5 text-[11px] text-muted">
                    {evaluation.reasons.map((r) => (
                      <li key={r}>• {r}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={Boolean(evaluation && !evaluation.valid)}
              className="cursor-pointer min-h-[46px] w-full rounded-xl bg-accent py-2.5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-subtle disabled:text-muted"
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
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <TeamCrest teamCode={t.fromTeam} size="xs" />
                      <span className="font-medium text-ink">
                        {t.fromTeam} → {t.toTeam}
                      </span>
                    </div>
                    {t.evaluationNote && (
                      <div className="mt-0.5 truncate text-[11px] text-muted">{t.evaluationNote}</div>
                    )}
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

