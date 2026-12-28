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
  type TeamCode,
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
    <section className="mt-8 rounded-xl border border-white/[0.08] bg-[#111A2E] p-4 sm:p-6">
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-lg bg-[#0B1120] p-1 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('simulator')}
            className={`cursor-pointer whitespace-nowrap rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'simulator'
                ? 'bg-[#18233C] text-[#F59E0B]'
                : 'text-[#94A3B8] hover:text-white'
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
                  ? 'bg-[#18233C] text-[#F59E0B]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Manual Playing XI ({starters.length}/11)
            </button>
          )}
        </div>

        {userTeam && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyText}
              className="cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.14] px-3.5 py-2 text-xs font-semibold text-[#CBD5E1] hover:bg-white/[0.05]"
            >
              {copiedSummary ? <Check className="h-3.5 w-3.5 text-[#10B981]" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedSummary ? 'Copied' : 'Copy XI'}
            </button>
            <button
              type="button"
              onClick={handleDownloadCard}
              className="cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#F59E0B]/50 bg-[#F59E0B]/12 px-3.5 py-2 text-xs font-semibold text-[#F59E0B] hover:bg-[#F59E0B] hover:text-[#0B1120]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Squad PNG
            </button>
          </div>
        )}
      </div>

      {/* SEASON SIMULATOR TAB */}
      {activeTab === 'simulator' && (
        <div className="mt-6">
          {!season ? (
            <div className="rounded-lg bg-[#0B1120] p-5 sm:p-8 text-center">
              <Trophy className="mx-auto h-10 w-10 text-[#F59E0B]" />
              <h3 className="font-display mt-3 text-3xl font-bold text-[#F8FAFC]">
                Simulate the Full Season
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#94A3B8]">
                Run a full league stage, Net Run Rate table, Qualifier 1, Eliminator, Qualifier 2,
                and Final using every franchise&apos;s auctioned Playing XI.
              </p>
              <button
                type="button"
                onClick={handleRunSeason}
                className="cursor-pointer mt-6 inline-flex items-center gap-2 rounded-md bg-[#F59E0B] px-6 py-3 text-sm font-bold text-[#0B1120] hover:bg-[#FBBF24]"
              >
                <Play className="h-4 w-4" />
                Simulate Season &amp; Playoffs
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Champion Banner */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#F59E0B]/40 bg-gradient-to-r from-[#F59E0B]/15 via-[#111A2E] to-[#0B1120] p-4 sm:p-6">
                <div className="flex items-center gap-4">
                  <TeamCrest teamCode={season.champion} size="lg" />
                  <div>
                    <div className="text-xs font-semibold text-[#F59E0B]">Season Champion</div>
                    <h3 className="font-display text-4xl font-bold text-[#F8FAFC]">
                      {FRANCHISE_MAP[season.champion].name}
                    </h3>
                    <div className="mt-0.5 text-xs text-[#CBD5E1]">
                      Runner-up: {FRANCHISE_MAP[season.runnerUp].name}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRunSeason}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-md border border-white/[0.18] px-4 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#F59E0B]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Simulate Again
                </button>
              </div>

              {/* Orange & Purple Caps */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#0B1120] p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <PlayerAvatar
                      playerId={season.orangeCap.playerId}
                      name={season.orangeCap.name}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F97316]">Orange Cap</div>
                      <div className="font-display truncate text-2xl font-bold text-[#F8FAFC]">
                        {season.orangeCap.name}
                      </div>
                      <div className="text-xs text-[#94A3B8]">{season.orangeCap.teamCode}</div>
                    </div>
                  </div>
                  <div className="tabular-nums shrink-0 font-mono text-xl sm:text-2xl font-bold text-[#F97316]">
                    {season.orangeCap.runs} runs
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#0B1120] p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <PlayerAvatar
                      playerId={season.purpleCap.playerId}
                      name={season.purpleCap.name}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#A855F7]">Purple Cap</div>
                      <div className="font-display truncate text-2xl font-bold text-[#F8FAFC]">
                        {season.purpleCap.name}
                      </div>
                      <div className="text-xs text-[#94A3B8]">{season.purpleCap.teamCode}</div>
                    </div>
                  </div>
                  <div className="tabular-nums shrink-0 font-mono text-xl sm:text-2xl font-bold text-[#A855F7]">
                    {season.purpleCap.wickets} wkts
                  </div>
                </div>
              </div>

              {/* League Table + Playoffs */}
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="min-w-0 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#0B1120] lg:col-span-7">
                  <table className="w-full min-w-[440px] text-left text-sm">
                    <thead className="border-b border-white/[0.07] text-xs text-[#94A3B8]">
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
                    <tbody className="divide-y divide-white/[0.05]">
                      {season.standings.map((row, idx) => (
                        <tr
                          key={row.teamCode}
                          className={idx < 4 ? 'bg-[#10B981]/[0.04]' : ''}
                        >
                          <td className="tabular-nums px-4 py-2.5 font-mono text-xs text-[#94A3B8]">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <TeamCrest teamCode={row.teamCode} size="xs" />
                              <span className="font-semibold text-[#F8FAFC]">
                                {row.teamCode}
                                {userTeam?.teamCode === row.teamCode && (
                                  <span className="ml-1.5 text-[11px] text-[#F59E0B]">You</span>
                                )}
                              </span>
                            </div>
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-center font-mono text-[#CBD5E1]">
                            {row.played}
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-center font-mono text-[#10B981]">
                            {row.won}
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-center font-mono text-[#94A3B8]">
                            {row.lost}
                          </td>
                          <td className="tabular-nums px-3 py-2.5 text-right font-mono text-xs text-[#CBD5E1]">
                            {row.nrr >= 0 ? `+${row.nrr.toFixed(3)}` : row.nrr.toFixed(3)}
                          </td>
                          <td className="tabular-nums px-4 py-2.5 text-right font-mono font-bold text-[#F59E0B]">
                            {row.points}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="min-w-0 space-y-3 lg:col-span-5">
                  <h4 className="font-display text-xl font-bold text-[#F8FAFC]">Playoff Results</h4>
                  {season.playoffs.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-lg border p-3.5 text-sm ${
                        m.stage === 'FINAL'
                          ? 'border-[#F59E0B]/50 bg-[#F59E0B]/10'
                          : 'border-white/[0.08] bg-[#0B1120]'
                      }`}
                    >
                      <div className="text-[11px] font-semibold text-[#F59E0B]">{m.stage}</div>
                      <div className="mt-1.5 flex items-center justify-between">
                        <span className={m.winner === m.teamA ? 'font-bold text-white' : 'text-[#94A3B8]'}>
                          {m.teamA}
                        </span>
                        <span className="tabular-nums font-mono text-xs text-[#CBD5E1]">
                          {m.scoreA}/{m.wktsA} ({m.oversA})
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between">
                        <span className={m.winner === m.teamB ? 'font-bold text-white' : 'text-[#94A3B8]'}>
                          {m.teamB}
                        </span>
                        <span className="tabular-nums font-mono text-xs text-[#CBD5E1]">
                          {m.scoreB}/{m.wktsB} ({m.oversB})
                        </span>
                      </div>
                      <div className="mt-1.5 text-xs text-[#10B981]">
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

      {/* MANUAL PLAYING XI BUILDER */}
      {activeTab === 'lineup' && userTeam && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="flex items-center justify-between text-xs text-[#94A3B8]">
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
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0B1120] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="tabular-nums w-5 font-mono text-xs text-[#64748B]">
                        {idx + 1}.
                      </span>
                      <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="xs" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#F8FAFC]">
                          {p.name}
                          {p.overseas && (
                            <span className="ml-1.5 text-[10px] text-[#F59E0B]">OS</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#94A3B8]">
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
                          isC ? 'bg-[#F59E0B] text-[#0B1120]' : 'bg-white/[0.06] text-[#94A3B8] hover:text-white'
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
                          isVC ? 'bg-[#38BDF8] text-[#0B1120]' : 'bg-white/[0.06] text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        VC
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        aria-label="Move up"
                        className="cursor-pointer rounded bg-white/[0.06] p-1 text-[#CBD5E1] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === starters.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        aria-label="Move down"
                        className="cursor-pointer rounded bg-white/[0.06] p-1 text-[#CBD5E1] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStarter(p.playerId)}
                        className="cursor-pointer rounded bg-white/[0.06] px-2 py-1 text-[11px] text-[#EF4444] hover:bg-[#EF4444]/15"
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
            <div className="text-xs text-[#94A3B8]">
              Bench &amp; Impact Player Pool ({benchPlayers.length})
            </div>
            <div className="mt-3 space-y-2">
              {benchPlayers.length === 0 ? (
                <p className="text-sm text-[#64748B]">All signed players are in your XI.</p>
              ) : (
                benchPlayers.map((p) => {
                  const isImpact = lineup.impactPlayerId === p.playerId;
                  const cannotAdd =
                    starters.length >= 11 || (p.overseas && starterOverseas >= 4);
                  return (
                    <div
                      key={p.playerId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#0B1120] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <PlayerAvatar playerId={p.playerId} name={p.name} role={p.role} size="xs" />
                        <div className="min-w-0">
                          <div className="truncate text-sm text-[#F8FAFC]">
                            {p.name} {p.overseas && <span className="text-[10px] text-[#F59E0B]">OS</span>}
                          </div>
                          <div className="text-[11px] text-[#94A3B8]">{p.role}</div>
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
                              ? 'bg-[#F59E0B] text-[#0B1120]'
                              : 'bg-white/[0.06] text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          {isImpact ? 'Impact' : 'Set Impact'}
                        </button>
                        <button
                          type="button"
                          disabled={cannotAdd}
                          onClick={() => handleToggleStarter(p.playerId)}
                          className="cursor-pointer rounded bg-[#10B981]/20 px-2.5 py-1 text-[11px] font-semibold text-[#10B981] disabled:opacity-35"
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
