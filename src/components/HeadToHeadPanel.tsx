import React, { useMemo, useState } from 'react';
import { Swords, RotateCcw } from 'lucide-react';
import { PLAYER_MAP } from '../data/players.ts';
import { FRANCHISE_MAP } from '../data/teams.ts';
import type { TeamCode, TeamSlotState } from '../shared/types.ts';
import { evaluateTeamSquad } from '../utils/squadEvaluator.ts';
import { TeamCrest } from './TeamCrest.tsx';

interface HeadToHeadPanelProps {
  teams: TeamSlotState[];
  defaultTeamA?: TeamCode;
  defaultTeamB?: TeamCode;
  enforceMin18Rule?: boolean;
}

interface MetricRow {
  label: string;
  a: number;
  b: number;
}

function isSpinner(playerId: string): boolean {
  const full = PLAYER_MAP[playerId];
  if (!full) return false;
  const s = `${full.bowlingStyle} ${full.specialty}`.toLowerCase();
  return (
    full.setId === 'SPINNERS' ||
    s.includes('spin') ||
    s.includes('legbreak') ||
    s.includes('offbreak') ||
    s.includes('orthodox') ||
    s.includes('chinaman')
  );
}

function computeTeamProfile(team: TeamSlotState, enforceMin18Rule: boolean) {
  const ev = evaluateTeamSquad(team, enforceMin18Rule);
  const xi = ev.playingXI;

  const avgOf = (arr: number[], fallback = 62) =>
    arr.length > 0 ? arr.reduce((s, v) => s + v, 0) / arr.length : fallback;

  const batters = xi.filter((p) => p.role === 'BAT' || p.role === 'WK');
  const pacers = xi.filter((p) => (p.role === 'BOWL' || p.role === 'AR') && !isSpinner(p.playerId));
  const spinners = team.players.filter((p) => (p.role === 'BOWL' || p.role === 'AR') && isSpinner(p.playerId));
  const overseasCount = xi.filter((p) => p.overseas).length;
  const overseasRatings = xi.filter((p) => p.overseas).map((p) => p.rating);
  const bench = team.players.filter((p) => !xi.some((x) => x.playerId === p.playerId));

  const scale = (v: number) => Math.max(25, Math.min(99, Math.round(v)));

  const powerplayBatting = scale(avgOf(batters.slice(0, 4).map((p) => p.rating), 58) + Math.min(6, batters.length));
  const deathBowling = scale(avgOf(pacers.map((p) => p.rating), 55) + Math.min(5, pacers.length * 1.4));
  const spinAttack = scale(avgOf(spinners.map((p) => p.rating), 52) + Math.min(7, spinners.length * 2.2));
  const overseasBalance = scale(
    avgOf(overseasRatings, 65) + (overseasCount === 4 ? 6 : overseasCount >= 2 ? 2 : -8)
  );
  const benchDepth = scale(
    50 + Math.min(34, bench.length * 4.5) + (bench.length > 0 ? (avgOf(bench.map((p) => p.rating), 70) - 68) * 0.7 : 0)
  );

  return {
    powerplayBatting,
    deathBowling,
    spinAttack,
    overseasBalance,
    benchDepth,
    overall: Math.round(
      (powerplayBatting * 0.24 +
        deathBowling * 0.24 +
        spinAttack * 0.18 +
        overseasBalance * 0.17 +
        benchDepth * 0.17) *
        10
    ) / 10,
  };
}

function runMonteCarlo(strA: number, strB: number, seed: number): { winsA: number; winsB: number } {
  let s = seed >>> 0;
  const nextRand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  let winsA = 0;
  for (let i = 0; i < 100; i++) {
    const scoreA = strA + (nextRand() - 0.5) * 28;
    const scoreB = strB + (nextRand() - 0.5) * 28;
    if (scoreA >= scoreB) winsA++;
  }
  return { winsA, winsB: 100 - winsA };
}

export const HeadToHeadPanel: React.FC<HeadToHeadPanelProps> = ({
  teams,
  defaultTeamA,
  defaultTeamB,
  enforceMin18Rule = false,
}) => {
  const initialA = defaultTeamA ?? teams[0]?.teamCode ?? 'CSK';
  const initialB =
    defaultTeamB && defaultTeamB !== initialA
      ? defaultTeamB
      : teams.find((t) => t.teamCode !== initialA)?.teamCode ?? teams[1]?.teamCode ?? 'MI';

  const [codeA, setCodeA] = useState<TeamCode>(initialA);
  const [codeB, setCodeB] = useState<TeamCode>(initialB);
  const [simSeed, setSimSeed] = useState(1337);

  const teamA = teams.find((t) => t.teamCode === codeA) ?? teams[0];
  const teamB = teams.find((t) => t.teamCode === codeB) ?? teams[1] ?? teams[0];

  const { metrics, profA, profB, prediction } = useMemo(() => {
    const pA = computeTeamProfile(teamA, enforceMin18Rule);
    const pB = computeTeamProfile(teamB, enforceMin18Rule);
    const rows: MetricRow[] = [
      { label: 'Powerplay Batting', a: pA.powerplayBatting, b: pB.powerplayBatting },
      { label: 'Death Bowling', a: pA.deathBowling, b: pB.deathBowling },
      { label: 'Spin Attack', a: pA.spinAttack, b: pB.spinAttack },
      { label: 'Overseas Balance', a: pA.overseasBalance, b: pB.overseasBalance },
      { label: 'Bench Depth', a: pA.benchDepth, b: pB.benchDepth },
    ];
    const pred = runMonteCarlo(pA.overall, pB.overall, simSeed + teamA.players.length * 31 + teamB.players.length * 17);
    return { metrics: rows, profA: pA, profB: pB, prediction: pred };
  }, [teamA, teamB, enforceMin18Rule, simSeed]);

  if (!teamA || !teamB) return null;
  const edgeTeam =
    prediction.winsA > prediction.winsB
      ? teamA.teamCode
      : prediction.winsB > prediction.winsA
        ? teamB.teamCode
        : null;

  return (
    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-6">
      <div className="flex flex-col gap-3 border-b border-subtle pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <Swords className="h-5 w-5 text-gold" />
          <div>
            <h3 className="font-display text-2xl font-bold text-ink">
              Head-to-Head Rival Comparison
            </h3>
            <p className="text-xs text-muted">
              5-category squad breakdown &amp; 100-match Monte Carlo prediction
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSimSeed((v) => v + 97)}
          className="cursor-pointer inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-input-line bg-canvas px-3.5 text-xs font-semibold text-ink hover:bg-subtle"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Re-run 100 Sims
        </button>
      </div>

      {/* Team Pickers */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-2.5 rounded-xl border border-subtle bg-canvas p-2.5">
          <TeamCrest teamCode={teamA.teamCode} size="sm" />
          <select
            value={codeA}
            onChange={(e) => setCodeA(e.target.value as TeamCode)}
            className="w-full bg-transparent text-sm font-bold text-ink focus:outline-none"
          >
            {teams.map((t) => (
              <option key={t.teamCode} value={t.teamCode} className="bg-surface text-ink">
                {t.teamCode} — {FRANCHISE_MAP[t.teamCode].name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl border border-subtle bg-canvas p-2.5">
          <TeamCrest teamCode={teamB.teamCode} size="sm" />
          <select
            value={codeB}
            onChange={(e) => setCodeB(e.target.value as TeamCode)}
            className="w-full bg-transparent text-sm font-bold text-ink focus:outline-none"
          >
            {teams.map((t) => (
              <option key={t.teamCode} value={t.teamCode} className="bg-surface text-ink">
                {t.teamCode} — {FRANCHISE_MAP[t.teamCode].name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Monte Carlo Split Banner */}
      <div className="mt-4 rounded-xl border border-gold/30 bg-canvas p-4">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-sky-300">
            {teamA.teamCode} · {prediction.winsA} wins ({profA.overall} OVR)
          </span>
          <span className="text-gold">
            {edgeTeam ? `${edgeTeam} favored` : 'Dead even'}
          </span>
          <span className="text-accent-text">
            {teamB.teamCode} · {prediction.winsB} wins ({profB.overall} OVR)
          </span>
        </div>
        <div className="mt-2.5 flex h-4 w-full overflow-hidden rounded-full bg-subtle">
          <div
            className="h-full bg-sky-400 transition-all duration-500"
            style={{ width: `${prediction.winsA}%` }}
          />
          <div
            className="h-full bg-accent transition-all duration-500"
            style={{ width: `${prediction.winsB}%` }}
          />
        </div>
      </div>

      {/* 5 Comparison Bars */}
      <div className="mt-5 space-y-3.5">
        {metrics.map((m) => {
          const total = Math.max(1, m.a + m.b);
          const pctA = Math.round((m.a / total) * 100);
          return (
            <div key={m.label}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className={`font-mono font-bold tabular-nums ${m.a >= m.b ? 'text-sky-300' : 'text-muted'}`}>
                  {m.a}
                </span>
                <span className="font-semibold text-ink">{m.label}</span>
                <span className={`font-mono font-bold tabular-nums ${m.b >= m.a ? 'text-accent-text' : 'text-muted'}`}>
                  {m.b}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div className="flex h-2.5 justify-end overflow-hidden rounded-l-full bg-canvas">
                  <div
                    className={`h-full rounded-l-full transition-all duration-300 ${m.a >= m.b ? 'bg-sky-400' : 'bg-sky-400/45'}`}
                    style={{ width: `${Math.min(100, Math.max(15, m.a))}%` }}
                    title={`${teamA.teamCode}: ${m.a} (${pctA}% share)`}
                  />
                </div>
                <div className="flex h-2.5 justify-start overflow-hidden rounded-r-full bg-canvas">
                  <div
                    className={`h-full rounded-r-full transition-all duration-300 ${m.b >= m.a ? 'bg-accent' : 'bg-accent/45'}`}
                    style={{ width: `${Math.min(100, Math.max(15, m.b))}%` }}
                    title={`${teamB.teamCode}: ${m.b}`}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
