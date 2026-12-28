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
        <div className="flex flex-col gap-5 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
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
                  <span className="text-[#F59E0B]">RTM On</span>
                </>
              )}
              {room.settings.enforceMin18Rule && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#F87171]">18-Min DQ</span>
                </>
              )}
            </div>
            <h1 className="font-display mt-1 text-4xl font-bold tracking-wide text-[#F8FAFC]">
              {room.roomName}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleCopyCode}
              className="cursor-pointer inline-flex items-center gap-2 rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-2 font-mono text-sm font-semibold tracking-widest text-[#F59E0B] transition-colors hover:bg-[#F59E0B]/20"
            >
              {room.roomId}
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] px-3.5 py-2 text-sm text-[#CBD5E1] transition-colors hover:bg-white/[0.05]"
            >
              <LogOut className="h-4 w-4" />
              Leave
            </button>
          </div>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
                Claim Your Franchise Paddle
              </h2>
              <span className="text-xs text-[#94A3B8]">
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
                    className={`flex items-center justify-between gap-3 rounded-lg border p-4 transition-colors ${
                      isMine
                        ? 'border-[#F59E0B] bg-[#F59E0B]/10'
                        : 'border-white/[0.08] bg-[#111A2E]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <TeamCrest teamCode={slot.teamCode} size="md" />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#F8FAFC]">{franchise.name}</div>
                        <div className="mt-0.5 text-xs text-[#94A3B8]">
                          {isMine
                            ? 'Your seat'
                            : slot.isAI
                              ? room.settings.includeAiPlayers
                                ? `AI · ${slot.managerName}`
                                : 'Open seat (No AI)'
                              : `Manager · ${slot.managerName}`}
                          {slot.players.length > 0 && (
                            <span className="ml-1.5 text-[#10B981]">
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
                        className="cursor-pointer whitespace-nowrap shrink-0 rounded-md border border-white/[0.15] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.06]"
                      >
                        Switch
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={takenByOther}
                        onClick={() => onClaimTeam(slot.teamCode)}
                        className="cursor-pointer whitespace-nowrap shrink-0 rounded-md bg-white/[0.08] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] transition-colors hover:bg-[#F59E0B] hover:text-[#0B1120] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {takenByOther ? 'Taken' : 'Claim'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Host Lobby Controls: Retentions & Custom Player */}
            {(isHost || humanCount <= 1) && (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {isHost && isIplFormat && (
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#111A2E] px-4 py-3 text-sm text-[#CBD5E1]">
                    <span>Pre-Auction Retentions (2/team)</span>
                    <input
                      type="checkbox"
                      checked={room.settings.enableRetentions}
                      onChange={(e) => onToggleRetentions(e.target.checked)}
                      className="h-4 w-4 accent-[#F59E0B]"
                    />
                  </label>
                )}
                {isHost && !room.settings.isPublic && (
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#111A2E] px-4 py-3 text-sm text-[#CBD5E1]">
                    <span>AI players for empty seats</span>
                    <input
                      type="checkbox"
                      checked={room.settings.includeAiPlayers}
                      onChange={(e) => onToggleAiPlayers(e.target.checked)}
                      className="h-4 w-4 accent-[#F59E0B]"
                    />
                  </label>
                )}
                {isHost && (
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#111A2E] px-4 py-3 text-sm text-[#CBD5E1]">
                    <span>18-player minimum rule (&lt;18 = DQ)</span>
                    <input
                      type="checkbox"
                      checked={room.settings.enforceMin18Rule}
                      onChange={(e) => onToggleMin18Rule(e.target.checked)}
                      className="h-4 w-4 accent-[#F59E0B]"
                    />
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => setShowLobbyCustom((v) => !v)}
                  className="cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.08] bg-[#111A2E] px-4 py-3 text-sm font-medium text-[#CBD5E1] hover:border-[#F59E0B]/50 hover:text-[#F59E0B]"
                >
                  <Plus className="h-4 w-4" />
                  Add Custom Player ({room.customPlayers.length})
                </button>
              </div>
            )}

            {showLobbyCustom && (
              <form
                onSubmit={handleAddLobbyCustom}
                className="mt-3 grid gap-2.5 rounded-lg border border-white/[0.08] bg-[#111A2E] p-4 sm:grid-cols-5"
              >
                <input
                  type="text"
                  maxLength={32}
                  value={cpName}
                  onChange={(e) => setCpName(e.target.value)}
                  placeholder="Player name"
                  className="rounded-md border border-white/[0.1] bg-[#0B1120] px-3 py-2 text-base sm:text-xs text-white placeholder-[#64748B] focus:border-[#F59E0B] focus:outline-none sm:col-span-2"
                />
                <input
                  type="text"
                  maxLength={24}
                  value={cpCountry}
                  onChange={(e) => setCpCountry(e.target.value)}
                  placeholder="Country"
                  className="rounded-md border border-white/[0.1] bg-[#0B1120] px-3 py-2 text-base sm:text-xs text-white placeholder-[#64748B] focus:border-[#F59E0B] focus:outline-none"
                />
                <select
                  value={cpRole}
                  onChange={(e) => setCpRole(e.target.value as PlayerRole)}
                  className="rounded-md border border-white/[0.1] bg-[#0B1120] px-2.5 py-2 text-base sm:text-xs text-white focus:border-[#F59E0B] focus:outline-none"
                >
                  <option value="BAT">BAT</option>
                  <option value="BOWL">BOWL</option>
                  <option value="AR">AR</option>
                  <option value="WK">WK</option>
                </select>
                <button
                  type="submit"
                  disabled={!cpName.trim()}
                  className="cursor-pointer rounded-md bg-[#F59E0B] px-3 py-2 text-xs font-semibold text-[#0B1120] hover:bg-[#FBBF24] disabled:opacity-40"
                >
                  Add
                </button>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#94A3B8] sm:col-span-5">
                  <label className="flex items-center gap-1.5">
                    Base
                    <select
                      value={cpBaseLakhs}
                      onChange={(e) => setCpBaseLakhs(Number(e.target.value))}
                      className="rounded border border-white/[0.1] bg-[#0B1120] px-2 py-1 text-base sm:text-xs text-white"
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
                      className="w-16 rounded border border-white/[0.1] bg-[#0B1120] px-2 py-1 font-mono text-base sm:text-xs text-white"
                    />
                  </label>
                </div>
              </form>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#111A2E] p-5">
              <div className="text-sm text-[#CBD5E1]">
                {myTeam
                  ? room.settings.includeAiPlayers
                    ? `Ready as ${FRANCHISE_MAP[myTeam.teamCode].name}. Unclaimed seats are run by smart AI managers.`
                    : `Ready as ${FRANCHISE_MAP[myTeam.teamCode].name}. Unclaimed seats stay empty (humans only).`
                  : 'Claim a franchise above to join the bidding table (or spectate).'}
              </div>
              {isHost || humanCount <= 1 ? (
                <button
                  type="button"
                  onClick={onStartAuction}
                  className="cursor-pointer inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[#F59E0B] px-6 py-3 text-sm font-semibold text-[#0B1120] transition-colors hover:bg-[#FBBF24]"
                >
                  <Gavel className="h-4 w-4" />
                  Start Auction
                </button>
              ) : (
                <span className="text-sm font-medium text-[#F59E0B]">
                  Waiting for host to start...
                </span>
              )}
            </div>
          </div>

          <aside className="flex flex-col rounded-xl border border-white/[0.08] bg-[#111A2E] p-5 lg:col-span-4">
            <h3 className="font-display text-xl font-bold text-[#F8FAFC]">Lobby Chat</h3>
            <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1 min-h-[240px] max-h-[380px]">
              {room.chat.map((c) => (
                <div key={c.id} className="text-sm">
                  <span className="font-semibold text-[#F59E0B]">
                    {c.teamCode ? `${c.teamCode} · ` : ''}
                    {c.senderName}:
                  </span>{' '}
                  <span className="text-[#CBD5E1]">{c.text}</span>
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
                className="w-full rounded-md border border-white/[0.1] bg-[#0B1120] px-3 py-2 text-base sm:text-sm text-white placeholder-[#64748B] focus:border-[#F59E0B] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="cursor-pointer rounded-md bg-[#F59E0B] p-2.5 text-[#0B1120] hover:bg-[#FBBF24]"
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
        <div className="rounded-xl border border-white/[0.08] bg-[#111A2E] p-5 sm:p-10">
          <div className="text-center">
            <div className="text-xs font-medium text-[#F59E0B]">Main Pool Complete</div>
            <h1 className="font-display mt-2 text-4xl font-bold text-[#F8FAFC]">
              Accelerated Unsold Round
            </h1>
            <p className="mt-3 text-sm text-[#CBD5E1]">
              <span className="tabular-nums font-mono font-semibold text-white">
                {room.unsoldIds.length}
              </span>{' '}
              unsold player{room.unsoldIds.length === 1 ? '' : 's'} can return to the ring.
              {isHost && ' Select the players you want to nominate for the final round.'}
            </p>
          </div>

          {room.unsoldIds.length > 0 && (
            <div className="mt-6 max-h-72 overflow-y-auto rounded-lg border border-white/[0.07] bg-[#0B1120] p-3">
              {isHost && (
                <div className="mb-2 flex items-center justify-between px-2 text-xs text-[#94A3B8]">
                  <span>{selectedUnsoldIds.length} nominated</span>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedUnsoldIds(room.unsoldIds)}
                      className="cursor-pointer hover:text-[#F59E0B]"
                    >
                      Select all
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedUnsoldIds([])}
                      className="cursor-pointer hover:text-[#F59E0B]"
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
                      className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
                        isHost ? 'cursor-pointer' : ''
                      } ${
                        checked
                          ? 'border-[#F59E0B]/50 bg-[#F59E0B]/10 text-[#F8FAFC]'
                          : 'border-white/[0.05] text-[#94A3B8]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isHost && (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleUnsold(id)}
                            className="h-3.5 w-3.5 accent-[#F59E0B]"
                          />
                        )}
                        <span className="truncate font-medium">{p.name}</span>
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
                  className="cursor-pointer rounded-md bg-[#F59E0B] px-6 py-3 text-sm font-semibold text-[#0B1120] hover:bg-[#FBBF24] disabled:opacity-40"
                >
                  Start Accelerated Round ({selectedUnsoldIds.length})
                </button>
                <button
                  type="button"
                  onClick={onEndAuction}
                  className="cursor-pointer rounded-md border border-white/[0.15] px-5 py-3 text-sm font-semibold text-[#CBD5E1] hover:bg-white/[0.06]"
                >
                  Finish &amp; Evaluate Squads
                </button>
              </>
            ) : (
              <p className="text-sm text-[#F59E0B]">Waiting for host decision...</p>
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
        <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#F59E0B]">
              <Trophy className="h-3.5 w-3.5" />
              <span>Final Standings · {room.roomName}</span>
            </div>
            <h1 className="font-display mt-1 text-4xl font-bold tracking-wide text-[#F8FAFC] sm:text-5xl">
              Auction Complete
            </h1>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onPlayAgain}
              className="cursor-pointer whitespace-nowrap rounded-md bg-[#F59E0B] px-5 py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#FBBF24]"
            >
              New Auction
            </button>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="cursor-pointer whitespace-nowrap rounded-md border border-white/[0.15] px-4 py-2.5 text-sm font-medium text-[#CBD5E1] hover:bg-white/[0.05]"
            >
              Back Home
            </button>
          </div>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          {/* Rankings Table */}
          <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-[#111A2E] lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-5 py-4">
              <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
                Franchise Power Rankings
              </h2>
              <span className="text-xs text-[#94A3B8]">
                {room.settings.enforceMin18Rule ? (
                  <>
                    Rule: &lt;18 players = <strong className="text-[#F87171]">DQ</strong>
                  </>
                ) : (
                  'Relaxed squad limit (no DQ)'
                )}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="border-b border-white/[0.06] text-xs text-[#94A3B8]">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Franchise</th>
                    <th className="px-4 py-3">Squad</th>
                    <th className="px-4 py-3">Purse Left</th>
                    <th className="px-4 py-3 text-right">Status / Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {rankings.map(({ team, eval: ev }, idx) => {
                    const selected = activeEntry?.team.teamCode === team.teamCode;
                    const isMine = team.sessionId === sessionId;
                    return (
                      <tr
                        key={team.teamCode}
                        onClick={() => setSelectedLeaderboardTeam(team.teamCode)}
                        className={`cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#F59E0B]/10'
                            : ev.disqualified
                              ? 'bg-[#EF4444]/[0.04] hover:bg-[#EF4444]/[0.08]'
                              : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <td className="tabular-nums px-4 py-3.5 font-mono text-[#94A3B8]">
                          {ev.disqualified ? '—' : idx + 1}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <TeamCrest teamCode={team.teamCode} size="xs" />
                            <div>
                              <div
                                className={`font-semibold ${
                                  ev.disqualified ? 'text-[#CBD5E1]' : 'text-[#F8FAFC]'
                                }`}
                              >
                                {FRANCHISE_MAP[team.teamCode].name}
                                {isMine && (
                                  <span className="ml-2 text-xs font-medium text-[#F59E0B]">
                                    You
                                  </span>
                                )}
                                {ev.disqualified && (
                                  <span className="ml-2 inline-flex rounded border border-[#EF4444]/40 bg-[#EF4444]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F87171]">
                                    DQ
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-[#94A3B8]">{team.managerName}</div>
                            </div>
                          </div>
                        </td>
                        <td
                          className={`tabular-nums px-4 py-3.5 font-mono ${
                            ev.disqualified ? 'text-[#F87171]' : 'text-[#CBD5E1]'
                          }`}
                        >
                          {room.settings.enforceMin18Rule
                            ? `${team.players.length}/18`
                            : `${team.players.length}/${team.maxSquad}`}{' '}
                          ({ev.counts.overseas} OS)
                        </td>
                        <td className="tabular-nums px-4 py-3.5 font-mono text-[#10B981]">
                          {formatLakhsToCrores(team.purseLakhs)}
                        </td>
                        <td className="tabular-nums px-4 py-3.5 text-right font-mono font-semibold">
                          {ev.disqualified ? (
                            <span className="text-xs font-bold text-[#F87171]">Disqualified</span>
                          ) : (
                            <span className="text-[#F59E0B]">
                              {ev.overallScore}{' '}
                              <span className="ml-1 text-xs text-[#94A3B8]">{ev.grade}</span>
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

          {/* Selected Franchise Playing XI */}
          {activeEntry && (
            <div className="min-w-0 rounded-xl border border-white/[0.08] bg-[#111A2E] p-4 sm:p-6 lg:col-span-5">
              <div className="flex items-center gap-3 border-b border-white/[0.07] pb-4">
                <TeamCrest teamCode={activeEntry.team.teamCode} size="md" />
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                    {FRANCHISE_MAP[activeEntry.team.teamCode].name}
                  </h3>
                  <div className="text-xs text-[#94A3B8]">
                    Best XI ({activeEntry.eval.playingXI.length}/11) ·{' '}
                    {activeEntry.eval.disqualified ? (
                      <span className="font-semibold text-[#F87171]">Disqualified (DQ)</span>
                    ) : (
                      `Grade ${activeEntry.eval.grade}`
                    )}
                  </div>
                </div>
              </div>

              {activeEntry.eval.disqualified && (
                <div className="mt-4 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/12 px-4 py-3 text-xs font-medium text-[#FCA5A5]">
                  Disqualified: minimum 18 players required at the end of the auction (
                  {activeEntry.team.players.length}/18 signed).
                </div>
              )}

              <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-md bg-[#0B1120] p-3">
                  <div className="tabular-nums font-mono text-xl font-semibold text-[#F8FAFC]">
                    {activeEntry.eval.battingRating}
                  </div>
                  <div className="text-xs text-[#94A3B8]">Batting</div>
                </div>
                <div className="rounded-md bg-[#0B1120] p-3">
                  <div className="tabular-nums font-mono text-xl font-semibold text-[#F8FAFC]">
                    {activeEntry.eval.bowlingRating}
                  </div>
                  <div className="text-xs text-[#94A3B8]">Bowling</div>
                </div>
                <div className="rounded-md bg-[#0B1120] p-3">
                  <div className="tabular-nums font-mono text-xl font-semibold text-[#F59E0B]">
                    {activeEntry.eval.balanceScore}
                  </div>
                  <div className="text-xs text-[#94A3B8]">Balance</div>
                </div>
              </div>

              <div className="mt-5">
                <h4 className="text-xs font-semibold text-[#94A3B8]">Optimal Playing XI</h4>
                {activeEntry.eval.playingXI.length === 0 ? (
                  <p className="mt-2 text-sm text-[#64748B]">No players acquired.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-white/[0.05] text-sm">
                    {activeEntry.eval.playingXI.map((p, idx) => (
                      <li key={p.playerId} className="flex items-center justify-between py-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="tabular-nums w-5 font-mono text-xs text-[#64748B]">
                            {idx + 1}.
                          </span>
                          <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="xs" />
                          <span className="truncate font-medium text-[#F8FAFC]">{p.name}</span>
                          {p.overseas && (
                            <span className="text-[10px] font-semibold text-[#F59E0B]">OS</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 shrink-0 text-xs">
                          <span className="text-[#94A3B8]">{p.role}</span>
                          <span className="tabular-nums font-mono text-[#10B981]">
                            {formatLakhsToCrores(p.priceLakhs)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {activeEntry.eval.bench.length > 0 && (
                <div className="mt-5 border-t border-white/[0.07] pt-4">
                  <h4 className="text-xs font-semibold text-[#94A3B8]">
                    Bench ({activeEntry.eval.bench.length})
                  </h4>
                  <div className="mt-2 space-y-1 text-xs text-[#CBD5E1]">
                    {activeEntry.eval.bench.map((p) => (
                      <div key={p.playerId} className="flex justify-between">
                        <span>
                          {p.name} · {p.role}
                        </span>
                        <span className="tabular-nums font-mono text-[#94A3B8]">
                          {formatLakhsToCrores(p.priceLakhs)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(activeEntry.eval.strengths.length > 0 || activeEntry.eval.gaps.length > 0) && (
                <div className="mt-5 border-t border-white/[0.07] pt-4 text-xs space-y-1.5">
                  {activeEntry.eval.strengths.map((s) => (
                    <div key={s} className="text-[#10B981]">
                      + {s}
                    </div>
                  ))}
                  {activeEntry.eval.gaps.map((g) => (
                    <div key={g} className="text-[#F59E0B]">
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

      {/* Desktop Broadcast Layout */}
      <div className="hidden md:block">
      {/* Compact Room Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-bold tracking-wide text-[#F8FAFC]">
            {room.roomName}
          </h1>
          <button
            type="button"
            onClick={handleCopyCode}
            className="cursor-pointer inline-flex items-center gap-1.5 font-mono text-xs font-medium tracking-wider text-[#F59E0B] hover:text-[#FBBF24]"
            title="Copy room code"
          >
            {room.roomId}
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
          <span className="text-xs text-[#94A3B8]">
            {connected ? 'Live' : 'Reconnecting...'} · Lot{' '}
            <span className="tabular-nums font-mono text-[#CBD5E1]">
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
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-l-md border px-2.5 py-2 text-xs font-medium transition-colors ${
                  voiceOn
                    ? 'border-[#F59E0B]/50 bg-[#F59E0B]/12 text-[#F59E0B] hover:bg-[#F59E0B]/20'
                    : 'border-white/[0.1] text-[#94A3B8] hover:bg-white/[0.06] hover:text-white'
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
                className="cursor-pointer rounded-r-md border border-l-0 border-white/[0.1] px-2 py-2 text-xs text-[#CBD5E1] transition-colors hover:bg-white/[0.06]"
              >
                ▾
              </button>

              {voiceMenuOpen && (
                <div className="absolute right-0 top-11 z-40 w-64 rounded-lg border border-white/[0.12] bg-[#111A2E] p-3 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-white/[0.07] pb-2">
                    <span className="text-xs font-semibold text-[#F8FAFC]">Auctioneer Voice</span>
                    <button
                      type="button"
                      onClick={speakVoicePreview}
                      className="cursor-pointer text-[11px] font-medium text-[#F59E0B] hover:text-[#FBBF24]"
                    >
                      Test voice
                    </button>
                  </div>
                  {voices.length === 0 ? (
                    <p className="mt-2.5 text-xs text-[#94A3B8]">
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
                            className={`cursor-pointer flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors ${
                              active
                                ? 'bg-[#F59E0B]/15 text-[#F59E0B]'
                                : 'text-[#CBD5E1] hover:bg-white/[0.05]'
                            }`}
                          >
                            <span className="truncate">{v.name}</span>
                            <span className="shrink-0 font-mono text-[10px] opacity-75">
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
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] px-2.5 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.06]"
          >
            <ListOrdered className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Queue</span>
          </button>

          {myTeam && (
            <button
              type="button"
              onClick={() => setTradeOpen(true)}
              title="Franchise trade desk"
              className={`cursor-pointer relative inline-flex items-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-medium transition-colors ${
                incomingTradesCount > 0
                  ? 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-[#F59E0B]'
                  : 'border-white/[0.1] text-[#CBD5E1] hover:bg-white/[0.06]'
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
            className={`cursor-pointer rounded-md border p-2 transition-colors ${
              ambienceOn
                ? 'border-[#10B981]/50 bg-[#10B981]/12 text-[#10B981]'
                : 'border-white/[0.1] text-[#94A3B8] hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Radio className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            title={muted ? 'Sound effects muted' : 'Sound effects on'}
            className="cursor-pointer rounded-md border border-white/[0.1] p-2 text-[#CBD5E1] transition-colors hover:bg-white/[0.06]"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {isHost && (
            <>
              {room.phase === 'PAUSED' ? (
                <button
                  type="button"
                  onClick={onResume}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-md bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-[#0B1120] hover:bg-[#34D399]"
                >
                  <Play className="h-3.5 w-3.5" />
                  Resume
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPause}
                  disabled={room.phase !== 'LIVE'}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.05] disabled:opacity-40"
                >
                  <Pause className="h-3.5 w-3.5" />
                  Pause
                </button>
              )}
              <button
                type="button"
                onClick={onSkip}
                disabled={room.phase !== 'LIVE' && room.phase !== 'PAUSED'}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.05] disabled:opacity-40"
              >
                <SkipForward className="h-3.5 w-3.5" />
                Gavel Now
              </button>
              <button
                type="button"
                onClick={onEndAuction}
                className="cursor-pointer rounded-md border border-white/[0.12] px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:border-[#EF4444]/60 hover:text-[#EF4444]"
              >
                End
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onLeaveRoom}
            className="cursor-pointer rounded-md border border-white/[0.1] px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-white"
          >
            Exit
          </button>
        </div>
      </div>

      {/* Main Broadcast Grid */}
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        {/* Left & Center Stage */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          {/* Active Player Spotlight Card */}
          <section className="relative overflow-hidden rounded-xl border border-white/[0.1] bg-[#111A2E]">
            <div className="absolute inset-0 opacity-35">
              <img
                src={CARD_CREST_BG}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="absolute inset-0 bg-gradient-to-br from-[#0B1120]/70 via-[#111A2E]/85 to-[#0B1120]/95" />

            <div className="relative z-10 p-6 sm:p-8">
              {/* Floating Spectator Reactions Overlay */}
              {reactions.length > 0 && (
                <div className="pointer-events-none absolute right-5 top-5 z-20 flex flex-col items-end gap-1.5">
                  {reactions.slice(-4).map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#0B1120]/90 px-2.5 py-1 text-xs text-[#F8FAFC] shadow-lg backdrop-blur-sm"
                    >
                      <span className="text-base leading-none">{r.emoji}</span>
                      <span className="font-medium">
                        {r.teamCode ? `${r.teamCode}` : r.senderName}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Active Bidding War Banner */}
              {room.phase === 'LIVE' && room.bidWar?.active && (
                <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-[#F59E0B]/50 bg-[#F59E0B]/12 px-4 py-2 text-xs font-semibold text-[#F59E0B]">
                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4" />
                    <span>
                      BIDDING WAR · {room.bidWar.teams[0]} vs {room.bidWar.teams[1]}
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
                        className="ring-1 ring-[#F59E0B]/30"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#F59E0B]">
                          <span>{currentSetLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ROLE_LABELS[currentPlayer.role]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#CBD5E1]">
                            {currentPlayer.country}
                            {currentPlayer.overseas ? ' (Overseas)' : ''}
                          </span>
                        </div>
                        <h2 className="font-display mt-1.5 text-4xl font-bold leading-none tracking-wide text-[#F8FAFC] sm:text-5xl">
                          {currentPlayer.name}
                        </h2>
                        <p className="mt-2 text-sm text-[#CBD5E1]">
                          {currentPlayer.specialty} · {currentPlayer.battingStyle}
                          {currentPlayer.bowlingStyle !== 'None'
                            ? ` · ${currentPlayer.bowlingStyle}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <div className="text-xs text-[#94A3B8]">Base Price</div>
                      <div className="font-display tabular-nums text-3xl font-bold text-[#F8FAFC]">
                        {formatLakhsToCrores(currentPlayer.basePriceLakhs)}
                      </div>
                      <div className="mt-0.5 text-xs text-[#94A3B8]">
                        Age {currentPlayer.age} · Rating {currentPlayer.rating}
                      </div>
                    </div>
                  </div>

                  {/* Player Career Metrics */}
                  <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/[0.1] pt-5 sm:grid-cols-4">
                    <div>
                      <div className="text-xs text-[#94A3B8]">IPL Matches</div>
                      <div className="tabular-nums font-mono mt-0.5 text-xl font-semibold text-[#F8FAFC]">
                        {currentPlayer.stats.matches}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#94A3B8]">
                        {currentPlayer.role === 'BOWL' ? 'Wickets' : 'Runs'}
                      </div>
                      <div className="tabular-nums font-mono mt-0.5 text-xl font-semibold text-[#F8FAFC]">
                        {currentPlayer.role === 'BOWL'
                          ? currentPlayer.stats.wickets
                          : currentPlayer.stats.runs.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#94A3B8]">
                        {currentPlayer.role === 'BOWL' ? 'Economy' : 'Strike Rate'}
                      </div>
                      <div className="tabular-nums font-mono mt-0.5 text-xl font-semibold text-[#F8FAFC]">
                        {currentPlayer.role === 'BOWL'
                          ? currentPlayer.stats.economy.toFixed(1)
                          : currentPlayer.stats.strikeRate.toFixed(1)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#94A3B8]">Past Teams</div>
                      <div className="mt-1 text-sm font-semibold text-[#CBD5E1]">
                        {currentPlayer.franchises.join(' · ')}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="py-12 text-center text-[#94A3B8]">Preparing next lot...</div>
              )}

              {/* Live Bid Bar + Timer */}
              <div className="mt-6 rounded-lg border border-white/[0.1] bg-[#0B1120]/85 p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-xs font-medium text-[#94A3B8]">
                      {hasBid ? 'Current Highest Bid' : 'Opening Bid'}
                    </div>
                    <div
                      key={bidPulseKey}
                      className="animate-bid-pulse font-display tabular-nums mt-0.5 text-5xl font-bold leading-none text-[#F59E0B]"
                    >
                      {formatLakhsToCrores(room.currentBidLakhs)}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {room.currentBidderTeam ? (
                      <>
                        <TeamCrest teamCode={room.currentBidderTeam} size="md" />
                        <div>
                          <div className="text-xs text-[#94A3B8]">Leading</div>
                          <div className="font-semibold text-[#F8FAFC]">
                            {FRANCHISE_MAP[room.currentBidderTeam].name}
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="text-sm text-[#94A3B8]">No bids yet</div>
                    )}
                  </div>

                  <div className="text-left sm:text-right">
                    <div className="text-xs text-[#94A3B8]">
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
                        timerUrgent ? 'text-[#EF4444]' : 'text-[#F8FAFC]'
                      }`}
                    >
                      {room.timerRemainingSec}s
                    </div>
                  </div>
                </div>

                {/* Countdown Progress Bar */}
                <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className={`h-full transition-all duration-300 ${
                      timerUrgent ? 'bg-[#EF4444]' : 'bg-[#F59E0B]'
                    }`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
              </div>

              {/* RTM Decision Banner */}
              {room.phase === 'RTM_DECISION' && room.pendingRtm && (
                <div className="mt-5 flex flex-col gap-4 rounded-lg border border-[#F59E0B]/60 bg-[#F59E0B]/12 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#F59E0B]">
                      Right to Match Card · Previous Franchise · {room.pendingRtm.remainingSec}s left
                    </div>
                    <div className="font-display mt-1 text-2xl font-bold text-[#F8FAFC]">
                      {FRANCHISE_MAP[room.pendingRtm.rtmTeam].name} can match{' '}
                      {formatLakhsToCrores(room.pendingRtm.amountLakhs)} for{' '}
                      {room.pendingRtm.player.name}
                    </div>
                    <div className="mt-0.5 text-xs text-[#CBD5E1]">
                      Winning bid held by {FRANCHISE_MAP[room.pendingRtm.winningTeam].name}
                    </div>
                  </div>

                  {myTeam?.teamCode === room.pendingRtm.rtmTeam ? (
                    <div className="flex flex-wrap gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRtmDecision(true)}
                        className="cursor-pointer rounded-md bg-[#F59E0B] px-5 py-2.5 text-sm font-bold text-[#0B1120] hover:bg-[#FBBF24]"
                      >
                        Use RTM Card
                      </button>
                      <button
                        type="button"
                        onClick={() => onRtmDecision(false)}
                        className="cursor-pointer rounded-md border border-white/[0.2] bg-[#0B1120] px-4 py-2.5 text-sm font-semibold text-[#CBD5E1] hover:text-white"
                      >
                        Pass
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs font-medium text-[#F59E0B] shrink-0">
                      Waiting on {room.pendingRtm.rtmTeam}...
                    </div>
                  )}
                </div>
              )}

              {/* SOLD / UNSOLD Gavel Reveal Banner */}
              {(room.phase === 'SOLD' || room.phase === 'UNSOLD') && room.lastSale && (
                <div
                  className={`animate-gavel-slam mt-5 flex flex-wrap items-center justify-between gap-4 rounded-lg border p-5 ${
                    room.lastSale.status === 'SOLD'
                      ? 'border-[#10B981]/50 bg-[#10B981]/15'
                      : 'border-[#EF4444]/50 bg-[#EF4444]/12'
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
                      <div className="flex h-11 w-11 items-center justify-center rounded-md bg-[#EF4444]/20 text-[#EF4444]">
                        <Gavel className="h-5 w-5" />
                      </div>
                    )}
                    <div>
                      <div
                        className={`font-display text-3xl font-bold tracking-wide ${
                          room.lastSale.status === 'SOLD' ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                      >
                        {room.lastSale.status === 'SOLD'
                          ? `${room.lastSale.viaRtm ? 'RTM TO' : 'SOLD TO'} ${room.lastSale.teamCode}`
                          : 'UNSOLD'}
                      </div>
                      <div className="text-sm text-[#F8FAFC]">
                        {room.lastSale.player.name}
                        {room.lastSale.status === 'SOLD' &&
                          ` · ${formatLakhsToCrores(room.lastSale.amountLakhs)}`}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs text-[#CBD5E1]">Next player coming up...</div>
                </div>
              )}

              {/* Bidding Action Paddle */}
              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!myBidEligibility.canBid}
                    onClick={() => onBid()}
                    className="cursor-pointer inline-flex items-center gap-2.5 whitespace-nowrap rounded-md bg-[#F59E0B] px-6 py-3.5 text-base font-bold text-[#0B1120] transition-colors hover:bg-[#FBBF24] disabled:cursor-not-allowed disabled:bg-white/[0.1] disabled:text-[#64748B]"
                  >
                    <Gavel className="h-5 w-5" />
                    <span>
                      Bid {formatLakhsToCrores(nextBidLakhs)}
                      {nextIncrement > 0 ? ` (+${formatCompactCurrency(nextIncrement)})` : ''}
                    </span>
                  </button>

                  {myBidEligibility.canBid && myTeam && (() => {
                    const slotsAfter = Math.max(0, myTeam.minSquad - myTeam.players.length - 1);
                    const maxAllowed = myTeam.purseLakhs - slotsAfter * 30;
                    return (
                      <>
                        {quickJump1 <= maxAllowed && (
                          <button
                            type="button"
                            onClick={() => onBid(quickJump1)}
                            className="cursor-pointer whitespace-nowrap rounded-md border border-white/[0.14] bg-[#0B1120] px-3.5 py-3 text-xs font-semibold text-[#CBD5E1] transition-colors hover:border-[#F59E0B] hover:text-[#F59E0B]"
                          >
                            +₹50L ({formatLakhsToCrores(quickJump1)})
                          </button>
                        )}
                      </>
                    );
                  })()}
                </div>

                <div className="text-xs text-[#94A3B8]">
                  {myBidEligibility.canBid ? (
                    <span>
                      Press <kbd className="rounded bg-white/[0.1] px-1.5 py-0.5 font-mono text-white">Space</kbd> to bid
                    </span>
                  ) : (
                    <span>{myBidEligibility.reason}</span>
                  )}
                </div>
              </div>

              {/* Quick Reaction Bar & Value Highlights */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_REACTIONS.map((r) => (
                    <button
                      key={r.label}
                      type="button"
                      onClick={() => onSendReaction(r.emoji, r.label)}
                      title={`React ${r.label}`}
                      className="cursor-pointer rounded-md border border-white/[0.08] bg-[#0B1120]/80 px-2.5 py-1 text-xs text-[#CBD5E1] transition-colors hover:border-[#F59E0B]/50 hover:text-white"
                    >
                      <span className="mr-1">{r.emoji}</span>
                      <span className="hidden sm:inline">{r.label}</span>
                    </button>
                  ))}
                </div>

                {awards.mostExpensive && (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#94A3B8]">
                    <span>
                      Top Buy:{' '}
                      <strong className="text-[#F8FAFC]">{awards.mostExpensive.name}</strong>{' '}
                      <span className="font-mono text-[#F59E0B]">
                        {formatLakhsToCrores(awards.mostExpensive.priceLakhs)}
                      </span>
                    </span>
                    {awards.steal && awards.steal.playerId !== awards.mostExpensive.playerId && (
                      <span>
                        Steal:{' '}
                        <strong className="text-[#10B981]">{awards.steal.name}</strong>{' '}
                        <span className="font-mono text-[#94A3B8]">
                          {formatLakhsToCrores(awards.steal.priceLakhs)}
                        </span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Activity / Chat / My Squad Panel */}
          <section className="rounded-xl border border-white/[0.08] bg-[#111A2E] p-4 sm:p-5">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-lg bg-[#0B1120] p-1 w-full sm:w-fit">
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
                      ? 'bg-[#18233C] text-[#F8FAFC]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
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
                    className="flex items-center justify-between gap-3 border-b border-white/[0.04] pb-2"
                  >
                    <div className="min-w-0">
                      {entry.type === 'SYSTEM' ? (
                        <span className="text-xs text-[#94A3B8]">{entry.message}</span>
                      ) : entry.type === 'SOLD' ? (
                        <span className="font-medium text-[#10B981]">{entry.message}</span>
                      ) : entry.type === 'RTM' ? (
                        <span className="font-medium text-[#F59E0B]">{entry.message}</span>
                      ) : entry.type === 'TRADE' ? (
                        <span className="font-medium text-[#38BDF8]">{entry.message}</span>
                      ) : entry.type === 'UNSOLD' ? (
                        <span className="font-medium text-[#EF4444]">{entry.message}</span>
                      ) : (
                        <span className="text-[#CBD5E1]">
                          <strong className="text-white">{entry.teamCode}</strong> raised paddle
                        </span>
                      )}
                    </div>
                    {entry.amountLakhs > 0 && (
                      <span className="tabular-nums font-mono shrink-0 text-xs font-semibold text-[#F59E0B]">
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
                      <span className="font-semibold text-[#F59E0B]">
                        {c.teamCode ? `${c.teamCode} · ` : ''}
                        {c.senderName}:
                      </span>{' '}
                      <span className="text-[#CBD5E1]">{c.text}</span>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleChatSubmit} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    maxLength={200}
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Send a reaction or bluff..."
                    className="w-full rounded-md border border-white/[0.1] bg-[#0B1120] px-3 py-2 text-base sm:text-sm text-white placeholder-[#64748B] focus:border-[#F59E0B] focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Send message"
                    className="cursor-pointer rounded-md bg-[#F59E0B] p-2.5 text-[#0B1120] hover:bg-[#FBBF24]"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            )}

            {sideTab === 'mysquad' && (
              <div className="mt-4">
                {!myTeam ? (
                  <p className="text-sm text-[#94A3B8]">
                    You are spectating. Claim a team seat from the right rail to bid.
                  </p>
                ) : myTeam.players.length === 0 ? (
                  <p className="text-sm text-[#94A3B8]">
                    No players bought yet. Remaining purse:{' '}
                    <span className="font-mono text-[#10B981]">
                      {formatLakhsToCrores(myTeam.purseLakhs)}
                    </span>
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {myTeam.players.map((p) => (
                      <div
                        key={p.playerId}
                        className="flex items-center justify-between gap-2.5 rounded-md bg-[#0B1120] px-3 py-2 text-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-[#F8FAFC]">{p.name}</div>
                            <div className="text-xs text-[#94A3B8]">
                              {p.role} {p.overseas ? '· OS' : ''}
                            </div>
                          </div>
                        </div>
                        <span className="tabular-nums font-mono shrink-0 text-xs text-[#10B981]">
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

        {/* Right Rail: All Franchises Purse & Squad Tracker */}
        <aside className="rounded-xl border border-white/[0.08] bg-[#111A2E] p-5 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-white/[0.07] pb-3.5">
            <h2 className="font-display flex items-center gap-2 text-2xl font-bold text-[#F8FAFC]">
              <Users className="h-5 w-5 text-[#F59E0B]" />
              Franchise Purses
            </h2>
            <span className="text-xs text-[#94A3B8]">Click to inspect</span>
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
                  className={`cursor-pointer w-full rounded-lg border p-3 text-left transition-colors ${
                    isLeading
                      ? 'border-[#F59E0B] bg-[#F59E0B]/10'
                      : isMine
                        ? 'border-[#10B981]/50 bg-[#10B981]/6'
                        : 'border-white/[0.06] bg-[#0B1120]/70 hover:border-white/[0.16]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <TeamCrest teamCode={team.teamCode} size="xs" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#F8FAFC]">
                          {team.teamCode}
                          {isMine && (
                            <span className="ml-1.5 text-[11px] font-medium text-[#10B981]">
                              You
                            </span>
                          )}
                          {isLeading && (
                            <span className="ml-1.5 text-[11px] font-medium text-[#F59E0B]">
                              Bid
                            </span>
                          )}
                        </div>
                        <div className="truncate text-xs text-[#94A3B8]">{team.managerName}</div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="tabular-nums font-mono text-sm font-semibold text-[#F8FAFC]">
                        {formatLakhsToCrores(team.purseLakhs)}
                      </div>
                      <div className="tabular-nums font-mono text-[11px] text-[#94A3B8]">
                        {team.players.length}/{team.maxSquad} · {overseas}/{team.maxOverseas} OS
                        {room.settings.enableRtm && team.rtmRemaining > 0 && (
                          <span className="ml-1 text-[#F59E0B]">· {team.rtmRemaining} RTM</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
                    <div
                      className="h-full bg-[#10B981]/75"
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

      {/* Squad Inspector Modal (bottom sheet on mobile) */}
      {inspectedTeam && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
          onClick={() => setInspectTeamCode(null)}
        >
          <div
            className="animate-sheet-up w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-xl border border-white/[0.1] bg-[#111A2E] p-5 sm:p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/[0.15] sm:hidden" />
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-3">
                <TeamCrest teamCode={inspectedTeam.teamCode} size="md" />
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                    {FRANCHISE_MAP[inspectedTeam.teamCode].name}
                  </h3>
                  <div className="text-xs text-[#94A3B8]">
                    {formatLakhsToCrores(inspectedTeam.purseLakhs)} remaining ·{' '}
                    {inspectedTeam.players.length} players
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectTeamCode(null)}
                aria-label="Close squad inspector"
                className="cursor-pointer rounded-md p-2 text-[#94A3B8] hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {inspectedTeam.players.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#94A3B8]">
                <Shield className="mx-auto mb-2 h-8 w-8 text-[#475569]" />
                No signings yet.
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-white/[0.06] text-sm">
                {inspectedTeam.players.map((p) => (
                  <li key={p.playerId} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[#F8FAFC]">
                          {p.name}{' '}
                          {p.overseas && (
                            <span className="ml-1 text-[10px] font-semibold text-[#F59E0B]">OS</span>
                          )}
                        </div>
                        <div className="text-xs text-[#94A3B8]">
                          {ROLE_LABELS[p.role]} · {p.country}
                        </div>
                      </div>
                    </div>
                    <span className="tabular-nums font-mono shrink-0 font-semibold text-[#10B981]">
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
                className="cursor-pointer mt-5 w-full rounded-md bg-[#F59E0B] py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#FBBF24]"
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
