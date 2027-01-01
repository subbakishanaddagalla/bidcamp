import React from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Gavel,
  Grid3X3,
  HelpCircle,
  Info,
  Play,
  RotateCcw,
  Users,
  Zap,
} from 'lucide-react';
import type {
  AuctionFormat,
  Player,
  PlayerRole,
  PublicRoomSummary,
  SavedAuctionRecord,
  TeamCode,
} from '../shared/types.ts';
import { formatLakhsToCrores, ROLE_LABELS } from '../shared/types.ts';
import { TeamCrest } from './TeamCrest.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import type { AppView } from './Navbar.tsx';
import { PLAYERS } from '../data/players.ts';
import { DEFAULT_TEAM_ORDER, FRANCHISE_MAP } from '../data/teams.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { RoomCodeInput } from './RoomCodeInput.tsx';
import { PlayerShowdownSection } from './PlayerShowdownSection.tsx';
import { PursePlannerSection } from './PursePlannerSection.tsx';

const HERO_IMG = '/src/assets/images/stadium_hero_banner_1798376082559.jpg';

export interface MobileHomeFormatItem {
  format: AuctionFormat;
  num: string;
  title: string;
  shortTitle: string;
  count: number;
  unit: string;
  purse: string;
  duration: string;
  squad: string;
  blurb: string;
  stars: string;
  cta: string;
}

interface MobileHomeViewProps {
  publicRooms: PublicRoomSummary[];
  history: SavedAuctionRecord[];
  managerName?: string;
  onEditManagerName?: () => void;
  formats: MobileHomeFormatItem[];
  selectedFormat: AuctionFormat;
  onSelectFormat: (fmt: AuctionFormat) => void;
  startingSolo: boolean;
  onQuickSolo: (fmt: AuctionFormat) => Promise<void>;
  onOpenCreate: (fmt?: AuctionFormat) => void;
  onJoinRoomCode: (code: string) => void;
  onNavigate: (view: AppView) => void;
  highlightTeam: TeamCode;
  onSelectTeam: (code: TeamCode) => void;
  mockPlayer: Player;
  mockBidLakhs: number;
  mockBidCount: number;
  mockLeaderTeam: TeamCode;
  mockPulseKey: number;
  nextMockStep: number;
  onCycleSpotlight: (dir: -1 | 1) => void;
  onRaiseMockBid: () => void;
  onResetMockBid: () => void;
  onSelectMockPlayer: (player: Player) => void;
  roleFilter: 'ALL' | PlayerRole;
  onSelectRoleFilter: (role: 'ALL' | PlayerRole) => void;
  watchlistPlayers: Player[];
  onInspectPlayer?: (player: Player) => void;
}

const MOBILE_ROLE_FILTERS: { id: 'ALL' | PlayerRole; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'BAT', label: 'BAT' },
  { id: 'BOWL', label: 'BOWL' },
  { id: 'AR', label: 'AR' },
  { id: 'WK', label: 'WK' },
];

export const MobileHomeView: React.FC<MobileHomeViewProps> = ({
  publicRooms,
  history,
  managerName,
  onEditManagerName,
  formats,
  selectedFormat,
  onSelectFormat,
  startingSolo,
  onQuickSolo,
  onOpenCreate,
  onJoinRoomCode,
  onNavigate,
  highlightTeam,
  onSelectTeam,
  mockPlayer,
  mockBidLakhs,
  mockBidCount,
  mockLeaderTeam,
  mockPulseKey,
  nextMockStep,
  onCycleSpotlight,
  onRaiseMockBid,
  onResetMockBid,
  onSelectMockPlayer,
  roleFilter,
  onSelectRoleFilter,
  watchlistPlayers,
  onInspectPlayer,
}) => {
  const activeFormat = formats.find((f) => f.format === selectedFormat) ?? formats[0];
  const activeFranchise = FRANCHISE_MAP[highlightTeam];

  return (
    <div className="md:hidden pb-4">
      {/* === 1. COMPACT FULL-BLEED MOBILE HERO (Fits cleanly above the fold) === */}
      <section className="relative overflow-hidden border-b border-white/8 px-4 pb-5 pt-5">
        <div className="pointer-events-none absolute inset-0">
          <img
            src={HERO_IMG}
            alt="Floodlit cricket stadium"
            referrerPolicy="no-referrer"
            className="bc-ken-burns h-full w-full object-cover object-center opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#06090F]/75 via-[#06090F]/70 to-[#06090F]" />
          <div
            aria-hidden="true"
            className="bc-ambient-orb absolute -right-14 -top-10 h-48 w-48 rounded-full blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(var(--bc-spot-rgb), 0.36) 0%, transparent 72%)',
            }}
          />
        </div>

        <div className="relative z-10">
          {/* Greeting / Meta line */}
          <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
            <div className="min-w-0 truncate">
              {managerName ? (
                <>
                  Hi, <strong className="font-semibold text-white">{managerName}</strong>
                  {onEditManagerName && (
                    <button
                      type="button"
                      onClick={onEditManagerName}
                      className="cursor-pointer ml-2 font-semibold text-accent-text"
                    >
                      Edit
                    </button>
                  )}
                </>
              ) : (
                <span>{PLAYERS.length} players · 10 teams</span>
              )}
            </div>
            <span className="shrink-0 font-mono text-[11px] font-semibold text-stage-gold tabular-nums">
              {activeFormat.purse}
            </span>
          </div>

          {/* Punchy App Headline */}
          <h1 className="bc-rise font-display mt-3 text-[2.75rem] font-bold leading-[0.92] tracking-tight text-white">
            Build your champion XI.
          </h1>
          <p className="mt-1.5 text-[13px] leading-snug text-slate-300">
            Live IPL mock auctions · Created by{' '}
            <span className="font-medium text-white">Subba Kishan Addagalla</span>
          </p>

          {/* Primary Thumb CTA */}
          <button
            type="button"
            disabled={startingSolo}
            onClick={() => void onQuickSolo(selectedFormat)}
            className="bc-cta-shimmer bc-cta-glint cursor-pointer mt-4 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-[15px] font-bold text-accent-ink active:scale-[0.98] disabled:opacity-70"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>
              {startingSolo ? 'Opening table...' : `Play Solo · ${activeFormat.shortTitle}`}
            </span>
          </button>

          {/* Secondary Action */}
          <button
            type="button"
            onClick={() => onOpenCreate(selectedFormat)}
            className="cursor-pointer mt-2.5 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-white/20 bg-white/[0.08] px-4 text-xs font-semibold text-white backdrop-blur-sm active:scale-[0.98]"
          >
            <span>Host Private Room</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

          {/* Highlighted Room Code Entry */}
          <div className="mt-4">
            <RoomCodeInput
              onJoin={onJoinRoomCode}
              label="Have a room code?"
              compact
            />
          </div>
        </div>
      </section>

      {/* === 2. 2×2 QUICK LAUNCH TILES (Visible right below the fold edge) === */}
      <section className="px-4 pt-4">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('rooms')}
            className="cursor-pointer flex min-h-[62px] items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 text-left active:scale-[0.97]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
              <Users className="h-4.5 w-4.5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold text-white">Live Rooms</span>
              <span className="block text-[11px] text-slate-400 tabular-nums">
                {publicRooms.length} open now
              </span>
            </span>
          </button>

          <button
            type="button"
            disabled={startingSolo}
            onClick={() => void onQuickSolo('EXPRESS')}
            className="cursor-pointer flex min-h-[62px] items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 text-left active:scale-[0.97] disabled:opacity-60"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-soft text-gold">
              <Zap className="h-4.5 w-4.5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold text-white">Express 80</span>
              <span className="block text-[11px] text-slate-400">15m quick draft</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('grid')}
            className="cursor-pointer flex min-h-[62px] items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 text-left active:scale-[0.97]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] text-stage-highlight">
              <Grid3X3 className="h-4.5 w-4.5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold text-white">Cricket Grid</span>
              <span className="block text-[11px] text-slate-400">Daily 3×3</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('oddoneout')}
            className="cursor-pointer flex min-h-[62px] items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 text-left active:scale-[0.97]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-crimson-soft text-crimson-strong">
              <HelpCircle className="h-4.5 w-4.5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold text-white">Odd One Out</span>
              <span className="block text-[11px] text-slate-400">Trivia duel</span>
            </span>
          </button>
        </div>
      </section>

      {/* === 3. TEAM COLOR SWIPER === */}
      <section className="pt-5">
        <div className="flex items-center justify-between px-4 pb-2">
          <span className="text-xs font-semibold text-white">Pick your franchise vibe</span>
          <span className="text-[11px] text-muted">{activeFranchise.code}</span>
        </div>
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-4 pb-1 snap-x">
          {DEFAULT_TEAM_ORDER.map((code) => {
            const active = highlightTeam === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => onSelectTeam(code)}
                className={`cursor-pointer snap-start flex h-11 shrink-0 items-center gap-2 rounded-full border px-3 transition-all active:scale-95 ${
                  active
                    ? 'border-accent bg-accent-soft text-white'
                    : 'border-white/10 bg-white/[0.03] text-slate-300'
                }`}
              >
                <TeamCrest teamCode={code} size="xs" />
                <span className="font-mono text-xs font-semibold">{code}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* === 4. SWIPEABLE FORMAT DECK (Peek next card!) === */}
      <section className="pt-6">
        <div className="flex items-end justify-between px-4 pb-3">
          <h2 className="font-display text-3xl font-bold leading-none text-white">
            Auction formats
          </h2>
          <span className="text-[11px] text-muted">Swipe →</span>
        </div>

        <div className="no-scrollbar flex gap-3 overflow-x-auto px-4 pb-2 snap-x snap-mandatory">
          {formats.map((item) => {
            const active = item.format === selectedFormat;
            return (
              <div
                key={item.format}
                onClick={() => onSelectFormat(item.format)}
                className={`snap-start flex w-[78vw] max-w-[300px] shrink-0 flex-col justify-between rounded-2xl border p-4 transition-colors ${
                  active
                    ? 'border-accent/70 bg-gradient-to-br from-white/[0.09] to-white/[0.025]'
                    : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className={active ? 'font-semibold text-accent-text' : 'text-muted'}>
                      {item.num} · {item.duration}
                    </span>
                    <span className="font-mono font-bold text-gold">{item.purse}</span>
                  </div>
                  <div className="mt-2 font-display text-3xl font-bold leading-none text-white">
                    {item.title}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300 line-clamp-2">
                    {item.blurb}
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenCreate(item.format);
                    }}
                    className="cursor-pointer flex min-h-[40px] flex-1 items-center justify-center rounded-full bg-accent px-3 text-xs font-bold text-accent-ink active:scale-95"
                  >
                    Host
                  </button>
                  <button
                    type="button"
                    disabled={startingSolo}
                    onClick={(e) => {
                      e.stopPropagation();
                      void onQuickSolo(item.format);
                    }}
                    className="cursor-pointer flex min-h-[40px] flex-1 items-center justify-center rounded-full bg-white/10 px-3 text-xs font-semibold text-white active:scale-95 disabled:opacity-60"
                  >
                    Solo
                  </button>
                  <span className="shrink-0 pl-1 font-mono text-[11px] text-muted tabular-nums">
                    {item.count}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* === 5. INTERACTIVE POCKET MOCK-BID SIMULATOR === */}
      <section id="mobile-bid-block" className="scroll-mt-20 px-4 pt-6">
        <div className="rounded-2xl border border-white/12 bg-[#0a0f1a] p-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/8">
            <span className="text-xs font-semibold text-stage-highlight">Try a quick bid</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onCycleSpotlight(-1)}
                aria-label="Previous player"
                className="cursor-pointer flex h-9 w-9 items-center justify-center rounded-full bg-white/8 text-slate-300 active:scale-90"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onCycleSpotlight(1)}
                aria-label="Next player"
                className="cursor-pointer flex h-9 w-9 items-center justify-center rounded-full bg-white/8 text-slate-300 active:scale-90"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div key={mockPlayer.id} className="bc-swap-in mt-3.5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onInspectPlayer?.(mockPlayer)}
                className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
              >
                <PlayerAvatar
                  playerId={mockPlayer.id}
                  name={mockPlayer.name}
                  role={mockPlayer.role}
                  size="md"
                  className="shrink-0 ring-1 ring-white/15"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-display flex items-center gap-1.5 truncate text-2xl font-bold leading-none text-white group-hover:text-accent-text">
                    <span className="truncate">{mockPlayer.name}</span>
                    <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
                    {ROLE_LABELS[mockPlayer.role]} · {mockPlayer.rating} OVR ·{' '}
                    {mockPlayer.role === 'BOWL'
                      ? `${mockPlayer.stats.wickets} wkts`
                      : mockPlayer.role === 'AR'
                        ? `${mockPlayer.stats.runs.toLocaleString()} runs · ${mockPlayer.stats.wickets} wkts`
                        : `${mockPlayer.stats.runs.toLocaleString()} runs`}
                  </div>
                </div>
              </button>
              <div className="shrink-0 text-right">
                <div
                  key={mockPulseKey}
                  className="animate-bid-pulse font-display text-3xl font-bold leading-none text-stage-gold tabular-nums"
                >
                  {formatLakhsToCrores(mockBidLakhs)}
                </div>
                <div className="mt-1 inline-flex items-center gap-1">
                  <TeamCrest teamCode={mockLeaderTeam} size="xs" className="!h-4 !w-4 !rounded" />
                  <span className="font-mono text-[10px] font-bold text-slate-300">
                    {mockLeaderTeam}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3.5 flex items-center gap-2">
              <button
                type="button"
                onClick={onRaiseMockBid}
                className="bc-cta-shimmer cursor-pointer flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-accent text-sm font-bold text-accent-ink active:scale-[0.97]"
              >
                <Gavel className="h-4 w-4" />
                <span>
                  Raise +{formatLakhsToCrores(nextMockStep)}
                  {mockBidCount > 0 ? ` (${mockBidCount})` : ''}
                </span>
              </button>
              {mockBidCount > 0 && (
                <button
                  type="button"
                  onClick={onResetMockBid}
                  aria-label="Reset preview bid"
                  className="cursor-pointer flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/6 text-slate-300 active:scale-90"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* === 6. MARQUEE STARS CAROUSEL === */}
      <section className="pt-7">
        <div className="px-4">
          <h2 className="font-display text-3xl font-bold leading-none text-white">
            Marquee stars
          </h2>
          <div className="mt-2.5 flex items-center gap-4 text-xs">
            {MOBILE_ROLE_FILTERS.map((rf) => {
              const active = roleFilter === rf.id;
              return (
                <button
                  key={rf.id}
                  type="button"
                  data-active={active}
                  onClick={() => onSelectRoleFilter(rf.id)}
                  className={`bc-tab-underline cursor-pointer min-h-[32px] pb-1 font-semibold ${
                    active ? 'text-white' : 'text-muted'
                  }`}
                >
                  {rf.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="no-scrollbar mt-3.5 flex gap-3 overflow-x-auto px-4 pb-1 snap-x">
          {watchlistPlayers.map((p) => {
            const isSelected = mockPlayer.id === p.id;
            return (
              <div
                key={p.id}
                className={`relative snap-start flex w-[148px] shrink-0 flex-col rounded-2xl border p-3 ${
                  isSelected
                    ? 'border-accent bg-accent-soft'
                    : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onSelectMockPlayer(p)}
                    className="cursor-pointer text-left active:scale-[0.97]"
                  >
                    <PlayerAvatar playerId={p.id} name={p.name} role={p.role} size="sm" />
                  </button>
                  <div className="flex items-center gap-1">
                    <span className="font-mono text-sm font-bold text-white/50 tabular-nums">
                      {p.rating}
                    </span>
                    {onInspectPlayer && (
                      <button
                        type="button"
                        onClick={() => onInspectPlayer(p)}
                        aria-label={`View stats for ${p.name}`}
                        className="cursor-pointer rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-accent-text"
                      >
                        <Info className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => (onInspectPlayer ? onInspectPlayer(p) : onSelectMockPlayer(p))}
                  className="mt-2.5 cursor-pointer text-left active:scale-[0.98]"
                >
                  <div className="font-display truncate text-xl font-bold leading-tight text-white">
                    {p.name}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[11px] text-muted tabular-nums">
                    <span>{p.role}</span>
                    <span className="font-mono font-semibold text-gold">
                      {formatLakhsToCrores(p.basePriceLakhs)}
                    </span>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* === 6B. INTERACTIVE HEAD-TO-HEAD SHOWDOWN === */}
      <PlayerShowdownSection
        compact
        onSendToBlock={(p) => {
          onSelectMockPlayer(p);
          document.getElementById('mobile-bid-block')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }}
      />

      {/* === 6C. INTERACTIVE ₹120 CR PURSE PLANNER === */}
      <PursePlannerSection
        compact
        onSelectTargetPlayer={(p) => {
          onSelectMockPlayer(p);
          document.getElementById('mobile-bid-block')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }}
        onLaunchDraft={(fmt) => {
          void onQuickSolo(fmt);
        }}
      />

      {/* === 7. OPEN PUBLIC ROOMS (IF ANY) === */}
      {publicRooms.length > 0 && (
        <section className="px-4 pt-7">
          <div className="flex items-center justify-between pb-2">
            <h2 className="inline-flex items-center gap-1.5 font-display text-3xl font-bold leading-none text-white">
              <Flame className="h-5 w-5 text-accent-text" />
              Live tables
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('rooms')}
              className="cursor-pointer text-xs font-semibold text-accent-text"
            >
              See all →
            </button>
          </div>
          <div className="divide-y divide-white/10 border-y border-white/10">
            {publicRooms.slice(0, 3).map((room) => (
              <button
                key={room.roomId}
                type="button"
                onClick={() => onJoinRoomCode(room.roomId)}
                className="cursor-pointer flex w-full items-center justify-between gap-3 py-3.5 text-left active:bg-white/[0.04]"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-white">{room.roomName}</div>
                  <div className="text-xs text-muted tabular-nums">
                    {room.format} · {room.humanCount}/{room.teamCount} managers
                  </div>
                </div>
                <span className="shrink-0 text-xs font-bold text-accent-text">Join →</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* === 8. COMPACT YOUR RECORD (IF HISTORY EXISTS) === */}
      {history.length > 0 && (
        <section className="px-4 pt-7">
          <h2 className="font-display text-3xl font-bold leading-none text-white">
            Your record
          </h2>
          <div className="mt-3 grid grid-cols-3 gap-2 border-y border-white/10 py-3.5 text-center">
            <div>
              <AnimatedNumber
                value={history.length}
                className="font-display block text-3xl font-bold leading-none tabular-nums text-white"
              />
              <span className="mt-0.5 block text-[11px] text-muted">Played</span>
            </div>
            <div>
              <AnimatedNumber
                value={history.filter((r) => r.userRank === 1).length}
                className="font-display block text-3xl font-bold leading-none tabular-nums text-gold"
              />
              <span className="mt-0.5 block text-[11px] text-muted">Titles</span>
            </div>
            <div>
              <AnimatedNumber
                value={Math.max(...history.map((r) => r.userScore))}
                className="font-display block text-3xl font-bold leading-none tabular-nums text-accent-text"
              />
              <span className="mt-0.5 block text-[11px] text-muted">Best</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
