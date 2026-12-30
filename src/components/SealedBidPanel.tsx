import React, { useMemo, useState } from 'react';
import { Lock, MailOpen, Check, Clock, Trophy } from 'lucide-react';
import { FRANCHISE_MAP } from '../data/teams.ts';
import {
  ROLE_LABELS,
  formatCompactCurrency,
  formatLakhsToCrores,
  type RoomState,
  type TeamSlotState,
} from '../shared/types.ts';
import { evaluateLiveBidValue } from '../shared/tradeValuation.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { TeamCrest } from './TeamCrest.tsx';

interface SealedBidPanelProps {
  room: RoomState;
  myTeam: TeamSlotState | null;
  onSubmitSealedBid: (amountLakhs: number) => void;
  compact?: boolean;
}

export const SealedBidPanel: React.FC<SealedBidPanelProps> = ({
  room,
  myTeam,
  onSubmitSealedBid,
  compact = false,
}) => {
  const sb = room.sealedBid;
  const baseLakhs = sb?.player.basePriceLakhs ?? 50;

  const valueInfo = useMemo(() => {
    if (!sb) return null;
    return evaluateLiveBidValue(sb.player, baseLakhs, room.teams, room.soldHistory);
  }, [sb, baseLakhs, room.teams, room.soldHistory]);

  const slotsLeftAfter = myTeam ? Math.max(0, myTeam.minSquad - myTeam.players.length - 1) : 0;
  const maxSafeLakhs = myTeam ? Math.max(0, myTeam.purseLakhs - slotsLeftAfter * 30) : 0;

  const initialBidLakhs = useMemo(() => {
    const suggested = valueInfo?.fairLakhs ?? baseLakhs;
    if (!myTeam || maxSafeLakhs < baseLakhs) return baseLakhs;
    return Math.min(maxSafeLakhs, Math.max(baseLakhs, suggested));
  }, [valueInfo, baseLakhs, myTeam, maxSafeLakhs]);

  const [bidLakhs, setBidLakhs] = useState<number>(initialBidLakhs);
  const [bidInput, setBidInput] = useState<string>(() =>
    Number((initialBidLakhs / 100).toFixed(2)).toString()
  );

  const selectPresetBid = (amountLakhs: number) => {
    setBidLakhs(amountLakhs);
    setBidInput(Number((amountLakhs / 100).toFixed(2)).toString());
  };

  const adjustBid = (deltaCr: number) => {
    const currentCr = bidLakhs > 0 ? bidLakhs / 100 : baseLakhs / 100;
    const nextCr = Math.max(
      baseLakhs / 100,
      Math.min(maxSafeLakhs / 100, Number((currentCr + deltaCr).toFixed(2)))
    );
    const nextLakhs = Math.round(nextCr * 100);
    setBidLakhs(nextLakhs);
    setBidInput(Number(nextCr.toFixed(2)).toString());
  };

  if (!sb) return null;

  const alreadySubmitted = myTeam ? sb.submittedTeams.includes(myTeam.teamCode) : false;
  const overseasBlocked =
    myTeam &&
    sb.player.overseas &&
    myTeam.players.filter((p) => p.overseas).length >= myTeam.maxOverseas;
  const squadFull = myTeam && myTeam.players.length >= myTeam.maxSquad;
  const canSubmit = Boolean(
    myTeam &&
      !alreadySubmitted &&
      !sb.revealed &&
      !overseasBlocked &&
      !squadFull &&
      bidLakhs >= baseLakhs &&
      bidLakhs <= maxSafeLakhs
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmitSealedBid(bidLakhs);
  };

  return (
    <section
      className={`overflow-hidden rounded-2xl border border-gold/45 bg-stage text-white shadow-[0_18px_48px_rgba(0,0,0,0.5)] ${
        compact ? 'p-4' : 'p-6 sm:p-8'
      }`}
      style={{
        background:
          'radial-gradient(ellipse 80% 70% at 15% 0%, rgba(255, 214, 0, 0.14) 0%, transparent 60%), linear-gradient(180deg, #0d1424 0%, #070b14 100%)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-gold">
          {sb.revealed ? <MailOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
          <span>{sb.revealed ? 'Envelopes Opened' : 'Secret Sealed-Bid Round'}</span>
        </div>
        {!sb.revealed && (
          <div className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-white">
            <Clock className="h-3.5 w-3.5 text-gold" />
            <span className={sb.remainingSec <= 5 ? 'text-crimson-strong' : 'text-gold'}>
              {sb.remainingSec}s
            </span>
          </div>
        )}
      </div>

      {/* Player Spotlight */}
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <PlayerAvatar
            playerId={sb.player.id}
            name={sb.player.name}
            role={sb.player.role}
            size={compact ? 'md' : 'lg'}
            className="border-white/15"
          />
          <div className="min-w-0">
            <h2 className={`font-display truncate font-bold text-white ${compact ? 'text-2xl' : 'text-4xl'}`}>
              {sb.player.name}
            </h2>
            <p className="text-xs text-stage-muted">
              {ROLE_LABELS[sb.player.role]} · {sb.player.country} · Rating{' '}
              <strong className="font-mono text-gold">{sb.player.rating}</strong> · Base{' '}
              <strong className="font-mono text-white">{formatLakhsToCrores(baseLakhs)}</strong>
            </p>
            {valueInfo && (
              <p className="mt-1 font-mono text-[11px] text-accent-text">
                Estimated fair value: {formatLakhsToCrores(valueInfo.estimatedMinLakhs)} –{' '}
                {formatLakhsToCrores(valueInfo.estimatedMaxLakhs)}
              </p>
            )}
          </div>
        </div>

        <div className="shrink-0 text-left sm:text-right">
          <div className="text-[11px] text-stage-muted">Envelopes locked</div>
          <div className="font-mono text-lg font-bold text-white tabular-nums">
            {sb.submittedTeams.length} / {room.teams.length}
          </div>
        </div>
      </div>

      {/* Hidden Bid Form */}
      {!sb.revealed && (
        <div className="mt-5">
          {!myTeam ? (
            <div className="rounded-xl bg-white/[0.06] p-4 text-center text-xs text-stage-muted">
              Spectating — waiting for envelopes to open.
            </div>
          ) : alreadySubmitted ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-accent/35 bg-accent-soft p-4 text-sm font-semibold text-accent-text">
              <Check className="h-4 w-4" />
              <span>Your secret bid is locked in. Waiting for reveal...</span>
            </div>
          ) : overseasBlocked || squadFull ? (
            <div className="rounded-xl border border-crimson/35 bg-crimson-soft p-4 text-center text-xs font-medium text-crimson-strong">
              {squadFull
                ? 'Your squad is full and cannot bid on this player.'
                : `Overseas limit reached (${myTeam.maxOverseas}).`}
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-3 rounded-xl bg-white/[0.06] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label htmlFor="sealed-bid-amount" className="font-semibold text-white">
                  Enter your one-shot secret bid
                </label>
                <span className="font-mono text-stage-muted">
                  Max safe: {formatCompactCurrency(maxSafeLakhs)}
                </span>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="flex flex-1 items-center gap-2">
                  <input
                    id="sealed-bid-amount"
                    type="number"
                    min={baseLakhs / 100}
                    max={Math.max(baseLakhs / 100, maxSafeLakhs / 100)}
                    step="any"
                    inputMode="decimal"
                    value={bidInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setBidInput(raw);
                      if (raw.trim() === '') {
                        setBidLakhs(0);
                        return;
                      }
                      const cr = Number(raw);
                      if (Number.isFinite(cr)) {
                        setBidLakhs(Math.max(0, Math.round(cr * 100)));
                      }
                    }}
                    className="font-mono min-h-[46px] w-full rounded-lg border border-white/20 bg-black/40 px-3.5 text-base font-bold text-white focus:border-gold focus:outline-none"
                  />
                  <span className="shrink-0 font-mono text-sm font-semibold text-stage-muted">Cr</span>
                </div>

                {/* Quick Step Buttons */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => adjustBid(-0.25)}
                    className="cursor-pointer min-h-[46px] px-2.5 rounded-lg border border-white/15 bg-white/5 font-mono text-xs font-semibold text-slate-300 hover:bg-white/10 active:scale-95 transition-all"
                    title="Decrease by 0.25 Cr"
                  >
                    -0.25
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustBid(0.25)}
                    className="cursor-pointer min-h-[46px] px-2.5 rounded-lg border border-white/15 bg-white/5 font-mono text-xs font-semibold text-slate-300 hover:bg-white/10 active:scale-95 transition-all"
                    title="Increase by 0.25 Cr"
                  >
                    +0.25
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustBid(0.5)}
                    className="cursor-pointer min-h-[46px] px-2.5 rounded-lg border border-white/15 bg-white/5 font-mono text-xs font-semibold text-slate-300 hover:bg-white/10 active:scale-95 transition-all"
                    title="Increase by 0.50 Cr"
                  >
                    +0.5
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustBid(1.0)}
                    className="cursor-pointer min-h-[46px] px-2.5 rounded-lg border border-white/15 bg-white/5 font-mono text-xs font-semibold text-slate-300 hover:bg-white/10 active:scale-95 transition-all"
                    title="Increase by 1.00 Cr"
                  >
                    +1.0
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="cursor-pointer inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gold px-5 text-sm font-bold text-[#050811] transition-colors hover:bg-gold-strong disabled:opacity-40"
                >
                  <Lock className="h-4 w-4" />
                  <span>
                    {bidLakhs >= baseLakhs && bidLakhs <= maxSafeLakhs
                      ? `Seal ${formatLakhsToCrores(bidLakhs)}`
                      : bidLakhs > maxSafeLakhs
                        ? 'Over max purse'
                        : `Min ${formatLakhsToCrores(baseLakhs)}`}
                  </span>
                </button>
              </div>

              {/* Inline warning for invalid ranges without browser popups */}
              {bidInput.trim() !== '' && bidLakhs > 0 && bidLakhs < baseLakhs && (
                <p className="text-[11px] font-medium text-amber-300">
                  Minimum bid must be at least {formatLakhsToCrores(baseLakhs)} (player base price).
                </p>
              )}
              {bidInput.trim() !== '' && bidLakhs > maxSafeLakhs && (
                <p className="text-[11px] font-medium text-crimson-strong">
                  Bid exceeds your maximum safe purse limit ({formatCompactCurrency(maxSafeLakhs)}) to protect remaining squad spots.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-stage-muted mr-1">Presets:</span>
                {[baseLakhs, valueInfo?.estimatedMinLakhs ?? baseLakhs, valueInfo?.fairLakhs ?? baseLakhs, valueInfo?.estimatedMaxLakhs ?? baseLakhs]
                  .filter((v, idx, arr) => v >= baseLakhs && v <= maxSafeLakhs && arr.indexOf(v) === idx)
                  .map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => selectPresetBid(preset)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                        bidLakhs === preset
                          ? 'border-gold bg-gold/20 text-gold'
                          : 'border-white/15 bg-white/5 text-stage-muted hover:text-white'
                      }`}
                    >
                      {formatLakhsToCrores(preset)}
                    </button>
                  ))}
              </div>
            </form>
          )}

          {/* Teams Checklist (Zero Peek!) */}
          <div className="mt-4 flex flex-wrap gap-2">
            {room.teams.map((t) => {
              const locked = sb.submittedTeams.includes(t.teamCode);
              return (
                <div
                  key={t.teamCode}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                    locked
                      ? 'border-gold/45 bg-gold/15 text-gold'
                      : 'border-white/10 bg-white/5 text-stage-muted'
                  }`}
                >
                  <TeamCrest teamCode={t.teamCode} size="xs" className="!h-4 !w-4 !rounded" />
                  <span>{t.teamCode}</span>
                  {locked && <Check className="h-3 w-3" />}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Revealed Leaderboard */}
      {sb.revealed && (
        <div className="mt-5 space-y-2.5">
          {sb.winnerTeam && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/45 bg-gold/15 p-4">
              <div className="flex items-center gap-3">
                <Trophy className="h-5 w-5 text-gold" />
                <div>
                  <div className="text-[11px] font-semibold text-gold">Highest Envelope</div>
                  <div className="font-display text-2xl font-bold text-white">
                    {FRANCHISE_MAP[sb.winnerTeam].name}
                  </div>
                </div>
              </div>
              <div className="font-display text-3xl font-bold tabular-nums text-gold">
                {formatLakhsToCrores(sb.winningAmountLakhs)}
              </div>
            </div>
          )}

          {sb.bids.length === 0 ? (
            <div className="rounded-xl bg-white/5 p-4 text-center text-sm text-stage-muted">
              No secret bids submitted — player goes unsold.
            </div>
          ) : (
            <div className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-black/30">
              {sb.bids.slice(0, 6).map((b, idx) => (
                <div key={`${b.teamCode}-${idx}`} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <div className="flex items-center gap-2.5">
                    <span className={`font-mono text-xs font-bold ${idx === 0 ? 'text-gold' : 'text-stage-muted'}`}>
                      #{idx + 1}
                    </span>
                    <TeamCrest teamCode={b.teamCode} size="xs" />
                    <span className="font-semibold text-white">{b.teamCode}</span>
                    <span className="text-xs text-stage-muted">{b.managerName}</span>
                  </div>
                  <span className={`font-mono font-bold tabular-nums ${idx === 0 ? 'text-gold' : 'text-white'}`}>
                    {formatLakhsToCrores(b.amountLakhs)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
