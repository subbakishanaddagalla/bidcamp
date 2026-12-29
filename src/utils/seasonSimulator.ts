import type {
  BoughtPlayer,
  ManualLineupConfig,
  TeamCode,
  TeamSlotState,
} from '../shared/types.ts';
import { evaluateTeamSquad } from './squadEvaluator.ts';

export interface SimMatch {
  id: string;
  stage: 'LEAGUE' | 'QUALIFIER 1' | 'ELIMINATOR' | 'QUALIFIER 2' | 'FINAL';
  teamA: TeamCode;
  teamB: TeamCode;
  scoreA: number;
  wktsA: number;
  oversA: string;
  scoreB: number;
  wktsB: number;
  oversB: string;
  winner: TeamCode;
  margin: string;
  mvpName: string;
  notes?: string[];
}

export interface StandingsRow {
  teamCode: TeamCode;
  played: number;
  won: number;
  lost: number;
  points: number;
  nrr: number;
  runsFor: number;
  runsAgainst: number;
}

export type VenueId = 'CHINNASWAMY' | 'CHEPAUK' | 'WANKHEDE' | 'EDEN';

export interface VenueProfile {
  id: VenueId;
  name: string;
  city: string;
  surface: string;
  batBonus: number;
  paceBonus: number;
  spinBonus: number;
  parScore: number;
}

export const VENUE_PROFILES: VenueProfile[] = [
  {
    id: 'CHINNASWAMY',
    name: 'M. Chinnaswamy Stadium',
    city: 'Bengaluru',
    surface: 'Flat batting deck · short boundaries',
    batBonus: 2.2,
    paceBonus: -0.6,
    spinBonus: -0.5,
    parScore: 198,
  },
  {
    id: 'CHEPAUK',
    name: 'MA Chidambaram Stadium',
    city: 'Chennai',
    surface: 'Turning spin track · rewards craft',
    batBonus: -0.8,
    paceBonus: 0.4,
    spinBonus: 2.4,
    parScore: 162,
  },
  {
    id: 'WANKHEDE',
    name: 'Wankhede Stadium',
    city: 'Mumbai',
    surface: 'True bounce · dew & powerplay pace',
    batBonus: 1.1,
    paceBonus: 1.8,
    spinBonus: -0.2,
    parScore: 184,
  },
  {
    id: 'EDEN',
    name: 'Eden Gardens',
    city: 'Kolkata',
    surface: 'Balanced deck · lightning outfield',
    batBonus: 0.8,
    paceBonus: 0.9,
    spinBonus: 0.9,
    parScore: 176,
  },
];

export interface SeasonTwist {
  id: string;
  teamCode: TeamCode;
  title: string;
  detail: string;
  ratingDelta: number;
  tone: 'positive' | 'negative';
}

export interface SuperOverBall {
  ballLabel: string;
  outcome: '0' | '1' | '2' | '3' | '4' | '6' | 'W';
  runs: number;
  isWicket: boolean;
  commentary: string;
}

export interface SuperOverInnings {
  teamCode: TeamCode;
  batterName: string;
  bowlerName: string;
  runs: number;
  wickets: number;
  balls: SuperOverBall[];
}

export interface SuperOverResult {
  venue: VenueProfile;
  first: SuperOverInnings;
  second: SuperOverInnings;
  winner: TeamCode;
  summary: string;
  clutchNote?: string;
}

export interface MiniSeriesResult {
  venue: VenueProfile;
  teamA: TeamCode;
  teamB: TeamCode;
  winsA: number;
  winsB: number;
  winner: TeamCode;
  matches: SimMatch[];
}

export interface SeasonResult {
  standings: StandingsRow[];
  playoffs: SimMatch[];
  leagueHighlights: SimMatch[];
  champion: TeamCode;
  runnerUp: TeamCode;
  orangeCap: { name: string; teamCode: TeamCode; runs: number; playerId: string };
  purpleCap: { name: string; teamCode: TeamCode; wickets: number; playerId: string };
  twists?: SeasonTwist[];
}

function getEffectiveXI(
  team: TeamSlotState,
  customLineup?: ManualLineupConfig
): {
  xi: BoughtPlayer[];
  bonus: number;
  captain: BoughtPlayer | null;
  impactPlayer: BoughtPlayer | null;
} {
  if (customLineup && customLineup.starterIds.length > 0) {
    const map = new Map(team.players.map((p) => [p.playerId, p]));
    const xi = customLineup.starterIds
      .map((id) => map.get(id))
      .filter((p): p is BoughtPlayer => Boolean(p));
    if (xi.length >= 6) {
      let bonus = 0;
      const captain = customLineup.captainId ? map.get(customLineup.captainId) ?? null : null;
      const impactPlayer = customLineup.impactPlayerId
        ? map.get(customLineup.impactPlayerId) ?? null
        : null;
      if (captain) bonus += 1.5;
      if (customLineup.viceCaptainId && map.has(customLineup.viceCaptainId)) bonus += 0.8;
      if (impactPlayer) bonus += 1.4;
      return { xi, bonus, captain, impactPlayer };
    }
  }
  const ev = evaluateTeamSquad(team);
  return {
    xi: ev.playingXI,
    bonus: 0,
    captain: ev.playingXI[0] ?? null,
    impactPlayer: null,
  };
}

function getTeamStrength(team: TeamSlotState, customLineup?: ManualLineupConfig): number {
  const { xi, bonus } = getEffectiveXI(team, customLineup);
  if (xi.length === 0) return 52;
  const avg = xi.reduce((s, p) => s + p.rating, 0) / xi.length;
  const completeness = Math.min(1, xi.length / 11);
  return avg * (0.72 + 0.28 * completeness) + bonus;
}

function simMatch(
  id: string,
  stage: SimMatch['stage'],
  teamA: TeamSlotState,
  teamB: TeamSlotState,
  strA: number,
  strB: number,
  runTracker: Map<string, { name: string; teamCode: TeamCode; runs: number }>,
  wktTracker: Map<string, { name: string; teamCode: TeamCode; wickets: number }>,
  xiA: BoughtPlayer[],
  xiB: BoughtPlayer[],
  opts?: {
    captainA?: BoughtPlayer | null;
    captainB?: BoughtPlayer | null;
    impactA?: BoughtPlayer | null;
    impactB?: BoughtPlayer | null;
  }
): SimMatch {
  const notes: string[] = [];
  const noiseA = (Math.random() - 0.5) * 34;
  const noiseB = (Math.random() - 0.5) * 34;

  let baseA = 148 + (strA - 72) * 1.65 + noiseA;
  let baseB = 148 + (strB - 72) * 1.65 + noiseB;

  // Impact Player mid-innings swap adds a tangible run/wicket swing
  if (opts?.impactA) {
    const boost = opts.impactA.role === 'BOWL' ? 6 : 11;
    baseA += boost;
    notes.push(`Impact Sub (${teamA.teamCode}): ${opts.impactA.name} swapped in mid-innings (+${boost} run swing).`);
  }
  if (opts?.impactB) {
    const boost = opts.impactB.role === 'BOWL' ? 6 : 11;
    baseB += boost;
    notes.push(`Impact Sub (${teamB.teamCode}): ${opts.impactB.name} swapped in mid-innings (+${boost} run swing).`);
  }

  let scoreA = Math.max(98, Math.min(242, Math.round(baseA)));
  let scoreB = Math.max(96, Math.min(244, Math.round(baseB)));

  // Captain composure / clutch boost in close chases
  const marginBeforeClutch = Math.abs(scoreA - scoreB);
  if (marginBeforeClutch <= 14) {
    if (opts?.captainB && scoreB < scoreA) {
      const clutch = Math.max(3, Math.round((opts.captainB.rating - 76) * 0.45) + 3);
      scoreB += clutch;
      notes.push(`Captain Clutch (${teamB.teamCode}): ${opts.captainB.name} kept calm in the close chase (+${clutch}).`);
    } else if (opts?.captainA && scoreA < scoreB) {
      const clutch = Math.max(3, Math.round((opts.captainA.rating - 76) * 0.45) + 3);
      scoreA += clutch;
      notes.push(`Captain Clutch (${teamA.teamCode}): ${opts.captainA.name} steadied the finish (+${clutch}).`);
    } else if (opts?.captainA && scoreA >= scoreB && marginBeforeClutch <= 8) {
      notes.push(`Captain Clutch (${teamA.teamCode}): ${opts.captainA.name} nailed the death-over field placements.`);
    } else if (opts?.captainB && scoreB >= scoreA && marginBeforeClutch <= 8) {
      notes.push(`Captain Clutch (${teamB.teamCode}): ${opts.captainB.name} closed out the tense chase.`);
    }
  }

  if (scoreB === scoreA) {
    scoreB += strB >= strA ? 1 : -1;
  }

  const wktsA = Math.max(2, Math.min(10, Math.round(5 + (200 - scoreA) / 26 + (Math.random() - 0.5) * 2)));
  const wktsB = Math.max(2, Math.min(10, Math.round(5 + (200 - scoreB) / 26 + (Math.random() - 0.5) * 2)));

  const winner = scoreA > scoreB ? teamA.teamCode : teamB.teamCode;
  const winnerXI = scoreA > scoreB ? xiA : xiB;
  const margin =
    scoreA > scoreB
      ? `${scoreA - scoreB} runs`
      : `${Math.max(1, 10 - wktsB)} wickets`;

  const oversA = wktsA === 10 ? `${18 + Math.floor(Math.random() * 2)}.${Math.floor(Math.random() * 5)}` : '20.0';
  const oversB =
    scoreB > scoreA
      ? `${17 + Math.floor(Math.random() * 3)}.${1 + Math.floor(Math.random() * 5)}`
      : wktsB === 10
        ? `${18 + Math.floor(Math.random() * 2)}.${Math.floor(Math.random() * 5)}`
        : '20.0';

  // Distribute runs & wickets to actual players for Orange / Purple Cap
  const distributeRuns = (xi: BoughtPlayer[], total: number, code: TeamCode) => {
    const batters = xi.filter((p) => p.role !== 'BOWL');
    const pool = batters.length >= 3 ? batters : xi;
    if (pool.length === 0) return;
    const star = pool[Math.floor(Math.random() * Math.min(4, pool.length))];
    const starRuns = Math.round(total * (0.24 + Math.random() * 0.22));
    const prev = runTracker.get(star.playerId);
    runTracker.set(star.playerId, {
      name: star.name,
      teamCode: code,
      runs: (prev?.runs ?? 0) + starRuns,
    });
  };
  const distributeWkts = (xi: BoughtPlayer[], totalWkts: number, code: TeamCode) => {
    const bowlers = xi.filter((p) => p.role === 'BOWL' || p.role === 'AR');
    const pool = bowlers.length >= 2 ? bowlers : xi;
    if (pool.length === 0) return;
    const star = pool[Math.floor(Math.random() * pool.length)];
    const w = Math.max(1, Math.min(4, Math.round(totalWkts * (0.25 + Math.random() * 0.25))));
    const prev = wktTracker.get(star.playerId);
    wktTracker.set(star.playerId, {
      name: star.name,
      teamCode: code,
      wickets: (prev?.wickets ?? 0) + w,
    });
  };

  distributeRuns(xiA, scoreA, teamA.teamCode);
  distributeRuns(xiB, scoreB, teamB.teamCode);
  distributeWkts(xiB, wktsA, teamB.teamCode);
  distributeWkts(xiA, wktsB, teamA.teamCode);

  const mvpName = winnerXI[0]?.name ?? winner;

  return {
    id,
    stage,
    teamA: teamA.teamCode,
    teamB: teamB.teamCode,
    scoreA,
    wktsA,
    oversA,
    scoreB,
    wktsB,
    oversB,
    winner,
    margin,
    mvpName,
    notes: notes.length > 0 ? notes : undefined,
  };
}

function generateMidSeasonTwists(
  teams: TeamSlotState[],
  strengthMap: Map<TeamCode, number>
): SeasonTwist[] {
  if (teams.length === 0) return [];
  const shuffled = [...teams].sort(() => Math.random() - 0.5);
  const picks = shuffled.slice(0, Math.min(3, shuffled.length));
  const templates: Array<{
    title: string;
    detail: (t: TeamSlotState) => string;
    delta: number;
    tone: 'positive' | 'negative';
  }> = [
    {
      title: 'Uncapped Breakout',
      detail: (t) => {
        const star = t.players.find((p) => p.rating <= 84) ?? t.players[0];
        return `${star ? star.name : 'A young prospect'} hits red-hot form for ${t.teamCode}.`;
      },
      delta: 2.6,
      tone: 'positive',
    },
    {
      title: 'Star Fitness Niggle',
      detail: (t) => {
        const star = [...t.players].sort((a, b) => b.rating - a.rating)[0];
        const depthBonus = t.players.length >= 16 ? ' Bench depth softens the blow.' : ' Thin bench gets exposed.';
        return `${star ? star.name : 'Key starter'} misses 2 matches.${depthBonus}`;
      },
      delta: -2.2,
      tone: 'negative',
    },
    {
      title: 'Death-Over Lock',
      detail: (t) => `${t.teamCode} bowlers master yorkers under lights, tightening the final 4 overs.`,
      delta: 2.1,
      tone: 'positive',
    },
    {
      title: 'Powerplay Surge',
      detail: (t) => `${t.teamCode} openers start clearing the ropes consistently inside the powerplay.`,
      delta: 1.9,
      tone: 'positive',
    },
  ];

  return picks.map((team, idx) => {
    const tpl = templates[(idx + Math.floor(Math.random() * templates.length)) % templates.length];
    const effectiveDelta =
      tpl.tone === 'negative' && team.players.length >= 16 ? tpl.delta * 0.55 : tpl.delta;
    strengthMap.set(team.teamCode, (strengthMap.get(team.teamCode) ?? 72) + effectiveDelta);
    return {
      id: `twist-${team.teamCode}-${idx}`,
      teamCode: team.teamCode,
      title: tpl.title,
      detail: tpl.detail(team),
      ratingDelta: Number(effectiveDelta.toFixed(1)),
      tone: tpl.tone,
    };
  });
}

function getVenueAdjustedStrength(
  team: TeamSlotState,
  venue: VenueProfile,
  customLineup?: ManualLineupConfig
): number {
  const base = getTeamStrength(team, customLineup);
  const { xi } = getEffectiveXI(team, customLineup);
  const batCount = xi.filter((p) => p.role === 'BAT' || p.role === 'WK').length;
  const bowlCount = xi.filter((p) => p.role === 'BOWL' || p.role === 'AR').length;
  const venueEdge =
    (batCount >= 5 ? venue.batBonus * 0.6 : venue.batBonus * 0.25) +
    (bowlCount >= 5 ? (venue.paceBonus + venue.spinBonus) * 0.35 : 0);
  return base + venueEdge;
}

export function simulateSeason(
  teams: TeamSlotState[],
  userTeamCode?: TeamCode | null,
  userLineup?: ManualLineupConfig,
  includeTwists = false
): SeasonResult {
  const teamMap = new Map(teams.map((t) => [t.teamCode, t]));
  const strengthMap = new Map<TeamCode, number>();
  const xiMap = new Map<TeamCode, BoughtPlayer[]>();
  const capMap = new Map<TeamCode, BoughtPlayer | null>();
  const impactMap = new Map<TeamCode, BoughtPlayer | null>();
  const table = new Map<TeamCode, StandingsRow>();

  for (const t of teams) {
    const lineup = t.teamCode === userTeamCode ? userLineup : undefined;
    const eff = getEffectiveXI(t, lineup);
    strengthMap.set(t.teamCode, getTeamStrength(t, lineup));
    xiMap.set(t.teamCode, eff.xi);
    capMap.set(t.teamCode, eff.captain);
    impactMap.set(t.teamCode, eff.impactPlayer);
    table.set(t.teamCode, {
      teamCode: t.teamCode,
      played: 0,
      won: 0,
      lost: 0,
      points: 0,
      nrr: 0,
      runsFor: 0,
      runsAgainst: 0,
    });
  }

  const runTracker = new Map<string, { name: string; teamCode: TeamCode; runs: number }>();
  const wktTracker = new Map<string, { name: string; teamCode: TeamCode; wickets: number }>();
  const allLeague: SimMatch[] = [];

  const legs = teams.length <= 6 ? 2 : 1;
  let matchCounter = 1;
  for (let leg = 0; leg < legs; leg++) {
    for (let i = 0; i < teams.length; i++) {
      for (let j = i + 1; j < teams.length; j++) {
        const tA = leg === 0 ? teams[i] : teams[j];
        const tB = leg === 0 ? teams[j] : teams[i];
        const m = simMatch(
          `L${matchCounter++}`,
          'LEAGUE',
          tA,
          tB,
          strengthMap.get(tA.teamCode) ?? 70,
          strengthMap.get(tB.teamCode) ?? 70,
          runTracker,
          wktTracker,
          xiMap.get(tA.teamCode) ?? [],
          xiMap.get(tB.teamCode) ?? [],
          {
            captainA: capMap.get(tA.teamCode),
            captainB: capMap.get(tB.teamCode),
            impactA: impactMap.get(tA.teamCode),
            impactB: impactMap.get(tB.teamCode),
          }
        );
        allLeague.push(m);

        const rowA = table.get(tA.teamCode)!;
        const rowB = table.get(tB.teamCode)!;
        rowA.played++;
        rowB.played++;
        rowA.runsFor += m.scoreA;
        rowA.runsAgainst += m.scoreB;
        rowB.runsFor += m.scoreB;
        rowB.runsAgainst += m.scoreA;
        if (m.winner === tA.teamCode) {
          rowA.won++;
          rowA.points += 2;
          rowB.lost++;
        } else {
          rowB.won++;
          rowB.points += 2;
          rowA.lost++;
        }
      }
    }
  }

  const twists = includeTwists ? generateMidSeasonTwists(teams, strengthMap) : [];

  const standings = Array.from(table.values()).map((r) => ({
    ...r,
    nrr: Number(((r.runsFor - r.runsAgainst) / Math.max(1, r.played * 20)).toFixed(3)),
  }));
  standings.sort((a, b) => b.points - a.points || b.nrr - a.nrr);

  const optsFor = (a: TeamCode, b: TeamCode) => ({
    captainA: capMap.get(a),
    captainB: capMap.get(b),
    impactA: impactMap.get(a),
    impactB: impactMap.get(b),
  });

  const playoffs: SimMatch[] = [];
  const q1 = simMatch(
    'Q1',
    'QUALIFIER 1',
    teamMap.get(standings[0].teamCode)!,
    teamMap.get(standings[1].teamCode)!,
    strengthMap.get(standings[0].teamCode) ?? 75,
    strengthMap.get(standings[1].teamCode) ?? 75,
    runTracker,
    wktTracker,
    xiMap.get(standings[0].teamCode) ?? [],
    xiMap.get(standings[1].teamCode) ?? [],
    optsFor(standings[0].teamCode, standings[1].teamCode)
  );
  playoffs.push(q1);
  const q1Loser = q1.winner === q1.teamA ? q1.teamB : q1.teamA;

  let finalist2: TeamCode = q1Loser;
  if (standings.length >= 4) {
    const elim = simMatch(
      'ELIM',
      'ELIMINATOR',
      teamMap.get(standings[2].teamCode)!,
      teamMap.get(standings[3].teamCode)!,
      strengthMap.get(standings[2].teamCode) ?? 72,
      strengthMap.get(standings[3].teamCode) ?? 72,
      runTracker,
      wktTracker,
      xiMap.get(standings[2].teamCode) ?? [],
      xiMap.get(standings[3].teamCode) ?? [],
      optsFor(standings[2].teamCode, standings[3].teamCode)
    );
    playoffs.push(elim);

    const q2 = simMatch(
      'Q2',
      'QUALIFIER 2',
      teamMap.get(q1Loser)!,
      teamMap.get(elim.winner)!,
      strengthMap.get(q1Loser) ?? 74,
      strengthMap.get(elim.winner) ?? 74,
      runTracker,
      wktTracker,
      xiMap.get(q1Loser) ?? [],
      xiMap.get(elim.winner) ?? [],
      optsFor(q1Loser, elim.winner)
    );
    playoffs.push(q2);
    finalist2 = q2.winner;
  }

  const final = simMatch(
    'FINAL',
    'FINAL',
    teamMap.get(q1.winner)!,
    teamMap.get(finalist2)!,
    strengthMap.get(q1.winner) ?? 76,
    strengthMap.get(finalist2) ?? 76,
    runTracker,
    wktTracker,
    xiMap.get(q1.winner) ?? [],
    xiMap.get(finalist2) ?? [],
    optsFor(q1.winner, finalist2)
  );
  playoffs.push(final);

  const runnerUp = final.winner === final.teamA ? final.teamB : final.teamA;

  const orangeEntries = Array.from(runTracker.entries()).sort((a, b) => b[1].runs - a[1].runs);
  const purpleEntries = Array.from(wktTracker.entries()).sort((a, b) => b[1].wickets - a[1].wickets);

  const topOrange = orangeEntries[0];
  const topPurple = purpleEntries[0];

  const userMatches = allLeague.filter(
    (m) => m.teamA === userTeamCode || m.teamB === userTeamCode
  );
  const leagueHighlights = (userMatches.length > 0 ? userMatches : allLeague).slice(0, 6);

  return {
    standings,
    playoffs,
    leagueHighlights,
    champion: final.winner,
    runnerUp,
    orangeCap: topOrange
      ? { playerId: topOrange[0], ...topOrange[1] }
      : { playerId: 'none', name: '—', teamCode: final.winner, runs: 0 },
    purpleCap: topPurple
      ? { playerId: topPurple[0], ...topPurple[1] }
      : { playerId: 'none', name: '—', teamCode: final.winner, wickets: 0 },
    twists,
  };
}

function playSuperOverInnings(
  batTeam: TeamSlotState,
  bowlTeam: TeamSlotState,
  venue: VenueProfile,
  targetRuns?: number,
  captain?: BoughtPlayer | null
): SuperOverInnings {
  const batters = [...batTeam.players]
    .filter((p) => p.role !== 'BOWL')
    .sort((a, b) => b.rating - a.rating);
  const bowlers = [...bowlTeam.players]
    .filter((p) => p.role === 'BOWL' || p.role === 'AR')
    .sort((a, b) => b.rating - a.rating);

  const batter = captain ?? batters[0] ?? batTeam.players[0];
  const bowler = bowlers[0] ?? bowlTeam.players[0];
  const batterName = batter?.name ?? `${batTeam.teamCode} Opener`;
  const bowlerName = bowler?.name ?? `${bowlTeam.teamCode} Death Bowler`;

  const clutchBoost = captain ? 0.045 : 0;
  const edge =
    ((batter?.rating ?? 82) - (bowler?.rating ?? 82)) * 0.015 +
    venue.batBonus * 0.04 +
    clutchBoost;
  const balls: SuperOverBall[] = [];
  let runs = 0;
  let wickets = 0;

  for (let b = 1; b <= 6; b++) {
    if (wickets >= 2) break;
    if (typeof targetRuns === 'number' && runs >= targetRuns) break;

    const r = Math.random() - edge;
    let outcome: SuperOverBall['outcome'] = '1';
    let addRuns = 1;
    let isWicket = false;
    let commentary = '';

    if (r < 0.13) {
      outcome = 'W';
      addRuns = 0;
      isWicket = true;
      wickets += 1;
      commentary = `${bowlerName} strikes! Big breakthrough under pressure.`;
    } else if (r < 0.25) {
      outcome = '0';
      addRuns = 0;
      commentary = `Dot ball — ${bowlerName} nails the wide yorker.`;
    } else if (r < 0.46) {
      outcome = '1';
      addRuns = 1;
      commentary = `Drilled to deep cover for a quick single.`;
    } else if (r < 0.62) {
      outcome = '2';
      addRuns = 2;
      commentary = `Placed into the gap, sharp running for two.`;
    } else if (r < 0.82) {
      outcome = '4';
      addRuns = 4;
      commentary = `CRACKED! ${batterName} finds the rope past point!`;
    } else {
      outcome = '6';
      addRuns = 6;
      commentary = `MASSIVE! ${batterName} launches it deep into the stands at ${venue.city}!`;
    }

    runs += addRuns;
    balls.push({
      ballLabel: `0.${b}`,
      outcome,
      runs: addRuns,
      isWicket,
      commentary,
    });
  }

  return {
    teamCode: batTeam.teamCode,
    batterName,
    bowlerName,
    runs,
    wickets,
    balls,
  };
}

export function simulateSuperOver(
  teamA: TeamSlotState,
  teamB: TeamSlotState,
  venueId: VenueId,
  userTeamCode?: TeamCode | null,
  userLineup?: ManualLineupConfig
): SuperOverResult {
  const venue = VENUE_PROFILES.find((v) => v.id === venueId) ?? VENUE_PROFILES[0];
  const effA = getEffectiveXI(teamA, teamA.teamCode === userTeamCode ? userLineup : undefined);
  const effB = getEffectiveXI(teamB, teamB.teamCode === userTeamCode ? userLineup : undefined);

  const first = playSuperOverInnings(teamA, teamB, venue, undefined, effA.captain);
  const target = first.runs + 1;
  const second = playSuperOverInnings(teamB, teamA, venue, target, effB.captain);

  let winner: TeamCode = teamA.teamCode;
  let summary = '';
  if (second.runs > first.runs) {
    winner = teamB.teamCode;
    summary = `${teamB.teamCode} chased down ${target} with ${Math.max(0, 6 - second.balls.length)} ball(s) to spare!`;
  } else if (first.runs > second.runs) {
    winner = teamA.teamCode;
    summary = `${teamA.teamCode} defended ${first.runs} and won by ${first.runs - second.runs} run(s)!`;
  } else {
    const boundA = first.balls.filter((b) => b.outcome === '4' || b.outcome === '6').length;
    const boundB = second.balls.filter((b) => b.outcome === '4' || b.outcome === '6').length;
    winner = boundA >= boundB ? teamA.teamCode : teamB.teamCode;
    summary = `Scores tied on ${first.runs}! ${winner} wins on boundary count (${Math.max(boundA, boundB)} vs ${Math.min(boundA, boundB)}).`;
  }

  const winCap = winner === teamA.teamCode ? effA.captain : effB.captain;
  const clutchNote = winCap
    ? `Captain Composure: ${winCap.name} took the Super Over crunch moments for ${winner}.`
    : undefined;

  return { venue, first, second, winner, summary, clutchNote };
}

export function simulateMiniSeries(
  teamA: TeamSlotState,
  teamB: TeamSlotState,
  venueId: VenueId,
  games = 3,
  userTeamCode?: TeamCode | null,
  userLineup?: ManualLineupConfig
): MiniSeriesResult {
  const venue = VENUE_PROFILES.find((v) => v.id === venueId) ?? VENUE_PROFILES[0];
  const lineupA = teamA.teamCode === userTeamCode ? userLineup : undefined;
  const lineupB = teamB.teamCode === userTeamCode ? userLineup : undefined;
  const strA = getVenueAdjustedStrength(teamA, venue, lineupA);
  const strB = getVenueAdjustedStrength(teamB, venue, lineupB);
  const effA = getEffectiveXI(teamA, lineupA);
  const effB = getEffectiveXI(teamB, lineupB);
  const runTracker = new Map<string, { name: string; teamCode: TeamCode; runs: number }>();
  const wktTracker = new Map<string, { name: string; teamCode: TeamCode; wickets: number }>();

  const matches: SimMatch[] = [];
  let winsA = 0;
  let winsB = 0;
  const needed = Math.ceil(games / 2);

  for (let i = 1; i <= games; i++) {
    if (winsA >= needed || winsB >= needed) break;
    const m = simMatch(
      `S${i}`,
      i === games ? 'FINAL' : 'LEAGUE',
      teamA,
      teamB,
      strA,
      strB,
      runTracker,
      wktTracker,
      effA.xi,
      effB.xi,
      {
        captainA: effA.captain,
        captainB: effB.captain,
        impactA: effA.impactPlayer,
        impactB: effB.impactPlayer,
      }
    );
    matches.push(m);
    if (m.winner === teamA.teamCode) winsA++;
    else winsB++;
  }

  return {
    venue,
    teamA: teamA.teamCode,
    teamB: teamB.teamCode,
    winsA,
    winsB,
    winner: winsA >= winsB ? teamA.teamCode : teamB.teamCode,
    matches,
  };
}
