import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { randomUUID } from 'crypto';
import {
  AuctionFormat,
  AuctionReaction,
  AuctionSettings,
  BidLogEntry,
  BidWarState,
  BoughtPlayer,
  ChatMessage,
  ClientToServerMessage,
  CustomPlayerInput,
  DuelQuestion,
  DuelRoomState,
  Player,
  PublicRoomSummary,
  RoomState,
  ServerToClientMessage,
  TeamCode,
  TeamSlotState,
  TradeProposal,
  formatCompactCurrency,
  getNextBidLakhs,
} from './src/shared/types.ts';
import { DEFAULT_TEAM_ORDER, FRANCHISE_MAP } from './src/data/teams.ts';
import { PLAYER_PHOTO_URLS } from './src/data/playerPhotoMap.ts';
import {
  FRANCHISE_RETENTIONS,
  IPL_PLAYERS,
  PLAYER_MAP,
  buildAuctionQueue,
} from './src/data/players.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

function getDefaultPurseForFormat(format: AuctionFormat): number {
  if (format === 'MEGA') return 12000;
  if (format === 'MINI') return 5500;
  if (format === 'LEGENDS') return 12000;
  if (format === 'WPL') return 8500;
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
        ? { minSquad: 6, maxSquad: 14, maxOverseas: 6 }
        : format === 'WPL'
          ? { minSquad: 6, maxSquad: 12, maxOverseas: 5 }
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

function applyRetentionsToRoom(room: InternalRoom, enabled: boolean): void {
  const { state } = room;
  if (state.phase !== 'LOBBY') return;

  const basePurse = state.settings.initialPurseLakhs;
  state.settings.enableRetentions = enabled;
  const retainedIds = new Set<string>();

  for (const team of state.teams) {
    team.players = [];
    team.purseLakhs = basePurse;
    team.rtmRemaining = state.settings.enableRtm
      ? state.settings.format === 'EXPRESS'
        ? 1
        : 2
      : 0;

    if (enabled && state.settings.format !== 'WPL' && state.settings.format !== 'LEGENDS') {
      const list = FRANCHISE_RETENTIONS[team.teamCode] ?? [];
      for (const ret of list) {
        const p = PLAYER_MAP[ret.playerId];
        if (!p || team.purseLakhs < ret.priceLakhs) continue;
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
  }

  const baseQueue = buildAuctionQueue(state.settings.format, retainedIds);
  const customIds = state.customPlayers.map((c) => c.id);
  state.queueIds = [...customIds, ...baseQueue];
  state.totalPoolSize = state.queueIds.length;
  state.currentPlayerIndex = 0;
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
  customPlayers?: CustomPlayerInput[];
}): InternalRoom {
  const roomId = generateCode(rooms);
  const teamCount = Math.max(4, Math.min(10, Math.round(params.teamCount / 2) * 2));
  const selectedCodes = DEFAULT_TEAM_ORDER.slice(0, teamCount);
  const purse = params.initialPurseLakhs || getDefaultPurseForFormat(params.format);
  const enforceMin18Rule =
    typeof params.enforceMin18Rule === 'boolean'
      ? params.enforceMin18Rule
      : params.format === 'MEGA';
  const limits = getDefaultSquadLimits(params.format, enforceMin18Rule);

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
    enableRtm: params.enableRtm !== false,
    includeAiPlayers: params.isPublic ? true : params.includeAiPlayers !== false,
    enforceMin18Rule,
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
    rtmRemaining: settings.enableRtm ? (params.format === 'EXPRESS' ? 1 : 2) : 0,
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
        basePriceLakhs: Math.max(20, Math.min(500, Number(cp.basePriceLakhs) || 50)),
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
    createdAt: Date.now(),
    updatedAt: Date.now(),
    roundNumber: 1,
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
  };

  applyRetentionsToRoom(room, settings.enableRetentions);
  rooms.set(roomId, room);
  return room;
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

function broadcastState(room: InternalRoom): void {
  room.state.updatedAt = Date.now();
  broadcast(room, { type: 'room:state', state: room.state });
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
  let fair = 0;

  if (player.rating >= 96) fair = 1850 + Math.random() * 750;
  else if (player.rating >= 93) fair = 1250 + Math.random() * 700;
  else if (player.rating >= 90) fair = 780 + Math.random() * 580;
  else if (player.rating >= 87) fair = 420 + Math.random() * 440;
  else if (player.rating >= 84) fair = 220 + Math.random() * 280;
  else if (player.rating >= 80) fair = 95 + Math.random() * 150;
  else fair = 40 + Math.random() * 80;

  fair *= purseScale;

  if (player.franchises.includes(team.teamCode)) {
    fair *= 1.18 + Math.random() * 0.14;
  }

  const roleCount = team.players.filter((p) => p.role === player.role).length;
  const overseasCount = team.players.filter((p) => p.overseas).length;

  if (player.role === 'WK' && roleCount === 0) fair *= 1.28;
  else if (player.role === 'WK' && roleCount >= 2) fair *= 0.55;
  else if (player.role === 'BAT' && roleCount < 2) fair *= 1.15;
  else if (player.role === 'BAT' && roleCount >= 5) fair *= 0.55;
  else if (player.role === 'AR' && roleCount < 2) fair *= 1.2;
  else if (player.role === 'AR' && roleCount >= 4) fair *= 0.6;
  else if (player.role === 'BOWL' && roleCount < 3) fair *= 1.18;
  else if (player.role === 'BOWL' && roleCount >= 6) fair *= 0.55;

  if (player.overseas && overseasCount >= team.maxOverseas - 1) {
    fair *= 0.72;
  }

  const remainingSlots = Math.max(0, team.minSquad - team.players.length - 1);
  const reserve = remainingSlots * Math.max(30, Math.round(55 * purseScale));
  const maxSafe = Math.max(0, team.purseLakhs - reserve);

  if (Math.random() < 0.09 && player.setId !== 'MARQUEE') {
    fair *= 0.55;
  }

  return Math.max(0, Math.min(maxSafe, Math.round(fair / 10) * 10));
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
  const minReserve = slotsLeftAfterThis * 30;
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

function startNextPlayer(room: InternalRoom): void {
  const { state } = room;
  state.pendingRtm = null;
  state.bidWar = null;
  room.recentBidders = [];
  room.rtmAiDecisionAt = null;

  if (state.currentPlayerIndex >= state.queueIds.length) {
    if (
      state.settings.includeAccelerated &&
      !state.acceleratedStarted &&
      state.unsoldIds.length > 0
    ) {
      state.phase = 'ROUND_BREAK';
      state.currentPlayer = null;
      state.timerEndsAt = null;
      state.timerRemainingSec = 0;
      room.phaseTransitionAt = null;
      pushLog(room, {
        teamCode: state.teams[0].teamCode,
        amountLakhs: 0,
        managerName: 'Auctioneer',
        type: 'SYSTEM',
        message: `Main pool complete · ${state.unsoldIds.length} unsold player${state.unsoldIds.length > 1 ? 's' : ''} ready for nomination`,
      });
      broadcastState(room);
      return;
    }

    state.phase = 'COMPLETED';
    state.currentPlayer = null;
    state.timerEndsAt = null;
    state.timerRemainingSec = 0;
    room.phaseTransitionAt = null;
    pushLog(room, {
      teamCode: state.teams[0].teamCode,
      amountLakhs: 0,
      managerName: 'Auctioneer',
      type: 'SYSTEM',
      message: 'Auction complete! Squad builder and Season Simulator are now unlocked.',
    });
    broadcastState(room);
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
    state.currentPlayer.basePriceLakhs
  );

  const amount =
    customAmountLakhs && customAmountLakhs >= minNext
      ? Math.round(customAmountLakhs / 10) * 10
      : minNext;

  const check = canTeamBid(room, team, state.currentPlayer, amount);
  if (!check.ok) return { ok: false, error: check.reason };

  state.previousBidderTeam = state.currentBidderTeam;
  state.currentBidderTeam = teamCode;
  state.currentBidLakhs = amount;

  room.recentBidders.push(teamCode);
  state.bidWar = detectBidWar(room.recentBidders);

  const resetSecs = Math.max(
    6,
    Math.min(
      state.settings.timerSeconds,
      hasBid ? Math.max(8, state.settings.timerSeconds - 2) : state.settings.timerSeconds
    )
  );
  state.timerEndsAt = Date.now() + resetSecs * 1000;
  state.timerRemainingSec = resetSecs;
  room.lastAiBidAt = Date.now();
  room.aiNextDelayMs = getAiDelay(state.settings.aiSpeed);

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

  winningTeam.purseLakhs = Math.max(0, winningTeam.purseLakhs - price);
  if (viaRtm) {
    winningTeam.rtmRemaining = Math.max(0, winningTeam.rtmRemaining - 1);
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
  };
  winningTeam.players.push(bought);
  state.soldHistory = [bought, ...state.soldHistory];
  state.lastSale = {
    player,
    teamCode: winningTeam.teamCode,
    amountLakhs: price,
    status: 'SOLD',
    viaRtm,
  };
  state.pendingRtm = null;
  state.phase = 'SOLD';
  pushLog(room, {
    teamCode: winningTeam.teamCode,
    amountLakhs: price,
    managerName: winningTeam.managerName,
    type: viaRtm ? 'RTM' : 'SOLD',
    message: viaRtm
      ? `${player.name} retained by ${FRANCHISE_MAP[winningTeam.teamCode].name} via RTM`
      : `${player.name} SOLD to ${FRANCHISE_MAP[winningTeam.teamCode].name}`,
  });

  state.timerEndsAt = null;
  state.timerRemainingSec = 0;
  state.currentPlayerIndex++;
  const pauseMs =
    state.settings.aiSpeed === 'FAST'
      ? 1600
      : state.settings.aiSpeed === 'DRAMATIC'
        ? 3000
        : 2200;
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

    // Check RTM eligibility ONLY for the player's most recent (previous) franchise
    if (state.settings.enableRtm && !state.acceleratedStarted) {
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
          message: `RTM card available for previous franchise ${rtmTeam.teamCode} on ${player.name}`,
        });
        broadcastState(room);
        return;
      }
    }

    completeSale(room, player, winnerCode, price, false);
    return;
  }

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
      ? 1400
      : state.settings.aiSpeed === 'DRAMATIC'
        ? 2600
        : 1900;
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
        const rtmTeam = state.teams.find((t) => t.teamCode === pending.rtmTeam);
        const vals = getOrBuildPlayerValuations(room, pending.player);
        const val = vals.get(pending.rtmTeam) ?? 0;
        const shouldUse =
          rtmTeam &&
          pending.player.rating >= 88 &&
          pending.amountLakhs <= val * 1.15 &&
          canTeamBid(room, rtmTeam, pending.player, pending.amountLakhs, true).ok;
        completeSale(
          room,
          pending.player,
          shouldUse ? pending.rtmTeam : pending.winningTeam,
          pending.amountLakhs,
          Boolean(shouldUse)
        );
        continue;
      }

      if (remMs <= 0) {
        const pending = state.pendingRtm;
        completeSale(room, pending.player, pending.winningTeam, pending.amountLakhs, false);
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
      const nextBid = getNextBidLakhs(state.currentBidLakhs, hasBid, player.basePriceLakhs);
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
      teamCount: state.settings.teamCount,
      currentSet: state.currentPlayer
        ? state.acceleratedStarted
          ? 'ACCELERATED'
          : state.currentPlayer.setId
        : null,
      soldCount: state.soldHistory.length,
      totalPoolSize: state.totalPoolSize,
      createdAt: state.createdAt,
    });
  }
  return list.sort((a, b) => b.createdAt - a.createdAt).slice(0, 20);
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

function executeTrade(room: InternalRoom, trade: TradeProposal): boolean {
  const from = room.state.teams.find((t) => t.teamCode === trade.fromTeam);
  const to = room.state.teams.find((t) => t.teamCode === trade.toTeam);
  if (!from || !to) return false;

  const offerIdx = from.players.findIndex((p) => p.playerId === trade.offerPlayerId);
  if (offerIdx === -1) return false;
  const offerPlayer = from.players[offerIdx];

  let reqPlayer: BoughtPlayer | null = null;
  let reqIdx = -1;
  if (trade.requestPlayerId) {
    reqIdx = to.players.findIndex((p) => p.playerId === trade.requestPlayerId);
    if (reqIdx === -1) return false;
    reqPlayer = to.players[reqIdx];
  }

  // Cash check
  if (from.purseLakhs - trade.cashFromSenderLakhs < 0) return false;
  if (to.purseLakhs + trade.cashFromSenderLakhs < 0) return false;

  from.purseLakhs -= trade.cashFromSenderLakhs;
  to.purseLakhs += trade.cashFromSenderLakhs;

  from.players.splice(offerIdx, 1);
  if (reqPlayer && reqIdx !== -1) {
    to.players.splice(reqIdx, 1);
    from.players.push({ ...reqPlayer, teamCode: from.teamCode });
  }
  to.players.push({ ...offerPlayer, teamCode: to.teamCode });

  trade.status = 'ACCEPTED';
  pushLog(room, {
    teamCode: from.teamCode,
    amountLakhs: Math.abs(trade.cashFromSenderLakhs),
    managerName: 'Trade Desk',
    type: 'TRADE',
    message: reqPlayer
      ? `${from.teamCode} traded ${offerPlayer.name} for ${to.teamCode}'s ${reqPlayer.name}`
      : `${from.teamCode} transferred ${offerPlayer.name} to ${to.teamCode} for ${formatCompactCurrency(Math.abs(trade.cashFromSenderLakhs))}`,
  });
  return true;
}

async function bootstrap() {
  const app = express();
  app.use(express.json());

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

  app.post('/api/rooms', (req, res) => {
    const body = req.body ?? {};
    const validFormats: AuctionFormat[] = ['MEGA', 'MINI', 'EXPRESS', 'LEGENDS', 'WPL'];
    const format: AuctionFormat = validFormats.includes(body.format) ? body.format : 'MEGA';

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
        typeof body.initialPurseLakhs === 'number' && body.initialPurseLakhs >= 2000
          ? Math.min(20000, Math.round(body.initialPurseLakhs))
          : undefined,
      enableRetentions: Boolean(body.enableRetentions),
      enableRtm: body.enableRtm !== false,
      includeAiPlayers: body.includeAiPlayers !== false,
      enforceMin18Rule:
        typeof body.enforceMin18Rule === 'boolean'
          ? body.enforceMin18Rule
          : format === 'MEGA',
      customPlayers: Array.isArray(body.customPlayers) ? body.customPlayers : undefined,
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
      startNextPlayer(room);
    }

    res.status(201).json({ roomId: room.state.roomId, state: room.state });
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
    res.json({ state: room.state });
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
            const team = room.state.teams.find((t) => t.sessionId === client.sessionId);
            if (team) {
              team.connected = false;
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
          const p = duel.state.players.find((pl) => pl.sessionId === client.sessionId);
          if (p) {
            p.connected = false;
            broadcastDuel(duel);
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
        room.clients.add(client);

        if (room.state.hostSessionId === 'system-seed-host') {
          room.state.hostSessionId = client.sessionId;
        }

        const existingTeam = room.state.teams.find((t) => t.sessionId === client.sessionId);
        if (existingTeam) {
          existingTeam.connected = true;
          existingTeam.managerName = client.displayName;
        }

        send(ws, { type: 'room:state', state: room.state });
        broadcastState(room);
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

      const isHost = client.sessionId === room.state.hostSessionId;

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
          for (const t of room.state.teams) {
            if (t.sessionId === client.sessionId && t.teamCode !== target.teamCode) {
              t.isAI = true;
              t.sessionId = null;
              t.connected = false;
              t.managerName = AI_MANAGER_NAMES[t.teamCode];
            }
          }
          target.isAI = false;
          target.sessionId = client.sessionId;
          target.connected = true;
          target.managerName = client.displayName;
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
            broadcastState(room);
          }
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
            basePriceLakhs: Math.max(20, Math.min(500, Number(cp.basePriceLakhs) || 50)),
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
          const team = room.state.teams.find((t) => t.sessionId === client.sessionId);
          if (!team || team.teamCode !== pending.rtmTeam) {
            send(ws, { type: 'room:error', error: 'Only the RTM franchise can decide.' });
            return;
          }
          const useIt = Boolean(msg.useRtm);
          completeSale(
            room,
            pending.player,
            useIt ? pending.rtmTeam : pending.winningTeam,
            pending.amountLakhs,
            useIt
          );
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

        case 'auction:start_accelerated': {
          if (!isHost) return;
          if (room.state.phase === 'ROUND_BREAK' && room.state.unsoldIds.length > 0) {
            room.state.acceleratedStarted = true;
            room.state.roundNumber = 2;
            const nominated =
              Array.isArray(msg.nominatedUnsoldIds) && msg.nominatedUnsoldIds.length > 0
                ? msg.nominatedUnsoldIds.filter((id) => room.state.unsoldIds.includes(id))
                : [...room.state.unsoldIds];
            const rest = room.state.unsoldIds.filter((id) => !nominated.includes(id));
            room.state.queueIds = [...nominated, ...rest];
            room.state.unsoldIds = [];
            room.state.currentPlayerIndex = 0;
            room.state.totalPoolSize = room.state.queueIds.length;
            pushLog(room, {
              teamCode: room.state.teams[0].teamCode,
              amountLakhs: 0,
              managerName: 'Auctioneer',
              type: 'SYSTEM',
              message: `Accelerated Round live · ${room.state.queueIds.length} nominated players returning`,
            });
            startNextPlayer(room);
          }
          break;
        }

        case 'auction:end': {
          if (!isHost) return;
          room.state.phase = 'COMPLETED';
          room.state.currentPlayer = null;
          room.state.pendingRtm = null;
          room.state.timerEndsAt = null;
          room.state.timerRemainingSec = 0;
          broadcastState(room);
          break;
        }

        case 'trade:propose': {
          const fromTeam = room.state.teams.find((t) => t.sessionId === client.sessionId);
          const toTeam = room.state.teams.find((t) => t.teamCode === msg.toTeam);
          if (!fromTeam || !toTeam || fromTeam.teamCode === toTeam.teamCode) {
            send(ws, { type: 'room:error', error: 'Invalid trade target.' });
            return;
          }
          if (!msg.offerPlayerId) return;
          const offerP = fromTeam.players.find((p) => p.playerId === msg.offerPlayerId);
          if (!offerP) {
            send(ws, { type: 'room:error', error: 'Player not found in your squad.' });
            return;
          }
          const reqP = msg.requestPlayerId
            ? toTeam.players.find((p) => p.playerId === msg.requestPlayerId) ?? null
            : null;
          const rawCash = Number(msg.cashFromSenderLakhs);
          const cash = Number.isFinite(rawCash) ? Math.round(rawCash) : 0;

          const trade: TradeProposal = {
            id: randomUUID().slice(0, 8),
            fromTeam: fromTeam.teamCode,
            toTeam: toTeam.teamCode,
            offerPlayerId: offerP.playerId,
            requestPlayerId: reqP?.playerId ?? null,
            cashFromSenderLakhs: cash,
            status: 'PENDING',
            createdAt: Date.now(),
          };

          // Smart AI trade evaluation
          if (toTeam.isAI) {
            if (!room.state.settings.includeAiPlayers) {
              send(ws, {
                type: 'room:error',
                error: `${toTeam.teamCode} has no manager in this humans-only room.`,
              });
              return;
            }
            const gainScore = offerP.rating * 120 + cash;
            const giveScore = reqP ? reqP.rating * 120 : offerP.priceLakhs * 0.9;
            if (gainScore >= giveScore * 0.92 && executeTrade(room, trade)) {
              room.state.trades = [trade, ...room.state.trades].slice(0, 20);
              broadcastState(room);
            } else {
              trade.status = 'REJECTED';
              room.state.trades = [trade, ...room.state.trades].slice(0, 20);
              send(ws, {
                type: 'room:error',
                error: `${toTeam.teamCode} rejected your trade offer.`,
              });
              broadcastState(room);
            }
          } else {
            room.state.trades = [trade, ...room.state.trades].slice(0, 20);
            broadcastState(room);
          }
          break;
        }

        case 'trade:respond': {
          const trade = room.state.trades.find((t) => t.id === msg.tradeId && t.status === 'PENDING');
          const myTeam = room.state.teams.find((t) => t.sessionId === client.sessionId);
          if (!trade || !myTeam || myTeam.teamCode !== trade.toTeam) return;
          if (msg.accept) {
            executeTrade(room, trade);
          } else {
            trade.status = 'REJECTED';
          }
          broadcastState(room);
          break;
        }

        case 'chat:send': {
          const text = (msg.text || '').trim().slice(0, 220);
          if (!text) return;
          const team = room.state.teams.find((t) => t.sessionId === client.sessionId);
          const chatMessage: ChatMessage = {
            id: randomUUID(),
            senderName: client.displayName,
            teamCode: team ? team.teamCode : null,
            text,
            timestamp: Date.now(),
          };
          room.state.chat = [...room.state.chat, chatMessage].slice(-80);
          broadcast(room, { type: 'room:chat', chatMessage });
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
      }
    });

    ws.on('close', detachAll);
    ws.on('error', detachAll);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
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
