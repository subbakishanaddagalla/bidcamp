import React, { useEffect, useMemo, useState } from 'react';
import { MobileHomeView } from './MobileHomeView.tsx';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Gavel,
  Info,
  Play,
  RotateCcw,
  ShieldCheck,
  Shuffle,
} from 'lucide-react';
import type {
  AuctionFormat,
  AuctionSetId,
  Player,
  PlayerRole,
  PublicRoomSummary,
  SavedAuctionRecord,
  TeamCode,
} from '../shared/types.ts';
import {
  formatLakhsToCrores,
  getBidIncrementLakhs,
  ROLE_LABELS,
  SET_LABELS,
} from '../shared/types.ts';
import { TeamCrest } from './TeamCrest.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import type { AppView } from './Navbar.tsx';
import { IPL_PLAYERS, PLAYERS } from '../data/players.ts';
import { DEFAULT_TEAM_ORDER, FRANCHISE_MAP } from '../data/teams.ts';
import { useTheme } from '../theme/ThemeProvider.tsx';
import { ScrollReveal } from './ScrollReveal.tsx';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { RoomCodeInput } from './RoomCodeInput.tsx';
import { PlayerShowdownSection } from './PlayerShowdownSection.tsx';
import { PursePlannerSection } from './PursePlannerSection.tsx';
import { PlayerStatsModal } from './PlayerStatsModal.tsx';
import { SiteAnnouncementBar } from './SiteAnnouncementBar.tsx';
import type { SiteAnnouncement } from '../firebase/careerService.ts';

const HERO_IMG = '/src/assets/images/stadium_hero_banner_1798376082559.jpg';
const GAVEL_IMG = '/src/assets/images/auction_gavel_stage_1798376080968.jpg';
const GRID_IMG = '/src/assets/images/cricket_grid_feature_1798376082611.jpg';

const SPOTLIGHT_IDS = [
  'virat-kohli',
  'jasprit-bumrah',
  'rohit-sharma',
  'hardik-pandya',
  'rishabh-pant',
  'shreyas-iyer',
];

const ROLE_FILTERS: { id: 'ALL' | PlayerRole; label: string }[] = [
  { id: 'ALL', label: 'Top Rated' },
  { id: 'BAT', label: 'Batters' },
  { id: 'BOWL', label: 'Bowlers' },
  { id: 'AR', label: 'All-Rounders' },
  { id: 'WK', label: 'Keepers' },
];

interface HomeViewProps {
  publicRooms: PublicRoomSummary[];
  history: SavedAuctionRecord[];
  managerName?: string;
  announcement?: SiteAnnouncement | null;
  isSiteOwner?: boolean;
  onSaveAnnouncement?: (payload: { text: string; roomCode?: string; active: boolean }) => Promise<void>;
  onEditManagerName?: () => void;
  onQuickPlaySolo: (format: AuctionFormat) => Promise<void>;
  onOpenCreate: (format?: AuctionFormat) => void;
  onJoinRoomCode: (code: string) => void;
  onNavigate: (view: AppView) => void;
}

type SetTabId = Exclude<AuctionSetId, 'UNCAPPED' | 'ACCELERATED'>;

const AUCTION_SET_TABS: SetTabId[] = [
  'MARQUEE',
  'BATTERS',
  'ALL_ROUNDERS',
  'WICKETKEEPERS',
  'FAST_BOWLERS',
  'SPINNERS',
  'UNCAPPED_BAT',
  'UNCAPPED_AR',
  'UNCAPPED_WK',
  'UNCAPPED_FAST',
  'UNCAPPED_SPIN',
];

const IPL_RULES_SUMMARY: { title: string; detail: string }[] = [
  {
    title: '6 Retentions · 5 Cap / 2 IND UC',
    detail: 'Capped slabs at ₹18, ₹14, ₹11, ₹18, ₹14 Cr; Indian uncapped picks at ₹4 Cr.',
  },
  {
    title: '3-Stage RTM "One Final Hike"',
    detail: 'Original club signals RTM, highest bidder gets one hike, club matches or walks.',
  },
  {
    title: 'Official Bid Increment Slabs',
    detail: '+₹5L (<1 Cr), +₹10L (1–2 Cr), +₹20L (2–5 Cr), and +₹25L above ₹5 Cr.',
  },
  {
    title: 'Mini Auction ₹18 Cr Overseas Cap',
    detail: 'RTM disabled in Mini; any overseas bid above ₹18 Cr goes to BCCI Welfare Fund.',
  },
  {
    title: '75% Purse Spend Floor & Min 18',
    detail: 'Must spend at least ₹90 Cr on a ₹120 Cr cap and finish with 18+ players.',
  },
  {
    title: 'Team-Nominated Accelerated',
    detail: 'Franchises submit up to 5 unsold nominations each across Pass 1 and Pass 2.',
  },
];

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

export const HomeView: React.FC<HomeViewProps> = ({
  publicRooms,
  history,
  managerName,
  announcement = null,
  isSiteOwner = false,
  onSaveAnnouncement,
  onEditManagerName,
  onQuickPlaySolo,
  onOpenCreate,
  onJoinRoomCode,
  onNavigate,
}) => {
  const isDesktop = useIsDesktop();
  const { syncTeamAccent } = useTheme();
  const [startingSolo, setStartingSolo] = useState(false);
  const [selectedFormat, setSelectedFormat] = useState<AuctionFormat>('MEGA');
  const [highlightTeam, setHighlightTeam] = useState<TeamCode>('RCB');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL');
  const [activeSetTab, setActiveSetTab] = useState<SetTabId>('MARQUEE');
  const [statsPlayer, setStatsPlayer] = useState<Player | null>(null);

  // Interactive hero lot preview
  const defaultSpotlightPlayers = useMemo(() => {
    const picked = SPOTLIGHT_IDS.map((id) => IPL_PLAYERS.find((p) => p.id === id)).filter(
      (p): p is Player => Boolean(p)
    );
    return picked.length > 0 ? picked : IPL_PLAYERS.slice(0, 6);
  }, []);

  const [customMockPlayer, setCustomMockPlayer] = useState<Player | null>(null);
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const mockPlayer =
    customMockPlayer ?? defaultSpotlightPlayers[spotlightIndex % defaultSpotlightPlayers.length];

  const [mockBidLakhs, setMockBidLakhs] = useState<number>(mockPlayer?.basePriceLakhs ?? 200);
  const [mockBidCount, setMockBidCount] = useState(0);
  const [mockLeaderTeam, setMockLeaderTeam] = useState<TeamCode>('RCB');
  const [mockPulseKey, setMockPulseKey] = useState(0);

  const selectMockPlayer = (player: Player, nextIdx?: number) => {
    if (typeof nextIdx === 'number') {
      setCustomMockPlayer(null);
      setSpotlightIndex(nextIdx);
    } else {
      setCustomMockPlayer(player);
    }
    setMockBidLakhs(player.basePriceLakhs);
    setMockBidCount(0);
    setMockLeaderTeam(highlightTeam);
    setMockPulseKey((k) => k + 1);
  };

  const handleCycleSpotlight = (dir: -1 | 1) => {
    const len = defaultSpotlightPlayers.length;
    const nextIdx = (spotlightIndex + dir + len) % len;
    selectMockPlayer(defaultSpotlightPlayers[nextIdx], nextIdx);
  };

  const handleRaiseMockBid = () => {
    const step = getBidIncrementLakhs(mockBidLakhs);
    setMockBidLakhs((prev) => prev + step);
    setMockBidCount((c) => {
      const nextCount = c + 1;
      const idx =
        (DEFAULT_TEAM_ORDER.indexOf(highlightTeam) + nextCount) % DEFAULT_TEAM_ORDER.length;
      setMockLeaderTeam(nextCount === 1 ? highlightTeam : DEFAULT_TEAM_ORDER[idx]);
      return nextCount;
    });
    setMockPulseKey((k) => k + 1);
  };

  const handleResetMockBid = () => {
    setMockBidLakhs(mockPlayer.basePriceLakhs);
    setMockBidCount(0);
    setMockLeaderTeam(highlightTeam);
    setMockPulseKey((k) => k + 1);
  };

  const handleQuickSolo = async (formatToLaunch: AuctionFormat = selectedFormat) => {
    setStartingSolo(true);
    try {
      await onQuickPlaySolo(formatToLaunch);
    } finally {
      setStartingSolo(false);
    }
  };

  const formats: {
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
  }[] = [
    {
      format: 'MEGA',
      num: '01',
      title: 'Mega Auction',
      shortTitle: 'Mega',
      count: IPL_PLAYERS.length,
      unit: 'players',
      purse: '₹120 Cr',
      duration: '~75 min',
      squad: '11 sets · 6 retentions · 3-stage RTM',
      blurb:
        'Full 574-player IPL rebuild with up to 6 retentions, 3-stage One Final Hike RTM, live trades, and a full season simulation.',
      stars: 'Kohli · Bumrah · Rohit · Rashid · Hardik · Cummins',
      cta: 'Host Mega Auction',
    },
    {
      format: 'EXPRESS',
      num: '02',
      title: 'Express 80',
      shortTitle: 'Express',
      count: 84,
      unit: 'players',
      purse: '₹85 Cr',
      duration: '~15 min',
      squad: '6–12 squad · Quick table',
      blurb:
        'Headline marquee acts and match-winners—built for a fast evening auction with friends when nobody has an hour to spare.',
      stars: 'Suryakumar · Klaasen · Gill · Starc · Russell · Boult',
      cta: 'Host Express 80',
    },
    {
      format: 'MINI',
      num: '03',
      title: 'Mini Auction',
      shortTitle: 'Mini',
      count: 359,
      unit: 'players',
      purse: '₹42–72 Cr',
      duration: '~45 min',
      squad: 'Carryover cores · ₹18 Cr OS cap',
      blurb:
        'Real IPL Mini Auction: teams start with retained carryover cores, asymmetric ₹42–72 Cr purses, RTM disabled, and the ₹18 Cr overseas payout cap.',
      stars: 'Pant · Shreyas · Arshdeep · Chahal · Buttler · Pooran',
      cta: 'Host Mini Auction',
    },
    {
      format: 'LEGENDS',
      num: '04',
      title: 'All-Time Legends',
      shortTitle: 'Legends',
      count: 80,
      unit: 'icons',
      purse: '₹120 Cr',
      duration: '~18 min',
      squad: 'Vintage & modern greats',
      blurb:
        'Put Sachin, Warne, Lara, and Akram on the same table as ABD, Gayle, Malinga, and modern superstars.',
      stars: 'Sachin · Warne · ABD · Gayle · Malinga · Lara',
      cta: 'Host Legends Draft',
    },
    {
      format: 'WPL',
      num: '05',
      title: 'WPL Stars',
      shortTitle: 'WPL',
      count: 85,
      unit: 'stars',
      purse: '₹15 Cr',
      duration: '~15 min',
      squad: '5 teams · 15–18 squad · Max 6 OS',
      blurb:
        'Authentic 5-team ₹15 Cr WPL Auction with ₹10L–₹50L base slabs, ₹5L–₹20L bid increments, and an 85-player capped & uncapped pool.',
      stars: 'Mandhana · Perry · Harmanpreet · Mooney · Kerr · Sciver',
      cta: 'Host WPL Stars',
    },
  ];

  const watchlistPlayers = useMemo(() => {
    const pool =
      roleFilter === 'ALL' ? IPL_PLAYERS : IPL_PLAYERS.filter((p) => p.role === roleFilter);
    return [...pool].sort((a, b) => b.rating - a.rating).slice(0, 8);
  }, [roleFilter]);

  const setCounts = useMemo(() => {
    const counts = {} as Record<SetTabId, number>;
    for (const tab of AUCTION_SET_TABS) counts[tab] = 0;
    for (const p of IPL_PLAYERS) {
      const key = p.setId as SetTabId;
      if (key in counts) counts[key] += 1;
    }
    return counts;
  }, []);

  const activeSetPool = useMemo(() => {
    return IPL_PLAYERS.filter((p) => p.setId === activeSetTab).sort((a, b) => b.rating - a.rating);
  }, [activeSetTab]);

  const activeSetPlayers = useMemo(() => activeSetPool.slice(0, 9), [activeSetPool]);

  const activeSetSummary = useMemo(() => {
    const count = activeSetPool.length;
    if (count === 0) {
      return { count: 0, avgRating: 0, overseasCount: 0, cappedCount: 0, topBaseLakhs: 0 };
    }
    let ratingSum = 0;
    let overseasCount = 0;
    let cappedCount = 0;
    let topBaseLakhs = 0;
    for (const p of activeSetPool) {
      ratingSum += p.rating;
      if (p.overseas) overseasCount += 1;
      if (p.capped) cappedCount += 1;
      if (p.basePriceLakhs > topBaseLakhs) topBaseLakhs = p.basePriceLakhs;
    }
    return {
      count,
      avgRating: Math.round(ratingSum / count),
      overseasCount,
      cappedCount,
      topBaseLakhs,
    };
  }, [activeSetPool]);

  const activeFormat = formats.find((f) => f.format === selectedFormat) ?? formats[0];
  const nextMockStep = getBidIncrementLakhs(mockBidLakhs);
  const activeFranchise = FRANCHISE_MAP[highlightTeam];
  const pinnedOfficialRoom = publicRooms.find((r) => r.isOfficial && r.phase !== 'COMPLETED') ?? null;

  return (
    <main className="bc-view-enter pb-4 md:pb-24">
      {((announcement?.active && announcement.text.trim()) || isSiteOwner || pinnedOfficialRoom) && (
        <div className="mx-auto max-w-[1560px] space-y-2.5 px-4 pt-3 sm:px-8">
          {onSaveAnnouncement && (
            <SiteAnnouncementBar
              announcement={announcement}
              isSiteOwner={isSiteOwner}
              onSaveAnnouncement={onSaveAnnouncement}
              onJoinRoomCode={onJoinRoomCode}
            />
          )}
          {pinnedOfficialRoom && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/45 bg-gradient-to-r from-gold/14 via-surface to-surface px-4 py-2.5 text-xs">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex shrink-0 items-center gap-1 rounded border border-gold/45 bg-gold-soft px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold">
                  <ShieldCheck className="h-3 w-3" />
                  Official Live
                </span>
                <span className="truncate font-semibold text-ink">
                  {pinnedOfficialRoom.roomName}
                </span>
                <span className="hidden font-mono text-[11px] text-muted sm:inline">
                  {pinnedOfficialRoom.humanCount}/{pinnedOfficialRoom.teamCount} managers · {pinnedOfficialRoom.roomId}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onJoinRoomCode(pinnedOfficialRoom.roomId)}
                className="cursor-pointer inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-gold px-3 text-[11px] font-bold text-[#050811] hover:bg-gold/90"
              >
                <span>Join Tournament</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
      {!isDesktop && (
        <MobileHomeView
          publicRooms={publicRooms}
          history={history}
          managerName={managerName}
          onEditManagerName={onEditManagerName}
          formats={formats}
          selectedFormat={selectedFormat}
          onSelectFormat={setSelectedFormat}
          startingSolo={startingSolo}
          onQuickSolo={handleQuickSolo}
          onOpenCreate={onOpenCreate}
          onJoinRoomCode={onJoinRoomCode}
          onNavigate={onNavigate}
          highlightTeam={highlightTeam}
          onSelectTeam={(code) => {
            setHighlightTeam(code);
            setMockLeaderTeam(code);
            syncTeamAccent(code);
          }}
          mockPlayer={mockPlayer}
          mockBidLakhs={mockBidLakhs}
          mockBidCount={mockBidCount}
          mockLeaderTeam={mockLeaderTeam}
          mockPulseKey={mockPulseKey}
          nextMockStep={nextMockStep}
          onCycleSpotlight={handleCycleSpotlight}
          onRaiseMockBid={handleRaiseMockBid}
          onResetMockBid={handleResetMockBid}
          onSelectMockPlayer={(p) => selectMockPlayer(p)}
          roleFilter={roleFilter}
          onSelectRoleFilter={setRoleFilter}
          watchlistPlayers={watchlistPlayers}
          onInspectPlayer={(p) => setStatsPlayer(p)}
        />
      )}

      {/* Desktop / Tablet Full-Bleed Editorial Layout */}
      {isDesktop && (
      <div className="hidden md:block">
      {/* =================================================================
          1. FULL-BLEED EDITORIAL STADIUM HERO (Balanced 12-Col + 4-KPI Strip)
      ================================================================= */}
      <section className="relative overflow-hidden border-b border-white/10">
        {/* Background photography fading cleanly into canvas */}
        <div className="pointer-events-none absolute inset-0">
          <img
            src={HERO_IMG}
            alt="Floodlit cricket stadium at night"
            referrerPolicy="no-referrer"
            className="bc-ken-burns h-full w-full object-cover object-center opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#06090F] via-[#06090F]/76 to-[#06090F]/35" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#06090F] via-transparent to-[#06090F]/45" />
          <div
            aria-hidden="true"
            className="bc-ambient-orb absolute -right-24 top-4 h-[460px] w-[460px] rounded-full blur-[115px]"
            style={{
              background:
                'radial-gradient(circle, rgba(var(--bc-spot-rgb), 0.36) 0%, transparent 70%)',
            }}
          />
          <div aria-hidden="true" className="bc-hero-sweep" />
          <div aria-hidden="true" className="bc-grain absolute inset-0 opacity-70" />
        </div>

        <div className="relative z-10 mx-auto max-w-[1560px] px-6 pt-10 pb-8 lg:px-8 lg:pt-12 lg:pb-10">
          <div className="grid items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left 6 Cols: Editorial Statement + Quick Format Switch + Actions */}
            <div className="lg:col-span-6 flex flex-col justify-between">
              <div>
                <div className="bc-rise flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium tracking-wide text-stage-muted">
                  <span>{IPL_PLAYERS.length} IPL Players</span>
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                  <span>10 Franchises</span>
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                  <span>Real IPL 2025/26 Rules</span>
                  {managerName && (
                    <>
                      <span aria-hidden="true" className="text-white/25">
                        ·
                      </span>
                      <span>
                        Manager: <strong className="font-semibold text-white">{managerName}</strong>
                      </span>
                      {onEditManagerName && (
                        <button
                          type="button"
                          onClick={onEditManagerName}
                          className="cursor-pointer font-semibold text-accent-text hover:underline"
                        >
                          Edit
                        </button>
                      )}
                    </>
                  )}
                </div>

                <h1
                  className="bc-rise font-display mt-3.5 max-w-2xl text-[clamp(3.15rem,5.4vw,5.25rem)] font-bold leading-[0.9] tracking-tight text-white"
                  style={{ '--bc-delay': '60ms' } as React.CSSProperties}
                >
                  Build the squad everyone fears.
                </h1>

                <p
                  className="bc-rise mt-4 max-w-xl text-[15px] leading-relaxed text-slate-300/95"
                  style={{ '--bc-delay': '120ms' } as React.CSSProperties}
                >
                  Live multiplayer and AI IPL auctions across all {PLAYERS.length} players. Retain up
                  to 6 stars, trigger 3-stage RTM hikes, manage your ₹120 Cr cap, and simulate the full
                  season.
                </p>

                {/* Quick Format Selector right inside Hero */}
                <div
                  className="bc-rise mt-5 flex flex-wrap items-center gap-1.5"
                  style={{ '--bc-delay': '160ms' } as React.CSSProperties}
                >
                  {formats.map((f) => {
                    const isFmt = f.format === selectedFormat;
                    return (
                      <button
                        key={f.format}
                        type="button"
                        onClick={() => setSelectedFormat(f.format)}
                        className={`cursor-pointer whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                          isFmt
                            ? 'border-accent bg-accent-soft text-accent-text'
                            : 'border-white/12 bg-white/[0.04] text-slate-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {f.shortTitle}{' '}
                        <span className="font-mono opacity-75 tabular-nums">{f.count}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Primary Action Pair */}
                <div
                  className="bc-rise mt-6 flex flex-wrap items-center gap-3"
                  style={{ '--bc-delay': '200ms' } as React.CSSProperties}
                >
                  <button
                    type="button"
                    onClick={() => handleQuickSolo(selectedFormat)}
                    disabled={startingSolo}
                    className="bc-cta-shimmer bc-cta-glint cursor-pointer inline-flex min-h-[50px] items-center justify-center gap-2.5 whitespace-nowrap rounded-full bg-accent px-7 text-sm font-bold text-accent-ink hover:bg-accent-hover active:scale-[0.98] disabled:opacity-70"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>
                      {startingSolo
                        ? 'Opening table...'
                        : `Play Solo · ${activeFormat.shortTitle} (${activeFormat.purse})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenCreate(selectedFormat)}
                    className="group cursor-pointer inline-flex min-h-[50px] items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/25 bg-white/[0.06] px-6 text-sm font-semibold text-white backdrop-blur-sm transition-all duration-200 hover:border-white/50 hover:bg-white/[0.12] active:scale-[0.98]"
                  >
                    <span>Host Multiplayer Room</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </button>
                </div>
              </div>

              {/* Full-column Room Code Entry + Creator Credit */}
              <div
                className="bc-rise mt-6 flex flex-col gap-2.5 border-t border-white/10 pt-4"
                style={{ '--bc-delay': '240ms' } as React.CSSProperties}
              >
                <RoomCodeInput
                  onJoin={onJoinRoomCode}
                  label="Join a friend's table with a room code"
                  className="w-full"
                />

                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>
                    Created by <span className="font-medium text-white">Subba Kishan Addagalla</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('rooms')}
                    className="cursor-pointer font-semibold text-slate-300 hover:text-accent-text transition-colors"
                  >
                    Browse live lobbies →
                  </button>
                </div>
              </div>
            </div>

            {/* Right 6 Cols: Full-Width Broadcast Auction Stage Preview */}
            <div
              className="bc-rise lg:col-span-6 flex"
              style={{ '--bc-delay': '180ms' } as React.CSSProperties}
            >
              <div
                data-cursor-glow
                data-cursor-tilt
                data-tilt-max="2.5"
                className="relative flex w-full flex-col justify-between rounded-2xl border border-white/15 bg-[#090d16]/88 p-6 shadow-[0_32px_80px_rgba(0,0,0,0.65)] backdrop-blur-xl"
              >
                {/* Top team accent hairline */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full transition-colors duration-300"
                  style={{
                    background: 'linear-gradient(90deg, transparent, var(--bc-accent), transparent)',
                  }}
                />

                {/* Stage Header + Quick Star Selector */}
                <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3.5 text-xs">
                  <div className="min-w-0">
                    <span className="font-semibold tracking-wide text-white">
                      Interactive Auction Block
                    </span>
                    <span className="mx-2 text-white/25">·</span>
                    <span className="text-accent-text font-medium">
                      {mockPlayer ? SET_LABELS[mockPlayer.setId] : 'Marquee Set'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="hidden xl:flex items-center gap-1 mr-1">
                      {defaultSpotlightPlayers.map((sp, idx) => {
                        const isCurr = mockPlayer?.id === sp.id;
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            title={sp.name}
                            onClick={() => selectMockPlayer(sp, idx)}
                            className={`cursor-pointer rounded-full p-0.5 transition-all ${
                              isCurr
                                ? 'ring-2 ring-accent scale-105'
                                : 'opacity-55 hover:opacity-100'
                            }`}
                          >
                            <PlayerAvatar
                              playerId={sp.id}
                              name={sp.name}
                              role={sp.role}
                              size="xs"
                            />
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCycleSpotlight(-1)}
                      aria-label="Previous player"
                      className="cursor-pointer flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:bg-white/12 hover:text-white active:scale-95"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCycleSpotlight(1)}
                      aria-label="Next player"
                      className="cursor-pointer flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:bg-white/12 hover:text-white active:scale-95"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {mockPlayer && (
                  <div key={mockPlayer.id} className="bc-swap-in mt-4 flex flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => setStatsPlayer(mockPlayer)}
                          aria-label={`View full stats for ${mockPlayer.name}`}
                          className="cursor-pointer shrink-0 rounded-full transition-transform hover:scale-105"
                        >
                          <PlayerAvatar
                            playerId={mockPlayer.id}
                            name={mockPlayer.name}
                            role={mockPlayer.role}
                            size="lg"
                            className="shrink-0 ring-2 ring-white/15"
                          />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                            <span>{ROLE_LABELS[mockPlayer.role]}</span>
                            <span aria-hidden="true">·</span>
                            <span>{mockPlayer.country}</span>
                            <span aria-hidden="true">·</span>
                            <span>Age {mockPlayer.age}</span>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setStatsPlayer(mockPlayer)}
                              className="min-w-0 cursor-pointer text-left"
                            >
                              <h2 className="font-display truncate text-4xl font-bold leading-none tracking-wide text-white transition-colors hover:text-accent-text">
                                {mockPlayer.name}
                              </h2>
                            </button>
                            <button
                              type="button"
                              onClick={() => setStatsPlayer(mockPlayer)}
                              className="cursor-pointer inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition-colors hover:border-accent/60 hover:text-accent-text"
                            >
                              <Info className="h-3.5 w-3.5" />
                              <span>Stats</span>
                            </button>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                            <span>{mockPlayer.specialty}</span>
                            {mockPlayer.franchises.length > 0 && (
                              <>
                                <span aria-hidden="true" className="text-white/25">
                                  ·
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  {mockPlayer.franchises.slice(0, 4).map((fc) => (
                                    <TeamCrest
                                      key={fc}
                                      teamCode={fc}
                                      size="xs"
                                      className="!h-5 !w-5 !rounded"
                                    />
                                  ))}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Career Stats Grid */}
                      <div
                        className={`mt-4 grid divide-x divide-white/10 rounded-xl border border-white/10 bg-white/[0.03] py-2.5 text-center tabular-nums ${
                          mockPlayer.role === 'AR' ? 'grid-cols-5' : 'grid-cols-4'
                        }`}
                      >
                        <div className="px-2">
                          <div className="font-mono text-base font-bold text-white">
                            {mockPlayer.stats.matches}
                          </div>
                          <div className="text-[11px] text-slate-400">Matches</div>
                        </div>
                        {mockPlayer.role === 'AR' ? (
                          <>
                            <div className="px-2">
                              <div className="font-mono text-base font-bold text-white">
                                {mockPlayer.stats.runs.toLocaleString()}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Runs · {mockPlayer.stats.strikeRate.toFixed(0)} SR
                              </div>
                            </div>
                            <div className="px-2">
                              <div className="font-mono text-base font-bold text-white">
                                {mockPlayer.stats.wickets}
                              </div>
                              <div className="text-[11px] text-slate-400">Wickets</div>
                            </div>
                            <div className="px-2">
                              <div className="font-mono text-base font-bold text-white">
                                {mockPlayer.stats.economy > 0
                                  ? mockPlayer.stats.economy.toFixed(1)
                                  : '—'}
                              </div>
                              <div className="text-[11px] text-slate-400">Economy</div>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="px-2">
                              <div className="font-mono text-base font-bold text-white">
                                {mockPlayer.role === 'BOWL'
                                  ? mockPlayer.stats.wickets
                                  : mockPlayer.stats.runs.toLocaleString()}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {mockPlayer.role === 'BOWL' ? 'Wickets' : 'Runs'}
                              </div>
                            </div>
                            <div className="px-2">
                              <div className="font-mono text-base font-bold text-white">
                                {mockPlayer.role === 'BOWL'
                                  ? mockPlayer.stats.economy.toFixed(1)
                                  : mockPlayer.stats.strikeRate.toFixed(0)}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {mockPlayer.role === 'BOWL' ? 'Economy' : 'Strike Rate'}
                              </div>
                            </div>
                          </>
                        )}
                        <div className="px-2">
                          <div className="font-mono text-base font-bold text-accent-text">
                            {mockPlayer.rating} OVR
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Base {formatLakhsToCrores(mockPlayer.basePriceLakhs)}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Live Bid Block */}
                    <div className="mt-4 flex items-end justify-between border-t border-white/10 pt-4">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          <span>
                            {mockBidCount === 0
                              ? 'Opening base price'
                              : `${mockBidCount} bid${mockBidCount === 1 ? '' : 's'} placed`}
                          </span>
                          <span aria-hidden="true" className="text-white/25">
                            ·
                          </span>
                          <span className="font-mono text-slate-300">
                            Slab +{formatLakhsToCrores(nextMockStep)}
                          </span>
                        </div>
                        <div
                          key={mockPulseKey}
                          className="animate-bid-pulse font-display tabular-nums text-5xl font-bold leading-none text-stage-gold mt-1"
                        >
                          {formatLakhsToCrores(mockBidLakhs)}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-xs text-slate-400">
                          {mockBidCount === 0 ? 'Preview team' : 'Highest paddle'}
                        </div>
                        <div className="mt-1.5 flex items-center justify-end gap-2">
                          <TeamCrest teamCode={mockLeaderTeam} size="sm" />
                          <div className="text-left">
                            <div className="font-mono text-sm font-bold leading-none text-white">
                              {mockLeaderTeam}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              {FRANCHISE_MAP[mockLeaderTeam].city}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Stage Bid Controls */}
                    <div className="mt-4 flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleRaiseMockBid}
                        className="bc-cta-shimmer cursor-pointer inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-bold text-accent-ink hover:bg-accent-hover active:scale-[0.97]"
                      >
                        <Gavel className="h-4 w-4" />
                        <span>Raise +{formatLakhsToCrores(nextMockStep)}</span>
                      </button>
                      {mockBidCount > 0 && (
                        <button
                          type="button"
                          onClick={handleResetMockBid}
                          aria-label="Reset preview bid"
                          className="cursor-pointer flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-300 transition-colors hover:bg-white/12 hover:text-white active:scale-95"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleQuickSolo(selectedFormat)}
                        disabled={startingSolo}
                        className="cursor-pointer inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-white/18 bg-white/[0.05] px-4 text-xs font-semibold text-white transition-colors hover:border-white/40 hover:bg-white/[0.1] active:scale-[0.97]"
                      >
                        <span>Start Draft</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Hero Franchise War-Room Bar */}
          <div className="mt-8 border-t border-white/10 pt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="text-xs text-slate-400">
              Arena colors:{' '}
              <strong className="font-semibold text-white">{activeFranchise.name}</strong>
              <span className="mx-2 text-white/25">·</span>
              <span>{activeFranchise.homeGround}</span>
              <span className="mx-2 text-white/25">·</span>
              <span className="text-stage-gold font-medium tabular-nums">
                {activeFranchise.titles > 0
                  ? `${activeFranchise.titles} IPL Title${activeFranchise.titles === 1 ? '' : 's'}`
                  : 'Chasing Maiden Title'}
              </span>
            </div>
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5">
              {DEFAULT_TEAM_ORDER.map((code) => {
                const isSelected = highlightTeam === code;
                return (
                  <button
                    key={code}
                    type="button"
                    title={FRANCHISE_MAP[code].name}
                    onClick={() => {
                      setHighlightTeam(code);
                      setMockLeaderTeam(code);
                      syncTeamAccent(code);
                    }}
                    className={`cursor-pointer flex h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 transition-all duration-200 active:scale-95 ${
                      isSelected
                        ? 'bg-white/14 text-white ring-1 ring-accent/60'
                        : 'text-slate-400 opacity-75 hover:opacity-100 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <TeamCrest teamCode={code} size="xs" />
                    <span className="font-mono text-[11px] font-semibold">{code}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Full-Width 4-Column Arena KPI Strip */}
          <div className="mt-5 grid grid-cols-4 divide-x divide-white/10 border-t border-white/10 pt-5 tabular-nums">
            <div className="pr-4">
              <div className="font-display text-3xl font-bold leading-none text-white">
                {IPL_PLAYERS.length} Players
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Full IPL Mega Auction pool ({PLAYERS.length} total with WPL &amp; Legends)
              </div>
            </div>
            <div className="px-5">
              <div className="font-display text-3xl font-bold leading-none text-accent-text">
                359 Shortlist
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Mini Auction shortlist with ₹18 Cr overseas payout cap
              </div>
            </div>
            <div className="px-5">
              <div className="font-display text-3xl font-bold leading-none text-stage-gold">
                6 Retentions · 3-Stage RTM
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Max 5 capped + 2 IND uncapped &amp; One Final Hike RTM flow
              </div>
            </div>
            <div className="pl-5">
              <div className="font-display text-3xl font-bold leading-none text-white">
                ₹120 Cr · 75% Floor
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Official ₹5L–₹25L bid slabs &amp; 18-man squad minimums
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          2. OPEN EDITORIAL FORMAT INDEX (Asymmetric, zero box-soup)
      ================================================================= */}
      <ScrollReveal className="mx-auto max-w-[1560px] px-6 pt-12 lg:px-8 lg:pt-14">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-14 lg:items-start">
          {/* Left Sticky Showcase */}
          <div className="lg:col-span-5 lg:sticky lg:top-24">
            <h2 className="font-display text-4xl font-bold leading-none tracking-wide text-ink sm:text-5xl">
              Pick a format.
            </h2>

            <div className="mt-6 flex items-baseline gap-4">
              <AnimatedNumber
                value={activeFormat.count}
                className="font-display tabular-nums text-[clamp(4.2rem,7vw,5.75rem)] font-bold leading-[0.88] text-white"
              />
              <div>
                <div className="text-sm font-semibold text-white">{activeFormat.unit}</div>
                <div className="font-mono text-sm font-semibold text-accent-text tabular-nums">
                  {activeFormat.purse} purse
                </div>
              </div>
            </div>

            <div key={activeFormat.format} className="bc-swap-in mt-4">
              <div className="text-xs font-medium text-muted tabular-nums">
                {activeFormat.duration} · {activeFormat.squad}
              </div>
              <p className="mt-3 max-w-md text-[15px] leading-relaxed text-slate-300">
                {activeFormat.blurb}
              </p>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Featuring {activeFormat.stars}
              </p>
            </div>

            <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => onOpenCreate(activeFormat.format)}
                className="bc-cta-shimmer group cursor-pointer inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-accent px-6 text-sm font-bold text-accent-ink hover:bg-accent-hover active:scale-[0.98]"
              >
                <span>{activeFormat.cta}</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </button>
              <button
                type="button"
                disabled={startingSolo}
                onClick={() => handleQuickSolo(activeFormat.format)}
                className="cursor-pointer inline-flex min-h-[48px] items-center justify-center whitespace-nowrap rounded-full px-5 text-sm font-semibold text-white/85 transition-colors hover:bg-white/[0.08] hover:text-white active:scale-[0.98] disabled:opacity-60"
              >
                Solo vs AI
              </button>
            </div>
          </div>

          {/* Right Desktop Open Hairline Typographic Index */}
          <div className="lg:col-span-7 divide-y divide-white/10 border-y border-white/10">
            {formats.map((item) => {
              const isActive = item.format === selectedFormat;
              return (
                <button
                  key={item.format}
                  type="button"
                  onClick={() => setSelectedFormat(item.format)}
                  className="group cursor-pointer flex w-full items-center gap-6 py-6 px-3 text-left transition-all duration-200 hover:bg-white/[0.025]"
                >
                  <span
                    className={`font-mono text-sm tabular-nums transition-colors ${
                      isActive ? 'font-bold text-accent-text' : 'text-muted group-hover:text-white'
                    }`}
                  >
                    {item.num}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div
                      className={`font-display text-4xl font-bold leading-none tracking-wide transition-transform duration-200 ${
                        isActive
                          ? 'text-white translate-x-1.5'
                          : 'text-white/60 group-hover:text-white group-hover:translate-x-1.5'
                      }`}
                    >
                      {item.title}
                    </div>
                    <div className="mt-1.5 text-xs text-muted tabular-nums">
                      {item.squad} · {item.duration}
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <div
                      className={`font-mono text-lg font-bold tabular-nums transition-colors ${
                        isActive ? 'text-accent-text' : 'text-white/70 group-hover:text-white'
                      }`}
                    >
                      {item.purse}
                    </div>
                    <div className="text-xs text-muted tabular-nums">
                      {item.count} {item.unit}
                    </div>
                  </div>

                  <ArrowUpRight
                    className={`h-5 w-5 shrink-0 transition-all duration-200 ${
                      isActive
                        ? 'text-accent-text translate-x-0 opacity-100'
                        : 'text-muted -translate-x-1 opacity-40 group-hover:opacity-100 group-hover:translate-x-0 group-hover:text-white'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </ScrollReveal>

      {/* =================================================================
          2B. INTERACTIVE 11-SET POOL & REAL IPL RULES LEDGER
      ================================================================= */}
      <ScrollReveal
        className="mx-auto max-w-[1560px] border-t border-white/10 mt-12 px-6 pt-10 lg:mt-16 lg:px-8 lg:pt-12"
        delayMs={40}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-4xl font-bold leading-none tracking-wide text-ink sm:text-5xl">
              574-player sets &amp; IPL rules
            </h2>
            <p className="mt-2 text-sm text-muted">
              Switch between all 11 official auction sets to scout players and send anyone straight to
              the hero block.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenCreate('MEGA')}
            className="cursor-pointer shrink-0 whitespace-nowrap text-sm font-semibold text-accent-text hover:underline"
          >
            Launch full 574-player Mega draft →
          </button>
        </div>

        {/* 11 Official Set Filter Tabs */}
        <div className="mt-5 flex flex-wrap gap-1.5">
          {AUCTION_SET_TABS.map((tab) => {
            const active = tab === activeSetTab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveSetTab(tab)}
                className={`cursor-pointer whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                  active
                    ? 'border-accent bg-accent-soft text-accent-text'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {SET_LABELS[tab]}{' '}
                <span className="ml-1 font-mono opacity-75 tabular-nums">{setCounts[tab]}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* Left 8 Cols: Set Summary Bar + 9-Player Set Scout Grid */}
          <div className="lg:col-span-8 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.025] px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-300 tabular-nums">
                <strong className="font-display text-lg font-bold tracking-wide text-white">
                  {SET_LABELS[activeSetTab]}
                </strong>
                <span className="text-white/25">·</span>
                <span>{activeSetSummary.count} players</span>
                <span className="text-white/25">·</span>
                <span>Avg {activeSetSummary.avgRating} OVR</span>
                <span className="text-white/25">·</span>
                <span>{activeSetSummary.overseasCount} Overseas</span>
                <span className="text-white/25">·</span>
                <span className="font-mono text-stage-gold">
                  Top Base {formatLakhsToCrores(activeSetSummary.topBaseLakhs)}
                </span>
              </div>
              {activeSetPool.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const pick =
                      activeSetPool[Math.floor(Math.random() * activeSetPool.length)];
                    if (pick) {
                      selectMockPlayer(pick);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  }}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-accent/60 hover:bg-accent-soft hover:text-accent-text"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>Scout random</span>
                </button>
              )}
            </div>

            <div className="grid flex-1 grid-cols-2 gap-3.5 lg:grid-cols-3">
              {activeSetPlayers.map((p) => {
                const isLive = mockPlayer?.id === p.id;
                return (
                  <div
                    key={p.id}
                    className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                      isLive
                        ? 'border-accent bg-white/[0.09]'
                        : 'border-white/10 bg-white/[0.025] hover:border-white/25 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setStatsPlayer(p)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                      >
                        <PlayerAvatar
                          playerId={p.id}
                          name={p.name}
                          role={p.role}
                          size="md"
                          className="shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-display text-2xl font-bold leading-none text-white group-hover:text-accent-text transition-colors">
                            {p.name}
                          </div>
                          <div className="mt-1 truncate text-[11px] text-slate-400">
                            {ROLE_LABELS[p.role]} · {p.country}
                          </div>
                        </div>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="font-mono text-sm font-bold tabular-nums text-white/45 group-hover:text-accent-text">
                          {p.rating}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            selectMockPlayer(p);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          title="Send to auction block"
                          aria-label={`Send ${p.name} to auction block`}
                          className="cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-stage-gold"
                        >
                          <Gavel className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setStatsPlayer(p)}
                      className="mt-3 w-full cursor-pointer text-left"
                    >
                      <div className="text-xs text-slate-400 truncate">{p.specialty}</div>

                      <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 text-xs tabular-nums">
                        <span className="text-slate-300">
                          {p.role === 'BOWL'
                            ? `${p.stats.wickets} wkts · ${p.stats.economy.toFixed(1)}`
                            : p.role === 'AR'
                              ? `${p.stats.runs.toLocaleString()} runs · ${p.stats.wickets} wkts (${p.stats.economy.toFixed(1)})`
                              : `${p.stats.runs.toLocaleString()} runs · ${p.stats.strikeRate.toFixed(0)} SR`}
                        </span>
                        <span className="font-mono font-semibold text-stage-gold">
                          {formatLakhsToCrores(p.basePriceLakhs)}
                        </span>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 4 Cols: Real IPL 2025/26 Rules Ledger */}
          <div className="lg:col-span-4 flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.02] p-5">
            <div>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="font-display text-2xl font-bold leading-none text-white">
                  Official Auction Rulebook
                </h3>
                <span className="font-mono text-xs text-accent-text">2025/26</span>
              </div>

              <div className="divide-y divide-white/8">
                {IPL_RULES_SUMMARY.map((rule) => (
                  <div key={rule.title} className="py-3">
                    <div className="text-xs font-semibold text-white">{rule.title}</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{rule.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenCreate('MEGA')}
              className="cursor-pointer mt-4 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-white transition-colors hover:border-accent/60 hover:bg-accent-soft hover:text-accent-text"
            >
              <span>Start 574-Player Mega Room</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </ScrollReveal>

      {/* =================================================================
          3. EDITORIAL WATCHLIST GRID ("Who's going big?")
      ================================================================= */}
      <ScrollReveal
        className="mx-auto max-w-[1560px] border-t border-white/10 mt-12 px-6 pt-10 lg:mt-16 lg:px-8 lg:pt-12"
        delayMs={50}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-4xl font-bold leading-none tracking-wide text-ink sm:text-5xl">
              Who&apos;s going big?
            </h2>
            <p className="mt-2 text-sm text-muted">
              Select any marquee star to put them straight on the hero auction block.
            </p>
          </div>

          <div className="flex items-center gap-5">
            {ROLE_FILTERS.map((rf) => {
              const active = roleFilter === rf.id;
              return (
                <button
                  key={rf.id}
                  type="button"
                  data-active={active}
                  onClick={() => setRoleFilter(rf.id)}
                  className={`bc-tab-underline cursor-pointer whitespace-nowrap pb-1.5 text-sm font-semibold transition-colors ${
                    active ? 'text-white' : 'text-muted hover:text-white'
                  }`}
                >
                  {rf.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {watchlistPlayers.map((p) => {
            const isLive = mockPlayer?.id === p.id;
            return (
              <div
                key={p.id}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-5 text-left transition-all duration-300 hover:-translate-y-1 ${
                  isLive
                    ? 'border-accent bg-gradient-to-b from-white/[0.12] to-white/[0.03]'
                    : 'border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.015] hover:border-white/25 hover:from-white/[0.09]'
                }`}
              >
                <div className="flex items-start justify-between">
                  <button
                    type="button"
                    onClick={() => setStatsPlayer(p)}
                    className="cursor-pointer rounded-full"
                    aria-label={`View stats for ${p.name}`}
                  >
                    <PlayerAvatar
                      playerId={p.id}
                      name={p.name}
                      role={p.role}
                      size="lg"
                      className="transition-transform duration-300 group-hover:scale-105"
                    />
                  </button>
                  <div className="text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <span className="font-mono text-2xl font-bold leading-none tabular-nums text-white/40 group-hover:text-accent-text transition-colors">
                        {p.rating}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          selectMockPlayer(p);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        title="Preview on auction block"
                        aria-label={`Preview ${p.name} on auction block`}
                        className="cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-stage-gold"
                      >
                        <Gavel className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {p.franchises.length > 0 && (
                      <div className="mt-2 flex items-center justify-end gap-1">
                        {p.franchises.slice(0, 2).map((fc) => (
                          <TeamCrest
                            key={fc}
                            teamCode={fc}
                            size="xs"
                            className="!h-4 !w-4 !rounded"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setStatsPlayer(p)}
                  className="mt-5 w-full cursor-pointer text-left"
                >
                  <div className="text-[11px] font-medium text-muted">
                    {ROLE_LABELS[p.role]} · {p.country}
                  </div>
                  <div className="font-display truncate text-[26px] font-bold leading-tight tracking-wide text-white mt-0.5 group-hover:text-accent-text transition-colors">
                    {p.name}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-slate-400">{p.specialty}</div>
                  <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 text-xs tabular-nums">
                    <span className="text-slate-300">
                      {p.role === 'BOWL'
                        ? `${p.stats.wickets} wkts · ${p.stats.economy.toFixed(1)}`
                        : p.role === 'AR'
                          ? `${p.stats.runs.toLocaleString()} runs · ${p.stats.wickets} wkts (${p.stats.economy.toFixed(1)})`
                          : `${p.stats.runs.toLocaleString()} runs · ${p.stats.strikeRate.toFixed(0)} SR`}
                    </span>
                    <span className="font-mono font-semibold text-gold">
                      {formatLakhsToCrores(p.basePriceLakhs)}
                    </span>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </ScrollReveal>

      {/* =================================================================
          3B. INTERACTIVE HEAD-TO-HEAD SHOWDOWN
      ================================================================= */}
      <ScrollReveal delayMs={40}>
        <PlayerShowdownSection
          onSendToBlock={(p) => {
            selectMockPlayer(p);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      </ScrollReveal>

      {/* =================================================================
          3C. INTERACTIVE ₹120 CR PURSE PLANNER
      ================================================================= */}
      <ScrollReveal delayMs={50}>
        <PursePlannerSection
          onSelectTargetPlayer={(p) => {
            selectMockPlayer(p);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onLaunchDraft={(fmt) => {
            void handleQuickSolo(fmt);
          }}
        />
      </ScrollReveal>

      {/* =================================================================
          4. ASYMMETRIC LIVE ROOMS + FULL-BLEED MINI-GAME PROMOS (7 / 5)
      ================================================================= */}
      <ScrollReveal
        className="mx-auto max-w-[1560px] border-t border-white/10 mt-12 px-6 pt-10 lg:mt-16 lg:px-8 lg:pt-12"
        delayMs={60}
      >
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-10 lg:items-stretch">
          {/* Left 7 Cols: Open Tables */}
          <div className="lg:col-span-7 flex flex-col">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-4xl font-bold leading-none tracking-wide text-ink sm:text-5xl">
                  Live tables
                </h2>
                <p className="mt-2 text-sm text-muted tabular-nums">
                  {publicRooms.length > 0
                    ? `${publicRooms.length} public auction${publicRooms.length === 1 ? '' : 's'} open right now.`
                    : 'No open public tables right now—host one and share the code.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('rooms')}
                className="cursor-pointer shrink-0 whitespace-nowrap text-sm font-semibold text-white hover:text-accent-text transition-colors"
              >
                All rooms →
              </button>
            </div>

            {publicRooms.length > 0 ? (
              <div className="mt-6 flex-1 divide-y divide-white/10 border-y border-white/10">
                {publicRooms.slice(0, 4).map((room) => (
                  <button
                    key={room.roomId}
                    type="button"
                    onClick={() => onJoinRoomCode(room.roomId)}
                    className="group cursor-pointer flex w-full items-center justify-between gap-4 py-5 px-2 text-left transition-colors hover:bg-white/[0.03]"
                  >
                    <div className="min-w-0">
                      <div className="font-display truncate text-2xl font-bold tracking-wide text-white group-hover:text-accent-text transition-colors">
                        {room.roomName}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted tabular-nums">
                        <span>{room.format}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {room.humanCount}/{room.teamCount} managers
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{room.roomId}</span>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-white group-hover:text-accent-text">
                      Join
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="group relative mt-6 flex flex-1 min-h-[290px] flex-col justify-end overflow-hidden rounded-2xl p-7">
                <img
                  src={GAVEL_IMG}
                  alt="Auctioneer gavel on wooden stage"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#06090F] via-[#06090F]/65 to-[#06090F]/25" />
                <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <div className="font-display text-3xl font-bold leading-none text-white sm:text-4xl">
                      Start the next bidding war
                    </div>
                    <p className="mt-1.5 max-w-md text-sm text-slate-300">
                      Open a lobby, claim your franchise, and fill empty seats with smart AI owners.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenCreate('MEGA')}
                    className="bc-cta-shimmer cursor-pointer inline-flex min-h-[46px] shrink-0 items-center justify-center rounded-full bg-accent px-6 text-sm font-bold text-accent-ink hover:bg-accent-hover active:scale-[0.98]"
                  >
                    Host a table
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right 5 Cols: Editorial Mini-Games */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div>
              <h2 className="font-display text-4xl font-bold leading-none tracking-wide text-ink sm:text-5xl">
                Quick games
              </h2>
              <p className="mt-2 text-sm text-muted">
                Test your IPL trivia while waiting for friends to join your lobby.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('grid')}
              className="group cursor-pointer relative mt-2 flex min-h-[176px] w-full flex-col justify-end overflow-hidden rounded-2xl p-6 text-left"
            >
              <img
                src={GRID_IMG}
                alt="Cricket ball and stumps"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#06090F] via-[#06090F]/68 to-[#06090F]/20" />
              <div className="relative z-10 flex items-end justify-between gap-4">
                <div>
                  <div className="font-display text-3xl font-bold leading-none text-white">
                    Cricket Grid
                  </div>
                  <div className="mt-1 text-xs text-slate-300">Daily 3×3 player matrix</div>
                </div>
                <ArrowUpRight className="h-6 w-6 shrink-0 text-white transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent-text" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('oddoneout')}
              className="group cursor-pointer flex w-full flex-1 items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-left transition-all duration-200 hover:border-white/25 hover:bg-white/[0.06]"
            >
              <div>
                <div className="font-display text-3xl font-bold leading-none text-white">
                  Odd One Out
                </div>
                <div className="mt-1 text-xs text-muted">
                  Fast-fire cricket trivia · Solo or 1v1 duel
                </div>
              </div>
              <ArrowUpRight className="h-6 w-6 shrink-0 text-white transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-gold" />
            </button>
          </div>
        </div>
      </ScrollReveal>

      {/* =================================================================
          5. HALL OF FAME — MONUMENTAL SCOREBOARD (NO BOX SOUP)
      ================================================================= */}
      {history.length > 0 && (() => {
        const titlesWon = history.filter((r) => r.userRank === 1).length;
        const bestScore = Math.max(...history.map((r) => r.userScore));
        const totalBadges = history.reduce((sum, r) => sum + (r.badges?.length ?? 0), 0);
        return (
          <ScrollReveal
            className="mx-auto max-w-[1560px] border-t border-white/10 mt-12 px-6 pt-10 lg:mt-16 lg:px-8 lg:pt-12"
            delayMs={70}
          >
            <h2 className="font-display text-4xl font-bold leading-none tracking-wide text-ink sm:text-5xl">
              Your record
            </h2>

            <div className="mt-6 grid grid-cols-4 gap-8 border-y border-white/10 py-6">
              <div>
                <AnimatedNumber
                  value={history.length}
                  className="font-display block text-5xl font-bold leading-none tabular-nums text-white"
                />
                <span className="mt-1 block text-xs text-muted">Auctions played</span>
              </div>
              <div>
                <AnimatedNumber
                  value={titlesWon}
                  className="font-display block text-5xl font-bold leading-none tabular-nums text-gold"
                />
                <span className="mt-1 block text-xs text-muted">Titles won</span>
              </div>
              <div>
                <AnimatedNumber
                  value={bestScore}
                  className="font-display block text-5xl font-bold leading-none tabular-nums text-accent-text"
                />
                <span className="mt-1 block text-xs text-muted">Best squad score</span>
              </div>
              <div>
                <AnimatedNumber
                  value={totalBadges}
                  className="font-display block text-5xl font-bold leading-none tabular-nums text-white"
                />
                <span className="mt-1 block text-xs text-muted">Badges earned</span>
              </div>
            </div>

            {/* Desktop clean open ledger */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-white/10 text-xs font-medium text-muted">
                  <tr>
                    <th className="py-4 pr-4">Franchise</th>
                    <th className="py-4 pr-4">Room</th>
                    <th className="py-4 pr-4">Finish</th>
                    <th className="py-4 pr-4">Score</th>
                    <th className="py-4 pr-4">Top Buy</th>
                    <th className="py-4 text-right">Purse Left</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {history.slice(0, 6).map((rec) => (
                    <tr key={rec.id} className="transition-colors hover:bg-white/[0.025]">
                      <td className="py-4 pr-4">
                        <div className="flex items-center gap-2.5">
                          <TeamCrest teamCode={rec.userTeamCode} size="xs" />
                          <span className="font-semibold text-white">{rec.userTeamCode}</span>
                        </div>
                      </td>
                      <td className="py-4 pr-4 text-white">
                        {rec.roomName}
                        <span className="mx-1.5 text-muted">·</span>
                        <span className="text-xs text-muted">{rec.format}</span>
                      </td>
                      <td className="tabular-nums py-4 pr-4 font-mono text-white">
                        #{rec.userRank}/{rec.totalTeams}
                      </td>
                      <td className="tabular-nums py-4 pr-4 font-mono font-semibold text-gold">
                        {rec.userScore}
                      </td>
                      <td className="py-4 pr-4 text-slate-300">
                        {rec.topBuyName}
                        {rec.topBuyPriceLakhs > 0 && (
                          <span className="tabular-nums ml-1.5 font-mono text-xs text-muted">
                            {formatLakhsToCrores(rec.topBuyPriceLakhs)}
                          </span>
                        )}
                      </td>
                      <td className="tabular-nums py-4 text-right font-mono font-semibold text-accent-text">
                        {formatLakhsToCrores(rec.purseLeftLakhs)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ScrollReveal>
        );
      })()}

      {/* =================================================================
          6. QUIET DESKTOP FOOTER
      ================================================================= */}
      <footer className="mx-auto max-w-[1560px] border-t border-white/10 mt-14 px-6 pt-8 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
        <div className="flex items-center gap-2.5">
          <img
            src="/assets/aistudio/image_ecc051bb.png"
            alt="BidCamp logo"
            className="h-7 w-7 shrink-0 rounded-lg object-cover ring-1 ring-white/15"
          />
          <span className="font-display text-lg font-bold tracking-wide text-white mr-1">
            BidCamp
          </span>
          <span>
            Created by <strong className="font-medium text-white">Subba Kishan Addagalla</strong>
          </span>
        </div>
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => onOpenCreate('MEGA')}
            className="cursor-pointer hover:text-white transition-colors"
          >
            Host Mega (574)
          </button>
          <button
            type="button"
            onClick={() => onOpenCreate('MINI')}
            className="cursor-pointer hover:text-white transition-colors"
          >
            Host Mini (359)
          </button>
          <button
            type="button"
            onClick={() => onNavigate('rooms')}
            className="cursor-pointer hover:text-white transition-colors"
          >
            Live Rooms
          </button>
          <button
            type="button"
            onClick={() => onNavigate('grid')}
            className="cursor-pointer hover:text-white transition-colors"
          >
            Cricket Grid
          </button>
          <button
            type="button"
            onClick={() => onNavigate('oddoneout')}
            className="cursor-pointer hover:text-white transition-colors"
          >
            Odd One Out
          </button>
        </div>
      </footer>
      </div>
      )}

      <PlayerStatsModal player={statsPlayer} onClose={() => setStatsPlayer(null)} />
    </main>
  );
};
