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

export interface SeasonResult {
  standings: StandingsRow[];
  playoffs: SimMatch[];
  leagueHighlights: SimMatch[];
  champion: TeamCode;
  runnerUp: TeamCode;
  orangeCap: { name: string; teamCode: TeamCode; runs: number; playerId: string };
  purpleCap: { name: string; teamCode: TeamCode; wickets: number; playerId: string };
}

function getEffectiveXI(
  team: TeamSlotState,
  customLineup?: ManualLineupConfig
): { xi: BoughtPlayer[]; bonus: number } {
  if (customLineup && customLineup.starterIds.length > 0) {
    const map = new Map(team.players.map((p) => [p.playerId, p]));
    const xi = customLineup.starterIds
      .map((id) => map.get(id))
      .filter((p): p is BoughtPlayer => Boolean(p));
    if (xi.length >= 6) {
      let bonus = 0;
      if (customLineup.captainId && map.has(customLineup.captainId)) bonus += 1.5;
      if (customLineup.viceCaptainId && map.has(customLineup.viceCaptainId)) bonus += 0.8;
      if (customLineup.impactPlayerId && map.has(customLineup.impactPlayerId)) bonus += 1.4;
      return { xi, bonus };
    }
  }
  const ev = evaluateTeamSquad(team);
  return { xi: ev.playingXI, bonus: 0 };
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
  xiB: BoughtPlayer[]
): SimMatch {
  const noiseA = (Math.random() - 0.5) * 34;
  const noiseB = (Math.random() - 0.5) * 34;

  const baseA = 148 + (strA - 72) * 1.65 + noiseA;
  const baseB = 148 + (strB - 72) * 1.65 + noiseB;

  const scoreA = Math.max(98, Math.min(242, Math.round(baseA)));
  let scoreB = Math.max(96, Math.min(244, Math.round(baseB)));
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
  };
}

export function simulateSeason(
  teams: TeamSlotState[],
  userTeamCode?: TeamCode | null,
  userLineup?: ManualLineupConfig
): SeasonResult {
  const teamMap = new Map(teams.map((t) => [t.teamCode, t]));
  const strengthMap = new Map<TeamCode, number>();
  const xiMap = new Map<TeamCode, BoughtPlayer[]>();
  const table = new Map<TeamCode, StandingsRow>();

  for (const t of teams) {
    const lineup = t.teamCode === userTeamCode ? userLineup : undefined;
    strengthMap.set(t.teamCode, getTeamStrength(t, lineup));
    xiMap.set(t.teamCode, getEffectiveXI(t, lineup).xi);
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
          xiMap.get(tB.teamCode) ?? []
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

  const standings = Array.from(table.values()).map((r) => ({
    ...r,
    nrr: Number(((r.runsFor - r.runsAgainst) / Math.max(1, r.played * 20)).toFixed(3)),
  }));
  standings.sort((a, b) => b.points - a.points || b.nrr - a.nrr);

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
    xiMap.get(standings[1].teamCode) ?? []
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
      xiMap.get(standings[3].teamCode) ?? []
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
      xiMap.get(elim.winner) ?? []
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
    xiMap.get(finalist2) ?? []
  );
  playoffs.push(final);

  const runnerUp = final.winner === final.teamA ? final.teamB : final.teamA;

  const orangeEntries = Array.from(runTracker.entries()).sort((a, b) => b[1].runs - a[1].runs);
  const purpleEntries = Array.from(wktTracker.entries()).sort((a, b) => b[1].wickets - a[1].wickets);

  const topOrange = orangeEntries[0];
  const topPurple = purpleEntries[0];

  // Prioritize showing user's thrilling matches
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
  };
}
