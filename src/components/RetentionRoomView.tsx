import React, { useMemo, useState } from 'react';
import { Lock, Shield, Play, Check, Search } from 'lucide-react';
import { FRANCHISE_MAP } from '../data/teams.ts';
import { FRANCHISE_RETENTIONS, IPL_PLAYERS, PLAYER_MAP } from '../data/players.ts';
import {
  MAX_RETENTION_PICKS,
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
  onLockRetentions: () => void;
  onLeaveRoom: () => void;
}

export const RetentionRoomView: React.FC<RetentionRoomViewProps> = ({
  room,
  userTeam,
  isHost,
  onToggleRetentionPick,
  onLockRetentions,
  onLeaveRoom,
}) => {
  const [selectedTeamCode, setSelectedTeamCode] = useState<TeamCode>(
    userTeam?.teamCode ?? room.teams[0]?.teamCode ?? 'CSK'
  );
  const [search, setSearch] = useState('');

  const selectedTeam =
    room.teams.find((t) => t.teamCode === selectedTeamCode) ?? room.teams[0];
  const choicesMap = room.retentionChoices ?? {};
  const canEditSelected =
    Boolean(selectedTeam) &&
    ((userTeam && userTeam.teamCode === selectedTeam.teamCode) ||
      (isHost && selectedTeam.isAI));

  const pickedIds = choicesMap[selectedTeam.teamCode] ?? [];
  const otherPickedMap = useMemo(() => {
    const map = new Map<string, TeamCode>();
    for (const t of room.teams) {
      if (t.teamCode === selectedTeam.teamCode) continue;
      for (const id of choicesMap[t.teamCode] ?? []) {
        map.set(id, t.teamCode);
      }
    }
    return map;
  }, [room.teams, choicesMap, selectedTeam.teamCode]);

  const totalDeduction = pickedIds.reduce((sum, id, idx) => {
    const p = PLAYER_MAP[id];
    return sum + (p ? getRetentionSlabLakhs(idx, p.capped) : 0);
  }, 0);
  const remainingPurse = Math.max(0, room.settings.initialPurseLakhs - totalDeduction);
  const rtmCount = getRtmCardsForRetentions(
    pickedIds.length,
    room.settings.enableRtm,
    room.settings.format
  );

  const candidates = useMemo(() => {
    const presetIds = new Set(
      (FRANCHISE_RETENTIONS[selectedTeam.teamCode] ?? []).map((r) => r.playerId)
    );
    const q = search.trim().toLowerCase();
    const list = IPL_PLAYERS.filter((p) => {
      if (p.pool === 'WPL' || p.pool === 'LEGENDS') return false;
      const belongs =
        pickedIds.includes(p.id) ||
        presetIds.has(p.id) ||
        p.franchises.includes(selectedTeam.teamCode);
      if (!q && !belongs) return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.country.toLowerCase().includes(q) ||
          p.role.toLowerCase().includes(q)
        );
      }
      return true;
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

    return list.slice(0, 32);
  }, [selectedTeam.teamCode, pickedIds, search]);

  const totalRetainedLeague = room.teams.reduce(
    (s, t) => s + (choicesMap[t.teamCode]?.length ?? 0),
    0
  );

  return (
    <main className="mx-auto max-w-[1320px] px-4 pb-24 pt-5 sm:px-8 sm:pt-8">
      <div className="flex flex-col gap-4 border-b border-line pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-gold">
            Pre-Auction Strategy · Room {room.roomId}
          </div>
          <h1 className="font-display mt-1 text-3xl font-bold tracking-wide text-ink sm:text-5xl">
            Retention &amp; RTM Room
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted">
            Retain up to {MAX_RETENTION_PICKS} players per franchise using IPL slab deductions (₹18 Cr · ₹14 Cr · ₹11 Cr · ₹18 Cr, uncapped ₹4 Cr). Every unused slot converts into an RTM card before Lot 1 begins.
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
          {(isHost || room.teams.filter((t) => !t.isAI).length <= 1) ? (
            <button
              type="button"
              onClick={onLockRetentions}
              className="cursor-pointer inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink hover:bg-accent-hover active:scale-[0.98]"
            >
              <Play className="h-4 w-4" />
              <span>Lock Retentions &amp; Start ({totalRetainedLeague} kept)</span>
            </button>
          ) : (
            <span className="inline-flex min-h-[44px] items-center rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-muted">
              Waiting for host to lock retentions &amp; start Lot 1
            </span>
          )}
        </div>
      </div>

      {/* Franchise selector rail */}
      <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto pb-2">
        {room.teams.map((t) => {
          const active = t.teamCode === selectedTeam.teamCode;
          const picks = choicesMap[t.teamCode] ?? [];
          const ded = picks.reduce((sum, id, idx) => {
            const p = PLAYER_MAP[id];
            return sum + (p ? getRetentionSlabLakhs(idx, p.capped) : 0);
          }, 0);
          const isMine = userTeam?.teamCode === t.teamCode;
          return (
            <button
              key={t.teamCode}
              type="button"
              onClick={() => setSelectedTeamCode(t.teamCode)}
              className={`cursor-pointer shrink-0 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                active
                  ? 'border-accent bg-accent-soft'
                  : 'border-line bg-surface hover:border-input-line'
              }`}
            >
              <div className="flex items-center gap-2">
                <TeamCrest teamCode={t.teamCode} size="xs" />
                <span className="text-sm font-bold text-ink">{t.teamCode}</span>
                {isMine && (
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-accent-text">
                    You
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
            {!canEditSelected && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-subtle px-2.5 py-1 text-[11px] font-semibold text-muted">
                <Lock className="h-3 w-3" /> Read-only
              </span>
            )}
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
              const slabCost = p ? getRetentionSlabLakhs(idx, p.capped) : getRetentionSlabLakhs(idx, true);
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
                      <>
                        <PlayerAvatar playerId={p.id} name={p.name} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-ink">{p.name}</div>
                          <div className="text-[11px] text-muted">
                            {ROLE_LABELS[p.role]} · {p.capped ? 'Capped' : 'Uncapped'} · {p.rating} OVR
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-muted">
                        Open slot · Converts to RTM card if unused
                      </div>
                    )}
                  </div>
                  <div className="ml-2 flex shrink-0 items-center gap-2">
                    <span className="font-mono text-xs font-bold tabular-nums text-gold">
                      {formatLakhsToCrores(slabCost)}
                    </span>
                    {p && canEditSelected && (
                      <button
                        type="button"
                        onClick={() => onToggleRetentionPick(selectedTeam.teamCode, p.id)}
                        className="cursor-pointer rounded-lg border border-crimson/40 bg-crimson-soft px-2 py-1 text-[11px] font-semibold text-crimson-strong hover:bg-crimson/25"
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
                Showing {selectedTeam.teamCode} alumni &amp; presets. Search to include any IPL player.
              </p>
            </div>
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player..."
                className="min-h-[38px] w-full rounded-lg border border-input-line bg-canvas pl-9 pr-3 text-xs text-ink placeholder-placeholder focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 grid max-h-[460px] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
            {candidates.map((p) => {
              const isPicked = pickedIds.includes(p.id);
              const takenBy = otherPickedMap.get(p.id);
              const nextSlab = getRetentionSlabLakhs(pickedIds.length, p.capped);
              const disabled =
                !canEditSelected ||
                Boolean(takenBy) ||
                (!isPicked && (pickedIds.length >= MAX_RETENTION_PICKS || remainingPurse < nextSlab));

              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onToggleRetentionPick(selectedTeam.teamCode, p.id)}
                  className={`cursor-pointer flex items-center justify-between gap-2.5 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                    isPicked
                      ? 'border-accent bg-accent-soft'
                      : 'border-subtle bg-canvas hover:border-input-line'
                  }`}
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
                    ) : (
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-gold">
                        {formatLakhsToCrores(nextSlab)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
};
