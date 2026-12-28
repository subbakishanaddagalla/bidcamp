import {
  MIN_SQUAD_FOR_QUALIFICATION,
  type BoughtPlayer,
  type TeamSlotState,
} from '../shared/types.ts';

export interface SquadEvaluation {
  overallScore: number; // 0-100
  grade: string;
  disqualified: boolean;
  minRequiredPlayers: number;
  playingXI: BoughtPlayer[];
  bench: BoughtPlayer[];
  counts: {
    BAT: number;
    WK: number;
    AR: number;
    BOWL: number;
    overseas: number;
  };
  battingRating: number;
  bowlingRating: number;
  balanceScore: number;
  strengths: string[];
  gaps: string[];
  spentLakhs: number;
  avgPriceLakhs: number;
  topBuy: BoughtPlayer | null;
}

export function evaluateTeamSquad(
  team: TeamSlotState,
  enforceMin18?: boolean
): SquadEvaluation {
  const players = [...team.players].sort((a, b) => b.rating - a.rating);
  const counts = {
    BAT: players.filter((p) => p.role === 'BAT').length,
    WK: players.filter((p) => p.role === 'WK').length,
    AR: players.filter((p) => p.role === 'AR').length,
    BOWL: players.filter((p) => p.role === 'BOWL').length,
    overseas: players.filter((p) => p.overseas).length,
  };

  // Pick optimal Playing XI obeying max 4 overseas rule
  const picked: BoughtPlayer[] = [];
  const usedIds = new Set<string>();
  let osCount = 0;

  const canPick = (p: BoughtPlayer) => !usedIds.has(p.playerId) && (!p.overseas || osCount < 4);
  const pick = (p: BoughtPlayer) => {
    picked.push(p);
    usedIds.add(p.playerId);
    if (p.overseas) osCount++;
  };

  // Target: 1 WK, 3 BAT, 2 AR, 3 BOWL first
  const wk = players.find((p) => p.role === 'WK' && canPick(p));
  if (wk) pick(wk);

  players.filter((p) => p.role === 'BAT' && canPick(p)).slice(0, 3).forEach(pick);
  players.filter((p) => p.role === 'AR' && canPick(p)).slice(0, 2).forEach(pick);
  players.filter((p) => p.role === 'BOWL' && canPick(p)).slice(0, 3).forEach(pick);

  // Fill remaining slots up to 11 with best available respecting overseas limit
  for (const p of players) {
    if (picked.length >= 11) break;
    if (canPick(p)) pick(p);
  }

  const bench = players.filter((p) => !usedIds.has(p.playerId));

  const battingCandidates = picked.filter((p) => p.role === 'BAT' || p.role === 'WK' || p.role === 'AR');
  const bowlingCandidates = picked.filter((p) => p.role === 'BOWL' || p.role === 'AR');

  const avgRating =
    picked.length > 0 ? picked.reduce((acc, p) => acc + p.rating, 0) / picked.length : 0;

  const battingRating =
    battingCandidates.length > 0
      ? Math.min(
          99,
          Math.round(
            (battingCandidates.reduce((s, p) => s + p.rating, 0) / battingCandidates.length) *
              Math.min(1, battingCandidates.length / 6)
          )
        )
      : 0;

  const bowlingRating =
    bowlingCandidates.length > 0
      ? Math.min(
          99,
          Math.round(
            (bowlingCandidates.reduce((s, p) => s + p.rating, 0) / bowlingCandidates.length) *
              Math.min(1, bowlingCandidates.length / 5)
          )
        )
      : 0;

  let balance = 100;
  const strengths: string[] = [];
  const gaps: string[] = [];

  if (counts.WK === 0) {
    balance -= 22;
    gaps.push('Missing a wicketkeeper');
  } else {
    strengths.push(`${counts.WK} keeper option${counts.WK > 1 ? 's' : ''}`);
  }

  if (counts.BOWL + counts.AR < 5) {
    balance -= 20;
    gaps.push('Thin bowling depth');
  } else if (counts.BOWL >= 3 && counts.AR >= 2) {
    strengths.push('Deep multi-phase bowling');
  }

  if (counts.BAT < 2) {
    balance -= 15;
    gaps.push('Needs specialist batters');
  } else if (counts.BAT >= 3) {
    strengths.push('Strong specialist batting core');
  }

  if (picked.length < 11) {
    balance -= (11 - picked.length) * 6;
    gaps.push(`Short of a full Playing XI (${picked.length}/11)`);
  }

  if (team.purseLakhs > team.initialPurseLakhs * 0.35 && players.length < 10) {
    gaps.push('Large unspent purse left on the table');
  }

  if (avgRating >= 89 && picked.length >= 9) {
    strengths.push('Marquee star power in the XI');
  }

  if (counts.AR >= 2) {
    strengths.push('Flexible all-rounder balance');
  }

  const balanceScore = Math.max(20, Math.min(100, balance));
  const completeness = Math.min(1, picked.length / 11);
  const rawOverall = avgRating * 0.62 * completeness + balanceScore * 0.38;
  const overallScore = players.length === 0 ? 0 : Math.min(99, Math.round(rawOverall));

  const shouldEnforceMin18 = enforceMin18 ?? team.minSquad >= MIN_SQUAD_FOR_QUALIFICATION;
  const disqualified = shouldEnforceMin18 && players.length < MIN_SQUAD_FOR_QUALIFICATION;
  let grade = 'D';
  if (disqualified) grade = 'DQ';
  else if (overallScore >= 88) grade = 'A+';
  else if (overallScore >= 82) grade = 'A';
  else if (overallScore >= 76) grade = 'B+';
  else if (overallScore >= 68) grade = 'B';
  else if (overallScore >= 58) grade = 'C+';
  else if (overallScore >= 45) grade = 'C';

  if (disqualified) {
    gaps.unshift(
      `Disqualified — minimum ${MIN_SQUAD_FOR_QUALIFICATION} players required (${players.length}/${MIN_SQUAD_FOR_QUALIFICATION})`
    );
  }

  const spentLakhs = team.initialPurseLakhs - team.purseLakhs;
  const avgPriceLakhs = players.length > 0 ? Math.round(spentLakhs / players.length) : 0;
  const topBuy = [...players].sort((a, b) => b.priceLakhs - a.priceLakhs)[0] ?? null;

  return {
    overallScore,
    grade,
    disqualified,
    minRequiredPlayers: shouldEnforceMin18 ? MIN_SQUAD_FOR_QUALIFICATION : team.minSquad,
    playingXI: picked,
    bench,
    counts,
    battingRating,
    bowlingRating,
    balanceScore,
    strengths: strengths.slice(0, 3),
    gaps: gaps.slice(0, 3),
    spentLakhs,
    avgPriceLakhs,
    topBuy,
  };
}
