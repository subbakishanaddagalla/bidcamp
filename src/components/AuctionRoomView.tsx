import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lazyWithRetry } from '../utils/lazyWithRetry.ts';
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
  Share2,
  MessageSquare,
  Crown,
  Lock,
  Award,
  Clock,
  Star,
  Undo2,
  BarChart3,
  Volume1,
  Download,
  AlertTriangle,
  Sparkles,
  TrendingUp,
  Target,
  Zap,
  Eye,
  History,
  ShieldCheck,
  Megaphone,
  MessageSquareOff,
  RotateCcw,
  Trash2,
  Unlock,
  UserX,
} from 'lucide-react';
import { FRANCHISE_MAP } from '../data/teams.ts';
import { PLAYER_MAP } from '../data/players.ts';
import {
  BLUFF_CALLOUTS,
  MAX_ACCELERATED_NOMINATIONS_PER_TEAM,
  MIN_PURSE_SPEND_PCT,
  MIN_SQUAD_FOR_QUALIFICATION,
  ROLE_LABELS,
  SET_LABELS,
  SOUNDBOARD_ITEMS,
  formatCompactCurrency,
  formatLakhsToCrores,
  getBidIncrementLakhs,
  getNextBidLakhs,
  type AuctionReaction,
  type AuctioneerMode,
  type BluffCalloutId,
  type BluffEvent,
  type CustomPlayerInput,
  type Player,
  type PlayerRole,
  type RoomState,
  type SaleVoteChoice,
  type SaleVoteSummary,
  type SoundboardEvent,
  type SoundboardId,
  type TeamCode,
  type TeamSlotState,
} from '../shared/types.ts';
import { getFranchisePersonality } from '../shared/franchiseAI.ts';
import { evaluateLiveBidValue } from '../shared/tradeValuation.ts';
import { evaluateTeamSquad, type SquadEvaluation } from '../utils/squadEvaluator.ts';
import { computeLiveSquadStatus } from '../utils/liveSquadAlerts.ts';
import { downloadSquadCardPng } from '../utils/squadCardExport.ts';
import {
  getLastSaleBidCount,
  getRivalPurseThreats,
  getSquadGapInsight,
  makeSaleKey,
} from '../utils/auctionInsights.ts';
import {
  isAudioMuted,
  isStadiumAmbienceOn,
  playBidSound,
  playBiddingWarSting,
  playGavelSoldSound,
  playHeartbeatPulse,
  playReactionPop,
  playTickSound,
  playUnsoldSound,
  setAudioMuted,
  setStadiumAmbience,
} from '../utils/sound.ts';
import {
  cancelVoiceover,
  getPreferredVoiceProfileId,
  getPreferredVoiceURI,
  isSpeechSupported,
  isVoiceEnabled,
  setPreferredVoiceProfileId,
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
  type AuctioneerVoiceProfileId,
} from '../utils/auctioneerVoice.ts';
import { TeamCrest } from './TeamCrest.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { HammerDownOverlay } from './HammerDownOverlay.tsx';
import { GlassShatterOverlay } from './GlassShatterOverlay.tsx';
import { MobileAuctionLayout } from './MobileAuctionLayout.tsx';
import { VoiceMenuPanel } from './VoiceMenuPanel.tsx';
import { PlayerStatsModal } from './PlayerStatsModal.tsx';
import { loadWatchlist, saveWatchlist, type WatchlistMap } from '../utils/watchlist.ts';

import type { GavelImpactEvent } from './Gavel3DEffect.tsx';

const Gavel3DEffect = lazyWithRetry(
  () => import('./Gavel3DEffect.tsx').then((m) => ({ default: m.Gavel3DEffect })),
  {
    devPath: '/src/components/Gavel3DEffect.tsx',
    exportName: 'Gavel3DEffect',
    silentOnError: true,
  }
);
const QueueDrawerModal = lazyWithRetry(
  () => import('./QueueDrawerModal.tsx').then((m) => ({ default: m.QueueDrawerModal })),
  {
    devPath: '/src/components/QueueDrawerModal.tsx',
    exportName: 'QueueDrawerModal',
    label: 'Auction Queue',
  }
);
const TradeModal = lazyWithRetry(
  () => import('./TradeModal.tsx').then((m) => ({ default: m.TradeModal })),
  {
    devPath: '/src/components/TradeModal.tsx',
    exportName: 'TradeModal',
    label: 'Trade Desk',
  }
);
const SeasonAndLineupPanel = lazyWithRetry(
  () => import('./SeasonAndLineupPanel.tsx').then((m) => ({ default: m.SeasonAndLineupPanel })),
  {
    devPath: '/src/components/SeasonAndLineupPanel.tsx',
    exportName: 'SeasonAndLineupPanel',
    label: 'Season & Lineup',
  }
);
const SealedBidPanel = lazyWithRetry(
  () => import('./SealedBidPanel.tsx').then((m) => ({ default: m.SealedBidPanel })),
  {
    devPath: '/src/components/SealedBidPanel.tsx',
    exportName: 'SealedBidPanel',
    label: 'Sealed Bid',
  }
);
const RetentionRoomView = lazyWithRetry(
  () => import('./RetentionRoomView.tsx').then((m) => ({ default: m.RetentionRoomView })),
  {
    devPath: '/src/components/RetentionRoomView.tsx',
    exportName: 'RetentionRoomView',
    label: 'Retention Room',
  }
);
const SpendAnalyticsPanel = lazyWithRetry(
  () => import('./SpendAnalyticsPanel.tsx').then((m) => ({ default: m.SpendAnalyticsPanel })),
  {
    devPath: '/src/components/SpendAnalyticsPanel.tsx',
    exportName: 'SpendAnalyticsPanel',
    label: 'Spend Analytics',
  }
);
const HeadToHeadPanel = lazyWithRetry(
  () => import('./HeadToHeadPanel.tsx').then((m) => ({ default: m.HeadToHeadPanel })),
  {
    devPath: '/src/components/HeadToHeadPanel.tsx',
    exportName: 'HeadToHeadPanel',
    label: 'Head-to-Head',
  }
);
const ShareReportCardModal = lazyWithRetry(
  () => import('./ShareReportCardModal.tsx').then((m) => ({ default: m.ShareReportCardModal })),
  {
    devPath: '/src/components/ShareReportCardModal.tsx',
    exportName: 'ShareReportCardModal',
    label: 'Draft Report Card',
  }
);
const AuctionReplayPanel = lazyWithRetry(
  () => import('./AuctionReplayPanel.tsx').then((m) => ({ default: m.AuctionReplayPanel })),
  {
    devPath: '/src/components/AuctionReplayPanel.tsx',
    exportName: 'AuctionReplayPanel',
    label: 'Auction Replay',
  }
);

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
  onRtmHike?: (amountLakhs?: number, skipHike?: boolean) => void;
  onPause: () => void;
  onResume: () => void;
  onSkip: () => void;
  onSubmitNominations?: (nominatedUnsoldIds: string[]) => void;
  onOpenAccelerated?: () => void;
  onStartAccelerated: (nominatedUnsoldIds?: string[]) => void;
  onStartSealedBid?: () => void;
  onSubmitSealedBid?: (amountLakhs: number) => void;
  onCloseTradeWindow?: () => void;
  onSetVibe?: (mode: AuctioneerMode) => void;
  onEndAuction: () => void;
  onProposeTrade: (payload: {
    toTeam: TeamCode;
    offerPlayerId: string;
    requestPlayerId: string | null;
    cashFromSenderLakhs: number;
  }) => void;
  onRespondTrade: (tradeId: string, accept: boolean) => void;
  openTradeDeskSignal?: { nonce: number; partnerCode?: TeamCode } | null;
  onSendChat: (text: string, opts?: { channel?: 'ROOM' | 'TRADE'; targetTeamCode?: TeamCode }) => void;
  onSendReaction: (emoji: string, label: string) => void;
  activeSoundboard?: SoundboardEvent | null;
  onSendSoundboard?: (soundId: SoundboardId) => void;
  activeBluff?: BluffEvent | null;
  onSendBluff?: (bluffId: BluffCalloutId) => void;
  saleVotes?: Record<string, SaleVoteSummary>;
  onVoteSale?: (saleKey: string, vote: SaleVoteChoice) => void;
  onToggleRetentionPick?: (teamCode: TeamCode, playerId: string) => void;
  onConfirmRetention?: (teamCode: TeamCode, confirmed: boolean) => void;
  onLockRetentions?: () => void;
  onUndoLastLot?: () => void;
  onToggleChatMute?: (muted: boolean) => void;
  onToggleRoomLock?: (locked: boolean) => void;
  onKickTeam?: (teamCode: TeamCode) => void;
  onHostAnnounce?: (text: string | null) => void;
  onDeleteChatMessage?: (messageId: string, channel?: 'ROOM' | 'TRADE') => void;
  onReauctionPlayer?: (playerId: string) => void;
  onLeaveRoom: () => void;
  onPlayAgain: () => void;
  isSignedIn?: boolean;
  onOpenLeaderboard?: (tab?: 'leaderboard' | 'profile') => void;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const OVAL_SEAT_POSITIONS: { code: TeamCode; x: number; y: number }[] = [
  { code: 'CSK', x: 50, y: 12 },
  { code: 'MI', x: 73, y: 19 },
  { code: 'RCB', x: 87, y: 38 },
  { code: 'KKR', x: 87, y: 62 },
  { code: 'SRH', x: 73, y: 81 },
  { code: 'RR', x: 50, y: 88 },
  { code: 'DC', x: 27, y: 81 },
  { code: 'PBKS', x: 13, y: 62 },
  { code: 'GT', x: 13, y: 38 },
  { code: 'LSG', x: 27, y: 19 },
];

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
  onRtmHike,
  onPause,
  onResume,
  onSkip,
  onSubmitNominations,
  onOpenAccelerated,
  onStartAccelerated,
  onStartSealedBid,
  onSubmitSealedBid,
  onCloseTradeWindow,
  onSetVibe,
  onEndAuction,
  onProposeTrade,
  onRespondTrade,
  openTradeDeskSignal = null,
  onSendChat,
  onSendReaction,
  activeSoundboard = null,
  onSendSoundboard,
  activeBluff = null,
  onSendBluff,
  saleVotes = {},
  onVoteSale,
  onToggleRetentionPick,
  onConfirmRetention,
  onLockRetentions,
  onUndoLastLot,
  onToggleChatMute,
  onToggleRoomLock,
  onKickTeam,
  onHostAnnounce,
  onDeleteChatMessage,
  onReauctionPlayer,
  onLeaveRoom,
  onPlayAgain,
  isSignedIn = false,
  onOpenLeaderboard,
}) => {
  const [copied, setCopied] = useState(false);
  const [muted, setMuted] = useState(isAudioMuted());
  const [ambienceOn, setAmbienceOn] = useState(isStadiumAmbienceOn());
  const [voiceOn, setVoiceOn] = useState(isVoiceEnabled());
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState(getPreferredVoiceURI());
  const [selectedVoiceProfileId, setSelectedVoiceProfileId] = useState<AuctioneerVoiceProfileId>(
    getPreferredVoiceProfileId()
  );
  const [sideTab, setSideTab] = useState<'feed' | 'chat' | 'mysquad'>('feed');
  const [chatText, setChatText] = useState('');
  const [inspectTeamCode, setInspectTeamCode] = useState<TeamCode | null>(null);
  const [inspectedPlayerId, setInspectedPlayerId] = useState<string | null>(null);
  const [selectedLeaderboardTeam, setSelectedLeaderboardTeam] = useState<TeamCode | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);
  const [tradeInitialPartner, setTradeInitialPartner] = useState<TeamCode | null>(null);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [replayOpen, setReplayOpen] = useState(false);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [watchlist, setWatchlist] = useState<WatchlistMap>(() => loadWatchlist(room.roomId));
  const [sbCooldownUntil, setSbCooldownUntil] = useState(0);
  const [bluffCooldownUntil, setBluffCooldownUntil] = useState(0);
  const [mySaleVotes, setMySaleVotes] = useState<Record<string, SaleVoteChoice>>({});
  const [bidPulseKey, setBidPulseKey] = useState(0);
  const [selectedUnsoldIds, setSelectedUnsoldIds] = useState<string[]>([]);
  const [showLobbyCustom, setShowLobbyCustom] = useState(false);
  const [cpName, setCpName] = useState('');
  const [cpCountry, setCpCountry] = useState('India');
  const [cpRole, setCpRole] = useState<PlayerRole>('BAT');
  const [cpBaseLakhs, setCpBaseLakhs] = useState(100);
  const [cpRating, setCpRating] = useState('84');
  const [lobbyMobileTab, setLobbyMobileTab] = useState<'seats' | 'rules' | 'chat'>('seats');
  const [lobbyViewMode, setLobbyViewMode] = useState<'desks' | 'oval'>('desks');
  const [lobbyFilter, setLobbyFilter] = useState<'all' | 'open' | 'claimed'>('all');
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [announceDraft, setAnnounceDraft] = useState('');
  const [dismissedAnnounceId, setDismissedAnnounceId] = useState<string | null>(null);
  const [confirmReauctionId, setConfirmReauctionId] = useState<string | null>(null);
  const [confirmKickTeam, setConfirmKickTeam] = useState<TeamCode | null>(null);

  useEffect(() => {
    setWatchlist(loadWatchlist(room.roomId));
  }, [room.roomId]);

  useEffect(() => {
    if (!openTradeDeskSignal) return;
    setTradeInitialPartner(openTradeDeskSignal.partnerCode ?? null);
    setTradeOpen(true);
  }, [openTradeDeskSignal]);

  const [gavelImpact, setGavelImpact] = useState<{
    key: number;
    kind: 'hit1' | 'hit2' | 'break';
  } | null>(null);

  useEffect(() => {
    if (room.phase !== 'LIVE') return;
    const timer = window.setTimeout(() => {
      void import('./Gavel3DEffect.tsx').catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [room.phase]);

  const handleGavelImpact = useCallback((evt: GavelImpactEvent) => {
    setGavelImpact({
      key: Date.now(),
      kind: evt.hit === 1 ? 'hit1' : evt.hit === 2 ? 'hit2' : 'break',
    });
  }, []);

  useEffect(() => {
    if (room.phase !== 'SOLD' && room.phase !== 'UNSOLD') {
      setGavelImpact(null);
    }
  }, [room.phase, room.lastSale?.player.id]);

  const handleToggleWatchlist = (playerId: string) => {
    setWatchlist((prev) => {
      const next = { ...prev };
      if (next[playerId]) delete next[playerId];
      else next[playerId] = { playerId };
      saveWatchlist(room.roomId, next);
      return next;
    });
  };

  const handleSetWatchlistMaxBid = (playerId: string, maxBidLakhs?: number) => {
    setWatchlist((prev) => {
      const existing = prev[playerId];
      if (!existing) return prev;
      const next = { ...prev, [playerId]: { ...existing, maxBidLakhs } };
      saveWatchlist(room.roomId, next);
      return next;
    });
  };

  const handleTriggerSoundboard = (soundId: SoundboardId) => {
    if (!onSendSoundboard) return;
    if (Date.now() < sbCooldownUntil) return;
    setSbCooldownUntil(Date.now() + 5000);
    onSendSoundboard(soundId);
  };

  const handleTriggerBluff = (bluffId: BluffCalloutId) => {
    if (!onSendBluff) return;
    if (Date.now() < bluffCooldownUntil) return;
    if (room.phase !== 'LIVE' || !room.currentBidderTeam) return;
    setBluffCooldownUntil(Date.now() + 6000);
    onSendBluff(bluffId);
  };

  const handleVoteSaleLocal = (saleKey: string, vote: SaleVoteChoice) => {
    setMySaleVotes((prev) => ({ ...prev, [saleKey]: vote }));
    onVoteSale?.(saleKey, vote);
  };

  const [copiedInspectorReport, setCopiedInspectorReport] = useState(false);

  const handleCopyInspectorReport = (entry: { team: TeamSlotState; eval: SquadEvaluation }) => {
    if (!entry) return;
    const f = FRANCHISE_MAP[entry.team.teamCode];
    const ev = entry.eval;
    const text = [
      `🏏 BIDCAMP SCOUT APPRAISAL: ${f.name} (${entry.team.teamCode})`,
      `🏆 Persona: ${ev.personaTitle} · Grade: ${ev.grade} (${ev.gradeTierLabel}) · Score: ${ev.overallScore}/100`,
      `🏁 Projected Finish: ${ev.projectedFinish} · Odds: ${ev.titleOdds} (Win Rate: ${ev.winProbability}%)`,
      `💼 Purse Spent: ${formatLakhsToCrores(ev.spentLakhs)} (Remaining: ${formatLakhsToCrores(entry.team.purseLakhs)})`,
      '',
      `🎙️ Scout Verdict:`,
      ev.scoutVerdict,
      '',
      `📊 Core Ratings: Batting ${ev.battingRating}/99 | Bowling ${ev.bowlingRating}/99 | Balance ${ev.balanceScore}/100`,
      '',
      `🏏 Optimal Playing XI (${ev.playingXI.length}/11 Starters):`,
      ...ev.playingXI.map((p, i) => `${i + 1}. ${p.name} (${p.role} · ${p.rating} OVR) — ${formatLakhsToCrores(p.priceLakhs)}`),
      ev.vacantSlots.length > 0 ? `⚠️ Vacancies: ${ev.vacantSlots.length} starting spots open` : '',
      '',
      'Generated with BidCamp · by Subba Kishan Addagalla'
    ].filter(Boolean).join('\n');

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        setCopiedInspectorReport(true);
        setTimeout(() => setCopiedInspectorReport(false), 2200);
      }).catch(() => {});
    }
  };

  const upNextPlayerId = room.queueIds[room.currentPlayerIndex + 1] ?? null;
  const upNextTarget = upNextPlayerId && watchlist[upNextPlayerId]
    ? PLAYER_MAP[upNextPlayerId] || room.customPlayers.find((p) => p.id === upNextPlayerId) || null
    : null;
  const activeTargetEntry = room.currentPlayer ? watchlist[room.currentPlayer.id] ?? null : null;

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

  const myTeam = useMemo(
    () => room.teams.find((t) => t.sessionId === sessionId) ?? null,
    [room.teams, sessionId]
  );

  const isHost = room.hostSessionId === sessionId;

  // Load available browser voices and clean up speech & ambience on unmount
  useEffect(() => {
    const unsubscribe = subscribeVoices((list) => setVoices(list));
    return () => {
      unsubscribe();
      cancelVoiceover();
      setStadiumAmbience(false);
    };
  }, []);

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
      room.timerRemainingSec <= 5 &&
      room.timerRemainingSec !== prevTimerRef.current
    ) {
      if (room.timerRemainingSec <= 3) {
        playTickSound();
      }
      playHeartbeatPulse();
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

  const handleSelectVoiceProfile = (profileId: AuctioneerVoiceProfileId) => {
    setSelectedVoiceProfileId(profileId);
    setPreferredVoiceProfileId(profileId);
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
    ? getNextBidLakhs(
        room.currentBidLakhs,
        hasBid,
        currentPlayer.basePriceLakhs,
        room.settings.format
      )
    : 0;
  const nextIncrement = currentPlayer
    ? hasBid
      ? getBidIncrementLakhs(room.currentBidLakhs, room.settings.format)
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
    const slotReserveLakhs = room.settings.format === 'WPL' ? 10 : 30;
    const minReserve = slotsLeftAfterThis * slotReserveLakhs;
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
  }, [myTeam, currentPlayer, room.phase, room.currentBidderTeam, room.settings.format, nextBidLakhs]);

  // Keyboard shortcut: Space or B to bid during LIVE play (ignored in inputs/buttons/modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.tagName === 'A' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (
        room.phase !== 'LIVE' ||
        queueOpen ||
        tradeOpen ||
        analyticsOpen ||
        replayOpen ||
        shareCardOpen ||
        Boolean(inspectTeamCode) ||
        Boolean(inspectedPlayerId)
      ) {
        return;
      }
      if ((e.code === 'Space' || e.key.toLowerCase() === 'b') && myBidEligibility.canBid) {
        e.preventDefault();
        onBid();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    myBidEligibility.canBid,
    onBid,
    room.phase,
    queueOpen,
    tradeOpen,
    analyticsOpen,
    replayOpen,
    shareCardOpen,
    inspectTeamCode,
    inspectedPlayerId,
  ]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText.trim());
    setChatText('');
  };

  const allPlayerLookup = useMemo(() => {
    const map = new Map<string, Player>(Object.entries(PLAYER_MAP));
    for (const cp of room.customPlayers) {
      map.set(cp.id, cp);
    }
    return map;
  }, [room.customPlayers]);

  const liveSquadStatus = useMemo(() => {
    if (!myTeam) return null;
    return computeLiveSquadStatus(
      myTeam,
      currentPlayer,
      allPlayerLookup,
      room.settings.format,
      room.settings.enforceMin18Rule
    );
  }, [myTeam, currentPlayer, allPlayerLookup, room.settings.format, room.settings.enforceMin18Rule]);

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

  const inspectedPlayer = useMemo<Player | null>(() => {
    if (!inspectedPlayerId) return null;
    const known =
      PLAYER_MAP[inspectedPlayerId] ||
      room.customPlayers.find((p) => p.id === inspectedPlayerId) ||
      (room.currentPlayer?.id === inspectedPlayerId ? room.currentPlayer : null) ||
      (room.lastSale?.player.id === inspectedPlayerId ? room.lastSale.player : null);
    if (known) return known;
    for (const team of room.teams) {
      const bp = team.players.find((p) => p.playerId === inspectedPlayerId);
      if (bp) {
        return {
          id: bp.playerId,
          name: bp.name,
          country: bp.country,
          overseas: bp.overseas,
          role: bp.role,
          setId:
            bp.role === 'AR'
              ? 'ALL_ROUNDERS'
              : bp.role === 'WK'
                ? 'WICKETKEEPERS'
                : bp.role === 'BOWL'
                  ? 'FAST_BOWLERS'
                  : 'BATTERS',
          basePriceLakhs: bp.priceLakhs,
          age: 26,
          battingStyle: 'Right-hand bat',
          bowlingStyle: bp.role === 'BOWL' || bp.role === 'AR' ? 'Right-arm medium' : 'None',
          specialty: ROLE_LABELS[bp.role],
          rating: bp.rating,
          capped: true,
          franchises: [team.teamCode],
          stats: { matches: 0, runs: 0, strikeRate: 0, wickets: 0, economy: 0 },
        };
      }
    }
    return null;
  }, [inspectedPlayerId, room.customPlayers, room.currentPlayer, room.lastSale, room.teams]);

  const inspectedPlayerSoldRecord = useMemo(() => {
    if (!inspectedPlayer) return null;
    for (const team of room.teams) {
      const bp = team.players.find((p) => p.playerId === inspectedPlayer.id);
      if (bp) return bp;
    }
    return room.soldHistory.find((s) => s.playerId === inspectedPlayer.id) ?? null;
  }, [inspectedPlayer, room.teams, room.soldHistory]);

  const playerStatsModalNode = inspectedPlayer ? (
    <PlayerStatsModal
      player={inspectedPlayer}
      onClose={() => setInspectedPlayerId(null)}
      soldRecord={inspectedPlayerSoldRecord}
      roomTeams={room.teams}
      roomSoldHistory={room.soldHistory}
      isStarred={Boolean(watchlist[inspectedPlayer.id])}
      onToggleWatchlist={handleToggleWatchlist}
      maxBidLakhs={watchlist[inspectedPlayer.id]?.maxBidLakhs}
      onSetMaxBidLakhs={handleSetWatchlistMaxBid}
    />
  ) : null;

  // ==================== RETENTION & RTM STRATEGY ROOM ====================
  if (room.phase === 'RETENTION_ROOM') {
    return (
      <>
        <Suspense fallback={null}>
          <RetentionRoomView
            room={room}
            userTeam={myTeam}
            isHost={isHost}
            onToggleRetentionPick={onToggleRetentionPick ?? (() => {})}
            onConfirmRetention={onConfirmRetention}
            onLockRetentions={onLockRetentions ?? onStartAuction}
            onLeaveRoom={onLeaveRoom}
            onInspectPlayer={(id) => setInspectedPlayerId(id)}
          />
        </Suspense>
        {playerStatsModalNode}
      </>
    );
  }

  const activeHostAnnouncement =
    room.hostAnnouncement && room.hostAnnouncement.text.trim().length > 0
      ? room.hostAnnouncement
      : null;

  const showHostAnnouncementBanner = Boolean(
    activeHostAnnouncement && (isHost || dismissedAnnounceId !== activeHostAnnouncement.id)
  );

  const handleSubmitHostAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onHostAnnounce) return;
    const trimmed = announceDraft.trim();
    onHostAnnounce(trimmed ? trimmed : null);
    setAnnounceOpen(false);
    setDismissedAnnounceId(null);
  };

  const hostAnnouncementBannerNode = (
    <>
      {showHostAnnouncementBanner && activeHostAnnouncement && !announceOpen && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-gold/45 bg-gradient-to-r from-gold/18 via-gold-soft/40 to-surface px-4 py-2.5 text-xs text-ink shadow-sm">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Megaphone className="h-4 w-4 shrink-0 text-gold" />
            <div className="min-w-0">
              <span className="mr-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-gold">
                Host · {activeHostAnnouncement.senderName}:
              </span>
              <span className="font-semibold text-ink">{activeHostAnnouncement.text}</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {isHost && onHostAnnounce && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setAnnounceDraft(activeHostAnnouncement.text);
                    setAnnounceOpen(true);
                  }}
                  className="cursor-pointer rounded-md border border-gold/35 bg-gold/10 px-2 py-1 text-[11px] font-semibold text-gold hover:bg-gold/20"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => onHostAnnounce(null)}
                  className="cursor-pointer rounded-md border border-line bg-surface px-2 py-1 text-[11px] font-semibold text-muted hover:text-crimson"
                >
                  Clear
                </button>
              </>
            )}
            {!isHost && (
              <button
                type="button"
                onClick={() => setDismissedAnnounceId(activeHostAnnouncement.id)}
                aria-label="Dismiss host announcement"
                className="cursor-pointer rounded-md p-1 text-muted hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {isHost && announceOpen && onHostAnnounce && (
        <form
          onSubmit={handleSubmitHostAnnouncement}
          className="mt-3 flex flex-col gap-2 rounded-xl border border-gold/45 bg-surface p-3 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            maxLength={140}
            autoFocus
            value={announceDraft}
            onChange={(e) => setAnnounceDraft(e.target.value)}
            placeholder="Broadcast a gold banner to everyone in this room..."
            className="min-h-[38px] flex-1 rounded-lg border border-input-line bg-canvas px-3 text-base text-ink placeholder-placeholder focus:border-gold focus:outline-none sm:text-xs"
          />
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="submit"
              className="cursor-pointer inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-gold px-3 text-xs font-bold text-[#050811] hover:bg-gold/90"
            >
              <Megaphone className="h-3.5 w-3.5" />
              <span>{announceDraft.trim() ? 'Broadcast' : 'Clear'}</span>
            </button>
            <button
              type="button"
              onClick={() => setAnnounceOpen(false)}
              className="cursor-pointer inline-flex min-h-[38px] items-center rounded-lg border border-line bg-canvas px-2.5 text-xs font-semibold text-muted hover:text-ink"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </>
  );

  // ==================== LOBBY VIEW ====================
  if (room.phase === 'LOBBY') {
    const humanCount = room.teams.filter((t) => !t.isAI).length;
    const aiCount = room.teams.length - humanCount;
    const openCount = room.teams.filter((t) => t.isAI).length;

    const filteredTeams = room.teams.filter((t) => {
      if (lobbyFilter === 'open') return t.isAI;
      if (lobbyFilter === 'claimed') return !t.isAI;
      return true;
    });

    const handleShare = async () => {
      if (typeof navigator !== 'undefined' && 'share' in navigator) {
        try {
          await navigator.share({
            title: `Join IPL Auction: ${room.roomName}`,
            text: `Join our live IPL Auction room "${room.roomName}" with code ${room.roomId} on BidCamp!`,
            url: window.location.href,
          });
          return;
        } catch {
          // cancelled or unsupported
        }
      }
      handleCopyCode();
    };

    return (
      <main className="mx-auto max-w-[1560px] px-3 pb-32 pt-4 sm:px-6 sm:pt-6 md:pb-28">
        {/* Matchday War Room Pass Banner */}
        <div className="relative overflow-hidden rounded-2xl bg-stage p-5 text-white shadow-xl sm:p-7">
          {/* Subtle stadium spotlight halo */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-accent/20 blur-3xl"
          />

          <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              {/* Badges strip */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stage-muted">
                <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono font-bold text-stage-highlight">
                  {room.settings.format} AUCTION
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold text-white">
                  {formatLakhsToCrores(room.settings.initialPurseLakhs)} Purse
                </span>
                <span aria-hidden="true">·</span>
                <span>{room.totalPoolSize} Players in Draft</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{room.settings.timerSeconds}s Clock</span>
                {room.settings.enableRtm && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-stage-gold">RTM On</span>
                  </>
                )}
                {room.settings.enforceMin18Rule && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-crimson">18-Min DQ</span>
                  </>
                )}
              </div>

              {/* Room Title */}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <h1 className="font-display truncate text-3xl font-bold tracking-wide text-white sm:text-4xl">
                  {room.roomName}
                </h1>
                {room.settings.isOfficial && (
                  <span className="inline-flex items-center gap-1 rounded border border-gold/45 bg-gold-soft px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-gold">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Official
                  </span>
                )}
                {room.hostIsOwner && (
                  <span className="inline-flex items-center gap-1 rounded border border-gold/30 bg-white/8 px-2 py-0.5 text-[11px] font-semibold text-gold">
                    <Crown className="h-3 w-3" />
                    Creator
                  </span>
                )}
              </div>

              {/* Room ID and Invite CTA */}
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="text-xs text-stage-muted">Room Code:</span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1 font-mono text-xs font-bold tracking-wider text-stage-highlight transition-colors hover:bg-white/20"
                  title="Click to copy room code"
                >
                  {room.roomId}
                  {copied ? <Check className="h-3.5 w-3.5 text-accent-text" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-stage-muted transition-colors hover:bg-white/15 hover:text-white"
                  title="Share invite link"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Invite Friends</span>
                </button>
              </div>
            </div>

            {/* Quick table occupancy + Leave */}
            <div className="flex shrink-0 items-center gap-3">
              <div className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-right">
                <div className="text-[11px] font-medium text-stage-muted">
                  Franchise Table
                </div>
                <div className="font-mono text-sm font-bold text-white">
                  <span className="text-stage-highlight">{humanCount}</span> human · {aiCount} AI
                  {(room.spectators?.length ?? 0) > 0 && (
                    <span className="text-sky-300"> · {room.spectators!.length} watching</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onLeaveRoom}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 hover:text-red-300"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Leave</span>
              </button>
            </div>
          </div>
          {isHost && (onToggleChatMute || onToggleRoomLock || onHostAnnounce) && (
            <div className="relative z-10 mt-4 flex flex-wrap items-center gap-2 border-t border-white/12 pt-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-stage-muted">
                Host Controls:
              </span>
              {onToggleChatMute && (
                <button
                  type="button"
                  onClick={() => onToggleChatMute(!room.chatMuted)}
                  className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    room.chatMuted
                      ? 'border-crimson/55 bg-crimson/20 text-red-200'
                      : 'border-white/15 bg-white/8 text-white hover:bg-white/15'
                  }`}
                >
                  <MessageSquareOff className="h-3.5 w-3.5" />
                  <span>{room.chatMuted ? 'Chat Muted' : 'Mute Chat'}</span>
                </button>
              )}
              {onToggleRoomLock && (
                <button
                  type="button"
                  onClick={() => onToggleRoomLock(!room.roomLocked)}
                  className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    room.roomLocked
                      ? 'border-gold/55 bg-gold/20 text-gold'
                      : 'border-white/15 bg-white/8 text-white hover:bg-white/15'
                  }`}
                >
                  {room.roomLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  <span>{room.roomLocked ? 'Seats Locked' : 'Lock Seats'}</span>
                </button>
              )}
              {onHostAnnounce && (
                <button
                  type="button"
                  onClick={() => {
                    setAnnounceDraft(activeHostAnnouncement?.text ?? '');
                    setAnnounceOpen((v) => !v);
                  }}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/15 px-2.5 py-1 text-xs font-semibold text-gold transition-colors hover:bg-gold/25"
                >
                  <Megaphone className="h-3.5 w-3.5" />
                  <span>Announce</span>
                </button>
              )}
            </div>
          )}
        </div>

        {hostAnnouncementBannerNode}

        {/* Mobile Navigation Tabs */}
        <div className="mt-4 flex rounded-xl border border-line bg-surface p-1 shadow-xs sm:hidden">
          <button
            type="button"
            onClick={() => setLobbyMobileTab('seats')}
            className={`cursor-pointer flex-1 rounded-lg py-2 text-center text-xs font-bold transition-colors ${
              lobbyMobileTab === 'seats'
                ? 'bg-accent text-accent-ink shadow-xs'
                : 'text-muted hover:text-ink'
            }`}
          >
            Seats ({room.teams.length})
          </button>
          <button
            type="button"
            onClick={() => setLobbyMobileTab('rules')}
            className={`cursor-pointer flex-1 rounded-lg py-2 text-center text-xs font-bold transition-colors ${
              lobbyMobileTab === 'rules'
                ? 'bg-accent text-accent-ink shadow-xs'
                : 'text-muted hover:text-ink'
            }`}
          >
            Rules &amp; Roster
          </button>
          <button
            type="button"
            onClick={() => setLobbyMobileTab('chat')}
            className={`cursor-pointer flex-1 rounded-lg py-2 text-center text-xs font-bold transition-colors ${
              lobbyMobileTab === 'chat'
                ? 'bg-accent text-accent-ink shadow-xs'
                : 'text-muted hover:text-ink'
            }`}
          >
            Chat ({room.chat.length})
          </button>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-12">
          {/* Main Content Area (Franchise Desks or Rules) */}
          <div className={`space-y-5 lg:col-span-8 ${lobbyMobileTab === 'chat' ? 'hidden sm:block' : ''}`}>
            {/* View & Filter Toolbar */}
            {lobbyMobileTab === 'seats' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-wide text-ink sm:text-3xl">
                    Claim Your Franchise Desk
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    Tap any open franchise card to claim your desk. Tapping your active team frees the seat.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Filter Pills */}
                  <div className="flex items-center rounded-lg border border-input-line bg-surface p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setLobbyFilter('all')}
                      className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
                        lobbyFilter === 'all'
                          ? 'bg-accent text-accent-ink'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      All ({room.teams.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLobbyFilter('open')}
                      className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
                        lobbyFilter === 'open'
                          ? 'bg-accent text-accent-ink'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      Open ({openCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLobbyFilter('claimed')}
                      className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
                        lobbyFilter === 'claimed'
                          ? 'bg-accent text-accent-ink'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      Human ({humanCount})
                    </button>
                  </div>

                  {/* View Mode Switcher */}
                  <div className="flex items-center rounded-lg border border-input-line bg-surface p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setLobbyViewMode('desks')}
                      title="Executive Desks View"
                      className={`cursor-pointer flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                        lobbyViewMode === 'desks'
                          ? 'bg-subtle text-ink font-bold'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      <span>Desks</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLobbyViewMode('oval')}
                      title="Stadium Oval Boardroom View"
                      className={`cursor-pointer flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                        lobbyViewMode === 'oval'
                          ? 'bg-subtle text-ink font-bold'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      <span>Oval Table</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* SEATS: Executive Desks Cards */}
            {lobbyMobileTab === 'seats' && lobbyViewMode === 'desks' && (
              <div className="grid gap-3.5 sm:grid-cols-2">
                {filteredTeams.map((slot) => {
                  const franchise = FRANCHISE_MAP[slot.teamCode];
                  const isMine = slot.sessionId === sessionId;
                  const takenByOther = !slot.isAI && !isMine && slot.connected;
                  const seatLockedOut = Boolean(room.roomLocked && !isMine && slot.isAI && !isHost);
                  const seatDisabled = takenByOther || seatLockedOut;
                  const primaryHex = franchise.primaryColor;
                  const titleCount = franchise.titles;

                  return (
                    <div key={slot.teamCode} className="relative flex flex-col">
                    <button
                      type="button"
                      disabled={seatDisabled}
                      onClick={() => {
                        if (isMine) {
                          onReleaseTeam();
                        } else if (!seatDisabled) {
                          playBidSound();
                          onClaimTeam(slot.teamCode);
                        }
                      }}
                      className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        seatDisabled
                          ? 'border-line bg-surface/75 opacity-70 cursor-not-allowed'
                          : isMine
                            ? 'border-accent bg-accent-soft ring-2 ring-accent/30 shadow-md cursor-pointer'
                            : 'border-line bg-surface hover:border-accent hover:shadow-md active:scale-[0.98] cursor-pointer'
                      }`}
                      style={{
                        background: isMine
                          ? `radial-gradient(ellipse at top right, ${hexToRgba(primaryHex, 0.16)} 0%, var(--bc-surface) 75%)`
                          : undefined,
                      }}
                    >
                      {/* Franchise Color Band at top of card */}
                      <div
                        className="h-1.5 w-full transition-opacity"
                        style={{
                          backgroundColor: primaryHex,
                          opacity: takenByOther ? 0.35 : 1,
                        }}
                      />

                      <div className="p-4 sm:p-5">
                        <div className="flex items-start justify-between gap-3">
                          {/* Crest + Details */}
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div className="relative shrink-0">
                              <TeamCrest teamCode={slot.teamCode} size="md" />
                              {isMine && (
                                <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-accent-ink ring-2 ring-surface">
                                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                                </span>
                              )}
                            </div>

                            <div className="min-w-0">
                              <div className="truncate font-display text-xl font-bold tracking-wide text-ink sm:text-2xl">
                                {franchise.name}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
                                <span>{franchise.city}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {titleCount > 0
                                    ? `${titleCount}x Champions 🏆`
                                    : 'Title Hunt'}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Top Right Seat Badge */}
                          <div className="shrink-0 text-right">
                            <span
                              className="font-mono text-xs font-bold px-2 py-0.5 rounded-md"
                              style={{
                                backgroundColor: isMine ? hexToRgba(primaryHex, 0.2) : 'var(--bc-subtle)',
                                color: isMine ? primaryHex : 'var(--bc-ink)',
                              }}
                            >
                              {franchise.code}
                            </span>
                          </div>
                        </div>

                        {/* Mid Strip: Manager & Status */}
                        <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            {isMine ? (
                              <span className="truncate font-semibold text-accent-text">
                                Seated · {slot.managerName} (You)
                              </span>
                            ) : slot.isAI ? (
                              <span className="truncate text-muted">
                                {room.settings.includeAiPlayers
                                  ? `${slot.managerName.replace(' Bot', '')} · ${getFranchisePersonality(slot.teamCode).styleLabel}`
                                  : 'Open Seat (No AI)'}
                              </span>
                            ) : (
                              <span className="truncate font-semibold text-ink">
                                Manager · {slot.managerName}
                              </span>
                            )}
                          </div>

                          {/* Retained count text */}
                          {slot.players.length > 0 && (
                            <span className="font-mono text-[11px] font-semibold text-stage-gold">
                              {slot.players.length} retained
                            </span>
                          )}
                        </div>

                        {/* Bottom Action Pill */}
                        <div className="mt-3.5 flex items-center justify-between border-t border-line/60 pt-2.5">
                          <div className="font-mono text-xs font-semibold text-muted">
                            Purse: <span className="text-ink font-bold">{formatLakhsToCrores(slot.purseLakhs)}</span>
                          </div>

                          <div>
                            {isMine ? (
                              <span className="inline-flex items-center gap-1 rounded-lg border border-accent/40 bg-accent/15 px-3 py-1 text-xs font-bold text-accent-text group-hover:bg-accent/25 transition-colors">
                                <Check className="h-3.5 w-3.5" />
                                <span>Your Seat (Tap to release)</span>
                              </span>
                            ) : takenByOther ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-subtle px-3 py-1 text-xs font-semibold text-muted">
                                <span>Occupied</span>
                              </span>
                            ) : seatLockedOut ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-subtle px-3 py-1 text-xs font-semibold text-muted">
                                <Lock className="h-3 w-3" />
                                <span>Locked</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1 text-xs font-bold text-accent-ink shadow-xs group-hover:bg-accent-hover transition-colors">
                                <span>Take Seat →</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                    {isHost && onKickTeam && !slot.isAI && !isMine && (
                      <div className="absolute right-3 top-3 z-10 flex items-center gap-1">
                        {confirmKickTeam === slot.teamCode ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onKickTeam(slot.teamCode);
                                setConfirmKickTeam(null);
                              }}
                              className="cursor-pointer rounded-md bg-crimson px-2 py-1 text-[10px] font-bold text-white shadow hover:opacity-90"
                            >
                              Kick → AI
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmKickTeam(null)}
                              aria-label="Cancel kick"
                              className="cursor-pointer rounded-md border border-line bg-surface p-1 text-muted hover:text-ink"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmKickTeam(slot.teamCode)}
                            title={`Hand ${slot.teamCode} back to AI`}
                            aria-label={`Kick ${slot.managerName} from ${slot.teamCode}`}
                            className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-line bg-surface/95 px-2 py-1 text-[10px] font-semibold text-muted shadow-sm hover:border-crimson/50 hover:text-crimson"
                          >
                            <UserX className="h-3 w-3" />
                            <span>Kick</span>
                          </button>
                        )}
                      </div>
                    )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* SEATS: Stadium Oval Table View */}
            {lobbyMobileTab === 'seats' && lobbyViewMode === 'oval' && (
              <div className="relative h-[380px] w-full select-none rounded-2xl border border-line bg-surface p-3 sm:h-[480px] sm:p-6">
                {/* Stadium Oval Boardroom Graphic */}
                <div
                  aria-hidden="true"
                  className="absolute inset-x-[13%] inset-y-[12%] rounded-full border border-input-line"
                  style={{
                    background: 'radial-gradient(ellipse at center, rgba(0, 240, 255, 0.08) 0%, var(--bc-surface-alt) 62%, var(--bc-surface) 100%)',
                  }}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-x-[25%] inset-y-[24%] rounded-full border border-dashed border-line"
                />

                {/* Central Podium */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-16 text-center sm:px-20">
                  <Gavel className="mb-1 h-4 w-4 text-accent-text sm:mb-1.5 sm:h-5 sm:w-5" />
                  <div className="font-display text-lg font-bold leading-tight tracking-wide text-ink sm:text-3xl">
                    {room.roomName}
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-muted sm:text-xs">
                    {formatLakhsToCrores(room.settings.initialPurseLakhs)} · {room.settings.format}
                  </div>
                </div>

                {/* Oval Seats */}
                {OVAL_SEAT_POSITIONS.map(({ code, x, y }) => {
                  const slot = room.teams.find((t) => t.teamCode === code);
                  if (!slot) return null;
                  const franchise = FRANCHISE_MAP[code];
                  const isMine = slot.sessionId === sessionId;
                  const takenByOther = !slot.isAI && !isMine && slot.connected;

                  return (
                    <button
                      key={code}
                      type="button"
                      disabled={takenByOther}
                      onClick={() => {
                        if (isMine) onReleaseTeam();
                        else if (!takenByOther) {
                          playBidSound();
                          onClaimTeam(code);
                        }
                      }}
                      title={
                        isMine
                          ? `${franchise.name} (Your seat — click to release)`
                          : takenByOther
                            ? `${franchise.name} (Managed by ${slot.managerName})`
                            : `Claim ${franchise.name}`
                      }
                      className={`cursor-pointer absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center gap-0.5 rounded-xl p-0.5 transition-transform duration-150 active:scale-95 sm:gap-1 sm:p-1 ${
                        isMine
                          ? 'scale-105 z-20'
                          : takenByOther
                            ? 'opacity-55 cursor-not-allowed'
                            : 'hover:scale-105 z-10'
                      }`}
                      style={{ left: `${x}%`, top: `${y}%` }}
                    >
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-full border-2 p-0.5 transition-colors sm:h-14 sm:w-14 sm:p-1 ${
                          isMine
                            ? 'border-accent bg-accent-soft ring-4 ring-accent/25'
                            : 'border-input-line bg-canvas hover:border-accent'
                        }`}
                        style={
                          isMine
                            ? { borderColor: franchise.primaryColor }
                            : undefined
                        }
                      >
                        <TeamCrest teamCode={code} size="xs" className="!h-7 !w-7 sm:!h-8 sm:!w-8" />
                      </div>
                      <span
                        className="rounded px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none sm:text-[10px]"
                        style={{
                          backgroundColor: isMine ? franchise.primaryColor : 'var(--bc-canvas)',
                          color: isMine
                            ? franchise.primaryColor.toUpperCase() === '#F9CD05' ||
                              franchise.primaryColor.toUpperCase() === '#FFCB05'
                              ? '#050811'
                              : '#FFFFFF'
                            : 'var(--bc-ink)',
                          border: isMine ? 'none' : '1px solid var(--bc-line)',
                        }}
                      >
                        {isMine ? 'YOU' : code}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* RULES: Matchday Rules & Host Switchboard */}
            {(lobbyMobileTab === 'rules' || (isHost && lobbyMobileTab === 'seats')) && (
              <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <div>
                    <h3 className="font-display text-xl font-bold text-ink">Matchday Rules &amp; Roster Controls</h3>
                    <p className="text-xs text-muted">
                      {isHost ? 'As host, configure draft rules before striking the opening gavel.' : 'Room parameters set by the room host.'}
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {/* Retentions toggle */}
                  {isIplFormat && (
                    <label className="flex items-start justify-between gap-3 rounded-xl border border-line bg-canvas p-4 cursor-pointer hover:border-input-line transition-colors">
                      <div>
                        <div className="text-sm font-bold text-ink">
                          {room.settings.format === 'MINI'
                            ? 'Carryover Franchise Squads'
                            : 'Pre-Auction Retentions'}
                        </div>
                        <div className="mt-0.5 text-xs text-muted">
                          {room.settings.format === 'MINI'
                            ? 'Teams start with 11–13 retained players deducted from ₹120 Cr (or toggle off for ₹55 Cr fresh draft).'
                            : 'Opens the Retention & RTM Room (up to 6 picks: max 5 capped, max 2 Indian uncapped).'}
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        disabled={!isHost}
                        checked={room.settings.enableRetentions}
                        onChange={(e) => onToggleRetentions(e.target.checked)}
                        className="mt-1 h-5 w-5 rounded accent-accent"
                      />
                    </label>
                  )}

                  {/* AI Managers toggle */}
                  {!room.settings.isPublic && (
                    <label className="flex items-start justify-between gap-3 rounded-xl border border-line bg-canvas p-4 cursor-pointer hover:border-input-line transition-colors">
                      <div>
                        <div className="text-sm font-bold text-ink">AI Managers for Empty Seats</div>
                        <div className="mt-0.5 text-xs text-muted">
                          Fill open franchise tables with intelligent bidding bots.
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        disabled={!isHost}
                        checked={room.settings.includeAiPlayers}
                        onChange={(e) => onToggleAiPlayers(e.target.checked)}
                        className="mt-1 h-5 w-5 rounded accent-accent"
                      />
                    </label>
                  )}

                  {/* 18-player minimum rule */}
                  <label className="flex items-start justify-between gap-3 rounded-xl border border-line bg-canvas p-4 cursor-pointer hover:border-input-line transition-colors">
                    <div>
                      <div className="text-sm font-bold text-ink">18-Player Minimum Rule</div>
                      <div className="mt-0.5 text-xs text-muted">
                        Squads finishing with fewer than 18 players are disqualified.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!isHost}
                      checked={room.settings.enforceMin18Rule}
                      onChange={(e) => onToggleMin18Rule(e.target.checked)}
                      className="mt-1 h-5 w-5 rounded accent-accent"
                    />
                  </label>

                  {/* Custom Player Creator Trigger */}
                  <button
                    type="button"
                    onClick={() => setShowLobbyCustom((v) => !v)}
                    className="cursor-pointer flex items-center justify-between gap-3 rounded-xl border border-dashed border-input-line bg-canvas p-4 text-left transition-colors hover:border-accent hover:bg-accent-soft"
                  >
                    <div>
                      <div className="text-sm font-bold text-ink flex items-center gap-1.5">
                        <Plus className="h-4 w-4 text-accent-text" />
                        <span>Add Custom Player</span>
                      </div>
                      <div className="mt-0.5 text-xs text-muted">
                        {room.customPlayers.length} custom player{room.customPlayers.length === 1 ? '' : 's'} added to pool
                      </div>
                    </div>
                    <span className="font-mono text-xs font-bold text-accent-text">
                      {showLobbyCustom ? 'Close' : 'Create'}
                    </span>
                  </button>
                </div>

                {/* Custom player creation form */}
                {showLobbyCustom && (
                  <form
                    onSubmit={handleAddLobbyCustom}
                    className="rounded-xl border border-accent/30 bg-accent-soft p-4 sm:p-5"
                  >
                    <div className="text-xs font-semibold text-accent-text mb-3">
                      Nominate Custom Player to Auction Pool
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-5">
                      <input
                        type="text"
                        maxLength={32}
                        value={cpName}
                        onChange={(e) => setCpName(e.target.value)}
                        placeholder="Player full name"
                        className="rounded-lg border border-input-line bg-surface px-3 py-2 text-sm text-ink placeholder-placeholder focus:border-accent focus:outline-none sm:col-span-2"
                      />
                      <input
                        type="text"
                        maxLength={24}
                        value={cpCountry}
                        onChange={(e) => setCpCountry(e.target.value)}
                        placeholder="Country"
                        className="rounded-lg border border-input-line bg-surface px-3 py-2 text-sm text-ink placeholder-placeholder focus:border-accent focus:outline-none"
                      />
                      <select
                        value={cpRole}
                        onChange={(e) => setCpRole(e.target.value as PlayerRole)}
                        className="rounded-lg border border-input-line bg-surface px-2.5 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                      >
                        <option value="BAT">Specialist Batter</option>
                        <option value="BOWL">Specialist Bowler</option>
                        <option value="AR">All-Rounder</option>
                        <option value="WK">Wicketkeeper</option>
                      </select>
                      <button
                        type="submit"
                        disabled={!cpName.trim()}
                        className="cursor-pointer rounded-lg bg-accent px-4 py-2 text-xs font-bold text-accent-ink hover:bg-accent-hover disabled:opacity-40"
                      >
                        Add to Pool
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted">
                      <label className="flex items-center gap-1.5">
                        <span>Base Price:</span>
                        <select
                          value={cpBaseLakhs}
                          onChange={(e) => setCpBaseLakhs(Number(e.target.value))}
                          className="rounded-lg border border-input-line bg-surface px-2 py-1 text-xs text-ink"
                        >
                          <option value={30}>₹30 Lakhs</option>
                          <option value={50}>₹50 Lakhs</option>
                          <option value={100}>₹1.00 Crore</option>
                          <option value={150}>₹1.50 Crore</option>
                          <option value={200}>₹2.00 Crore</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-1.5">
                        <span>Skill Rating (65–98):</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={2}
                          value={cpRating}
                          onChange={(e) => setCpRating(e.target.value.replace(/[^0-9]/g, ''))}
                          className="w-16 rounded-lg border border-input-line bg-surface px-2 py-1 font-mono text-xs text-ink text-center"
                        />
                      </label>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>

          {/* Right Rail: Live Lobby Chat & Quick Reactions */}
          <aside className={`flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-sm lg:col-span-4 ${lobbyMobileTab !== 'chat' ? 'hidden sm:flex' : 'flex'}`}>
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-accent-text" />
                <h3 className="font-display text-xl font-bold text-ink">Lobby Chat</h3>
              </div>
              <span className="font-mono text-xs text-muted">
                {room.chat.length} message{room.chat.length === 1 ? '' : 's'}
              </span>
            </div>

            {room.spectators && room.spectators.length > 0 && (
              <div className="mt-2.5 flex items-center gap-1.5 border-b border-subtle pb-2 text-xs text-muted">
                <Eye className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                <span className="truncate">
                  <strong className="text-ink">Spectators ({room.spectators.length}):</strong>{' '}
                  {room.spectators.map((s) => s.name).join(', ')}
                </span>
              </div>
            )}

            <div className="mt-3 min-h-[260px] max-h-[380px] flex-1 space-y-2.5 overflow-y-auto pr-1">
              {room.chat.length === 0 ? (
                <div className="py-12 text-center text-xs text-muted">
                  No messages yet. Send a matchday challenge to the table!
                </div>
              ) : (
                room.chat.map((c) => (
                  <div key={c.id} className="group flex items-start justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <span className="font-semibold text-accent-text">
                        {c.teamCode ? `${c.teamCode} · ` : ''}
                        {c.senderName}:
                      </span>{' '}
                      <span className="text-ink break-words">{c.text}</span>
                    </div>
                    {isHost && onDeleteChatMessage && (
                      <button
                        type="button"
                        onClick={() => onDeleteChatMessage(c.id, 'ROOM')}
                        title="Delete message"
                        aria-label="Delete message"
                        className="cursor-pointer shrink-0 rounded p-1 text-muted opacity-60 transition-opacity hover:bg-crimson-soft hover:text-crimson hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Quick emoji banter row */}
            <div className="mt-3 flex items-center justify-between gap-1 border-t border-line pt-2 text-lg">
              {['🏏', '🔥', '🏆', '💰', '⚡', '🤫'].map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onSendReaction(emoji, 'Reaction')}
                  className="cursor-pointer rounded-lg p-1.5 transition-transform hover:scale-125 active:scale-95"
                >
                  {emoji}
                </button>
              ))}
            </div>

            <form onSubmit={handleChatSubmit} className="mt-2.5 flex gap-2">
              <input
                type="text"
                maxLength={200}
                disabled={Boolean(room.chatMuted && !isHost)}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder={room.chatMuted && !isHost ? 'Chat is muted by host' : 'Message managers...'}
                className="w-full rounded-lg border border-input-line bg-canvas px-3 py-2 text-sm text-ink placeholder-placeholder focus:border-accent focus:bg-surface focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={Boolean(room.chatMuted && !isHost)}
                aria-label="Send message"
                className="cursor-pointer rounded-lg bg-accent p-2.5 text-accent-ink hover:bg-accent-hover transition-colors disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </aside>
        </div>

        {/* Sticky Mobile/Desktop Launchpad Bar */}
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md px-4 pt-3 pb-dock shadow-[0_-8px_24px_rgba(0,0,0,0.45)]">
          <div className="mx-auto flex max-w-[1560px] items-center justify-between gap-3">
            {/* Left: Chosen seat snapshot */}
            <div className="flex min-w-0 items-center gap-3">
              {myTeam ? (
                <>
                  <TeamCrest teamCode={myTeam.teamCode} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-display text-lg font-bold leading-none text-ink sm:text-xl">
                        {FRANCHISE_MAP[myTeam.teamCode].name}
                      </span>
                      <span className="hidden sm:inline-block font-mono text-xs font-bold text-accent-text bg-accent-soft px-1.5 py-0.5 rounded">
                        Ready
                      </span>
                    </div>
                    <div className="text-xs text-muted">
                      Manager: <strong className="text-ink">{myTeam.managerName}</strong> ·{' '}
                      <span className="font-mono text-accent-text font-bold">
                        {formatLakhsToCrores(myTeam.purseLakhs)}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-xs font-medium text-muted">
                  Select an open franchise seat above to join the table
                </div>
              )}
            </div>

            {/* Right: Primary Start / Ready Action */}
            <div className="shrink-0">
              {isHost || humanCount <= 1 ? (
                <button
                  type="button"
                  onClick={onStartAuction}
                  className="cursor-pointer inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-accent px-6 text-sm font-bold text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.98]"
                >
                  <Gavel className="h-4 w-4" />
                  <span>Start Auction</span>
                  <span className="hidden sm:inline font-mono text-xs opacity-85">
                    ({humanCount} Ready)
                  </span>
                </button>
              ) : (
                <div className="rounded-xl border border-line bg-canvas px-4 py-2.5 text-xs font-semibold text-accent-text">
                  Waiting for host to start the auction
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    );
  }

  // ==================== ROUND BREAK (ACCELERATED NOMINATION SHEET) ====================
  if (room.phase === 'ROUND_BREAK') {
    const passNumber = (room.acceleratedPass ?? 0) + 1;
    const allNominationsMap = room.acceleratedNominations ?? {};
    const mySubmittedNoms = myTeam ? allNominationsMap[myTeam.teamCode] ?? [] : [];
    const atRiskTeams = room.settings.enforceMin18Rule
      ? room.teams.filter((t) => t.players.length < MIN_SQUAD_FOR_QUALIFICATION)
      : [];

    const teamNomsForPlayer = (playerId: string) =>
      Object.entries(allNominationsMap)
        .filter(([, ids]) => ids?.includes(playerId))
        .map(([code]) => code as TeamCode);

    const toggleUnsold = (id: string) => {
      setSelectedUnsoldIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      );
    };

    const toggleTeamNomination = (id: string) => {
      if (!myTeam || !onSubmitNominations) return;
      const already = mySubmittedNoms.includes(id);
      if (!already && mySubmittedNoms.length >= MAX_ACCELERATED_NOMINATIONS_PER_TEAM) return;
      const next = already
        ? mySubmittedNoms.filter((x) => x !== id)
        : [...mySubmittedNoms, id];
      onSubmitNominations(next);
    };

    const totalUniqueNominated = new Set([
      ...selectedUnsoldIds,
      ...Object.values(allNominationsMap).flat(),
    ]).size;

    const resolveUnsold = (id: string) =>
      PLAYER_MAP[id] || room.customPlayers.find((p) => p.id === id) || null;

    return (
      <main className="mx-auto max-w-[880px] px-4 pb-24 pt-8 sm:px-8 sm:pt-12 md:pb-20">
        <div className="rounded-2xl border border-line bg-surface p-6 sm:p-10">
          <div className="text-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-text">
              <span>Accelerated Pass {passNumber} of 2</span>
              <span aria-hidden="true">·</span>
              <span>Team Nomination Sheet</span>
            </div>
            <h1 className="font-display mt-3 text-4xl font-bold text-ink">
              Accelerated Unsold Round
            </h1>
            <p className="mt-2 text-sm text-muted">
              <span className="tabular-nums font-mono font-semibold text-ink">
                {room.unsoldIds.length}
              </span>{' '}
              unsold player{room.unsoldIds.length === 1 ? '' : 's'} available.
              {myTeam
                ? ` Pick up to ${MAX_ACCELERATED_NOMINATIONS_PER_TEAM} players on ${myTeam.teamCode}'s wishlist.`
                : ' Teams are submitting their nomination sheets.'}
            </p>
          </div>

          {atRiskTeams.length > 0 && (
            <div className="mt-5 rounded-xl border border-crimson/35 bg-crimson-soft px-4 py-3 text-xs text-crimson-strong">
              <strong>Min-{MIN_SQUAD_FOR_QUALIFICATION} DQ Warning:</strong>{' '}
              {atRiskTeams.map((t) => `${t.teamCode} (${t.players.length}/18)`).join(' · ')} must complete at least {MIN_SQUAD_FOR_QUALIFICATION} players before the auction ends.
            </div>
          )}

          {room.unsoldIds.length > 0 && (
            <div className="mt-6 max-h-80 overflow-y-auto rounded-xl bg-canvas p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-muted">
                <span>
                  {myTeam
                    ? `${myTeam.teamCode} wishlist: ${mySubmittedNoms.length}/${MAX_ACCELERATED_NOMINATIONS_PER_TEAM}`
                    : `${totalUniqueNominated} unique nominated`}
                  {isHost ? ` · Host queue: ${selectedUnsoldIds.length}` : ''}
                </span>
                {isHost && (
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
                )}
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {room.unsoldIds.map((id) => {
                  const p = resolveUnsold(id);
                  if (!p) return null;
                  const hostChecked = selectedUnsoldIds.includes(id);
                  const myWish = mySubmittedNoms.includes(id);
                  const nominators = teamNomsForPlayer(id);
                  const wishlistFull =
                    !myWish && mySubmittedNoms.length >= MAX_ACCELERATED_NOMINATIONS_PER_TEAM;

                  return (
                    <div
                      key={id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                        myWish || hostChecked || nominators.length > 0
                          ? 'border-accent/50 bg-accent-soft/60 text-ink'
                          : 'border-line bg-surface text-muted'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {isHost && (
                          <input
                            type="checkbox"
                            checked={hostChecked}
                            onChange={() => toggleUnsold(id)}
                            className="h-3.5 w-3.5 cursor-pointer accent-accent"
                            title="Include in host accelerated queue"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => setInspectedPlayerId(id)}
                          className="group min-w-0 flex-1 cursor-pointer text-left"
                        >
                          <div className="truncate font-semibold transition-colors group-hover:text-accent-text">
                            {p.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 text-[10px]">
                            <span className="font-mono text-muted">
                              {p.role} · {formatLakhsToCrores(p.basePriceLakhs)}
                            </span>
                            {nominators.length > 0 && (
                              <span className="rounded bg-gold/20 px-1 font-mono font-bold text-gold">
                                {nominators.join(', ')}
                              </span>
                            )}
                          </div>
                        </button>
                      </div>
                      {myTeam && onSubmitNominations && (
                        <button
                          type="button"
                          disabled={wishlistFull}
                          onClick={() => toggleTeamNomination(id)}
                          className={`cursor-pointer shrink-0 rounded-md px-2 py-1 text-[10px] font-bold transition-colors disabled:opacity-35 ${
                            myWish
                              ? 'bg-accent text-accent-ink'
                              : 'border border-input-line bg-surface text-ink hover:bg-subtle'
                          }`}
                        >
                          {myWish ? 'Nominated' : '+ Nominate'}
                        </button>
                      )}
                    </div>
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
                  disabled={totalUniqueNominated === 0}
                  onClick={() => onStartAccelerated(selectedUnsoldIds)}
                  className="cursor-pointer rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-40"
                >
                  Start Accelerated Pass {passNumber} ({totalUniqueNominated})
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
              <p className="text-sm font-medium text-accent-text">
                Waiting for host to launch Accelerated Pass {passNumber}...
              </p>
            )}
          </div>
        </div>
        {playerStatsModalNode}
      </main>
    );
  }

  // ==================== POST-AUCTION TRADE WINDOW ====================
  if (room.phase === 'TRADE_WINDOW') {
    const secs = Math.max(0, room.tradeWindowRemainingSec ?? 0);
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    const pendingIncoming = myTeam
      ? room.trades.filter((t) => t.toTeam === myTeam.teamCode && t.status === 'PENDING')
      : [];
    const completedTrades = room.trades.filter((t) => t.status === 'ACCEPTED');

    return (
      <main className="mx-auto max-w-[1560px] px-4 pb-24 pt-6 sm:px-8 sm:pt-8 md:pb-20">
        <section className="overflow-hidden rounded-2xl border border-gold/40 bg-stage p-6 text-white shadow-xl sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-gold">
                <ArrowLeftRight className="h-4 w-4" />
                <span>Post-Auction Trade Window</span>
              </div>
              <h1 className="font-display mt-1.5 text-3xl font-bold tracking-wide text-white sm:text-5xl">
                Final Squad Moves
              </h1>
              <p className="mt-1.5 max-w-xl text-sm text-stage-muted">
                Close gaps in your Playing XI with player swaps or cash deals before squads lock for evaluation and season simulation.
              </p>
            </div>

            <div className="flex shrink-0 flex-col items-start gap-3 sm:items-end">
              <div className="inline-flex items-center gap-2 rounded-xl border border-gold/45 bg-gold/15 px-4 py-2 font-mono text-2xl font-bold tabular-nums text-gold">
                <Clock className="h-5 w-5" />
                <span>{mm}:{ss}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {myTeam && (
                  <button
                    type="button"
                    onClick={() => setTradeOpen(true)}
                    className="cursor-pointer inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
                  >
                    <ArrowLeftRight className="h-4 w-4" />
                    <span>
                      Open Trade Desk
                      {pendingIncoming.length > 0 ? ` (${pendingIncoming.length})` : ''}
                    </span>
                  </button>
                )}
                {isHost && (
                  <button
                    type="button"
                    onClick={() => (onCloseTradeWindow ? onCloseTradeWindow() : onEndAuction())}
                    className="cursor-pointer rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
                  >
                    Lock Squads &amp; View Results
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {pendingIncoming.length > 0 && (
          <section className="mt-6 rounded-2xl border border-gold/35 bg-gold-soft p-5">
            <h2 className="font-display text-2xl font-bold text-ink">
              Incoming Offers ({pendingIncoming.length})
            </h2>
            <div className="mt-3 space-y-3">
              {pendingIncoming.map((tr) => {
                const offered = PLAYER_MAP[tr.offerPlayerId] ?? room.customPlayers.find((p) => p.id === tr.offerPlayerId);
                const requested = tr.requestPlayerId
                  ? (PLAYER_MAP[tr.requestPlayerId] ?? room.customPlayers.find((p) => p.id === tr.requestPlayerId))
                  : null;
                return (
                  <div
                    key={tr.id}
                    className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                        <TeamCrest teamCode={tr.fromTeam} size="xs" />
                        <span>{FRANCHISE_MAP[tr.fromTeam].name}</span>
                        <span className="text-muted">offers</span>
                        <span className="text-accent-text">{offered?.name ?? tr.offerPlayerId}</span>
                        {tr.cashFromSenderLakhs !== 0 && (
                          <span className="font-mono text-xs text-gold">
                            ({tr.cashFromSenderLakhs > 0 ? '+' : '−'}
                            {formatLakhsToCrores(Math.abs(tr.cashFromSenderLakhs))})
                          </span>
                        )}
                        <span className="text-muted">for</span>
                        <span>{requested ? requested.name : 'cash only'}</span>
                      </div>
                      {tr.evaluationNote && (
                        <p className="mt-1 text-xs text-muted">{tr.evaluationNote}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => onRespondTrade(tr.id, true)}
                        className="cursor-pointer rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink hover:bg-accent-hover"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondTrade(tr.id, false)}
                        className="cursor-pointer rounded-lg border border-input-line bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <section className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-bold text-ink">
              Franchise War Rooms
            </h2>
            <span className="text-xs text-muted">
              {completedTrades.length} trade{completedTrades.length === 1 ? '' : 's'} completed
            </span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {room.teams.map((team) => {
              const isMine = team.sessionId === sessionId;
              const personality = getFranchisePersonality(team.teamCode);
              const overseasCount = team.players.filter((p) => p.overseas).length;
              return (
                <button
                  key={team.teamCode}
                  type="button"
                  onClick={() => setInspectTeamCode(team.teamCode)}
                  className={`cursor-pointer rounded-2xl border p-4 text-left transition-colors ${
                    isMine
                      ? 'border-accent bg-accent-soft'
                      : 'border-line bg-surface hover:border-input-line'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <TeamCrest teamCode={team.teamCode} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate font-bold text-ink">
                          {FRANCHISE_MAP[team.teamCode].name}
                          {isMine && <span className="ml-1.5 text-xs text-accent-text">(You)</span>}
                        </div>
                        <div className="truncate text-[11px] text-muted">
                          {team.isAI ? `${personality.styleLabel}` : team.managerName}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono text-xs font-bold text-accent-text">
                      {formatLakhsToCrores(team.purseLakhs)}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-divider pt-2.5 font-mono text-[11px] text-muted">
                    <span>{team.players.length}/{team.maxSquad} players</span>
                    <span>{overseasCount}/{team.maxOverseas} OS</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {inspectedTeam && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4 backdrop-blur-md"
            onClick={() => setInspectTeamCode(null)}
          >
            <div
              className="animate-sheet-up max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 pb-sheet shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:rounded-2xl sm:p-6 sm:pb-sheet"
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
                <div className="py-10 text-center text-sm text-muted">No signings yet.</div>
              ) : (
                <ul className="mt-4 divide-y divide-divider text-sm">
                  {inspectedTeam.players.map((p) => (
                    <li key={p.playerId}>
                      <button
                        type="button"
                        onClick={() => setInspectedPlayerId(p.playerId)}
                        className="group flex w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-ink transition-colors group-hover:text-accent-text">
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
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {myTeam && myTeam.teamCode !== inspectedTeam.teamCode && (
                <button
                  type="button"
                  onClick={() => {
                    setTradeInitialPartner(inspectedTeam.teamCode);
                    setInspectTeamCode(null);
                    setTradeOpen(true);
                  }}
                  className="cursor-pointer mt-5 w-full rounded-xl bg-accent py-2.5 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
                >
                  Propose Trade with {inspectedTeam.teamCode}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="mt-6">
          <Suspense fallback={null}>
            <HeadToHeadPanel
              teams={room.teams}
              defaultTeamA={myTeam?.teamCode}
              enforceMin18Rule={room.settings.enforceMin18Rule}
            />
          </Suspense>
        </div>

        {myTeam && tradeOpen && (
          <Suspense fallback={null}>
            <TradeModal
              open={tradeOpen}
              room={room}
              myTeam={myTeam}
              initialPartnerTeam={tradeInitialPartner}
              onClose={() => {
                setTradeOpen(false);
                setTradeInitialPartner(null);
              }}
              onProposeTrade={onProposeTrade}
              onRespondTrade={onRespondTrade}
              onSendTradeChat={(text, targetTeamCode) =>
                onSendChat(text, { channel: 'TRADE', targetTeamCode })
              }
            />
          </Suspense>
        )}
        {playerStatsModalNode}
      </main>
    );
  }

  // ==================== COMPLETED LEADERBOARD ====================
  if (room.phase === 'COMPLETED') {
    const activeTeamCode =
      selectedLeaderboardTeam ?? myTeam?.teamCode ?? rankings[0]?.team.teamCode ?? null;
    const activeEntry = rankings.find((r) => r.team.teamCode === activeTeamCode) ?? rankings[0];
    const qualifiedRankings = rankings.filter((r) => !r.eval.disqualified);
    const champion = qualifiedRankings[0] ?? rankings[0] ?? null;
    const podium = (qualifiedRankings.length > 0 ? qualifiedRankings : rankings).slice(0, 3);
    const championColor = champion ? FRANCHISE_MAP[champion.team.teamCode].primaryColor : '#00f0ff';
    const isUserChampion = Boolean(champion && myTeam && champion.team.teamCode === myTeam.teamCode);
    const myRankIndex = myTeam ? rankings.findIndex((r) => r.team.teamCode === myTeam.teamCode) : -1;
    const myEntry = myRankIndex >= 0 ? rankings[myRankIndex] : null;
    const totalSpentLakhs = room.teams.reduce(
      (sum, t) => sum + Math.max(0, t.initialPurseLakhs - t.purseLakhs),
      0
    );
    const totalPlayersSold = room.teams.reduce((sum, t) => sum + t.players.length, 0);
    const maxScore = Math.max(1, ...rankings.map((r) => r.eval.overallScore));

    return (
      <main className="mx-auto max-w-[1560px] px-4 pb-24 pt-6 sm:px-8 sm:pt-8 md:pb-20">
        {/* Championship Hero Spotlight */}
        <section
          className="relative overflow-hidden rounded-2xl border border-line bg-stage text-white"
          style={{
            background: `radial-gradient(ellipse 70% 90% at 12% 10%, ${hexToRgba(championColor, 0.28)} 0%, transparent 62%), radial-gradient(ellipse 50% 70% at 92% 90%, rgba(255, 214, 0, 0.10) 0%, transparent 60%), linear-gradient(180deg, #0d1424 0%, #070b14 100%)`,
          }}
        >
          <div
            aria-hidden="true"
            className="h-1 w-full"
            style={{ backgroundColor: championColor }}
          />

          <div className="p-5 sm:p-8">
            <div className="flex flex-col gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-stage-muted">
                <span className="inline-flex items-center gap-1.5 font-semibold text-gold">
                  <Trophy className="h-3.5 w-3.5" />
                  <span>Final Results</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-white/90">{room.roomName}</span>
                <span aria-hidden="true">·</span>
                <span>{room.settings.format}</span>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setShareCardOpen(true)}
                  className="cursor-pointer inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-gold px-5 py-2.5 text-sm font-bold text-[#050811] transition-colors hover:bg-gold/90"
                >
                  <Share2 className="h-4 w-4" />
                  <span>Share Draft Card</span>
                </button>
                {onOpenLeaderboard && (
                  <button
                    type="button"
                    onClick={() => onOpenLeaderboard(isSignedIn ? 'leaderboard' : 'profile')}
                    className="cursor-pointer inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-gold/45 bg-gold/12 px-4 py-2.5 text-sm font-semibold text-gold transition-colors hover:bg-gold/20"
                  >
                    <Trophy className="h-4 w-4" />
                    <span>{isSignedIn ? 'Rankings' : 'Save to Career'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onPlayAgain}
                  className="cursor-pointer whitespace-nowrap rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                >
                  New Auction
                </button>
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="cursor-pointer whitespace-nowrap rounded-xl border border-white/20 bg-white/8 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/14"
                >
                  Back Home
                </button>
              </div>
            </div>

            {champion && (
              <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:items-end">
                {/* #1 Champion Callout */}
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center lg:col-span-7">
                  <div className="relative shrink-0 self-start sm:self-center">
                    <div
                      className="flex h-20 w-20 items-center justify-center rounded-2xl border-2 bg-white/95 p-2 sm:h-24 sm:w-24"
                      style={{ borderColor: championColor }}
                    >
                      <TeamCrest
                        teamCode={champion.team.teamCode}
                        size="lg"
                        className="!h-full !w-full !rounded-xl !border-0 !bg-transparent !shadow-none"
                      />
                    </div>
                    <span className="absolute -right-2 -top-2 flex h-8 w-8 items-center justify-center rounded-full bg-gold text-[#050811] shadow-md">
                      <Crown className="h-4 w-4 stroke-[2.5]" />
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gold">
                      {isUserChampion
                        ? 'You won the auction'
                        : champion.eval.disqualified
                          ? 'Top Finished Squad'
                          : 'Auction Champion'}
                    </div>
                    <h1 className="font-display mt-1 text-4xl font-bold leading-none tracking-wide text-white sm:text-5xl">
                      {FRANCHISE_MAP[champion.team.teamCode].name}
                    </h1>
                    <p className="mt-2 text-sm text-stage-muted">
                      Managed by <strong className="font-semibold text-white">{champion.team.managerName}</strong>
                      {' · '}
                      <span className="tabular-nums font-mono text-white/90">
                        {champion.team.players.length} players
                      </span>
                      {' · '}
                      <span className="tabular-nums font-mono text-accent-text">
                        {formatLakhsToCrores(champion.team.purseLakhs)} left
                      </span>
                    </p>

                    <div className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-2">
                      <div>
                        <div className="text-[11px] text-stage-muted">Squad Score</div>
                        <div className="font-display tabular-nums text-4xl font-bold leading-none text-white">
                          {champion.eval.disqualified ? 'DQ' : champion.eval.overallScore}
                          {!champion.eval.disqualified && (
                            <span className="ml-2 font-mono text-lg font-bold text-gold">
                              {champion.eval.grade}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="h-8 w-px bg-white/12" aria-hidden="true" />
                      <div>
                        <div className="text-[11px] text-stage-muted">Batting</div>
                        <div className="font-mono tabular-nums text-xl font-bold text-white">
                          {champion.eval.battingRating}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-stage-muted">Bowling</div>
                        <div className="font-mono tabular-nums text-xl font-bold text-white">
                          {champion.eval.bowlingRating}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-stage-muted">Balance</div>
                        <div className="font-mono tabular-nums text-xl font-bold text-accent-text">
                          {champion.eval.balanceScore}
                        </div>
                      </div>
                    </div>

                    {myEntry && !isUserChampion && (
                      <div className="mt-3 text-xs text-stage-muted">
                        Your finish ({myEntry.team.teamCode}):{' '}
                        <strong className="font-mono text-white">
                          {myEntry.eval.disqualified
                            ? 'DQ (<18 players)'
                            : `#${myRankIndex + 1} · Score ${myEntry.eval.overallScore} (${myEntry.eval.grade})`}
                        </strong>
                      </div>
                    )}
                  </div>
                </div>

                {/* Interactive Top 3 Podium */}
                {podium.length > 0 && (
                  <div className="lg:col-span-5">
                    <div className="mb-2 text-xs font-medium text-stage-muted">
                      Top finishers · select to inspect XI
                    </div>
                    <div className="grid grid-cols-3 items-end gap-2.5">
                      {podium.map((entry, idx) => {
                        const rankNum = idx + 1;
                        const isSelected = activeEntry?.team.teamCode === entry.team.teamCode;
                        const barColor =
                          rankNum === 1
                            ? 'border-gold/60 bg-gold/12'
                            : rankNum === 2
                              ? 'border-slate-300/40 bg-white/6'
                              : 'border-amber-500/40 bg-amber-500/8';
                        const labelColor =
                          rankNum === 1
                            ? 'text-gold'
                            : rankNum === 2
                              ? 'text-slate-200'
                              : 'text-amber-300';
                        const heightClass =
                          rankNum === 1 ? 'pt-5 pb-4' : rankNum === 2 ? 'pt-3.5 pb-3.5' : 'pt-2.5 pb-3';

                        return (
                          <button
                            key={entry.team.teamCode}
                            type="button"
                            onClick={() => setSelectedLeaderboardTeam(entry.team.teamCode)}
                            className={`cursor-pointer flex flex-col items-center rounded-xl border px-2 text-center transition-all hover:bg-white/10 ${heightClass} ${barColor} ${
                              isSelected ? 'ring-2 ring-accent/70' : ''
                            }`}
                          >
                            <span className={`font-mono text-xs font-bold ${labelColor}`}>
                              #{rankNum}
                            </span>
                            <TeamCrest teamCode={entry.team.teamCode} size="sm" className="mt-2" />
                            <span className="mt-2 font-display text-lg font-bold leading-none text-white">
                              {entry.team.teamCode}
                            </span>
                            <span className="mt-1 truncate max-w-full text-[10px] text-stage-muted">
                              {entry.team.managerName}
                            </span>
                            <span className="mt-1.5 font-mono text-xs font-bold tabular-nums text-white">
                              {entry.eval.disqualified ? 'DQ' : entry.eval.overallScore}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Auction Headlines / Awards Strip */}
        <section className="mt-5 grid grid-cols-1 divide-y divide-subtle overflow-hidden rounded-2xl border border-line bg-surface sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
          <div className="flex items-center gap-3.5 p-4 sm:p-5">
            {awards.mostExpensive ? (
              <button
                type="button"
                onClick={() => setInspectedPlayerId(awards.mostExpensive!.playerId)}
                className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3.5 text-left"
              >
                <PlayerAvatar
                  playerId={awards.mostExpensive.playerId}
                  name={awards.mostExpensive.name}
                  role={awards.mostExpensive.role}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-muted">Most Expensive Buy</div>
                  <div className="truncate text-sm font-bold text-ink transition-colors group-hover:text-accent-text">
                    {awards.mostExpensive.name}
                  </div>
                  <div className="font-mono text-xs font-semibold tabular-nums text-gold">
                    {formatLakhsToCrores(awards.mostExpensive.priceLakhs)} ·{' '}
                    <span className="text-muted">{awards.mostExpensive.teamCode}</span>
                  </div>
                </div>
              </button>
            ) : (
              <div>
                <div className="text-[11px] font-medium text-muted">Most Expensive Buy</div>
                <div className="mt-0.5 text-sm font-semibold text-ink">No auction sales</div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3.5 border-t border-subtle p-4 sm:border-l sm:border-t-0 sm:p-5 lg:border-l-0">
            {awards.steal ? (
              <button
                type="button"
                onClick={() => setInspectedPlayerId(awards.steal!.playerId)}
                className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3.5 text-left"
              >
                <PlayerAvatar
                  playerId={awards.steal.playerId}
                  name={awards.steal.name}
                  role={awards.steal.role}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-muted">Biggest Value Steal</div>
                  <div className="truncate text-sm font-bold text-ink transition-colors group-hover:text-accent-text">
                    {awards.steal.name}
                  </div>
                  <div className="font-mono text-xs font-semibold tabular-nums text-accent-text">
                    {formatLakhsToCrores(awards.steal.priceLakhs)} ·{' '}
                    <span className="text-muted">Rtg {awards.steal.rating}</span>
                  </div>
                </div>
              </button>
            ) : (
              <div>
                <div className="text-[11px] font-medium text-muted">Biggest Value Steal</div>
                <div className="mt-0.5 text-sm font-semibold text-ink">—</div>
              </div>
            )}
          </div>

          <div className="border-t border-subtle p-4 sm:p-5 lg:border-t-0">
            <div className="text-[11px] font-medium text-muted">Total Purse Spent</div>
            <div className="font-display mt-0.5 tabular-nums text-2xl font-bold leading-tight text-ink">
              {formatLakhsToCrores(totalSpentLakhs)}
            </div>
            <div className="text-xs text-muted">Across {room.teams.length} franchises</div>
          </div>

          <div className="border-t border-subtle p-4 sm:border-l sm:p-5 lg:border-l-0 lg:border-t-0">
            <div className="text-[11px] font-medium text-muted">Players Signed</div>
            <div className="font-display mt-0.5 tabular-nums text-2xl font-bold leading-tight text-ink">
              {totalPlayersSold}
            </div>
            <div className="text-xs text-muted">
              {room.unsoldIds.length} left unsold
            </div>
          </div>
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Power Rankings Table */}
          <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface lg:col-span-7">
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
                    <th className="px-4 py-3 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {rankings.map(({ team, eval: ev }, idx) => {
                    const selected = activeEntry?.team.teamCode === team.teamCode;
                    const isMine = team.sessionId === sessionId;
                    const scorePct = Math.max(0, Math.min(100, Math.round((ev.overallScore / maxScore) * 100)));
                    const rankClass =
                      idx === 0
                        ? 'text-gold font-bold'
                        : idx === 1
                          ? 'text-slate-200 font-bold'
                          : idx === 2
                            ? 'text-amber-300 font-bold'
                            : 'text-muted';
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
                        <td className={`tabular-nums px-4 py-3.5 font-mono ${ev.disqualified ? 'text-muted' : rankClass}`}>
                          {ev.disqualified ? '—' : idx + 1}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <TeamCrest teamCode={team.teamCode} size="xs" />
                            <div className="min-w-0">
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
                          className={`tabular-nums px-4 py-3.5 font-mono text-xs ${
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
                            <div className="ml-auto flex w-28 flex-col items-end gap-1">
                              <span className={idx === 0 ? 'text-gold' : 'text-ink'}>
                                {ev.overallScore}{' '}
                                <span className="ml-1 text-xs text-muted">{ev.grade}</span>
                              </span>
                              <div className="h-1 w-full overflow-hidden rounded-full bg-subtle">
                                <div
                                  className={`h-full rounded-full ${idx === 0 ? 'bg-gold' : 'bg-accent'}`}
                                  style={{ width: `${scorePct}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Squad Inspector & Playing XI Breakdown */}
          {activeEntry && (() => {
            const franchise = FRANCHISE_MAP[activeEntry.team.teamCode];
            const ev = activeEntry.eval;
            const topBuy = ev.topBuy;
            const unspentPct = Math.round((activeEntry.team.purseLakhs / activeEntry.team.initialPurseLakhs) * 100);
            const rankIndex = rankings.findIndex((r) => r.team.teamCode === activeEntry.team.teamCode);
            const rank = rankIndex >= 0 ? rankIndex + 1 : 1;
            const gradeSealStyle =
              ev.grade === 'A+' || ev.grade === 'A'
                ? 'border-gold/60 bg-gold/15 text-gold shadow-[0_0_24px_rgba(245,197,91,0.3)]'
                : ev.grade === 'B+' || ev.grade === 'B'
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-300 shadow-[0_0_24px_rgba(0,240,255,0.25)]'
                  : ev.grade === 'C+' || ev.grade === 'C'
                    ? 'border-amber-400/60 bg-amber-500/15 text-amber-300'
                    : ev.grade === 'DQ'
                      ? 'border-crimson bg-crimson-soft text-crimson-strong animate-pulse'
                      : 'border-rose-400/60 bg-rose-500/15 text-rose-300';

            return (
              <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface lg:col-span-5 shadow-2xl">
                {/* 1. PRESTIGE FRANCHISE HERO HEADER */}
                <div
                  className="relative overflow-hidden border-b border-subtle p-5 sm:px-6"
                  style={{
                    background: `linear-gradient(135deg, ${hexToRgba(franchise.primaryColor, 0.28)} 0%, rgba(13,18,31,0.92) 55%, rgba(6,9,15,0.98) 100%)`,
                  }}
                >
                  <div className="relative z-10 flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <TeamCrest
                        teamCode={activeEntry.team.teamCode}
                        size="md"
                        className="ring-2 ring-white/20 shadow-lg"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-display truncate text-2xl sm:text-3xl font-bold tracking-wide text-ink">
                            {franchise.name}
                          </h3>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                          <span>
                            Best XI (
                            <strong className="text-white font-mono">
                              {ev.playingXI.length}/11
                            </strong>
                            )
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Manager: <strong className="text-ink">{activeEntry.team.managerName}</strong>
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-black/40 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                            🎯 {ev.styleProfile}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-mono font-medium text-muted">
                            Rank #{rank}/{rankings.length}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Franchise Honor Grade Seal */}
                    <div className="shrink-0 text-center">
                      <div
                        className={`flex h-20 w-20 flex-col items-center justify-center rounded-2xl border ${gradeSealStyle} backdrop-blur-md`}
                      >
                        <div className="font-display text-4xl font-extrabold leading-none tracking-tight">
                          {ev.grade}
                        </div>
                        <div className="mt-1 font-mono text-[10px] font-bold tracking-wider uppercase">
                          Score {ev.overallScore}
                        </div>
                      </div>
                      <div className="mt-1.5 text-[10px] font-bold tracking-widest uppercase text-muted">
                        {ev.gradeTierLabel}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-5 p-5 sm:p-6">
                  {/* Disqualification Banner if active */}
                  {ev.disqualified && (
                    <div className="rounded-xl border border-crimson/40 bg-crimson-soft p-4 text-xs">
                      <div className="flex items-center gap-2 font-bold text-crimson-strong">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>DISQUALIFIED UNDER IPL TOURNAMENT RULES</span>
                      </div>
                      <p className="mt-1 text-muted">
                        Franchise contracted {activeEntry.team.players.length} players out of the mandatory {ev.minRequiredPlayers} minimum squad threshold.
                      </p>
                    </div>
                  )}

                  {/* 2. DYNAMIC CRICKET PERSONA & PREDICTIVE RESULTS WIRE */}
                  <div className="rounded-2xl border border-white/10 bg-canvas/80 p-4 shadow-inner">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-accent/20 text-accent-text text-xs">
                          ⚡
                        </span>
                        <span className="font-display text-lg sm:text-xl font-bold tracking-wider text-accent-text">
                          {ev.personaTitle}
                        </span>
                      </div>
                      <span className="rounded-full bg-white/8 px-2.5 py-0.5 text-[10px] font-semibold text-slate-400">
                        Season Projection
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-surface p-2.5 border border-white/5">
                        <div className="text-[10px] font-medium text-muted">Projected Finish</div>
                        <div className="mt-1 font-display text-base sm:text-lg font-bold text-white truncate">
                          {ev.projectedFinish.split(' ')[0]} {ev.projectedFinish.split(' ')[1] ?? ''}
                        </div>
                        <div className="text-[9px] text-slate-400 truncate">
                          {ev.projectedFinish.includes('(') ? ev.projectedFinish.slice(ev.projectedFinish.indexOf('(')) : ''}
                        </div>
                      </div>

                      <div className="rounded-xl bg-surface p-2.5 border border-white/5">
                        <div className="text-[10px] font-medium text-muted">Title Odds</div>
                        <div className="mt-1 font-mono text-sm sm:text-base font-bold text-gold truncate">
                          {ev.titleOdds.split(' ')[0]}
                        </div>
                        <div className="text-[9px] text-slate-400 truncate">
                          {ev.titleOdds.slice(ev.titleOdds.indexOf(' ') + 1)}
                        </div>
                      </div>

                      <div className="rounded-xl bg-surface p-2.5 border border-white/5">
                        <div className="text-[10px] font-medium text-muted">Win Probability</div>
                        <div className="mt-1 font-mono text-sm sm:text-base font-bold text-accent-text">
                          {ev.winProbability}%
                        </div>
                        <div className="text-[9px] text-slate-400">Matchday simulated</div>
                      </div>
                    </div>
                  </div>

                  {/* 3. AUCTIONEER'S SCOUT VERDICT (Attractive Words) */}
                  <div className="relative overflow-hidden rounded-2xl border border-accent/25 bg-accent-soft/40 p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent-text">
                        <Sparkles className="h-4 w-4" />
                        <span>Auctioneer's Scout Verdict</span>
                      </div>
                      <span className="text-[10px] font-mono text-muted">Live Appraisal</span>
                    </div>
                    <p className="mt-2 text-xs sm:text-sm text-ink-soft leading-relaxed">
                      {ev.scoutVerdict}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2 pt-3 border-t border-accent/15 text-xs">
                      {topBuy && (
                        <button
                          type="button"
                          onClick={() => setInspectedPlayerId(topBuy.playerId)}
                          className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-black/40 px-2.5 py-1 text-slate-300 transition-colors hover:bg-black/60 hover:text-white"
                        >
                          <Crown className="h-3.5 w-3.5 text-gold" />
                          <span>Anchor:</span>
                          <strong className="text-white">{topBuy.name}</strong>
                          <span className="font-mono text-gold font-semibold">({formatLakhsToCrores(topBuy.priceLakhs)})</span>
                        </button>
                      )}
                      <div className="inline-flex items-center gap-1.5 rounded-lg bg-black/40 px-2.5 py-1 text-slate-300">
                        <span>💰 War Chest:</span>
                        <strong className="font-mono text-emerald-300 font-semibold">{formatLakhsToCrores(activeEntry.team.purseLakhs)}</strong>
                        <span className="text-[10px] text-muted">({unspentPct}% unspent)</span>
                      </div>
                    </div>
                  </div>

                  {/* 4. FOUR PERFORMANCE PILLARS (Attractive Results) */}
                  <div>
                    <div className="mb-2.5 flex items-center justify-between text-xs font-semibold text-muted">
                      <span>Core Squad Metrics</span>
                      <span>Scale / 100</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {/* Batting */}
                      <div className="rounded-xl border border-subtle bg-canvas p-3">
                        <div className="flex items-center justify-between text-[11px] text-muted">
                          <span>Batting</span>
                          <span className={`text-[10px] font-bold ${ev.battingRating >= 70 ? 'text-emerald-400' : ev.battingRating >= 40 ? 'text-amber-400' : 'text-rose-400'}`}>
                            {ev.battingRating >= 70 ? 'Lethal' : ev.battingRating >= 40 ? 'Moderate' : 'Critical Void'}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-xl font-bold tabular-nums text-ink">
                          {ev.battingRating}
                          <span className="text-xs text-muted font-normal">/99</span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                          <div
                            className="h-full rounded-full bg-accent transition-all duration-500"
                            style={{ width: `${Math.max(4, Math.min(100, ev.battingRating))}%` }}
                          />
                        </div>
                      </div>

                      {/* Bowling */}
                      <div className="rounded-xl border border-subtle bg-canvas p-3">
                        <div className="flex items-center justify-between text-[11px] text-muted">
                          <span>Bowling</span>
                          <span className={`text-[10px] font-bold ${ev.bowlingRating >= 70 ? 'text-emerald-400' : ev.bowlingRating >= 40 ? 'text-amber-400' : 'text-rose-400'}`}>
                            {ev.bowlingRating >= 70 ? 'Lockdown' : ev.bowlingRating >= 40 ? 'Steady' : 'Absent'}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-xl font-bold tabular-nums text-ink">
                          {ev.bowlingRating}
                          <span className="text-xs text-muted font-normal">/99</span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                          <div
                            className="h-full rounded-full bg-sky-400 transition-all duration-500"
                            style={{ width: `${Math.max(4, Math.min(100, ev.bowlingRating))}%` }}
                          />
                        </div>
                      </div>

                      {/* Balance */}
                      <div className="rounded-xl border border-subtle bg-canvas p-3">
                        <div className="flex items-center justify-between text-[11px] text-muted">
                          <span>Balance</span>
                          <span className={`text-[10px] font-bold ${ev.balanceScore >= 75 ? 'text-emerald-400' : ev.balanceScore >= 50 ? 'text-amber-400' : 'text-rose-400'}`}>
                            {ev.balanceScore >= 75 ? 'Symmetrical' : ev.balanceScore >= 50 ? 'Flexible' : 'Unstable'}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-xl font-bold tabular-nums text-ink">
                          {ev.balanceScore}
                          <span className="text-xs text-muted font-normal">/100</span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                          <div
                            className="h-full rounded-full bg-gold transition-all duration-500"
                            style={{ width: `${Math.max(4, Math.min(100, ev.balanceScore))}%` }}
                          />
                        </div>
                      </div>

                      {/* Purse Efficiency + 75% Floor Check */}
                      <div className="rounded-xl border border-subtle bg-canvas p-3">
                        <div className="flex items-center justify-between text-[11px] text-muted">
                          <span>Spent</span>
                          <span className={`text-[10px] font-bold ${ev.underMinSpend ? 'text-rose-400' : 'text-emerald-400'}`}>
                            {ev.spentPct}% {ev.underMinSpend ? `(<${MIN_PURSE_SPEND_PCT}%)` : 'OK'}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-base font-bold tabular-nums text-ink truncate">
                          {formatLakhsToCrores(ev.spentLakhs)}
                        </div>
                        <div className="mt-0.5 text-[10px] text-muted truncate">
                          {ev.underMinSpend
                            ? `Need ${formatLakhsToCrores(ev.unspentPenaltyLakhs)} more`
                            : `Avg ${formatLakhsToCrores(ev.avgPriceLakhs)} / player`}
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${ev.underMinSpend ? 'bg-rose-400' : 'bg-emerald-400'}`}
                            style={{ width: `${Math.min(100, Math.round((ev.spentLakhs / activeEntry.team.initialPurseLakhs) * 100))}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 5. OPTIMAL PLAYING XI WITH INTERACTIVE VACANCIES */}
                  <div>
                    <div className="flex items-center justify-between gap-2 pb-2">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-muted">
                          Optimal Playing XI
                        </h4>
                        <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold text-accent-text">
                          {ev.playingXI.length} / 11 Slots Filled
                        </span>
                      </div>
                      <span className="text-[11px] text-muted">
                        Overseas: <strong className="text-gold font-mono">{ev.counts.overseas} / 4</strong>
                      </span>
                    </div>

                    {ev.playingXI.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
                        No players acquired during the auction.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {ev.playingXI.map((p, idx) => {
                          const isCornerstone = topBuy && p.playerId === topBuy.playerId && p.rating >= 88;
                          const roleBadgeCls =
                            p.role === 'BAT'
                              ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                              : p.role === 'WK'
                                ? 'border-sky-500/30 bg-sky-500/15 text-sky-300'
                                : p.role === 'AR'
                                  ? 'border-gold/30 bg-gold/15 text-gold'
                                  : 'border-rose-500/30 bg-rose-500/15 text-rose-300';

                          return (
                            <button
                              key={p.playerId}
                              type="button"
                              onClick={() => setInspectedPlayerId(p.playerId)}
                              className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-subtle bg-canvas/70 px-3 py-2 text-left transition-colors hover:border-white/25 hover:bg-canvas"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span className="w-5 shrink-0 text-center font-mono text-xs font-bold text-muted tabular-nums">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="xs" />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate font-semibold text-ink text-sm transition-colors group-hover:text-accent-text">
                                      {p.name}
                                    </span>
                                    {p.overseas && (
                                      <span className="rounded bg-gold/25 px-1 py-0.2 text-[9px] font-bold text-gold">
                                        OS
                                      </span>
                                    )}
                                    {isCornerstone && (
                                      <span className="hidden sm:inline-flex items-center gap-1 rounded bg-gold/20 px-1.5 py-0.2 text-[9px] font-bold text-gold">
                                        👑 Cornerstone
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2.5 text-xs">
                                <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${roleBadgeCls}`}>
                                  {ROLE_LABELS[p.role]}
                                </span>
                                <span className="font-mono text-[11px] font-semibold text-slate-300">
                                  ★ {p.rating}
                                </span>
                                <span className="font-mono font-bold text-accent-text tabular-nums">
                                  {formatLakhsToCrores(p.priceLakhs)}
                                </span>
                              </div>
                            </button>
                          );
                        })}

                        {/* Ghost Vacancy Slots (if fewer than 11 players) */}
                        {ev.vacantSlots.length > 0 && (
                          <div className="pt-1 space-y-1.5">
                            {ev.vacantSlots.slice(0, 4).map((v) => (
                              <div
                                key={v.slotNumber}
                                className="flex items-center justify-between rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-3 py-2 text-xs"
                              >
                                <div className="flex items-center gap-2 text-slate-400">
                                  <span className="w-5 font-mono text-xs font-semibold tabular-nums text-slate-500">
                                    {String(v.slotNumber).padStart(2, '0')}
                                  </span>
                                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/5 text-[11px] text-slate-400">
                                    +
                                  </span>
                                  <span className="font-medium text-slate-300">
                                    {v.label}
                                  </span>
                                </div>
                                <span className="font-mono text-[10px] uppercase font-bold text-rose-400/80 bg-rose-500/10 px-2 py-0.5 rounded">
                                  Vacant Spot
                                </span>
                              </div>
                            ))}
                            {ev.vacantSlots.length > 4 && (
                              <div className="rounded-xl border border-dashed border-white/10 bg-black/20 p-2 text-center text-xs text-muted">
                                + {ev.vacantSlots.length - 4} more starting positions needed to reach full XI
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 6. BENCH SQUAD (if any) */}
                  {ev.bench.length > 0 && (
                    <div className="border-t border-subtle pt-4">
                      <div className="flex items-center justify-between text-xs font-semibold text-muted mb-2">
                        <span>Bench Reserves ({ev.bench.length} Players)</span>
                        <span>Depth</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {ev.bench.map((p) => (
                          <button
                            key={p.playerId}
                            type="button"
                            onClick={() => setInspectedPlayerId(p.playerId)}
                            className="group flex w-full cursor-pointer items-center justify-between rounded-lg border border-white/5 bg-canvas px-2.5 py-1.5 text-left text-xs transition-colors hover:border-white/20"
                          >
                            <span className="truncate font-medium text-ink transition-colors group-hover:text-accent-text">
                              {p.name} <span className="text-[10px] text-muted">({p.role})</span>
                            </span>
                            <span className="font-mono text-accent-text text-[11px]">
                              {formatLakhsToCrores(p.priceLakhs)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 7. STRUCTURED TACTICAL HIGHLIGHTS (Attractive Strengths & Critical Fixes) */}
                  {ev.tacticalHighlights.length > 0 && (
                    <div className="border-t border-subtle pt-4 space-y-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-muted">
                        Tactical Intelligence & Priority Fixes
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {ev.tacticalHighlights.map((th) => (
                          <div
                            key={th.tag}
                            className={`rounded-xl border p-3 ${
                              th.type === 'critical'
                                ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                                : th.type === 'strength'
                                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                                  : 'border-gold/35 bg-gold/10 text-gold'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-bold tracking-wider uppercase opacity-90">
                                {th.tag}
                              </span>
                            </div>
                            <div className="mt-1 text-xs font-bold text-white">
                              {th.title}
                            </div>
                            <div className="mt-1 text-[11px] leading-relaxed opacity-85 text-slate-300">
                              {th.detail}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 8. INTERACTIVE ACTION TOOLBAR */}
                  <div className="flex flex-wrap items-center gap-2.5 border-t border-subtle pt-4">
                    <button
                      type="button"
                      onClick={() => handleCopyInspectorReport(activeEntry)}
                      className={`cursor-pointer flex-1 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                        copiedInspectorReport
                          ? 'border border-emerald-400 bg-emerald-500/20 text-emerald-300'
                          : 'border border-white/15 bg-white/5 text-ink hover:bg-white/10'
                      }`}
                    >
                      {copiedInspectorReport ? (
                        <>
                          <Check className="h-4 w-4" />
                          <span>Scout Report Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          <span>Copy Scout Report</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        downloadSquadCardPng(
                          activeEntry.team,
                          rank,
                          rankings.length,
                          room.roomName,
                          undefined,
                          room.settings.enforceMin18Rule
                        )
                      }
                      className="cursor-pointer inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-accent-ink hover:bg-accent-hover active:scale-95 transition-colors"
                    >
                      <Download className="h-4 w-4" />
                      <span>Download Squad Card</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Bidding War Highlight Reel & Manager Badges */}
        {((room.biddingWars && room.biddingWars.length > 0) ||
          (room.badges && room.badges.length > 0)) && (
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            {room.biddingWars && room.biddingWars.length > 0 && (
              <section className="rounded-2xl border border-line bg-surface p-5 lg:col-span-7">
                <div className="flex items-center gap-2 border-b border-subtle pb-3">
                  <Flame className="h-4.5 w-4.5 text-gold" />
                  <h2 className="font-display text-2xl font-bold text-ink">
                    Biggest Bidding Wars
                  </h2>
                </div>
                <div className="mt-4 space-y-3">
                  {room.biddingWars.slice(0, 3).map((war) => {
                    const jumpPct =
                      war.basePriceLakhs > 0
                        ? Math.round(((war.finalPriceLakhs - war.basePriceLakhs) / war.basePriceLakhs) * 100)
                        : 0;
                    return (
                      <button
                        key={war.id}
                        type="button"
                        onClick={() => setInspectedPlayerId(war.playerId)}
                        className="group flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl border border-subtle bg-canvas p-3.5 text-left transition-colors hover:border-input-line"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <PlayerAvatar
                            playerId={war.playerId}
                            name={war.playerName}
                            role={war.role}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-ink transition-colors group-hover:text-accent-text">
                              {war.playerName}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                              <span className="font-mono">{war.bidCount} bids</span>
                              <span>·</span>
                              <span>{war.teamsInvolved.join(' vs ')}</span>
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono text-sm font-bold tabular-nums text-gold">
                            {formatLakhsToCrores(war.finalPriceLakhs)}
                          </div>
                          <div className="font-mono text-[11px] text-accent-text">
                            {formatLakhsToCrores(war.basePriceLakhs)} → +{jumpPct}% · {war.winnerTeam}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {room.badges && room.badges.length > 0 && (
              <section
                className={`rounded-2xl border border-line bg-surface p-5 ${
                  room.biddingWars && room.biddingWars.length > 0
                    ? 'lg:col-span-5'
                    : 'lg:col-span-12'
                }`}
              >
                <div className="flex items-center gap-2 border-b border-subtle pb-3">
                  <Award className="h-4.5 w-4.5 text-accent-text" />
                  <h2 className="font-display text-2xl font-bold text-ink">
                    Manager Badges
                  </h2>
                </div>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
                  {room.badges.map((badge) => {
                    const toneCls =
                      badge.tone === 'gold'
                        ? 'text-gold'
                        : badge.tone === 'crimson'
                          ? 'text-crimson-strong'
                          : badge.tone === 'sky'
                            ? 'text-sky-400'
                            : 'text-accent-text';
                    return (
                      <div
                        key={badge.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-subtle bg-canvas px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <TeamCrest teamCode={badge.teamCode} size="xs" />
                          <div className="min-w-0">
                            <div className={`text-xs font-bold ${toneCls}`}>
                              {badge.title}
                            </div>
                            <div className="truncate text-[11px] text-muted">
                              {badge.teamCode} · {badge.subtitle}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {/* Targets Won + Spend Analytics + Head-to-Head */}
        {Object.keys(watchlist).length > 0 && myTeam && (() => {
          const totalTargets = Object.keys(watchlist).length;
          const wonTargets = myTeam.players.filter((p) => Boolean(watchlist[p.playerId]));
          return (
            <section className="mt-8 rounded-2xl border border-gold/35 bg-surface p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Star className="h-5 w-5 fill-current text-gold" />
                  <h3 className="font-display text-2xl font-bold text-ink">
                    Watchlist Targets Won
                  </h3>
                </div>
                <span className="font-mono text-lg font-bold tabular-nums text-gold">
                  {wonTargets.length} / {totalTargets}
                </span>
              </div>
              {wonTargets.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {wonTargets.map((p) => (
                    <span
                      key={p.playerId}
                      className="rounded-lg border border-accent/35 bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent-text"
                    >
                      {p.name} · {formatLakhsToCrores(p.priceLakhs)}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted">
                  None of your starred cheat-sheet targets landed in your squad this draft.
                </p>
              )}
            </section>
          );
        })()}

        <div className="mt-8">
          <Suspense fallback={null}>
            <SpendAnalyticsPanel room={room} />
          </Suspense>
        </div>

        <div className="mt-8">
          <Suspense fallback={null}>
            <HeadToHeadPanel
              teams={room.teams}
              defaultTeamA={myTeam?.teamCode ?? rankings[0]?.team.teamCode}
              defaultTeamB={rankings.find((r) => r.team.teamCode !== myTeam?.teamCode)?.team.teamCode}
              enforceMin18Rule={room.settings.enforceMin18Rule}
            />
          </Suspense>
        </div>

        <div className="mt-8">
          <Suspense fallback={null}>
            <AuctionReplayPanel
              lots={room.lotReplays ?? []}
              onInspectPlayer={(id) => setInspectedPlayerId(id)}
            />
          </Suspense>
        </div>

        <Suspense fallback={null}>
          <SeasonAndLineupPanel
            teams={room.teams}
            userTeam={myTeam}
            roomName={room.roomName}
            rankings={rankings}
            voiceOn={voiceOn}
            enforceMin18Rule={room.settings.enforceMin18Rule}
            onInspectPlayer={(id) => setInspectedPlayerId(id)}
            onOpenShareCard={() => setShareCardOpen(true)}
          />
        </Suspense>

        {shareCardOpen && (
          <Suspense fallback={null}>
            <ShareReportCardModal
              open={shareCardOpen}
              onClose={() => setShareCardOpen(false)}
              teams={room.teams}
              rankings={rankings}
              initialTeamCode={activeEntry?.team.teamCode ?? myTeam?.teamCode ?? null}
              roomName={room.roomName}
              enforceMin18={room.settings.enforceMin18Rule}
            />
          </Suspense>
        )}

        <footer className="mt-10 border-t border-line pt-5 text-center text-xs text-muted">
          BidCamp · Created by{' '}
          <span className="font-semibold text-ink">Subba Kishan Addagalla</span>
        </footer>
        {playerStatsModalNode}
      </main>
    );
  }

  // ==================== LIVE / PAUSED / SOLD / UNSOLD STAGE ====================
  const timerPct =
    room.phase === 'LIVE'
      ? Math.max(0, Math.min(100, (room.timerRemainingSec / room.settings.timerSeconds) * 100))
      : 0;
  const timerUrgent = room.phase === 'LIVE' && room.timerRemainingSec <= 3;
  const timerTension = room.phase === 'LIVE' && room.timerRemainingSec > 0 && room.timerRemainingSec <= 5;
  const tensionLabel =
    room.timerRemainingSec <= 1
      ? 'FINAL CALL!'
      : room.timerRemainingSec <= 3
        ? 'GOING TWICE…'
        : 'GOING ONCE…';

  const currentSetLabel = currentPlayer
    ? room.acceleratedStarted
      ? SET_LABELS.ACCELERATED
      : SET_LABELS[currentPlayer.setId]
    : 'Next Lot';

  const jump1Delta = room.settings.format === 'WPL' ? 10 : 50;
  const jump2Delta = room.settings.format === 'WPL' ? 25 : 100;
  const quickJump1 = nextBidLakhs + jump1Delta;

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

  const lastSaleBidCount = getLastSaleBidCount(room.bidLog);
  const activeSaleKey = room.lastSale ? makeSaleKey(room.lastSale) : null;
  const squadGap = getSquadGapInsight(myTeam, currentPlayer);
  const rivalThreats = getRivalPurseThreats(
    room,
    myTeam?.teamCode ?? null,
    currentPlayer,
    nextBidLakhs
  );

  const userHoldsBid =
    myTeam !== null &&
    room.currentBidderTeam === myTeam.teamCode &&
    (room.phase === 'LIVE' || room.phase === 'PAUSED');

  return (
    <main className="mx-auto max-w-[1560px] px-0 pb-0 pt-0 md:px-6 md:pb-16 md:pt-5">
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
        onRtmHike={onRtmHike}
        onPause={onPause}
        onResume={onResume}
        onSkip={onSkip}
        onOpenAccelerated={onOpenAccelerated}
        onEndAuction={onEndAuction}
        onSubmitSealedBid={onSubmitSealedBid}
        onLeaveRoom={onLeaveRoom}
        onOpenQueue={() => setQueueOpen(true)}
        onOpenTrade={() => setTradeOpen(true)}
        onInspectTeam={(code) => setInspectTeamCode(code)}
        onInspectPlayer={(id) => setInspectedPlayerId(id)}
        watchlist={watchlist}
        onToggleWatchlist={handleToggleWatchlist}
        activeSoundboard={activeSoundboard}
        onSendSoundboard={onSendSoundboard ? handleTriggerSoundboard : undefined}
        activeBluff={activeBluff}
        onSendBluff={onSendBluff ? handleTriggerBluff : undefined}
        squadGap={squadGap}
        liveSquadStatus={liveSquadStatus}
        rivalThreats={rivalThreats}
        spectators={room.spectators}
        onReleaseTeam={onReleaseTeam}
        onUndoLastLot={onUndoLastLot}
        onOpenAnalytics={() => setAnalyticsOpen(true)}
        onOpenReplay={() => setReplayOpen(true)}
        muted={muted}
        ambienceOn={ambienceOn}
        voiceOn={voiceOn}
        setVoiceMenuOpen={setVoiceMenuOpen}
        onToggleMute={handleToggleMute}
        onToggleAmbience={handleToggleAmbience}
        onToggleVoice={handleToggleVoice}
      />

      {/* Desktop Layout */}
      <div className="hidden md:block">
      {/* Room Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-bold tracking-wide text-ink">
            {room.roomName}
          </h1>
          {room.settings.isOfficial && (
            <span className="inline-flex items-center gap-1 rounded border border-gold/45 bg-gold-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold">
              <ShieldCheck className="h-3 w-3" />
              Official
            </span>
          )}
          {room.hostIsOwner && (
            <span className="inline-flex items-center gap-1 rounded border border-gold/30 bg-gold-soft/50 px-2 py-0.5 text-[10px] font-semibold text-gold">
              <Crown className="h-3 w-3" />
              Creator
            </span>
          )}
          {room.roomLocked && (
            <span className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted">
              <Lock className="h-3 w-3" />
              Seats Locked
            </span>
          )}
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
            {(room.spectators?.length ?? 0) > 0 && (
              <>
                {' · '}
                <span className="inline-flex items-center gap-1 font-medium text-accent-text">
                  <Eye className="h-3 w-3" />
                  {room.spectators!.length} watching
                </span>
              </>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSpeechSupported() && (
            <div className="relative flex items-center">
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
                aria-label="Choose auctioneer voice"
                title="Choose voice"
                className="cursor-pointer rounded-r-lg border border-l-0 border-line bg-surface px-2 py-2 text-xs text-muted transition-colors hover:bg-subtle"
              >
                ▾
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setQueueOpen(true)}
            title="Upcoming queue & watchlist cheat sheet"
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-subtle"
          >
            <ListOrdered className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              Queue{Object.keys(watchlist).length > 0 ? ` (${Object.keys(watchlist).length}★)` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAnalyticsOpen(true)}
            title="Live purse spend & inflation tracker"
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-subtle"
          >
            <BarChart3 className="h-3.5 w-3.5 text-accent-text" />
            <span className="hidden lg:inline">Analytics</span>
          </button>

          {(room.lotReplays?.length ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => setReplayOpen(true)}
              title="Scrub bid-by-bid auction replay timeline"
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-subtle"
            >
              <History className="h-3.5 w-3.5 text-gold" />
              <span className="hidden lg:inline">Replay</span>
            </button>
          )}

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
              {onSetVibe && (
                <div className="hidden xl:flex items-center rounded-lg border border-line bg-surface p-0.5 text-[11px] font-semibold">
                  {(['CLASSIC', 'BLITZ', 'DRAMA'] as AuctioneerMode[]).map((mode) => {
                    const active = (room.settings.auctioneerMode ?? 'CLASSIC') === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onSetVibe(mode)}
                        className={`cursor-pointer rounded-md px-2 py-1 transition-colors ${
                          active ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink'
                        }`}
                      >
                        {mode === 'CLASSIC' ? 'Classic' : mode === 'BLITZ' ? 'Blitz' : 'Drama'}
                      </button>
                    );
                  })}
                </div>
              )}
              {onStartSealedBid && (
                <button
                  type="button"
                  onClick={onStartSealedBid}
                  disabled={room.phase !== 'LIVE' && room.phase !== 'PAUSED'}
                  title="Drop a secret sealed-bid envelope on the current player"
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-gold/45 bg-gold-soft px-3 py-1.5 text-xs font-semibold text-gold hover:bg-gold/25 disabled:opacity-40"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">Drop Envelope</span>
                </button>
              )}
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
              {onOpenAccelerated &&
                room.settings.includeAccelerated &&
                !room.acceleratedStarted && (
                  <button
                    type="button"
                    onClick={onOpenAccelerated}
                    disabled={room.phase !== 'LIVE' && room.phase !== 'PAUSED'}
                    title="Move remaining pool to Team-Nominated Accelerated Round"
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-accent/45 bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent-text hover:bg-accent/20 disabled:opacity-35"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span className="hidden lg:inline">Accelerated</span>
                  </button>
                )}
              {onUndoLastLot && (
                <button
                  type="button"
                  onClick={onUndoLastLot}
                  disabled={!room.canUndoLastLot}
                  title={room.lastUndoLabel ? `Undo: ${room.lastUndoLabel}` : 'Undo last completed lot'}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-gold/45 bg-gold-soft px-3 py-1.5 text-xs font-semibold text-gold hover:bg-gold/25 disabled:opacity-35"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">Undo Last</span>
                </button>
              )}
              {onToggleChatMute && (
                <button
                  type="button"
                  onClick={() => onToggleChatMute(!room.chatMuted)}
                  title={room.chatMuted ? 'Unmute room chat' : 'Mute room chat'}
                  aria-label={room.chatMuted ? 'Unmute room chat' : 'Mute room chat'}
                  className={`cursor-pointer rounded-lg border p-2 transition-colors ${
                    room.chatMuted
                      ? 'border-crimson/55 bg-crimson-soft text-crimson'
                      : 'border-line bg-surface text-muted hover:text-ink'
                  }`}
                >
                  <MessageSquareOff className="h-4 w-4" />
                </button>
              )}
              {onToggleRoomLock && (
                <button
                  type="button"
                  onClick={() => onToggleRoomLock(!room.roomLocked)}
                  title={room.roomLocked ? 'Unlock seat claims' : 'Lock open seats'}
                  aria-label={room.roomLocked ? 'Unlock seat claims' : 'Lock open seats'}
                  className={`cursor-pointer rounded-lg border p-2 transition-colors ${
                    room.roomLocked
                      ? 'border-gold/55 bg-gold-soft text-gold'
                      : 'border-line bg-surface text-muted hover:text-ink'
                  }`}
                >
                  {room.roomLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                </button>
              )}
              {onHostAnnounce && (
                <button
                  type="button"
                  onClick={() => {
                    setAnnounceDraft(activeHostAnnouncement?.text ?? '');
                    setAnnounceOpen((v) => !v);
                  }}
                  title="Broadcast host banner"
                  aria-label="Broadcast host banner"
                  className={`cursor-pointer rounded-lg border p-2 transition-colors ${
                    announceOpen || activeHostAnnouncement
                      ? 'border-gold/55 bg-gold-soft text-gold'
                      : 'border-line bg-surface text-muted hover:text-gold'
                  }`}
                >
                  <Megaphone className="h-4 w-4" />
                </button>
              )}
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

      {hostAnnouncementBannerNode}

      {/* Main Grid */}
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        {/* Left & Center Stage */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          {/* Sealed-Bid Envelope Round OR Active Player Spotlight */}
          {room.phase === 'SEALED_BID' && room.sealedBid ? (
            <Suspense fallback={null}>
              <SealedBidPanel
                key={room.sealedBid.player.id}
                room={room}
                myTeam={myTeam}
                onSubmitSealedBid={onSubmitSealedBid ?? (() => {})}
              />
            </Suspense>
          ) : (
          <section
            data-gavel-target="desktop"
            className={`relative overflow-hidden rounded-2xl border border-line bg-stage text-white shadow-[0_16px_40px_rgba(0,0,0,0.45)] transition-all duration-300 will-change-transform ${
              timerTension ? 'bc-tension-stage' : ''
            } ${
              gavelImpact?.kind === 'hit1'
                ? 'bc-card-slam-1'
                : gavelImpact?.kind === 'hit2'
                  ? 'bc-card-slam-2'
                  : gavelImpact?.kind === 'break'
                    ? 'bc-card-slam-break'
                    : ''
            }`}
          >
            <div className="absolute inset-0 opacity-20">
              <img
                src={CARD_CREST_BG}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="absolute inset-0 bg-gradient-to-br from-stage/82 via-stage/92 to-canvas" />

            {(room.phase === 'SOLD' || room.phase === 'UNSOLD') && gavelImpact && (
              <GlassShatterOverlay
                stage={gavelImpact.kind === 'hit1' ? 'hairline' : 'shattered'}
                variant={room.phase === 'SOLD' ? 'sold' : 'unsold'}
                className="z-30"
              />
            )}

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

              {activeSoundboard && (
                <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-gold/40 bg-gold/15 px-3.5 py-2 text-xs font-semibold text-gold">
                  <div className="flex items-center gap-2">
                    <Volume1 className="h-4 w-4" />
                    <span>
                      {activeSoundboard.label} —{' '}
                      <span className="text-white">
                        {activeSoundboard.teamCode
                          ? `${activeSoundboard.teamCode} (${activeSoundboard.senderName})`
                          : activeSoundboard.senderName}
                      </span>
                    </span>
                  </div>
                </div>
              )}

              {activeBluff && (
                <div className="bc-bluff-pop mb-3 flex items-center justify-between gap-2 rounded-lg border border-rose-400/50 bg-rose-500/20 px-3.5 py-2 text-xs font-semibold text-rose-100">
                  <span>
                    <strong className="text-white">
                      {activeBluff.teamCode ?? activeBluff.senderName}
                    </strong>{' '}
                    to <strong className="text-stage-gold">{activeBluff.targetTeamCode}</strong>:
                    &nbsp;&ldquo;{activeBluff.text}&rdquo;
                  </span>
                </div>
              )}

              {timerTension && (
                <div
                  key={`t-${room.timerRemainingSec <= 1 ? 'final' : room.timerRemainingSec <= 3 ? 'twice' : 'once'}`}
                  className="bc-tension-banner mb-3 flex items-center justify-between gap-2 rounded-lg border border-crimson/65 bg-crimson/22 px-3.5 py-2 text-xs font-bold tracking-wider text-white"
                >
                  <span className="inline-flex items-center gap-2">
                    <Gavel className="h-4 w-4 text-stage-gold" />
                    {tensionLabel}
                  </span>
                  <span className="font-mono tabular-nums text-stage-gold">
                    {room.timerRemainingSec}s
                  </span>
                </div>
              )}

              {activeTargetEntry && currentPlayer && (
                <div
                  className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
                    activeTargetEntry.maxBidLakhs && room.currentBidLakhs > activeTargetEntry.maxBidLakhs
                      ? 'border-crimson/55 bg-crimson/20 text-[#FF9B9B]'
                      : 'border-gold/45 bg-gold/15 text-stage-gold'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    <span>
                      {activeTargetEntry.maxBidLakhs && room.currentBidLakhs > activeTargetEntry.maxBidLakhs
                        ? `Watchlist alert: ${currentPlayer.name} passed your ${formatLakhsToCrores(activeTargetEntry.maxBidLakhs)} ceiling!`
                        : `Target on the block: ${currentPlayer.name}`}
                    </span>
                  </div>
                  {activeTargetEntry.maxBidLakhs && (
                    <span className="font-mono tabular-nums">
                      Max {formatLakhsToCrores(activeTargetEntry.maxBidLakhs)}
                    </span>
                  )}
                </div>
              )}

              {!activeTargetEntry && upNextTarget && (
                <div className="mb-3 flex items-center gap-2 rounded-lg bg-white/[0.06] px-3 py-1.5 text-[11px] text-stage-gold">
                  <Star className="h-3 w-3 fill-current" />
                  <span>Up next target: <strong>{upNextTarget.name}</strong></span>
                </div>
              )}

              {currentPlayer ? (
                <div key={currentPlayer.id} className="bc-swap-in">
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-4 sm:gap-5">
                      <button
                        type="button"
                        onClick={() => setInspectedPlayerId(currentPlayer.id)}
                        aria-label={`View full stats for ${currentPlayer.name}`}
                        className="cursor-pointer shrink-0 rounded-xl transition-transform hover:scale-[1.02]"
                      >
                        <PlayerAvatar
                          playerId={currentPlayer.id}
                          name={currentPlayer.name}
                          role={currentPlayer.role}
                          size="xl"
                          className="border-white/15"
                        />
                      </button>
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
                        <div className="mt-1.5 flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setInspectedPlayerId(currentPlayer.id)}
                            className="cursor-pointer text-left"
                          >
                            <h2 className="font-display text-4xl font-bold leading-none tracking-wide text-white transition-colors hover:text-stage-highlight sm:text-5xl">
                              {currentPlayer.name}
                            </h2>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleWatchlist(currentPlayer.id)}
                            aria-label={activeTargetEntry ? 'Remove from watchlist' : 'Star target player'}
                            className={`cursor-pointer rounded-lg p-1.5 transition-colors ${
                              activeTargetEntry
                                ? 'bg-gold/25 text-stage-gold'
                                : 'bg-white/10 text-stage-muted hover:text-stage-gold'
                            }`}
                          >
                            <Star className={`h-4 w-4 ${activeTargetEntry ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                        <p className="mt-2 text-sm text-stage-muted">
                          {currentPlayer.specialty} · {currentPlayer.battingStyle}
                          {currentPlayer.bowlingStyle !== 'None'
                            ? ` · ${currentPlayer.bowlingStyle}`
                            : ''}
                        </p>
                        {squadGap && (
                          <div
                            className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                              squadGap.tone === 'need'
                                ? 'border-emerald-400/50 bg-emerald-500/18 text-emerald-200'
                                : squadGap.tone === 'warn'
                                  ? 'border-crimson/55 bg-crimson/18 text-[#FFA4A4]'
                                  : 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                            }`}
                          >
                            <span>{squadGap.text}</span>
                          </div>
                        )}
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

                  <div
                    className={`mt-6 grid grid-cols-2 gap-4 border-t border-white/12 pt-5 ${
                      currentPlayer.role === 'AR' ? 'sm:grid-cols-6' : 'sm:grid-cols-4'
                    }`}
                  >
                    <div>
                      <div className="text-xs text-stage-muted">Matches</div>
                      <div className="tabular-nums font-mono mt-0.5 text-xl font-semibold text-white">
                        {currentPlayer.stats.matches}
                      </div>
                    </div>
                    {currentPlayer.role === 'AR' ? (
                      <>
                        <div>
                          <div className="text-xs text-stage-muted">Runs</div>
                          <div className="tabular-nums font-mono mt-0.5 text-xl font-semibold text-white">
                            {currentPlayer.stats.runs.toLocaleString()}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-stage-muted">Strike Rate</div>
                          <div className="tabular-nums font-mono mt-0.5 text-xl font-semibold text-white">
                            {currentPlayer.stats.strikeRate.toFixed(1)}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-stage-muted">Wickets</div>
                          <div className="tabular-nums font-mono mt-0.5 text-xl font-semibold text-white">
                            {currentPlayer.stats.wickets}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-stage-muted">Economy</div>
                          <div className="tabular-nums font-mono mt-0.5 text-xl font-semibold text-white">
                            {currentPlayer.stats.economy > 0
                              ? currentPlayer.stats.economy.toFixed(1)
                              : '—'}
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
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
                      </>
                    )}
                    <div>
                      <div className="text-xs text-stage-muted">Past Teams</div>
                      <div className="mt-1 text-sm font-semibold text-stage-muted">
                        {currentPlayer.franchises.join(' · ')}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center text-stage-muted">Preparing next lot...</div>
              )}

              {/* Live Bid Bar + Timer */}
              <div
                className={`mt-6 rounded-xl bg-white/[0.08] p-5 backdrop-blur-sm transition-shadow duration-200 ${
                  timerUrgent ? 'bc-urgent-bar' : ''
                }`}
              >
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
                        timerUrgent
                          ? 'bc-urgent-pulse text-crimson-strong'
                          : room.timerRemainingSec <= 4 && room.phase === 'LIVE'
                            ? 'text-gold'
                            : 'text-white'
                      }`}
                    >
                      {room.timerRemainingSec}s
                    </div>
                  </div>
                </div>

                <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      timerUrgent
                        ? 'bg-crimson'
                        : room.timerRemainingSec <= 4 && room.phase === 'LIVE'
                          ? 'bg-gold'
                          : 'bg-accent'
                    }`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>

                {/* Live Value Meter */}
                {currentPlayer && (() => {
                  const val = evaluateLiveBidValue(
                    currentPlayer,
                    room.currentBidLakhs,
                    room.teams,
                    room.soldHistory
                  );
                  const posPct = Math.max(
                    3,
                    Math.min(
                      97,
                      ((room.currentBidLakhs - val.estimatedMinLakhs * 0.75) /
                        Math.max(100, val.estimatedMaxLakhs * 1.25 - val.estimatedMinLakhs * 0.75)) *
                        100
                    )
                  );
                  return (
                    <div className="mt-4 border-t border-white/10 pt-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-2">
                          <span
                            className={`font-semibold ${
                              val.verdict === 'STEAL'
                                ? 'text-stage-highlight'
                                : val.verdict === 'OVERPAY'
                                  ? 'text-[#FF8A8A]'
                                  : 'text-stage-gold'
                            }`}
                          >
                            {val.verdict === 'STEAL'
                              ? 'Steal zone'
                              : val.verdict === 'OVERPAY'
                                ? 'Overpay zone'
                                : 'Fair market value'}
                          </span>
                          <span className="hidden sm:inline text-stage-muted">
                            {val.summary}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-stage-muted">
                          Est. {formatLakhsToCrores(val.estimatedMinLakhs)} –{' '}
                          {formatLakhsToCrores(val.estimatedMaxLakhs)}
                        </span>
                      </div>
                      <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div className="absolute inset-y-0 left-0 w-1/3 bg-emerald-400/55" aria-hidden="true" />
                        <div className="absolute inset-y-0 left-1/3 w-1/3 bg-amber-400/55" aria-hidden="true" />
                        <div className="absolute inset-y-0 right-0 w-1/3 bg-rose-400/55" aria-hidden="true" />
                        <div
                          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#070b14] bg-white shadow transition-all duration-300"
                          style={{ left: `${posPct}%` }}
                        />
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px] font-medium text-stage-muted">
                        <span className={val.verdict === 'STEAL' ? 'text-stage-highlight' : ''}>Steal</span>
                        <span className={val.verdict === 'FAIR' ? 'text-stage-gold' : ''}>Fair value</span>
                        <span className={val.verdict === 'OVERPAY' ? 'text-[#FF8A8A]' : ''}>Overpay</span>
                      </div>
                    </div>
                  );
                })()}

                {/* Rival Purse Threat Radar */}
                {room.phase === 'LIVE' && rivalThreats.length > 0 && (
                  <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-[11px]">
                    <span className="font-semibold text-stage-muted">Watch out for:</span>
                    {rivalThreats.map((rt) => (
                      <span
                        key={rt.teamCode}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-black/30 px-2.5 py-0.5 font-mono tabular-nums text-white"
                      >
                        <TeamCrest teamCode={rt.teamCode} size="xs" className="!h-3.5 !w-3.5 !rounded-sm" />
                        <span className="font-bold">{rt.teamCode}</span>
                        <span className="text-stage-gold">{formatLakhsToCrores(rt.purseLakhs)}</span>
                        <span className="text-stage-muted">({rt.slotsNeeded} left)</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* RTM 3-Stage Decision Banner (Real IPL One Final Hike Rule) */}
              {room.phase === 'RTM_DECISION' && room.pendingRtm && (() => {
                const rtm = room.pendingRtm;
                const stage = rtm.stage ?? 'RTM_CALL';
                const isRtmOwner = myTeam?.teamCode === rtm.rtmTeam;
                const isWinningOwner = myTeam?.teamCode === rtm.winningTeam;
                const stageTitle =
                  stage === 'RTM_CALL'
                    ? 'RTM Step 1/3 · Previous Franchise Call'
                    : stage === 'FINAL_HIKE'
                      ? 'RTM Step 2/3 · One Final Hike Window'
                      : 'RTM Step 3/3 · Match Final Raised Price';

                return (
                  <div className="mt-5 flex flex-col gap-4 rounded-xl border border-gold/40 bg-gold/20 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-stage-gold">
                        <span>{stageTitle}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{rtm.remainingSec}s left</span>
                      </div>
                      <div className="font-display mt-1 text-2xl font-bold text-white">
                        {stage === 'FINAL_HIKE'
                          ? `${FRANCHISE_MAP[rtm.winningTeam].name}: raise above ${formatLakhsToCrores(rtm.amountLakhs)}?`
                          : `${FRANCHISE_MAP[rtm.rtmTeam].name} can match ${formatLakhsToCrores(rtm.amountLakhs)} for ${rtm.player.name}`}
                      </div>
                      <div className="mt-0.5 text-xs text-[#E5E9E7]">
                        Winning bid held by {FRANCHISE_MAP[rtm.winningTeam].name}
                        {rtm.hikeApplied
                          ? ` · Hiked from ${formatLakhsToCrores(rtm.originalBidLakhs)}`
                          : ''}
                      </div>
                    </div>

                    {stage === 'RTM_CALL' || stage === 'FINAL_MATCH' ? (
                      isRtmOwner ? (
                        <div className="flex shrink-0 flex-wrap gap-2.5">
                          <button
                            type="button"
                            onClick={() => onRtmDecision(true)}
                            className="cursor-pointer rounded-xl bg-gold px-5 py-2.5 text-sm font-bold text-[#050811] transition-colors hover:bg-gold-strong"
                          >
                            {stage === 'RTM_CALL'
                              ? 'Raise RTM Card'
                              : `Match ${formatLakhsToCrores(rtm.amountLakhs)}`}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRtmDecision(false)}
                            className="cursor-pointer rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
                          >
                            {stage === 'RTM_CALL' ? 'Pass' : 'Walk Away'}
                          </button>
                        </div>
                      ) : (
                        <div className="shrink-0 text-xs font-medium text-stage-gold">
                          Waiting on {rtm.rtmTeam}...
                        </div>
                      )
                    ) : isWinningOwner ? (
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {[50, 100, 200].map((bump) => (
                          <button
                            key={bump}
                            type="button"
                            onClick={() => onRtmHike?.(rtm.amountLakhs + bump, false)}
                            className="cursor-pointer rounded-xl bg-gold px-3.5 py-2 text-xs font-bold text-[#050811] hover:bg-gold-strong"
                          >
                            +{formatLakhsToCrores(bump)}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => onRtmHike?.(undefined, true)}
                          className="cursor-pointer rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
                        >
                          Hold Price
                        </button>
                      </div>
                    ) : (
                      <div className="shrink-0 text-xs font-medium text-stage-gold">
                        Waiting on {rtm.winningTeam} to set final hike...
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* SOLD / UNSOLD Instant Replay Banner + Crowd Steal/Overpay Vote */}
              {(room.phase === 'SOLD' || room.phase === 'UNSOLD') && room.lastSale && (() => {
                const sale = room.lastSale;
                const isSold = sale.status === 'SOLD' && sale.teamCode !== null;
                const diff = sale.amountLakhs - sale.player.basePriceLakhs;
                const pct =
                  sale.player.basePriceLakhs > 0
                    ? Math.round((diff / sale.player.basePriceLakhs) * 100)
                    : 0;
                const voteSummary = activeSaleKey ? saleVotes[activeSaleKey] : undefined;
                const myChoice = activeSaleKey ? mySaleVotes[activeSaleKey] : undefined;
                const stealCount = voteSummary?.stealCount ?? 0;
                const overpayCount = voteSummary?.overpayCount ?? 0;
                const totalVotes = stealCount + overpayCount;
                const stealPct = totalVotes > 0 ? Math.round((stealCount / totalVotes) * 100) : 50;

                return (
                  <div
                    className={`animate-gavel-slam mt-5 rounded-xl border p-5 ${
                      isSold ? 'border-accent/35 bg-accent-soft' : 'border-crimson/35 bg-crimson-soft'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <PlayerAvatar
                          playerId={sale.player.id}
                          name={sale.player.name}
                          role={sale.player.role}
                          size="lg"
                        />
                        {sale.teamCode ? (
                          <TeamCrest teamCode={sale.teamCode} size="md" />
                        ) : (
                          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-crimson/30 text-[#FCA5A5]">
                            <Gavel className="h-5 w-5" />
                          </div>
                        )}
                        <div>
                          <div
                            className={`font-display text-3xl font-bold tracking-wide ${
                              isSold ? 'text-stage-highlight' : 'text-[#FCA5A5]'
                            }`}
                          >
                            {isSold ? `${sale.viaRtm ? 'RTM TO' : 'SOLD TO'} ${sale.teamCode}` : 'UNSOLD'}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 text-sm text-white">
                            <span>{sale.player.name}</span>
                            {isSold && (
                              <>
                                <span className="font-mono font-bold text-stage-gold">
                                  {formatLakhsToCrores(sale.amountLakhs)}
                                </span>
                                {diff > 0 && (
                                  <span className="font-mono text-xs text-stage-highlight">
                                    (+{pct}% over base)
                                  </span>
                                )}
                                {lastSaleBidCount > 0 && (
                                  <span className="font-mono text-xs text-stage-muted">
                                    · {lastSaleBidCount} {lastSaleBidCount === 1 ? 'bid' : 'bids'}
                                  </span>
                                )}
                                {room.settings.format === 'MINI' &&
                                  sale.player.overseas &&
                                  sale.amountLakhs > 1800 && (
                                    <span className="mt-1 inline-flex items-center rounded-md bg-amber-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                                      Fee cap: ₹18 Cr payout · {formatLakhsToCrores(sale.amountLakhs - 1800)} to BCCI Welfare Fund
                                    </span>
                                  )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {isSold && activeSaleKey && onVoteSale ? (
                        <div className="flex flex-col gap-1.5 min-w-[210px]">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleVoteSaleLocal(activeSaleKey, 'STEAL')}
                              className={`cursor-pointer flex-1 rounded-lg border px-3 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                                myChoice === 'STEAL'
                                  ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                                  : 'border-white/20 bg-black/25 text-white hover:border-emerald-400/60'
                              }`}
                            >
                              💎 Steal{totalVotes > 0 ? ` ${stealCount}` : ''}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleVoteSaleLocal(activeSaleKey, 'OVERPAY')}
                              className={`cursor-pointer flex-1 rounded-lg border px-3 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                                myChoice === 'OVERPAY'
                                  ? 'border-rose-400 bg-rose-500/25 text-rose-200'
                                  : 'border-white/20 bg-black/25 text-white hover:border-rose-400/60'
                              }`}
                            >
                              🔥 Overpay{totalVotes > 0 ? ` ${overpayCount}` : ''}
                            </button>
                          </div>
                          {totalVotes > 0 && (
                            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                              <div
                                className="h-full bg-emerald-400 transition-all duration-300"
                                style={{ width: `${stealPct}%` }}
                              />
                              <div className="h-full flex-1 bg-rose-400 transition-all duration-300" />
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs text-stage-muted">Next player coming up...</div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Live Squad Needs & Balance Warnings right above Bidding Paddle */}
              {myTeam && liveSquadStatus && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-white/12 pt-3 text-xs">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-stage-muted tabular-nums">
                    <span>
                      OS Left{' '}
                      <strong className={liveSquadStatus.osLeft <= 1 ? 'text-stage-gold' : 'text-white'}>
                        {liveSquadStatus.osLeft}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      WK{' '}
                      <strong className={liveSquadStatus.wkCount === 0 ? 'text-[#FF8A8A]' : 'text-white'}>
                        {liveSquadStatus.wkCount}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Pace{' '}
                      <strong className={liveSquadStatus.paceScore < 68 ? 'text-stage-gold' : 'text-stage-highlight'}>
                        {liveSquadStatus.paceScore}/100
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Spin{' '}
                      <strong className={liveSquadStatus.spinScore < 64 ? 'text-stage-gold' : 'text-stage-highlight'}>
                        {liveSquadStatus.spinScore}/100
                      </strong>
                    </span>
                  </div>

                  {liveSquadStatus.alerts.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      {liveSquadStatus.alerts.slice(0, 3).map((alert, idx) => {
                        const toneCls =
                          alert.tone === 'crimson'
                            ? 'text-[#FFA4A4]'
                            : alert.tone === 'gold'
                              ? 'text-stage-gold'
                              : alert.tone === 'accent'
                                ? 'text-stage-highlight'
                                : 'text-stage-muted';
                        return (
                          <React.Fragment key={alert.id}>
                            {idx > 0 && (
                              <span aria-hidden="true" className="text-white/25">
                                ·
                              </span>
                            )}
                            <span className={`font-semibold ${toneCls}`}>{alert.text}</span>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Bidding Action Paddle */}
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
                      className="cursor-pointer inline-flex min-h-[50px] items-center gap-2.5 whitespace-nowrap rounded-xl bg-accent px-7 text-base font-bold text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-slate-400"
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
                    const slotReserveLakhs = room.settings.format === 'WPL' ? 10 : 30;
                    const maxAllowed = myTeam.purseLakhs - slotsAfter * slotReserveLakhs;
                    const quickJump2 = nextBidLakhs + jump2Delta;
                    return (
                      <>
                        {quickJump1 <= maxAllowed && (
                          <button
                            type="button"
                            onClick={() => onBid(quickJump1)}
                            className="cursor-pointer whitespace-nowrap rounded-xl border border-white/20 bg-white/[0.08] px-3.5 py-3 text-xs font-semibold text-white transition-colors hover:bg-white/[0.16] active:scale-[0.98]"
                          >
                            +{formatCompactCurrency(jump1Delta)} ({formatLakhsToCrores(quickJump1)})
                          </button>
                        )}
                        {quickJump2 <= maxAllowed && (
                          <button
                            type="button"
                            onClick={() => onBid(quickJump2)}
                            className="cursor-pointer whitespace-nowrap rounded-xl border border-white/20 bg-white/[0.08] px-3.5 py-3 text-xs font-semibold text-white transition-colors hover:bg-white/[0.16] active:scale-[0.98]"
                          >
                            +{formatCompactCurrency(jump2Delta)} ({formatLakhsToCrores(quickJump2)})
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
                  {onSendSoundboard && (
                    <>
                      <span className="mx-1 h-4 w-px bg-white/15" aria-hidden="true" />
                      {SOUNDBOARD_ITEMS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleTriggerSoundboard(item.id)}
                          title={`${item.label} (5s cooldown)`}
                          className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-gold/30 bg-gold/12 px-2 py-1 text-[11px] font-semibold text-stage-gold transition-colors hover:bg-gold/25"
                        >
                          <Volume1 className="h-3 w-3" />
                          <span>{item.shortLabel}</span>
                        </button>
                      ))}
                    </>
                  )}
                  {onSendBluff && room.phase === 'LIVE' && room.currentBidderTeam && !userHoldsBid && (
                    <>
                      <span className="mx-1 h-4 w-px bg-white/15" aria-hidden="true" />
                      {BLUFF_CALLOUTS.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => handleTriggerBluff(b.id)}
                          title={`Tease ${room.currentBidderTeam}: "${b.label}" (6s cooldown)`}
                          className="cursor-pointer rounded-lg border border-rose-400/35 bg-rose-500/15 px-2 py-1 text-[11px] font-semibold text-rose-200 transition-colors hover:bg-rose-500/30"
                        >
                          {b.shortLabel}
                        </button>
                      ))}
                    </>
                  )}
                </div>

                {awards.mostExpensive && (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-stage-muted">
                    <span>
                      Top Buy:{' '}
                      <button
                        type="button"
                        onClick={() => setInspectedPlayerId(awards.mostExpensive!.playerId)}
                        className="cursor-pointer font-bold text-white hover:text-stage-highlight hover:underline"
                      >
                        {awards.mostExpensive.name}
                      </button>{' '}
                      <span className="font-mono text-stage-gold">
                        {formatLakhsToCrores(awards.mostExpensive.priceLakhs)}
                      </span>
                    </span>
                    {awards.steal && awards.steal.playerId !== awards.mostExpensive.playerId && (
                      <span>
                        Steal:{' '}
                        <button
                          type="button"
                          onClick={() => setInspectedPlayerId(awards.steal!.playerId)}
                          className="cursor-pointer font-bold text-stage-highlight hover:underline"
                        >
                          {awards.steal.name}
                        </button>{' '}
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
          )}

          {/* Bid Tape / Chat / My Squad Panel */}
          <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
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
                {room.spectators && room.spectators.length > 0 && (
                  <div className="mb-2.5 flex items-center gap-1.5 border-b border-subtle pb-2 text-xs text-muted">
                    <Eye className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                    <span className="truncate">
                      <strong className="text-ink">Spectator Gallery ({room.spectators.length}):</strong>{' '}
                      {room.spectators.map((s) => s.name).join(', ')}
                    </span>
                  </div>
                )}
                <div className="max-h-48 space-y-2 overflow-y-auto pr-1 text-sm">
                  {room.chat.length === 0 ? (
                    <div className="py-6 text-center text-xs text-muted">
                      No messages yet. Say hello to managers and spectators!
                    </div>
                  ) : (
                    room.chat.map((c) => (
                      <div key={c.id} className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-semibold text-accent-text">
                            {c.teamCode ? `${c.teamCode} · ` : 'Spectator · '}
                            {c.senderName}:
                          </span>{' '}
                          <span className="text-ink break-words">{c.text}</span>
                        </div>
                        {isHost && onDeleteChatMessage && (
                          <button
                            type="button"
                            onClick={() => onDeleteChatMessage(c.id, 'ROOM')}
                            title="Delete message"
                            aria-label="Delete message"
                            className="cursor-pointer shrink-0 rounded p-1 text-muted opacity-60 transition-opacity hover:bg-crimson-soft hover:text-crimson hover:opacity-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleChatSubmit} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    maxLength={200}
                    disabled={Boolean(room.chatMuted && !isHost)}
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder={room.chatMuted && !isHost ? 'Chat is muted by host' : 'Send a message...'}
                    className="w-full rounded-lg border border-input-line bg-surface px-3 py-2 text-base sm:text-sm text-ink placeholder-placeholder focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={Boolean(room.chatMuted && !isHost)}
                    aria-label="Send message"
                    className="cursor-pointer rounded-lg bg-accent p-2.5 text-accent-ink hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45"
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
                      <button
                        key={p.playerId}
                        type="button"
                        onClick={() => setInspectedPlayerId(p.playerId)}
                        className="group flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl bg-canvas px-3 py-2 text-left text-sm transition-colors hover:bg-subtle"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-ink transition-colors group-hover:text-accent-text">
                              {p.name}
                            </div>
                            <div className="text-xs text-muted">
                              {p.role} {p.overseas ? '· OS' : ''}
                            </div>
                          </div>
                        </div>
                        <span className="tabular-nums font-mono shrink-0 text-xs font-semibold text-accent-text">
                          {formatLakhsToCrores(p.priceLakhs)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Up Next Queue Preview */}
          {(() => {
            const nextPlayers = room.queueIds
              .slice(room.currentPlayerIndex + 1, room.currentPlayerIndex + 4)
              .map((id) => PLAYER_MAP[id] || room.customPlayers.find((p) => p.id === id) || null)
              .filter((p): p is NonNullable<typeof p> => Boolean(p));
            if (nextPlayers.length === 0) return null;
            return (
              <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-subtle">
                  <h3 className="text-xs font-semibold text-muted">Coming up next</h3>
                  <button
                    type="button"
                    onClick={() => setQueueOpen(true)}
                    className="cursor-pointer text-xs font-semibold text-accent-text hover:underline"
                  >
                    View full queue
                  </button>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  {nextPlayers.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setInspectedPlayerId(p.id)}
                      className="group flex w-full cursor-pointer items-center gap-3 rounded-xl bg-surface-alt px-3 py-2.5 text-left transition-colors hover:bg-subtle"
                    >
                      <PlayerAvatar playerId={p.id} name={p.name} role={p.role} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-ink transition-colors group-hover:text-accent-text">
                          {p.name}
                        </div>
                        <div className="text-[11px] text-muted">
                          #{idx + 1} · {p.role} ·{' '}
                          <span className="font-mono text-ink-soft">
                            {formatLakhsToCrores(p.basePriceLakhs)}
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            );
          })()}
        </div>

        {/* Right Rail: My Purse Card & Franchise Purses */}
        <aside className="space-y-4 lg:col-span-4">
          {myTeam && (() => {
            const myPursePct =
              myTeam.initialPurseLakhs > 0
                ? Math.max(0, Math.min(100, Math.round((myTeam.purseLakhs / myTeam.initialPurseLakhs) * 100)))
                : 0;
            const myOverseas = myTeam.players.filter((p) => p.overseas).length;
            return (
              <div className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <TeamCrest teamCode={myTeam.teamCode} size="xs" className="!h-7 !w-7 !rounded-md" />
                    <span className="text-xs font-semibold text-ink">
                      {myTeam.teamCode}{' '}
                      <span className="font-normal text-muted">· your purse</span>
                    </span>
                  </div>
                  <span className="font-mono text-xs font-medium tabular-nums text-muted">
                    {myPursePct}% left
                  </span>
                </div>

                <div className="mt-2 font-display text-4xl font-bold leading-none tabular-nums text-ink">
                  {formatLakhsToCrores(myTeam.purseLakhs)}
                </div>

                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-subtle">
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

                <div className="mt-4 grid grid-cols-3 gap-2 border-b border-subtle pb-4">
                  <div>
                    <div className="text-[11px] text-muted">Squad</div>
                    <div className="mt-0.5 font-mono text-[15px] font-bold tabular-nums text-ink">
                      {myTeam.players.length}/{myTeam.maxSquad}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted">Overseas</div>
                    <div className="mt-0.5 font-mono text-[15px] font-bold tabular-nums text-ink">
                      {myOverseas}/{myTeam.maxOverseas}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted">RTM</div>
                    <div className="mt-0.5 font-mono text-[15px] font-bold tabular-nums text-gold">
                      {room.settings.enableRtm ? myTeam.rtmRemaining : 0}
                    </div>
                  </div>
                </div>

                <div className="mt-3.5 grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setQueueOpen(true)}
                    className="cursor-pointer min-h-[38px] rounded-xl bg-surface-alt px-2 text-xs font-semibold text-ink transition-colors hover:bg-subtle active:scale-[0.98]"
                  >
                    Set list
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectTeamCode(myTeam.teamCode)}
                    className="cursor-pointer min-h-[38px] rounded-xl bg-surface-alt px-2 text-xs font-semibold text-ink transition-colors hover:bg-subtle active:scale-[0.98]"
                  >
                    My squad
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('franchise-purses-list');
                      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }}
                    className="cursor-pointer min-h-[38px] rounded-xl bg-surface-alt px-2 text-xs font-semibold text-ink transition-colors hover:bg-subtle active:scale-[0.98]"
                  >
                    Teams
                  </button>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-subtle pt-2.5 text-[11px] text-muted">
                  <span className="inline-flex items-center gap-1">
                    <Eye className="h-3.5 w-3.5 text-accent-text" />
                    <span>{room.spectators?.length ?? 0} watching</span>
                  </span>
                  <button
                    type="button"
                    onClick={onReleaseTeam}
                    className="cursor-pointer font-semibold text-muted hover:text-ink"
                  >
                    Watch as spectator
                  </button>
                </div>
              </div>
            );
          })()}

          {!myTeam && (
            <div className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-ink">
                  <Eye className="h-4 w-4 text-accent-text" />
                  <span>Spectator Gallery</span>
                </div>
                {(room.spectators?.length ?? 0) > 0 && (
                  <span className="font-mono text-xs font-semibold text-accent-text">
                    {room.spectators!.length} watching
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs text-muted">
                You are watching the gavel live. Send reactions or join the room chat anytime, or inspect an AI franchise below to claim an open seat.
              </p>
            </div>
          )}

          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center justify-between border-b border-subtle pb-3">
              <h2 className="font-display flex items-center gap-2 text-2xl font-bold text-ink">
                <Users className="h-5 w-5 text-accent-text" />
                Franchise Purses
              </h2>
              <span className="text-xs text-muted">Tap to inspect</span>
            </div>

            <div id="franchise-purses-list" className="mt-2 divide-y divide-divider">
              {room.teams.map((team) => {
                const isMine = team.sessionId === sessionId;
                const isLeading = room.currentBidderTeam === team.teamCode;
                const overseas = team.players.filter((p) => p.overseas).length;
                const pursePct =
                  team.initialPurseLakhs > 0
                    ? Math.round((team.purseLakhs / team.initialPurseLakhs) * 100)
                    : 0;

                return (
                  <div key={team.teamCode} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setInspectTeamCode(team.teamCode)}
                      className={`cursor-pointer min-w-0 flex-1 rounded-lg px-2.5 py-2.5 text-left transition-colors ${
                        isLeading
                          ? 'bg-gold-soft'
                          : isMine
                            ? 'bg-accent-soft'
                            : 'hover:bg-surface-alt'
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
                                  Leading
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
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-subtle">
                        <div
                          className={`h-full rounded-full ${isLeading ? 'bg-gold' : 'bg-accent'}`}
                          style={{ width: `${pursePct}%` }}
                        />
                      </div>
                    </button>
                    {isHost && onKickTeam && !team.isAI && !isMine && (
                      confirmKickTeam === team.teamCode ? (
                        <div className="flex shrink-0 flex-col gap-1 pr-1">
                          <button
                            type="button"
                            onClick={() => {
                              onKickTeam(team.teamCode);
                              setConfirmKickTeam(null);
                            }}
                            className="cursor-pointer rounded bg-crimson px-1.5 py-0.5 text-[10px] font-bold text-white hover:opacity-90"
                          >
                            AI
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmKickTeam(null)}
                            className="cursor-pointer rounded bg-subtle px-1.5 py-0.5 text-[10px] text-muted hover:text-ink"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmKickTeam(team.teamCode)}
                          title={`Hand ${team.teamCode} back to AI`}
                          aria-label={`Kick ${team.managerName} from ${team.teamCode}`}
                          className="cursor-pointer shrink-0 rounded-lg p-1.5 text-muted hover:bg-crimson-soft hover:text-crimson"
                        >
                          <UserX className="h-3.5 w-3.5" />
                        </button>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
      </div>

      {/* Squad Inspector Modal */}
      {inspectedTeam && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4 backdrop-blur-md"
          onClick={() => setInspectTeamCode(null)}
        >
          <div
            className="animate-sheet-up max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 pb-sheet shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:rounded-2xl sm:p-6 sm:pb-sheet"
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
                {inspectedTeam.players.map((p) => {
                  const canReauction = Boolean(
                    isHost &&
                      onReauctionPlayer &&
                      !p.isRetained &&
                      (room.phase === 'LIVE' || room.phase === 'PAUSED')
                  );
                  return (
                    <li key={p.playerId} className="flex items-center justify-between gap-2 py-2.5">
                      <button
                        type="button"
                        onClick={() => setInspectedPlayerId(p.playerId)}
                        className="group flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 text-left"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-ink transition-colors group-hover:text-accent-text">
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
                      </button>
                      {canReauction && (
                        confirmReauctionId === p.playerId ? (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onReauctionPlayer?.(p.playerId);
                                setConfirmReauctionId(null);
                                setInspectTeamCode(null);
                              }}
                              className="cursor-pointer rounded-md bg-gold px-2 py-1 text-[10px] font-bold text-[#050811] hover:bg-gold/90"
                            >
                              Refund & Re-bid
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmReauctionId(null)}
                              aria-label="Cancel re-auction"
                              className="cursor-pointer rounded-md p-1 text-muted hover:text-ink"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmReauctionId(p.playerId)}
                            title="Refund purse and re-auction next"
                            aria-label={`Re-auction ${p.name}`}
                            className="cursor-pointer shrink-0 rounded-lg border border-gold/35 bg-gold-soft/50 p-1.5 text-gold hover:bg-gold-soft"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {inspectedTeam.isAI && !myTeam && (!room.roomLocked || isHost) && (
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
            {isHost && onKickTeam && !inspectedTeam.isAI && inspectedTeam.sessionId !== sessionId && (
              <button
                type="button"
                onClick={() => {
                  onKickTeam(inspectedTeam.teamCode);
                  setInspectTeamCode(null);
                }}
                className="cursor-pointer mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-crimson/45 bg-crimson-soft py-2.5 text-sm font-semibold text-crimson hover:opacity-90"
              >
                <UserX className="h-4 w-4" />
                <span>Hand {inspectedTeam.teamCode} Back to AI</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Dramatic Hammer Down Overlay (SOLD / RTM / UNSOLD) */}
      {(room.phase === 'SOLD' || room.phase === 'UNSOLD') && room.lastSale && (
        <>
          <Suspense fallback={null}>
            <Gavel3DEffect
              key={`g3d-${activeSaleKey ?? room.lastSale.player.id}-${room.lastSale.status}`}
              mode={room.lastSale.status === 'SOLD' ? 'SOLD' : 'UNSOLD'}
              saleKey={activeSaleKey ?? room.lastSale.player.id}
              accentHex={
                room.lastSale.teamCode
                  ? FRANCHISE_MAP[room.lastSale.teamCode]?.accentColor
                  : undefined
              }
              onImpact={handleGavelImpact}
            />
          </Suspense>
          <HammerDownOverlay
            lastSale={room.lastSale}
            phase={room.phase}
            lotBidCount={lastSaleBidCount}
            saleVote={activeSaleKey ? saleVotes[activeSaleKey] ?? null : null}
            myVote={activeSaleKey ? mySaleVotes[activeSaleKey] ?? null : null}
            onVoteSale={onVoteSale ? handleVoteSaleLocal : undefined}
            impactKind={gavelImpact?.kind ?? null}
            cracked={Boolean(gavelImpact)}
          />
        </>
      )}

      {queueOpen && (
        <Suspense fallback={null}>
          <QueueDrawerModal
            open={queueOpen}
            room={room}
            onClose={() => setQueueOpen(false)}
            watchlist={watchlist}
            onToggleWatchlist={handleToggleWatchlist}
            onSetWatchlistMaxBid={handleSetWatchlistMaxBid}
            onInspectPlayer={(id) => setInspectedPlayerId(id)}
          />
        </Suspense>
      )}

      {analyticsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4 backdrop-blur-md"
          onClick={() => setAnalyticsOpen(false)}
        >
          <div
            className="animate-sheet-up flex max-h-[90vh] w-full max-w-4xl flex-col overflow-y-auto rounded-t-2xl border border-line bg-canvas p-5 pb-sheet shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:rounded-2xl sm:p-6 sm:pb-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-subtle pb-3">
              <h2 className="font-display text-3xl font-bold text-ink">
                Live Spend &amp; Inflation Analytics
              </h2>
              <button
                type="button"
                onClick={() => setAnalyticsOpen(false)}
                aria-label="Close analytics"
                className="cursor-pointer rounded-full p-2 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <Suspense fallback={null}>
              <SpendAnalyticsPanel room={room} />
            </Suspense>
          </div>
        </div>
      )}

      {replayOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4 backdrop-blur-md"
          onClick={() => setReplayOpen(false)}
        >
          <div
            className="animate-sheet-up flex max-h-[90vh] w-full max-w-5xl flex-col overflow-y-auto rounded-t-2xl border border-line bg-canvas p-5 pb-sheet shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:rounded-2xl sm:p-6 sm:pb-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-subtle pb-3">
              <h2 className="font-display text-3xl font-bold text-ink">
                Live Auction Replay &amp; Bid Timeline
              </h2>
              <button
                type="button"
                onClick={() => setReplayOpen(false)}
                aria-label="Close auction replay"
                className="cursor-pointer rounded-full p-2 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <Suspense fallback={null}>
              <AuctionReplayPanel
                lots={room.lotReplays ?? []}
                onInspectPlayer={(id) => setInspectedPlayerId(id)}
              />
            </Suspense>
          </div>
        </div>
      )}

      {myTeam && tradeOpen && (
        <Suspense fallback={null}>
          <TradeModal
            open={tradeOpen}
            room={room}
            myTeam={myTeam}
            initialPartnerTeam={tradeInitialPartner}
            onClose={() => {
              setTradeOpen(false);
              setTradeInitialPartner(null);
            }}
            onProposeTrade={onProposeTrade}
            onRespondTrade={onRespondTrade}
            onSendTradeChat={(text, targetTeamCode) =>
              onSendChat(text, { channel: 'TRADE', targetTeamCode })
            }
          />
        </Suspense>
      )}

      <VoiceMenuPanel
        open={voiceMenuOpen}
        voices={voices}
        selectedVoiceURI={selectedVoiceURI}
        selectedProfileId={selectedVoiceProfileId}
        onSelectVoice={handleSelectVoice}
        onSelectProfile={handleSelectVoiceProfile}
        onPreview={speakVoicePreview}
        onClose={() => setVoiceMenuOpen(false)}
      />

      {playerStatsModalNode}
    </main>
  );
};
