import express from 'express';
import http from 'http';
import path from 'path';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { randomUUID } from 'crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  AuctionFormat,
  AuctionReaction,
  AuctionSettings,
  AuctioneerMode,
  BLUFF_CALLOUTS,
  BidLogEntry,
  BidWarState,
  BiddingWarHighlight,
  BluffCalloutId,
  BluffEvent,
  BoughtPlayer,
  ChatMessage,
  ClientToServerMessage,
  CustomPlayerInput,
  DuelQuestion,
  DuelRoomState,
  LotReplayEntry,
  LotReplayStep,
  LotReplayStepType,
  MAX_ACCELERATED_NOMINATIONS_PER_TEAM,
  MAX_CAPPED_RETENTIONS,
  MAX_RETENTION_PICKS,
  MAX_UNCAPPED_RETENTIONS,
  MINI_OVERSEAS_FEE_CAP_LAKHS,
  MIN_SQUAD_FOR_QUALIFICATION,
  OFFICIAL_BASE_PRICE_SLABS_LAKHS,
  OFFICIAL_WPL_BASE_PRICE_SLABS_LAKHS,
  Player,
  PublicRoomSummary,
  RoomState,
  SOUNDBOARD_ITEMS,
  SaleVoteChoice,
  SaleVoteSummary,
  SealedBidEntry,
  ServerToClientMessage,
  SoundboardEvent,
  SoundboardId,
  SpectatorInfo,
  TeamCode,
  TeamSlotState,
  TradeNotice,
  TradeProposal,
  formatCompactCurrency,
  getNextBidLakhs,
  getRetentionSlabLakhs,
  getRtmCardsForRetentions,
} from './src/shared/types.ts';
import { DEFAULT_TEAM_ORDER, FRANCHISE_MAP } from './src/data/teams.ts';
import { PLAYER_PHOTO_URLS } from './src/data/playerPhotoMap.ts';
import {
  FRANCHISE_RETENTIONS,
  IPL_PLAYERS,
  PLAYER_MAP,
  buildAuctionQueue,
} from './src/data/players.ts';
import { computePersonalityMultiplier, getFranchisePersonality } from './src/shared/franchiseAI.ts';
import {
  computeManagerBadges,
  estimatePlayerMarketValue,
  validateAndEvaluateTrade,
} from './src/shared/tradeValuation.ts';
import { isSiteOwnerEmail } from './src/shared/owner.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let firebaseAdminProjectId: string | null = null;
try {
  const cfgRaw = readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
  const parsed = JSON.parse(cfgRaw) as { projectId?: string };
  if (parsed.projectId) {
    firebaseAdminProjectId = parsed.projectId;
  }
} catch {
  firebaseAdminProjectId = process.env.GOOGLE_CLOUD_PROJECT || null;
}

const adminApp = firebaseAdminProjectId
  ? getApps().length > 0
    ? getApps()[0]
    : initializeApp({ projectId: firebaseAdminProjectId })
  : null;

async function verifyFirebaseIdToken(
  token: string | undefined
): Promise<{ uid: string; email: string | null; emailVerified: boolean; isSiteOwner: boolean } | null> {
  if (!adminApp || !token || typeof token !== 'string' || token.length < 20) return null;
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    const email = typeof decoded.email === 'string' ? decoded.email : null;
    const emailVerified = Boolean(decoded.email_verified);
    return {
      uid: decoded.uid,
      email,
      emailVerified,
      isSiteOwner: isSiteOwnerEmail(email, emailVerified),
    };
  } catch {
    return null;
  }
}

const AI_MANAGER_NAMES: Record<TeamCode, string> = {
  CSK: 'Fleming Bot',
  MI: 'Jayawardene Bot',
  RCB: 'Flower Bot',
  KKR: 'Bravo Bot',
  SRH: 'Vettori Bot',
  RR: 'Dravid Bot',
  DC: 'Badani Bot',
  PBKS: 'Ponting Bot',
  GT: 'Nehra Bot',
  LSG: 'Langer Bot',
};

interface InternalClient {
  ws: WebSocket;
  roomId: string | null;
  duelId: string | null;
  sessionId: string | null;
  displayName: string;
  joinedAt?: number;
  uid?: string | null;
  emailVerified?: boolean;
  isSiteOwner?: boolean;
}

interface CompletedLotSnapshot {
  label: string;
  teams: TeamSlotState[];
  queueIds: string[];
  totalPoolSize: number;
  currentPlayerIndex: number;
  currentPlayer: Player | null;
  currentBidLakhs: number;
  currentBidderTeam: TeamCode | null;
  previousBidderTeam: TeamCode | null;
  unsoldIds: string[];
  soldHistory: BoughtPlayer[];
  biddingWars: BiddingWarHighlight[];
  lotReplays: LotReplayEntry[];
  sealedBidWinners: string[];
  lastSale: RoomState['lastSale'];
  acceleratedStarted: boolean;
  roundNumber: number;
}

interface InternalRoom {
  state: RoomState;
  clients: Set<InternalClient>;
  playerValuations: Map<string, Map<TeamCode, number>>;
  lastAiBidAt: number;
  aiNextDelayMs: number;
  phaseTransitionAt: number | null;
  rtmAiDecisionAt: number | null;
  recentBidders: TeamCode[];
  currentLotBidSteps: LotReplayStep[];
  sealedRevealActionAt: number | null;
  lastCompletedLotSnapshot: CompletedLotSnapshot | null;
  lastSoundboardAt: Map<string, number>;
  lastBluffAt: Map<string, number>;
  saleVotes: Map<string, Map<string, SaleVoteChoice>>;
}

interface InternalDuel {
  state: DuelRoomState;
  clients: Set<InternalClient>;
  updatedAt: number;
}

const rooms = new Map<string, InternalRoom>();
const duels = new Map<string, InternalDuel>();
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateCode(existingMap: Map<string, unknown>, prefix = ''): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = prefix;
    while (code.length < 6) {
      code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    if (!existingMap.has(code)) return code;
  }
  return `${prefix}${Date.now().toString().slice(-4)}`;
}

function getDefaultPurseForFormat(format: AuctionFormat, enableRetentions?: boolean): number {
  if (format === 'MEGA') return 12000;
  if (format === 'MINI') return enableRetentions ? 12000 : 5500;
  if (format === 'LEGENDS') return 12000;
  if (format === 'WPL') return 1500;
  return 8500;
}

function getDefaultSquadLimits(
  format: AuctionFormat,
  enforceMin18Rule?: boolean
): {
  minSquad: number;
  maxSquad: number;
  maxOverseas: number;
} {
  const base =
    format === 'EXPRESS'
      ? { minSquad: 6, maxSquad: 12, maxOverseas: 5 }
      : format === 'MINI'
        ? { minSquad: 10, maxSquad: 25, maxOverseas: 8 }
        : format === 'WPL'
          ? { minSquad: 15, maxSquad: 18, maxOverseas: 6 }
          : format === 'LEGENDS'
            ? { minSquad: 8, maxSquad: 15, maxOverseas: 6 }
            : { minSquad: 10, maxSquad: 25, maxOverseas: 8 };
  const enforce = enforceMin18Rule ?? format === 'MEGA';
  if (enforce) {
    return {
      minSquad: 18,
      maxSquad: Math.max(base.maxSquad, 25),
      maxOverseas: base.maxOverseas,
    };
  }
  return base;
}

function getRoomPlayer(room: InternalRoom, id: string): Player | undefined {
  return PLAYER_MAP[id] || room.state.customPlayers.find((p) => p.id === id);
}

function estimateCarryoverSalaryLakhs(player: Player): number {
  const fair = estimatePlayerMarketValue(player, 1);
  return Math.max(player.basePriceLakhs, Math.min(1800, Math.round(fair / 25) * 25));
}

function buildMiniCarryoverSquads(room: InternalRoom): Set<string> {
  const { state } = room;
  const retainedIds = new Set<string>();
  const iplPool = IPL_PLAYERS.filter((p) => !p.pool || p.pool === 'IPL');
  const targetPursesLeft: Record<TeamCode, number> = {
    PBKS: 7200,
    RCB: 6800,
    DC: 6200,
    LSG: 5800,
    GT: 5600,
    CSK: 5200,
    RR: 4800,
    MI: 4500,
    KKR: 4400,
    SRH: 4200,
  };

  for (const team of state.teams) {
    team.players = [];
    team.purseLakhs = 12000;
    team.rtmRemaining = 0;

    const targetLeft = targetPursesLeft[team.teamCode] ?? 5200;
    const maxSpend = 12000 - targetLeft;
    const candidates = iplPool
      .filter((p) => p.franchises.includes(team.teamCode) && !retainedIds.has(p.id))
      .sort((a, b) => {
        const aCurrent = a.franchises[a.franchises.length - 1] === team.teamCode ? 1 : 0;
        const bCurrent = b.franchises[b.franchises.length - 1] === team.teamCode ? 1 : 0;
        if (aCurrent !== bCurrent) return bCurrent - aCurrent;
        return b.rating - a.rating;
      });

    let osCarried = 0;
    for (const p of candidates) {
      if (team.players.length >= 13) break;
      if (p.overseas && osCarried >= 4) continue;
      const cost = estimateCarryoverSalaryLakhs(p);
      if (12000 - (team.purseLakhs - cost) > maxSpend && team.players.length >= 9) continue;
      if (team.purseLakhs - cost < 3200) continue;
      team.purseLakhs -= cost;
      if (p.overseas) osCarried++;
      retainedIds.add(p.id);
      team.players.push({
        playerId: p.id,
        name: p.name,
        role: p.role,
        country: p.country,
        overseas: p.overseas,
        priceLakhs: cost,
        setId: p.setId,
        rating: p.rating,
        soldAt: Date.now(),
        teamCode: team.teamCode,
        isRetained: true,
      });
    }
  }

  return retainedIds;
}

function applyRetentionsToRoom(room: InternalRoom, enabled: boolean): void {
  const { state } = room;
  if (state.phase !== 'LOBBY') return;

  state.settings.enableRetentions = enabled;
  if (state.settings.format === 'MINI') {
    const nextCap = enabled ? 12000 : 5500;
    state.settings.initialPurseLakhs = nextCap;
    for (const t of state.teams) {
      t.initialPurseLakhs = nextCap;
    }
  }
  const basePurse = state.settings.initialPurseLakhs;
  let retainedIds = new Set<string>();

  if (enabled && state.settings.format === 'MINI') {
    retainedIds = buildMiniCarryoverSquads(room);
  } else {
    for (const team of state.teams) {
      team.players = [];
      team.purseLakhs = basePurse;

      if (enabled && state.settings.format !== 'WPL' && state.settings.format !== 'LEGENDS') {
        const list = FRANCHISE_RETENTIONS[team.teamCode] ?? [];
        for (const ret of list) {
          const p = PLAYER_MAP[ret.playerId];
          if (!p || team.purseLakhs < ret.priceLakhs) continue;
          if (!p.capped && p.overseas) continue;
          team.purseLakhs -= ret.priceLakhs;
          retainedIds.add(p.id);
          team.players.push({
            playerId: p.id,
            name: p.name,
            role: p.role,
            country: p.country,
            overseas: p.overseas,
            priceLakhs: ret.priceLakhs,
            setId: p.setId,
            rating: p.rating,
            soldAt: Date.now(),
            teamCode: team.teamCode,
            isRetained: true,
          });
        }
      }

      team.rtmRemaining = getRtmCardsForRetentions(
        team.players.length,
        state.settings.enableRtm,
        state.settings.format
      );
    }
  }

  const baseQueue = buildAuctionQueue(state.settings.format, retainedIds);
  const customIds = state.customPlayers.map((c) => c.id);
  state.queueIds = [...customIds, ...baseQueue];
  state.totalPoolSize = state.queueIds.length;
  state.currentPlayerIndex = 0;
}

function seedRetentionChoices(room: InternalRoom): void {
  const { state } = room;
  const choices: Partial<Record<TeamCode, string[]>> = {};
  const confirmed: Partial<Record<TeamCode, boolean>> = {};
  for (const team of state.teams) {
    const preset = FRANCHISE_RETENTIONS[team.teamCode] ?? [];
    choices[team.teamCode] = preset
      .map((r) => r.playerId)
      .filter((id) => Boolean(PLAYER_MAP[id]))
      .slice(0, MAX_RETENTION_PICKS);
    confirmed[team.teamCode] = team.isAI;
  }
  state.retentionChoices = choices;
  state.retentionConfirmed = confirmed;
}

function snapToOfficialBaseSlab(rawLakhs: number, format?: AuctionFormat): number {
  const slabs =
    format === 'WPL' ? OFFICIAL_WPL_BASE_PRICE_SLABS_LAKHS : OFFICIAL_BASE_PRICE_SLABS_LAKHS;
  let best: number = slabs[0];
  let bestDiff = Math.abs(rawLakhs - best);
  for (const slab of slabs) {
    const diff = Math.abs(rawLakhs - slab);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = slab;
    }
  }
  return best;
}

function isRtmAllowedForFormat(format: AuctionFormat): boolean {
  return format === 'MEGA' || format === 'EXPRESS';
}

function applyCustomRetentionChoices(room: InternalRoom): void {
  const { state } = room;
  const basePurse = state.settings.initialPurseLakhs;
  const retainedIds = new Set<string>();
  const choices = state.retentionChoices ?? {};

  for (const team of state.teams) {
    team.players = [];
    team.purseLakhs = basePurse;
    const rawPicks = (choices[team.teamCode] ?? []).slice(0, MAX_RETENTION_PICKS);
    const uniquePicks: string[] = [];
    let cappedPicked = 0;
    let uncappedPicked = 0;
    for (const id of rawPicks) {
      const p = PLAYER_MAP[id];
      if (!p) continue;
      if (retainedIds.has(id)) continue;
      if (uniquePicks.includes(id)) continue;
      if (p.capped && cappedPicked >= MAX_CAPPED_RETENTIONS) continue;
      if (!p.capped && (p.overseas || uncappedPicked >= MAX_UNCAPPED_RETENTIONS)) continue;
      uniquePicks.push(id);
      if (p.capped) cappedPicked++;
      else uncappedPicked++;
    }

    let keptCount = 0;
    let cappedSlabIdx = 0;
    for (const id of uniquePicks) {
      const p = PLAYER_MAP[id];
      if (!p) continue;
      const cost = getRetentionSlabLakhs(cappedSlabIdx, p.capped);
      if (team.purseLakhs < cost) continue;
      team.purseLakhs -= cost;
      if (p.capped) cappedSlabIdx++;
      retainedIds.add(p.id);
      keptCount++;
      team.players.push({
        playerId: p.id,
        name: p.name,
        role: p.role,
        country: p.country,
        overseas: p.overseas,
        priceLakhs: cost,
        setId: p.setId,
        rating: p.rating,
        soldAt: Date.now(),
        teamCode: team.teamCode,
        isRetained: true,
      });
    }
    team.rtmRemaining = getRtmCardsForRetentions(
      keptCount,
      state.settings.enableRtm,
      state.settings.format
    );
  }

  const baseQueue = buildAuctionQueue(state.settings.format, retainedIds);
  const customIds = state.customPlayers.map((c) => c.id);
  state.queueIds = [...customIds, ...baseQueue];
  state.totalPoolSize = state.queueIds.length;
  state.currentPlayerIndex = 0;
}

function captureLotSnapshot(room: InternalRoom, player: Player, label: string): void {
  const { state } = room;
  room.lastCompletedLotSnapshot = {
    label,
    teams: state.teams.map((t) => ({
      ...t,
      players: t.players.map((p) => ({ ...p })),
    })),
    queueIds: [...state.queueIds],
    totalPoolSize: state.totalPoolSize,
    currentPlayerIndex: state.currentPlayerIndex,
    currentPlayer: { ...player },
    currentBidLakhs: state.currentBidLakhs,
    currentBidderTeam: state.currentBidderTeam,
    previousBidderTeam: state.previousBidderTeam,
    unsoldIds: [...state.unsoldIds],
    soldHistory: state.soldHistory.map((s) => ({ ...s })),
    biddingWars: (state.biddingWars ?? []).map((w) => ({
      ...w,
      teamsInvolved: [...w.teamsInvolved],
      steps: w.steps.map((s) => ({ ...s })),
    })),
    lotReplays: (state.lotReplays ?? []).map((r) => ({
      ...r,
      teamsInvolved: [...r.teamsInvolved],
      steps: r.steps.map((s) => ({ ...s })),
    })),
    sealedBidWinners: [...(state.sealedBidWinners ?? [])],
    lastSale: state.lastSale ? { ...state.lastSale } : null,
    acceleratedStarted: state.acceleratedStarted,
    roundNumber: state.roundNumber,
  };
  state.canUndoLastLot = true;
  state.lastUndoLabel = label;
}

function createRoom(params: {
  roomName: string;
  hostSessionId: string;
  format: AuctionFormat;
  teamCount: number;
  timerSeconds: number;
  isPublic: boolean;
  aiSpeed: 'FAST' | 'NORMAL' | 'DRAMATIC';
  initialPurseLakhs?: number;
  enableRetentions?: boolean;
  enableRtm?: boolean;
  includeAiPlayers?: boolean;
  enforceMin18Rule?: boolean;
  auctioneerMode?: AuctioneerMode;
  customPlayers?: CustomPlayerInput[];
  isOfficial?: boolean;
  hostUid?: string | null;
  hostIsOwner?: boolean;
}): InternalRoom {
  const roomId = generateCode(rooms);
  const teamCount = Math.max(4, Math.min(10, Math.round(params.teamCount)));
  const selectedCodes = DEFAULT_TEAM_ORDER.slice(0, teamCount);
  const purse =
    params.initialPurseLakhs ||
    getDefaultPurseForFormat(params.format, params.enableRetentions);
  const enforceMin18Rule =
    typeof params.enforceMin18Rule === 'boolean'
      ? params.enforceMin18Rule
      : params.format === 'MEGA' || (params.format === 'MINI' && Boolean(params.enableRetentions));
  const limits = getDefaultSquadLimits(params.format, enforceMin18Rule);
  const auctioneerMode: AuctioneerMode =
    params.auctioneerMode === 'BLITZ' || params.auctioneerMode === 'DRAMA'
      ? params.auctioneerMode
      : 'CLASSIC';

  const settings: AuctionSettings = {
    format: params.format,
    teamCount,
    timerSeconds: Math.max(6, Math.min(25, params.timerSeconds || 12)),
    initialPurseLakhs: purse,
    minSquad: limits.minSquad,
    maxSquad: limits.maxSquad,
    maxOverseas: limits.maxOverseas,
    isPublic: params.isPublic,
    aiSpeed: params.aiSpeed || 'NORMAL',
    includeAccelerated: true,
    enableRetentions: Boolean(params.enableRetentions),
    // Real IPL rule: RTM cards are only allowed in Mega Auctions (and Express quick mode), not Mini/WPL/Legends.
    enableRtm: params.enableRtm !== false && isRtmAllowedForFormat(params.format),
    includeAiPlayers: params.isPublic ? true : params.includeAiPlayers !== false,
    enforceMin18Rule,
    auctioneerMode,
    isOfficial: Boolean(params.isOfficial),
  };

  const teams: TeamSlotState[] = selectedCodes.map((code) => ({
    teamCode: code,
    managerName: AI_MANAGER_NAMES[code],
    isAI: true,
    connected: false,
    sessionId: null,
    purseLakhs: purse,
    initialPurseLakhs: purse,
    players: [],
    maxOverseas: limits.maxOverseas,
    minSquad: limits.minSquad,
    maxSquad: limits.maxSquad,
    rtmRemaining: settings.enableRtm
      ? params.format === 'EXPRESS'
        ? 1
        : params.enableRetentions
          ? 2
          : 6
      : 0,
  }));

  const customPlayers: Player[] = (params.customPlayers ?? [])
    .filter((cp) => cp && cp.name && cp.name.trim())
    .slice(0, 20)
    .map((cp) => {
      const country = (cp.country || 'India').trim();
      const overseas = country.toLowerCase() !== 'india';
      const id = `custom-${randomUUID().slice(0, 8)}`;
      return {
        id,
        name: cp.name.trim().slice(0, 32),
        country,
        overseas,
        role: cp.role || 'AR',
        battingStyle: 'Right-hand bat',
        bowlingStyle: cp.role === 'BOWL' || cp.role === 'AR' ? 'Right-arm medium' : 'None',
        setId: 'MARQUEE',
        basePriceLakhs: snapToOfficialBaseSlab(Number(cp.basePriceLakhs) || 50, params.format),
        rating: Math.max(65, Math.min(98, Number(cp.rating) || 82)),
        age: 24,
        capped: true,
        specialty: (cp.specialty || 'Custom Signee').trim().slice(0, 30),
        stats: { matches: 0, runs: 0, strikeRate: 0, wickets: 0, economy: 0 },
        franchises: [],
        pool: 'CUSTOM',
      };
    });

  const state: RoomState = {
    roomId,
    roomName: params.roomName.trim().slice(0, 40) || `IPL ${params.format} Room`,
    hostSessionId: params.hostSessionId,
    hostUid: params.hostUid ?? null,
    hostIsOwner: Boolean(params.hostIsOwner),
    phase: 'LOBBY',
    settings,
    teams,
    queueIds: [],
    currentPlayerIndex: 0,
    totalPoolSize: 0,
    currentPlayer: null,
    currentBidLakhs: 0,
    currentBidderTeam: null,
    previousBidderTeam: null,
    timerEndsAt: null,
    timerRemainingSec: settings.timerSeconds,
    unsoldIds: [],
    soldHistory: [],
    bidLog: [
      {
        id: randomUUID(),
        teamCode: selectedCodes[0],
        amountLakhs: 0,
        managerName: 'Auctioneer',
        timestamp: Date.now(),
        type: 'SYSTEM',
        message: `Room ${roomId} created · ${teamCount} franchises · ${formatCompactCurrency(purse)} purse${settings.enableRtm ? ' · RTM active' : ''}`,
      },
    ],
    chat: [
      {
        id: randomUUID(),
        senderName: 'Auctioneer',
        teamCode: null,
        text: `Welcome to ${params.roomName || roomId}! Claim your franchise paddle and press Start Auction when ready.`,
        timestamp: Date.now(),
      },
    ],
    pendingRtm: null,
    bidWar: null,
    trades: [],
    customPlayers,
    lastSale: null,
    acceleratedStarted: false,
    acceleratedPass: 0,
    acceleratedNominations: {},
    welfareFundLakhs: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    roundNumber: 1,
    sealedBid: null,
    tradeWindowEndsAt: null,
    tradeWindowRemainingSec: 0,
    biddingWars: [],
    lotReplays: [],
    spectators: [],
    tradeChat: [],
    badges: [],
    sealedBidWinners: [],
    retentionChoices: {},
    retentionConfirmed: {},
    canUndoLastLot: false,
    lastUndoLabel: null,
  };

  const room: InternalRoom = {
    state,
    clients: new Set(),
    playerValuations: new Map(),
    lastAiBidAt: 0,
    aiNextDelayMs: 1200,
    phaseTransitionAt: null,
    rtmAiDecisionAt: null,
    recentBidders: [],
    currentLotBidSteps: [],
    sealedRevealActionAt: null,
    lastCompletedLotSnapshot: null,
    lastSoundboardAt: new Map(),
    lastBluffAt: new Map(),
    saleVotes: new Map(),
  };

  applyRetentionsToRoom(room, settings.enableRetentions);
  rooms.set(roomId, room);
  return room;
}

function getClientSafeState(state: RoomState): RoomState {
  const { hostUid: _hiddenHostUid, ...publicState } = state;
  void _hiddenHostUid;
  if (publicState.sealedBid && !publicState.sealedBid.revealed) {
    return {
      ...publicState,
      sealedBid: {
        ...publicState.sealedBid,
        bids: [],
      },
    };
  }
  return publicState;
}

function send(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(room: InternalRoom, msg: ServerToClientMessage): void {
  const payload = JSON.stringify(msg);
  for (const client of room.clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

function sendToTeamSession(
  room: InternalRoom,
  teamCode: TeamCode,
  msg: ServerToClientMessage
): void {
  const team = room.state.teams.find((t) => t.teamCode === teamCode);
  if (!team?.sessionId) return;
  const payload = JSON.stringify(msg);
  for (const client of room.clients) {
    if (client.sessionId === team.sessionId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

function syncSpectators(room: InternalRoom): boolean {
  const claimedSessions = new Set(
    room.state.teams.map((t) => t.sessionId).filter((sid): sid is string => Boolean(sid))
  );
  const specMap = new Map<string, SpectatorInfo>();
  for (const c of room.clients) {
    if (!c.sessionId || claimedSessions.has(c.sessionId)) continue;
    if (!specMap.has(c.sessionId)) {
      specMap.set(c.sessionId, {
        sessionId: c.sessionId,
        name: c.displayName || 'Spectator',
        joinedAt: c.joinedAt ?? Date.now(),
      });
    }
  }
  const next = Array.from(specMap.values());
  const prev = room.state.spectators ?? [];
  const changed =
    next.length !== prev.length ||
    next.some((s, i) => prev[i]?.sessionId !== s.sessionId || prev[i]?.name !== s.name);
  room.state.spectators = next;
  return changed;
}

function pushLotStep(
  room: InternalRoom,
  type: LotReplayStepType,
  teamCode: TeamCode | null,
  amountLakhs: number,
  note?: string
): void {
  room.currentLotBidSteps.push({
    stepIndex: room.currentLotBidSteps.length,
    type,
    teamCode,
    amountLakhs,
    note,
    timestamp: Date.now(),
  });
}

function recordLotReplay(
  room: InternalRoom,
  player: Player,
  status: 'SOLD' | 'UNSOLD' | 'RTM',
  winnerTeam: TeamCode | null,
  finalPriceLakhs: number,
  rtmTeam?: TeamCode | null
): void {
  const { state } = room;
  const bidSteps = room.currentLotBidSteps.filter(
    (s): s is LotReplayStep & { teamCode: TeamCode } => s.type === 'BID' && Boolean(s.teamCode)
  );
  const teamsInvolved = Array.from(
    new Set([
      ...room.currentLotBidSteps.map((s) => s.teamCode).filter((c): c is TeamCode => Boolean(c)),
      ...(winnerTeam ? [winnerTeam] : []),
    ])
  );
  const entry: LotReplayEntry = {
    id: randomUUID().slice(0, 8),
    lotNumber: (state.lotReplays?.length ?? 0) + 1,
    playerId: player.id,
    playerName: player.name,
    role: player.role,
    setId: state.acceleratedStarted ? 'ACCELERATED' : player.setId,
    basePriceLakhs: player.basePriceLakhs,
    finalPriceLakhs,
    status,
    winnerTeam,
    rtmTeam: rtmTeam ?? null,
    teamsInvolved,
    bidCount: bidSteps.length,
    steps: room.currentLotBidSteps.map((s) => ({ ...s })),
    endedAt: Date.now(),
  };
  state.lotReplays = [...(state.lotReplays ?? []), entry].slice(-250);
}

function broadcastState(room: InternalRoom): void {
  syncSpectators(room);
  room.state.updatedAt = Date.now();
  broadcast(room, { type: 'room:state', state: getClientSafeState(room.state) });
}

function broadcastDuel(duel: InternalDuel): void {
  duel.updatedAt = Date.now();
  const payload = JSON.stringify({ type: 'duel:state', duelState: duel.state });
  for (const client of duel.clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

function pushLog(room: InternalRoom, entry: Omit<BidLogEntry, 'id' | 'timestamp'>): BidLogEntry {
  const full: BidLogEntry = {
    ...entry,
    id: randomUUID(),
    timestamp: Date.now(),
  };
  room.state.bidLog = [full, ...room.state.bidLog].slice(0, 80);
  return full;
}

function getAiDelay(speed: AuctionSettings['aiSpeed']): number {
  if (speed === 'FAST') return 520 + Math.random() * 580;
  if (speed === 'DRAMATIC') return 1400 + Math.random() * 1400;
  return 850 + Math.random() * 1050;
}

function computeAiValuation(
  room: InternalRoom,
  player: Player,
  team: TeamSlotState
): number {
  const purseScale = room.state.settings.initialPurseLakhs / 12000;
  const comps = room.state.soldHistory
    .filter((bp) => !bp.isRetained && bp.role === player.role && Math.abs(bp.rating - player.rating) <= 3)
    .slice(0, 6)
    .map((bp) => bp.priceLakhs);

  let fair = estimatePlayerMarketValue(player, purseScale, comps);

  // Distinct franchise scouting personality + subtle per-lot variance
  const personalityMult = computePersonalityMultiplier(team.teamCode, player);
  fair *= personalityMult * (0.86 + Math.random() * 0.28);

  const roleCount = team.players.filter((p) => p.role === player.role).length;
  const overseasCount = team.players.filter((p) => p.overseas).length;

  if (player.role === 'WK' && roleCount === 0) fair *= 1.26;
  else if (player.role === 'WK' && roleCount >= 2) fair *= 0.56;
  else if (player.role === 'BAT' && roleCount < 2) fair *= 1.15;
  else if (player.role === 'BAT' && roleCount >= 5) fair *= 0.58;
  else if (player.role === 'AR' && roleCount < 2) fair *= 1.2;
  else if (player.role === 'AR' && roleCount >= 4) fair *= 0.62;
  else if (player.role === 'BOWL' && roleCount < 3) fair *= 1.18;
  else if (player.role === 'BOWL' && roleCount >= 6) fair *= 0.56;

  if (player.overseas && overseasCount >= team.maxOverseas - 1) {
    fair *= 0.7;
  }

  const remainingSlots = Math.max(0, team.minSquad - team.players.length - 1);
  const minSlotReserve = room.state.settings.format === 'WPL' ? 10 : 30;
  const reserve = remainingSlots * Math.max(minSlotReserve, Math.round(50 * purseScale));
  const maxSafe = Math.max(0, team.purseLakhs - reserve);

  if (Math.random() < 0.08 && player.setId !== 'MARQUEE') {
    fair *= 0.58;
  }

  const stepRound = room.state.settings.format === 'WPL' ? 5 : 10;
  return Math.max(0, Math.min(maxSafe, Math.round(fair / stepRound) * stepRound));
}

function getOrBuildPlayerValuations(room: InternalRoom, player: Player): Map<TeamCode, number> {
  let map = room.playerValuations.get(player.id);
  if (!map) {
    map = new Map();
    for (const team of room.state.teams) {
      map.set(team.teamCode, computeAiValuation(room, player, team));
    }
    room.playerValuations.set(player.id, map);
  }
  return map;
}

function canTeamBid(
  room: InternalRoom,
  team: TeamSlotState,
  player: Player,
  bidAmount: number,
  ignoreHighestCheck = false
): { ok: boolean; reason?: string } {
  if (team.players.length >= team.maxSquad) {
    return { ok: false, reason: 'Squad is already full' };
  }
  if (player.overseas && team.players.filter((p) => p.overseas).length >= team.maxOverseas) {
    return { ok: false, reason: `Overseas limit reached (${team.maxOverseas})` };
  }
  if (!ignoreHighestCheck && room.state.currentBidderTeam === team.teamCode) {
    return { ok: false, reason: 'You already hold the highest bid' };
  }
  const slotsLeftAfterThis = Math.max(0, team.minSquad - team.players.length - 1);
  const minSlotCost = room.state.settings.format === 'WPL' ? 10 : 30;
  const minReserve = slotsLeftAfterThis * minSlotCost;
  if (bidAmount > team.purseLakhs) {
    return { ok: false, reason: 'Insufficient purse remaining' };
  }
  if (bidAmount > team.purseLakhs - minReserve) {
    return {
      ok: false,
      reason: `Keep at least ${formatCompactCurrency(minReserve)} for minimum squad`,
    };
  }
  return { ok: true };
}

function finalizeRoomCompleted(room: InternalRoom): void {
  const { state } = room;
  state.phase = 'COMPLETED';
  state.currentPlayer = null;
  state.pendingRtm = null;
  state.sealedBid = null;
  state.timerEndsAt = null;
  state.timerRemainingSec = 0;
  state.tradeWindowEndsAt = null;
  state.tradeWindowRemainingSec = 0;
  room.phaseTransitionAt = null;
  room.sealedRevealActionAt = null;
  state.badges = computeManagerBadges(state);

  if (state.settings.enforceMin18Rule) {
    const dqTeams = state.teams
      .filter((t) => t.players.length < MIN_SQUAD_FOR_QUALIFICATION)
      .map((t) => t.teamCode);
    const minSpendFloor = Math.round(state.settings.initialPurseLakhs * 0.75);
    const underSpendTeams = state.teams
      .filter((t) => t.initialPurseLakhs - t.purseLakhs < minSpendFloor)
      .map((t) => t.teamCode);
    if (dqTeams.length > 0 || underSpendTeams.length > 0) {
      pushLog(room, {
        teamCode: state.teams[0].teamCode,
        amountLakhs: 0,
        managerName: 'Compliance Desk',
        type: 'SYSTEM',
        message: [
          dqTeams.length > 0 ? `Under 18 DQ: ${dqTeams.join(', ')}` : '',
          underSpendTeams.length > 0 ? `Below 75% spend floor forfeit: ${underSpendTeams.join(', ')}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
      });
    }
  }

  pushLog(room, {
    teamCode: state.teams[0].teamCode,
    amountLakhs: 0,
    managerName: 'Auctioneer',
    type: 'SYSTEM',
    message: 'Auction complete! Squad builder, Season Simulator & Badges unlocked.',
  });
  broadcastState(room);
}

function maybeQueueAiTradeOffer(room: InternalRoom): void {
  const { state } = room;
  if (!state.settings.includeAiPlayers) return;
  const humanTeams = state.teams.filter((t) => !t.isAI && t.players.length >= 2);
  const aiTeams = state.teams.filter((t) => t.isAI && t.players.length >= 2);
  if (humanTeams.length === 0 || aiTeams.length === 0) return;

  const targetHuman = humanTeams[Math.floor(Math.random() * humanTeams.length)];
  const humanP = [...targetHuman.players].sort((a, b) => b.rating - a.rating)[Math.min(2, targetHuman.players.length - 1)];
  if (!humanP) return;

  for (const ai of aiTeams) {
    const candidate = ai.players.find(
      (p) => p.role !== humanP.role && Math.abs(p.rating - humanP.rating) <= 4 && p.overseas === humanP.overseas
    );
    if (!candidate) continue;
    const evalRes = validateAndEvaluateTrade(
      ai,
      targetHuman,
      candidate,
      humanP,
      0,
      state.trades
    );
    const cash = evalRes.suggestedCashLakhs;
    if (Math.abs(cash) > 500) continue;
    const recheck = validateAndEvaluateTrade(ai, targetHuman, candidate, humanP, cash, state.trades);
    if (recheck.valid) {
      const proposal: TradeProposal = {
        id: randomUUID().slice(0, 8),
        fromTeam: ai.teamCode,
        toTeam: targetHuman.teamCode,
        offerPlayerId: candidate.playerId,
        requestPlayerId: humanP.playerId,
        cashFromSenderLakhs: cash,
        status: 'PENDING',
        createdAt: Date.now(),
        evaluationNote: `${getFranchisePersonality(ai.teamCode).styleLabel} proposal`,
        fairnessScore: recheck.fairnessScore,
        fairValueDiffLakhs: recheck.fairValueDiffLakhs,
      };
      state.trades = [proposal, ...state.trades].slice(0, 20);
      pushLog(room, {
        teamCode: ai.teamCode,
        amountLakhs: Math.abs(cash),
        managerName: 'Trade Desk',
        type: 'TRADE',
        message: `${ai.teamCode} sent ${targetHuman.teamCode} a trade offer: ${candidate.name} for ${humanP.name}`,
      });
      break;
    }
  }
}

function enterTradeWindow(room: InternalRoom): void {
  const { state } = room;
  const durationSec = 120;
  state.phase = 'TRADE_WINDOW';
  state.currentPlayer = null;
  state.pendingRtm = null;
  state.sealedBid = null;
  state.tradeWindowEndsAt = Date.now() + durationSec * 1000;
  state.tradeWindowRemainingSec = durationSec;
  state.timerEndsAt = state.tradeWindowEndsAt;
  state.timerRemainingSec = durationSec;
  room.phaseTransitionAt = null;
  maybeQueueAiTradeOffer(room);
  pushLog(room, {
    teamCode: state.teams[0].teamCode,
    amountLakhs: 0,
    managerName: 'Trade Desk',
    type: 'SYSTEM',
    message: 'Post-Auction Trade Window is open for 2 minutes! Finalize swaps before results lock.',
  });
  broadcastState(room);
}

function startSealedBid(room: InternalRoom): { ok: boolean; error?: string } {
  const { state } = room;
  let player = state.currentPlayer;
  if (state.phase === 'LIVE' || state.phase === 'PAUSED') {
    if (!player) return { ok: false, error: 'No active player on the block.' };
  } else {
    return { ok: false, error: 'Envelope lots can only be dropped while bidding is live.' };
  }

  const durationSec = state.settings.auctioneerMode === 'BLITZ' ? 14 : state.settings.auctioneerMode === 'DRAMA' ? 24 : 18;
  const expiresAt = Date.now() + durationSec * 1000;
  const aiEntries: SealedBidEntry[] = [];
  const submittedTeams: TeamCode[] = [];

  if (state.settings.includeAiPlayers) {
    const valuations = getOrBuildPlayerValuations(room, player);
    for (const team of state.teams) {
      if (!team.isAI) continue;
      if (!canTeamBid(room, team, player, player.basePriceLakhs, true).ok) continue;
      const val = valuations.get(team.teamCode) ?? 0;
      if (val < player.basePriceLakhs) continue;
      const bid = Math.max(
        player.basePriceLakhs,
        Math.round((val * (0.78 + Math.random() * 0.28)) / 10) * 10
      );
      if (canTeamBid(room, team, player, bid, true).ok) {
        aiEntries.push({
          teamCode: team.teamCode,
          managerName: team.managerName,
          amountLakhs: bid,
          submittedAt: Date.now(),
        });
        submittedTeams.push(team.teamCode);
      }
    }
  }

  state.phase = 'SEALED_BID';
  state.sealedBid = {
    player,
    expiresAt,
    remainingSec: durationSec,
    revealed: false,
    submittedTeams,
    bids: aiEntries,
    winnerTeam: null,
    winningAmountLakhs: 0,
  };
  state.timerEndsAt = expiresAt;
  state.timerRemainingSec = durationSec;
  room.sealedRevealActionAt = null;
  pushLog(room, {
    teamCode: state.teams[0].teamCode,
    amountLakhs: player.basePriceLakhs,
    managerName: 'Auctioneer',
    type: 'SYSTEM',
    message: `SECRET ENVELOPE LOT dropped for ${player.name}! Submit one hidden bid.`,
  });
  broadcastState(room);
  return { ok: true };
}

function revealSealedBid(room: InternalRoom): void {
  const { state } = room;
  const sb = state.sealedBid;
  if (!sb || sb.revealed) return;
  sb.revealed = true;
  sb.remainingSec = 0;
  sb.bids.sort((a, b) => b.amountLakhs - a.amountLakhs || a.submittedAt - b.submittedAt);
  const top = sb.bids[0] ?? null;
  sb.winnerTeam = top ? top.teamCode : null;
  sb.winningAmountLakhs = top ? top.amountLakhs : 0;
  state.timerEndsAt = null;
  state.timerRemainingSec = 0;
  room.sealedRevealActionAt = Date.now() + 4800;

  if (top) {
    state.sealedBidWinners = [...(state.sealedBidWinners ?? []), top.teamCode];
    pushLotStep(room, 'SEALED_WIN', top.teamCode, top.amountLakhs, 'Highest sealed bid');
    pushLog(room, {
      teamCode: top.teamCode,
      amountLakhs: top.amountLakhs,
      managerName: top.managerName,
      type: 'SOLD',
      message: `Envelopes opened! ${top.teamCode} won ${sb.player.name} with a secret bid of ${formatCompactCurrency(top.amountLakhs)}`,
    });
  } else {
    pushLog(room, {
      teamCode: state.teams[0].teamCode,
      amountLakhs: 0,
      managerName: 'Auctioneer',
      type: 'UNSOLD',
      message: `No secret bids submitted for ${sb.player.name}.`,
    });
  }
  broadcastState(room);
}

function startNextPlayer(room: InternalRoom): void {
  const { state } = room;
  state.pendingRtm = null;
  state.sealedBid = null;
  state.bidWar = null;
  room.recentBidders = [];
  room.currentLotBidSteps = [];
  room.rtmAiDecisionAt = null;
  room.sealedRevealActionAt = null;

  if (state.currentPlayerIndex >= state.queueIds.length) {
    const passCount = state.acceleratedPass ?? (state.acceleratedStarted ? 1 : 0);
    if (
      state.settings.includeAccelerated &&
      passCount < 2 &&
      state.unsoldIds.length > 0
    ) {
      state.phase = 'ROUND_BREAK';
      state.currentPlayer = null;
      state.timerEndsAt = null;
      state.timerRemainingSec = 0;
      room.phaseTransitionAt = null;
      // Reset team nomination sheet and auto-seed smart AI picks
      const seededNoms: Partial<Record<TeamCode, string[]>> = {};
      if (state.settings.includeAiPlayers) {
        const unsoldPlayers = state.unsoldIds
          .map((id) => getRoomPlayer(room, id))
          .filter((p): p is Player => Boolean(p));
        for (const team of state.teams) {
          if (!team.isAI) continue;
          const picks = [...unsoldPlayers]
            .sort((a, b) => b.rating - a.rating)
            .filter((p) => canTeamBid(room, team, p, p.basePriceLakhs, true).ok)
            .slice(0, 3)
            .map((p) => p.id);
          if (picks.length > 0) seededNoms[team.teamCode] = picks;
        }
      }
      state.acceleratedNominations = seededNoms;

      const atRiskTeams = state.settings.enforceMin18Rule
        ? state.teams.filter((t) => t.players.length < MIN_SQUAD_FOR_QUALIFICATION).map((t) => t.teamCode)
        : [];
      const passLabel = passCount === 0 ? 'Accelerated Pass 1' : 'Accelerated Pass 2 (Final Chance)';
      pushLog(room, {
        teamCode: state.teams[0].teamCode,
        amountLakhs: 0,
        managerName: 'Auctioneer',
        type: 'SYSTEM',
        message: `${passLabel} open · ${state.unsoldIds.length} unsold player${state.unsoldIds.length > 1 ? 's' : ''} ready for team nominations${atRiskTeams.length > 0 ? ` · Under 18 DQ risk: ${atRiskTeams.join(', ')}` : ''}`,
      });
      broadcastState(room);
      return;
    }

    if (state.soldHistory.length >= 2) {
      enterTradeWindow(room);
      return;
    }

    finalizeRoomCompleted(room);
    return;
  }

  const nextId = state.queueIds[state.currentPlayerIndex];
  const player = getRoomPlayer(room, nextId);
  if (!player) {
    state.currentPlayerIndex++;
    startNextPlayer(room);
    return;
  }

  state.currentPlayer = player;
  state.currentBidLakhs = player.basePriceLakhs;
  state.currentBidderTeam = null;
  state.previousBidderTeam = null;
  state.phase = 'LIVE';
  state.timerEndsAt = Date.now() + state.settings.timerSeconds * 1000;
  state.timerRemainingSec = state.settings.timerSeconds;
  room.lastAiBidAt = Date.now();
  room.aiNextDelayMs = getAiDelay(state.settings.aiSpeed);
  room.phaseTransitionAt = null;
  room.playerValuations.delete(player.id);
  pushLotStep(room, 'OPEN', null, player.basePriceLakhs, 'Lot opened on block');

  broadcastState(room);
}

function detectBidWar(recent: TeamCode[]): BidWarState | null {
  if (recent.length < 4) return null;
  const lastTwo = recent.slice(-2);
  if (lastTwo[0] === lastTwo[1]) return null;
  const [a, b] = lastTwo;
  let count = 0;
  for (let i = recent.length - 1; i >= 0; i--) {
    if (recent[i] === a || recent[i] === b) count++;
    else break;
  }
  if (count >= 4) {
    return { active: true, teams: [a, b], exchangeCount: count };
  }
  return null;
}

function placeBid(
  room: InternalRoom,
  teamCode: TeamCode,
  customAmountLakhs?: number
): { ok: boolean; error?: string } {
  const { state } = room;
  if (state.phase !== 'LIVE' || !state.currentPlayer) {
    return { ok: false, error: 'Bidding is not active right now' };
  }

  const team = state.teams.find((t) => t.teamCode === teamCode);
  if (!team) return { ok: false, error: 'Franchise not found' };

  const hasBid = state.currentBidderTeam !== null;
  const minNext = getNextBidLakhs(
    state.currentBidLakhs,
    hasBid,
    state.currentPlayer.basePriceLakhs,
    state.settings.format
  );

  const stepUnit = state.settings.format === 'WPL' ? 5 : 10;
  const amount =
    customAmountLakhs && customAmountLakhs >= minNext
      ? Math.round(customAmountLakhs / stepUnit) * stepUnit
      : minNext;

  const check = canTeamBid(room, team, state.currentPlayer, amount);
  if (!check.ok) return { ok: false, error: check.reason };

  state.previousBidderTeam = state.currentBidderTeam;
  state.currentBidderTeam = teamCode;
  state.currentBidLakhs = amount;

  room.recentBidders.push(teamCode);
  pushLotStep(room, 'BID', teamCode, amount);
  state.bidWar = detectBidWar(room.recentBidders);

  const vibeDelta =
    state.settings.auctioneerMode === 'BLITZ'
      ? -3
      : state.settings.auctioneerMode === 'DRAMA'
        ? 1
        : -2;
  const resetSecs = Math.max(
    state.settings.auctioneerMode === 'BLITZ' ? 5 : 6,
    Math.min(
      state.settings.timerSeconds + (state.settings.auctioneerMode === 'DRAMA' ? 2 : 0),
      hasBid ? Math.max(6, state.settings.timerSeconds + vibeDelta) : state.settings.timerSeconds
    )
  );
  state.timerEndsAt = Date.now() + resetSecs * 1000;
  state.timerRemainingSec = resetSecs;
  room.lastAiBidAt = Date.now();
  room.aiNextDelayMs = getAiDelay(
    state.settings.auctioneerMode === 'BLITZ'
      ? 'FAST'
      : state.settings.auctioneerMode === 'DRAMA'
        ? 'DRAMATIC'
        : state.settings.aiSpeed
  );

  const entry = pushLog(room, {
    teamCode,
    amountLakhs: amount,
    managerName: team.managerName,
    type: 'BID',
  });

  broadcast(room, {
    type: 'room:bid_update',
    currentBidLakhs: amount,
    currentBidderTeam: teamCode,
    timerEndsAt: state.timerEndsAt,
    timerRemainingSec: state.timerRemainingSec,
    bidEntry: entry,
    bidWar: state.bidWar,
  });

  return { ok: true };
}

function completeSale(
  room: InternalRoom,
  player: Player,
  winnerCode: TeamCode,
  price: number,
  viaRtm: boolean
): void {
  const { state } = room;
  const winningTeam = state.teams.find((t) => t.teamCode === winnerCode);
  if (!winningTeam) return;

  captureLotSnapshot(
    room,
    player,
    `${player.name} (${viaRtm ? 'RTM' : 'Sold'} → ${winningTeam.teamCode})`
  );

  winningTeam.purseLakhs = Math.max(0, winningTeam.purseLakhs - price);
  if (viaRtm) {
    winningTeam.rtmRemaining = Math.max(0, winningTeam.rtmRemaining - 1);
  }

  // Mini Auction Overseas "Maximum Fee" Cap (IPL 2025/2026 rule)
  const isMiniOverseasCapTriggered =
    state.settings.format === 'MINI' && player.overseas && price > MINI_OVERSEAS_FEE_CAP_LAKHS;
  const cappedPayoutLakhs = isMiniOverseasCapTriggered ? MINI_OVERSEAS_FEE_CAP_LAKHS : undefined;
  const welfareExcessLakhs = isMiniOverseasCapTriggered
    ? price - MINI_OVERSEAS_FEE_CAP_LAKHS
    : undefined;
  if (welfareExcessLakhs && welfareExcessLakhs > 0) {
    state.welfareFundLakhs = (state.welfareFundLakhs ?? 0) + welfareExcessLakhs;
  }

  const bought: BoughtPlayer = {
    playerId: player.id,
    name: player.name,
    role: player.role,
    country: player.country,
    overseas: player.overseas,
    priceLakhs: price,
    setId: state.acceleratedStarted ? 'ACCELERATED' : player.setId,
    rating: player.rating,
    soldAt: Date.now(),
    teamCode: winningTeam.teamCode,
    viaRtm,
    cappedPayoutLakhs,
    welfareExcessLakhs,
  };
  winningTeam.players.push(bought);
  state.soldHistory = [bought, ...state.soldHistory];

  // Record full lot replay timeline & bidding war highlight reel
  pushLotStep(
    room,
    'SOLD',
    winningTeam.teamCode,
    price,
    viaRtm ? 'Sold via RTM' : 'Hammer down'
  );
  recordLotReplay(
    room,
    player,
    viaRtm ? 'RTM' : 'SOLD',
    winningTeam.teamCode,
    price,
    viaRtm ? winningTeam.teamCode : null
  );

  const bidOnlySteps = room.currentLotBidSteps
    .filter((s): s is LotReplayStep & { teamCode: TeamCode } => s.type === 'BID' && Boolean(s.teamCode))
    .map((s) => ({ teamCode: s.teamCode, amountLakhs: s.amountLakhs }));
  if (bidOnlySteps.length >= 4) {
    const uniqueTeams = Array.from(new Set(bidOnlySteps.map((s) => s.teamCode)));
    const war: BiddingWarHighlight = {
      id: randomUUID().slice(0, 8),
      playerId: player.id,
      playerName: player.name,
      role: player.role,
      winnerTeam: winningTeam.teamCode,
      finalPriceLakhs: price,
      basePriceLakhs: player.basePriceLakhs,
      bidCount: bidOnlySteps.length,
      teamsInvolved: uniqueTeams,
      steps: bidOnlySteps.slice(-10),
      endedAt: Date.now(),
    };
    const nextWars = [...(state.biddingWars ?? []), war];
    nextWars.sort(
      (a, b) =>
        b.bidCount * (b.finalPriceLakhs / Math.max(1, b.basePriceLakhs)) -
        a.bidCount * (a.finalPriceLakhs / Math.max(1, a.basePriceLakhs))
    );
    state.biddingWars = nextWars.slice(0, 6);
  }
  room.currentLotBidSteps = [];

  state.lastSale = {
    player,
    teamCode: winningTeam.teamCode,
    amountLakhs: price,
    status: 'SOLD',
    viaRtm,
  };
  state.pendingRtm = null;
  state.sealedBid = null;
  state.phase = 'SOLD';
  pushLog(room, {
    teamCode: winningTeam.teamCode,
    amountLakhs: price,
    managerName: winningTeam.managerName,
    type: viaRtm ? 'RTM' : 'SOLD',
    message: viaRtm
      ? `${player.name} retained by ${FRANCHISE_MAP[winningTeam.teamCode].name} via RTM`
      : isMiniOverseasCapTriggered
        ? `${player.name} SOLD to ${FRANCHISE_MAP[winningTeam.teamCode].name} · Fee capped at ₹18 Cr (${formatCompactCurrency(welfareExcessLakhs ?? 0)} to BCCI Welfare Fund)`
        : `${player.name} SOLD to ${FRANCHISE_MAP[winningTeam.teamCode].name}`,
  });

  state.timerEndsAt = null;
  state.timerRemainingSec = 0;
  state.currentPlayerIndex++;
  const pauseMs =
    state.settings.auctioneerMode === 'BLITZ' || state.settings.aiSpeed === 'FAST'
      ? 3200
      : state.settings.auctioneerMode === 'DRAMA' || state.settings.aiSpeed === 'DRAMATIC'
        ? 4800
        : 4000;
  room.phaseTransitionAt = Date.now() + pauseMs;
  broadcastState(room);
}

function finalizeCurrentPlayer(room: InternalRoom): void {
  const { state } = room;
  const player = state.currentPlayer;
  if (!player) return;

  if (state.currentBidderTeam) {
    const winnerCode = state.currentBidderTeam;
    const price = state.currentBidLakhs;

    // Check RTM eligibility ONLY in Mega/Express (never Mini), and ONLY for the player's most recent franchise
    if (
      state.settings.enableRtm &&
      isRtmAllowedForFormat(state.settings.format) &&
      !state.acceleratedStarted
    ) {
      const previousFranchise =
        player.franchises.length > 0
          ? player.franchises[player.franchises.length - 1]
          : null;
      const rtmTeam = previousFranchise
        ? state.teams.find(
            (t) =>
              t.teamCode === previousFranchise &&
              t.teamCode !== winnerCode &&
              t.rtmRemaining > 0 &&
              (!t.isAI || state.settings.includeAiPlayers) &&
              canTeamBid(room, t, player, price, true).ok
          )
        : undefined;

      if (rtmTeam) {
        state.phase = 'RTM_DECISION';
        state.pendingRtm = {
          player,
          winningTeam: winnerCode,
          rtmTeam: rtmTeam.teamCode,
          amountLakhs: price,
          originalBidLakhs: price,
          stage: 'RTM_CALL',
          hikeApplied: false,
          expiresAt: Date.now() + 10000,
          remainingSec: 10,
        };
        state.timerEndsAt = state.pendingRtm.expiresAt;
        state.timerRemainingSec = 10;
        room.rtmAiDecisionAt =
          rtmTeam.isAI && state.settings.includeAiPlayers ? Date.now() + 1800 : null;
        pushLog(room, {
          teamCode: rtmTeam.teamCode,
          amountLakhs: price,
          managerName: rtmTeam.managerName,
          type: 'RTM',
          message: `RTM Step 1/3: Previous franchise ${rtmTeam.teamCode} may raise RTM card on ${player.name}`,
        });
        broadcastState(room);
        return;
      }
    }

    completeSale(room, player, winnerCode, price, false);
    return;
  }

  captureLotSnapshot(room, player, `${player.name} (Unsold)`);
  pushLotStep(room, 'UNSOLD', null, player.basePriceLakhs, 'No bids — went unsold');
  recordLotReplay(room, player, 'UNSOLD', null, 0);
  room.currentLotBidSteps = [];
  state.unsoldIds.push(player.id);
  state.lastSale = {
    player,
    teamCode: null,
    amountLakhs: 0,
    status: 'UNSOLD',
  };
  state.phase = 'UNSOLD';
  pushLog(room, {
    teamCode: state.teams[0].teamCode,
    amountLakhs: 0,
    managerName: 'Auctioneer',
    type: 'UNSOLD',
    message: `${player.name} went UNSOLD`,
  });

  state.timerEndsAt = null;
  state.timerRemainingSec = 0;
  state.currentPlayerIndex++;
  const pauseMs =
    state.settings.aiSpeed === 'FAST'
      ? 3200
      : state.settings.aiSpeed === 'DRAMATIC'
        ? 4900
        : 4200;
  room.phaseTransitionAt = Date.now() + pauseMs;
  broadcastState(room);
}

// Authoritative server tick loop
setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms) {
    if (room.clients.size === 0 && now - room.state.updatedAt > 30 * 60 * 1000) {
      rooms.delete(roomId);
      continue;
    }

    const { state } = room;

    if (state.phase === 'SOLD' || state.phase === 'UNSOLD') {
      if (room.phaseTransitionAt && now >= room.phaseTransitionAt) {
        startNextPlayer(room);
      }
      continue;
    }

    if (state.phase === 'SEALED_BID' && state.sealedBid) {
      const sb = state.sealedBid;
      if (!sb.revealed) {
        const remMs = sb.expiresAt - now;
        const remSec = Math.max(0, Math.ceil(remMs / 1000));
        if (remSec !== sb.remainingSec) {
          sb.remainingSec = remSec;
          state.timerRemainingSec = remSec;
          broadcast(room, {
            type: 'room:timer_tick',
            timerRemainingSec: remSec,
            timerEndsAt: sb.expiresAt,
          });
        }
        const humanTeams = state.teams.filter((t) => !t.isAI);
        const allHumansIn =
          humanTeams.length > 0 &&
          humanTeams.every((t) => sb.submittedTeams.includes(t.teamCode));
        if (remMs <= 0 || (allHumansIn && remMs < 14000)) {
          revealSealedBid(room);
        }
      } else if (room.sealedRevealActionAt && now >= room.sealedRevealActionAt) {
        room.sealedRevealActionAt = null;
        if (sb.winnerTeam && sb.winningAmountLakhs > 0) {
          completeSale(room, sb.player, sb.winnerTeam, sb.winningAmountLakhs, false);
        } else {
          captureLotSnapshot(room, sb.player, `${sb.player.name} (Unsold)`);
          pushLotStep(room, 'UNSOLD', null, sb.player.basePriceLakhs, 'No secret bids submitted');
          recordLotReplay(room, sb.player, 'UNSOLD', null, 0);
          room.currentLotBidSteps = [];
          state.unsoldIds.push(sb.player.id);
          state.lastSale = {
            player: sb.player,
            teamCode: null,
            amountLakhs: 0,
            status: 'UNSOLD',
          };
          state.sealedBid = null;
          state.phase = 'UNSOLD';
          state.currentPlayerIndex++;
          room.phaseTransitionAt = Date.now() + 3600;
          broadcastState(room);
        }
      }
      continue;
    }

    if (state.phase === 'TRADE_WINDOW' && state.tradeWindowEndsAt) {
      const remMs = state.tradeWindowEndsAt - now;
      const remSec = Math.max(0, Math.ceil(remMs / 1000));
      if (remSec !== state.tradeWindowRemainingSec) {
        state.tradeWindowRemainingSec = remSec;
        state.timerRemainingSec = remSec;
        broadcast(room, {
          type: 'room:timer_tick',
          timerRemainingSec: remSec,
          timerEndsAt: state.tradeWindowEndsAt,
        });
      }
      if (remMs <= 0) {
        finalizeRoomCompleted(room);
      }
      continue;
    }

    if (state.phase === 'RTM_DECISION' && state.pendingRtm) {
      const remMs = state.pendingRtm.expiresAt - now;
      const remSec = Math.max(0, Math.ceil(remMs / 1000));
      if (remSec !== state.pendingRtm.remainingSec) {
        state.pendingRtm.remainingSec = remSec;
        state.timerRemainingSec = remSec;
        broadcast(room, {
          type: 'room:timer_tick',
          timerRemainingSec: remSec,
          timerEndsAt: state.pendingRtm.expiresAt,
        });
      }

      if (room.rtmAiDecisionAt && now >= room.rtmAiDecisionAt) {
        const pending = state.pendingRtm;
        const vals = getOrBuildPlayerValuations(room, pending.player);
        if (pending.stage === 'RTM_CALL') {
          const rtmTeam = state.teams.find((t) => t.teamCode === pending.rtmTeam);
          const val = vals.get(pending.rtmTeam) ?? 0;
          const shouldRaise =
            rtmTeam &&
            pending.player.rating >= 86 &&
            pending.amountLakhs <= val * 1.15 &&
            canTeamBid(room, rtmTeam, pending.player, pending.amountLakhs, true).ok;
          if (!shouldRaise) {
            pushLotStep(room, 'RTM_DECLINE', pending.rtmTeam, pending.amountLakhs, 'Declined RTM card');
            completeSale(room, pending.player, pending.winningTeam, pending.amountLakhs, false);
          } else {
            const winTeam = state.teams.find((t) => t.teamCode === pending.winningTeam);
            pushLotStep(room, 'RTM_CALL', pending.rtmTeam, pending.amountLakhs, 'Raised RTM card');
            pending.stage = 'FINAL_HIKE';
            pending.expiresAt = Date.now() + 12000;
            pending.remainingSec = 12;
            state.timerEndsAt = pending.expiresAt;
            state.timerRemainingSec = 12;
            room.rtmAiDecisionAt =
              winTeam && winTeam.isAI && state.settings.includeAiPlayers ? Date.now() + 2000 : null;
            pushLog(room, {
              teamCode: pending.rtmTeam,
              amountLakhs: pending.amountLakhs,
              managerName: rtmTeam.managerName,
              type: 'RTM',
              message: `RTM Step 2/3: ${pending.rtmTeam} raised RTM! ${pending.winningTeam} gets one final chance to hike ${pending.player.name}.`,
            });
            broadcastState(room);
          }
          continue;
        }

        if (pending.stage === 'FINAL_HIKE') {
          const winTeam = state.teams.find((t) => t.teamCode === pending.winningTeam);
          const val = vals.get(pending.winningTeam) ?? 0;
          const hikeStep = Math.max(50, Math.round((val * 0.12) / 25) * 25);
          const candidateHike = pending.amountLakhs + hikeStep;
          const canAfford =
            winTeam && canTeamBid(room, winTeam, pending.player, candidateHike, true).ok;
          if (winTeam && canAfford && candidateHike <= val * 1.2) {
            pending.amountLakhs = candidateHike;
            pending.hikeApplied = true;
            pushLotStep(room, 'RTM_HIKE', pending.winningTeam, candidateHike, 'Submitted final RTM hike');
            const rtmTeam = state.teams.find((t) => t.teamCode === pending.rtmTeam);
            if (!rtmTeam || !canTeamBid(room, rtmTeam, pending.player, candidateHike, true).ok) {
              pushLog(room, {
                teamCode: pending.winningTeam,
                amountLakhs: candidateHike,
                managerName: winTeam.managerName,
                type: 'RTM',
                message: `${pending.winningTeam} hiked to ${formatCompactCurrency(candidateHike)} — priced out ${pending.rtmTeam}'s RTM!`,
              });
              completeSale(room, pending.player, pending.winningTeam, candidateHike, false);
              continue;
            }
            pending.stage = 'FINAL_MATCH';
            pending.expiresAt = Date.now() + 10000;
            pending.remainingSec = 10;
            state.timerEndsAt = pending.expiresAt;
            state.timerRemainingSec = 10;
            room.rtmAiDecisionAt =
              rtmTeam.isAI && state.settings.includeAiPlayers ? Date.now() + 1800 : null;
            pushLog(room, {
              teamCode: pending.winningTeam,
              amountLakhs: candidateHike,
              managerName: winTeam.managerName,
              type: 'RTM',
              message: `RTM Step 3/3: ${pending.winningTeam} raised final bid to ${formatCompactCurrency(candidateHike)}! ${pending.rtmTeam} to match or walk away.`,
            });
            broadcastState(room);
          } else {
            pushLotStep(room, 'RTM_MATCH', pending.rtmTeam, pending.amountLakhs, 'No hike — RTM matched');
            completeSale(room, pending.player, pending.rtmTeam, pending.amountLakhs, true);
          }
          continue;
        }

        // FINAL_MATCH stage AI decision
        const rtmTeam = state.teams.find((t) => t.teamCode === pending.rtmTeam);
        const val = vals.get(pending.rtmTeam) ?? 0;
        const shouldMatch =
          rtmTeam &&
          pending.amountLakhs <= val * 1.18 &&
          canTeamBid(room, rtmTeam, pending.player, pending.amountLakhs, true).ok;
        pushLotStep(
          room,
          shouldMatch ? 'RTM_MATCH' : 'RTM_DECLINE',
          pending.rtmTeam,
          pending.amountLakhs,
          shouldMatch ? 'Matched final RTM hike' : 'Walked away from RTM hike'
        );
        completeSale(
          room,
          pending.player,
          shouldMatch ? pending.rtmTeam : pending.winningTeam,
          pending.amountLakhs,
          Boolean(shouldMatch)
        );
        continue;
      }

      if (remMs <= 0) {
        const pending = state.pendingRtm;
        if (pending.stage === 'FINAL_HIKE') {
          // Highest bidder skipped the final hike window → RTM team wins at original price
          completeSale(room, pending.player, pending.rtmTeam, pending.amountLakhs, true);
        } else {
          completeSale(room, pending.player, pending.winningTeam, pending.amountLakhs, false);
        }
      }
      continue;
    }

    if (state.phase !== 'LIVE' || !state.currentPlayer || !state.timerEndsAt) {
      continue;
    }

    const remainingMs = state.timerEndsAt - now;
    const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));
    if (remainingSec !== state.timerRemainingSec) {
      state.timerRemainingSec = remainingSec;
      broadcast(room, {
        type: 'room:timer_tick',
        timerRemainingSec: remainingSec,
        timerEndsAt: state.timerEndsAt,
      });
    }

    if (remainingMs <= 0) {
      finalizeCurrentPlayer(room);
      continue;
    }

    if (state.settings.includeAiPlayers && now - room.lastAiBidAt >= room.aiNextDelayMs) {
      const player = state.currentPlayer;
      const hasBid = state.currentBidderTeam !== null;
      const nextBid = getNextBidLakhs(
        state.currentBidLakhs,
        hasBid,
        player.basePriceLakhs,
        state.settings.format
      );
      const valuations = getOrBuildPlayerValuations(room, player);

      const eligibleAIs = state.teams.filter((t) => {
        if (!t.isAI) return false;
        if (state.currentBidderTeam === t.teamCode) return false;
        const val = valuations.get(t.teamCode) ?? 0;
        if (val < nextBid) return false;
        return canTeamBid(room, t, player, nextBid).ok;
      });

      if (eligibleAIs.length > 0) {
        eligibleAIs.sort(
          (a, b) => (valuations.get(b.teamCode) ?? 0) - (valuations.get(a.teamCode) ?? 0)
        );
        const topSlice = eligibleAIs.slice(0, Math.min(3, eligibleAIs.length));
        const chosen = topSlice[Math.floor(Math.random() * topSlice.length)];
        placeBid(room, chosen.teamCode);
      } else {
        room.lastAiBidAt = now + 2000;
      }
    }
  }

  // Cleanup old duels
  for (const [id, duel] of duels) {
    if (duel.clients.size === 0 && now - duel.updatedAt > 30 * 60 * 1000) {
      duels.delete(id);
    }
  }
}, 250);

// ======== 1v1 Duel Question Generator ========
function shuffle<T>(arr: T[]): T[] {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

function generateDuelQuestions(count = 8): DuelQuestion[] {
  const used = new Set<string>();
  const qs: DuelQuestion[] = [];
  const teamCodes = Object.keys(FRANCHISE_MAP) as TeamCode[];

  for (let i = 0; i < count; i++) {
    const mode = i % 3;
    let built: DuelQuestion | null = null;

    if (mode === 0) {
      for (const code of shuffle(teamCodes)) {
        const played = shuffle(IPL_PLAYERS.filter((p) => p.franchises.includes(code)));
        const never = shuffle(
          IPL_PLAYERS.filter((p) => !p.franchises.includes(code) && !used.has(p.id))
        );
        if (played.length >= 3 && never.length >= 1) {
          const odd = never[0];
          used.add(odd.id);
          built = {
            prompt: 'Which player NEVER played for the franchise linking the other three?',
            optionIds: shuffle([...played.slice(0, 3), odd]).map((p) => p.id),
            oddPlayerId: odd.id,
            explanation: `${odd.name} never represented ${FRANCHISE_MAP[code].name}.`,
          };
          break;
        }
      }
    } else if (mode === 1) {
      const roles = shuffle(['BAT', 'BOWL', 'AR', 'WK'] as const);
      const maj = shuffle(IPL_PLAYERS.filter((p) => p.role === roles[0]));
      const oddPool = shuffle(
        IPL_PLAYERS.filter((p) => p.role === roles[1] && !used.has(p.id))
      );
      if (maj.length >= 3 && oddPool.length >= 1) {
        const odd = oddPool[0];
        used.add(odd.id);
        built = {
          prompt: 'Spot the player whose primary role differs from the other three.',
          optionIds: shuffle([...maj.slice(0, 3), odd]).map((p) => p.id),
          oddPlayerId: odd.id,
          explanation: `${odd.name} is a ${roles[1]}; the other three are ${roles[0]}.`,
        };
      }
    } else {
      const majOS = i % 2 === 0;
      const maj = shuffle(IPL_PLAYERS.filter((p) => p.overseas === majOS));
      const oddPool = shuffle(
        IPL_PLAYERS.filter((p) => p.overseas !== majOS && !used.has(p.id))
      );
      if (maj.length >= 3 && oddPool.length >= 1) {
        const odd = oddPool[0];
        used.add(odd.id);
        built = {
          prompt: 'Who is the odd one out by domestic vs overseas status?',
          optionIds: shuffle([...maj.slice(0, 3), odd]).map((p) => p.id),
          oddPlayerId: odd.id,
          explanation: majOS
            ? `${odd.name} is Indian; the other three are overseas players.`
            : `${odd.name} is overseas (${odd.country}); the other three are Indian.`,
        };
      }
    }

    if (built) qs.push(built);
  }
  return qs;
}

function createDuel(hostSessionId: string): InternalDuel {
  const duelId = generateCode(duels, 'D');
  const duel: InternalDuel = {
    state: {
      duelId,
      hostSessionId,
      phase: 'WAITING',
      questions: generateDuelQuestions(8),
      currentIndex: 0,
      players: [],
      roundStartedAt: null,
    },
    clients: new Set(),
    updatedAt: Date.now(),
  };
  duels.set(duelId, duel);
  return duel;
}

function serializePublicRooms(): PublicRoomSummary[] {
  const list: PublicRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (!room.state.settings.isPublic) continue;
    const { state } = room;
    list.push({
      roomId: state.roomId,
      roomName: state.roomName,
      format: state.settings.format,
      phase: state.phase,
      humanCount: state.teams.filter((t) => !t.isAI).length,
      spectatorCount: state.spectators?.length ?? 0,
      teamCount: state.settings.teamCount,
      currentSet: state.currentPlayer
        ? state.acceleratedStarted
          ? 'ACCELERATED'
          : state.currentPlayer.setId
        : null,
      soldCount: state.soldHistory.length,
      totalPoolSize: state.totalPoolSize,
      createdAt: state.createdAt,
      isOfficial: Boolean(state.settings.isOfficial),
    });
  }
  return list
    .sort((a, b) => {
      const aOff = a.isOfficial ? 1 : 0;
      const bOff = b.isOfficial ? 1 : 0;
      if (aOff !== bOff) return bOff - aOff;
      return b.createdAt - a.createdAt;
    })
    .slice(0, 20);
}

// Seed one lively public room
createRoom({
  roomName: 'IPL 2026 Mega Lobby',
  hostSessionId: 'system-seed-host',
  format: 'EXPRESS',
  teamCount: 10,
  timerSeconds: 12,
  isPublic: true,
  aiSpeed: 'NORMAL',
  enableRtm: true,
});

// ======== Player Portrait Proxy Cache ========
interface CachedPhoto {
  found: boolean;
  transient?: boolean;
  buffer?: Buffer;
  contentType?: string;
  fetchedAt: number;
}

const playerPhotoCache = new Map<string, CachedPhoto>();
const inFlightPhotos = new Map<string, Promise<CachedPhoto>>();

// Concurrency limiter to avoid triggering Wikipedia / TheSportsDB 429 bursts
const MAX_CONCURRENT_PHOTO_FETCHES = 8;
let activePhotoFetches = 0;
const photoWaitQueue: Array<() => void> = [];

function acquirePhotoSlot(): Promise<void> {
  if (activePhotoFetches < MAX_CONCURRENT_PHOTO_FETCHES) {
    activePhotoFetches += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    photoWaitQueue.push(() => {
      activePhotoFetches += 1;
      resolve();
    });
  });
}

function releasePhotoSlot(): void {
  activePhotoFetches = Math.max(0, activePhotoFetches - 1);
  const next = photoWaitQueue.shift();
  if (next) next();
}

const WIKI_TITLE_OVERRIDES: Record<string, string> = {
  'rinku-singh': 'Rinku_Singh_(cricketer)',
  'shahrukh-khan': 'Shahrukh_Khan_(cricketer)',
  'rahul-chahar': 'Rahul_Chahar',
  't-natarajan': 'T._Natarajan',
  'sai-kishore': 'R._Sai_Kishore',
  'abhishek-sharma': 'Abhishek_Sharma_(cricketer)',
  'abhishek-porel': 'Abishek_Porel',
  'prabhsimran-singh': 'Prabhsimran_Singh',
  'ashutosh-sharma': 'Ashutosh_Sharma_(cricketer)',
  'harshit-rana': 'Harshit_Rana',
  'vyshak-vijaykumar': 'Vijaykumar_Vyshak',
  'anshula-kamboj': 'Anshul_Kamboj',
  'david-miller': 'David_Miller_(South_African_cricketer)',
  'abdul-samad': 'Abdul_Samad_(Indian_cricketer)',
  'varun-chakravarthy': 'Varun_Chakaravarthy',
  'kl-rahul': 'KL_Rahul',
  'rashid-khan': 'Rashid_Khan',
  'smriti-mandhana': 'Smriti_Mandhana',
  'harmanpreet-kaur': 'Harmanpreet_Kaur',
  'ellyse-perry': 'Ellyse_Perry',
  'sachin-tendulkar': 'Sachin_Tendulkar',
  'ab-de-villiers': 'AB_de_Villiers',
  'shane-warne': 'Shane_Warne',
  'adam-gilchrist': 'Adam_Gilchrist',
};

const COUNTRY_DEMONYMS: Record<string, string> = {
  India: 'Indian',
  'South Africa': 'South_African',
  Australia: 'Australian',
  England: 'English',
  'New Zealand': 'New_Zealand',
  'West Indies': 'West_Indian',
  'Sri Lanka': 'Sri_Lankan',
  Afghanistan: 'Afghan',
  Bangladesh: 'Bangladeshi',
  Zimbabwe: 'Zimbabwean',
  Ireland: 'Irish',
};

const PHOTO_TTL_MS = 24 * 60 * 60 * 1000;
const PHOTO_MISS_TTL_MS = 30 * 60 * 1000;
const PHOTO_TRANSIENT_TTL_MS = 15 * 1000;
const PHOTO_UA = 'BidCamp/1.0 (https://bidcamp.app; educational cricket simulator)';

function isAllowedPhotoHost(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:') return false;
    const h = parsed.hostname.toLowerCase();
    return (
      h.endsWith('.wikimedia.org') ||
      h === 'upload.wikimedia.org' ||
      h === 'thumb.wikimedia.org' ||
      h.endsWith('.thesportsdb.com')
    );
  } catch {
    return false;
  }
}

async function fetchWikiSummary(slug: string): Promise<{
  ok: boolean;
  transient: boolean;
  isCricketer: boolean;
  thumbUrl: string | null;
}> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const resp = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`, {
      headers: {
        'User-Agent': PHOTO_UA,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (resp.status === 429 || resp.status >= 500) {
      return { ok: false, transient: true, isCricketer: false, thumbUrl: null };
    }
    if (!resp.ok) {
      return { ok: false, transient: false, isCricketer: false, thumbUrl: null };
    }
    const data = (await resp.json()) as {
      type?: string;
      description?: string;
      extract?: string;
      thumbnail?: { source?: string };
    };
    if (data.type === 'disambiguation') {
      return { ok: true, transient: false, isCricketer: false, thumbUrl: null };
    }
    const text = `${data.description ?? ''} ${data.extract ?? ''}`.toLowerCase();
    const isCricketer =
      text.includes('cricket') ||
      text.includes('ipl') ||
      text.includes('wpl') ||
      text.includes('wicket-keeper') ||
      text.includes('wicketkeeper') ||
      text.includes('all-rounder') ||
      text.includes('allrounder') ||
      text.includes('bowler') ||
      text.includes('batsman') ||
      text.includes('batter') ||
      text.includes('spinner');
    return {
      ok: true,
      transient: false,
      isCricketer,
      thumbUrl: data.thumbnail?.source ?? null,
    };
  } catch {
    return { ok: false, transient: true, isCricketer: false, thumbUrl: null };
  }
}

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

async function fetchSportsDbPhoto(playerName: string): Promise<{
  transient: boolean;
  url: string | null;
}> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(
      `https://www.thesportsdb.com/api/v1/json/123/searchplayers.php?p=${encodeURIComponent(playerName)}`,
      {
        headers: { 'User-Agent': PHOTO_UA, Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (resp.status === 429 || resp.status >= 500) {
      return { transient: true, url: null };
    }
    if (!resp.ok) {
      return { transient: false, url: null };
    }
    const data = (await resp.json()) as {
      player?: Array<{
        strPlayer?: string;
        strSport?: string;
        strCutout?: string | null;
        strThumb?: string | null;
      }> | null;
    };
    const target = normalizeName(playerName);
    const match = (data.player ?? []).find((p) => {
      if ((p.strSport ?? '').toLowerCase() !== 'cricket') return false;
      const candidate = normalizeName(p.strPlayer ?? '');
      if (candidate !== target && !candidate.includes(target) && !target.includes(candidate)) {
        return false;
      }
      return Boolean(p.strCutout || p.strThumb);
    });
    const url = match?.strCutout || match?.strThumb || null;
    return { transient: false, url };
  } catch {
    return { transient: true, url: null };
  }
}

async function resolvePlayerPhoto(playerId: string): Promise<CachedPhoto> {
  const cached = playerPhotoCache.get(playerId);
  if (cached) {
    const ttl = cached.found
      ? PHOTO_TTL_MS
      : cached.transient
        ? PHOTO_TRANSIENT_TTL_MS
        : PHOTO_MISS_TTL_MS;
    if (Date.now() - cached.fetchedAt < ttl) return cached;
  }
  const existing = inFlightPhotos.get(playerId);
  if (existing) return existing;

  const task = (async (): Promise<CachedPhoto> => {
    await acquirePhotoSlot();
    try {
      const player = PLAYER_MAP[playerId];
      if (!player) return { found: false, fetchedAt: Date.now() };

      let chosenUrl: string | null = PLAYER_PHOTO_URLS[playerId] ?? null;
      let sawTransient = false;

      if (!chosenUrl) {
        const underscored = player.name.trim().replace(/\s+/g, '_');
        const candidates: string[] = [];
        const addCandidate = (slug: string) => {
          if (!candidates.includes(slug)) candidates.push(slug);
        };

        if (WIKI_TITLE_OVERRIDES[playerId]) addCandidate(WIKI_TITLE_OVERRIDES[playerId]);
        addCandidate(encodeURIComponent(underscored));
        const demonym = COUNTRY_DEMONYMS[player.country];
        if (demonym) {
          addCandidate(encodeURIComponent(`${underscored}_(${demonym}_cricketer)`));
        }
        addCandidate(encodeURIComponent(`${underscored}_(cricketer)`));

        for (const slug of candidates) {
          const info = await fetchWikiSummary(slug);
          if (info.transient) {
            sawTransient = true;
            continue;
          }
          if (info.ok && info.isCricketer && info.thumbUrl) {
            chosenUrl = info.thumbUrl;
            break;
          }
        }

        // Fallback: TheSportsDB official cricket player cutout/thumb when Wikipedia has none
        if (!chosenUrl) {
          const sdb = await fetchSportsDbPhoto(player.name);
          if (sdb.transient) sawTransient = true;
          if (sdb.url) chosenUrl = sdb.url;
        }
      }

      if (!chosenUrl || !isAllowedPhotoHost(chosenUrl)) {
        const miss: CachedPhoto = {
          found: false,
          transient: sawTransient,
          fetchedAt: Date.now(),
        };
        playerPhotoCache.set(playerId, miss);
        return miss;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const imgResp = await fetch(chosenUrl, {
        headers: { 'User-Agent': PHOTO_UA },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!imgResp.ok) {
        const isTransient = imgResp.status === 429 || imgResp.status >= 500;
        const miss: CachedPhoto = {
          found: false,
          transient: isTransient,
          fetchedAt: Date.now(),
        };
        playerPhotoCache.set(playerId, miss);
        return miss;
      }

      const contentType = (imgResp.headers.get('content-type') || 'image/jpeg').toLowerCase();
      const buffer = Buffer.from(await imgResp.arrayBuffer());
      if (!contentType.startsWith('image/') || buffer.byteLength < 250) {
        const miss: CachedPhoto = { found: false, transient: false, fetchedAt: Date.now() };
        playerPhotoCache.set(playerId, miss);
        return miss;
      }

      const hit: CachedPhoto = { found: true, buffer, contentType, fetchedAt: Date.now() };
      playerPhotoCache.set(playerId, hit);
      return hit;
    } catch {
      const miss: CachedPhoto = { found: false, transient: true, fetchedAt: Date.now() };
      playerPhotoCache.set(playerId, miss);
      return miss;
    } finally {
      releasePhotoSlot();
      inFlightPhotos.delete(playerId);
    }
  })();

  inFlightPhotos.set(playerId, task);
  return task;
}

function executeTrade(
  room: InternalRoom,
  trade: TradeProposal
): { ok: boolean; error?: string } {
  const from = room.state.teams.find((t) => t.teamCode === trade.fromTeam);
  const to = room.state.teams.find((t) => t.teamCode === trade.toTeam);
  if (!from || !to) return { ok: false, error: 'Franchise not found.' };

  const offerIdx = from.players.findIndex((p) => p.playerId === trade.offerPlayerId);
  if (offerIdx === -1) return { ok: false, error: 'Offered player is no longer in that squad.' };
  const offerPlayer = from.players[offerIdx];

  let reqPlayer: BoughtPlayer | null = null;
  let reqIdx = -1;
  if (trade.requestPlayerId) {
    reqIdx = to.players.findIndex((p) => p.playerId === trade.requestPlayerId);
    if (reqIdx === -1) return { ok: false, error: 'Requested player is no longer in that squad.' };
    reqPlayer = to.players[reqIdx];
  }

  const otherTrades = room.state.trades.filter((t) => t.id !== trade.id);
  const check = validateAndEvaluateTrade(
    from,
    to,
    offerPlayer,
    reqPlayer,
    trade.cashFromSenderLakhs,
    otherTrades
  );
  if (!check.valid) {
    return { ok: false, error: check.errors[0] || 'Trade violates squad or purse rules.' };
  }

  from.purseLakhs -= trade.cashFromSenderLakhs;
  to.purseLakhs += trade.cashFromSenderLakhs;

  from.players.splice(offerIdx, 1);
  if (reqPlayer && reqIdx !== -1) {
    to.players.splice(reqIdx, 1);
    from.players.push({ ...reqPlayer, teamCode: from.teamCode });
  }
  to.players.push({ ...offerPlayer, teamCode: to.teamCode });

  trade.status = 'ACCEPTED';
  trade.fairnessScore = check.fairnessScore;
  trade.fairValueDiffLakhs = check.fairValueDiffLakhs;
  trade.evaluationNote = check.reasons[0] ?? 'Balanced deal';

  pushLog(room, {
    teamCode: from.teamCode,
    amountLakhs: Math.abs(trade.cashFromSenderLakhs),
    managerName: 'Trade Desk',
    type: 'TRADE',
    message: reqPlayer
      ? `${from.teamCode} traded ${offerPlayer.name} for ${to.teamCode}'s ${reqPlayer.name}${trade.cashFromSenderLakhs !== 0 ? ` (${trade.cashFromSenderLakhs > 0 ? `${from.teamCode} paid` : `${to.teamCode} paid`} ${formatCompactCurrency(Math.abs(trade.cashFromSenderLakhs))})` : ''}`
      : `${from.teamCode} transferred ${offerPlayer.name} to ${to.teamCode} for ${formatCompactCurrency(Math.abs(trade.cashFromSenderLakhs))}`,
  });
  return { ok: true };
}

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, duels: duels.size });
  });

  app.get('/api/player-photo/:id', async (req, res) => {
    const id = String(req.params.id || '').toLowerCase();
    if (!PLAYER_MAP[id]) {
      res.status(404).end();
      return;
    }
    const photo = await resolvePlayerPhoto(id);
    if (!photo.found || !photo.buffer) {
      if (photo.transient) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(503).end();
      } else {
        res.setHeader('Cache-Control', 'public, max-age=180');
        res.status(404).end();
      }
      return;
    }
    res.setHeader('Content-Type', photo.contentType || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(photo.buffer);
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: serializePublicRooms() });
  });

  app.post('/api/rooms', async (req, res) => {
    const body = req.body ?? {};
    const validFormats: AuctionFormat[] = ['MEGA', 'MINI', 'EXPRESS', 'LEGENDS', 'WPL'];
    const format: AuctionFormat = validFormats.includes(body.format) ? body.format : 'MEGA';

    const authHeader = req.headers.authorization;
    const bearerToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined;
    const verified = await verifyFirebaseIdToken(bearerToken);

    const room = createRoom({
      roomName: typeof body.roomName === 'string' ? body.roomName : `IPL ${format} Auction`,
      hostSessionId: typeof body.hostSessionId === 'string' ? body.hostSessionId : randomUUID(),
      format,
      teamCount: Number(body.teamCount) || 10,
      timerSeconds: Number(body.timerSeconds) || 12,
      isPublic: Boolean(body.isPublic),
      aiSpeed:
        body.aiSpeed === 'FAST' || body.aiSpeed === 'DRAMATIC' ? body.aiSpeed : 'NORMAL',
      initialPurseLakhs:
        typeof body.initialPurseLakhs === 'number' && body.initialPurseLakhs >= 1000
          ? Math.min(20000, Math.round(body.initialPurseLakhs))
          : undefined,
      enableRetentions: Boolean(body.enableRetentions),
      enableRtm: body.enableRtm !== false,
      includeAiPlayers: body.includeAiPlayers !== false,
      enforceMin18Rule:
        typeof body.enforceMin18Rule === 'boolean'
          ? body.enforceMin18Rule
          : format === 'MEGA',
      auctioneerMode:
        body.auctioneerMode === 'BLITZ' || body.auctioneerMode === 'DRAMA'
          ? body.auctioneerMode
          : 'CLASSIC',
      customPlayers: Array.isArray(body.customPlayers) ? body.customPlayers : undefined,
      isOfficial: Boolean(body.isOfficial && verified?.isSiteOwner),
      hostUid: verified?.uid ?? null,
      hostIsOwner: Boolean(verified?.isSiteOwner),
    });

    if (body.teamCode && DEFAULT_TEAM_ORDER.includes(body.teamCode)) {
      const slot = room.state.teams.find((t) => t.teamCode === body.teamCode);
      if (slot) {
        slot.isAI = false;
        slot.sessionId = room.state.hostSessionId;
        slot.managerName =
          typeof body.displayName === 'string' && body.displayName.trim()
            ? body.displayName.trim().slice(0, 24)
            : 'Host';
        slot.connected = true;
      }
    }

    if (body.autoStart === true) {
      if (
        room.state.settings.enableRetentions &&
        (format === 'MEGA' || format === 'EXPRESS')
      ) {
        seedRetentionChoices(room);
        room.state.phase = 'RETENTION_ROOM';
        pushLog(room, {
          teamCode: room.state.teams[0].teamCode,
          amountLakhs: 0,
          managerName: 'Auctioneer',
          type: 'SYSTEM',
          message: 'Retention & RTM Strategy Room open! Keep up to 6 players (max 5 capped, max 2 Indian uncapped).',
        });
      } else {
        startNextPlayer(room);
      }
    }

    res.status(201).json({ roomId: room.state.roomId, state: getClientSafeState(room.state) });
  });

  app.post('/api/duels', (req, res) => {
    const hostSessionId =
      typeof req.body?.hostSessionId === 'string' ? req.body.hostSessionId : randomUUID();
    const duel = createDuel(hostSessionId);
    res.status(201).json({ duelId: duel.state.duelId, duelState: duel.state });
  });

  app.get('/api/rooms/:roomId', (req, res) => {
    const room = rooms.get(String(req.params.roomId).toUpperCase());
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    res.json({ state: getClientSafeState(room.state) });
  });

  app.delete('/api/rooms/:roomId', async (req, res) => {
    const authHeader = req.headers.authorization;
    const bearerToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined;
    const verified = await verifyFirebaseIdToken(bearerToken);
    if (!verified?.isSiteOwner) {
      res.status(403).json({ error: 'Only the BidCamp owner can close public rooms.' });
      return;
    }
    const roomId = String(req.params.roomId).toUpperCase().trim();
    const room = rooms.get(roomId);
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    for (const c of room.clients) {
      send(c.ws, {
        type: 'room:error',
        error: `Room ${roomId} was closed by the BidCamp host.`,
      });
      c.roomId = null;
    }
    room.clients.clear();
    rooms.delete(roomId);
    res.json({ ok: true, roomId });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const client: InternalClient = {
      ws,
      roomId: null,
      duelId: null,
      sessionId: null,
      displayName: 'Manager',
    };

    const detachAll = () => {
      if (client.roomId) {
        const room = rooms.get(client.roomId);
        if (room) {
          room.clients.delete(client);
          if (client.sessionId) {
            const stillConnected = Array.from(room.clients).some(
              (other) => other.sessionId === client.sessionId
            );
            if (!stillConnected) {
              const team = room.state.teams.find((t) => t.sessionId === client.sessionId);
              if (team && team.connected) {
                team.connected = false;
                broadcastState(room);
              } else if (syncSpectators(room)) {
                broadcastState(room);
              }
            } else if (syncSpectators(room)) {
              broadcastState(room);
            }
          }
        }
        client.roomId = null;
      }
      if (client.duelId) {
        const duel = duels.get(client.duelId);
        if (duel) {
          duel.clients.delete(client);
          const stillConnected = Array.from(duel.clients).some(
            (other) => other.sessionId === client.sessionId
          );
          if (!stillConnected) {
            const p = duel.state.players.find((pl) => pl.sessionId === client.sessionId);
            if (p && p.connected) {
              p.connected = false;
              broadcastDuel(duel);
            }
          }
        }
        client.duelId = null;
      }
    };

    ws.on('message', (raw) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientToServerMessage;
      } catch {
        send(ws, { type: 'room:error', error: 'Invalid message payload' });
        return;
      }

      if (msg.type === 'ping') {
        send(ws, { type: 'pong' });
        return;
      }

      // ======== 1v1 Duel Messages ========
      if (msg.type === 'duel:join') {
        const code = String(msg.duelId || '').toUpperCase().trim();
        const duel = duels.get(code);
        if (!duel) {
          send(ws, { type: 'room:error', error: `Duel room ${code} not found.` });
          return;
        }
        detachAll();
        client.duelId = code;
        client.sessionId = msg.sessionId || randomUUID();
        client.displayName = (msg.displayName || 'Player').trim().slice(0, 20);
        duel.clients.add(client);

        const existing = duel.state.players.find((p) => p.sessionId === client.sessionId);
        if (existing) {
          existing.connected = true;
          existing.name = client.displayName;
        } else if (duel.state.players.length < 2) {
          duel.state.players.push({
            sessionId: client.sessionId,
            name: client.displayName,
            score: 0,
            answeredIndices: [],
            connected: true,
          });
        }
        broadcastDuel(duel);
        return;
      }

      if (msg.type.startsWith('duel:')) {
        const duel = client.duelId ? duels.get(client.duelId) : null;
        if (!duel) return;
        if (msg.type === 'duel:start') {
          if (duel.state.phase === 'WAITING' && duel.state.players.length >= 1) {
            duel.state.phase = 'PLAYING';
            duel.state.currentIndex = 0;
            duel.state.roundStartedAt = Date.now();
            broadcastDuel(duel);
          }
        } else if (msg.type === 'duel:answer') {
          const p = duel.state.players.find((pl) => pl.sessionId === client.sessionId);
          const qIdx = typeof msg.questionIndex === 'number' ? msg.questionIndex : duel.state.currentIndex;
          const q = duel.state.questions[qIdx];
          if (!p || !q || p.answeredIndices.includes(qIdx)) return;
          p.answeredIndices.push(qIdx);
          if (msg.playerId === q.oddPlayerId) {
            p.score += 1;
          }
          const allAnswered = duel.state.players.every((pl) =>
            pl.answeredIndices.includes(qIdx)
          );
          if (allAnswered && qIdx >= duel.state.questions.length - 1) {
            duel.state.phase = 'FINISHED';
          }
          broadcastDuel(duel);
        } else if (msg.type === 'duel:next') {
          if (duel.state.currentIndex < duel.state.questions.length - 1) {
            duel.state.currentIndex += 1;
            duel.state.roundStartedAt = Date.now();
          } else {
            duel.state.phase = 'FINISHED';
          }
          broadcastDuel(duel);
        }
        return;
      }

      // ======== Auction Room Messages ========
      if (msg.type === 'room:join') {
        const code = String(msg.roomId || '').toUpperCase().trim();
        const room = rooms.get(code);
        if (!room) {
          send(ws, { type: 'room:error', error: `Room ${code} was not found.` });
          return;
        }
        detachAll();
        client.roomId = code;
        client.sessionId = msg.sessionId || randomUUID();
        client.displayName = (msg.displayName || 'Manager').trim().slice(0, 24) || 'Manager';
        client.joinedAt = Date.now();
        client.uid = null;
        client.emailVerified = false;
        client.isSiteOwner = false;
        room.clients.add(client);

        if (room.state.hostSessionId === 'system-seed-host') {
          room.state.hostSessionId = client.sessionId;
        }

        const existingTeam = room.state.teams.find((t) => t.sessionId === client.sessionId);
        if (existingTeam) {
          existingTeam.connected = true;
          existingTeam.managerName = client.displayName;
        }

        send(ws, { type: 'room:state', state: getClientSafeState(room.state) });
        broadcastState(room);

        // Verify Firebase ID token asynchronously for cross-device host recovery
        if (msg.idToken && typeof msg.idToken === 'string') {
          const joinedSessionId = client.sessionId;
          const joinedRoomId = code;
          void verifyFirebaseIdToken(msg.idToken).then((verified) => {
            if (!verified) return;
            if (client.roomId !== joinedRoomId || client.sessionId !== joinedSessionId) return;
            client.uid = verified.uid;
            client.emailVerified = verified.emailVerified;
            client.isSiteOwner = verified.isSiteOwner;

            let restoredHost = false;
            if (room.state.hostUid && verified.uid === room.state.hostUid) {
              if (room.state.hostSessionId !== joinedSessionId) {
                room.state.hostSessionId = joinedSessionId;
                restoredHost = true;
              }
            } else if (verified.isSiteOwner && room.state.settings.isOfficial) {
              if (room.state.hostSessionId !== joinedSessionId) {
                room.state.hostSessionId = joinedSessionId;
                restoredHost = true;
              }
            }
            if (restoredHost) {
              broadcastState(room);
            }
          });
        }
        return;
      }

      if (!client.roomId) {
        send(ws, { type: 'room:error', error: 'Join a room first.' });
        return;
      }
      const room = rooms.get(client.roomId);
      if (!room) {
        send(ws, { type: 'room:error', error: 'Room closed.' });
        return;
      }

      const isHost =
        client.sessionId === room.state.hostSessionId ||
        Boolean(client.uid && room.state.hostUid && client.uid === room.state.hostUid) ||
        Boolean(client.isSiteOwner && room.state.settings.isOfficial);

      switch (msg.type) {
        case 'room:claim_team': {
          const target = room.state.teams.find((t) => t.teamCode === msg.teamCode);
          if (!target) {
            send(ws, { type: 'room:error', error: 'Invalid franchise.' });
            return;
          }
          if (!target.isAI && target.sessionId !== client.sessionId && target.connected) {
            send(ws, { type: 'room:error', error: `${target.teamCode} is already taken.` });
            return;
          }
          if (room.state.roomLocked && !isHost && target.sessionId !== client.sessionId) {
            send(ws, { type: 'room:error', error: 'Room seats are currently locked by the host.' });
            return;
          }
          for (const t of room.state.teams) {
            if (t.sessionId === client.sessionId && t.teamCode !== target.teamCode) {
              t.isAI = true;
              t.sessionId = null;
              t.connected = false;
              t.managerName = AI_MANAGER_NAMES[t.teamCode];
              if (room.state.phase === 'RETENTION_ROOM') {
                room.state.retentionConfirmed = {
                  ...(room.state.retentionConfirmed ?? {}),
                  [t.teamCode]: true,
                };
              }
            }
          }
          target.isAI = false;
          target.sessionId = client.sessionId;
          target.connected = true;
          target.managerName = client.displayName;
          if (room.state.phase === 'RETENTION_ROOM') {
            room.state.retentionConfirmed = {
              ...(room.state.retentionConfirmed ?? {}),
              [target.teamCode]: false,
            };
          }
          broadcastState(room);
          break;
        }

        case 'room:release_team': {
          const owned = room.state.teams.find((t) => t.sessionId === client.sessionId);
          if (owned) {
            owned.isAI = true;
            owned.sessionId = null;
            owned.connected = false;
            owned.managerName = AI_MANAGER_NAMES[owned.teamCode];
            if (room.state.phase === 'RETENTION_ROOM') {
              room.state.retentionConfirmed = {
                ...(room.state.retentionConfirmed ?? {}),
                [owned.teamCode]: true,
              };
            }
            broadcastState(room);
          }
          break;
        }

        case 'room:toggle_chat_mute': {
          if (!isHost) {
            send(ws, { type: 'room:error', error: 'Only the host can mute or unmute room chat.' });
            return;
          }
          room.state.chatMuted = Boolean(msg.muted);
          pushLog(room, {
            teamCode: room.state.teams[0].teamCode,
            amountLakhs: 0,
            managerName: 'Host',
            type: 'SYSTEM',
            message: room.state.chatMuted
              ? 'Host muted room chat.'
              : 'Host unmuted room chat.',
          });
          broadcastState(room);
          break;
        }

        case 'room:toggle_lock': {
          if (!isHost) {
            send(ws, { type: 'room:error', error: 'Only the host can lock or unlock room seats.' });
            return;
          }
          room.state.roomLocked = Boolean(msg.locked);
          pushLog(room, {
            teamCode: room.state.teams[0].teamCode,
            amountLakhs: 0,
            managerName: 'Host',
            type: 'SYSTEM',
            message: room.state.roomLocked
              ? 'Host locked room seats — new joins watch as spectators.'
              : 'Host unlocked room seats.',
          });
          broadcastState(room);
          break;
        }

        case 'room:kick_team': {
          if (!isHost) {
            send(ws, { type: 'room:error', error: 'Only the host can remove a seated manager.' });
            return;
          }
          const target = room.state.teams.find((t) => t.teamCode === msg.teamCode);
          if (!target || target.isAI) {
            send(ws, { type: 'room:error', error: 'No human manager is seated there.' });
            return;
          }
          const kickedSessionId = target.sessionId;
          const kickedName = target.managerName;
          target.isAI = true;
          target.sessionId = null;
          target.connected = false;
          target.managerName = AI_MANAGER_NAMES[target.teamCode];
          if (room.state.phase === 'RETENTION_ROOM') {
            room.state.retentionConfirmed = {
              ...(room.state.retentionConfirmed ?? {}),
              [target.teamCode]: true,
            };
          }
          for (const c of room.clients) {
            if (c.sessionId === kickedSessionId) {
              send(c.ws, {
                type: 'room:error',
                error: `You were moved out of the ${target.teamCode} seat by the host.`,
              });
            }
          }
          pushLog(room, {
            teamCode: target.teamCode,
            amountLakhs: 0,
            managerName: 'Host',
            type: 'SYSTEM',
            message: `Host handed ${target.teamCode} (${kickedName}) back to AI so bidding keeps moving.`,
          });
          syncSpectators(room);
          broadcastState(room);
          break;
        }

        case 'room:host_announce': {
          if (!isHost) {
            send(ws, { type: 'room:error', error: 'Only the host can post announcements.' });
            return;
          }
          const text = (msg.text || '').trim().slice(0, 140);
          if (!text) {
            room.state.hostAnnouncement = null;
            broadcastState(room);
            break;
          }
          const announcement = {
            id: randomUUID(),
            text,
            senderName: client.displayName || 'Host',
            timestamp: Date.now(),
          };
          room.state.hostAnnouncement = announcement;
          const sysChat: ChatMessage = {
            id: randomUUID(),
            senderName: `Host (${client.displayName || 'Creator'})`,
            teamCode: null,
            channel: 'ROOM',
            text: `📢 ${text}`,
            timestamp: Date.now(),
          };
          room.state.chat = [...room.state.chat, sysChat].slice(-80);
          broadcast(room, { type: 'room:chat', chatMessage: sysChat });
          broadcastState(room);
          break;
        }

        case 'auction:reauction_player': {
          if (!isHost) {
            send(ws, { type: 'room:error', error: 'Only the host can re-auction a sold player.' });
            return;
          }
          const playerId = String(msg.playerId || '').trim();
          const soldIdx = room.state.soldHistory.findIndex((p) => p.playerId === playerId);
          if (soldIdx < 0) {
            send(ws, { type: 'room:error', error: 'Player not found in sold history.' });
            return;
          }
          const soldPlayer = room.state.soldHistory[soldIdx];
          if (soldPlayer.isRetained) {
            send(ws, { type: 'room:error', error: 'Retained players cannot be re-auctioned.' });
            return;
          }
          const ownerTeam = room.state.teams.find((t) => t.teamCode === soldPlayer.teamCode);
          if (ownerTeam) {
            const pIdx = ownerTeam.players.findIndex((p) => p.playerId === playerId);
            if (pIdx >= 0) {
              ownerTeam.players.splice(pIdx, 1);
            }
            ownerTeam.purseLakhs += soldPlayer.priceLakhs;
            if (soldPlayer.viaRtm) {
              ownerTeam.rtmRemaining += 1;
            }
          }
          room.state.soldHistory.splice(soldIdx, 1);
          room.state.unsoldIds = room.state.unsoldIds.filter((id) => id !== playerId);

          const fullPlayer =
            PLAYER_MAP[playerId] ||
            room.state.customPlayers.find((p) => p.id === playerId) ||
            null;

          if (fullPlayer) {
            const prevIdx = room.state.queueIds.indexOf(playerId);
            const remainingQueue = room.state.queueIds.filter((id) => id !== playerId);
            if (prevIdx >= 0 && prevIdx <= room.state.currentPlayerIndex) {
              room.state.currentPlayerIndex = Math.max(0, room.state.currentPlayerIndex - 1);
            }
            const insertAt = Math.min(room.state.currentPlayerIndex + 1, remainingQueue.length);
            remainingQueue.splice(insertAt, 0, playerId);
            room.state.queueIds = remainingQueue;
            if (room.state.totalPoolSize < remainingQueue.length) {
              room.state.totalPoolSize = remainingQueue.length;
            }
            if (
              room.state.phase === 'COMPLETED' ||
              room.state.phase === 'ROUND_BREAK' ||
              room.state.phase === 'PAUSED'
            ) {
              room.state.currentPlayerIndex = insertAt - 1;
              startNextPlayer(room);
            }
          }
          pushLog(room, {
            teamCode: soldPlayer.teamCode,
            amountLakhs: soldPlayer.priceLakhs,
            managerName: 'Host',
            type: 'SYSTEM',
            message: `Host queued ${soldPlayer.name} for re-auction (refunded ${formatCompactCurrency(soldPlayer.priceLakhs)} to ${soldPlayer.teamCode}).`,
          });
          broadcastState(room);
          break;
        }

        case 'room:toggle_retentions': {
          if (!isHost || room.state.phase !== 'LOBBY') return;
          applyRetentionsToRoom(room, Boolean(msg.enabled));
          broadcastState(room);
          break;
        }

        case 'room:toggle_ai_players': {
          if (!isHost || room.state.phase !== 'LOBBY' || room.state.settings.isPublic) return;
          room.state.settings.includeAiPlayers = Boolean(msg.enabled);
          broadcastState(room);
          break;
        }

        case 'room:toggle_min18_rule': {
          if (!isHost || room.state.phase !== 'LOBBY') return;
          const nextEnabled = Boolean(msg.enabled);
          const nextLimits = getDefaultSquadLimits(room.state.settings.format, nextEnabled);
          room.state.settings.enforceMin18Rule = nextEnabled;
          room.state.settings.minSquad = nextLimits.minSquad;
          room.state.settings.maxSquad = nextLimits.maxSquad;
          for (const t of room.state.teams) {
            t.minSquad = nextLimits.minSquad;
            t.maxSquad = nextLimits.maxSquad;
          }
          broadcastState(room);
          break;
        }

        case 'room:add_custom_player': {
          if (room.state.phase !== 'LOBBY' || !msg.customPlayer?.name?.trim()) return;
          const cp = msg.customPlayer;
          const country = (cp.country || 'India').trim();
          const newP: Player = {
            id: `custom-${randomUUID().slice(0, 8)}`,
            name: cp.name.trim().slice(0, 32),
            country,
            overseas: country.toLowerCase() !== 'india',
            role: cp.role || 'AR',
            battingStyle: 'Right-hand bat',
            bowlingStyle: cp.role === 'BOWL' || cp.role === 'AR' ? 'Right-arm medium' : 'None',
            setId: 'MARQUEE',
            basePriceLakhs: snapToOfficialBaseSlab(
              Number(cp.basePriceLakhs) || 50,
              room.state.settings.format
            ),
            rating: Math.max(65, Math.min(98, Number(cp.rating) || 82)),
            age: 24,
            capped: true,
            specialty: (cp.specialty || 'Custom Signee').trim().slice(0, 30),
            stats: { matches: 0, runs: 0, strikeRate: 0, wickets: 0, economy: 0 },
            franchises: [],
            pool: 'CUSTOM',
          };
          room.state.customPlayers.push(newP);
          room.state.queueIds = [newP.id, ...room.state.queueIds];
          room.state.totalPoolSize = room.state.queueIds.length;
          broadcastState(room);
          break;
        }

        case 'auction:start': {
          if (!isHost && room.state.teams.filter((t) => !t.isAI).length > 1) {
            send(ws, { type: 'room:error', error: 'Only the host can start the auction.' });
            return;
          }
          if (room.state.phase === 'LOBBY') {
            if (
              room.state.settings.enableRetentions &&
              (room.state.settings.format === 'MEGA' || room.state.settings.format === 'EXPRESS')
            ) {
              seedRetentionChoices(room);
              room.state.phase = 'RETENTION_ROOM';
              pushLog(room, {
                teamCode: room.state.teams[0].teamCode,
                amountLakhs: 0,
                managerName: 'Auctioneer',
                type: 'SYSTEM',
                message: 'Retention & RTM Strategy Room open! Keep up to 6 players (max 5 capped, max 2 Indian uncapped).',
              });
              broadcastState(room);
              return;
            }
            pushLog(room, {
              teamCode: room.state.teams[0].teamCode,
              amountLakhs: 0,
              managerName: 'Auctioneer',
              type: 'SYSTEM',
              message: `Gavel is live! ${room.state.totalPoolSize} players entering the ring.`,
            });
            startNextPlayer(room);
          }
          break;
        }

        case 'room:toggle_retention_pick': {
          if (room.state.phase !== 'RETENTION_ROOM' || !msg.playerId || !msg.teamCode) return;
          const team = room.state.teams.find((t) => t.teamCode === msg.teamCode);
          if (!team) return;
          const ownsTeam = team.sessionId === client.sessionId;
          if (!ownsTeam && !(isHost && team.isAI)) {
            send(ws, { type: 'room:error', error: 'You can only manage retentions for your franchise.' });
            return;
          }
          const player = PLAYER_MAP[msg.playerId];
          if (!player) return;

          const choices = room.state.retentionChoices ?? {};
          const current = [...(choices[team.teamCode] ?? [])];
          const existingIdx = current.indexOf(player.id);
          if (existingIdx >= 0) {
            current.splice(existingIdx, 1);
          } else {
            if (current.length >= MAX_RETENTION_PICKS) {
              send(ws, {
                type: 'room:error',
                error: `Maximum ${MAX_RETENTION_PICKS} total retentions allowed per franchise.`,
              });
              return;
            }
            const cappedCount = current.filter((id) => PLAYER_MAP[id]?.capped).length;
            const uncappedCount = current.filter((id) => PLAYER_MAP[id] && !PLAYER_MAP[id].capped).length;
            if (player.capped && cappedCount >= MAX_CAPPED_RETENTIONS) {
              send(ws, {
                type: 'room:error',
                error: `Maximum ${MAX_CAPPED_RETENTIONS} capped retentions allowed per franchise.`,
              });
              return;
            }
            if (!player.capped && player.overseas) {
              send(ws, {
                type: 'room:error',
                error: 'Real IPL rule: ₹4 Cr uncapped retention slab is for Indian players only.',
              });
              return;
            }
            if (!player.capped && uncappedCount >= MAX_UNCAPPED_RETENTIONS) {
              send(ws, {
                type: 'room:error',
                error: `Maximum ${MAX_UNCAPPED_RETENTIONS} uncapped Indian retentions allowed per franchise.`,
              });
              return;
            }
            // Prevent same player from being retained by two different franchises
            for (const otherCode of Object.keys(choices) as TeamCode[]) {
              if (otherCode !== team.teamCode && (choices[otherCode] ?? []).includes(player.id)) {
                send(ws, {
                  type: 'room:error',
                  error: `${player.name} is already retained by ${otherCode}.`,
                });
                return;
              }
            }
            let cappedSlabIdx = 0;
            let nextCost = 0;
            for (const id of [...current, player.id]) {
              const p = PLAYER_MAP[id];
              if (!p) continue;
              nextCost += getRetentionSlabLakhs(cappedSlabIdx, p.capped);
              if (p.capped) cappedSlabIdx++;
            }
            if (nextCost > room.state.settings.initialPurseLakhs) {
              send(ws, {
                type: 'room:error',
                error: 'Not enough purse remaining for that retention slab.',
              });
              return;
            }
            current.push(player.id);
          }
          choices[team.teamCode] = current;
          room.state.retentionChoices = { ...choices };
          if (!team.isAI) {
            room.state.retentionConfirmed = {
              ...(room.state.retentionConfirmed ?? {}),
              [team.teamCode]: false,
            };
          }
          broadcastState(room);
          break;
        }

        case 'room:confirm_retention': {
          if (room.state.phase !== 'RETENTION_ROOM' || !msg.teamCode) return;
          const team = room.state.teams.find((t) => t.teamCode === msg.teamCode);
          if (!team) return;
          const ownsTeam = team.sessionId === client.sessionId;
          if (!ownsTeam && !(isHost && team.isAI)) {
            send(ws, { type: 'room:error', error: 'You can only confirm retentions for your franchise.' });
            return;
          }
          const nextConfirmed = msg.enabled !== false;
          room.state.retentionConfirmed = {
            ...(room.state.retentionConfirmed ?? {}),
            [team.teamCode]: nextConfirmed,
          };
          broadcastState(room);
          break;
        }

        case 'auction:lock_retentions': {
          if (!isHost && room.state.teams.filter((t) => !t.isAI).length > 1) {
            send(ws, { type: 'room:error', error: 'Only the host can lock retentions.' });
            return;
          }
          if (room.state.phase !== 'RETENTION_ROOM') return;
          applyCustomRetentionChoices(room);
          const totalRetained = room.state.teams.reduce((s, t) => s + t.players.length, 0);
          pushLog(room, {
            teamCode: room.state.teams[0].teamCode,
            amountLakhs: 0,
            managerName: 'Auctioneer',
            type: 'SYSTEM',
            message: `Retentions locked (${totalRetained} players kept). ${room.state.totalPoolSize} players entering the ring!`,
          });
          startNextPlayer(room);
          break;
        }

        case 'auction:undo_last_lot': {
          if (!isHost) {
            send(ws, { type: 'room:error', error: 'Only the host can undo the last lot.' });
            return;
          }
          const snap = room.lastCompletedLotSnapshot;
          if (!snap) {
            send(ws, { type: 'room:error', error: 'No completed lot available to undo.' });
            return;
          }
          const allowedPhases = new Set<RoomState['phase']>([
            'LIVE',
            'PAUSED',
            'SOLD',
            'UNSOLD',
            'ROUND_BREAK',
            'TRADE_WINDOW',
          ]);
          if (!allowedPhases.has(room.state.phase)) {
            send(ws, { type: 'room:error', error: 'Cannot undo during the current phase.' });
            return;
          }

          room.state.teams = snap.teams.map((t) => ({
            ...t,
            players: t.players.map((p) => ({ ...p })),
          }));
          room.state.queueIds = [...snap.queueIds];
          room.state.totalPoolSize = snap.totalPoolSize;
          room.state.currentPlayerIndex = snap.currentPlayerIndex;
          room.state.currentPlayer = snap.currentPlayer ? { ...snap.currentPlayer } : null;
          room.state.currentBidLakhs = snap.currentPlayer
            ? snap.currentPlayer.basePriceLakhs
            : 0;
          room.state.currentBidderTeam = null;
          room.state.previousBidderTeam = null;
          room.state.unsoldIds = [...snap.unsoldIds];
          room.state.soldHistory = snap.soldHistory.map((s) => ({ ...s }));
          room.state.biddingWars = snap.biddingWars.map((w) => ({
            ...w,
            teamsInvolved: [...w.teamsInvolved],
            steps: w.steps.map((s) => ({ ...s })),
          }));
          room.state.lotReplays = snap.lotReplays.map((r) => ({
            ...r,
            teamsInvolved: [...r.teamsInvolved],
            steps: r.steps.map((s) => ({ ...s })),
          }));
          room.state.sealedBidWinners = [...snap.sealedBidWinners];
          room.state.lastSale = snap.lastSale ? { ...snap.lastSale } : null;
          room.state.acceleratedStarted = snap.acceleratedStarted;
          room.state.roundNumber = snap.roundNumber;
          room.state.pendingRtm = null;
          room.state.sealedBid = null;
          room.state.bidWar = null;
          room.state.tradeWindowEndsAt = null;
          room.state.tradeWindowRemainingSec = 0;
          room.state.phase = 'PAUSED';
          room.state.timerEndsAt = null;
          room.state.timerRemainingSec = room.state.settings.timerSeconds;
          room.phaseTransitionAt = null;
          room.rtmAiDecisionAt = null;
          room.sealedRevealActionAt = null;
          room.recentBidders = [];
          room.currentLotBidSteps = [];
          if (snap.currentPlayer) {
            room.playerValuations.delete(snap.currentPlayer.id);
            pushLotStep(
              room,
              'OPEN',
              null,
              snap.currentPlayer.basePriceLakhs,
              'Lot reopened on block'
            );
          }

          const undoneLabel = snap.label;
          room.lastCompletedLotSnapshot = null;
          room.state.canUndoLastLot = false;
          room.state.lastUndoLabel = null;

          pushLog(room, {
            teamCode: room.state.teams[0].teamCode,
            amountLakhs: 0,
            managerName: 'Auctioneer',
            type: 'SYSTEM',
            message: `Host mulligan! Undid ${undoneLabel}. Lot is paused back on the block.`,
          });
          broadcastState(room);
          break;
        }

        case 'auction:bid': {
          const team = room.state.teams.find((t) => t.sessionId === client.sessionId);
          if (!team) {
            send(ws, { type: 'room:error', error: 'Claim a franchise seat to bid.' });
            return;
          }
          const result = placeBid(room, team.teamCode, msg.customAmountLakhs);
          if (!result.ok && result.error) {
            send(ws, { type: 'room:error', error: result.error });
          }
          break;
        }

        case 'auction:rtm_decision': {
          if (room.state.phase !== 'RTM_DECISION' || !room.state.pendingRtm) return;
          const pending = room.state.pendingRtm;
          if (pending.stage === 'FINAL_HIKE') return;
          const team = room.state.teams.find((t) => t.sessionId === client.sessionId);
          if (!team || team.teamCode !== pending.rtmTeam) {
            send(ws, { type: 'room:error', error: 'Only the RTM franchise can decide.' });
            return;
          }
          const useIt = Boolean(msg.useRtm);
          if (pending.stage === 'RTM_CALL') {
            if (!useIt) {
              pushLotStep(room, 'RTM_DECLINE', pending.rtmTeam, pending.amountLakhs, 'Declined RTM card');
              completeSale(room, pending.player, pending.winningTeam, pending.amountLakhs, false);
              break;
            }
            // Move to Step 2/3: Winning team gets ONE final hike chance
            const winTeam = room.state.teams.find((t) => t.teamCode === pending.winningTeam);
            pushLotStep(room, 'RTM_CALL', pending.rtmTeam, pending.amountLakhs, 'Raised RTM card');
            pending.stage = 'FINAL_HIKE';
            pending.expiresAt = Date.now() + 12000;
            pending.remainingSec = 12;
            room.state.timerEndsAt = pending.expiresAt;
            room.state.timerRemainingSec = 12;
            room.rtmAiDecisionAt =
              winTeam && winTeam.isAI && room.state.settings.includeAiPlayers
                ? Date.now() + 2000
                : null;
            pushLog(room, {
              teamCode: pending.rtmTeam,
              amountLakhs: pending.amountLakhs,
              managerName: team.managerName,
              type: 'RTM',
              message: `RTM Step 2/3: ${pending.rtmTeam} raised RTM! ${pending.winningTeam} gets one final chance to hike ${pending.player.name}.`,
            });
            broadcastState(room);
            break;
          }

          // Step 3/3: FINAL_MATCH
          pushLotStep(
            room,
            useIt ? 'RTM_MATCH' : 'RTM_DECLINE',
            pending.rtmTeam,
            pending.amountLakhs,
            useIt ? 'Matched final RTM hike' : 'Walked away from RTM hike'
          );
          completeSale(
            room,
            pending.player,
            useIt ? pending.rtmTeam : pending.winningTeam,
            pending.amountLakhs,
            useIt
          );
          break;
        }

        case 'auction:rtm_hike': {
          if (room.state.phase !== 'RTM_DECISION' || !room.state.pendingRtm) return;
          const pending = room.state.pendingRtm;
          if (pending.stage !== 'FINAL_HIKE') return;
          const team = room.state.teams.find((t) => t.sessionId === client.sessionId);
          if (!team || team.teamCode !== pending.winningTeam) {
            send(ws, { type: 'room:error', error: 'Only the highest bidder can submit the final hike.' });
            return;
          }
          if (msg.skipHike) {
            pushLotStep(room, 'RTM_MATCH', pending.rtmTeam, pending.amountLakhs, 'Skipped hike — RTM won');
            completeSale(room, pending.player, pending.rtmTeam, pending.amountLakhs, true);
            break;
          }
          const hikeAmount = Math.round(Number(msg.amountLakhs) || 0);
          if (hikeAmount <= pending.amountLakhs) {
            send(ws, {
              type: 'room:error',
              error: `Hike must be higher than ${formatCompactCurrency(pending.amountLakhs)}.`,
            });
            return;
          }
          const check = canTeamBid(room, team, pending.player, hikeAmount, true);
          if (!check.ok) {
            send(ws, { type: 'room:error', error: check.reason || 'Hike exceeds purse limits.' });
            return;
          }
          pending.amountLakhs = hikeAmount;
          pending.hikeApplied = true;
          pushLotStep(room, 'RTM_HIKE', pending.winningTeam, hikeAmount, 'Submitted final RTM hike');
          const rtmTeam = room.state.teams.find((t) => t.teamCode === pending.rtmTeam);
          if (!rtmTeam || !canTeamBid(room, rtmTeam, pending.player, hikeAmount, true).ok) {
            pushLog(room, {
              teamCode: pending.winningTeam,
              amountLakhs: hikeAmount,
              managerName: team.managerName,
              type: 'RTM',
              message: `${pending.winningTeam} hiked to ${formatCompactCurrency(hikeAmount)} — priced out ${pending.rtmTeam}'s RTM!`,
            });
            completeSale(room, pending.player, pending.winningTeam, hikeAmount, false);
            break;
          }
          pending.stage = 'FINAL_MATCH';
          pending.expiresAt = Date.now() + 10000;
          pending.remainingSec = 10;
          room.state.timerEndsAt = pending.expiresAt;
          room.state.timerRemainingSec = 10;
          room.rtmAiDecisionAt =
            rtmTeam.isAI && room.state.settings.includeAiPlayers ? Date.now() + 1800 : null;
          pushLog(room, {
            teamCode: pending.winningTeam,
            amountLakhs: hikeAmount,
            managerName: team.managerName,
            type: 'RTM',
            message: `RTM Step 3/3: ${pending.winningTeam} raised final bid to ${formatCompactCurrency(hikeAmount)}! ${pending.rtmTeam} to match or walk away.`,
          });
          broadcastState(room);
          break;
        }

        case 'auction:submit_nominations': {
          if (room.state.phase !== 'ROUND_BREAK') return;
          const team = room.state.teams.find((t) => t.sessionId === client.sessionId);
          if (!team) {
            send(ws, { type: 'room:error', error: 'Claim a franchise to submit nominations.' });
            return;
          }
          const ids = Array.isArray(msg.nominatedUnsoldIds)
            ? Array.from(
                new Set(
                  msg.nominatedUnsoldIds.filter((id) => room.state.unsoldIds.includes(id))
                )
              ).slice(0, MAX_ACCELERATED_NOMINATIONS_PER_TEAM)
            : [];
          room.state.acceleratedNominations = {
            ...(room.state.acceleratedNominations ?? {}),
            [team.teamCode]: ids,
          };
          broadcastState(room);
          break;
        }

        case 'auction:pause': {
          if (!isHost) return;
          if (room.state.phase === 'LIVE') {
            room.state.phase = 'PAUSED';
            room.state.timerEndsAt = null;
            broadcastState(room);
          }
          break;
        }

        case 'auction:resume': {
          if (!isHost) return;
          if (room.state.phase === 'PAUSED' && room.state.currentPlayer) {
            room.state.phase = 'LIVE';
            const secs = Math.max(5, room.state.timerRemainingSec || 8);
            room.state.timerEndsAt = Date.now() + secs * 1000;
            room.lastAiBidAt = Date.now();
            broadcastState(room);
          }
          break;
        }

        case 'auction:skip': {
          if (!isHost) return;
          if (room.state.phase === 'LIVE' || room.state.phase === 'PAUSED') {
            finalizeCurrentPlayer(room);
          }
          break;
        }

        case 'auction:open_accelerated': {
          if (!isHost) return;
          if (
            (room.state.phase === 'LIVE' || room.state.phase === 'PAUSED') &&
            room.state.settings.includeAccelerated &&
            !room.state.acceleratedStarted
          ) {
            const remainingIds = room.state.queueIds.slice(room.state.currentPlayerIndex);
            const mergedUnsold = Array.from(new Set([...room.state.unsoldIds, ...remainingIds]));
            if (mergedUnsold.length === 0) {
              send(ws, { type: 'room:error', error: 'No remaining players for Accelerated Round.' });
              return;
            }
            room.state.unsoldIds = mergedUnsold;
            room.state.currentPlayerIndex = room.state.queueIds.length;
            room.state.currentPlayer = null;
            room.state.currentBidderTeam = null;
            room.state.previousBidderTeam = null;
            room.state.timerEndsAt = null;
            room.state.timerRemainingSec = 0;
            startNextPlayer(room);
          }
          break;
        }

        case 'auction:start_accelerated': {
          if (!isHost) return;
          if (room.state.phase === 'ROUND_BREAK' && room.state.unsoldIds.length > 0) {
            room.state.acceleratedStarted = true;
            const nextPass = (room.state.acceleratedPass ?? 0) + 1;
            room.state.acceleratedPass = nextPass;
            room.state.roundNumber = nextPass + 1;
            const sheetIds = Object.values(room.state.acceleratedNominations ?? {}).flat();
            const hostIds = Array.isArray(msg.nominatedUnsoldIds) ? msg.nominatedUnsoldIds : [];
            const combined = Array.from(
              new Set([...hostIds, ...sheetIds].filter((id) => room.state.unsoldIds.includes(id)))
            );
            const finalQueue = combined.length > 0 ? combined : [...room.state.unsoldIds];
            const unpicked = room.state.unsoldIds.filter((id) => !finalQueue.includes(id));
            room.state.queueIds = finalQueue;
            room.state.unsoldIds = unpicked;
            room.state.currentPlayerIndex = 0;
            room.state.totalPoolSize = room.state.queueIds.length;
            pushLog(room, {
              teamCode: room.state.teams[0].teamCode,
              amountLakhs: 0,
              managerName: 'Auctioneer',
              type: 'SYSTEM',
              message: `Accelerated Pass ${nextPass} live · ${room.state.queueIds.length} nominated player${room.state.queueIds.length === 1 ? '' : 's'} returning`,
            });
            startNextPlayer(room);
          }
          break;
        }

        case 'auction:start_sealed_bid': {
          if (!isHost) {
            send(ws, { type: 'room:error', error: 'Only the host can drop an envelope lot.' });
            return;
          }
          const res = startSealedBid(room);
          if (!res.ok && res.error) {
            send(ws, { type: 'room:error', error: res.error });
          }
          break;
        }

        case 'auction:submit_sealed_bid': {
          if (room.state.phase !== 'SEALED_BID' || !room.state.sealedBid || room.state.sealedBid.revealed) {
            send(ws, { type: 'room:error', error: 'Sealed bid round is not accepting bids.' });
            return;
          }
          const sb = room.state.sealedBid;
          const team = room.state.teams.find((t) => t.sessionId === client.sessionId);
          if (!team) {
            send(ws, { type: 'room:error', error: 'Claim a franchise to place a secret bid.' });
            return;
          }
          if (sb.submittedTeams.includes(team.teamCode)) {
            send(ws, { type: 'room:error', error: 'You already sealed your bid for this player.' });
            return;
          }
          const rawAmt = Number(msg.amountLakhs);
          const amt = Number.isFinite(rawAmt) ? Math.max(0, Math.round(rawAmt)) : 0;
          if (amt < sb.player.basePriceLakhs) {
            send(ws, {
              type: 'room:error',
              error: `Minimum sealed bid is ${formatCompactCurrency(sb.player.basePriceLakhs)}.`,
            });
            return;
          }
          const check = canTeamBid(room, team, sb.player, amt, true);
          if (!check.ok) {
            send(ws, { type: 'room:error', error: check.reason || 'Bid exceeds purse limits.' });
            return;
          }
          sb.bids.push({
            teamCode: team.teamCode,
            managerName: team.managerName,
            amountLakhs: amt,
            submittedAt: Date.now(),
          });
          sb.submittedTeams.push(team.teamCode);
          broadcastState(room);
          break;
        }

        case 'auction:close_trade_window': {
          if (!isHost) return;
          if (room.state.phase === 'TRADE_WINDOW') {
            finalizeRoomCompleted(room);
          }
          break;
        }

        case 'auction:set_vibe': {
          if (!isHost) return;
          const mode: AuctioneerMode =
            msg.auctioneerMode === 'BLITZ' || msg.auctioneerMode === 'DRAMA'
              ? msg.auctioneerMode
              : 'CLASSIC';
          room.state.settings.auctioneerMode = mode;
          pushLog(room, {
            teamCode: room.state.teams[0].teamCode,
            amountLakhs: 0,
            managerName: 'Auctioneer',
            type: 'SYSTEM',
            message: `Auctioneer vibe switched to ${mode === 'BLITZ' ? 'Blitz' : mode === 'DRAMA' ? 'Drama' : 'Classic'}.`,
          });
          broadcastState(room);
          break;
        }

        case 'auction:end': {
          if (!isHost) return;
          if (room.state.phase !== 'TRADE_WINDOW' && room.state.soldHistory.length >= 2) {
            enterTradeWindow(room);
          } else {
            finalizeRoomCompleted(room);
          }
          break;
        }

        case 'trade:propose': {
          const fromTeam = room.state.teams.find((t) => t.sessionId === client.sessionId);
          const toTeam = room.state.teams.find((t) => t.teamCode === msg.toTeam);
          if (!fromTeam || !toTeam || fromTeam.teamCode === toTeam.teamCode) {
            send(ws, { type: 'room:error', error: 'Invalid trade target.' });
            return;
          }
          if (!msg.offerPlayerId) {
            send(ws, { type: 'room:error', error: 'Select a player to offer.' });
            return;
          }
          const offerP = fromTeam.players.find((p) => p.playerId === msg.offerPlayerId) ?? null;
          if (!offerP) {
            send(ws, { type: 'room:error', error: 'Player not found in your squad.' });
            return;
          }
          const reqP = msg.requestPlayerId
            ? toTeam.players.find((p) => p.playerId === msg.requestPlayerId) ?? null
            : null;
          if (msg.requestPlayerId && !reqP) {
            send(ws, { type: 'room:error', error: 'Requested player not found in target squad.' });
            return;
          }
          const rawCash = Number(msg.cashFromSenderLakhs);
          const cash = Number.isFinite(rawCash) ? Math.round(rawCash) : 0;

          const evaluation = validateAndEvaluateTrade(
            fromTeam,
            toTeam,
            offerP,
            reqP,
            cash,
            room.state.trades
          );
          if (!evaluation.valid) {
            send(ws, {
              type: 'room:error',
              error: evaluation.errors[0] || 'Invalid trade proposal.',
            });
            return;
          }

          const trade: TradeProposal = {
            id: randomUUID().slice(0, 8),
            fromTeam: fromTeam.teamCode,
            toTeam: toTeam.teamCode,
            offerPlayerId: offerP.playerId,
            requestPlayerId: reqP?.playerId ?? null,
            cashFromSenderLakhs: cash,
            status: 'PENDING',
            createdAt: Date.now(),
            evaluationNote: evaluation.reasons[0] ?? 'Balanced offer',
            fairnessScore: evaluation.fairnessScore,
            fairValueDiffLakhs: evaluation.fairValueDiffLakhs,
          };

          if (toTeam.isAI) {
            if (!room.state.settings.includeAiPlayers) {
              send(ws, {
                type: 'room:error',
                error: `${toTeam.teamCode} has no manager in this humans-only room.`,
              });
              return;
            }
            if (evaluation.aiWillAccept) {
              const exec = executeTrade(room, trade);
              if (exec.ok) {
                room.state.trades = [trade, ...room.state.trades].slice(0, 20);
                broadcastState(room);
                const notice: TradeNotice = {
                  id: randomUUID(),
                  kind: 'ACCEPTED',
                  tradeId: trade.id,
                  fromTeam: fromTeam.teamCode,
                  toTeam: toTeam.teamCode,
                  targetTeamCode: fromTeam.teamCode,
                  offerPlayerId: offerP.playerId,
                  offerPlayerName: offerP.name,
                  requestPlayerId: reqP?.playerId ?? null,
                  requestPlayerName: reqP?.name ?? null,
                  cashFromSenderLakhs: cash,
                  note: trade.evaluationNote,
                  createdAt: Date.now(),
                };
                send(ws, { type: 'room:trade_notice', tradeNotice: notice });
              } else {
                send(ws, { type: 'room:error', error: exec.error || 'Trade could not be executed.' });
              }
            } else {
              trade.status = 'REJECTED';
              trade.evaluationNote =
                evaluation.reasons[0] || `${toTeam.teamCode} wants closer fair value`;
              room.state.trades = [trade, ...room.state.trades].slice(0, 20);
              send(ws, {
                type: 'room:error',
                error: `${toTeam.teamCode} declined: ${trade.evaluationNote}`,
              });
              broadcastState(room);
            }
          } else {
            room.state.trades = [trade, ...room.state.trades].slice(0, 20);
            broadcastState(room);
            const incomingNotice: TradeNotice = {
              id: randomUUID(),
              kind: 'INCOMING',
              tradeId: trade.id,
              fromTeam: fromTeam.teamCode,
              toTeam: toTeam.teamCode,
              targetTeamCode: toTeam.teamCode,
              offerPlayerId: offerP.playerId,
              offerPlayerName: offerP.name,
              requestPlayerId: reqP?.playerId ?? null,
              requestPlayerName: reqP?.name ?? null,
              cashFromSenderLakhs: cash,
              note: trade.evaluationNote,
              createdAt: trade.createdAt,
            };
            sendToTeamSession(room, toTeam.teamCode, {
              type: 'room:trade_notice',
              tradeNotice: incomingNotice,
            });
          }
          break;
        }

        case 'trade:respond': {
          const trade = room.state.trades.find((t) => t.id === msg.tradeId && t.status === 'PENDING');
          const myTeam = room.state.teams.find((t) => t.sessionId === client.sessionId);
          if (!trade || !myTeam || myTeam.teamCode !== trade.toTeam) return;
          const offerPName = getRoomPlayer(room, trade.offerPlayerId)?.name ?? trade.offerPlayerId;
          const reqPName = trade.requestPlayerId
            ? (getRoomPlayer(room, trade.requestPlayerId)?.name ?? trade.requestPlayerId)
            : null;
          let accepted = false;
          if (msg.accept) {
            const exec = executeTrade(room, trade);
            if (!exec.ok) {
              trade.status = 'REJECTED';
              trade.evaluationNote = exec.error || 'Trade no longer valid';
              send(ws, { type: 'room:error', error: trade.evaluationNote });
            } else {
              accepted = true;
            }
          } else {
            trade.status = 'REJECTED';
          }
          broadcastState(room);
          sendToTeamSession(room, trade.fromTeam, {
            type: 'room:trade_notice',
            tradeNotice: {
              id: randomUUID(),
              kind: accepted ? 'ACCEPTED' : 'REJECTED',
              tradeId: trade.id,
              fromTeam: trade.fromTeam,
              toTeam: trade.toTeam,
              targetTeamCode: trade.fromTeam,
              offerPlayerId: trade.offerPlayerId,
              offerPlayerName: offerPName,
              requestPlayerId: trade.requestPlayerId,
              requestPlayerName: reqPName,
              cashFromSenderLakhs: trade.cashFromSenderLakhs,
              note: trade.evaluationNote,
              createdAt: Date.now(),
            },
          });
          break;
        }

        case 'chat:send': {
          const text = (msg.text || '').trim().slice(0, 220);
          if (!text) return;
          const team = room.state.teams.find((t) => t.sessionId === client.sessionId);
          if (msg.channel === 'TRADE' && msg.targetTeamCode && team) {
            const partnerExists = room.state.teams.some(
              (t) => t.teamCode === msg.targetTeamCode && t.teamCode !== team.teamCode
            );
            if (!partnerExists) return;
            const tradeMsg: ChatMessage = {
              id: randomUUID(),
              senderName: client.displayName,
              teamCode: team.teamCode,
              targetTeamCode: msg.targetTeamCode,
              channel: 'TRADE',
              text,
              timestamp: Date.now(),
            };
            room.state.tradeChat = [...(room.state.tradeChat ?? []), tradeMsg].slice(-120);
            broadcast(room, { type: 'room:chat', chatMessage: tradeMsg });
            break;
          }

          if (room.state.chatMuted && !isHost) {
            send(ws, { type: 'room:error', error: 'Room chat is muted by the host.' });
            return;
          }

          const chatMessage: ChatMessage = {
            id: randomUUID(),
            senderName: client.displayName,
            teamCode: team ? team.teamCode : null,
            channel: 'ROOM',
            text,
            timestamp: Date.now(),
          };
          room.state.chat = [...room.state.chat, chatMessage].slice(-80);
          broadcast(room, { type: 'room:chat', chatMessage });
          break;
        }

        case 'chat:delete': {
          if (!isHost) {
            send(ws, { type: 'room:error', error: 'Only the host can delete chat messages.' });
            return;
          }
          const messageId = String(msg.messageId || '').trim();
          if (!messageId) return;
          if (msg.channel === 'TRADE') {
            room.state.tradeChat = (room.state.tradeChat ?? []).filter((m) => m.id !== messageId);
          } else {
            room.state.chat = room.state.chat.filter((m) => m.id !== messageId);
          }
          broadcastState(room);
          break;
        }

        case 'reaction:send': {
          const team = room.state.teams.find((t) => t.sessionId === client.sessionId);
          const reaction: AuctionReaction = {
            id: randomUUID(),
            emoji: String(msg.emoji || '🔥').slice(0, 4),
            label: String(msg.label || 'Hype').slice(0, 14),
            senderName: client.displayName,
            teamCode: team ? team.teamCode : null,
            createdAt: Date.now(),
          };
          broadcast(room, { type: 'room:reaction', reaction });
          break;
        }

        case 'soundboard:send': {
          const validIds = new Set<SoundboardId>(SOUNDBOARD_ITEMS.map((i) => i.id));
          if (!msg.soundId || !validIds.has(msg.soundId)) return;
          const sid = client.sessionId || 'anon';
          const now = Date.now();
          const prev = room.lastSoundboardAt.get(sid) ?? 0;
          if (now - prev < 5000) {
            const waitSec = Math.ceil((5000 - (now - prev)) / 1000);
            send(ws, {
              type: 'room:error',
              error: `Soundboard cooling down (${waitSec}s left).`,
            });
            return;
          }
          room.lastSoundboardAt.set(sid, now);
          const item = SOUNDBOARD_ITEMS.find((i) => i.id === msg.soundId)!;
          const team = room.state.teams.find((t) => t.sessionId === client.sessionId);
          const soundboard: SoundboardEvent = {
            id: randomUUID(),
            soundId: item.id,
            label: item.label,
            senderName: client.displayName,
            teamCode: team ? team.teamCode : null,
            createdAt: now,
          };
          broadcast(room, { type: 'room:soundboard', soundboard });
          break;
        }

        case 'bluff:send': {
          const validBluffs = new Set<BluffCalloutId>(BLUFF_CALLOUTS.map((b) => b.id));
          if (!msg.bluffId || !validBluffs.has(msg.bluffId)) return;
          if (room.state.phase !== 'LIVE' || !room.state.currentBidderTeam) return;
          const sid = client.sessionId || 'anon';
          const now = Date.now();
          const prev = room.lastBluffAt.get(sid) ?? 0;
          if (now - prev < 6000) {
            const waitSec = Math.ceil((6000 - (now - prev)) / 1000);
            send(ws, {
              type: 'room:error',
              error: `Callout cooling down (${waitSec}s left).`,
            });
            return;
          }
          const senderTeam = room.state.teams.find((t) => t.sessionId === client.sessionId);
          if (senderTeam && senderTeam.teamCode === room.state.currentBidderTeam) return;
          room.lastBluffAt.set(sid, now);
          const item = BLUFF_CALLOUTS.find((b) => b.id === msg.bluffId)!;
          const bluffEvent: BluffEvent = {
            id: randomUUID(),
            bluffId: item.id,
            text: item.label,
            senderName: client.displayName,
            teamCode: senderTeam ? senderTeam.teamCode : null,
            targetTeamCode: room.state.currentBidderTeam,
            createdAt: now,
          };
          broadcast(room, { type: 'room:bluff', bluffEvent });
          break;
        }

        case 'sale_vote:send': {
          const saleKey = typeof msg.saleKey === 'string' ? msg.saleKey.slice(0, 120) : '';
          if (!saleKey || (msg.vote !== 'STEAL' && msg.vote !== 'OVERPAY')) return;
          const sid = client.sessionId || 'anon';
          let voteMap = room.saleVotes.get(saleKey);
          if (!voteMap) {
            voteMap = new Map<string, SaleVoteChoice>();
            room.saleVotes.set(saleKey, voteMap);
          }
          voteMap.set(sid, msg.vote);
          let stealCount = 0;
          let overpayCount = 0;
          for (const choice of voteMap.values()) {
            if (choice === 'STEAL') stealCount += 1;
            else overpayCount += 1;
          }
          const saleVoteSummary: SaleVoteSummary = {
            saleKey,
            stealCount,
            overpayCount,
          };
          broadcast(room, { type: 'room:sale_vote', saleVoteSummary });
          break;
        }
      }
    });

    ws.on('close', detachAll);
    ws.on('error', detachAll);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8's client.mjs unconditionally calls transport.connect() on port 24678
    // in middleware mode even when hmr/ws are false; strip only that call so CSS
    // helpers and exports stay intact without opening a failing HMR WebSocket.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return;'
          );
        res.setHeader('Content-Type', 'application/javascript');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(
      [
        '/src/assets',
        '/assets/aistudio',
        '/pwa-192x192.png',
        '/pwa-512x512.png',
        '/pwa-maskable-512x512.png',
        '/apple-touch-icon.png',
        '/icon.svg',
        '/icon-maskable.svg',
        '/favicon.ico',
      ],
      (req, res, next) => {
        if (req.method === 'GET' || req.method === 'HEAD') {
          res.setHeader('Cache-Control', 'public, max-age=3600');
        }
        next();
      }
    );
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`BidCamp server listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
