import React, { useState } from 'react';
import { ArrowRight, Play, Users, Grid3X3, HelpCircle, Trophy } from 'lucide-react';
import type {
  AuctionFormat,
  PublicRoomSummary,
  SavedAuctionRecord,
  TeamCode,
} from '../shared/types.ts';
import { formatLakhsToCrores } from '../shared/types.ts';
import { TeamCrest } from './TeamCrest.tsx';
import type { AppView } from './Navbar.tsx';
import { IPL_PLAYERS, PLAYERS } from '../data/players.ts';
import { DEFAULT_TEAM_ORDER, FRANCHISE_MAP } from '../data/teams.ts';
import { useTheme } from '../theme/ThemeProvider.tsx';

const HERO_IMG = '/src/assets/images/stadium_hero_banner_1798376082559.jpg';
const GAVEL_IMG = '/src/assets/images/auction_gavel_stage_1798376080968.jpg';
const GRID_IMG = '/src/assets/images/cricket_grid_feature_1798376082611.jpg';

interface HomeViewProps {
  publicRooms: PublicRoomSummary[];
  history: SavedAuctionRecord[];
  managerName?: string;
  onEditManagerName?: () => void;
  onQuickPlaySolo: (format: AuctionFormat) => Promise<void>;
  onOpenCreate: (format?: AuctionFormat) => void;
  onJoinRoomCode: (code: string) => void;
  onNavigate: (view: AppView) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  publicRooms,
  history,
  managerName,
  onEditManagerName,
  onQuickPlaySolo,
  onOpenCreate,
  onJoinRoomCode,
  onNavigate,
}) => {
  const { syncTeamAccent } = useTheme();
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [startingSolo, setStartingSolo] = useState(false);
  const [selectedFormat, setSelectedFormat] = useState<AuctionFormat>('MEGA');
  const [highlightTeam, setHighlightTeam] = useState<TeamCode>('RCB');

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length < 4) {
      setJoinError('Enter a valid room code (4–8 characters).');
      return;
    }
    setJoinError(null);
    onJoinRoomCode(cleaned);
  };

  const handleQuickSolo = async () => {
    setStartingSolo(true);
    try {
      await onQuickPlaySolo(selectedFormat);
    } finally {
      setStartingSolo(false);
    }
  };

  const formats: {
    format: AuctionFormat;
    index: string;
    title: string;
    count: string;
    unit: string;
    purse: string;
    squad: string;
    duration: string;
    desc: string;
    stars: string;
    action: string;
  }[] = [
    {
      format: 'MEGA',
      index: '01',
      title: 'Mega Auction',
      count: `${IPL_PLAYERS.length}`,
      unit: 'players',
      purse: '₹120 Cr',
      squad: 'Optional 18-player minimum',
      duration: '~50 min',
      desc: 'Full 7-set franchise rebuild with optional retentions, RTM cards, live trades, and post-auction season simulation.',
      stars: 'Kohli · Bumrah · Rohit · Rashid · Hardik · Cummins',
      action: 'Host Mega Auction',
    },
    {
      format: 'EXPRESS',
      index: '02',
      title: 'Express 80',
      count: '80',
      unit: 'players',
      purse: '₹85 Cr',
      squad: '6–12 squad',
      duration: '~15 min',
      desc: 'Fast-paced draft featuring marquee names and match-winners. Built for quick competitive tables.',
      stars: 'Suryakumar · Klaasen · Gill · Starc · Russell · Boult',
      action: 'Host Express 80',
    },
    {
      format: 'MINI',
      index: '03',
      title: 'Mini Auction',
      count: '120',
      unit: 'players',
      purse: '₹55 Cr',
      squad: '6–14 squad',
      duration: '~22 min',
      desc: 'Tighter budgets reward disciplined bidding and smart value picks before the accelerated round.',
      stars: 'Pant · Shreyas · Arshdeep · Chahal · Buttler · Pooran',
      action: 'Host Mini Auction',
    },
    {
      format: 'LEGENDS',
      index: '04',
      title: 'All-Time Legends',
      count: '80',
      unit: 'icons',
      purse: '₹120 Cr',
      squad: 'Vintage + modern stars',
      duration: '~18 min',
      desc: 'Draft Lara, Ponting, Akram, Murali, ABD, Gayle, Raina, and Malinga alongside modern greats.',
      stars: 'Sachin · Warne · ABD · Gayle · Malinga · Lara',
      action: 'Host Legends Draft',
    },
    {
      format: 'WPL',
      index: '05',
      title: 'WPL Stars',
      count: '64',
      unit: 'stars',
      purse: '₹85 Cr',
      squad: 'Showcase pool',
      duration: '~14 min',
      desc: 'Build around Mandhana, Perry, Mooney, Harmanpreet, Devine, Kerr, and Sciver-Brunt in the showcase pool.',
      stars: 'Mandhana · Perry · Harmanpreet · Mooney · Kerr · Nat Sciver',
      action: 'Host WPL Showcase',
    },
  ];

  const activeFormat = formats.find((f) => f.format === selectedFormat) ?? formats[0];
  const activeFranchise = FRANCHISE_MAP[highlightTeam];

  return (
    <main className="mx-auto max-w-[1320px] px-4 pb-24 pt-5 sm:px-8 sm:pt-8 md:pb-20">
      {/* Stadium Stage Hero Anchor */}
      <section className="relative overflow-hidden rounded-2xl border border-line bg-stage text-white shadow-[0_18px_48px_rgba(0,0,0,0.45)] transition-colors duration-200">
        <div className="pointer-events-none absolute inset-0">
          <img
            src={HERO_IMG}
            alt="Floodlit cricket stadium"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-stage via-stage/88 to-stage/55" />
        </div>

        <div className="relative z-10 grid items-stretch lg:grid-cols-12">
          {/* Left Hero Copy & Actions */}
          <div className="flex flex-col justify-between p-6 sm:p-10 lg:col-span-7 lg:p-12">
            <div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-stage-muted">
                <span>{PLAYERS.length} verified players</span>
                <span aria-hidden="true">·</span>
                <span>10 franchises</span>
                {managerName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Playing as <strong className="font-semibold text-white">{managerName}</strong>
                    </span>
                    {onEditManagerName && (
                      <button
                        type="button"
                        onClick={onEditManagerName}
                        className="cursor-pointer font-semibold text-stage-highlight hover:underline"
                      >
                        Edit
                      </button>
                    )}
                  </>
                )}
              </div>

              <h1 className="font-display mt-4 max-w-xl text-[clamp(2.65rem,5.2vw,4.5rem)] font-bold leading-[0.98] tracking-wide text-white">
                Bid for Players. Build Your Dream Team.
              </h1>

              <p className="mt-4 max-w-lg text-sm leading-relaxed text-stage-muted sm:text-base">
                Run real-time mock IPL auctions with friends or smart AI managers. Manage your ₹120 Cr purse, defend players with RTM cards, and build a winning XI.
              </p>

              <p className="mt-2.5 text-xs font-medium text-stage-muted">
                Created by{' '}
                <span className="font-semibold text-white">Subba Kishan Addagalla</span>
              </p>
            </div>

            <div className="mt-8 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={handleQuickSolo}
                  disabled={startingSolo}
                  className="cursor-pointer inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-accent px-6 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.98] disabled:opacity-70"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span className="whitespace-nowrap">
                    {startingSolo ? 'Starting...' : `Play Solo (${activeFormat.title})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenCreate(selectedFormat)}
                  className="cursor-pointer inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/18 active:scale-[0.98]"
                >
                  <span className="whitespace-nowrap">Host Private Room</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={handleJoinSubmit}
                className="max-w-sm pt-3 border-t border-white/12"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    value={joinCode}
                    onChange={(e) => {
                      setJoinCode(e.target.value.toUpperCase());
                      if (joinError) setJoinError(null);
                    }}
                    placeholder="Enter room code"
                    aria-label="Room code"
                    className="font-mono min-h-[44px] w-full rounded-lg border border-white/18 bg-white/[0.07] px-3.5 text-sm uppercase tracking-widest text-white placeholder-white/45 transition-colors focus:border-accent focus:bg-white/[0.11] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="cursor-pointer min-h-[44px] whitespace-nowrap shrink-0 rounded-lg bg-white px-4 text-sm font-semibold text-[#06090F] transition-colors hover:bg-slate-200 active:scale-[0.98]"
                  >
                    Join
                  </button>
                </div>
                {joinError && (
                  <p className="mt-1.5 text-xs font-medium text-crimson-strong">{joinError}</p>
                )}
              </form>
            </div>
          </div>

          {/* Right Franchise Spotlight Inside Hero */}
          <div className="flex flex-col justify-end border-t border-white/12 p-6 sm:p-10 lg:col-span-5 lg:border-l lg:border-t-0 lg:p-12">
            <div className="rounded-xl bg-white/[0.08] p-5 backdrop-blur-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <TeamCrest teamCode={highlightTeam} size="md" />
                  <div>
                    <div className="text-xs font-medium text-stage-muted">
                      {activeFranchise.homeGround}
                    </div>
                    <h2 className="font-display text-2xl font-bold leading-tight tracking-wide text-white">
                      {activeFranchise.name}
                    </h2>
                  </div>
                </div>
                <span className="font-mono text-xs font-bold text-stage-muted">
                  {activeFranchise.code}
                </span>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/12 pt-4">
                <div>
                  <div className="text-xs text-stage-muted">Titles Won</div>
                  <div className="font-display mt-0.5 text-2xl font-bold text-white">
                    {activeFranchise.titles > 0
                      ? `${activeFranchise.titles} IPL Title${activeFranchise.titles > 1 ? 's' : ''}`
                      : 'First title hunt'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-stage-muted">Mega Purse</div>
                  <div className="font-mono mt-0.5 text-xl font-semibold text-stage-highlight tabular-nums">
                    ₹120 Cr
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 text-xs text-stage-muted">
                <span>
                  {publicRooms.length} public room{publicRooms.length === 1 ? '' : 's'} open
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('rooms')}
                  className="cursor-pointer inline-flex items-center gap-1 font-semibold text-white hover:text-stage-highlight"
                >
                  Browse rooms
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Franchise Quick Spotlight Bar */}
      <section aria-label="Franchise Spotlight" className="mt-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {DEFAULT_TEAM_ORDER.map((code) => {
            const franchise = FRANCHISE_MAP[code];
            const isSelected = highlightTeam === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setHighlightTeam(code);
                  syncTeamAccent(code);
                }}
                className={`cursor-pointer flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl px-2.5 py-1.5 text-left transition-all active:scale-95 ${
                  isSelected
                    ? 'bg-surface text-ink shadow-sm ring-1 ring-accent/50'
                    : 'text-muted hover:bg-subtle/80 hover:text-ink'
                }`}
              >
                <TeamCrest teamCode={code} size="xs" />
                <span className="font-mono text-xs font-semibold">{franchise.code}</span>
              </button>
            );
          })}
        </div>
        <div className="hidden sm:flex shrink-0 items-center gap-1.5 text-xs text-muted">
          <span>Select a team to preview its colors</span>
        </div>
      </section>

      {/* Auction Formats Ledger + Crisp Surface Preview */}
      <section className="mt-10 sm:mt-12">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-wide text-ink sm:text-4xl">
              Auction Formats
            </h2>
            <p className="mt-1 text-sm text-muted">
              Pick a format to preview player count, budget cap, and draft length.
            </p>
          </div>
          <span className="text-xs font-medium text-muted tabular-nums">
            {PLAYERS.length} total unique players across all pools
          </span>
        </div>

        <div className="mt-6 grid gap-8 lg:grid-cols-12 lg:items-start">
          {/* Open Hairline Ledger */}
          <div className="divide-y divide-line border-y border-line lg:col-span-7">
            {formats.map((item) => {
              const isActive = item.format === selectedFormat;
              return (
                <button
                  key={item.format}
                  type="button"
                  onClick={() => setSelectedFormat(item.format)}
                  className={`cursor-pointer group flex w-full items-center gap-4 px-3 py-4 text-left transition-colors sm:px-4 ${
                    isActive ? 'bg-surface' : 'hover:bg-surface/60'
                  }`}
                >
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isActive ? 'font-bold text-accent-text' : 'text-muted'
                    }`}
                  >
                    {item.index}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5">
                      <span
                        className={`font-display text-2xl font-bold tracking-wide ${
                          isActive ? 'text-ink' : 'text-ink-soft group-hover:text-ink'
                        }`}
                      >
                        {item.title}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-muted">
                        {item.purse} · {item.duration}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted sm:text-[13px]">
                      {item.squad}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <div
                      className={`font-display tabular-nums text-2xl font-bold leading-none sm:text-3xl ${
                        isActive ? 'text-accent-text' : 'text-muted'
                      }`}
                    >
                      {item.count}
                    </div>
                    <div className="font-mono text-[10px] text-muted">{item.unit}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Format Card */}
          <div className="rounded-2xl border border-line bg-surface p-6 sm:p-7 lg:col-span-5">
            <div className="flex items-baseline justify-between gap-2 border-b border-subtle pb-4">
              <span className="text-xs font-semibold text-accent-text">
                {activeFormat.index}. {activeFormat.title}
              </span>
              <span className="font-mono text-xs tabular-nums text-muted">
                {activeFormat.duration}
              </span>
            </div>

            <div className="mt-5 flex items-baseline gap-3">
              <span className="font-display tabular-nums text-6xl font-bold leading-none text-ink">
                {activeFormat.count}
              </span>
              <div className="text-sm">
                <div className="font-semibold text-ink">{activeFormat.unit} in pool</div>
                <div className="font-mono text-xs font-semibold text-accent-text">
                  {activeFormat.purse} purse
                </div>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-muted">{activeFormat.desc}</p>

            <div className="mt-5 border-t border-subtle pt-4">
              <div className="text-xs font-semibold text-ink">Headliners</div>
              <div className="mt-1 text-xs leading-relaxed text-muted">{activeFormat.stars}</div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => onOpenCreate(activeFormat.format)}
                className="cursor-pointer inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.98]"
              >
                {activeFormat.action}
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={startingSolo}
                onClick={async () => {
                  setStartingSolo(true);
                  try {
                    await onQuickPlaySolo(activeFormat.format);
                  } finally {
                    setStartingSolo(false);
                  }
                }}
                className="cursor-pointer inline-flex min-h-[46px] items-center justify-center whitespace-nowrap rounded-xl bg-subtle px-4 text-sm font-semibold text-ink transition-colors hover:bg-subtle-hover disabled:opacity-60"
              >
                Solo vs AI
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial 2-Column Feature Cards */}
      <section className="mt-12 grid gap-6 lg:grid-cols-2 sm:mt-14">
        {/* Live Rooms */}
        <div className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-colors hover:border-input-line">
          <div className="relative h-52 overflow-hidden bg-subtle">
            <img
              src={GAVEL_IMG}
              alt="Wooden auctioneer gavel"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          </div>
          <div className="flex flex-1 flex-col justify-between p-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-accent-text">
                <Users className="h-4 w-4" />
                <span>
                  Multiplayer · {publicRooms.length} public room
                  {publicRooms.length === 1 ? '' : 's'}
                </span>
              </div>
              <h3 className="font-display mt-2 text-3xl font-bold tracking-wide text-ink">
                Live Draft Rooms
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Join an open lobby, claim your franchise seat, chat with rivals, and bid against the timer.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('rooms')}
                className="cursor-pointer inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
              >
                Browse Rooms
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenCreate('MEGA')}
                className="cursor-pointer min-h-[44px] rounded-xl bg-subtle px-4 text-sm font-semibold text-ink transition-colors hover:bg-subtle-hover"
              >
                Host Room
              </button>
            </div>
          </div>
        </div>

        {/* Mini-Games */}
        <div className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-colors hover:border-input-line">
          <div className="relative h-52 overflow-hidden bg-subtle">
            <img
              src={GRID_IMG}
              alt="Cricket ball and stumps"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          </div>
          <div className="flex flex-1 flex-col justify-between p-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-gold">
                <Grid3X3 className="h-4 w-4" />
                <span>Quick games · Solo or 1v1</span>
              </div>
              <h3 className="font-display mt-2 text-3xl font-bold tracking-wide text-ink">
                Cricket Grid &amp; Odd One Out
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Test your IPL and international cricket memory with a daily 3×3 matrix and fast-fire trivia rounds.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('grid')}
                className="cursor-pointer inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
              >
                <Grid3X3 className="h-4 w-4" />
                Play Grid
              </button>
              <button
                type="button"
                onClick={() => onNavigate('oddoneout')}
                className="cursor-pointer inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-subtle px-4 text-sm font-semibold text-ink transition-colors hover:bg-subtle-hover"
              >
                <HelpCircle className="h-4 w-4" />
                Odd One Out
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Hall of Fame & Recent Standings Table */}
      {history.length > 0 && (() => {
        const titlesWon = history.filter((r) => r.userRank === 1).length;
        const bestScore = Math.max(...history.map((r) => r.userScore));
        const totalBadges = history.reduce((sum, r) => sum + (r.badges?.length ?? 0), 0);
        return (
          <section className="mt-12 sm:mt-14">
            <div className="flex items-center gap-2.5">
              <Trophy className="h-5 w-5 text-gold" />
              <h2 className="font-display text-3xl font-bold tracking-wide text-ink">
                Hall of Fame &amp; Standings
              </h2>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-line bg-surface p-4">
                <div className="text-xs text-muted">Auctions Played</div>
                <div className="font-display mt-1 text-3xl font-bold tabular-nums text-ink">
                  {history.length}
                </div>
              </div>
              <div className="rounded-2xl border border-line bg-surface p-4">
                <div className="text-xs text-muted">Titles Won (#1)</div>
                <div className="font-display mt-1 text-3xl font-bold tabular-nums text-gold">
                  {titlesWon}
                </div>
              </div>
              <div className="rounded-2xl border border-line bg-surface p-4">
                <div className="text-xs text-muted">Best Squad Score</div>
                <div className="font-display mt-1 text-3xl font-bold tabular-nums text-accent-text">
                  {bestScore}
                </div>
              </div>
              <div className="rounded-2xl border border-line bg-surface p-4">
                <div className="text-xs text-muted">Badges Earned</div>
                <div className="font-display mt-1 text-3xl font-bold tabular-nums text-ink">
                  {totalBadges}
                </div>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto rounded-2xl border border-line bg-surface">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-subtle text-xs font-semibold text-muted">
                  <tr>
                    <th className="px-5 py-3.5">Franchise</th>
                    <th className="px-5 py-3.5">Room</th>
                    <th className="px-5 py-3.5">Rank</th>
                    <th className="px-5 py-3.5">Score</th>
                    <th className="px-5 py-3.5">Top Buy</th>
                    <th className="px-5 py-3.5 text-right">Purse Left</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {history.slice(0, 6).map((rec) => (
                    <tr key={rec.id} className="hover:bg-surface-alt">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <TeamCrest teamCode={rec.userTeamCode} size="xs" />
                          <span className="font-semibold text-ink">{rec.userTeamCode}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-ink">
                        <div>
                          {rec.roomName}
                          <span className="mx-1.5 text-muted">·</span>
                          <span className="text-xs text-muted">{rec.format}</span>
                        </div>
                        {rec.badges && rec.badges.length > 0 && (
                          <div className="mt-0.5 text-[11px] font-medium text-gold">
                            {rec.badges.slice(0, 2).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="tabular-nums px-5 py-3.5 font-mono text-ink">
                        #{rec.userRank} / {rec.totalTeams}
                      </td>
                      <td className="tabular-nums px-5 py-3.5 font-mono font-semibold text-gold">
                        {rec.userScore}
                      </td>
                      <td className="px-5 py-3.5 text-ink">
                        {rec.topBuyName}
                        {rec.topBuyPriceLakhs > 0 && (
                          <span className="tabular-nums ml-1.5 font-mono text-xs text-muted">
                            {formatLakhsToCrores(rec.topBuyPriceLakhs)}
                          </span>
                        )}
                      </td>
                      <td className="tabular-nums px-5 py-3.5 text-right font-mono font-semibold text-accent-text">
                        {formatLakhsToCrores(rec.purseLeftLakhs)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })()}
    </main>
  );
};
