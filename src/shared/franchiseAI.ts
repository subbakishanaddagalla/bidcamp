import type { Player, PlayerRole, TeamCode } from './types.ts';

export interface FranchisePersonality {
  code: TeamCode;
  styleLabel: string;
  scoutingNote: string;
  roleWeights: Record<PlayerRole, number>;
  overseasBias: number; // >1 likes overseas stars
  veteranBias: number; // >1 prefers age >= 30
  youthBias: number; // >1 prefers age <= 25
  aggression: number; // overall valuation multiplier (0.94 - 1.12)
  homeLoyalty: number; // multiplier for former players
  tradeTolerance: number; // how strict on trade fairness (0.92 - 1.05)
}

export const FRANCHISE_PERSONALITIES: Record<TeamCode, FranchisePersonality> = {
  CSK: {
    code: 'CSK',
    styleLabel: 'Experienced Anchors',
    scoutingNote: 'Backs proven veterans, multi-skill all-rounders, and smart spin options.',
    roleWeights: { BAT: 1.0, BOWL: 1.02, AR: 1.14, WK: 1.08 },
    overseasBias: 1.02,
    veteranBias: 1.15,
    youthBias: 0.94,
    aggression: 1.02,
    homeLoyalty: 1.28,
    tradeTolerance: 0.98,
  },
  MI: {
    code: 'MI',
    styleLabel: 'Core & Death Pace',
    scoutingNote: 'Pushes hard for marquee Indians, power finishers, and lethal seam bowlers.',
    roleWeights: { BAT: 1.05, BOWL: 1.12, AR: 1.1, WK: 1.04 },
    overseasBias: 1.03,
    veteranBias: 1.02,
    youthBias: 1.09,
    aggression: 1.07,
    homeLoyalty: 1.26,
    tradeTolerance: 1.02,
  },
  RCB: {
    code: 'RCB',
    styleLabel: 'Superstar Hunters',
    scoutingNote: 'Aggressive on headline batters, explosive keepers, and high-ceiling stars.',
    roleWeights: { BAT: 1.14, BOWL: 1.0, AR: 1.08, WK: 1.1 },
    overseasBias: 1.08,
    veteranBias: 1.0,
    youthBias: 1.04,
    aggression: 1.1,
    homeLoyalty: 1.22,
    tradeTolerance: 0.97,
  },
  KKR: {
    code: 'KKR',
    styleLabel: 'Mystery & Powerplay',
    scoutingNote: 'Values T20 all-rounders, mystery spinners, and fearless top-order hitters.',
    roleWeights: { BAT: 1.02, BOWL: 1.09, AR: 1.15, WK: 1.0 },
    overseasBias: 1.07,
    veteranBias: 1.0,
    youthBias: 1.05,
    aggression: 1.04,
    homeLoyalty: 1.24,
    tradeTolerance: 1.0,
  },
  SRH: {
    code: 'SRH',
    styleLabel: 'Ultra-Aggressive Batting',
    scoutingNote: 'Breaks the bank for fearless openers, overseas enforcers, and yorker specialists.',
    roleWeights: { BAT: 1.15, BOWL: 1.05, AR: 1.08, WK: 1.02 },
    overseasBias: 1.12,
    veteranBias: 0.96,
    youthBias: 1.06,
    aggression: 1.09,
    homeLoyalty: 1.18,
    tradeTolerance: 0.99,
  },
  RR: {
    code: 'RR',
    styleLabel: 'Moneyball Youth',
    scoutingNote: 'Targets high-upside uncapped talent, classy domestic batters, and value buys.',
    roleWeights: { BAT: 1.08, BOWL: 1.06, AR: 1.04, WK: 1.06 },
    overseasBias: 0.98,
    veteranBias: 0.93,
    youthBias: 1.16,
    aggression: 0.96,
    homeLoyalty: 1.2,
    tradeTolerance: 1.03,
  },
  DC: {
    code: 'DC',
    styleLabel: 'Balanced Rebuild',
    scoutingNote: 'Builds around dynamic keepers, Indian pacers, and versatile middle-order depth.',
    roleWeights: { BAT: 1.04, BOWL: 1.06, AR: 1.07, WK: 1.12 },
    overseasBias: 1.01,
    veteranBias: 0.97,
    youthBias: 1.12,
    aggression: 1.01,
    homeLoyalty: 1.18,
    tradeTolerance: 0.98,
  },
  PBKS: {
    code: 'PBKS',
    styleLabel: 'Purse Raiders',
    scoutingNote: 'Unpredictable big bidders who spark bidding wars for marquee all-rounders.',
    roleWeights: { BAT: 1.06, BOWL: 1.03, AR: 1.14, WK: 1.06 },
    overseasBias: 1.09,
    veteranBias: 0.98,
    youthBias: 1.05,
    aggression: 1.12,
    homeLoyalty: 1.12,
    tradeTolerance: 0.96,
  },
  GT: {
    code: 'GT',
    styleLabel: 'Disciplined Value',
    scoutingNote: 'Stays calm on hype, invests in bowling depth, finishers, and clutch all-rounders.',
    roleWeights: { BAT: 1.0, BOWL: 1.13, AR: 1.12, WK: 1.0 },
    overseasBias: 0.99,
    veteranBias: 1.02,
    youthBias: 1.08,
    aggression: 0.98,
    homeLoyalty: 1.22,
    tradeTolerance: 1.04,
  },
  LSG: {
    code: 'LSG',
    styleLabel: 'Express Pace & Finish',
    scoutingNote: 'Prioritizes raw pace, middle-order power, and flexible all-round balance.',
    roleWeights: { BAT: 1.05, BOWL: 1.11, AR: 1.1, WK: 1.08 },
    overseasBias: 1.04,
    veteranBias: 1.0,
    youthBias: 1.06,
    aggression: 1.03,
    homeLoyalty: 1.17,
    tradeTolerance: 1.01,
  },
};

export function getFranchisePersonality(teamCode: TeamCode): FranchisePersonality {
  return FRANCHISE_PERSONALITIES[teamCode] ?? FRANCHISE_PERSONALITIES.CSK;
}

export function computePersonalityMultiplier(
  teamCode: TeamCode,
  player: Pick<Player, 'role' | 'overseas' | 'age' | 'franchises' | 'capped'>
): number {
  const p = getFranchisePersonality(teamCode);
  let mult = p.aggression * (p.roleWeights[player.role] ?? 1);

  if (player.overseas) mult *= p.overseasBias;
  if (player.age >= 30) mult *= p.veteranBias;
  else if (player.age <= 25 || !player.capped) mult *= p.youthBias;
  if (player.franchises.includes(teamCode)) mult *= p.homeLoyalty;

  return mult;
}
