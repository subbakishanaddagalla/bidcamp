import {
  BoughtPlayer,
  ManagerBadge,
  Player,
  PlayerRole,
  RoomState,
  TeamCode,
  TeamSlotState,
  TradeProposal,
  formatCompactCurrency,
} from './types.ts';
import { getFranchisePersonality } from './franchiseAI.ts';

/**
 * Nonlinear market value curve matching realistic IPL mega-auction pricing (in Lakhs).
 * Scaled automatically by the room's initial purse relative to ₹120 Cr (12,000 Lakhs).
 */
export function estimatePlayerMarketValue(
  player: Pick<Player, 'rating' | 'role' | 'overseas' | 'basePriceLakhs' | 'age' | 'capped'>,
  purseScale = 1,
  comparableSoldPrices: number[] = []
): number {
  let base: number;
  const r = player.rating;
  if (r >= 96) base = 1950 + (r - 96) * 280;
  else if (r >= 94) base = 1480 + (r - 94) * 235;
  else if (r >= 92) base = 1120 + (r - 92) * 180;
  else if (r >= 90) base = 790 + (r - 90) * 165;
  else if (r >= 88) base = 520 + (r - 88) * 135;
  else if (r >= 85) base = 280 + (r - 85) * 80;
  else if (r >= 82) base = 145 + (r - 82) * 45;
  else if (r >= 78) base = 70 + (r - 78) * 19;
  else base = 35 + Math.max(0, r - 70) * 4.5;

  // Role scarcity factor: WK & AR command slight premiums
  const roleMult: Record<PlayerRole, number> = {
    AR: 1.12,
    WK: 1.07,
    BOWL: 1.04,
    BAT: 1.0,
  };
  base *= roleMult[player.role] ?? 1;

  // Prime age boost (23-29) vs late career discount (35+)
  if (player.age >= 23 && player.age <= 29) base *= 1.05;
  else if (player.age <= 22) base *= 1.04;
  else if (player.age >= 35) base *= 0.85;

  // Indian capped players avoid burning an overseas slot, raising domestic value
  if (!player.overseas && player.capped && r >= 86) base *= 1.09;
  if (player.overseas && r < 84) base *= 0.88;

  let scaled = Math.max(player.basePriceLakhs || 30, base * purseScale);

  // Blend in actual room market inflation/deflation from comparable sold players
  if (comparableSoldPrices.length >= 2) {
    const compAvg =
      comparableSoldPrices.reduce((sum, v) => sum + v, 0) / comparableSoldPrices.length;
    scaled = scaled * 0.65 + compAvg * 0.35;
  }

  const minFloor = player.basePriceLakhs || 10;
  return Math.max(minFloor, Math.round(scaled / 5) * 5);
}

export interface LiveValueAssessment {
  estimatedMinLakhs: number;
  estimatedMaxLakhs: number;
  fairLakhs: number;
  ratio: number; // currentBid / fairLakhs
  verdict: 'STEAL' | 'FAIR' | 'OVERPAY';
  summary: string;
}

export function evaluateLiveBidValue(
  player: Player,
  currentBidLakhs: number,
  teams: TeamSlotState[],
  soldHistory: BoughtPlayer[]
): LiveValueAssessment {
  const initialPurse = teams[0]?.initialPurseLakhs || 12000;
  const purseScale = initialPurse / 12000;

  // Comparable players sold in THIS room (same role and within +/- 3 rating points)
  const comps = soldHistory
    .filter(
      (bp) =>
        !bp.isRetained &&
        bp.role === player.role &&
        Math.abs(bp.rating - player.rating) <= 3
    )
    .slice(0, 6)
    .map((bp) => bp.priceLakhs);

  const fairLakhs = estimatePlayerMarketValue(player, purseScale, comps);
  const estimatedMinLakhs = Math.max(
    player.basePriceLakhs,
    Math.round((fairLakhs * 0.78) / 10) * 10
  );
  const estimatedMaxLakhs = Math.max(
    estimatedMinLakhs + 20,
    Math.round((fairLakhs * 1.24) / 10) * 10
  );

  const ratio = fairLakhs > 0 ? currentBidLakhs / fairLakhs : 1;
  let verdict: LiveValueAssessment['verdict'] = 'FAIR';
  let summary = 'Trading right inside expected auction value.';

  if (ratio <= 0.82) {
    verdict = 'STEAL';
    summary = 'Well below projected market price — high value pickup.';
  } else if (ratio >= 1.22) {
    verdict = 'OVERPAY';
    summary = 'Well above typical value — bidding war territory.';
  }

  return {
    estimatedMinLakhs,
    estimatedMaxLakhs,
    fairLakhs,
    ratio,
    verdict,
    summary,
  };
}

function getTeamRoleNeedMultiplier(team: TeamSlotState, role: PlayerRole): { mult: number; note?: string } {
  const count = team.players.filter((p) => p.role === role).length;
  if (role === 'WK') {
    if (count === 0) return { mult: 1.2, note: `${team.teamCode} urgently needs a keeper` };
    if (count === 1) return { mult: 1.04 };
    if (count >= 3) return { mult: 0.86, note: `${team.teamCode} already has ${count} keepers` };
  }
  if (role === 'BOWL') {
    if (count <= 2) return { mult: 1.15, note: `${team.teamCode} needs bowling depth` };
    if (count >= 7) return { mult: 0.88, note: `${team.teamCode} is stocked on bowlers` };
  }
  if (role === 'AR') {
    if (count <= 1) return { mult: 1.16, note: `${team.teamCode} lacks all-rounders` };
    if (count >= 5) return { mult: 0.9, note: `${team.teamCode} has ample all-rounders` };
  }
  if (role === 'BAT') {
    if (count <= 2) return { mult: 1.13, note: `${team.teamCode} needs batting cover` };
    if (count >= 7) return { mult: 0.88, note: `${team.teamCode} is heavy on batters` };
  }
  return { mult: 1.0 };
}

function valueBoughtPlayerForTeam(
  player: BoughtPlayer,
  targetTeam: TeamSlotState
): { valueLakhs: number; notes: string[] } {
  const purseScale = (targetTeam.initialPurseLakhs || 12000) / 12000;
  const market = estimatePlayerMarketValue(
    {
      rating: player.rating,
      role: player.role,
      overseas: player.overseas,
      basePriceLakhs: 50,
      age: 27,
      capped: true,
    },
    purseScale
  );

  // Blend real market value (75%) with actual auction price (25%) so steals stay valuable
  // while hype buys don't artificially inflate trade worth.
  let val = market * 0.75 + Math.max(30, player.priceLakhs) * 0.25;
  const notes: string[] = [];

  const need = getTeamRoleNeedMultiplier(targetTeam, player.role);
  val *= need.mult;
  if (need.note) notes.push(need.note);

  const personality = getFranchisePersonality(targetTeam.teamCode);
  const pRole = personality.roleWeights[player.role] ?? 1;
  if (pRole >= 1.12) {
    val *= 1.05;
    notes.push(`${targetTeam.teamCode} style favors ${player.role}s`);
  }

  // Overseas slot scarcity penalty on the receiving team
  const currentOverseas = targetTeam.players.filter((p) => p.overseas).length;
  if (player.overseas && currentOverseas >= targetTeam.maxOverseas - 1) {
    val *= 0.9;
    notes.push(`Tight overseas slots for ${targetTeam.teamCode}`);
  } else if (!player.overseas && player.rating >= 86) {
    val *= 1.04;
  }

  return { valueLakhs: Math.round(val / 10) * 10, notes };
}

export interface TradeEvaluationResult {
  valid: boolean;
  errors: string[];
  senderGivesLakhs: number; // What toTeam receives (offered player + positive cash)
  receiverGivesLakhs: number; // What fromTeam receives (requested player + negative cash)
  fairValueDiffLakhs: number; // positive = favors receiver (toTeam), negative = favors sender
  fairnessScore: number; // 0..100 (50 = dead even, >55 good for receiver)
  verdict: 'LIKELY_ACCEPT' | 'BORDERLINE' | 'UNLIKELY';
  aiWillAccept: boolean;
  suggestedCashLakhs: number; // cashFromSenderLakhs that makes trade fair (~0 diff)
  reasons: string[];
}

export function validateAndEvaluateTrade(
  fromTeam: TeamSlotState,
  toTeam: TeamSlotState,
  offerPlayer: BoughtPlayer | null,
  requestPlayer: BoughtPlayer | null,
  cashFromSenderLakhs: number,
  existingTrades: TradeProposal[] = []
): TradeEvaluationResult {
  const errors: string[] = [];

  if (fromTeam.teamCode === toTeam.teamCode) {
    errors.push('Cannot trade with your own franchise.');
  }
  if (!offerPlayer) {
    errors.push('Select a player from your squad to offer.');
  } else if (!fromTeam.players.some((p) => p.playerId === offerPlayer.playerId)) {
    errors.push(`${offerPlayer.name} is no longer in ${fromTeam.teamCode}'s squad.`);
  }
  if (requestPlayer && !toTeam.players.some((p) => p.playerId === requestPlayer.playerId)) {
    errors.push(`${requestPlayer.name} is no longer in ${toTeam.teamCode}'s squad.`);
  }

  const cash = Number.isFinite(cashFromSenderLakhs) ? Math.round(cashFromSenderLakhs) : 0;

  // Duplicate pending trade check involving any of the same players
  if (offerPlayer) {
    const dup = existingTrades.find(
      (t) =>
        t.status === 'PENDING' &&
        (t.offerPlayerId === offerPlayer.playerId ||
          t.requestPlayerId === offerPlayer.playerId ||
          (requestPlayer &&
            (t.offerPlayerId === requestPlayer.playerId ||
              t.requestPlayerId === requestPlayer.playerId)))
    );
    if (dup) {
      errors.push('One of these players already has a pending trade offer.');
    }
  }

  // Purse validation on both sides (positive cash = sender pays receiver; negative = receiver pays sender)
  if (cash > 0 && fromTeam.purseLakhs < cash) {
    errors.push(
      `${fromTeam.teamCode} only has ${formatCompactCurrency(fromTeam.purseLakhs)} left to add cash.`
    );
  }
  if (cash < 0 && toTeam.purseLakhs < Math.abs(cash)) {
    errors.push(
      `${toTeam.teamCode} only has ${formatCompactCurrency(toTeam.purseLakhs)} left to pay cash.`
    );
  }

  // Squad size validation (especially critical for cash-only transfers)
  const fromDeltaCount = (requestPlayer ? 1 : 0) - (offerPlayer ? 1 : 0);
  const toDeltaCount = (offerPlayer ? 1 : 0) - (requestPlayer ? 1 : 0);
  if (fromTeam.players.length + fromDeltaCount > fromTeam.maxSquad) {
    errors.push(`${fromTeam.teamCode} would exceed max squad size (${fromTeam.maxSquad}).`);
  }
  if (toTeam.players.length + toDeltaCount > toTeam.maxSquad) {
    errors.push(`${toTeam.teamCode} would exceed max squad size (${toTeam.maxSquad}).`);
  }

  // Overseas slot validation on BOTH sides
  if (offerPlayer || requestPlayer) {
    const fromOS =
      fromTeam.players.filter((p) => p.overseas).length -
      (offerPlayer?.overseas ? 1 : 0) +
      (requestPlayer?.overseas ? 1 : 0);
    const toOS =
      toTeam.players.filter((p) => p.overseas).length -
      (requestPlayer?.overseas ? 1 : 0) +
      (offerPlayer?.overseas ? 1 : 0);

    if (fromOS > fromTeam.maxOverseas) {
      errors.push(
        `${fromTeam.teamCode} would exceed the overseas limit (${fromTeam.maxOverseas}).`
      );
    }
    if (toOS > toTeam.maxOverseas) {
      errors.push(
        `${toTeam.teamCode} would exceed the overseas limit (${toTeam.maxOverseas}).`
      );
    }
  }

  if (!offerPlayer) {
    return {
      valid: false,
      errors,
      senderGivesLakhs: 0,
      receiverGivesLakhs: 0,
      fairValueDiffLakhs: 0,
      fairnessScore: 50,
      verdict: 'UNLIKELY',
      aiWillAccept: false,
      suggestedCashLakhs: 0,
      reasons: errors,
    };
  }

  const offerForTo = valueBoughtPlayerForTeam(offerPlayer, toTeam);
  const reqForTo = requestPlayer
    ? valueBoughtPlayerForTeam(requestPlayer, toTeam)
    : { valueLakhs: 0, notes: [] };

  // From receiver's (toTeam's) perspective:
  // Gains: offerPlayer value + cash (if positive)
  // Gives: requestPlayer value + abs(cash) (if negative)
  const senderGivesLakhs = offerForTo.valueLakhs + Math.max(0, cash);
  const receiverGivesLakhs = reqForTo.valueLakhs + Math.max(0, -cash);

  // Cash-only deals: toTeam pays cash = -cash, expects good value vs market price
  const fairValueDiffLakhs = senderGivesLakhs - receiverGivesLakhs;

  // Cash that balances toTeam's gain and cost exactly
  const rawSuggested = reqForTo.valueLakhs - offerForTo.valueLakhs;
  const clampedSuggested = Math.max(
    -toTeam.purseLakhs,
    Math.min(fromTeam.purseLakhs, Math.round(rawSuggested / 25) * 25)
  );

  const scale = Math.max(250, senderGivesLakhs, receiverGivesLakhs);
  const ratioDiff = fairValueDiffLakhs / scale; // -1..+1
  const fairnessScore = Math.max(0, Math.min(100, Math.round(50 + ratioDiff * 80)));

  const personality = getFranchisePersonality(toTeam.teamCode);
  const thresholdRatio = (personality.tradeTolerance - 1.0) * 1.1; // e.g., -0.04 to +0.04

  const reasons = [...offerForTo.notes, ...reqForTo.notes].slice(0, 3);
  if (Math.abs(fairValueDiffLakhs) <= 80) {
    reasons.unshift('Market values are closely balanced');
  } else if (fairValueDiffLakhs > 80) {
    reasons.unshift(`${toTeam.teamCode} gains +${formatCompactCurrency(fairValueDiffLakhs)} in net value`);
  } else {
    reasons.unshift(`${toTeam.teamCode} loses ${formatCompactCurrency(Math.abs(fairValueDiffLakhs))} in net value`);
  }

  // Cash-only rule: if sender offers a player and asks receiver to pay cash (negative cash),
  // ensure receiver actually gets a fair discount or needs that role.
  const aiWillAccept =
    errors.length === 0 &&
    (requestPlayer
      ? senderGivesLakhs >= receiverGivesLakhs * (0.94 + thresholdRatio)
      : -cash <= offerForTo.valueLakhs * (1.05 - thresholdRatio));

  let verdict: TradeEvaluationResult['verdict'] = 'UNLIKELY';
  if (errors.length === 0 && aiWillAccept) {
    verdict = ratioDiff >= 0.08 ? 'LIKELY_ACCEPT' : 'BORDERLINE';
  } else if (errors.length === 0 && ratioDiff >= -0.14) {
    verdict = 'BORDERLINE';
  }

  return {
    valid: errors.length === 0,
    errors,
    senderGivesLakhs,
    receiverGivesLakhs,
    fairValueDiffLakhs,
    fairnessScore,
    verdict,
    aiWillAccept,
    suggestedCashLakhs: clampedSuggested,
    reasons,
  };
}

/**
 * Computes genuine Manager Badges awarded at the conclusion of an auction room.
 */
export function computeManagerBadges(room: RoomState): ManagerBadge[] {
  const badges: ManagerBadge[] = [];
  const teamsWithPlayers = room.teams.filter((t) => t.players.length > 0);
  if (teamsWithPlayers.length === 0) return badges;

  const purseScale = (room.settings.initialPurseLakhs || 12000) / 12000;

  // 1. Bargain Hunter: biggest positive gap between estimated fair value and actual price paid (non-retained)
  let bestSteal: { team: TeamSlotState; player: BoughtPlayer; savings: number } | null = null;
  for (const t of teamsWithPlayers) {
    for (const p of t.players) {
      if (p.isRetained) continue;
      const fair = estimatePlayerMarketValue(
        {
          rating: p.rating,
          role: p.role,
          overseas: p.overseas,
          basePriceLakhs: 30,
          age: 27,
          capped: true,
        },
        purseScale
      );
      const savings = fair - p.priceLakhs;
      if (!bestSteal || savings > bestSteal.savings) {
        bestSteal = { team: t, player: p, savings };
      }
    }
  }
  if (bestSteal && bestSteal.savings >= 100) {
    badges.push({
      id: 'bargain-hunter',
      title: 'Bargain Hunter',
      subtitle: `${bestSteal.player.name} at ${formatCompactCurrency(bestSteal.player.priceLakhs)}`,
      teamCode: bestSteal.team.teamCode,
      managerName: bestSteal.team.managerName,
      tone: 'accent',
    });
  }

  // 2. Big Spender: highest single purchase
  let topBuy: { team: TeamSlotState; player: BoughtPlayer } | null = null;
  for (const t of teamsWithPlayers) {
    for (const p of t.players) {
      if (p.isRetained) continue;
      if (!topBuy || p.priceLakhs > topBuy.player.priceLakhs) {
        topBuy = { team: t, player: p };
      }
    }
  }
  if (topBuy) {
    badges.push({
      id: 'big-spender',
      title: 'Big Spender',
      subtitle: `${topBuy.player.name} · ${formatCompactCurrency(topBuy.player.priceLakhs)}`,
      teamCode: topBuy.team.teamCode,
      managerName: topBuy.team.managerName,
      tone: 'crimson',
    });
  }

  // 3. RTM Master: most RTM steals
  const rtmLeader = [...teamsWithPlayers]
    .map((t) => ({ team: t, count: t.players.filter((p) => p.viaRtm).length }))
    .sort((a, b) => b.count - a.count)[0];
  if (rtmLeader && rtmLeader.count > 0) {
    badges.push({
      id: 'rtm-master',
      title: 'RTM Master',
      subtitle: `${rtmLeader.count} Right-to-Match save${rtmLeader.count > 1 ? 's' : ''}`,
      teamCode: rtmLeader.team.teamCode,
      managerName: rtmLeader.team.managerName,
      tone: 'gold',
    });
  }

  // 4. Smart Trader: most accepted trades
  const acceptedTrades = room.trades.filter((t) => t.status === 'ACCEPTED');
  if (acceptedTrades.length > 0) {
    const counts = new Map<TeamCode, number>();
    for (const tr of acceptedTrades) {
      counts.set(tr.fromTeam, (counts.get(tr.fromTeam) ?? 0) + 1);
      counts.set(tr.toTeam, (counts.get(tr.toTeam) ?? 0) + 1);
    }
    const topTrader = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0];
    const team = room.teams.find((t) => t.teamCode === topTrader[0]);
    if (team) {
      badges.push({
        id: 'smart-trader',
        title: 'Trade Architect',
        subtitle: `${topTrader[1]} deal${topTrader[1] > 1 ? 's' : ''} closed`,
        teamCode: team.teamCode,
        managerName: team.managerName,
        tone: 'sky',
      });
    }
  }

  // 5. All-Round Architect: highest count of AR players with solid balance
  const arLeader = [...teamsWithPlayers]
    .map((t) => ({
      team: t,
      count: t.players.filter((p) => p.role === 'AR').length,
      roles: new Set(t.players.map((p) => p.role)).size,
    }))
    .filter((x) => x.roles === 4 && x.count >= 2)
    .sort((a, b) => b.count - a.count)[0];
  if (arLeader) {
    badges.push({
      id: 'all-round-architect',
      title: 'All-Round Architect',
      subtitle: `${arLeader.count} all-rounders · balanced XI`,
      teamCode: arLeader.team.teamCode,
      managerName: arLeader.team.managerName,
      tone: 'accent',
    });
  }

  // 6. Silent Assassin: won a secret sealed-bid envelope lot
  if (room.sealedBidWinners && room.sealedBidWinners.length > 0) {
    const code = room.sealedBidWinners[0] as TeamCode;
    const team = room.teams.find((t) => t.teamCode === code);
    if (team) {
      badges.push({
        id: 'silent-assassin',
        title: 'Envelope Sniper',
        subtitle: `Won ${room.sealedBidWinners.length} sealed-bid lot${room.sealedBidWinners.length > 1 ? 's' : ''}`,
        teamCode: team.teamCode,
        managerName: team.managerName,
        tone: 'gold',
      });
    }
  }

  return badges.slice(0, 6);
}
