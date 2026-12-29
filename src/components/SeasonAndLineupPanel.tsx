import React, { useMemo, useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Trophy,
  Download,
  Copy,
  Check,
  Play,
  RotateCcw,
} from 'lucide-react';
import { FRANCHISE_MAP } from '../data/teams.ts';
import {
  ROLE_LABELS,
  formatLakhsToCrores,
  type ManualLineupConfig,
  type TeamSlotState,
} from '../shared/types.ts';
import { evaluateTeamSquad } from '../utils/squadEvaluator.ts';
import { simulateSeason, type SeasonResult } from '../utils/seasonSimulator.ts';
import { buildSquadTextSummary, downloadSquadCardPng } from '../utils/squadCardExport.ts';
import { speakChampion } from '../utils/auctioneerVoice.ts';
import { playCrowdCheer } from '../utils/sound.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { TeamCrest } from './TeamCrest.tsx';

interface SeasonAndLineupPanelProps {
  teams: TeamSlotState[];
  userTeam: TeamSlotState | null;
  roomName: string;
  rankings: { team: TeamSlotState; eval: ReturnType<typeof evaluateTeamSquad> }[];
  voiceOn: boolean;
  enforceMin18Rule: boolean;
}

export const SeasonAndLineupPanel: React.FC<SeasonAndLineupPanelProps> = ({
  teams,
  userTeam,
  roomName,
  rankings,
  voiceOn,
  enforceMin18Rule,
}) => {
  const [activeTab, setActiveTab] = useState<'simulator' | 'lineup'>('simulator');
  const [season, setSeason] = useState<SeasonResult | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const initialAutoXI = useMemo(() => {
    if (!userTeam) return [];
    return evaluateTeamSquad(userTeam, enforceMin18Rule).playingXI.map((p) => p.playerId);
  }, [userTeam, enforceMin18Rule]);

  const [lineup, setLineup] = useState<ManualLineupConfig>(() => ({
    starterIds: initialAutoXI,
    captainId: initialAutoXI[0] ?? null,
    viceCaptainId: initialAutoXI[1] ?? null,
    impactPlayerId: null,
  }));

  const userRankIdx = userTeam
    ? rankings.findIndex((r) => r.team.teamCode === userTeam.teamCode)
    : -1;

  const starterSet = new Set(lineup.starterIds);
  const userPlayersMap = new Map((userTeam?.players ?? []).map((p) => [p.playerId, p]));
  const starters = lineup.starterIds
    .map((id) => userPlayersMap.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const benchPlayers = (userTeam?.players ?? []).filter((p) => !starterSet.has(p.playerId));
  const starterOverseas = starters.filter((p) => p.overseas).length;

  const handleToggleStarter = (playerId: string) => {
    const p = userPlayersMap.get(playerId);
    if (!p) return;
    setLineup((prev) => {
      if (prev.starterIds.includes(playerId)) {
        return {
          ...prev,
          starterIds: prev.starterIds.filter((id) => id !== playerId),
          captainId: prev.captainId === playerId ? null : prev.captainId,
          viceCaptainId: prev.viceCaptainId === playerId ? null : prev.viceCaptainId,
        };
      }
      if (prev.starterIds.length >= 11) return prev;
      const curOs = prev.starterIds.filter((id) => userPlayersMap.get(id)?.overseas).length;
      if (p.overseas && curOs >= 4) return prev;
      return {
        ...prev,
        starterIds: [...prev.starterIds, playerId],
        impactPlayerId: prev.impactPlayerId === playerId ? null : prev.impactPlayerId,
      };
    });
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    setLineup((prev) => {
      const next = [...prev.starterIds];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, starterIds: next };
    });
  };

  const handleRunSeason = () => {
    const qualified = rankings.filter((r) => !r.eval.disqualified).map((r) => r.team);
    const contenders = qualified.length >= 2 ? qualified : teams;
    const result = simulateSeason(
      contenders,
      userTeam && contenders.some((t) => t.teamCode === userTeam.teamCode)
        ? userTeam.teamCode
        : null,
      lineup
    );
    setSeason(result);
    playCrowdCheer();
    if (voiceOn) {
      speakChampion(result.champion);
    }
  };

  const handleDownloadCard = () => {
    if (!userTeam) return;
    downloadSquadCardPng(
      userTeam,
      userRankIdx >= 0 ? userRankIdx + 1 : 1,
      teams.length,
      roomName,
      lineup,
      enforceMin18Rule
    );
  };

  const handleCopyText = async () => {
    if (!userTeam) return;
    const text = buildSquadTextSummary(
      userTeam,
      userRankIdx >= 0 ? userRankIdx + 1 : 1,
      teams.length,
      lineup,
      enforceMin18Rule
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <section className="mt-8 rounded-2xl bg-surface p-4 shadow-[0_2px_12px_rgba(18,24,22,0.06)] sm:p-6">
      <div className="flex flex-col gap-4 border-b border-subtle pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-fit items-center gap-1 rounded-lg bg-subtle p-1">
          <button
            type="button"
            onClick={() => setActiveTab('simulator')}
            className={`cursor-pointer whitespace-nowrap rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'simulator'
                ? 'bg-surface text-ink shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            Season Simulator
          </button>
          {userTeam && (
            <button
              type="button"
              onClick={() => setActiveTab('lineup')}
              className={`cursor-pointer whitespace-nowrap rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'lineup'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Playing XI ({starters.length}/11)
            </button>
          )}
        </div>

        {userTeam && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyText}
              className="cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-input-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-canvas"
            >
              {copiedSummary ? <Check className="h-3.5 w-3.5 text-accent-text" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedSummary ? 'Copied' : 'Copy XI'}
            </button>
            <button
              type="button"
              onClick={handleDownloadCard}
              className="cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-accent-ink hover:bg-accent-hover"
            >
              <Download className="h-3.5 w-3.5" />
              Export Squad PNG
            </button>
          </div>
        )}
      </div>

      {activeTab === 'simulator' && (
        <div className="mt-6">
          {!season ? (
            <div className="rounded-xl bg-canvas p-6 text-center sm:p-8">
              <Trophy className="mx-auto h-10 w-10 text-gold" />
              <h3 className="font-display mt-3 text-3xl font-bold text-ink">
                Simulate the Full Season
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted">
                Run a full league stage, Net Run Rate table, Qualifier 1, Eliminator, Qualifier 2, and Final with every team&apos;s drafted Playing XI.
              </p>
              <button
                type="button"
                onClick={handleRunSeason}
                className="cursor-pointer mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
              >
                <Play className="h-4 w-4" />
                Simulate Season &amp; Playoffs
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-stage p-5 text-white sm:p-6">
                <div className="flex items-center gap-4">
                  <TeamCrest teamCode={season.champion} size="lg" />
                  <div>
                    <div className="text-xs font-semibold text-stage-gold">Season Champion</div>
                    <h3 className="font-display text-4xl font-bold text-white">
                      {FRANCHISE_MAP[season.champion].name}
                    </h3>
                    <div className="mt-0.5 text-xs text-stage-muted">
                      Runner-up: {FRANCHISE_MAP[season.runnerUp].name}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRunSeason}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/18"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Simulate Again
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FFF6ED] dark:bg-orange-500/15 p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <PlayerAvatar
                      playerId={season.orangeCap.playerId}
                      name={season.orangeCap.name}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#C2410C] dark:text-orange-300">Orange Cap</div>
                      <div className="font-display truncate text-2xl font-bold text-ink">
                        {season.orangeCap.name}
                      </div>
                      <div className="text-xs text-muted">{season.orangeCap.teamCode}</div>
                    </div>
                  </div>
                  <div className="tabular-nums shrink-0 font-mono text-xl font-bold text-[#C2410C] dark:text-orange-300 sm:text-2xl">
                    {season.orangeCap.runs} runs
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F5F3FF] dark:bg-violet-500/15 p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <PlayerAvatar
                      playerId={season.purpleCap.playerId}
                      name={season.purpleCap.name}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#6D28D9] dark:text-violet-300">Purple Cap</div>
                      <div className="font-display truncate text-2xl font-bold text-ink">
                        {season.purpleCap.name}
                      </div>
                      <div className="text-xs text-muted">{season.purpleCap.teamCode}</div>
                    </div>
                  </div>
                  <div className="tabular-nums shrink-0 font-mono text-xl font-bold text-[#6D28D9] dark:text-violet-300 sm:text-2xl">
                    {season.purpleCap.wickets} wkts
                  </div>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <div className="min-w-0 overflow-x-auto rounded-xl border border-subtle bg-surface lg:col-span-7">
                  <table className="w-full min-w-[440px] text-left text-sm">
                    <thead className="border-b border-subtle text-xs font-semibold text-muted">
                      <tr>
                        <th className="px-4 py-3">#</th>
                        <th className="px-4 py-3">Team</th>
                        <th className="px-3 py-3 text-center">P</th>
                        <th className="px-3 py-3 text-center">W</th>
                        <th className="px-3 py-3 text-center">L</th>
                        <th className="px-3 py-3 text-right">NRR</th>
                        <th className="px-4 py-3 text-right">Pts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-divider">
                      {season.standings.map((row, idx) => (
                        <tr
                          key={row.teamCode}
                          className={idx < 4 ? 'bg-accent-soft/60' : ''}
                        >
                          <td className="tabular-nums px-4 py-2.5 font-mono text-xs text-muted">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <TeamCrest teamCode={row.teamCode} size="xs" />
                              <span className="font-semibold text-ink">
                                {row.teamCode}
                                {userTeam?.teamCode === row.teamCode && (
                                  <span className="ml-1.5 text-[11px] font-semibold text-accent-text">You</span>
                                )}
                              </span>
                            </div>
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-center font-mono text-muted">
                            {row.played}
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-center font-mono font-semibold text-accent-text">
                            {row.won}
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-center font-mono text-muted">
                            {row.lost}
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-right font-mono text-xs text-muted">
                            {row.nrr >= 0 ? `+${row.nrr.toFixed(3)}` : row.nrr.toFixed(3)}
                          </td>
                          <td className="tabular-nums px-4 py-2.5 text-right font-mono font-bold text-ink">
                            {row.points}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="min-w-0 space-y-3 lg:col-span-5">
                  <h4 className="font-display text-xl font-bold text-ink">Playoff Results</h4>
                  {season.playoffs.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl border p-3.5 text-sm ${
                        m.stage === 'FINAL'
                          ? 'border-gold/40 bg-gold-soft'
                          : 'border-subtle bg-surface-alt'
                      }`}
                    >
                      <div className="text-[11px] font-semibold text-gold">{m.stage}</div>
                      <div className="mt-1.5 flex items-center justify-between">
                        <span className={m.winner === m.teamA ? 'font-bold text-ink' : 'text-muted'}>
                          {m.teamA}
                        </span>
                        <span className="tabular-nums font-mono text-xs text-muted">
                          {m.scoreA}/{m.wktsA} ({m.oversA})
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between">
                        <span className={m.winner === m.teamB ? 'font-bold text-ink' : 'text-muted'}>
                          {m.teamB}
                        </span>
                        <span className="tabular-nums font-mono text-xs text-muted">
                          {m.scoreB}/{m.wktsB} ({m.oversB})
                        </span>
                      </div>
                      <div className="mt-1.5 text-xs font-semibold text-accent-text">
                        {m.winner} won by {m.margin}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'lineup' && userTeam && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="flex items-center justify-between text-xs font-medium text-muted">
              <span>Batting Order ({starters.length}/11 starters)</span>
              <span>Overseas: {starterOverseas}/4</span>
            </div>
            <div className="mt-3 space-y-2">
              {starters.map((p, idx) => {
                const isC = lineup.captainId === p.playerId;
                const isVC = lineup.viceCaptainId === p.playerId;
                return (
                  <div
                    key={p.playerId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-surface-alt px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="tabular-nums w-5 font-mono text-xs text-muted">
                        {idx + 1}.
                      </span>
                      <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="xs" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-ink">
                          {p.name}
                          {p.overseas && (
                            <span className="ml-1.5 text-[10px] font-semibold text-gold">OS</span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted">
                          {ROLE_LABELS[p.role]} · {formatLakhsToCrores(p.priceLakhs)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setLineup((prev) => ({
                            ...prev,
                            captainId: isC ? null : p.playerId,
                            viceCaptainId: prev.viceCaptainId === p.playerId ? null : prev.viceCaptainId,
                          }))
                        }
                        className={`cursor-pointer rounded px-2 py-1 text-[11px] font-bold ${
                          isC ? 'bg-gold text-white' : 'bg-subtle text-muted hover:text-ink'
                        }`}
                      >
                        C
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLineup((prev) => ({
                            ...prev,
                            viceCaptainId: isVC ? null : p.playerId,
                            captainId: prev.captainId === p.playerId ? null : prev.captainId,
                          }))
                        }
                        className={`cursor-pointer rounded px-2 py-1 text-[11px] font-bold ${
                          isVC ? 'bg-accent text-accent-ink' : 'bg-subtle text-muted hover:text-ink'
                        }`}
                      >
                        VC
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        aria-label="Move up"
                        className="cursor-pointer rounded bg-subtle p-1 text-ink disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === starters.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        aria-label="Move down"
                        className="cursor-pointer rounded bg-subtle p-1 text-ink disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStarter(p.playerId)}
                        className="cursor-pointer rounded bg-crimson-soft px-2 py-1 text-[11px] font-semibold text-crimson hover:bg-crimson-soft"
                      >
                        Drop
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="text-xs font-medium text-muted">
              Bench &amp; Impact Pool ({benchPlayers.length})
            </div>
            <div className="mt-3 space-y-2">
              {benchPlayers.length === 0 ? (
                <p className="text-sm text-muted">All signed players are in your XI.</p>
              ) : (
                benchPlayers.map((p) => {
                  const isImpact = lineup.impactPlayerId === p.playerId;
                  const cannotAdd =
                    starters.length >= 11 || (p.overseas && starterOverseas >= 4);
                  return (
                    <div
                      key={p.playerId}
                      className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-surface-alt px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="xs" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-ink">
                            {p.name} {p.overseas && <span className="text-[10px] font-semibold text-gold">OS</span>}
                          </div>
                          <div className="text-[11px] text-muted">{p.role}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setLineup((prev) => ({
                              ...prev,
                              impactPlayerId: isImpact ? null : p.playerId,
                            }))
                          }
                          className={`cursor-pointer rounded px-2 py-1 text-[11px] font-semibold ${
                            isImpact
                              ? 'bg-gold text-white'
                              : 'bg-subtle text-muted hover:text-ink'
                          }`}
                        >
                          {isImpact ? 'Impact' : 'Set Impact'}
                        </button>
                        <button
                          type="button"
                          disabled={cannotAdd}
                          onClick={() => handleToggleStarter(p.playerId)}
                          className="cursor-pointer rounded bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent-text disabled:opacity-35"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
