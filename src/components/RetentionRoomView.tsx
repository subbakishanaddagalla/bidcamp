import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Unlock, Shield, Play, Check, Clock, Search, X, Info } from 'lucide-react';
import { FRANCHISE_MAP } from '../data/teams.ts';
import { FRANCHISE_RETENTIONS, IPL_PLAYERS, PLAYER_MAP } from '../data/players.ts';
import {
  MAX_CAPPED_RETENTIONS,
  MAX_RETENTION_PICKS,
  MAX_UNCAPPED_RETENTIONS,
  ROLE_LABELS,
  formatLakhsToCrores,
  getRetentionSlabLakhs,
  getRtmCardsForRetentions,
  type RoomState,
  type TeamCode,
  type TeamSlotState,
} from '../shared/types.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { TeamCrest } from './TeamCrest.tsx';

interface RetentionRoomViewProps {
  room: RoomState;
  userTeam: TeamSlotState | null;
  isHost: boolean;
  onToggleRetentionPick: (teamCode: TeamCode, playerId: string) => void;
  onConfirmRetention?: (teamCode: TeamCode, confirmed: boolean) => void;
  onLockRetentions: () => void;
  onLeaveRoom: () => void;
  onInspectPlayer?: (playerId: string) => void;
}

type PoolFilter = 'alumni' | 'uncapped' | 'all';

export const RetentionRoomView: React.FC<RetentionRoomViewProps> = ({
  room,
  userTeam,
  isHost,
  onToggleRetentionPick,
  onConfirmRetention,
  onLockRetentions,
  onLeaveRoom,
  onInspectPlayer,
}) => {
  const [selectedTeamCode, setSelectedTeamCode] = useState<TeamCode>(
    userTeam?.teamCode ?? room.teams[0]?.teamCode ?? 'CSK'
  );
  const [search, setSearch] = useState('');
  const [poolFilter, setPoolFilter] = useState<PoolFilter>('alumni');
  const didSyncUserTeamRef = useRef(Boolean(userTeam?.teamCode));

  // If the user's claimed franchise arrives after initial mount, jump straight to it
  useEffect(() => {
    if (userTeam?.teamCode && !didSyncUserTeamRef.current) {
      didSyncUserTeamRef.current = true;
      setSelectedTeamCode(userTeam.teamCode);
      return;
    }
    if (
      room.teams.length > 0 &&
      !room.teams.some((t) => t.teamCode === selectedTeamCode)
    ) {
      setSelectedTeamCode(userTeam?.teamCode ?? room.teams[0].teamCode);
    }
  }, [userTeam?.teamCode, room.teams, selectedTeamCode]);

  const selectedTeam =
    room.teams.find((t) => t.teamCode === selectedTeamCode) ?? room.teams[0];
  const choicesMap = useMemo(() => room.retentionChoices ?? {}, [room.retentionChoices]);
  const confirmedMap = useMemo(() => room.retentionConfirmed ?? {}, [room.retentionConfirmed]);
  const canEditSelected =
    Boolean(selectedTeam) &&
    ((userTeam && userTeam.teamCode === selectedTeam.teamCode) ||
      (isHost && selectedTeam.isAI));
  const selectedConfirmed = Boolean(
    selectedTeam && !selectedTeam.isAI && confirmedMap[selectedTeam.teamCode]
  );
  const canModifySelected = canEditSelected && !selectedConfirmed;

  const pickedIds = useMemo(
    () => (selectedTeam ? choicesMap[selectedTeam.teamCode] ?? [] : []),
    [choicesMap, selectedTeam]
  );

  const otherPickedMap = useMemo(() => {
    const map = new Map<string, TeamCode>();
    if (!selectedTeam) return map;
    for (const t of room.teams) {
      if (t.teamCode === selectedTeam.teamCode) continue;
      for (const id of choicesMap[t.teamCode] ?? []) {
        map.set(id, t.teamCode);
      }
    }
    return map;
  }, [room.teams, choicesMap, selectedTeam]);

  const computeRetentionCosts = (ids: string[]) => {
    let cappedIdx = 0;
    let total = 0;
    const perSlot: number[] = [];
    for (const id of ids) {
      const p = PLAYER_MAP[id];
      if (!p) {
        perSlot.push(0);
        continue;
      }
      const c = getRetentionSlabLakhs(cappedIdx, p.capped);
      total += c;
      perSlot.push(c);
      if (p.capped) cappedIdx++;
    }
    return { total, cappedCount: cappedIdx, uncappedCount: ids.length - cappedIdx, perSlot };
  };

  const pickedStats = computeRetentionCosts(pickedIds);
  const totalDeduction = pickedStats.total;
  const remainingPurse = Math.max(0, room.settings.initialPurseLakhs - totalDeduction);
  const rtmCount = getRtmCardsForRetentions(
    pickedIds.length,
    room.settings.enableRtm,
    room.settings.format
  );
  const maxRtmCap = room.settings.format === 'EXPRESS' ? 3 : MAX_RETENTION_PICKS;
  const humanTeams = useMemo(() => room.teams.filter((t) => !t.isAI), [room.teams]);
  const pendingHumanTeams = useMemo(
    () => humanTeams.filter((t) => !confirmedMap[t.teamCode]),
    [humanTeams, confirmedMap]
  );
  const readyHumanCount = humanTeams.length - pendingHumanTeams.length;
  const userConfirmed = Boolean(userTeam && confirmedMap[userTeam.teamCode]);
  const userPicksCount = userTeam ? (choicesMap[userTeam.teamCode]?.length ?? 0) : 0;
  const userRtmCount = getRtmCardsForRetentions(
    userPicksCount,
    room.settings.enableRtm,
    room.settings.format
  );
  const canLockRoom = isHost || humanTeams.length <= 1;

  const candidates = useMemo(() => {
    if (!selectedTeam) return [];
    const presetIds = new Set(
      (FRANCHISE_RETENTIONS[selectedTeam.teamCode] ?? []).map((r) => r.playerId)
    );
    const q = search.trim().toLowerCase();
    const list = IPL_PLAYERS.filter((p) => {
      if (p.pool === 'WPL' || p.pool === 'LEGENDS') return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.country.toLowerCase().includes(q) ||
          p.role.toLowerCase().includes(q) ||
          p.franchises.some((f) => f.toLowerCase().includes(q))
        );
      }
      if (poolFilter === 'uncapped') {
        return pickedIds.includes(p.id) || (!p.capped && !p.overseas);
      }
      if (poolFilter === 'all') {
        return true;
      }
      return (
        pickedIds.includes(p.id) ||
        presetIds.has(p.id) ||
        p.franchises.includes(selectedTeam.teamCode)
      );
    });

    list.sort((a, b) => {
      const ap = pickedIds.includes(a.id) ? 1 : 0;
      const bp = pickedIds.includes(b.id) ? 1 : 0;
      if (ap !== bp) return bp - ap;
      const ar = presetIds.has(a.id) ? 1 : 0;
      const br = presetIds.has(b.id) ? 1 : 0;
      if (ar !== br) return br - ar;
      return b.rating - a.rating;
    });

    return q ? list.slice(0, 80) : list.slice(0, 60);
  }, [selectedTeam, pickedIds, search, poolFilter]);

  const totalRetainedLeague = room.teams.reduce(
    (s, t) => s + (choicesMap[t.teamCode]?.length ?? 0),
    0
  );

  if (!selectedTeam) {
    return null;
  }

  return (
    <main className="bc-view-enter mx-auto max-w-[1560px] px-3.5 pb-32 pt-4 sm:px-8 sm:pt-8 md:pb-24">
      <div className="flex flex-col gap-4 border-b border-line pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-gold">
            Pre-Auction Strategy · Room {room.roomId}
          </div>
          <h1 className="font-display mt-1 text-3xl font-bold tracking-wide text-ink sm:text-5xl">
            Retention &amp; RTM Room
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted">
            Retain up to {MAX_RETENTION_PICKS} players per franchise (max {MAX_CAPPED_RETENTIONS} capped at ₹18/14/11/18/14 Cr · max {MAX_UNCAPPED_RETENTIONS} Indian uncapped at ₹4 Cr).
            {room.settings.enableRtm
              ? ` Unused slots convert into RTM cards (up to ${maxRtmCap} in ${room.settings.format}).`
              : ' RTM cards are disabled for this room.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="cursor-pointer min-h-[44px] rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-subtle"
          >
            Leave
          </button>

          {userTeam && onConfirmRetention && (!canLockRoom || humanTeams.length > 1) && (
            <button
              type="button"
              onClick={() => onConfirmRetention(userTeam.teamCode, !userConfirmed)}
              className={`cursor-pointer inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors active:scale-[0.98] ${
                userConfirmed
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : 'border-accent/50 bg-accent-soft text-accent-text hover:bg-accent/25'
              }`}
            >
              {userConfirmed ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>{userTeam.teamCode} Ready ✓ · Edit</span>
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  <span>
                    Confirm {userTeam.teamCode} ({userPicksCount} kept
                    {room.settings.enableRtm ? ` · ${userRtmCount} RTM` : ''})
                  </span>
                </>
              )}
            </button>
          )}

          {canLockRoom ? (
            <div className="flex flex-wrap items-center gap-2">
              {humanTeams.length > 1 && (
                <span
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold ${
                    pendingHumanTeams.length === 0
                      ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-400/45 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {pendingHumanTeams.length === 0 ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>All {humanTeams.length} Ready</span>
                    </>
                  ) : (
                    <>
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {readyHumanCount}/{humanTeams.length} Ready · Waiting on{' '}
                        {pendingHumanTeams.map((t) => t.teamCode).join(', ')}
                      </span>
                    </>
                  )}
                </span>
              )}
              <button
                type="button"
                onClick={onLockRetentions}
                className="bc-cta-shimmer cursor-pointer inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink hover:bg-accent-hover active:scale-[0.98]"
              >
                <Play className="h-4 w-4" />
                <span>Lock Retentions &amp; Start ({totalRetainedLeague} kept)</span>
              </button>
            </div>
          ) : (
            <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-muted">
              <Clock className="h-3.5 w-3.5 text-gold" />
              <span>
                {userConfirmed
                  ? pendingHumanTeams.length > 0
                    ? `Confirmed · Waiting on ${pendingHumanTeams.map((t) => t.teamCode).join(', ')} & host`
                    : 'All managers ready · Waiting for host to start Lot 1'
                  : 'Confirm your picks above when ready'}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Franchise selector rail — horizontal scroll on mobile, full grid on desktop so all 10 teams are visible */}
      <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto pb-2 md:grid md:grid-cols-5 md:overflow-visible md:pb-0">
        {room.teams.map((t) => {
          const active = t.teamCode === selectedTeam.teamCode;
          const picks = choicesMap[t.teamCode] ?? [];
          const ded = computeRetentionCosts(picks).total;
          const isMine = userTeam?.teamCode === t.teamCode;
          const teamReady = t.isAI || Boolean(confirmedMap[t.teamCode]);
          return (
            <button
              key={t.teamCode}
              type="button"
              data-cursor-glow
              onClick={() => setSelectedTeamCode(t.teamCode)}
              className={`bc-card-lift cursor-pointer shrink-0 rounded-xl border px-3.5 py-2.5 text-left ${
                active
                  ? 'border-accent bg-accent-soft'
                  : 'border-line bg-surface hover:border-input-line'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TeamCrest teamCode={t.teamCode} size="xs" />
                  <span className="text-sm font-bold text-ink">{t.teamCode}</span>
                  {isMine && (
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-accent-text">
                      You
                    </span>
                  )}
                </div>
                {t.isAI ? (
                  <span className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[9px] font-semibold text-muted">
                    AI
                  </span>
                ) : teamReady ? (
                  <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-300">
                    <Check className="h-2.5 w-2.5" /> Ready
                  </span>
                ) : (
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                    Picking…
                  </span>
                )}
              </div>
              <div className="mt-1 font-mono text-[11px] tabular-nums text-muted">
                {picks.length}/{MAX_RETENTION_PICKS} kept ·{' '}
                {formatLakhsToCrores(Math.max(0, room.settings.initialPurseLakhs - ded))} left
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Selected Franchise Retained Slabs */}
        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-subtle pb-4">
            <div className="flex items-center gap-3">
              <TeamCrest teamCode={selectedTeam.teamCode} size="md" />
              <div>
                <h2 className="font-display text-2xl font-bold text-ink">
                  {FRANCHISE_MAP[selectedTeam.teamCode].name}
                </h2>
                <div className="text-xs text-muted">
                  {selectedTeam.isAI
                    ? `AI Manager · ${isHost ? 'Host can adjust' : 'View only'}`
                    : `Managed by ${selectedTeam.managerName}`}
                </div>
              </div>
            </div>
            {!canEditSelected ? (
              <span className="inline-flex items-center gap-1 rounded-lg bg-subtle px-2.5 py-1 text-[11px] font-semibold text-muted">
                <Lock className="h-3 w-3" /> Read-only
              </span>
            ) : selectedConfirmed && onConfirmRetention ? (
              <button
                type="button"
                onClick={() => onConfirmRetention(selectedTeam.teamCode, false)}
                className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
              >
                <Unlock className="h-3 w-3" /> Locked · Edit
              </button>
            ) : null}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-canvas p-3">
              <div className="text-[11px] text-muted">Purse Left</div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-accent-text">
                {formatLakhsToCrores(remainingPurse)}
              </div>
            </div>
            <div className="rounded-xl bg-canvas p-3">
              <div className="text-[11px] text-muted">Deducted</div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink">
                {formatLakhsToCrores(totalDeduction)}
              </div>
            </div>
            <div className="rounded-xl bg-canvas p-3">
              <div className="flex items-center gap-1 text-[11px] text-muted">
                <Shield className="h-3 w-3 text-gold" /> RTM Cards
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-gold">
                {rtmCount}
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {Array.from({ length: MAX_RETENTION_PICKS }).map((_, idx) => {
              const id = pickedIds[idx];
              const p = id ? PLAYER_MAP[id] : null;
              const slabCost = p
                ? pickedStats.perSlot[idx]
                : getRetentionSlabLakhs(pickedStats.cappedCount, true);
              return (
                <div
                  key={idx}
                  className={`flex items-center justify-between rounded-xl border p-3 ${
                    p ? 'border-accent/40 bg-accent-soft/35' : 'border-dashed border-line bg-canvas/60'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="font-mono text-xs font-bold text-muted">#{idx + 1}</span>
                    {p ? (
                      <button
                        type="button"
                        onClick={() => onInspectPlayer?.(p.id)}
                        className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                      >
                        <PlayerAvatar playerId={p.id} name={p.name} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-ink transition-colors group-hover:text-accent-text">
                            {p.name}
                          </div>
                          <div className="text-[11px] text-muted">
                            {ROLE_LABELS[p.role]} · {p.capped ? 'Capped' : 'Uncapped'} · {p.rating} OVR
                          </div>
                        </div>
                      </button>
                    ) : (
                      <div className="text-xs text-muted">
                        {room.settings.enableRtm
                          ? 'Open slot · Converts to RTM card if unused'
                          : 'Open slot · Unused retention slot'}
                      </div>
                    )}
                  </div>
                  <div className="ml-2 flex shrink-0 items-center gap-2">
                    <span className="font-mono text-xs font-bold tabular-nums text-gold">
                      {formatLakhsToCrores(slabCost)}
                    </span>
                    {p && canModifySelected && (
                      <button
                        type="button"
                        onClick={() => onToggleRetentionPick(selectedTeam.teamCode, p.id)}
                        className="cursor-pointer min-h-[36px] rounded-lg border border-crimson/40 bg-crimson-soft px-3 py-1 text-xs font-semibold text-crimson-strong hover:bg-crimson/25 active:scale-95"
                      >
                        Drop
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Candidate Pool */}
        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 lg:col-span-7">
          <div className="flex flex-col gap-3 border-b border-subtle pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-ink">
                Retention Pool
              </h2>
              <p className="text-xs text-muted">
                {search.trim()
                  ? `Showing ${candidates.length} match${candidates.length === 1 ? '' : 'es'} across IPL.`
                  : poolFilter === 'alumni'
                    ? `Showing ${selectedTeam.teamCode} alumni & presets.`
                    : poolFilter === 'uncapped'
                      ? 'Showing Indian uncapped ₹4 Cr retention picks.'
                      : 'Showing top-rated IPL players across all franchises.'}
              </p>
            </div>
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player or team..."
                className="min-h-[42px] sm:min-h-[38px] w-full rounded-xl border border-input-line bg-canvas pl-9 pr-8 text-base sm:text-xs text-ink placeholder-placeholder focus:border-accent focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'alumni', label: `${selectedTeam.teamCode} Alumni` },
                { id: 'uncapped', label: 'Indian Uncapped (₹4 Cr)' },
                { id: 'all', label: 'All IPL' },
              ] as const
            ).map((tab) => {
              const active = !search.trim() && poolFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setPoolFilter(tab.id);
                    if (search) setSearch('');
                  }}
                  className={`cursor-pointer min-h-[38px] rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-accent bg-accent-soft text-accent-text'
                      : 'border-line bg-canvas text-muted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {candidates.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-line bg-canvas/50 px-4 py-10 text-center">
              <p className="text-sm font-semibold text-ink">No matching players found</p>
              <p className="mt-1 text-xs text-muted">
                Try another name, role, country, or clear your search filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPoolFilter('alumni');
                }}
                className="cursor-pointer mt-3 rounded-lg border border-input-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Reset Filter
              </button>
            </div>
          ) : (
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:max-h-[480px] lg:overflow-y-auto lg:pr-1">
              {candidates.map((p) => {
                const isPicked = pickedIds.includes(p.id);
                const takenBy = otherPickedMap.get(p.id);
                const nextSlab = getRetentionSlabLakhs(pickedStats.cappedCount, p.capped);
                const slotsFull = !isPicked && pickedIds.length >= MAX_RETENTION_PICKS;
                const foreignUncappedBlocked = !isPicked && !p.capped && p.overseas;
                const roleLimitHit =
                  !isPicked &&
                  !slotsFull &&
                  !foreignUncappedBlocked &&
                  ((p.capped && pickedStats.cappedCount >= MAX_CAPPED_RETENTIONS) ||
                    (!p.capped && pickedStats.uncappedCount >= MAX_UNCAPPED_RETENTIONS));
                const lowPurse =
                  !isPicked &&
                  !slotsFull &&
                  !foreignUncappedBlocked &&
                  !roleLimitHit &&
                  remainingPurse < nextSlab;
                const disabled =
                  !canModifySelected ||
                  Boolean(takenBy) ||
                  slotsFull ||
                  foreignUncappedBlocked ||
                  roleLimitHit ||
                  lowPurse;

                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 transition-colors ${
                      disabled ? 'opacity-45' : ''
                    } ${
                      isPicked
                        ? 'border-accent bg-accent-soft'
                        : 'border-subtle bg-canvas hover:border-input-line'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onToggleRetentionPick(selectedTeam.teamCode, p.id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2.5 text-left disabled:cursor-not-allowed"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <PlayerAvatar playerId={p.id} name={p.name} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-ink">{p.name}</div>
                          <div className="text-[11px] text-muted">
                            {ROLE_LABELS[p.role]} · {p.capped ? 'Capped' : 'Uncapped'} · {p.rating}
                          </div>
                          {takenBy && (
                            <div className="text-[10px] font-semibold text-crimson-strong">
                              Retained by {takenBy}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        {isPicked ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-accent px-2 py-1 text-[11px] font-bold text-accent-ink">
                            <Check className="h-3 w-3" /> Kept
                          </span>
                        ) : slotsFull ? (
                          <span className="font-mono text-[10px] font-semibold text-muted">
                            Max {MAX_RETENTION_PICKS}
                          </span>
                        ) : foreignUncappedBlocked ? (
                          <span className="font-mono text-[10px] font-semibold text-amber-400">
                            IND UC only
                          </span>
                        ) : roleLimitHit ? (
                          <span className="font-mono text-[10px] font-semibold text-amber-400">
                            {p.capped ? `Max ${MAX_CAPPED_RETENTIONS} Cap` : `Max ${MAX_UNCAPPED_RETENTIONS} UC`}
                          </span>
                        ) : lowPurse ? (
                          <span className="font-mono text-[10px] font-semibold text-crimson-strong">
                            Low purse
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] font-semibold tabular-nums text-gold">
                            {formatLakhsToCrores(nextSlab)}
                          </span>
                        )}
                      </div>
                    </button>
                    {onInspectPlayer && (
                      <button
                        type="button"
                        onClick={() => onInspectPlayer(p.id)}
                        aria-label={`View stats for ${p.name}`}
                        title="View career stats"
                        className="cursor-pointer shrink-0 rounded-lg p-1.5 text-muted transition-colors hover:bg-subtle hover:text-accent-text"
                      >
                        <Info className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Sticky Thumb-Zone CTA on Mobile */}
      {canLockRoom ? (
        <div className="pb-dock fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 px-3.5 pt-2.5 backdrop-blur-xl md:hidden">
          {humanTeams.length > 1 && (
            <div
              className={`mb-1.5 text-center text-[11px] font-semibold ${
                pendingHumanTeams.length === 0 ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {pendingHumanTeams.length === 0
                ? `All ${humanTeams.length} managers ready ✓`
                : `${readyHumanCount}/${humanTeams.length} Ready · Waiting on ${pendingHumanTeams.map((t) => t.teamCode).join(', ')}`}
            </div>
          )}
          <button
            type="button"
            onClick={onLockRetentions}
            className="bc-cta-shimmer cursor-pointer flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-bold text-accent-ink active:scale-[0.98]"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Lock &amp; Start Auction ({totalRetainedLeague} kept)</span>
          </button>
        </div>
      ) : userTeam && onConfirmRetention ? (
        <div className="pb-dock fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 px-3.5 pt-2.5 backdrop-blur-xl md:hidden">
          <button
            type="button"
            onClick={() => onConfirmRetention(userTeam.teamCode, !userConfirmed)}
            className={`cursor-pointer flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border px-5 text-sm font-bold active:scale-[0.98] ${
              userConfirmed
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                : 'bc-cta-shimmer border-transparent bg-accent text-accent-ink'
            }`}
          >
            {userConfirmed ? (
              <>
                <Check className="h-4 w-4" />
                <span>{userTeam.teamCode} Ready ✓ · Tap to Edit</span>
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                <span>Confirm {userTeam.teamCode} Retentions ({userPicksCount} kept)</span>
              </>
            )}
          </button>
        </div>
      ) : null}
    </main>
  );
};
