export type PlayerRole = 'BAT' | 'BOWL' | 'AR' | 'WK';

export type AuctionSetId =
  | 'MARQUEE'
  | 'BATTERS'
  | 'ALL_ROUNDERS'
  | 'WICKETKEEPERS'
  | 'FAST_BOWLERS'
  | 'SPINNERS'
  | 'UNCAPPED'
  | 'ACCELERATED';

export type AuctionFormat = 'MEGA' | 'MINI' | 'EXPRESS' | 'LEGENDS' | 'WPL';

/** Teams with fewer than this many players at the end of the auction are disqualified. */
export const MIN_SQUAD_FOR_QUALIFICATION = 18;

export type RoomPhase =
  | 'LOBBY'
  | 'RETENTION_ROOM'
  | 'LIVE'
  | 'RTM_DECISION'
  | 'SEALED_BID'
  | 'SOLD'
  | 'UNSOLD'
  | 'PAUSED'
  | 'ROUND_BREAK'
  | 'TRADE_WINDOW'
  | 'COMPLETED';

export type SoundboardId = 'STEAL' | 'WAR_HORN' | 'BIG_MONEY' | 'OUT_OF_PURSE';

export interface SoundboardEvent {
  id: string;
  soundId: SoundboardId;
  label: string;
  senderName: string;
  teamCode: TeamCode | null;
  createdAt: number;
}

export const SOUNDBOARD_ITEMS: { id: SoundboardId; label: string; shortLabel: string }[] = [
  { id: 'STEAL', label: 'Steal Alert', shortLabel: 'Steal' },
  { id: 'WAR_HORN', label: 'War Horn', shortLabel: 'Horn' },
  { id: 'BIG_MONEY', label: 'Big Money', shortLabel: 'Big ₹' },
  { id: 'OUT_OF_PURSE', label: 'Out of Purse!', shortLabel: 'Broke!' },
];

export const MAX_RETENTION_PICKS = 4;

export function getRetentionSlabLakhs(pickIndex: number, capped: boolean): number {
  if (!capped) return 400; // ₹4 Cr uncapped slab
  const slabs = [1800, 1400, 1100, 1800];
  return slabs[Math.min(slabs.length - 1, Math.max(0, pickIndex))];
}

export function getRtmCardsForRetentions(
  retainedCount: number,
  enableRtm: boolean,
  format: AuctionFormat
): number {
  if (!enableRtm) return 0;
  const maxTotal = format === 'EXPRESS' ? 3 : 4;
  return Math.max(0, maxTotal - retainedCount);
}

export type AuctioneerMode = 'CLASSIC' | 'BLITZ' | 'DRAMA';

export type TeamCode =
  | 'CSK'
  | 'MI'
  | 'RCB'
  | 'KKR'
  | 'SRH'
  | 'RR'
  | 'DC'
  | 'PBKS'
  | 'GT'
  | 'LSG';

export interface Franchise {
  code: TeamCode;
  name: string;
  shortName: string;
  city: string;
  homeGround: string;
  primaryColor: string;
  accentColor: string;
  titles: number;
  titleYears: number[];
}

export interface Player {
  id: string;
  name: string;
  country: string;
  overseas: boolean;
  role: PlayerRole;
  battingStyle: string;
  bowlingStyle: string;
  setId: Exclude<AuctionSetId, 'ACCELERATED'>;
  basePriceLakhs: number;
  rating: number;
  age: number;
  capped: boolean;
  specialty: string;
  stats: {
    matches: number;
    runs: number;
    strikeRate: number;
    wickets: number;
    economy: number;
  };
  franchises: TeamCode[];
  pool?: 'IPL' | 'LEGENDS' | 'WPL' | 'CUSTOM';
  wonTitle?: boolean;
  orangeCap?: boolean;
  purpleCap?: boolean;
  captain?: boolean;
}

export interface BoughtPlayer {
  playerId: string;
  name: string;
  role: PlayerRole;
  country: string;
  overseas: boolean;
  priceLakhs: number;
  setId: AuctionSetId;
  rating: number;
  soldAt: number;
  teamCode: TeamCode;
  isRetained?: boolean;
  viaRtm?: boolean;
}

export interface TeamSlotState {
  teamCode: TeamCode;
  managerName: string;
  isAI: boolean;
  connected: boolean;
  sessionId: string | null;
  purseLakhs: number;
  initialPurseLakhs: number;
  players: BoughtPlayer[];
  maxOverseas: number;
  minSquad: number;
  maxSquad: number;
  rtmRemaining: number;
}

export interface BidLogEntry {
  id: string;
  teamCode: TeamCode;
  amountLakhs: number;
  managerName: string;
  timestamp: number;
  type: 'BID' | 'SOLD' | 'UNSOLD' | 'RTM' | 'TRADE' | 'SYSTEM';
  message?: string;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  teamCode: TeamCode | null;
  text: string;
  timestamp: number;
}

export interface PendingRtmState {
  player: Player;
  winningTeam: TeamCode;
  rtmTeam: TeamCode;
  amountLakhs: number;
  expiresAt: number;
  remainingSec: number;
}

export interface BidWarState {
  active: boolean;
  teams: [TeamCode, TeamCode];
  exchangeCount: number;
}

export interface TradeProposal {
  id: string;
  fromTeam: TeamCode;
  toTeam: TeamCode;
  offerPlayerId: string;
  requestPlayerId: string | null; // null = cash-only offer
  cashFromSenderLakhs: number; // positive = sender pays cash, negative = receiver pays cash
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  createdAt: number;
  evaluationNote?: string;
  fairnessScore?: number;
  fairValueDiffLakhs?: number;
}

export interface SealedBidEntry {
  teamCode: TeamCode;
  managerName: string;
  amountLakhs: number;
  submittedAt: number;
}

export interface SealedBidState {
  player: Player;
  expiresAt: number;
  remainingSec: number;
  revealed: boolean;
  submittedTeams: TeamCode[];
  bids: SealedBidEntry[];
  winnerTeam: TeamCode | null;
  winningAmountLakhs: number;
}

export interface BiddingWarHighlight {
  id: string;
  playerId: string;
  playerName: string;
  role: PlayerRole;
  winnerTeam: TeamCode;
  finalPriceLakhs: number;
  basePriceLakhs: number;
  bidCount: number;
  teamsInvolved: TeamCode[];
  steps: { teamCode: TeamCode; amountLakhs: number }[];
  endedAt: number;
}

export interface ManagerBadge {
  id: string;
  title: string;
  subtitle: string;
  teamCode: TeamCode;
  managerName: string;
  tone: 'gold' | 'accent' | 'crimson' | 'sky';
}

export interface AuctionReaction {
  id: string;
  emoji: string;
  label: string;
  senderName: string;
  teamCode: TeamCode | null;
  createdAt: number;
}

export interface AuctionSettings {
  format: AuctionFormat;
  teamCount: number;
  timerSeconds: number;
  initialPurseLakhs: number;
  minSquad: number;
  maxSquad: number;
  maxOverseas: number;
  isPublic: boolean;
  aiSpeed: 'FAST' | 'NORMAL' | 'DRAMATIC';
  includeAccelerated: boolean;
  enableRetentions: boolean;
  enableRtm: boolean;
  includeAiPlayers: boolean;
  enforceMin18Rule: boolean;
  auctioneerMode?: AuctioneerMode;
}

export interface RoomState {
  roomId: string;
  roomName: string;
  hostSessionId: string;
  phase: RoomPhase;
  settings: AuctionSettings;
  teams: TeamSlotState[];
  queueIds: string[];
  currentPlayerIndex: number;
  totalPoolSize: number;
  currentPlayer: Player | null;
  currentBidLakhs: number;
  currentBidderTeam: TeamCode | null;
  previousBidderTeam: TeamCode | null;
  timerEndsAt: number | null;
  timerRemainingSec: number;
  unsoldIds: string[];
  soldHistory: BoughtPlayer[];
  bidLog: BidLogEntry[];
  chat: ChatMessage[];
  pendingRtm: PendingRtmState | null;
  bidWar: BidWarState | null;
  trades: TradeProposal[];
  customPlayers: Player[];
  lastSale: {
    player: Player;
    teamCode: TeamCode | null;
    amountLakhs: number;
    status: 'SOLD' | 'UNSOLD';
    viaRtm?: boolean;
  } | null;
  acceleratedStarted: boolean;
  createdAt: number;
  updatedAt: number;
  roundNumber: number;
  sealedBid?: SealedBidState | null;
  tradeWindowEndsAt?: number | null;
  tradeWindowRemainingSec?: number;
  biddingWars?: BiddingWarHighlight[];
  badges?: ManagerBadge[];
  sealedBidWinners?: string[];
  retentionChoices?: Partial<Record<TeamCode, string[]>>;
  canUndoLastLot?: boolean;
  lastUndoLabel?: string | null;
}

export interface PublicRoomSummary {
  roomId: string;
  roomName: string;
  format: AuctionFormat;
  phase: RoomPhase;
  humanCount: number;
  teamCount: number;
  currentSet: AuctionSetId | null;
  soldCount: number;
  totalPoolSize: number;
  createdAt: number;
}

export interface CustomPlayerInput {
  name: string;
  country: string;
  role: PlayerRole;
  basePriceLakhs: number;
  rating: number;
  specialty?: string;
}

export interface ClientToServerMessage {
  type:
    | 'room:join'
    | 'room:claim_team'
    | 'room:release_team'
    | 'room:toggle_retentions'
    | 'room:toggle_retention_pick'
    | 'room:toggle_ai_players'
    | 'room:toggle_min18_rule'
    | 'room:add_custom_player'
    | 'auction:start'
    | 'auction:lock_retentions'
    | 'auction:undo_last_lot'
    | 'auction:bid'
    | 'auction:rtm_decision'
    | 'auction:pause'
    | 'auction:resume'
    | 'auction:skip'
    | 'auction:start_accelerated'
    | 'auction:start_sealed_bid'
    | 'auction:submit_sealed_bid'
    | 'auction:close_trade_window'
    | 'auction:set_vibe'
    | 'auction:end'
    | 'trade:propose'
    | 'trade:respond'
    | 'chat:send'
    | 'reaction:send'
    | 'soundboard:send'
    | 'duel:join'
    | 'duel:start'
    | 'duel:answer'
    | 'duel:next'
    | 'ping';
  roomId?: string;
  duelId?: string;
  sessionId?: string;
  displayName?: string;
  teamCode?: TeamCode;
  customAmountLakhs?: number;
  amountLakhs?: number;
  auctioneerMode?: AuctioneerMode;
  useRtm?: boolean;
  enabled?: boolean;
  customPlayer?: CustomPlayerInput;
  nominatedUnsoldIds?: string[];
  tradeId?: string;
  accept?: boolean;
  toTeam?: TeamCode;
  offerPlayerId?: string;
  requestPlayerId?: string | null;
  cashFromSenderLakhs?: number;
  text?: string;
  emoji?: string;
  label?: string;
  soundId?: SoundboardId;
  playerId?: string;
  questionIndex?: number;
}

export interface ServerToClientMessage {
  type:
    | 'room:state'
    | 'room:bid_update'
    | 'room:sale_result'
    | 'room:timer_tick'
    | 'room:chat'
    | 'room:reaction'
    | 'room:soundboard'
    | 'room:error'
    | 'duel:state'
    | 'pong';
  state?: RoomState;
  duelState?: DuelRoomState;
  error?: string;
  timerRemainingSec?: number;
  timerEndsAt?: number | null;
  chatMessage?: ChatMessage;
  reaction?: AuctionReaction;
  soundboard?: SoundboardEvent;
  bidEntry?: BidLogEntry;
  currentBidLakhs?: number;
  currentBidderTeam?: TeamCode | null;
  bidWar?: BidWarState | null;
}

// ======== 1v1 Quiz Duel Types ========
export interface DuelQuestion {
  prompt: string;
  optionIds: string[];
  oddPlayerId: string;
  explanation: string;
}

export interface DuelPlayerState {
  sessionId: string;
  name: string;
  score: number;
  answeredIndices: number[];
  connected: boolean;
}

export interface DuelRoomState {
  duelId: string;
  hostSessionId: string;
  phase: 'WAITING' | 'PLAYING' | 'FINISHED';
  questions: DuelQuestion[];
  currentIndex: number;
  players: DuelPlayerState[];
  roundStartedAt: number | null;
}

export interface ManualLineupConfig {
  starterIds: string[];
  captainId: string | null;
  viceCaptainId: string | null;
  impactPlayerId: string | null;
}

export function formatLakhsToCrores(lakhs: number): string {
  if (lakhs <= 0) return '₹0';
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    const formatted = Number.isInteger(cr)
      ? cr.toFixed(0)
      : cr % 0.1 === 0
        ? cr.toFixed(1)
        : cr.toFixed(2);
    return `₹${formatted} Cr`;
  }
  return `₹${lakhs} L`;
}

export function formatCompactCurrency(lakhs: number): string {
  if (lakhs >= 100) {
    return `₹${(lakhs / 100).toFixed(2)} Cr`;
  }
  return `₹${lakhs}L`;
}

export function getBidIncrementLakhs(currentBidLakhs: number): number {
  if (currentBidLakhs < 100) return 10;
  if (currentBidLakhs < 200) return 20;
  if (currentBidLakhs < 500) return 25;
  return 50;
}

export function getNextBidLakhs(
  currentBidLakhs: number,
  hasExistingBid: boolean,
  basePriceLakhs: number
): number {
  if (!hasExistingBid) return basePriceLakhs;
  return currentBidLakhs + getBidIncrementLakhs(currentBidLakhs);
}

export const SET_LABELS: Record<AuctionSetId, string> = {
  MARQUEE: 'Marquee Set',
  BATTERS: 'Capped Batters',
  ALL_ROUNDERS: 'All-Rounders',
  WICKETKEEPERS: 'Wicketkeepers',
  FAST_BOWLERS: 'Fast Bowlers',
  SPINNERS: 'Spin Bowlers',
  UNCAPPED: 'Uncapped Stars',
  ACCELERATED: 'Accelerated Round',
};

export const ROLE_LABELS: Record<PlayerRole, string> = {
  BAT: 'Batter',
  BOWL: 'Bowler',
  AR: 'All-Rounder',
  WK: 'Wicketkeeper',
};

export const FORMAT_LABELS: Record<AuctionFormat, string> = {
  EXPRESS: 'Express 80',
  MINI: 'Mini Auction',
  MEGA: 'Mega Auction',
  LEGENDS: 'All-Time Legends',
  WPL: 'WPL Stars',
};

export interface SavedAuctionRecord {
  id: string;
  roomName: string;
  format: AuctionFormat;
  userTeamCode: TeamCode;
  userScore: number;
  userRank: number;
  totalTeams: number;
  playersBought: number;
  purseLeftLakhs: number;
  topBuyName: string;
  topBuyPriceLakhs: number;
  completedAt: number;
  badges?: string[];
  tradesCompleted?: number;
  rtmsUsed?: number;
  biggestStealName?: string;
}
