import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Coins,
  MessageSquare,
  Search,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  formatCompactCurrency,
  formatLakhsToCrores,
  type BoughtPlayer,
  type RoomState,
  type TeamCode,
  type TeamSlotState,
} from '../shared/types.ts';
import { getFranchisePersonality } from '../shared/franchiseAI.ts';
import { validateAndEvaluateTrade } from '../shared/tradeValuation.ts';
import { FRANCHISE_MAP } from '../data/teams.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { TeamCrest } from './TeamCrest.tsx';

interface TradeModalProps {
  open: boolean;
  room: RoomState;
  myTeam: TeamSlotState;
  initialPartnerTeam?: TeamCode | null;
  onClose: () => void;
  onProposeTrade: (payload: {
    toTeam: TeamCode;
    offerPlayerId: string;
    requestPlayerId: string | null;
    cashFromSenderLakhs: number;
  }) => void;
  onRespondTrade: (tradeId: string, accept: boolean) => void;
  onSendTradeChat?: (text: string, targetTeamCode: TeamCode) => void;
}

const ROLE_TEXT_COLOR: Record<BoughtPlayer['role'], string> = {
  BAT: 'text-sky-300',
  BOWL: 'text-pink-300',
  AR: 'text-emerald-300',
  WK: 'text-amber-300',
};

export const TradeModal: React.FC<TradeModalProps> = ({
  open,
  room,
  myTeam,
  initialPartnerTeam = null,
  onClose,
  onProposeTrade,
  onRespondTrade,
  onSendTradeChat,
}) => {
  const otherTeams = useMemo(
    () =>
      room.teams.filter(
        (t) => t.teamCode !== myTeam.teamCode && (room.settings.includeAiPlayers || !t.isAI)
      ),
    [room.teams, room.settings.includeAiPlayers, myTeam.teamCode]
  );

  const [activeTab, setActiveTab] = useState<'build' | 'ledger' | 'chat'>('build');
  const [tradeChatText, setTradeChatText] = useState('');
  const [targetCode, setTargetCode] = useState<TeamCode>(
    initialPartnerTeam && otherTeams.some((t) => t.teamCode === initialPartnerTeam)
      ? initialPartnerTeam
      : (otherTeams[0]?.teamCode ?? 'CSK')
  );
  const [offerPlayerId, setOfferPlayerId] = useState<string>(myTeam.players[0]?.playerId ?? '');
  const [requestPlayerId, setRequestPlayerId] = useState<string>('');
  const [offerSearch, setOfferSearch] = useState<string>('');
  const [requestSearch, setRequestSearch] = useState<string>('');
  const [cashCrores, setCashCrores] = useState<number>(0);
  const [cashInput, setCashInput] = useState<string>('0');

  const isWpl = room.settings.format === 'WPL';

  const applyCashValue = (nextCr: number) => {
    const rounded = Number.isFinite(nextCr) ? Number(nextCr.toFixed(2)) : 0;
    setCashCrores(rounded);
    setCashInput(String(rounded));
  };

  useEffect(() => {
    if (!open) return;
    if (initialPartnerTeam && otherTeams.some((t) => t.teamCode === initialPartnerTeam)) {
      setTargetCode(initialPartnerTeam);
      setRequestPlayerId('');
    } else if (otherTeams.length > 0 && !otherTeams.some((t) => t.teamCode === targetCode)) {
      setTargetCode(otherTeams[0].teamCode);
      setRequestPlayerId('');
    }
    if (myTeam.players.length > 0 && !myTeam.players.some((p) => p.playerId === offerPlayerId)) {
      setOfferPlayerId(myTeam.players[0].playerId);
    }
  }, [open, initialPartnerTeam, otherTeams, targetCode, myTeam.players, offerPlayerId]);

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
    () => targetTeam?.players.find((p) => p.playerId === requestPlayerId) ?? null,
    [targetTeam, requestPlayerId]
  );

  const filteredMyPlayers = useMemo(() => {
    const q = offerSearch.trim().toLowerCase();
    const sorted = [...myTeam.players].sort((a, b) => b.rating - a.rating);
    if (!q) return sorted;
    return sorted.filter(
      (p) => p.name.toLowerCase().includes(q) || p.role.toLowerCase().includes(q)
    );
  }, [myTeam.players, offerSearch]);

  const filteredTargetPlayers = useMemo(() => {
    const list = [...(targetTeam?.players ?? [])].sort((a, b) => b.rating - a.rating);
    const q = requestSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) => p.name.toLowerCase().includes(q) || p.role.toLowerCase().includes(q)
    );
  }, [targetTeam?.players, requestSearch]);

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
  const outgoingPending = room.trades.filter(
    (t) => t.fromTeam === myTeam.teamCode && t.status === 'PENDING'
  );
  const partnerPersonality = targetTeam ? getFranchisePersonality(targetTeam.teamCode) : null;

  const minCashCr = targetTeam ? -Number((targetTeam.purseLakhs / 100).toFixed(2)) : 0;
  const maxCashCr = Number((myTeam.purseLakhs / 100).toFixed(2));
  const suggestedCr = evaluation ? Number((evaluation.suggestedCashLakhs / 100).toFixed(2)) : 0;
  const myOsCount = myTeam.players.filter((p) => p.overseas).length;
  const targetOsCount = targetTeam ? targetTeam.players.filter((p) => p.overseas).length : 0;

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

  const cashSteps = isWpl
    ? [
        { label: '−50L', delta: -0.5 },
        { label: '−10L', delta: -0.1 },
        { label: '+10L', delta: 0.1 },
        { label: '+50L', delta: 0.5 },
      ]
    : [
        { label: '−5 Cr', delta: -5 },
        { label: '−1 Cr', delta: -1 },
        { label: '+1 Cr', delta: 1 },
        { label: '+5 Cr', delta: 5 },
      ];

  const resolvePlayerName = (playerId: string | null) => {
    if (!playerId) return null;
    for (const t of room.teams) {
      const found = t.players.find((p) => p.playerId === playerId);
      if (found) return found.name;
    }
    return room.customPlayers.find((p) => p.id === playerId)?.name ?? playerId;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-md sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-t-2xl border border-line bg-surface shadow-[0_24px_64px_rgba(0,0,0,0.72)] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-input-line sm:hidden" />

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <TeamCrest teamCode={myTeam.teamCode} size="sm" />
            <div>
              <h3 className="font-display flex items-center gap-2 text-2xl font-bold text-ink sm:text-3xl">
                Trade Desk
              </h3>
              <p className="text-xs text-muted">
                {myTeam.teamCode} purse{' '}
                <span className="font-mono text-ink-soft tabular-nums">
                  {formatCompactCurrency(myTeam.purseLakhs)}
                </span>{' '}
                · Overseas{' '}
                <span className="font-mono text-ink-soft tabular-nums">
                  {myOsCount}/{myTeam.maxOverseas}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-xl border border-line bg-canvas p-1">
              <button
                type="button"
                onClick={() => setActiveTab('build')}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'build'
                    ? 'bg-surface text-ink shadow-sm'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Deal Builder
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ledger')}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'ledger'
                    ? 'bg-surface text-ink shadow-sm'
                    : incomingPending.length > 0
                      ? 'text-gold hover:text-ink'
                      : 'text-muted hover:text-ink'
                }`}
              >
                Offers &amp; Ledger
                {room.trades.length > 0 ? ` (${room.trades.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('chat')}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors lg:hidden ${
                  activeTab === 'chat'
                    ? 'bg-surface text-ink shadow-sm'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Negotiate
              </button>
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
        </div>

        <div className="p-5 pb-sheet sm:p-6 sm:pb-sheet">
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-7">
          {/* Actionable Incoming Offers Banner */}
          {incomingPending.length > 0 && (
            <div className="mb-5 space-y-2.5 rounded-2xl border border-gold/40 bg-gold-soft p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-gold">
                  Incoming Offers ({incomingPending.length})
                </span>
                <span className="text-[11px] text-muted">Respond now to update squads</span>
              </div>
              <div className="space-y-2">
                {incomingPending.map((t) => {
                  const from = room.teams.find((x) => x.teamCode === t.fromTeam);
                  const offP = from?.players.find((p) => p.playerId === t.offerPlayerId);
                  const reqP = myTeam.players.find((p) => p.playerId === t.requestPlayerId);
                  return (
                    <div
                      key={t.id}
                      className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <TeamCrest teamCode={t.fromTeam} size="sm" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-ink">
                            {t.fromTeam} offers{' '}
                            <span className="text-accent-text">
                              {offP?.name ?? t.offerPlayerId}
                            </span>
                            {t.cashFromSenderLakhs !== 0 && (
                              <span className="font-mono text-xs text-gold">
                                {' '}
                                ({t.cashFromSenderLakhs > 0 ? '+' : '−'}
                                {formatLakhsToCrores(Math.abs(t.cashFromSenderLakhs))})
                              </span>
                            )}{' '}
                            <span className="text-muted font-normal">for</span>{' '}
                            <span>{reqP ? reqP.name : 'cash only'}</span>
                          </div>
                          {t.evaluationNote && (
                            <div className="mt-0.5 text-xs text-muted">{t.evaluationNote}</div>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onRespondTrade(t.id, true)}
                          className="cursor-pointer inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-ink hover:bg-accent-hover"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondTrade(t.id, false)}
                          className="cursor-pointer min-h-[40px] rounded-xl border border-input-line bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'ledger' ? (
            <div className="space-y-4">
              {outgoingPending.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-muted">
                    Awaiting Response ({outgoingPending.length})
                  </h4>
                  <div className="mt-2 space-y-2">
                    {outgoingPending.map((t) => (
                      <div
                        key={t.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-4 py-3 text-sm"
                      >
                        <div className="flex items-center gap-2.5">
                          <TeamCrest teamCode={t.toTeam} size="xs" />
                          <div>
                            <div className="font-semibold text-ink">
                              Offered {resolvePlayerName(t.offerPlayerId)} to {t.toTeam}
                              {t.requestPlayerId ? ` for ${resolvePlayerName(t.requestPlayerId)}` : ''}
                            </div>
                            {t.cashFromSenderLakhs !== 0 && (
                              <div className="font-mono text-xs text-muted tabular-nums">
                                Cash: {t.cashFromSenderLakhs > 0 ? 'You pay ' : `${t.toTeam} pays `}
                                {formatCompactCurrency(Math.abs(t.cashFromSenderLakhs))}
                              </div>
                            )}
                          </div>
                        </div>
                        <span className="font-mono text-xs font-semibold text-gold">Pending</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h4 className="text-xs font-semibold text-muted">All Room Trades</h4>
                {room.trades.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted">
                    No trades proposed in this room yet.
                  </p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {room.trades.map((t) => (
                      <div
                        key={t.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-4 py-3 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <TeamCrest teamCode={t.fromTeam} size="xs" />
                          <span className="text-muted">→</span>
                          <TeamCrest teamCode={t.toTeam} size="xs" />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-ink">
                              {t.fromTeam} → {t.toTeam}: {resolvePlayerName(t.offerPlayerId)}
                              {t.requestPlayerId
                                ? ` ↔ ${resolvePlayerName(t.requestPlayerId)}`
                                : ''}
                              {t.cashFromSenderLakhs !== 0
                                ? ` (${t.cashFromSenderLakhs > 0 ? '+' : '−'}${formatLakhsToCrores(Math.abs(t.cashFromSenderLakhs))})`
                                : ''}
                            </div>
                            {t.evaluationNote && (
                              <div className="mt-0.5 truncate text-[11px] text-muted">
                                {t.evaluationNote}
                              </div>
                            )}
                          </div>
                        </div>
                        <span
                          className={`font-mono font-semibold ${
                            t.status === 'ACCEPTED'
                              ? 'text-accent-text'
                              : t.status === 'REJECTED'
                                ? 'text-crimson'
                                : 'text-gold'
                          }`}
                        >
                          {t.status === 'ACCEPTED'
                            ? 'Accepted'
                            : t.status === 'REJECTED'
                              ? 'Declined'
                              : 'Pending'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : otherTeams.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">
              No other human managers have joined this room yet.
            </p>
          ) : myTeam.players.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">
              Sign at least one player before proposing a trade.
            </p>
          ) : (
            <form noValidate onSubmit={handleSubmit} className="space-y-5">
              {/* Step 1: Franchise Partner Rail */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">1. Choose Trade Partner</span>
                  {targetTeam && partnerPersonality && (
                    <span className="text-xs text-muted">
                      {FRANCHISE_MAP[targetTeam.teamCode].name}
                      {targetTeam.isAI ? ` · ${partnerPersonality.styleLabel}` : ' · Human GM'}
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1.5">
                  {otherTeams.map((t) => {
                    const selected = t.teamCode === targetTeam?.teamCode;
                    return (
                      <button
                        key={t.teamCode}
                        type="button"
                        onClick={() => {
                          setTargetCode(t.teamCode);
                          setRequestPlayerId('');
                          setRequestSearch('');
                        }}
                        className={`cursor-pointer flex min-w-[144px] shrink-0 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                          selected
                            ? 'border-accent bg-accent-soft text-ink'
                            : 'border-line bg-canvas text-ink-soft hover:border-input-line hover:bg-surface-alt'
                        }`}
                      >
                        <TeamCrest teamCode={t.teamCode} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-sm font-bold text-ink">
                            <span>{t.teamCode}</span>
                            {!t.isAI && (
                              <span className="text-[10px] font-medium text-accent-text">GM</span>
                            )}
                          </div>
                          <div className="truncate font-mono text-[11px] text-muted tabular-nums">
                            {t.players.length}p · {formatCompactCurrency(t.purseLakhs)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Two-Column Visual Swap Stage */}
              <div>
                <span className="text-xs font-semibold text-ink">2. Build Swap Package</span>
                <div className="mt-2.5 grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-stretch">
                  {/* Left: Your Offer */}
                  <div className="flex flex-col rounded-2xl border border-line bg-canvas p-3.5">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-subtle">
                      <div className="flex items-center gap-2">
                        <TeamCrest teamCode={myTeam.teamCode} size="xs" />
                        <span className="text-xs font-semibold text-ink">You Send</span>
                      </div>
                      <span className="font-mono text-[11px] text-muted tabular-nums">
                        {myTeam.players.length} squad
                      </span>
                    </div>

                    {offerPlayer && (
                      <div className="mt-3 flex items-center gap-3 rounded-xl border border-accent/35 bg-surface p-2.5">
                        <PlayerAvatar
                          playerId={offerPlayer.playerId}
                          name={offerPlayer.name}
                          role={offerPlayer.role}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-bold text-ink">
                            {offerPlayer.name}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                            <span className={`font-semibold ${ROLE_TEXT_COLOR[offerPlayer.role]}`}>
                              {offerPlayer.role}
                            </span>
                            {offerPlayer.overseas && <span>· OS</span>}
                            <span>· Rtg {offerPlayer.rating}</span>
                            <span className="font-mono text-ink-soft tabular-nums">
                              · {formatCompactCurrency(offerPlayer.priceLakhs)}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {myTeam.players.length > 5 && (
                      <div className="relative mt-2.5">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                        <input
                          type="text"
                          value={offerSearch}
                          onChange={(e) => setOfferSearch(e.target.value)}
                          placeholder="Filter your squad..."
                          className="h-9 w-full rounded-lg border border-line bg-surface pl-8 pr-3 text-xs text-ink placeholder-placeholder focus:border-accent focus:outline-none"
                        />
                      </div>
                    )}

                    <div className="mt-2.5 max-h-44 space-y-1 overflow-y-auto pr-1">
                      {filteredMyPlayers.map((p) => {
                        const active = p.playerId === offerPlayer?.playerId;
                        return (
                          <button
                            key={p.playerId}
                            type="button"
                            onClick={() => setOfferPlayerId(p.playerId)}
                            className={`cursor-pointer flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors ${
                              active
                                ? 'bg-accent-soft text-ink'
                                : 'text-ink-soft hover:bg-surface'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <PlayerAvatar
                                playerId={p.playerId}
                                name={p.name}
                                role={p.role}
                                size="xs"
                              />
                              <div className="min-w-0">
                                <div className="truncate text-xs font-semibold text-ink">
                                  {p.name}
                                </div>
                                <div className="text-[11px] text-muted">
                                  {p.role}
                                  {p.overseas ? ' · OS' : ''} · Rtg {p.rating}
                                </div>
                              </div>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-muted tabular-nums">
                              {formatCompactCurrency(p.priceLakhs)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Center Swap Connector */}
                  <div className="flex items-center justify-center md:flex-col md:px-1">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-accent-text">
                      <ArrowLeftRight className="h-4 w-4" />
                    </div>
                    {cashCrores !== 0 && targetTeam && (
                      <span
                        className={`mt-1.5 ml-2 md:ml-0 font-mono text-[11px] font-semibold tabular-nums ${
                          cashCrores > 0 ? 'text-ink-soft' : 'text-accent-text'
                        }`}
                      >
                        {cashCrores > 0
                          ? `+${formatCompactCurrency(Math.round(cashCrores * 100))} →`
                          : `← +${formatCompactCurrency(Math.round(Math.abs(cashCrores) * 100))}`}
                      </span>
                    )}
                  </div>

                  {/* Right: Partner Request */}
                  <div className="flex flex-col rounded-2xl border border-line bg-canvas p-3.5">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-subtle">
                      <div className="flex items-center gap-2">
                        {targetTeam && <TeamCrest teamCode={targetTeam.teamCode} size="xs" />}
                        <span className="text-xs font-semibold text-ink">
                          You Get ({targetTeam?.teamCode})
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-muted tabular-nums">
                        OS {targetOsCount}/{targetTeam?.maxOverseas ?? 8}
                      </span>
                    </div>

                    {requestPlayer ? (
                      <div className="mt-3 flex items-center gap-3 rounded-xl border border-accent/35 bg-surface p-2.5">
                        <PlayerAvatar
                          playerId={requestPlayer.playerId}
                          name={requestPlayer.name}
                          role={requestPlayer.role}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-bold text-ink">
                            {requestPlayer.name}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                            <span className={`font-semibold ${ROLE_TEXT_COLOR[requestPlayer.role]}`}>
                              {requestPlayer.role}
                            </span>
                            {requestPlayer.overseas && <span>· OS</span>}
                            <span>· Rtg {requestPlayer.rating}</span>
                            <span className="font-mono text-ink-soft tabular-nums">
                              · {formatCompactCurrency(requestPlayer.priceLakhs)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-gold">
                          <Coins className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-ink">All-Cash Deal</div>
                          <div className="text-[11px] text-muted">
                            Sell {offerPlayer?.name ?? 'player'} for purse funds only
                          </div>
                        </div>
                      </div>
                    )}

                    {(targetTeam?.players.length ?? 0) > 5 && (
                      <div className="relative mt-2.5">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                        <input
                          type="text"
                          value={requestSearch}
                          onChange={(e) => setRequestSearch(e.target.value)}
                          placeholder={`Filter ${targetTeam?.teamCode ?? ''} squad...`}
                          className="h-9 w-full rounded-lg border border-line bg-surface pl-8 pr-3 text-xs text-ink placeholder-placeholder focus:border-accent focus:outline-none"
                        />
                      </div>
                    )}

                    <div className="mt-2.5 max-h-44 space-y-1 overflow-y-auto pr-1">
                      <button
                        type="button"
                        onClick={() => setRequestPlayerId('')}
                        className={`cursor-pointer flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors ${
                          requestPlayerId === ''
                            ? 'bg-accent-soft text-ink'
                            : 'text-ink-soft hover:bg-surface'
                        }`}
                      >
                        <span className="text-xs font-semibold">All-cash offer (no player)</span>
                        <span className="font-mono text-[11px] text-gold">Cash only</span>
                      </button>

                      {filteredTargetPlayers.length === 0 ? (
                        <p className="py-4 text-center text-xs text-muted">
                          {targetTeam && targetTeam.players.length === 0
                            ? `${targetTeam.teamCode} has no signed players yet.`
                            : 'No matching players.'}
                        </p>
                      ) : (
                        filteredTargetPlayers.map((p) => {
                          const active = p.playerId === requestPlayer?.playerId;
                          return (
                            <button
                              key={p.playerId}
                              type="button"
                              onClick={() => setRequestPlayerId(p.playerId)}
                              className={`cursor-pointer flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors ${
                                active
                                  ? 'bg-accent-soft text-ink'
                                  : 'text-ink-soft hover:bg-surface'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <PlayerAvatar
                                  playerId={p.playerId}
                                  name={p.name}
                                  role={p.role}
                                  size="xs"
                                />
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-semibold text-ink">
                                    {p.name}
                                  </div>
                                  <div className="text-[11px] text-muted">
                                    {p.role}
                                    {p.overseas ? ' · OS' : ''} · Rtg {p.rating}
                                  </div>
                                </div>
                              </div>
                              <span className="shrink-0 font-mono text-[11px] text-muted tabular-nums">
                                {formatCompactCurrency(p.priceLakhs)}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Step 3: Cash Adjustment Dock */}
              <div className="rounded-2xl border border-line bg-canvas p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="trade-cash-input" className="text-xs font-semibold text-ink">
                    3. Cash Adjustment (+Cr pay / −Cr ask)
                  </label>
                  {targetTeam && (
                    <span className="text-xs font-medium text-muted tabular-nums">
                      {cashCrores > 0 ? (
                        <>
                          You pay <strong className="text-ink">{targetTeam.teamCode}</strong>{' '}
                          <span className="font-mono text-ink">
                            {formatCompactCurrency(Math.round(cashCrores * 100))}
                          </span>
                        </>
                      ) : cashCrores < 0 ? (
                        <>
                          <strong className="text-ink">{targetTeam.teamCode}</strong> pays you{' '}
                          <span className="font-mono text-accent-text">
                            {formatCompactCurrency(Math.round(Math.abs(cashCrores) * 100))}
                          </span>
                        </>
                      ) : (
                        'Even swap — no cash added'
                      )}
                    </span>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <div className="relative w-32 shrink-0">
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
                      className="h-10 w-full rounded-xl border border-input-line bg-surface pl-3 pr-9 font-mono text-sm font-semibold tabular-nums text-ink focus:border-accent focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                      Cr
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {cashSteps.slice(0, 2).map((step) => (
                      <button
                        key={step.label}
                        type="button"
                        onClick={() => applyCashValue(clampToPurses(cashCrores + step.delta))}
                        className="cursor-pointer min-h-[40px] rounded-xl border border-line bg-surface px-3 py-1.5 font-mono text-xs font-semibold text-ink-soft hover:border-input-line hover:text-ink"
                      >
                        {step.label}
                      </button>
                    ))}
                    {cashCrores !== 0 && (
                      <button
                        type="button"
                        onClick={() => applyCashValue(0)}
                        className="cursor-pointer min-h-[40px] rounded-xl border border-line bg-surface px-3 py-1.5 font-mono text-xs font-semibold text-muted hover:border-input-line hover:text-ink"
                      >
                        0
                      </button>
                    )}
                    {cashSteps.slice(2).map((step) => (
                      <button
                        key={step.label}
                        type="button"
                        onClick={() => applyCashValue(clampToPurses(cashCrores + step.delta))}
                        className="cursor-pointer min-h-[40px] rounded-xl border border-line bg-surface px-3 py-1.5 font-mono text-xs font-semibold text-ink-soft hover:border-input-line hover:text-ink"
                      >
                        {step.label}
                      </button>
                    ))}
                  </div>

                  {evaluation && (
                    <button
                      type="button"
                      onClick={handleSuggestFairCash}
                      className="cursor-pointer ml-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-accent/45 bg-accent-soft px-3.5 py-1.5 text-xs font-semibold text-accent-text hover:bg-accent/20"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        Fair Cash ({suggestedCr > 0 ? '+' : ''}
                        {suggestedCr} Cr)
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Live Market Fairness & Rules Check */}
              {evaluation && (
                <div className="rounded-2xl border border-line bg-canvas p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-ink">
                      {evaluation.valid ? (
                        <CheckCircle2
                          className={`h-4 w-4 ${
                            evaluation.verdict === 'LIKELY_ACCEPT'
                              ? 'text-accent-text'
                              : evaluation.verdict === 'BORDERLINE'
                                ? 'text-gold'
                                : 'text-crimson'
                          }`}
                        />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-crimson" />
                      )}
                      <span>{fairnessLabel}</span>
                    </span>
                    <span className="font-mono text-xs text-muted tabular-nums">
                      Your package {formatCompactCurrency(evaluation.senderGivesLakhs)} vs Ask{' '}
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
                    <ul className="space-y-1 text-xs font-medium text-crimson-strong">
                      {evaluation.errors.map((err) => (
                        <li key={err}>{err}</li>
                      ))}
                    </ul>
                  ) : (
                    <ul className="space-y-0.5 text-xs text-muted">
                      {evaluation.reasons.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={Boolean(evaluation && !evaluation.valid)}
                className="cursor-pointer min-h-[48px] w-full rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-subtle disabled:text-muted"
              >
                {targetTeam
                  ? `Send Trade Proposal to ${targetTeam.teamCode}`
                  : 'Send Trade Proposal'}
              </button>
            </form>
          )}
          </div>

          {/* Live Trade Negotiation Thread */}
          <aside
            className={`lg:col-span-5 ${
              activeTab === 'chat' ? 'block' : 'hidden lg:block'
            }`}
          >
            {(() => {
              const allTradeMsgs = room.tradeChat ?? [];
              const threadMsgs = targetTeam
                ? allTradeMsgs.filter(
                    (m) =>
                      (m.teamCode === myTeam.teamCode && m.targetTeamCode === targetTeam.teamCode) ||
                      (m.teamCode === targetTeam.teamCode && m.targetTeamCode === myTeam.teamCode)
                  )
                : [];
              const otherActiveTeams = Array.from(
                new Set(
                  allTradeMsgs
                    .filter(
                      (m) =>
                        (m.teamCode === myTeam.teamCode || m.targetTeamCode === myTeam.teamCode) &&
                        m.teamCode !== targetTeam?.teamCode &&
                        m.targetTeamCode !== targetTeam?.teamCode
                    )
                    .map((m) =>
                      m.teamCode === myTeam.teamCode ? m.targetTeamCode : m.teamCode
                    )
                    .filter((c): c is TeamCode => Boolean(c))
                )
              );

              return (
                <div className="flex h-full flex-col rounded-2xl border border-line bg-canvas p-4">
                  <div className="flex items-center justify-between gap-2 border-b border-subtle pb-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <MessageSquare className="h-4 w-4 shrink-0 text-accent-text" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-ink">
                          {targetTeam
                            ? `Negotiating with ${targetTeam.teamCode}`
                            : 'Negotiation Desk'}
                        </div>
                        <div className="truncate text-[11px] text-muted">
                          {targetTeam?.isAI
                            ? 'AI franchise · auto-evaluates proposals'
                            : targetTeam
                              ? `${targetTeam.managerName} · live private thread`
                              : 'Select a partner'}
                        </div>
                      </div>
                    </div>
                    {targetTeam && <TeamCrest teamCode={targetTeam.teamCode} size="xs" />}
                  </div>

                  {otherActiveTeams.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="text-muted">Other threads:</span>
                      {otherActiveTeams.map((code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setTargetCode(code)}
                          className="cursor-pointer rounded-md border border-line bg-surface px-2 py-0.5 font-mono font-semibold text-accent-text hover:border-accent"
                        >
                          {code}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 max-h-[300px] min-h-[180px] flex-1 space-y-2.5 overflow-y-auto pr-1 text-xs">
                    {targetTeam?.isAI ? (
                      <div className="rounded-xl border border-subtle bg-surface p-3 text-muted leading-relaxed">
                        <strong className="text-ink">{targetTeam.managerName}</strong> is controlled by franchise AI and scores offers strictly on live market value &amp; roster needs. Pick any human franchise on the left to negotiate directly in real time.
                      </div>
                    ) : threadMsgs.length === 0 ? (
                      <div className="rounded-xl border border-subtle bg-surface p-3 text-muted">
                        No messages with {targetTeam?.teamCode ?? 'this partner'} yet. Float a player ask, counter-offer, or cash split before submitting.
                      </div>
                    ) : (
                      threadMsgs.map((m) => {
                        const isMine = m.teamCode === myTeam.teamCode;
                        return (
                          <div
                            key={m.id}
                            className={`rounded-xl px-3 py-2 ${
                              isMine
                                ? 'ml-6 border border-accent/30 bg-accent-soft text-ink'
                                : 'mr-6 border border-line bg-surface text-ink'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[10px] text-muted">
                              <span className="font-semibold text-accent-text">
                                {m.teamCode} · {m.senderName}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs leading-relaxed text-ink">
                              {m.text}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {targetTeam && !targetTeam.isAI && onSendTradeChat && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = tradeChatText.trim();
                        if (!trimmed) return;
                        onSendTradeChat(trimmed, targetTeam.teamCode);
                        setTradeChatText('');
                      }}
                      className="mt-3 flex items-center gap-2 border-t border-subtle pt-3"
                    >
                      <input
                        type="text"
                        maxLength={200}
                        value={tradeChatText}
                        onChange={(e) => setTradeChatText(e.target.value)}
                        placeholder={`Message ${targetTeam.teamCode}...`}
                        className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-input-line bg-surface px-3 py-2 text-base sm:text-xs text-ink placeholder-placeholder focus:border-accent focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!tradeChatText.trim()}
                        aria-label="Send trade message"
                        className="cursor-pointer flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-ink transition-opacity hover:bg-accent-hover disabled:opacity-40"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </form>
                  )}
                </div>
              );
            })()}
          </aside>
          </div>
        </div>
      </div>
    </div>
  );
};
