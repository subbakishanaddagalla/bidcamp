import {
  MIN_PURSE_SPEND_PCT,
  MIN_SQUAD_FOR_QUALIFICATION,
  formatLakhsToCrores,
  getMinSpendLakhs,
  type BoughtPlayer,
  type TeamSlotState,
} from '../shared/types.ts';

export interface TacticalHighlight {
  type: 'strength' | 'critical' | 'watch';
  tag: string;
  title: string;
  detail: string;
}

export interface VacantLineupSlot {
  slotNumber: number;
  roleNeeded: 'BAT' | 'WK' | 'AR' | 'BOWL';
  label: string;
}

export interface SquadEvaluation {
  overallScore: number; // 0-100
  grade: string;
  gradeTierLabel: string;
  personaTitle: string;
  scoutVerdict: string;
  projectedFinish: string;
  winProbability: number;
  titleOdds: string;
  styleProfile: string;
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
  tacticalHighlights: TacticalHighlight[];
  vacantSlots: VacantLineupSlot[];
  spentLakhs: number;
  spentPct: number;
  minRequiredSpendLakhs: number;
  underMinSpend: boolean;
  unspentPenaltyLakhs: number;
  avgPriceLakhs: number;
  topBuy: BoughtPlayer | null;
  bestValueBuy: BoughtPlayer | null;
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
  let gradeTierLabel = 'REBUILDING PHASE';
  if (disqualified) {
    grade = 'DQ';
    gradeTierLabel = 'DISQUALIFIED ROSTER';
  } else if (overallScore >= 91) {
    grade = 'S';
    gradeTierLabel = 'SUPREME DYNASTY';
  } else if (overallScore >= 86) {
    grade = 'A+';
    gradeTierLabel = 'CHAMPIONSHIP APEX';
  } else if (overallScore >= 81) {
    grade = 'A';
    gradeTierLabel = 'PLAYOFF JUGGERNAUT';
  } else if (overallScore >= 75) {
    grade = 'B+';
    gradeTierLabel = 'PLAYOFF CONTENDER';
  } else if (overallScore >= 68) {
    grade = 'B';
    gradeTierLabel = 'DARK HORSE THREAT';
  } else if (overallScore >= 58) {
    grade = 'C+';
    gradeTierLabel = 'MID-TABLE DOGFIGHT';
  } else if (overallScore >= 45) {
    grade = 'C';
    gradeTierLabel = 'DEVELOPMENT SQUAD';
  }

  if (disqualified) {
    gaps.unshift(
      `Disqualified — minimum ${MIN_SQUAD_FOR_QUALIFICATION} players required (${players.length}/${MIN_SQUAD_FOR_QUALIFICATION})`
    );
  }

  const spentLakhs = Math.max(0, team.initialPurseLakhs - team.purseLakhs);
  const spentPct = Math.round((spentLakhs / Math.max(1, team.initialPurseLakhs)) * 100);
  const minRequiredSpendLakhs = getMinSpendLakhs(team.initialPurseLakhs);
  const underMinSpend = spentLakhs < minRequiredSpendLakhs;
  const unspentPenaltyLakhs = underMinSpend ? minRequiredSpendLakhs - spentLakhs : 0;
  const avgPriceLakhs = players.length > 0 ? Math.round(spentLakhs / players.length) : 0;
  const topBuy = [...players].sort((a, b) => b.priceLakhs - a.priceLakhs)[0] ?? null;
  const boughtPool = players.filter((p) => !p.isRetained && p.priceLakhs > 0);
  const bestValuePool = boughtPool.length > 0 ? boughtPool : players.filter((p) => p.priceLakhs > 0);
  const bestValueBuy =
    [...bestValuePool].sort(
      (a, b) => b.rating / (b.priceLakhs + 120) - a.rating / (a.priceLakhs + 120)
    )[0] ?? null;

  // 1. Dynamic Human Cricket Persona Headline
  let personaTitle = 'WORK IN PROGRESS';
  if (disqualified) {
    personaTitle = 'DISQUALIFIED ROSTER';
  } else if (players.length === 1) {
    personaTitle = topBuy ? `SOLO GLADIATOR (${topBuy.name.toUpperCase()} XI)` : 'SOLO GLADIATOR XI';
  } else if (players.length <= 3) {
    personaTitle = 'ONE-MAN SHOW & WAR CHEST';
  } else if (players.length < 8) {
    personaTitle = 'UNFINISHED BLUEPRINT';
  } else if (overallScore >= 90) {
    personaTitle = 'INVINCIBLE DYNASTY';
  } else if (overallScore >= 82) {
    personaTitle = 'TITLE CONTENDER';
  } else if (battingRating >= 80 && bowlingRating < 55) {
    personaTitle = 'NUCLEAR BATTING GUNS';
  } else if (bowlingRating >= 80 && battingRating < 55) {
    personaTitle = 'DEATH-BOWLING FORTRESS';
  } else if (counts.AR >= 3) {
    personaTitle = 'ALL-ROUNDER ARMY';
  } else if (overallScore >= 70) {
    personaTitle = 'WELL-OILED MACHINE';
  } else if (team.purseLakhs > team.initialPurseLakhs * 0.5) {
    personaTitle = 'WAR CHEST PRUDENT';
  }

  // 2. Scout's Editorial Appraisal (Attractive Words)
  let scoutVerdict = '';
  if (disqualified) {
    scoutVerdict = `Failed to meet the mandatory tournament roster threshold of ${MIN_SQUAD_FOR_QUALIFICATION} contracted players (${players.length} signed). Despite possessing talent, this roster is barred from title contention under IPL rules.`;
  } else if (players.length === 1 && topBuy) {
    scoutVerdict = `Anchored exclusively around ${topBuy.name}'s world-class firepower (${topBuy.rating} OVR), but operating as a lone gladiator. Zero designated wicketkeepers and an empty bowling card leave this setup stranded in the cellar until 10 more starting spots are filled.`;
  } else if (players.length < 7) {
    scoutVerdict = `Possesses an enormous unused war chest of ${formatLakhsToCrores(team.purseLakhs)}, but critically understaffed on the pitch. While top-end star power is visible, the lineup lacks the multi-phase bowling and batting depth required for matchday competition.`;
  } else if (overallScore >= 85) {
    scoutVerdict = `Surgical auction masterclass. Boasts devastating top-order boundary scoring, elite death-overs wicket-takers, and enviable all-round balance. Firmly in position to capture the trophy as heavy championship favorites.`;
  } else if (battingRating >= 75 && bowlingRating < 55) {
    scoutVerdict = `A frightening run-scoring machine built to chase down 220+, but carrying high-risk death-overs vulnerability. Games will become wild high-scoring shootouts where every bowler will be under extreme pressure.`;
  } else if (bowlingRating >= 75 && battingRating < 55) {
    scoutVerdict = `An impenetrable bowling defense configured to choke powerplays and execute pin-point yorkers at the death. Run production is lean, requiring relentless tactical grit and conservative target defense.`;
  } else if (counts.AR >= 3) {
    scoutVerdict = `A tactically fluid modern T20 setup with remarkable 8-deep batting and 6 distinct bowling options. Capable of adapting seamlessly to spinning turners or fast bouncy tracks alike.`;
  } else {
    scoutVerdict = `A competitive, balanced lineup featuring solid spine roles and steady veteran presence. Will fight hard in the playoff dogfight, but needs peak consistency from key marquee performers to breach the top two.`;
  }

  // 3. Projected Tournament Results
  let projectedFinish = '10th Place (Rebuilding)';
  let titleOdds = '+8000 (Miracle Needed)';
  let winProbability = 8;
  if (disqualified) {
    projectedFinish = 'DQ — Out of Contention';
    titleOdds = 'OFF THE BOARD';
    winProbability = 0;
  } else if (overallScore >= 88) {
    projectedFinish = '1st – 2nd (Finals Lock)';
    titleOdds = '+160 (Heavy Favorite)';
    winProbability = 86;
  } else if (overallScore >= 80) {
    projectedFinish = '3rd – 4th (Playoff Seed)';
    titleOdds = '+340 (Title Contender)';
    winProbability = 72;
  } else if (overallScore >= 70) {
    projectedFinish = '4th – 6th (Playoff Bubble)';
    titleOdds = '+680 (Viable Threat)';
    winProbability = 54;
  } else if (overallScore >= 55) {
    projectedFinish = '6th – 8th (Mid-Table Dogfight)';
    titleOdds = '+1500 (Longshot)';
    winProbability = 36;
  } else if (overallScore >= 35) {
    projectedFinish = '8th – 9th (Cellar Battle)';
    titleOdds = '+3800 (Extreme Longshot)';
    winProbability = 18;
  }

  // 4. Style Profile Tag
  let styleProfile = 'Calculated Balance';
  if (picked.length <= 3) styleProfile = 'Lone Star Reliance';
  else if (counts.BAT >= counts.BOWL + 2) styleProfile = 'High-Octane Boundary Fire';
  else if (counts.BOWL >= counts.BAT + 2) styleProfile = 'Defensive Stranglehold';
  else if (counts.AR >= 3) styleProfile = 'Total All-Round Cricket';

  // 5. Rich Tactical Highlights (Strengths, Critical Warnings, Action Notes)
  const tacticalHighlights: TacticalHighlight[] = [];
  if (counts.WK === 0) {
    tacticalHighlights.push({
      type: 'critical',
      tag: '🧤 GLOVEWORK EMERGENCY',
      title: 'Zero Wicketkeepers Signed',
      detail: 'No designated gloveman on the roster. Mandatory tournament regulations require at least 1 keeper behind the stumps.',
    });
  } else {
    tacticalHighlights.push({
      type: 'strength',
      tag: '🧤 GLOVEWORK SECURE',
      title: `${counts.WK} Specialist Wicketkeeper${counts.WK > 1 ? 's' : ''}`,
      detail: 'Clean handling behind the stumps paired with reliable middle-order batting capability.',
    });
  }

  if (counts.BOWL + counts.AR < 5) {
    tacticalHighlights.push({
      type: 'critical',
      tag: '🎯 BOWLING VOID',
      title: 'Thin Bowling Depth',
      detail: 'Lacks 20 overs of specialist pace and spin. Opposing top orders will exploit unprotected death overs.',
    });
  } else if (counts.BOWL >= 3 && counts.AR >= 2) {
    tacticalHighlights.push({
      type: 'strength',
      tag: '🔥 MULTI-PHASE ARSENAL',
      title: 'Deep 3-Phase Bowling Rotation',
      detail: 'Equipped with powerplay swing, middle-overs squeeze, and pinpoint death yorkers.',
    });
  }

  if (picked.length < 11) {
    const missing = 11 - picked.length;
    tacticalHighlights.push({
      type: 'critical',
      tag: '⚡ INCOMPLETE PLAYING XI',
      title: `${missing} Matchday Spot${missing === 1 ? '' : 's'} Vacant`,
      detail: `Currently fielding only ${picked.length} of 11 starters required for matchday competition.`,
    });
  }

  if (topBuy && topBuy.rating >= 90) {
    tacticalHighlights.push({
      type: 'strength',
      tag: '👑 MARQUEE CORNERSTONE',
      title: `${topBuy.name} (${topBuy.rating} OVR)`,
      detail: `Acquired for ${formatLakhsToCrores(topBuy.priceLakhs)}. Elite anchor with proven match-winning pedigree.`,
    });
  }

  if (counts.AR >= 2) {
    tacticalHighlights.push({
      type: 'strength',
      tag: '⚖️ DUAL IMPACT CORE',
      title: `${counts.AR} Dynamic All-Rounders`,
      detail: 'Extends batting down to No. 8 while unlocking flexible sixth and seventh bowling options.',
    });
  }

  if (underMinSpend) {
    tacticalHighlights.unshift({
      type: 'critical',
      tag: `💸 ${MIN_PURSE_SPEND_PCT}% SPEND FLOOR VIOLATION`,
      title: `${formatLakhsToCrores(unspentPenaltyLakhs)} Below Min Spend`,
      detail: `Spent ${spentPct}% (${formatLakhsToCrores(spentLakhs)} of ${formatLakhsToCrores(minRequiredSpendLakhs)} required). Under IPL rules, unspent balance below the 75% floor is forfeited.`,
    });
  } else if (team.purseLakhs > team.initialPurseLakhs * 0.4 && players.length < 12) {
    tacticalHighlights.push({
      type: 'watch',
      tag: '💰 UNTAPPED WAR CHEST',
      title: `${formatLakhsToCrores(team.purseLakhs)} Left in Purse`,
      detail: `${Math.round((team.purseLakhs / team.initialPurseLakhs) * 100)}% of initial purse unused. Significant financial firepower remaining on the table.`,
    });
  }

  // 6. Visual Vacancy Slots for Incomplete Starting XI
  const vacantSlots: VacantLineupSlot[] = [];
  if (picked.length < 11) {
    const neededRoles: ('WK' | 'BAT' | 'AR' | 'BOWL')[] = [];
    if (counts.WK === 0) neededRoles.push('WK');
    const needBat = Math.max(0, 3 - counts.BAT);
    for (let i = 0; i < needBat; i++) neededRoles.push('BAT');
    const needAR = Math.max(0, 2 - counts.AR);
    for (let i = 0; i < needAR; i++) neededRoles.push('AR');
    const needBowl = Math.max(0, 3 - counts.BOWL);
    for (let i = 0; i < needBowl; i++) neededRoles.push('BOWL');
    while (neededRoles.length < 11 - picked.length) {
      neededRoles.push('BAT');
    }

    const roleLabels: Record<'WK' | 'BAT' | 'AR' | 'BOWL', string> = {
      WK: 'Wicketkeeper Specialist',
      BAT: 'Top-Order Specialist Batter',
      AR: 'Impact All-Rounder',
      BOWL: 'Strike Bowler / Yorker Specialist',
    };

    neededRoles.slice(0, 11 - picked.length).forEach((r, idx) => {
      vacantSlots.push({
        slotNumber: picked.length + idx + 1,
        roleNeeded: r,
        label: roleLabels[r],
      });
    });
  }

  return {
    overallScore,
    grade,
    gradeTierLabel,
    personaTitle,
    scoutVerdict,
    projectedFinish,
    winProbability,
    titleOdds,
    styleProfile,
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
    tacticalHighlights: tacticalHighlights.slice(0, 4),
    vacantSlots,
    spentLakhs,
    spentPct,
    minRequiredSpendLakhs,
    underMinSpend,
    unspentPenaltyLakhs,
    avgPriceLakhs,
    topBuy,
    bestValueBuy,
  };
}

