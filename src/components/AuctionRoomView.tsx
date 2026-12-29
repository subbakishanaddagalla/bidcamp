import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Check,
  Volume2,
  VolumeX,
  Pause,
  Play,
  SkipForward,
  LogOut,
  Send,
  Gavel,
  Trophy,
  X,
  Users,
  Shield,
  Mic,
  MicOff,
  ListOrdered,
  ArrowLeftRight,
  Radio,
  Flame,
  Plus,
} from 'lucide-react';
import { FRANCHISE_MAP } from '../data/teams.ts';
import { PLAYER_MAP } from '../data/players.ts';
import {
  ROLE_LABELS,
  SET_LABELS,
  formatCompactCurrency,
  formatLakhsToCrores,
  getBidIncrementLakhs,
  getNextBidLakhs,
  type AuctionReaction,
  type CustomPlayerInput,
  type PlayerRole,
  type RoomState,
  type TeamCode,
  type TeamSlotState,
} from '../shared/types.ts';
import { evaluateTeamSquad } from '../utils/squadEvaluator.ts';
import {
  isAudioMuted,
  isStadiumAmbienceOn,
  playBidSound,
  playBiddingWarSting,
  playGavelSoldSound,
  playReactionPop,
  playTickSound,
  playUnsoldSound,
  setAudioMuted,
  setStadiumAmbience,
} from '../utils/sound.ts';
import {
  cancelVoiceover,
  getPreferredVoiceURI,
  isSpeechSupported,
  isVoiceEnabled,
  setPreferredVoiceURI,
  setVoiceEnabled,
  speakAuctionComplete,
  speakBidCall,
  speakBiddingWar,
  speakGoingOnce,
  speakGoingTwice,
  speakPaused,
  speakPlayerIntro,
  speakRoundBreak,
  speakRtmChance,
  speakRtmUsed,
  speakSold,
  speakUnsold,
  speakVoicePreview,
  subscribeVoices,
} from '../utils/auctioneerVoice.ts';
import { TeamCrest } from './TeamCrest.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { QueueDrawerModal } from './QueueDrawerModal.tsx';
import { TradeModal } from './TradeModal.tsx';
import { SeasonAndLineupPanel } from './SeasonAndLineupPanel.tsx';
import { HammerDownOverlay } from './HammerDownOverlay.tsx';
import { MobileAuctionLayout } from './MobileAuctionLayout.tsx';

const QUICK_REACTIONS = [
  { emoji: '🔥', label: 'Fire' },
  { emoji: '👏', label: 'Cheer' },
  { emoji: '😲', label: 'Whoa' },
  { emoji: '🔨', label: 'Hammer' },
  { emoji: '💎', label: 'Steal' },
];

const CARD_CREST_BG = '/src/assets/images/player_card_crest_1798376080811.jpg';

interface AuctionRoomViewProps {
  room: RoomState;
  sessionId: string;
  connected: boolean;
  reactions: AuctionReaction[];
  onClaimTeam: (teamCode: TeamCode) => void;
  onReleaseTeam: () => void;
  onToggleRetentions: (enabled: boolean) => void;
  onToggleAiPlayers: (enabled: boolean) => void;
  onToggleMin18Rule: (enabled: boolean) => void;
  onAddCustomPlayer: (player: CustomPlayerInput) => void;
  onStartAuction: () => void;
  onBid: (customAmountLakhs?: number) => void;
  onRtmDecision: (useRtm: boolean) => void;
  onPause: () => void;
  onResume: () => void;
  onSkip: () => void;
  onStartAccelerated: (nominatedUnsoldIds?: string[]) => void;
  onEndAuction: () => void;
  onProposeTrade: (payload: {
    toTeam: TeamCode;
    offerPlayerId: string;
    requestPlayerId: string | null;
    cashFromSenderLakhs: number;
  }) => void;
  onRespondTrade: (tradeId: string, accept: boolean) => void;
  onSendChat: (text: string) => void;
  onSendReaction: (emoji: string, label: string) => void;
  onLeaveRoom: () => void;
  onPlayAgain: () => void;
}

export const AuctionRoomView: React.FC<AuctionRoomViewProps> = ({
  room,
  sessionId,
  connected,
  reactions,
  onClaimTeam,
  onReleaseTeam,
  onToggleRetentions,
  onToggleAiPlayers,
  onToggleMin18Rule,
  onAddCustomPlayer,
  onStartAuction,
  onBid,
  onRtmDecision,
  onPause,
  onResume,
  onSkip,
  onStartAccelerated,
  onEndAuction,
  onProposeTrade,
  onRespondTrade,
  onSendChat,
  onSendReaction,
  onLeaveRoom,
  onPlayAgain,
}) => {
  const [copied, setCopied] = useState(false);
  const [muted, setMuted] = useState(isAudioMuted());
  const [ambienceOn, setAmbienceOn] = useState(isStadiumAmbienceOn());
  const [voiceOn, setVoiceOn] = useState(isVoiceEnabled());
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState(getPreferredVoiceURI());
  const [sideTab, setSideTab] = useState<'feed' | 'chat' | 'mysquad'>('feed');
  const [chatText, setChatText] = useState('');
  const [inspectTeamCode, setInspectTeamCode] = useState<TeamCode | null>(null);
  const [selectedLeaderboardTeam, setSelectedLeaderboardTeam] = useState<TeamCode | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);
  const [bidPulseKey, setBidPulseKey] = useState(0);
  const [selectedUnsoldIds, setSelectedUnsoldIds] = useState<string[]>([]);
  const [showLobbyCustom, setShowLobbyCustom] = useState(false);
  const [cpName, setCpName] = useState('');
  const [cpCountry, setCpCountry] = useState('India');
  const [cpRole, setCpRole] = useState<PlayerRole>('BAT');
  const [cpBaseLakhs, setCpBaseLakhs] = useState(100);
  const [cpRating, setCpRating] = useState('84');

  const prevBidRef = useRef<{ bid: number; bidder: TeamCode | null; playerId: string | null }>({
    bid: room.currentBidLakhs,
    bidder: room.currentBidderTeam,
    playerId: room.currentPlayer?.id ?? null,
  });
  const prevPhaseRef = useRef(room.phase);
  const prevTimerRef = useRef(room.timerRemainingSec);
  const announcedPlayerIdRef = useRef<string | null>(null);
  const announcedWarRef = useRef<string | null>(null);
  const lastReactionIdRef = useRef<string | null>(null);
  const voiceMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileVoiceMenuRef = useRef<HTMLDivElement | null>(null);

  const myTeam = useMemo(
    () => room.teams.find((t) => t.sessionId === sessionId) ?? null,
    [room.teams, sessionId]
  );

  const isHost = room.hostSessionId === sessionId;

  // Load available female browser voices and clean up speech & ambience on unmount
  useEffect(() => {
    const unsubscribe = subscribeVoices((list) => setVoices(list));
    return () => {
      unsubscribe();
      cancelVoiceover();
      setStadiumAmbience(false);
    };
  }, []);

  // Close voice picker popover when clicking outside
  useEffect(() => {
    if (!voiceMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktop = voiceMenuRef.current?.contains(target);
      const inMobile = mobileVoiceMenuRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setVoiceMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [voiceMenuOpen]);

  // Announce each new player entering the auction ring & preload next player photo
  useEffect(() => {
    if (
      room.phase === 'LIVE' &&
      room.currentPlayer &&
      announcedPlayerIdRef.current !== room.currentPlayer.id
    ) {
      announcedPlayerIdRef.current = room.currentPlayer.id;
      if (voiceOn) {
        speakPlayerIntro(room.currentPlayer);
      }
      // Preload next 2 upcoming players so portraits appear instantly
      const upcoming = room.queueIds.slice(
        room.currentPlayerIndex + 1,
        room.currentPlayerIndex + 3
      );
      for (const nextId of upcoming) {
        const img = new Image();
        img.src = `/api/player-photo/${encodeURIComponent(nextId)}`;
      }
    }
  }, [room.phase, room.currentPlayer, room.queueIds, room.currentPlayerIndex, voiceOn]);

  // Sound cues, voiceover bids & subtle bid pulse animation
  useEffect(() => {
    const prev = prevBidRef.current;
    const playerId = room.currentPlayer?.id ?? null;
    if (
      playerId === prev.playerId &&
      room.currentBidderTeam &&
      (room.currentBidLakhs !== prev.bid || room.currentBidderTeam !== prev.bidder)
    ) {
      playBidSound();
      setBidPulseKey((k) => k + 1);
      if (voiceOn) {
        speakBidCall(room.currentBidderTeam, room.currentBidLakhs, prev.bidder === null);
      }
    }
    prevBidRef.current = {
      bid: room.currentBidLakhs,
      bidder: room.currentBidderTeam,
      playerId,
    };
  }, [room.currentBidLakhs, room.currentBidderTeam, room.currentPlayer?.id, voiceOn]);

  useEffect(() => {
    if (prevPhaseRef.current !== room.phase) {
      const prevPhase = prevPhaseRef.current;
      if (room.phase === 'RTM_DECISION' && room.pendingRtm) {
        playBiddingWarSting();
        if (voiceOn) {
          speakRtmChance(
            room.pendingRtm.rtmTeam,
            room.pendingRtm.player.name,
            room.pendingRtm.amountLakhs
          );
        }
      } else if (room.phase === 'SOLD' && room.lastSale?.teamCode) {
        playGavelSoldSound(room.lastSale.amountLakhs >= 1000, room.lastSale.teamCode);
        if (voiceOn) {
          if (room.lastSale.viaRtm) {
            speakRtmUsed(room.lastSale.teamCode, room.lastSale.player.name);
          } else {
            speakSold(
              room.lastSale.player.name,
              room.lastSale.teamCode,
              room.lastSale.amountLakhs
            );
          }
        }
      } else if (room.phase === 'UNSOLD' && room.lastSale) {
        playUnsoldSound();
        if (voiceOn) {
          speakUnsold(room.lastSale.player.name);
        }
      } else if (room.phase === 'ROUND_BREAK') {
        setSelectedUnsoldIds(room.unsoldIds);
        if (voiceOn) {
          speakRoundBreak(room.unsoldIds.length);
        }
      } else if (room.phase === 'COMPLETED' && voiceOn) {
        speakAuctionComplete();
      } else if (room.phase === 'PAUSED' && voiceOn) {
        speakPaused(true);
      } else if (room.phase === 'LIVE' && prevPhase === 'PAUSED' && voiceOn) {
        speakPaused(false);
      }
      prevPhaseRef.current = room.phase;
    }
  }, [room.phase, room.lastSale, room.pendingRtm, room.unsoldIds, voiceOn]);

  // Announce active bidding wars once per pair per player
  useEffect(() => {
    if (room.phase === 'LIVE' && room.bidWar?.active && room.currentPlayer) {
      const warKey = `${room.currentPlayer.id}-${room.bidWar.teams.join('-')}`;
      if (announcedWarRef.current !== warKey) {
        announcedWarRef.current = warKey;
        playBiddingWarSting();
        if (voiceOn) {
          speakBiddingWar(room.bidWar.teams[0], room.bidWar.teams[1]);
        }
      }
    }
  }, [room.phase, room.bidWar, room.currentPlayer, voiceOn]);

  // Soft pop on incoming live spectator reaction
  useEffect(() => {
    const latest = reactions[reactions.length - 1];
    if (latest && latest.id !== lastReactionIdRef.current) {
      lastReactionIdRef.current = latest.id;
      playReactionPop();
    }
  }, [reactions]);

  useEffect(() => {
    if (
      room.phase === 'LIVE' &&
      room.timerRemainingSec > 0 &&
      room.timerRemainingSec <= 3 &&
      room.timerRemainingSec !== prevTimerRef.current
    ) {
      playTickSound();
      if (voiceOn) {
        if (room.timerRemainingSec === 3) speakGoingOnce();
        else if (room.timerRemainingSec === 1) speakGoingTwice();
      }
    }
    prevTimerRef.current = room.timerRemainingSec;
  }, [room.phase, room.timerRemainingSec, voiceOn]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setAudioMuted(next);
    if (next && ambienceOn) {
      setAmbienceOn(false);
      setStadiumAmbience(false);
    }
  };

  const handleToggleAmbience = () => {
    const next = !ambienceOn;
    setAmbienceOn(next);
    setStadiumAmbience(next);
  };

  const handleToggleVoice = () => {
    const next = !voiceOn;
    setVoiceOn(next);
    setVoiceEnabled(next);
    if (next) {
      speakVoicePreview();
    }
  };

  const handleSelectVoice = (uri: string) => {
    setSelectedVoiceURI(uri);
    setPreferredVoiceURI(uri);
    if (!voiceOn) {
      setVoiceOn(true);
      setVoiceEnabled(true);
    }
    speakVoicePreview();
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.roomId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback omitted cleanly
    }
  };

  const currentPlayer = room.currentPlayer;
  const hasBid = room.currentBidderTeam !== null;
  const nextBidLakhs = currentPlayer
    ? getNextBidLakhs(room.currentBidLakhs, hasBid, currentPlayer.basePriceLakhs)
    : 0;
  const nextIncrement = currentPlayer
    ? hasBid
      ? getBidIncrementLakhs(room.currentBidLakhs)
      : 0
    : 0;

  const myBidEligibility = useMemo(() => {
    if (!myTeam || !currentPlayer || room.phase !== 'LIVE') {
      return { canBid: false, reason: myTeam ? 'Waiting for live lot' : 'Claim a franchise to bid' };
    }
    if (room.currentBidderTeam === myTeam.teamCode) {
      return { canBid: false, reason: 'You hold the highest bid' };
    }
    if (myTeam.players.length >= myTeam.maxSquad) {
      return { canBid: false, reason: 'Your squad is full' };
    }
    if (
      currentPlayer.overseas &&
      myTeam.players.filter((p) => p.overseas).length >= myTeam.maxOverseas
    ) {
      return { canBid: false, reason: `Overseas cap reached (${myTeam.maxOverseas})` };
    }
    const slotsLeftAfterThis = Math.max(0, myTeam.minSquad - myTeam.players.length - 1);
    const minReserve = slotsLeftAfterThis * 30;
    if (nextBidLakhs > myTeam.purseLakhs) {
      return { canBid: false, reason: 'Not enough purse left' };
    }
    if (nextBidLakhs > myTeam.purseLakhs - minReserve) {
      return {
        canBid: false,
        reason: `Keep ${formatCompactCurrency(minReserve)} reserve for min squad`,
      };
    }
    return { canBid: true, reason: '' };
  }, [myTeam, currentPlayer, room.phase, room.currentBidderTeam, nextBidLakhs]);

  // Keyboard shortcut: Space or B to bid during LIVE play
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if ((e.code === 'Space' || e.key.toLowerCase() === 'b') && myBidEligibility.canBid) {
        e.preventDefault();
        onBid();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [myBidEligibility.canBid, onBid]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText.trim());
    setChatText('');
  };

  const inspectedTeam: TeamSlotState | null = inspectTeamCode
    ? room.teams.find((t) => t.teamCode === inspectTeamCode) ?? null
    : null;

  const rankings = useMemo(() => {
    return room.teams
      .map((team) => ({
        team,
        eval: evaluateTeamSquad(team, room.settings.enforceMin18Rule),
      }))
      .sort((a, b) => {
        if (a.eval.disqualified !== b.eval.disqualified) {
          return a.eval.disqualified ? 1 : -1;
        }
        return b.eval.overallScore - a.eval.overallScore || b.team.purseLakhs - a.team.purseLakhs;
      });
  }, [room.teams, room.settings.enforceMin18Rule]);

  const awards = useMemo(() => {
    const nonRetained = room.soldHistory.filter((p) => !p.isRetained);
    if (nonRetained.length === 0) return { mostExpensive: null, steal: null };
    const mostExpensive = [...nonRetained].sort((a, b) => b.priceLakhs - a.priceLakhs)[0] ?? null;
    const steal = [...nonRetained]
      .filter((p) => p.priceLakhs > 0)
      .sort((a, b) => b.rating / (b.priceLakhs + 100) - a.rating / (a.priceLakhs + 100))[0] ?? null;
    return { mostExpensive, steal };
  }, [room.soldHistory]);

  const incomingTradesCount = myTeam
    ? room.trades.filter((t) => t.toTeam === myTeam.teamCode && t.status === 'PENDING').length
    : 0;

  const isIplFormat = room.settings.format !== 'LEGENDS' && room.settings.format !== 'WPL';

  const handleAddLobbyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cpName.trim();
    if (!trimmed) return;
    const parsed = Number.parseInt(cpRating, 10);
    onAddCustomPlayer({
      name: trimmed,
      country: cpCountry.trim() || 'India',
      role: cpRole,
      basePriceLakhs: cpBaseLakhs,
      rating: Number.isFinite(parsed) ? Math.max(65, Math.min(98, parsed)) : 82,
    });
    setCpName('');
  };

  // ==================== LOBBY VIEW ====================
  if (room.phase === 'LOBBY') {
    const humanCount = room.teams.filter((t) => !t.isAI).length;
    return (
      <main className="mx-auto max-w-[1280px] px-4 pb-24 pt-6 sm:px-8 sm:pt-8 md:pb-20">
        <div className="flex flex-col gap-5 border-b border-line pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>{room.settings.format} Auction</span>
              <span aria-hidden="true">·</span>
              <span>{formatLakhsToCrores(room.settings.initialPurseLakhs)} Purse</span>
              <span aria-hidden="true">·</span>
              <span>{room.totalPoolSize} Players</span>
              <span aria-hidden="true">·</span>
              <span>{room.settings.timerSeconds}s Clock</span>
              {room.settings.enableRtm && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-gold">RTM On</span>
                </>
              )}
              {room.settings.enforceMin18Rule && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-crimson">18-Min DQ</span>
                </>
              )}
            </div>
            <h1 className="font-display mt-1 text-4xl font-bold tracking-wide text-ink">
              {room.roomName}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleCopyCode}
              className="cursor-pointer inline-flex items-center gap-2 rounded-lg border border-accent/35 bg-accent-soft px-4 py-2 font-mono text-sm font-semibold tracking-widest text-accent-text transition-colors hover:opacity-90"
            >
              {room.roomId}
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-input-line bg-surface px-3.5 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle"
            >
              <LogOut className="h-4 w-4" />
              Leave
            </button>
          </div>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-ink">
                Claim Your Franchise Seat
              </h2>
              <span className="text-xs text-muted">
                {humanCount} human · {room.teams.length - humanCount}{' '}
                {room.settings.includeAiPlayers ? 'AI seats' : 'open seats (No AI)'}
              </span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {room.teams.map((slot) => {
                const franchise = FRANCHISE_MAP[slot.teamCode];
                const isMine = slot.sessionId === sessionId;
                const takenByOther = !slot.isAI && !isMine && slot.connected;

                return (
                  <div
                    key={slot.teamCode}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-4 transition-colors ${
                      isMine
                        ? 'border-accent bg-accent-soft'
                        : 'border-line bg-surface'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <TeamCrest teamCode={slot.teamCode} size="md" />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-ink">{franchise.name}</div>
                        <div className="mt-0.5 text-xs text-muted">
                          {isMine
                            ? 'Your seat'
                            : slot.isAI
                              ? room.settings.includeAiPlayers
                                ? `AI · ${slot.managerName}`
                                : 'Open seat (No AI)'
                              : `Manager · ${slot.managerName}`}
                          {slot.players.length > 0 && (
                            <span className="ml-1.5 font-semibold text-accent-text">
                              · {slot.players.length} retained
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {isMine ? (
                      <button
                        type="button"
                        onClick={onReleaseTeam}
                        className="cursor-pointer whitespace-nowrap shrink-0 rounded-lg border border-input-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                      >
                        Switch
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={takenByOther}
                        onClick={() => onClaimTeam(slot.teamCode)}
                        className="cursor-pointer whitespace-nowrap shrink-0 rounded-lg bg-subtle px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-accent hover:text-accent-ink disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {takenByOther ? 'Taken' : 'Claim'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {(isHost || humanCount <= 1) && (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {isHost && isIplFormat && (
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink">
                    <span>Pre-Auction Retentions (2/team)</span>
                    <input
                      type="checkbox"
                      checked={room.settings.enableRetentions}
                      onChange={(e) => onToggleRetentions(e.target.checked)}
                      className="h-4 w-4 accent-[#0B6B4F]"
                    />
                  </label>
                )}
                {isHost && !room.settings.isPublic && (
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink">
                    <span>AI players for empty seats</span>
                    <input
                      type="checkbox"
                      checked={room.settings.includeAiPlayers}
                      onChange={(e) => onToggleAiPlayers(e.target.checked)}
                      className="h-4 w-4 accent-[#0B6B4F]"
                    />
                  </label>
                )}
                {isHost && (
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink">
                    <span>18-player minimum rule (&lt;18 = DQ)</span>
                    <input
                      type="checkbox"
                      checked={room.settings.enforceMin18Rule}
                      onChange={(e) => onToggleMin18Rule(e.target.checked)}
                      className="h-4 w-4 accent-[#0B6B4F]"
                    />
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => setShowLobbyCustom((v) => !v)}
                  className="cursor-pointer inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm font-semibold text-ink hover:border-accent hover:text-accent-text"
                >
                  <Plus className="h-4 w-4" />
                  Add Custom Player ({room.customPlayers.length})
                </button>
              </div>
            )}

            {showLobbyCustom && (
              <form
                onSubmit={handleAddLobbyCustom}
                className="mt-3 grid gap-2.5 rounded-xl border border-line bg-surface p-4 sm:grid-cols-5"
              >
                <input
                  type="text"
                  maxLength={32}
                  value={cpName}
                  onChange={(e) => setCpName(e.target.value)}
                  placeholder="Player name"
                  className="rounded-lg border border-input-line bg-surface px-3 py-2 text-base sm:text-xs text-ink placeholder-placeholder focus:border-accent focus:outline-none sm:col-span-2"
                />
                <input
                  type="text"
                  maxLength={24}
                  value={cpCountry}
                  onChange={(e) => setCpCountry(e.target.value)}
                  placeholder="Country"
                  className="rounded-lg border border-input-line bg-surface px-3 py-2 text-base sm:text-xs text-ink placeholder-placeholder focus:border-accent focus:outline-none"
                />
                <select
                  value={cpRole}
                  onChange={(e) => setCpRole(e.target.value as PlayerRole)}
                  className="rounded-lg border border-input-line bg-surface px-2.5 py-2 text-base sm:text-xs text-ink focus:border-accent focus:outline-none"
                >
                  <option value="BAT">BAT</option>
                  <option value="BOWL">BOWL</option>
                  <option value="AR">AR</option>
                  <option value="WK">WK</option>
                </select>
                <button
                  type="submit"
                  disabled={!cpName.trim()}
                  className="cursor-pointer rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-40"
                >
                  Add
                </button>
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted sm:col-span-5">
                  <label className="flex items-center gap-1.5">
                    Base
                    <select
                      value={cpBaseLakhs}
                      onChange={(e) => setCpBaseLakhs(Number(e.target.value))}
                      className="rounded-lg border border-input-line bg-surface px-2 py-1 text-base sm:text-xs text-ink"
                    >
                      <option value={30}>₹30L</option>
                      <option value={50}>₹50L</option>
                      <option value={100}>₹1 Cr</option>
                      <option value={150}>₹1.5 Cr</option>
                      <option value={200}>₹2 Cr</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5">
                    Rating (65–98)
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      value={cpRating}
                      onChange={(e) => setCpRating(e.target.value.replace(/[^0-9]/g, ''))}
                      className="w-16 rounded-lg border border-input-line bg-surface px-2 py-1 font-mono text-base sm:text-xs text-ink"
                    />
                  </label>
                </div>
              </form>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-stage p-5 text-white">
              <div className="text-sm text-stage-muted">
                {myTeam
                  ? room.settings.includeAiPlayers
                    ? `Ready as ${FRANCHISE_MAP[myTeam.teamCode].name}. Unclaimed seats use smart AI managers.`
                    : `Ready as ${FRANCHISE_MAP[myTeam.teamCode].name}. Unclaimed seats stay empty (friends only).`
                  : 'Claim a franchise above to join the bidding table (or spectate).'}
              </div>
              {isHost || humanCount <= 1 ? (
                <button
                  type="button"
                  onClick={onStartAuction}
                  className="cursor-pointer inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                >
                  <Gavel className="h-4 w-4" />
                  Start Auction
                </button>
              ) : (
                <span className="text-sm font-medium text-stage-highlight">
                  Waiting for host to start...
                </span>
              )}
            </div>
          </div>

          <aside className="flex flex-col rounded-2xl bg-surface p-5 shadow-[0_2px_12px_rgba(18,24,22,0.06)] lg:col-span-4">
            <h3 className="font-display text-xl font-bold text-ink">Lobby Chat</h3>
            <div className="mt-3 min-h-[240px] max-h-[380px] flex-1 space-y-2.5 overflow-y-auto pr-1">
              {room.chat.map((c) => (
                <div key={c.id} className="text-sm">
                  <span className="font-semibold text-accent-text">
                    {c.teamCode ? `${c.teamCode} · ` : ''}
                    {c.senderName}:
                  </span>{' '}
                  <span className="text-ink">{c.text}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleChatSubmit} className="mt-4 flex gap-2">
              <input
                type="text"
                maxLength={200}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Say hello to the table..."
                className="w-full rounded-lg border border-input-line bg-surface px-3 py-2 text-base sm:text-sm text-ink placeholder-placeholder focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="cursor-pointer rounded-lg bg-accent p-2.5 text-accent-ink hover:bg-accent-hover"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </aside>
        </div>
      </main>
    );
  }

  // ==================== ROUND BREAK (ACCELERATED) ====================
  if (room.phase === 'ROUND_BREAK') {
    const toggleUnsold = (id: string) => {
      setSelectedUnsoldIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      );
    };

    const resolveUnsold = (id: string) =>
      PLAYER_MAP[id] || room.customPlayers.find((p) => p.id === id) || null;

    return (
      <main className="mx-auto max-w-[820px] px-4 pb-24 pt-8 sm:px-8 sm:pt-12 md:pb-20">
        <div className="rounded-2xl bg-surface p-6 shadow-[0_4px_20px_rgba(18,24,22,0.08)] sm:p-10">
          <div className="text-center">
            <div className="text-xs font-semibold text-accent-text">Main Pool Complete</div>
            <h1 className="font-display mt-2 text-4xl font-bold text-ink">
              Accelerated Unsold Round
            </h1>
            <p className="mt-3 text-sm text-muted">
              <span className="tabular-nums font-mono font-semibold text-ink">
                {room.unsoldIds.length}
              </span>{' '}
              unsold player{room.unsoldIds.length === 1 ? '' : 's'} can return to the table.
              {isHost && ' Pick the players you want to bring back.'}
            </p>
          </div>

          {room.unsoldIds.length > 0 && (
            <div className="mt-6 max-h-72 overflow-y-auto rounded-xl bg-canvas p-3">
              {isHost && (
                <div className="mb-2 flex items-center justify-between px-2 text-xs text-muted">
                  <span>{selectedUnsoldIds.length} selected</span>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedUnsoldIds(room.unsoldIds)}
                      className="cursor-pointer font-semibold hover:text-accent-text"
                    >
                      Select all
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedUnsoldIds([])}
                      className="cursor-pointer font-semibold hover:text-accent-text"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}
              <div className="grid gap-1.5 sm:grid-cols-2">
                {room.unsoldIds.map((id) => {
                  const p = resolveUnsold(id);
                  if (!p) return null;
                  const checked = selectedUnsoldIds.includes(id);
                  return (
                    <label
                      key={id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                        isHost ? 'cursor-pointer' : ''
                      } ${
                        checked
                          ? 'border-accent bg-accent-soft text-ink'
                          : 'border-line bg-surface text-muted'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {isHost && (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleUnsold(id)}
                            className="h-3.5 w-3.5 accent-[#0B6B4F]"
                          />
                        )}
                        <span className="truncate font-semibold">{p.name}</span>
                      </div>
                      <span className="shrink-0 font-mono text-[11px]">
                        {p.role} · {formatLakhsToCrores(p.basePriceLakhs)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {isHost ? (
              <>
                <button
                  type="button"
                  disabled={selectedUnsoldIds.length === 0}
                  onClick={() => onStartAccelerated(selectedUnsoldIds)}
                  className="cursor-pointer rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-40"
                >
                  Start Accelerated Round ({selectedUnsoldIds.length})
                </button>
                <button
                  type="button"
                  onClick={onEndAuction}
                  className="cursor-pointer rounded-xl border border-input-line bg-surface px-5 py-3 text-sm font-semibold text-ink hover:bg-subtle"
                >
                  Finish &amp; Evaluate Squads
                </button>
              </>
            ) : (
              <p className="text-sm font-medium text-accent-text">Waiting for host decision...</p>
            )}
          </div>
        </div>
      </main>
    );
  }

  // ==================== COMPLETED LEADERBOARD ====================
  if (room.phase === 'COMPLETED') {
    const activeTeamCode =
      selectedLeaderboardTeam ?? myTeam?.teamCode ?? rankings[0]?.team.teamCode ?? null;
    const activeEntry = rankings.find((r) => r.team.teamCode === activeTeamCode) ?? rankings[0];

    return (
      <main className="mx-auto max-w-[1280px] px-4 pb-24 pt-6 sm:px-8 sm:pt-8 md:pb-20">
        <div className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-gold">
              <Trophy className="h-3.5 w-3.5" />
              <span>Final Standings · {room.roomName}</span>
            </div>
            <h1 className="font-display mt-1 text-4xl font-bold tracking-wide text-ink sm:text-5xl">
              Auction Complete
            </h1>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onPlayAgain}
              className="cursor-pointer whitespace-nowrap rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
            >
              New Auction
            </button>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="cursor-pointer whitespace-nowrap rounded-xl border border-input-line bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-subtle"
            >
              Back Home
            </button>
          </div>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="min-w-0 overflow-hidden rounded-2xl bg-surface shadow-[0_2px_12px_rgba(18,24,22,0.06)] lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle px-5 py-4">
              <h2 className="font-display text-2xl font-bold text-ink">
                Franchise Power Rankings
              </h2>
              <span className="text-xs text-muted">
                {room.settings.enforceMin18Rule ? (
                  <>
                    Rule: &lt;18 players = <strong className="text-crimson">DQ</strong>
                  </>
                ) : (
                  'Relaxed squad limit (no DQ)'
                )}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="border-b border-subtle text-xs font-semibold text-muted">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Franchise</th>
                    <th className="px-4 py-3">Squad</th>
                    <th className="px-4 py-3">Purse Left</th>
                    <th className="px-4 py-3 text-right">Status / Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {rankings.map(({ team, eval: ev }, idx) => {
                    const selected = activeEntry?.team.teamCode === team.teamCode;
                    const isMine = team.sessionId === sessionId;
                    return (
                      <tr
                        key={team.teamCode}
                        onClick={() => setSelectedLeaderboardTeam(team.teamCode)}
                        className={`cursor-pointer transition-colors ${
                          selected
                            ? 'bg-accent-soft'
                            : ev.disqualified
                              ? 'bg-crimson-soft hover:bg-crimson-soft/60'
                              : 'hover:bg-surface-alt'
                        }`}
                      >
                        <td className="tabular-nums px-4 py-3.5 font-mono text-muted">
                          {ev.disqualified ? '—' : idx + 1}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <TeamCrest teamCode={team.teamCode} size="xs" />
                            <div>
                              <div className="font-semibold text-ink">
                                {FRANCHISE_MAP[team.teamCode].name}
                                {isMine && (
                                  <span className="ml-2 text-xs font-semibold text-accent-text">
                                    You
                                  </span>
                                )}
                                {ev.disqualified && (
                                  <span className="ml-2 font-mono text-[10px] font-bold text-crimson">
                                    DQ
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-muted">{team.managerName}</div>
                            </div>
                          </div>
                        </td>
                        <td
                          className={`tabular-nums px-4 py-3.5 font-mono ${
                            ev.disqualified ? 'text-crimson' : 'text-muted'
                          }`}
                        >
                          {room.settings.enforceMin18Rule
                            ? `${team.players.length}/18`
                            : `${team.players.length}/${team.maxSquad}`}{' '}
                          ({ev.counts.overseas} OS)
                        </td>
                        <td className="tabular-nums px-4 py-3.5 font-mono font-semibold text-accent-text">
                          {formatLakhsToCrores(team.purseLakhs)}
                        </td>
                        <td className="tabular-nums px-4 py-3.5 text-right font-mono font-semibold">
                          {ev.disqualified ? (
                            <span className="text-xs font-bold text-crimson">Disqualified</span>
                          ) : (
                            <span className="text-gold">
                              {ev.overallScore}{' '}
                              <span className="ml-1 text-xs text-muted">{ev.grade}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {activeEntry && (
            <div className="min-w-0 rounded-2xl bg-surface p-5 shadow-[0_2px_12px_rgba(18,24,22,0.06)] sm:p-6 lg:col-span-5">
              <div className="flex items-center gap-3 border-b border-subtle pb-4">
                <TeamCrest teamCode={activeEntry.team.teamCode} size="md" />
                <div>
                  <h3 className="font-display text-2xl font-bold text-ink">
                    {FRANCHISE_MAP[activeEntry.team.teamCode].name}
                  </h3>
                  <div className="text-xs text-muted">
                    Best XI ({activeEntry.eval.playingXI.length}/11) ·{' '}
                    {activeEntry.eval.disqualified ? (
                      <span className="font-semibold text-crimson">Disqualified (DQ)</span>
                    ) : (
                      `Grade ${activeEntry.eval.grade}`
                    )}
                  </div>
                </div>
              </div>

              {activeEntry.eval.disqualified && (
                <div className="mt-4 rounded-xl bg-crimson-soft px-4 py-3 text-xs font-medium text-crimson-strong">
                  Disqualified: minimum 18 players required at the end of the auction (
                  {activeEntry.team.players.length}/18 signed).
                </div>
              )}

              <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-canvas p-3">
                  <div className="tabular-nums font-mono text-xl font-bold text-ink">
                    {activeEntry.eval.battingRating}
                  </div>
                  <div className="text-xs text-muted">Batting</div>
                </div>
                <div className="rounded-xl bg-canvas p-3">
                  <div className="tabular-nums font-mono text-xl font-bold text-ink">
                    {activeEntry.eval.bowlingRating}
                  </div>
                  <div className="text-xs text-muted">Bowling</div>
                </div>
                <div className="rounded-xl bg-canvas p-3">
                  <div className="tabular-nums font-mono text-xl font-bold text-accent-text">
                    {activeEntry.eval.balanceScore}
                  </div>
                  <div className="text-xs text-muted">Balance</div>
                </div>
              </div>

              <div className="mt-5">
                <h4 className="text-xs font-semibold text-muted">Optimal Playing XI</h4>
                {activeEntry.eval.playingXI.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">No players acquired.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-divider text-sm">
                    {activeEntry.eval.playingXI.map((p, idx) => (
                      <li key={p.playerId} className="flex items-center justify-between py-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="tabular-nums w-5 font-mono text-xs text-muted">
                            {idx + 1}.
                          </span>
                          <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="xs" />
                          <span className="truncate font-semibold text-ink">{p.name}</span>
                          {p.overseas && (
                            <span className="text-[10px] font-semibold text-gold">OS</span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-3 text-xs">
                          <span className="text-muted">{p.role}</span>
                          <span className="tabular-nums font-mono font-semibold text-accent-text">
                            {formatLakhsToCrores(p.priceLakhs)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {activeEntry.eval.bench.length > 0 && (
                <div className="mt-5 border-t border-subtle pt-4">
                  <h4 className="text-xs font-semibold text-muted">
                    Bench ({activeEntry.eval.bench.length})
                  </h4>
                  <div className="mt-2 space-y-1 text-xs text-muted">
                    {activeEntry.eval.bench.map((p) => (
                      <div key={p.playerId} className="flex justify-between">
                        <span className="text-ink">
                          {p.name} · {p.role}
                        </span>
                        <span className="tabular-nums font-mono">
                          {formatLakhsToCrores(p.priceLakhs)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(activeEntry.eval.strengths.length > 0 || activeEntry.eval.gaps.length > 0) && (
                <div className="mt-5 space-y-1.5 border-t border-subtle pt-4 text-xs">
                  {activeEntry.eval.strengths.map((s) => (
                    <div key={s} className="font-medium text-accent-text">
                      + {s}
                    </div>
                  ))}
                  {activeEntry.eval.gaps.map((g) => (
                    <div key={g} className="font-medium text-gold">
                      − {g}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <SeasonAndLineupPanel
          teams={room.teams}
          userTeam={myTeam}
          roomName={room.roomName}
          rankings={rankings}
          voiceOn={voiceOn}
          enforceMin18Rule={room.settings.enforceMin18Rule}
        />
      </main>
    );
  }

  // ==================== LIVE / PAUSED / SOLD / UNSOLD STAGE ====================
  const timerPct =
    room.phase === 'LIVE'
      ? Math.max(0, Math.min(100, (room.timerRemainingSec / room.settings.timerSeconds) * 100))
      : 0;
  const timerUrgent = room.phase === 'LIVE' && room.timerRemainingSec <= 3;

  const currentSetLabel = currentPlayer
    ? room.acceleratedStarted
      ? SET_LABELS.ACCELERATED
      : SET_LABELS[currentPlayer.setId]
    : 'Next Lot';

  const quickJump1 = nextBidLakhs + 50;

  let currentLotBidsCount = 0;
  for (const entry of room.bidLog) {
    if (entry.type === 'BID') {
      currentLotBidsCount += 1;
    } else if (
      entry.type === 'SOLD' ||
      entry.type === 'UNSOLD' ||
      entry.type === 'SYSTEM' ||
      entry.type === 'RTM'
    ) {
      break;
    }
  }

  const userHoldsBid =
    myTeam !== null &&
    room.currentBidderTeam === myTeam.teamCode &&
    (room.phase === 'LIVE' || room.phase === 'PAUSED');

  return (
    <main className="mx-auto max-w-[1360px] px-0 pb-0 pt-0 md:px-6 md:pb-16 md:pt-5">
      {/* Mobile-First Auction Room (inspired by compact single-hand layout) */}
      <MobileAuctionLayout
        room={room}
        sessionId={sessionId}
        connected={connected}
        isHost={isHost}
        myTeam={myTeam}
        reactions={reactions}
        bidPulseKey={bidPulseKey}
        currentLotBidsCount={currentLotBidsCount}
        myBidEligibility={myBidEligibility}
        nextBidLakhs={nextBidLakhs}
        awards={awards}
        incomingTradesCount={incomingTradesCount}
        chatText={chatText}
        setChatText={setChatText}
        onChatSubmit={handleChatSubmit}
        onSendReaction={onSendReaction}
        onBid={onBid}
        onRtmDecision={onRtmDecision}
        onPause={onPause}
        onResume={onResume}
        onSkip={onSkip}
        onLeaveRoom={onLeaveRoom}
        onOpenQueue={() => setQueueOpen(true)}
        onOpenTrade={() => setTradeOpen(true)}
        onInspectTeam={(code) => setInspectTeamCode(code)}
        muted={muted}
        ambienceOn={ambienceOn}
        voiceOn={voiceOn}
        voiceMenuOpen={voiceMenuOpen}
        setVoiceMenuOpen={setVoiceMenuOpen}
        voices={voices}
        selectedVoiceURI={selectedVoiceURI}
        onToggleMute={handleToggleMute}
        onToggleAmbience={handleToggleAmbience}
        onToggleVoice={handleToggleVoice}
        onSelectVoice={handleSelectVoice}
        mobileVoiceMenuRef={mobileVoiceMenuRef}
      />

      {/* Desktop Layout */}
      <div className="hidden md:block">
      {/* Room Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-bold tracking-wide text-ink">
            {room.roomName}
          </h1>
          <button
            type="button"
            onClick={handleCopyCode}
            className="cursor-pointer inline-flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-accent-text hover:text-accent-hover"
            title="Copy room code"
          >
            {room.roomId}
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
          <span className="text-xs text-muted">
            {connected ? 'Live' : 'Reconnecting...'} · Lot{' '}
            <span className="tabular-nums font-mono font-semibold text-ink">
              {Math.min(room.currentPlayerIndex + 1, room.totalPoolSize)}/{room.totalPoolSize}
            </span>{' '}
            · {currentSetLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSpeechSupported() && (
            <div ref={voiceMenuRef} className="relative flex items-center">
              <button
                type="button"
                onClick={handleToggleVoice}
                aria-label={voiceOn ? 'Mute auctioneer voiceover' : 'Enable auctioneer voiceover'}
                title={voiceOn ? 'Auctioneer voice on' : 'Auctioneer voice off'}
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-l-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                  voiceOn
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                {voiceOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline whitespace-nowrap">Voice</span>
              </button>
              <button
                type="button"
                onClick={() => setVoiceMenuOpen((o) => !o)}
                aria-label="Choose female auctioneer voice"
                title="Choose voice"
                className="cursor-pointer rounded-r-lg border border-l-0 border-line bg-surface px-2 py-2 text-xs text-muted transition-colors hover:bg-subtle"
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
                            onClick={() => handleSelectVoice(v.voiceURI)}
                            className={`cursor-pointer flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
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
            onClick={() => setQueueOpen(true)}
            title="Upcoming queue & player search"
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-subtle"
          >
            <ListOrdered className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Queue</span>
          </button>

          {myTeam && (
            <button
              type="button"
              onClick={() => setTradeOpen(true)}
              title="Franchise trade desk"
              className={`cursor-pointer relative inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                incomingTradesCount > 0
                  ? 'border-gold bg-gold-soft text-gold'
                  : 'border-line bg-surface text-ink hover:bg-subtle'
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Trades</span>
              {incomingTradesCount > 0 && (
                <span className="font-mono text-[10px] font-bold">({incomingTradesCount})</span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleAmbience}
            aria-label={ambienceOn ? 'Turn off stadium ambience' : 'Turn on stadium ambience'}
            title={ambienceOn ? 'Stadium ambience on' : 'Stadium ambience off'}
            className={`cursor-pointer rounded-lg border p-2 transition-colors ${
              ambienceOn
                ? 'border-accent bg-accent text-accent-ink'
                : 'border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            <Radio className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            title={muted ? 'Sound effects muted' : 'Sound effects on'}
            className="cursor-pointer rounded-lg border border-line bg-surface p-2 text-ink transition-colors hover:bg-subtle"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {isHost && (
            <>
              {room.phase === 'PAUSED' ? (
                <button
                  type="button"
                  onClick={onResume}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover"
                >
                  <Play className="h-3.5 w-3.5" />
                  Resume
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPause}
                  disabled={room.phase !== 'LIVE'}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-40"
                >
                  <Pause className="h-3.5 w-3.5" />
                  Pause
                </button>
              )}
              <button
                type="button"
                onClick={onSkip}
                disabled={room.phase !== 'LIVE' && room.phase !== 'PAUSED'}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-40"
              >
                <SkipForward className="h-3.5 w-3.5" />
                Gavel Now
              </button>
              <button
                type="button"
                onClick={onEndAuction}
                className="cursor-pointer rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-muted hover:border-crimson hover:text-crimson"
              >
                End
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onLeaveRoom}
            className="cursor-pointer rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink"
          >
            Exit
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        {/* Left & Center Stage */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          {/* Active Player Spotlight — Deep Forest Broadcast Anchor */}
          <section className="relative overflow-hidden rounded-2xl bg-stage text-white shadow-[0_12px_32px_rgba(14,31,26,0.18)]">
            <div className="absolute inset-0 opacity-22">
              <img
                src={CARD_CREST_BG}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="absolute inset-0 bg-gradient-to-br from-stage/80 via-stage/90 to-[#091511]" />

            <div className="relative z-10 p-6 sm:p-8">
              {reactions.length > 0 && (
                <div className="pointer-events-none absolute right-5 top-5 z-20 flex flex-col items-end gap-1.5">
                  {reactions.slice(-4).map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center gap-1.5 rounded-md bg-white/12 px-2.5 py-1 text-xs text-white shadow-lg backdrop-blur-sm"
                    >
                      <span className="text-base leading-none">{r.emoji}</span>
                      <span className="font-medium">{r.teamCode ? `${r.teamCode}` : r.senderName}</span>
                    </div>
                  ))}
                </div>
              )}

              {room.phase === 'LIVE' && room.bidWar?.active && (
                <div className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-gold/25 px-4 py-2 text-xs font-semibold text-stage-gold">
                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4" />
                    <span>
                      Bidding war · {room.bidWar.teams[0]} vs {room.bidWar.teams[1]}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums">{room.bidWar.exchangeCount} bids</span>
                </div>
              )}

              {currentPlayer ? (
                <>
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-4 sm:gap-5">
                      <PlayerAvatar
                        playerId={currentPlayer.id}
                        name={currentPlayer.name}
                        role={currentPlayer.role}
                        size="xl"
                        className="border-white/15"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-stage-highlight">
                          <span>{currentSetLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ROLE_LABELS[currentPlayer.role]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-stage-muted">
                            {currentPlayer.country}
                            {currentPlayer.overseas ? ' (Overseas)' : ''}
                          </span>
                        </div>
                        <h2 className="font-display mt-1.5 text-4xl font-bold leading-none tracking-wide text-white sm:text-5xl">
                          {currentPlayer.name}
                        </h2>
                        <p className="mt-2 text-sm text-stage-muted">
                          {currentPlayer.specialty} · {currentPlayer.battingStyle}
                          {currentPlayer.bowlingStyle !== 'None'
                            ? ` · ${currentPlayer.bowlingStyle}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-left sm:text-right">
                      <div className="text-xs text-stage-muted">Base Price</div>
                      <div className="font-display tabular-nums text-3xl font-bold text-white">
                        {formatLakhsToCrores(currentPlayer.basePriceLakhs)}
                      </div>
                      <div className="mt-0.5 text-xs text-stage-muted">
                        Age {currentPlayer.age} · Rating {currentPlayer.rating}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/12 pt-5 sm:grid-cols-4">
                    <div>
                      <div className="text-xs text-stage-muted">Matches</div>
                      <div className="tabular-nums font-mono mt-0.5 text-xl font-semibold text-white">
                        {currentPlayer.stats.matches}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-stage-muted">
                        {currentPlayer.role === 'BOWL' ? 'Wickets' : 'Runs'}
                      </div>
                      <div className="tabular-nums font-mono mt-0.5 text-xl font-semibold text-white">
                        {currentPlayer.role === 'BOWL'
                          ? currentPlayer.stats.wickets
                          : currentPlayer.stats.runs.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-stage-muted">
                        {currentPlayer.role === 'BOWL' ? 'Economy' : 'Strike Rate'}
                      </div>
                      <div className="tabular-nums font-mono mt-0.5 text-xl font-semibold text-white">
                        {currentPlayer.role === 'BOWL'
                          ? currentPlayer.stats.economy.toFixed(1)
                          : currentPlayer.stats.strikeRate.toFixed(1)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-stage-muted">Past Teams</div>
                      <div className="mt-1 text-sm font-semibold text-stage-muted">
                        {currentPlayer.franchises.join(' · ')}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="py-12 text-center text-stage-muted">Preparing next lot...</div>
              )}

              {/* Live Bid Bar + Timer */}
              <div className="mt-6 rounded-xl bg-white/[0.08] p-5 backdrop-blur-sm">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-xs font-medium text-stage-muted">
                      {hasBid ? 'Current Highest Bid' : 'Opening Bid'}
                    </div>
                    <div
                      key={bidPulseKey}
                      className="animate-bid-pulse font-display tabular-nums mt-0.5 text-5xl font-bold leading-none text-stage-gold"
                    >
                      {formatLakhsToCrores(room.currentBidLakhs)}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {room.currentBidderTeam ? (
                      <>
                        <TeamCrest teamCode={room.currentBidderTeam} size="md" />
                        <div>
                          <div className="text-xs text-stage-muted">Leading</div>
                          <div className="font-semibold text-white">
                            {FRANCHISE_MAP[room.currentBidderTeam].name}
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="text-sm text-stage-muted">No bids yet</div>
                    )}
                  </div>

                  <div className="text-left sm:text-right">
                    <div className="text-xs text-stage-muted">
                      {room.phase === 'PAUSED'
                        ? 'Paused'
                        : room.timerRemainingSec <= 1
                          ? 'Going twice...'
                          : room.timerRemainingSec <= 3
                            ? 'Going once...'
                            : 'Gavel Clock'}
                    </div>
                    <div
                      className={`tabular-nums font-mono text-3xl font-semibold ${
                        timerUrgent ? 'text-[#FF8A8A]' : 'text-white'
                      }`}
                    >
                      {room.timerRemainingSec}s
                    </div>
                  </div>
                </div>

                <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full transition-all duration-300 ${
                      timerUrgent ? 'bg-[#EF4444]' : 'bg-[#7AD9B3]'
                    }`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
              </div>

              {/* RTM Decision Banner */}
              {room.phase === 'RTM_DECISION' && room.pendingRtm && (
                <div className="mt-5 flex flex-col gap-4 rounded-xl bg-gold/25 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-xs font-semibold text-stage-gold">
                      Right to Match · Previous Franchise · {room.pendingRtm.remainingSec}s left
                    </div>
                    <div className="font-display mt-1 text-2xl font-bold text-white">
                      {FRANCHISE_MAP[room.pendingRtm.rtmTeam].name} can match{' '}
                      {formatLakhsToCrores(room.pendingRtm.amountLakhs)} for{' '}
                      {room.pendingRtm.player.name}
                    </div>
                    <div className="mt-0.5 text-xs text-[#E5E9E7]">
                      Winning bid held by {FRANCHISE_MAP[room.pendingRtm.winningTeam].name}
                    </div>
                  </div>

                  {myTeam?.teamCode === room.pendingRtm.rtmTeam ? (
                    <div className="flex shrink-0 flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() => onRtmDecision(true)}
                        className="cursor-pointer rounded-xl bg-[#F5C55B] px-5 py-2.5 text-sm font-bold text-[#0E1F1A] hover:bg-[#FDE047]"
                      >
                        Use RTM Card
                      </button>
                      <button
                        type="button"
                        onClick={() => onRtmDecision(false)}
                        className="cursor-pointer rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
                      >
                        Pass
                      </button>
                    </div>
                  ) : (
                    <div className="shrink-0 text-xs font-medium text-stage-gold">
                      Waiting on {room.pendingRtm.rtmTeam}...
                    </div>
                  )}
                </div>
              )}

              {/* SOLD / UNSOLD Banner */}
              {(room.phase === 'SOLD' || room.phase === 'UNSOLD') && room.lastSale && (
                <div
                  className={`animate-gavel-slam mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl p-5 ${
                    room.lastSale.status === 'SOLD' ? 'bg-accent/45' : 'bg-crimson/35'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <PlayerAvatar
                      playerId={room.lastSale.player.id}
                      name={room.lastSale.player.name}
                      role={room.lastSale.player.role}
                      size="lg"
                    />
                    {room.lastSale.teamCode ? (
                      <TeamCrest teamCode={room.lastSale.teamCode} size="md" />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-crimson/30 text-[#FCA5A5]">
                        <Gavel className="h-5 w-5" />
                      </div>
                    )}
                    <div>
                      <div
                        className={`font-display text-3xl font-bold tracking-wide ${
                          room.lastSale.status === 'SOLD' ? 'text-stage-highlight' : 'text-[#FCA5A5]'
                        }`}
                      >
                        {room.lastSale.status === 'SOLD'
                          ? `${room.lastSale.viaRtm ? 'RTM TO' : 'SOLD TO'} ${room.lastSale.teamCode}`
                          : 'UNSOLD'}
                      </div>
                      <div className="text-sm text-white">
                        {room.lastSale.player.name}
                        {room.lastSale.status === 'SOLD' &&
                          ` · ${formatLakhsToCrores(room.lastSale.amountLakhs)}`}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs text-stage-muted">Next player coming up...</div>
                </div>
              )}

              {/* Bidding Action Paddle */}
              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  {userHoldsBid ? (
                    <div className="inline-flex min-h-[50px] items-center gap-2.5 rounded-xl bg-white/15 px-6 text-base font-bold text-white ring-1 ring-stage-highlight/60">
                      <Check className="h-5 w-5 stroke-[2.8] text-stage-highlight" />
                      <span>You hold the bid ({formatLakhsToCrores(room.currentBidLakhs)})</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!myBidEligibility.canBid}
                      onClick={() => onBid()}
                      className="cursor-pointer inline-flex min-h-[50px] items-center gap-2.5 whitespace-nowrap rounded-xl bg-accent px-7 text-base font-bold text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-white/12 disabled:text-[#8CA097]"
                    >
                      <Gavel className="h-5 w-5" />
                      <span>
                        Raise to {formatLakhsToCrores(nextBidLakhs)}
                        {nextIncrement > 0 ? ` (+${formatCompactCurrency(nextIncrement)})` : ''}
                      </span>
                    </button>
                  )}

                  {!userHoldsBid && myBidEligibility.canBid && myTeam && (() => {
                    const slotsAfter = Math.max(0, myTeam.minSquad - myTeam.players.length - 1);
                    const maxAllowed = myTeam.purseLakhs - slotsAfter * 30;
                    return (
                      <>
                        {quickJump1 <= maxAllowed && (
                          <button
                            type="button"
                            onClick={() => onBid(quickJump1)}
                            className="cursor-pointer whitespace-nowrap rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                          >
                            +₹50L ({formatLakhsToCrores(quickJump1)})
                          </button>
                        )}
                      </>
                    );
                  })()}
                </div>

                <div className="text-xs text-stage-muted">
                  {userHoldsBid ? (
                    <span className="font-semibold text-stage-highlight">Waiting for rival bid</span>
                  ) : myBidEligibility.canBid ? (
                    <span>
                      Press <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-white">Space</kbd> or <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-white">B</kbd> to bid
                    </span>
                  ) : (
                    <span>{myBidEligibility.reason}</span>
                  )}
                </div>
              </div>

              {/* Quick Reaction Bar & Awards */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/12 pt-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_REACTIONS.map((r) => (
                    <button
                      key={r.label}
                      type="button"
                      onClick={() => onSendReaction(r.emoji, r.label)}
                      title={`React ${r.label}`}
                      className="cursor-pointer rounded-lg bg-white/10 px-2.5 py-1 text-xs text-white transition-colors hover:bg-white/20"
                    >
                      <span className="mr-1">{r.emoji}</span>
                      <span className="hidden sm:inline">{r.label}</span>
                    </button>
                  ))}
                </div>

                {awards.mostExpensive && (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-stage-muted">
                    <span>
                      Top Buy:{' '}
                      <strong className="text-white">{awards.mostExpensive.name}</strong>{' '}
                      <span className="font-mono text-stage-gold">
                        {formatLakhsToCrores(awards.mostExpensive.priceLakhs)}
                      </span>
                    </span>
                    {awards.steal && awards.steal.playerId !== awards.mostExpensive.playerId && (
                      <span>
                        Steal:{' '}
                        <strong className="text-stage-highlight">{awards.steal.name}</strong>{' '}
                        <span className="font-mono">
                          {formatLakhsToCrores(awards.steal.priceLakhs)}
                        </span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Bid Tape / Chat / My Squad Panel */}
          <section className="rounded-2xl bg-surface p-4 shadow-[0_2px_12px_rgba(18,24,22,0.06)] sm:p-5">
            <div className="no-scrollbar flex w-full items-center gap-1 overflow-x-auto rounded-lg bg-subtle p-1 sm:w-fit">
              {[
                { id: 'feed' as const, label: 'Bid Tape' },
                { id: 'chat' as const, label: `Chat (${room.chat.length})` },
                {
                  id: 'mysquad' as const,
                  label: myTeam ? `My Squad (${myTeam.players.length})` : 'My Squad',
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSideTab(tab.id)}
                  className={`cursor-pointer flex-1 sm:flex-initial min-h-[38px] whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    sideTab === tab.id
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {sideTab === 'feed' && (
              <div className="mt-4 max-h-60 space-y-2 overflow-y-auto pr-1 text-sm">
                {room.bidLog.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-3 border-b border-divider pb-2"
                  >
                    <div className="min-w-0">
                      {entry.type === 'SYSTEM' ? (
                        <span className="text-xs text-muted">{entry.message}</span>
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
                      <span className="tabular-nums font-mono shrink-0 text-xs font-semibold text-ink">
                        {formatLakhsToCrores(entry.amountLakhs)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {sideTab === 'chat' && (
              <div className="mt-4">
                <div className="max-h-48 space-y-2 overflow-y-auto pr-1 text-sm">
                  {room.chat.map((c) => (
                    <div key={c.id}>
                      <span className="font-semibold text-accent-text">
                        {c.teamCode ? `${c.teamCode} · ` : ''}
                        {c.senderName}:
                      </span>{' '}
                      <span className="text-ink">{c.text}</span>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleChatSubmit} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    maxLength={200}
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Send a message..."
                    className="w-full rounded-lg border border-input-line bg-surface px-3 py-2 text-base sm:text-sm text-ink placeholder-placeholder focus:border-accent focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Send message"
                    className="cursor-pointer rounded-lg bg-accent p-2.5 text-accent-ink hover:bg-accent-hover"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            )}

            {sideTab === 'mysquad' && (
              <div className="mt-4">
                {!myTeam ? (
                  <p className="text-sm text-muted">
                    You are spectating. Claim a team seat from the right rail to bid.
                  </p>
                ) : myTeam.players.length === 0 ? (
                  <p className="text-sm text-muted">
                    No players bought yet. Remaining purse:{' '}
                    <span className="font-mono font-semibold text-accent-text">
                      {formatLakhsToCrores(myTeam.purseLakhs)}
                    </span>
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {myTeam.players.map((p) => (
                      <div
                        key={p.playerId}
                        className="flex items-center justify-between gap-2.5 rounded-xl bg-canvas px-3 py-2 text-sm"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-ink">{p.name}</div>
                            <div className="text-xs text-muted">
                              {p.role} {p.overseas ? '· OS' : ''}
                            </div>
                          </div>
                        </div>
                        <span className="tabular-nums font-mono shrink-0 text-xs font-semibold text-accent-text">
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

        {/* Right Rail: Franchise Purses */}
        <aside className="rounded-2xl bg-surface p-5 shadow-[0_2px_12px_rgba(18,24,22,0.06)] lg:col-span-4">
          <div className="flex items-center justify-between border-b border-subtle pb-3.5">
            <h2 className="font-display flex items-center gap-2 text-2xl font-bold text-ink">
              <Users className="h-5 w-5 text-accent-text" />
              Franchise Purses
            </h2>
            <span className="text-xs text-muted">Click to inspect</span>
          </div>

          <div className="mt-3 space-y-2">
            {room.teams.map((team) => {
              const isMine = team.sessionId === sessionId;
              const isLeading = room.currentBidderTeam === team.teamCode;
              const overseas = team.players.filter((p) => p.overseas).length;
              const pursePct =
                team.initialPurseLakhs > 0
                  ? Math.round((team.purseLakhs / team.initialPurseLakhs) * 100)
                  : 0;

              return (
                <button
                  key={team.teamCode}
                  type="button"
                  onClick={() => setInspectTeamCode(team.teamCode)}
                  className={`cursor-pointer w-full rounded-xl border p-3 text-left transition-colors ${
                    isLeading
                      ? 'border-gold bg-gold-soft'
                      : isMine
                        ? 'border-accent bg-accent-soft'
                        : 'border-subtle bg-surface-alt hover:border-input-line'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <TeamCrest teamCode={team.teamCode} size="xs" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-ink">
                          {team.teamCode}
                          {isMine && (
                            <span className="ml-1.5 text-[11px] font-semibold text-accent-text">
                              You
                            </span>
                          )}
                          {isLeading && (
                            <span className="ml-1.5 text-[11px] font-semibold text-gold">
                              Bid
                            </span>
                          )}
                        </div>
                        <div className="truncate text-xs text-muted">{team.managerName}</div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <div className="tabular-nums font-mono text-sm font-semibold text-ink">
                        {formatLakhsToCrores(team.purseLakhs)}
                      </div>
                      <div className="tabular-nums font-mono text-[11px] text-muted">
                        {team.players.length}/{team.maxSquad} · {overseas}/{team.maxOverseas} OS
                        {room.settings.enableRtm && team.rtmRemaining > 0 && (
                          <span className="ml-1 font-semibold text-gold">· {team.rtmRemaining} RTM</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-subtle">
                    <div
                      className="h-full bg-accent"
                      style={{ width: `${pursePct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
      </div>

      {/* Squad Inspector Modal */}
      {inspectedTeam && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#121816]/55 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
          onClick={() => setInspectTeamCode(null)}
        >
          <div
            className="animate-sheet-up max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-surface p-5 shadow-[0_24px_60px_rgba(18,24,22,0.22)] sm:rounded-2xl sm:p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-input-line sm:hidden" />
            <div className="flex items-start justify-between gap-4 border-b border-subtle pb-4">
              <div className="flex items-center gap-3">
                <TeamCrest teamCode={inspectedTeam.teamCode} size="md" />
                <div>
                  <h3 className="font-display text-2xl font-bold text-ink">
                    {FRANCHISE_MAP[inspectedTeam.teamCode].name}
                  </h3>
                  <div className="text-xs text-muted">
                    {formatLakhsToCrores(inspectedTeam.purseLakhs)} remaining ·{' '}
                    {inspectedTeam.players.length} players
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectTeamCode(null)}
                aria-label="Close squad inspector"
                className="cursor-pointer rounded-full p-2 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {inspectedTeam.players.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted">
                <Shield className="mx-auto mb-2 h-8 w-8 text-placeholder" />
                No signings yet.
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-divider text-sm">
                {inspectedTeam.players.map((p) => (
                  <li key={p.playerId} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-ink">
                          {p.name}{' '}
                          {p.overseas && (
                            <span className="ml-1 text-[10px] font-semibold text-gold">OS</span>
                          )}
                        </div>
                        <div className="text-xs text-muted">
                          {ROLE_LABELS[p.role]} · {p.country}
                        </div>
                      </div>
                    </div>
                    <span className="tabular-nums font-mono shrink-0 font-semibold text-accent-text">
                      {formatLakhsToCrores(p.priceLakhs)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {inspectedTeam.isAI && !myTeam && (
              <button
                type="button"
                onClick={() => {
                  onClaimTeam(inspectedTeam.teamCode);
                  setInspectTeamCode(null);
                }}
                className="cursor-pointer mt-5 w-full rounded-xl bg-accent py-2.5 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
              >
                Claim {inspectedTeam.teamCode} Seat
              </button>
            )}
          </div>
        </div>
      )}

      {/* Dramatic Hammer Down Overlay (SOLD / RTM / UNSOLD) */}
      {(room.phase === 'SOLD' || room.phase === 'UNSOLD') && room.lastSale && (
        <HammerDownOverlay lastSale={room.lastSale} phase={room.phase} />
      )}

      <QueueDrawerModal open={queueOpen} room={room} onClose={() => setQueueOpen(false)} />

      {myTeam && (
        <TradeModal
          open={tradeOpen}
          room={room}
          myTeam={myTeam}
          onClose={() => setTradeOpen(false)}
          onProposeTrade={onProposeTrade}
          onRespondTrade={onRespondTrade}
        />
      )}
    </main>
  );
};
