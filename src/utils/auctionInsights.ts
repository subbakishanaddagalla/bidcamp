import type {
  BidLogEntry,
  Player,
  RoomState,
  TeamCode,
  TeamSlotState,
} from '../shared/types.ts';

export interface SquadGapInsight {
  tone: 'need' | 'fit' | 'warn';
  text: string;
}

export function getSquadGapInsight(
  myTeam: TeamSlotState | null,
  player: Player | null
): SquadGapInsight | null {
  if (!myTeam || !player) return null;

  const overseasCount = myTeam.players.filter((p) => p.overseas).length;
  const remainingSlots = Math.max(0, myTeam.maxSquad - myTeam.players.length);

  if (remainingSlots <= 0) {
    return { tone: 'warn', text: 'Your squad is full' };
  }

  if (player.overseas && overseasCount >= myTeam.maxOverseas) {
    return { tone: 'warn', text: `Overseas cap reached (${overseasCount}/${myTeam.maxOverseas})` };
  }

  const wkCount = myTeam.players.filter((p) => p.role === 'WK').length;
  const batCount = myTeam.players.filter((p) => p.role === 'BAT').length;
  const arCount = myTeam.players.filter((p) => p.role === 'AR').length;
  const bowlCount = myTeam.players.filter((p) => p.role === 'BOWL').length;
  const minLeft = Math.max(0, myTeam.minSquad - myTeam.players.length);

  if (player.role === 'WK' && wkCount === 0) {
    return { tone: 'need', text: 'Fills missing Wicketkeeper slot' };
  }
  if (player.role === 'BOWL' && bowlCount < 3) {
    return {
      tone: 'need',
      text: `Strengthens bowling attack (${bowlCount} bought)`,
    };
  }
  if (player.role === 'AR' && arCount < 2) {
    return {
      tone: 'need',
      text: `Fills needed All-Rounder slot (${arCount} bought)`,
    };
  }
  if (player.role === 'BAT' && batCount < 3) {
    return {
      tone: 'need',
      text: `Fills top-order batting need (${batCount} bought)`,
    };
  }
  if (minLeft >= 4 && player.basePriceLakhs <= 150) {
    return {
      tone: 'fit',
      text: `Smart value fill · ${minLeft} left for min squad`,
    };
  }
  if (player.rating >= 90 && myTeam.purseLakhs >= player.basePriceLakhs * 3) {
    return { tone: 'fit', text: 'Marquee upgrade fits your purse' };
  }
  return null;
}

export interface RivalThreat {
  teamCode: TeamCode;
  purseLakhs: number;
  slotsNeeded: number;
  headroomLakhs: number;
}

export function getRivalPurseThreats(
  room: RoomState,
  myTeamCode: TeamCode | null,
  player: Player | null,
  nextBidLakhs: number
): RivalThreat[] {
  if (!player) return [];
  const threats: RivalThreat[] = [];

  for (const team of room.teams) {
    if (team.teamCode === myTeamCode) continue;
    if (team.teamCode === room.currentBidderTeam) continue;
    if (team.players.length >= team.maxSquad) continue;

    if (player.overseas) {
      const os = team.players.filter((p) => p.overseas).length;
      if (os >= team.maxOverseas) continue;
    }

    const minFutureSlots = Math.max(0, team.minSquad - team.players.length - 1);
    const reserveLakhs = minFutureSlots * 30;
    const maxSpendable = team.purseLakhs - reserveLakhs;
    if (maxSpendable < nextBidLakhs) continue;

    threats.push({
      teamCode: team.teamCode,
      purseLakhs: team.purseLakhs,
      slotsNeeded: Math.max(1, team.minSquad - team.players.length),
      headroomLakhs: maxSpendable - nextBidLakhs,
    });
  }

  threats.sort((a, b) => b.purseLakhs - a.purseLakhs);
  return threats.slice(0, 3);
}

export function getLastSaleBidCount(bidLog: BidLogEntry[]): number {
  let count = 0;
  let passedResult = false;

  for (const entry of bidLog) {
    if (!passedResult) {
      if (entry.type === 'SOLD' || entry.type === 'RTM') {
        passedResult = true;
        continue;
      }
      if (entry.type === 'UNSOLD' || entry.type === 'SYSTEM') {
        return 0;
      }
      continue;
    }
    if (entry.type === 'BID') {
      count += 1;
    } else if (
      entry.type === 'SOLD' ||
      entry.type === 'UNSOLD' ||
      entry.type === 'SYSTEM' ||
      entry.type === 'RTM'
    ) {
      break;
    }
  }
  return count;
}

export function makeSaleKey(
  lastSale: NonNullable<RoomState['lastSale']>
): string {
  return `${lastSale.player.id}-${lastSale.amountLakhs}-${lastSale.teamCode ?? 'none'}`;
}
