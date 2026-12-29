import React, { useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronLeft,
  Flame,
  Gavel,
  ListOrdered,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Play,
  Radio,
  Send,
  Shield,
  SkipForward,
  Smile,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { FRANCHISE_MAP } from '../data/teams.ts';
import {
  ROLE_LABELS,
  SET_LABELS,
  formatLakhsToCrores,
  type AuctionReaction,
  type AuctionSetId,
  type RoomState,
  type TeamCode,
  type TeamSlotState,
} from '../shared/types.ts';
import { isSpeechSupported, speakVoicePreview } from '../utils/auctioneerVoice.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { TeamCrest } from './TeamCrest.tsx';
import { useLiftToBid } from '../hooks/useLiftToBid.ts';

const SET_CODES: Record<AuctionSetId, string> = {
  MARQUEE: 'M1',
  BATTERS: 'B1',
  ALL_ROUNDERS: 'AR',
  WICKETKEEPERS: 'WK',
  FAST_BOWLERS: 'FB',
  SPINNERS: 'SP',
  UNCAPPED: 'UC',
  ACCELERATED: 'AC',
};

const QUICK_REACTIONS = [
  { emoji: '🔥', label: 'Fire' },
  { emoji: '👏', label: 'Cheer' },
  { emoji: '😲', label: 'Whoa' },
  { emoji: '🔨', label: 'Hammer' },
  { emoji: '💎', label: 'Steal' },
];

interface MobileAuctionLayoutProps {
  room: RoomState;
  sessionId: string;
  connected: boolean;
  isHost: boolean;
  myTeam: TeamSlotState | null;
  reactions: AuctionReaction[];
  bidPulseKey: number;
  currentLotBidsCount: number;
  myBidEligibility: { canBid: boolean; reason: string };
  nextBidLakhs: number;
  awards: {
    mostExpensive: { playerId: string; name: string; priceLakhs: number } | null;
    steal: { playerId: string; name: string; priceLakhs: number } | null;
  };
  incomingTradesCount: number;
  chatText: string;
  setChatText: (val: string) => void;
  onChatSubmit: (e: React.FormEvent) => void;
  onSendReaction: (emoji: string, label: string) => void;
  onBid: (customAmountLakhs?: number) => void;
  onRtmDecision: (useRtm: boolean) => void;
  onPause: () => void;
  onResume: () => void;
  onSkip: () => void;
  onLeaveRoom: () => void;
  onOpenQueue: () => void;
  onOpenTrade: () => void;
  onInspectTeam: (teamCode: TeamCode) => void;
  muted: boolean;
  ambienceOn: boolean;
  voiceOn: boolean;
  voiceMenuOpen: boolean;
  setVoiceMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  voices: SpeechSynthesisVoice[];
  selectedVoiceURI: string;
  onToggleMute: () => void;
  onToggleAmbience: () => void;
  onToggleVoice: () => void;
  onSelectVoice: (uri: string) => void;
  mobileVoiceMenuRef: React.RefObject<HTMLDivElement | null>;
}

export const MobileAuctionLayout: React.FC<MobileAuctionLayoutProps> = ({
  room,
  sessionId,
  connected,
  isHost,
  myTeam,
  reactions,
  bidPulseKey,
  currentLotBidsCount,
  myBidEligibility,
  nextBidLakhs,
  awards,
  incomingTradesCount,
  chatText,
  setChatText,
  onChatSubmit,
  onSendReaction,
  onBid,
  onRtmDecision,
  onPause,
  onResume,
  onSkip,
  onLeaveRoom,
  onOpenQueue,
  onOpenTrade,
  onInspectTeam,
  muted,
  ambienceOn,
  voiceOn,
  voiceMenuOpen,
  setVoiceMenuOpen,
  voices,
  selectedVoiceURI,
  onToggleMute,
  onToggleAmbience,
  onToggleVoice,
  onSelectVoice,
  mobileVoiceMenuRef,
}) => {
  const [mobileTab, setMobileTab] = useState<'feed' | 'chat' | 'squads' | 'mysquad'>('feed');
  const [reactOpen, setReactOpen] = useState(false);
  const tabsRef = useRef<HTMLDivElement | null>(null);

  const currentPlayer = room.currentPlayer;
  const hasBid = room.currentBidderTeam !== null;
  const userHoldsBid =
    myTeam !== null &&
    room.currentBidderTeam === myTeam.teamCode &&
    (room.phase === 'LIVE' || room.phase === 'PAUSED');

  const liftToBid = useLiftToBid({
    canBid: myBidEligibility.canBid && !userHoldsBid,
    onBid: () => onBid(),
  });

  const setId: AuctionSetId = room.acceleratedStarted
    ? 'ACCELERATED'
    : currentPlayer?.setId ?? 'MARQUEE';
  const setCode = SET_CODES[setId];
  const currentSetLabel = SET_LABELS[setId];
  const lotNum = Math.min(room.currentPlayerIndex + 1, room.totalPoolSize);

  const timerMax = Math.max(1, room.settings.timerSeconds);
  const timerRatio =
    room.phase === 'LIVE' ? Math.max(0, Math.min(1, room.timerRemainingSec / timerMax)) : 0;
  const timerUrgent = room.phase === 'LIVE' && room.timerRemainingSec <= 2;
  const timerWarn = room.phase === 'LIVE' && room.timerRemainingSec <= 4 && !timerUrgent;

  const ringRadius = 20;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - timerRatio);
  const ringColor = timerUrgent ? '#C92A2A' : timerWarn ? '#B07D12' : '#0B6B4F';

  const baseLakhs = currentPlayer?.basePriceLakhs ?? 0;
  const diffLakhs = hasBid ? room.currentBidLakhs - baseLakhs : 0;
  const pctGain = hasBid && baseLakhs > 0 ? Math.round((diffLakhs / baseLakhs) * 100) : 0;

  const statusMeta =
    room.phase === 'PAUSED'
      ? { label: 'Paused', text: 'text-stage-muted' }
      : room.phase === 'RTM_DECISION'
        ? { label: 'RTM decision', text: 'text-stage-gold' }
        : room.phase === 'SOLD'
          ? { label: 'Sold', text: 'text-stage-highlight' }
          : room.phase === 'UNSOLD'
            ? { label: 'Unsold', text: 'text-[#FF8A8A]' }
            : room.timerRemainingSec <= 1
              ? { label: 'Going twice...', text: 'text-[#FF8A8A]' }
              : room.timerRemainingSec <= 3
                ? { label: 'Going once...', text: 'text-stage-gold' }
                : { label: 'Bidding open', text: 'text-stage-highlight' };

  const scrollToSquadsTab = () => {
    setMobileTab('squads');
    setTimeout(() => {
      tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const myPursePct =
    myTeam && myTeam.initialPurseLakhs > 0
      ? Math.max(0, Math.min(100, Math.round((myTeam.purseLakhs / myTeam.initialPurseLakhs) * 100)))
      : 0;
  const myOverseas = myTeam ? myTeam.players.filter((p) => p.overseas).length : 0;

  return (
    <div className="md:hidden pb-[calc(12.5rem+env(safe-area-inset-bottom,0px))]">
      {/* Full-Screen Flash Glow Overlay on Lift-to-Bid */}
      {liftToBid.flashActive && (
        <div
          aria-hidden="true"
          className="animate-paddle-flash pointer-events-none fixed inset-0 z-50 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.95)_0%,rgba(253,224,71,0.75)_45%,rgba(11,107,79,0.35)_100%)]"
        />
      )}

      {/* Slim Mobile Room Header */}
      <header className="sticky top-14 z-20 flex items-center justify-between gap-2 border-b border-line bg-canvas/95 px-3 py-2 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="Exit auction room"
            className="cursor-pointer flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink active:scale-95"
          >
            <ChevronLeft className="h-4.5 w-4.5" />
          </button>

          <span className="inline-flex h-7 shrink-0 items-center justify-center rounded-md bg-subtle px-2 font-mono text-[11px] font-bold text-accent-text">
            {setCode}
          </span>

          <div className="min-w-0">
            <div className="truncate text-[13px] font-bold leading-tight text-ink">
              {currentSetLabel}
            </div>
            <div className="truncate font-mono text-[10px] text-muted">
              {room.settings.format} · Lot {lotNum}/{room.totalPoolSize}
              {!connected && ' · Reconnecting...'}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isSpeechSupported() && (
            <div ref={mobileVoiceMenuRef} className="relative flex items-center">
              <button
                type="button"
                onClick={onToggleVoice}
                aria-label={voiceOn ? 'Mute auctioneer voiceover' : 'Enable auctioneer voiceover'}
                className={`cursor-pointer flex h-9 items-center justify-center rounded-l-lg border px-2 transition-colors ${
                  voiceOn
                    ? 'border-accent/50 bg-accent text-accent-ink'
                    : 'border-line bg-surface text-muted'
                }`}
              >
                {voiceOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setVoiceMenuOpen((o) => !o)}
                aria-label="Choose female auctioneer voice"
                className="cursor-pointer flex h-9 items-center justify-center rounded-r-lg border border-l-0 border-line bg-surface px-1.5 text-[10px] text-muted"
              >
                ▾
              </button>

              {voiceMenuOpen && (
                <div className="absolute right-0 top-11 z-40 w-64 rounded-xl border border-line bg-surface p-3 shadow-xl">
                  <div className="flex items-center justify-between border-b border-subtle pb-2">
                    <span className="text-xs font-semibold text-ink">Auctioneer Voice</span>
                    <button
                      type="button"
                      onClick={speakVoicePreview}
                      className="cursor-pointer text-[11px] font-semibold text-accent-text"
                    >
                      Test voice
                    </button>
                  </div>
                  {voices.length === 0 ? (
                    <p className="mt-2.5 text-xs text-muted">
                      Using default female-tuned browser voice.
                    </p>
                  ) : (
                    <div className="mt-2 max-h-48 space-y-1 overflow-y-auto">
                      {voices.slice(0, 12).map((v) => {
                        const active =
                          selectedVoiceURI === v.voiceURI ||
                          (!selectedVoiceURI && voices[0]?.voiceURI === v.voiceURI);
                        return (
                          <button
                            key={v.voiceURI}
                            type="button"
                            onClick={() => onSelectVoice(v.voiceURI)}
                            className={`cursor-pointer flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs ${
                              active
                                ? 'bg-accent/10 font-semibold text-accent-text'
                                : 'text-ink hover:bg-canvas'
                            }`}
                          >
                            <span className="truncate">{v.name}</span>
                            <span className="shrink-0 font-mono text-[10px] opacity-70">
                              {v.lang}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onToggleAmbience}
            aria-label={ambienceOn ? 'Turn off stadium ambience' : 'Turn on stadium ambience'}
            className={`cursor-pointer flex h-9 w-9 items-center justify-center rounded-lg border ${
              ambienceOn
                ? 'border-accent/50 bg-accent text-accent-ink'
                : 'border-line bg-surface text-muted'
            }`}
          >
            <Radio className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            className="cursor-pointer flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {isHost && (
            <button
              type="button"
              onClick={room.phase === 'PAUSED' ? onResume : onPause}
              disabled={room.phase !== 'LIVE' && room.phase !== 'PAUSED'}
              aria-label={room.phase === 'PAUSED' ? 'Resume auction' : 'Pause auction'}
              className={`cursor-pointer flex h-9 w-9 items-center justify-center rounded-lg border disabled:opacity-40 ${
                room.phase === 'PAUSED'
                  ? 'border-accent bg-accent text-accent-ink'
                  : 'border-line bg-surface text-ink'
              }`}
            >
              {room.phase === 'PAUSED' ? (
                <Play className="h-4 w-4" />
              ) : (
                <Pause className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      </header>

      {/* Horizontal Franchise Purse Strip */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-3 py-2.5">
        {room.teams.map((team) => {
          const isMine = team.sessionId === sessionId;
          const isLeading = room.currentBidderTeam === team.teamCode;
          return (
            <button
              key={team.teamCode}
              type="button"
              onClick={() => onInspectTeam(team.teamCode)}
              className={`cursor-pointer flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 transition-colors active:scale-[0.98] ${
                isLeading
                  ? 'border-gold bg-gold-soft'
                  : isMine
                    ? 'border-accent bg-accent-soft'
                    : 'border-line bg-surface'
              }`}
            >
              <TeamCrest teamCode={team.teamCode} size="xs" className="!h-6 !w-6 !rounded-md" />
              <span className="text-[11px] font-bold text-ink">{team.teamCode}</span>
              <span className="font-mono text-[11px] font-semibold tabular-nums text-muted">
                {formatLakhsToCrores(team.purseLakhs)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Content Stack */}
      <div className="space-y-3 px-3">
        {/* Active Player Spotlight — Dark Forest Broadcast Anchor */}
        <section className="relative overflow-hidden rounded-2xl bg-stage text-white shadow-[0_8px_28px_rgba(14,31,26,0.18)]">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2">
            <span className="font-mono text-[11px] font-medium text-stage-muted">
              Lot {lotNum} of {room.totalPoolSize} · {setCode}
            </span>
            <span className={`text-[11px] font-semibold ${statusMeta.text}`}>
              {statusMeta.label}
            </span>
          </div>

          <div className="p-3.5">
            {reactions.length > 0 && (
              <div className="pointer-events-none mb-2 flex flex-wrap gap-1.5">
                {reactions.slice(-3).map((r) => (
                  <span
                    key={r.id}
                    className="inline-flex items-center gap-1 rounded-md bg-white/12 px-2 py-0.5 text-[11px] text-white"
                  >
                    <span>{r.emoji}</span>
                    <span className="font-medium text-stage-muted">{r.teamCode ?? r.senderName}</span>
                  </span>
                ))}
              </div>
            )}

            {room.phase === 'LIVE' && room.bidWar?.active && (
              <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-gold/25 px-3 py-1.5 text-[11px] font-semibold text-stage-gold">
                <div className="flex items-center gap-1.5">
                  <Flame className="h-3.5 w-3.5" />
                  <span>
                    Bidding war · {room.bidWar.teams[0]} vs {room.bidWar.teams[1]}
                  </span>
                </div>
                <span className="font-mono tabular-nums">{room.bidWar.exchangeCount} bids</span>
              </div>
            )}

            {currentPlayer ? (
              <>
                <div className="flex items-start gap-3.5">
                  <PlayerAvatar
                    playerId={currentPlayer.id}
                    name={currentPlayer.name}
                    role={currentPlayer.role}
                    size="xl"
                    className="!h-[118px] !w-[96px] !rounded-xl border-white/15"
                  />

                  <div className="min-w-0 flex-1">
                    <h1 className="font-display truncate text-[26px] font-bold leading-tight tracking-wide text-white">
                      {currentPlayer.name}
                    </h1>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-stage-muted">
                      <span>{ROLE_LABELS[currentPlayer.role]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-white">{currentPlayer.country}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-stage-gold">
                        ★ {currentPlayer.rating}
                      </span>
                    </div>

                    <div className="mt-2.5 text-[11px] font-medium text-stage-muted">
                      {hasBid ? 'Current bid' : 'Base price'}
                    </div>
                    <div
                      key={bidPulseKey}
                      className="animate-bid-pulse font-display text-[38px] font-bold leading-none tabular-nums text-white"
                    >
                      {formatLakhsToCrores(room.currentBidLakhs)}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      {hasBid && diffLakhs > 0 ? (
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-stage-highlight">
                          <TrendingUp className="h-3 w-3" />+{formatLakhsToCrores(diffLakhs)} ({pctGain}%)
                        </span>
                      ) : (
                        <span className="text-[#9FB0A8]">At base</span>
                      )}
                      <span className="text-white/30">·</span>
                      <span className="font-mono text-stage-muted">
                        {currentLotBidsCount} {currentLotBidsCount === 1 ? 'bid' : 'bids'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Now Bidding Franchise Strip */}
                <div
                  className={`mt-3 flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 ${
                    userHoldsBid
                      ? 'bg-accent ring-1 ring-stage-highlight/50'
                      : 'bg-white/[0.08]'
                  }`}
                >
                  {room.currentBidderTeam ? (
                    <>
                      <div className="flex min-w-0 items-center gap-2.5">
                        <TeamCrest
                          teamCode={room.currentBidderTeam}
                          size="xs"
                          className="!h-8 !w-8 !rounded-lg"
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] font-medium text-stage-muted">
                            Leading bid
                          </div>
                          <div className="truncate text-[14px] font-bold text-white">
                            {FRANCHISE_MAP[room.currentBidderTeam].name}
                          </div>
                        </div>
                      </div>
                      {userHoldsBid && (
                        <span className="shrink-0 font-mono text-[11px] font-bold text-white">
                          You lead
                        </span>
                      )}
                    </>
                  ) : (
                    <div className="flex w-full items-center justify-between text-xs">
                      <span className="font-semibold text-stage-highlight">Opening bid</span>
                      <span className="text-stage-muted">No paddles yet</span>
                    </div>
                  )}
                </div>

                {/* 4-Column Stats Row */}
                <div className="mt-3 grid grid-cols-4 gap-2 border-t border-white/10 pt-3 text-center">
                  <div>
                    <div className="font-mono text-[15px] font-bold tabular-nums text-white">
                      {currentPlayer.stats.matches}
                    </div>
                    <div className="text-[10px] text-stage-muted">Mat</div>
                  </div>
                  <div>
                    <div className="font-mono text-[15px] font-bold tabular-nums text-white">
                      {currentPlayer.role === 'BOWL'
                        ? currentPlayer.stats.wickets
                        : currentPlayer.stats.runs.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-stage-muted">
                      {currentPlayer.role === 'BOWL' ? 'Wkts' : 'Runs'}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[15px] font-bold tabular-nums text-white">
                      {currentPlayer.role === 'BOWL'
                        ? currentPlayer.stats.economy.toFixed(1)
                        : currentPlayer.stats.strikeRate.toFixed(1)}
                    </div>
                    <div className="text-[10px] text-stage-muted">
                      {currentPlayer.role === 'BOWL' ? 'Econ' : 'SR'}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[15px] font-bold tabular-nums text-white">
                      {currentPlayer.age}
                    </div>
                    <div className="text-[10px] text-stage-muted">Age</div>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-10 text-center text-sm text-stage-muted">Preparing next lot...</div>
            )}
          </div>
        </section>

        {/* RTM Decision Card */}
        {room.phase === 'RTM_DECISION' && room.pendingRtm && (
          <section className="rounded-2xl border border-gold/40 bg-gold-soft p-4">
            <div className="text-xs font-semibold text-gold-strong">
              Right to Match · {room.pendingRtm.remainingSec}s left
            </div>
            <div className="font-display mt-1 text-xl font-bold text-ink">
              {FRANCHISE_MAP[room.pendingRtm.rtmTeam].name} can match{' '}
              {formatLakhsToCrores(room.pendingRtm.amountLakhs)}
            </div>
            <div className="mt-0.5 text-xs text-muted">
              For {room.pendingRtm.player.name} (held by {room.pendingRtm.winningTeam})
            </div>

            {myTeam?.teamCode === room.pendingRtm.rtmTeam ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onRtmDecision(true)}
                  className="cursor-pointer min-h-[44px] rounded-xl bg-gold text-sm font-semibold text-white"
                >
                  Use RTM
                </button>
                <button
                  type="button"
                  onClick={() => onRtmDecision(false)}
                  className="cursor-pointer min-h-[44px] rounded-xl bg-surface border border-input-line text-sm font-semibold text-ink"
                >
                  Pass
                </button>
              </div>
            ) : (
              <div className="mt-2 text-xs font-medium text-gold-strong">
                Waiting on {room.pendingRtm.rtmTeam}...
              </div>
            )}
          </section>
        )}

        {/* Your Purse Summary Card */}
        {myTeam ? (
          <section className="rounded-2xl bg-surface p-4 shadow-[0_2px_10px_rgba(18,24,22,0.06)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TeamCrest teamCode={myTeam.teamCode} size="xs" className="!h-6 !w-6 !rounded-md" />
                <span className="text-xs font-semibold text-ink">
                  {myTeam.teamCode} <span className="font-normal text-muted">· your purse</span>
                </span>
              </div>
              <span className="font-mono text-xs font-medium tabular-nums text-muted">
                {myPursePct}% left
              </span>
            </div>

            <div className="mt-1.5 font-display text-[32px] font-bold leading-none tabular-nums text-ink">
              {formatLakhsToCrores(myTeam.purseLakhs)}
            </div>

            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-subtle">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  myPursePct <= 20
                    ? 'bg-crimson'
                    : myPursePct <= 45
                      ? 'bg-gold'
                      : 'bg-accent'
                }`}
                style={{ width: `${myPursePct}%` }}
              />
            </div>

            <div className="mt-3.5 grid grid-cols-3 gap-2 border-b border-subtle pb-3.5">
              <div>
                <div className="text-[11px] text-muted">Squad</div>
                <div className="font-mono text-[15px] font-bold tabular-nums text-ink">
                  {myTeam.players.length}/{myTeam.maxSquad}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted">Overseas</div>
                <div className="font-mono text-[15px] font-bold tabular-nums text-ink">
                  {myOverseas}/{myTeam.maxOverseas}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted">RTM</div>
                <div className="font-mono text-[15px] font-bold tabular-nums text-gold">
                  {room.settings.enableRtm ? myTeam.rtmRemaining : 0}
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onOpenQueue}
                className="cursor-pointer min-h-[40px] rounded-xl bg-canvas px-2 text-xs font-semibold text-ink transition-colors active:bg-subtle"
              >
                Set list
              </button>
              <button
                type="button"
                onClick={() => onInspectTeam(myTeam.teamCode)}
                className="cursor-pointer min-h-[40px] rounded-xl bg-canvas px-2 text-xs font-semibold text-ink transition-colors active:bg-subtle"
              >
                My squad
              </button>
              <button
                type="button"
                onClick={scrollToSquadsTab}
                className="cursor-pointer min-h-[40px] rounded-xl bg-canvas px-2 text-xs font-semibold text-ink transition-colors active:bg-subtle"
              >
                Teams
              </button>
            </div>
          </section>
        ) : (
          <section className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-3.5 shadow-[0_2px_10px_rgba(18,24,22,0.06)]">
            <div>
              <div className="text-sm font-bold text-ink">Spectating</div>
              <div className="text-xs text-muted">Tap any franchise logo above to join.</div>
            </div>
            <button
              type="button"
              onClick={scrollToSquadsTab}
              className="cursor-pointer shrink-0 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-accent-ink"
            >
              Teams
            </button>
          </section>
        )}

        {/* Inline Quick Tab Panel */}
        <section
          ref={tabsRef}
          className="scroll-mt-32 rounded-2xl bg-surface p-3.5 shadow-[0_2px_10px_rgba(18,24,22,0.06)]"
        >
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-subtle p-1">
            {[
              { id: 'feed' as const, label: 'Feed', Icon: Gavel },
              { id: 'chat' as const, label: 'Chat', Icon: MessageSquare },
              { id: 'squads' as const, label: 'Squads', Icon: Users },
              { id: 'mysquad' as const, label: 'Mine', Icon: Shield },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setMobileTab(id)}
                className={`cursor-pointer inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-semibold transition-colors ${
                  mobileTab === id ? 'bg-surface text-ink shadow-sm' : 'text-muted'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          {mobileTab === 'feed' && (
            <div className="mt-3">
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1 text-xs">
                {room.bidLog.slice(0, 30).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 border-b border-divider pb-2"
                  >
                    <div className="min-w-0">
                      {entry.type === 'SYSTEM' ? (
                        <span className="text-muted">{entry.message}</span>
                      ) : entry.type === 'SOLD' ? (
                        <span className="font-semibold text-accent-text">{entry.message}</span>
                      ) : entry.type === 'RTM' ? (
                        <span className="font-semibold text-gold">{entry.message}</span>
                      ) : entry.type === 'TRADE' ? (
                        <span className="font-semibold text-accent-text">{entry.message}</span>
                      ) : entry.type === 'UNSOLD' ? (
                        <span className="font-semibold text-crimson">{entry.message}</span>
                      ) : (
                        <span className="text-muted">
                          <strong className="text-ink">{entry.teamCode}</strong> raised paddle
                        </span>
                      )}
                    </div>
                    {entry.amountLakhs > 0 && (
                      <span className="font-mono shrink-0 font-semibold tabular-nums text-ink">
                        {formatLakhsToCrores(entry.amountLakhs)}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {awards.mostExpensive && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-2.5 text-[11px] text-muted">
                  <span>
                    Top Buy:{' '}
                    <strong className="text-ink">{awards.mostExpensive.name}</strong>{' '}
                    <span className="font-mono font-semibold text-gold">
                      {formatLakhsToCrores(awards.mostExpensive.priceLakhs)}
                    </span>
                  </span>
                  {awards.steal && awards.steal.playerId !== awards.mostExpensive.playerId && (
                    <span>
                      Steal: <strong className="text-accent-text">{awards.steal.name}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {mobileTab === 'chat' && (
            <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1 text-xs">
              {room.chat.length === 0 ? (
                <p className="py-6 text-center text-muted">
                  No messages yet. Say hello using the bar below.
                </p>
              ) : (
                room.chat.map((c) => (
                  <div key={c.id} className="rounded-lg bg-canvas px-2.5 py-2">
                    <span className="font-semibold text-accent-text">
                      {c.teamCode ? `${c.teamCode} · ` : ''}
                      {c.senderName}:
                    </span>{' '}
                    <span className="text-ink">{c.text}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {mobileTab === 'squads' && (
            <div className="mt-3 space-y-2">
              {room.teams.map((team) => {
                const isMine = team.sessionId === sessionId;
                const isLeading = room.currentBidderTeam === team.teamCode;
                const osCount = team.players.filter((p) => p.overseas).length;
                const pct =
                  team.initialPurseLakhs > 0
                    ? Math.round((team.purseLakhs / team.initialPurseLakhs) * 100)
                    : 0;
                return (
                  <button
                    key={team.teamCode}
                    type="button"
                    onClick={() => onInspectTeam(team.teamCode)}
                    className={`cursor-pointer w-full rounded-xl border p-2.5 text-left ${
                      isLeading
                        ? 'border-gold bg-gold-soft'
                        : isMine
                          ? 'border-accent bg-accent-soft'
                          : 'border-subtle bg-surface-alt'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <TeamCrest teamCode={team.teamCode} size="xs" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-ink">
                            {team.teamCode}
                            {isMine && (
                              <span className="ml-1.5 text-[10px] font-semibold text-accent-text">
                                You
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[11px] text-muted">
                            {team.managerName}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-mono text-xs font-bold tabular-nums text-ink">
                          {formatLakhsToCrores(team.purseLakhs)}
                        </div>
                        <div className="font-mono text-[10px] tabular-nums text-muted">
                          {team.players.length}/{team.maxSquad} · {osCount}/{team.maxOverseas} OS
                        </div>
                      </div>
                    </div>
                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-subtle">
                      <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {mobileTab === 'mysquad' && (
            <div className="mt-3">
              {!myTeam ? (
                <p className="py-5 text-center text-xs text-muted">
                  Claim a franchise seat to track your squad here.
                </p>
              ) : myTeam.players.length === 0 ? (
                <p className="py-5 text-center text-xs text-muted">
                  No players bought yet. Remaining purse:{' '}
                  <span className="font-mono font-semibold text-accent-text">
                    {formatLakhsToCrores(myTeam.purseLakhs)}
                  </span>
                </p>
              ) : (
                <div className="space-y-2">
                  {myTeam.players.map((p) => (
                    <div
                      key={p.playerId}
                      className="flex items-center justify-between gap-2.5 rounded-xl bg-canvas px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-ink">{p.name}</div>
                          <div className="text-[11px] text-muted">
                            {p.role} {p.overseas ? '· OS' : ''}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono shrink-0 font-bold tabular-nums text-accent-text">
                        {formatLakhsToCrores(p.priceLakhs)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Sticky Mobile Bottom Bidding Dock */}
      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-line bg-white/96 px-3 pt-2.5 pb-safe backdrop-blur-md shadow-[0_-8px_24px_rgba(18,24,22,0.08)]">
        {reactOpen && (
          <div className="mb-2 flex items-center justify-between gap-1 rounded-xl border border-line bg-canvas px-2 py-1.5">
            {QUICK_REACTIONS.map((r) => (
              <button
                key={r.label}
                type="button"
                onClick={() => {
                  onSendReaction(r.emoji, r.label);
                  setReactOpen(false);
                }}
                className="cursor-pointer flex flex-1 flex-col items-center justify-center rounded-lg py-1 text-xs text-ink active:bg-subtle"
              >
                <span className="text-lg leading-none">{r.emoji}</span>
                <span className="mt-0.5 text-[9px] text-muted">{r.label}</span>
              </button>
            ))}
          </div>
        )}

        {/* Optional 90° Lift-to-Bid Toggle Bar */}
        {myTeam && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-canvas px-2.5 py-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <Zap
                className={`h-3.5 w-3.5 shrink-0 ${
                  liftToBid.enabled ? 'text-accent-text' : 'text-muted'
                }`}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[11px] font-semibold leading-tight text-ink">
                    90° Lift to Bid · Flash
                  </span>
                  {liftToBid.enabled && liftToBid.tiltAngle !== null && (
                    <span
                      className={`shrink-0 font-mono text-[10px] font-bold tabular-nums ${
                        liftToBid.tiltAngle >= 80 && liftToBid.tiltAngle <= 110
                          ? 'text-accent-text'
                          : 'text-gold'
                      }`}
                    >
                      {liftToBid.tiltAngle}°
                    </span>
                  )}
                </div>
                <div className="truncate text-[10px] leading-tight text-muted">
                  {liftToBid.statusMessage
                    ? liftToBid.statusMessage
                    : 'Hold phone down, tilt to 90° to bid'}
                </div>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={liftToBid.enabled}
              aria-label="Toggle 90 degree lift to bid and flash"
              onClick={() => void liftToBid.toggle()}
              className={`cursor-pointer relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                liftToBid.enabled
                  ? 'border-accent bg-accent'
                  : 'border-input-line bg-subtle'
              }`}
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-surface shadow-sm transition-transform ${
                  liftToBid.enabled ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        )}

        {/* Timer Ring + Primary Raise Paddle + Quick Actions */}
        <div className="flex items-center gap-2.5">
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
            <svg className="h-12 w-12 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
              <circle
                cx="24"
                cy="24"
                r={ringRadius}
                fill="none"
                stroke="#EAE8E0"
                strokeWidth="3.5"
              />
              <circle
                cx="24"
                cy="24"
                r={ringRadius}
                fill="none"
                stroke={ringColor}
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
                className="transition-[stroke-dashoffset,stroke] duration-300"
              />
            </svg>
            <span
              className={`font-mono absolute text-base font-bold tabular-nums ${
                timerUrgent ? 'text-crimson' : timerWarn ? 'text-gold' : 'text-ink'
              }`}
            >
              {room.phase === 'LIVE' ? room.timerRemainingSec : room.phase === 'PAUSED' ? 'II' : '—'}
            </span>
          </div>

          {userHoldsBid ? (
            <div className="flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-xl bg-stage px-4 text-[14px] font-bold text-white">
              <Check className="h-4.5 w-4.5 stroke-[2.6] text-stage-highlight" />
              <span className="truncate">You hold the bid</span>
            </div>
          ) : (
            <button
              type="button"
              disabled={!myBidEligibility.canBid}
              onClick={() => onBid()}
              className="cursor-pointer flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-[15px] font-bold text-accent-ink shadow-sm transition-colors hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-subtle disabled:text-[#7D8581] disabled:shadow-none"
            >
              <Gavel className="h-4.5 w-4.5 shrink-0" />
              <span className="truncate">
                {myBidEligibility.canBid
                  ? `Raise to ${formatLakhsToCrores(nextBidLakhs)}`
                  : room.phase === 'PAUSED'
                    ? 'Auction Paused'
                    : !myTeam
                      ? 'Claim a Seat Above'
                      : myBidEligibility.reason || 'Waiting'}
              </span>
            </button>
          )}

          <div className="flex shrink-0 items-center gap-1">
            {isHost ? (
              <button
                type="button"
                onClick={onSkip}
                disabled={room.phase !== 'LIVE' && room.phase !== 'PAUSED'}
                className="cursor-pointer flex h-12 w-11 flex-col items-center justify-center rounded-xl text-ink transition-colors active:bg-subtle disabled:opacity-35"
              >
                <SkipForward className="h-4 w-4" />
                <span className="mt-0.5 text-[10px] font-medium">Skip</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenQueue}
                className="cursor-pointer flex h-12 w-11 flex-col items-center justify-center rounded-xl text-ink transition-colors active:bg-subtle"
              >
                <ListOrdered className="h-4 w-4" />
                <span className="mt-0.5 text-[10px] font-medium">Sets</span>
              </button>
            )}

            {myTeam && (
              <button
                type="button"
                onClick={onOpenTrade}
                className={`cursor-pointer relative flex h-12 w-11 flex-col items-center justify-center rounded-xl transition-colors active:bg-subtle ${
                  incomingTradesCount > 0 ? 'text-gold' : 'text-ink'
                }`}
              >
                <ArrowLeftRight className="h-4 w-4" />
                <span className="mt-0.5 text-[10px] font-medium">Trade</span>
                {incomingTradesCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-crimson" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Inline Room Chat Input + Reactions */}
        <form onSubmit={onChatSubmit} className="mt-2 mb-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setReactOpen((o) => !o)}
            aria-label="Toggle quick reactions"
            className={`cursor-pointer flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
              reactOpen
                ? 'border-accent bg-accent-soft text-accent-text'
                : 'border-line bg-canvas text-muted'
            }`}
          >
            <Smile className="h-4.5 w-4.5" />
          </button>

          <input
            type="text"
            maxLength={200}
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
            placeholder="Message the room..."
            className="h-10 min-w-0 flex-1 rounded-full border border-line bg-canvas px-4 text-base sm:text-sm text-ink placeholder-placeholder focus:border-accent focus:bg-surface focus:outline-none"
          />

          <button
            type="submit"
            disabled={!chatText.trim()}
            aria-label="Send message"
            className="cursor-pointer flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink transition-opacity disabled:opacity-35"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
