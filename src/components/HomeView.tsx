import React, { useState } from 'react';
import { ArrowRight, Users, Grid3X3, HelpCircle, Trophy } from 'lucide-react';
import type {
  AuctionFormat,
  PublicRoomSummary,
  SavedAuctionRecord,
} from '../shared/types.ts';
import { formatLakhsToCrores } from '../shared/types.ts';
import { TeamCrest } from './TeamCrest.tsx';
import type { AppView } from './Navbar.tsx';
import { IPL_PLAYERS, PLAYERS } from '../data/players.ts';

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
  const [joinCode, setJoinCode] = useState('');
  const [startingSolo, setStartingSolo] = useState(false);
  const [selectedFormat, setSelectedFormat] = useState<AuctionFormat>('MEGA');

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    onJoinRoomCode(cleaned);
  };

  const handleQuickSolo = async () => {
    setStartingSolo(true);
    try {
      await onQuickPlaySolo('EXPRESS');
    } finally {
      setStartingSolo(false);
    }
  };

  return (
    <main className="mx-auto max-w-[1280px] px-4 pb-24 pt-5 sm:px-8 sm:pt-10 md:pb-20">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111A2E] shadow-2xl shadow-black/40">
        <div className="relative grid items-stretch lg:grid-cols-12">
          {/* Background stadium image */}
          <div className="absolute inset-0">
            <img
              src={HERO_IMG}
              alt="Floodlit cricket stadium at night"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0B1120]/95 via-[#0B1120]/82 to-[#0B1120]/45" />
          </div>

          <div className="relative z-10 p-7 sm:p-12 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-medium">
              <span className="text-[#F59E0B]">IPL Mega Auction Simulator · Real-Time Multiplayer</span>
              {managerName && (
                <>
                  <span aria-hidden="true" className="text-[#475569]">·</span>
                  <span className="text-[#CBD5E1]">
                    Hi, <strong className="font-semibold text-white">{managerName}</strong>
                  </span>
                  {onEditManagerName && (
                    <button
                      type="button"
                      onClick={onEditManagerName}
                      className="cursor-pointer text-xs font-semibold text-[#F59E0B] underline-offset-4 hover:underline"
                    >
                      Change
                    </button>
                  )}
                </>
              )}
            </div>
            <h1 className="font-display mt-3 max-w-2xl text-[clamp(2.4rem,4.6vw,4rem)] font-bold leading-[1.04] tracking-wide text-[#F8FAFC]">
              Bid for Players. Build Your Dream Team. Own the Game.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#CBD5E1]">
              Run live T20 franchise auctions against friends or smart AI managers. Manage your
              ₹120 Cr purse across marquee sets, accelerated unsold rounds, and build a winning
              Playing XI.
            </p>

            <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              <button
                type="button"
                onClick={handleQuickSolo}
                disabled={startingSolo}
                className="cursor-pointer inline-flex min-h-[46px] items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#F59E0B] px-5 py-3 text-sm font-bold text-[#080E1A] transition-colors hover:bg-[#FBBF24] active:scale-[0.98] disabled:opacity-70"
              >
                {startingSolo ? 'Setting up table...' : 'Play Solo vs AI'}
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenCreate('MEGA')}
                className="cursor-pointer inline-flex min-h-[46px] items-center justify-center whitespace-nowrap rounded-lg border border-white/[0.2] bg-[#0B1120]/70 px-5 py-3 text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#F59E0B]/50 hover:bg-[#0B1120]"
              >
                Host Private Room
              </button>
            </div>

            <form
              onSubmit={handleJoinSubmit}
              className="mt-6 flex max-w-md items-center gap-2 border-t border-white/[0.12] pt-5"
            >
              <input
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Room code (e.g. A1B2C3)"
                aria-label="Room code"
                className="font-mono min-h-[44px] w-full rounded-lg border border-white/[0.14] bg-[#0B1120]/85 px-3.5 py-2.5 text-base sm:text-sm uppercase tracking-widest text-white placeholder-[#64748B] focus:border-[#F59E0B] focus:outline-none"
              />
              <button
                type="submit"
                className="cursor-pointer min-h-[44px] whitespace-nowrap shrink-0 rounded-lg border border-[#F59E0B]/60 bg-[#F59E0B]/15 px-4 py-2.5 text-sm font-semibold text-[#F59E0B] transition-colors hover:bg-[#F59E0B] hover:text-[#080E1A]"
              >
                Join
              </button>
            </form>
          </div>

          <div className="relative z-10 flex flex-col justify-end p-7 sm:p-12 lg:col-span-5">
            <div className="grid grid-cols-2 gap-6 border-t border-white/[0.14] pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
              <div>
                <div className="font-display tabular-nums text-3xl font-bold text-[#F8FAFC]">
                  {PLAYERS.length}
                </div>
                <div className="mt-0.5 text-xs text-[#94A3B8]">IPL, Legends &amp; WPL stars</div>
              </div>
              <div>
                <div className="font-display tabular-nums text-3xl font-bold text-[#F8FAFC]">
                  10
                </div>
                <div className="mt-0.5 text-xs text-[#94A3B8]">Franchise tables</div>
              </div>
              <div>
                <div className="font-display tabular-nums text-3xl font-bold text-[#F59E0B]">
                  ₹120 Cr
                </div>
                <div className="mt-0.5 text-xs text-[#94A3B8]">Mega Auction purse</div>
              </div>
              <div>
                <div className="font-display tabular-nums text-3xl font-bold text-[#10B981]">
                  Live WS
                </div>
                <div className="mt-0.5 text-xs text-[#94A3B8]">Synced room bidding</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Franchise Crest Strip (clean open row, tap any franchise to host) */}
      <section aria-label="IPL Franchises" className="mt-6 flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-white/[0.07] pb-4 sm:justify-between">
        {(['CSK', 'MI', 'RCB', 'KKR', 'SRH', 'RR', 'DC', 'PBKS', 'GT', 'LSG'] as const).map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => onOpenCreate(selectedFormat)}
            className="cursor-pointer group flex shrink-0 items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.05] active:scale-95"
          >
            <TeamCrest teamCode={code} size="xs" />
            <span className="font-mono text-xs font-semibold text-[#94A3B8] transition-colors group-hover:text-[#F8FAFC]">
              {code}
            </span>
          </button>
        ))}
      </section>

      {/* Auction Formats — Interactive Ledger + Live Spotlight */}
      <section className="mt-12">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-wide text-[#F8FAFC] sm:text-4xl">
              Pick Your Format
            </h2>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Tap any format to inspect purse depth, squad rules, and headline players.
            </p>
          </div>
        </div>

        {(() => {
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
              squad: 'Optional 18-min DQ',
              duration: '~50 min',
              desc: 'Complete 7-set franchise rebuild with optional retentions, RTM cards, live trades, and post-auction season sim.',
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
              desc: 'High-tempo draft featuring marquee icons and proven match-winners. Built for fast, competitive rooms.',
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
              desc: 'Tighter budgets demand disciplined bidding wars and clever value buys before the accelerated round.',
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
              squad: 'Vintage + Modern',
              duration: '~18 min',
              desc: 'Draft Lara, Ponting, Akram, Murali, ABD, Gayle, Raina, and Malinga alongside modern-day superstars.',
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
              squad: 'Mixed showcase',
              duration: '~14 min',
              desc: 'Build around Mandhana, Perry, Mooney, Harmanpreet, Devine, Kerr, and Sciver-Brunt in an expanded showcase pool.',
              stars: 'Mandhana · Perry · Harmanpreet · Mooney · Kerr · Nat Sciver',
              action: 'Host WPL Showcase',
            },
          ];
          const active = formats.find((f) => f.format === selectedFormat) ?? formats[0];

          return (
            <div className="mt-6 grid gap-8 lg:grid-cols-12 lg:items-start">
              {/* Interactive Format Ledger */}
              <div className="divide-y divide-white/[0.08] border-y border-white/[0.08] lg:col-span-7">
                {formats.map((item) => {
                  const isActive = item.format === selectedFormat;
                  return (
                    <button
                      key={item.format}
                      type="button"
                      onClick={() => setSelectedFormat(item.format)}
                      className={`cursor-pointer group flex w-full items-center gap-4 px-2 py-4 text-left transition-colors sm:px-3 ${
                        isActive ? 'bg-white/[0.04]' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <span
                        className={`font-mono text-xs tabular-nums transition-colors ${
                          isActive ? 'font-bold text-[#F59E0B]' : 'text-[#64748B]'
                        }`}
                      >
                        {item.index}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2.5">
                          <span
                            className={`font-display text-2xl font-bold tracking-wide transition-colors ${
                              isActive ? 'text-[#F8FAFC]' : 'text-[#CBD5E1] group-hover:text-white'
                            }`}
                          >
                            {item.title}
                          </span>
                          <span className="font-mono text-xs tabular-nums text-[#94A3B8]">
                            {item.purse} · {item.duration}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[#64748B] sm:text-[13px]">
                          {item.squad}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <div
                          className={`font-display tabular-nums text-2xl font-bold leading-none transition-colors sm:text-3xl ${
                            isActive ? 'text-[#F59E0B]' : 'text-[#94A3B8]'
                          }`}
                        >
                          {item.count}
                        </div>
                        <div className="font-mono text-[10px] text-[#64748B]">{item.unit}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Spotlight Preview Panel */}
              <div className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-gradient-to-br from-[#121D33] via-[#0E1627] to-[#0A101D] p-6 sm:p-7 lg:col-span-5">
                <div className="flex items-baseline justify-between gap-2 border-b border-white/[0.08] pb-4">
                  <span className="font-mono text-xs font-medium text-[#F59E0B]">
                    {active.index}. {active.title}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-[#94A3B8]">
                    {active.duration}
                  </span>
                </div>

                <div className="mt-5 flex items-baseline gap-3">
                  <span className="font-display tabular-nums text-6xl font-bold leading-none text-[#F8FAFC]">
                    {active.count}
                  </span>
                  <div className="text-sm text-[#94A3B8]">
                    <div className="font-semibold text-[#F8FAFC]">{active.unit} in pool</div>
                    <div className="font-mono text-xs text-[#F59E0B]">{active.purse} purse</div>
                  </div>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-[#CBD5E1]">{active.desc}</p>

                <div className="mt-5 border-t border-white/[0.08] pt-4">
                  <div className="text-[11px] font-semibold text-[#64748B]">Headline names</div>
                  <div className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">{active.stars}</div>
                </div>

                <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => onOpenCreate(active.format)}
                    className="cursor-pointer inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#F59E0B] px-5 text-sm font-bold text-[#080E1A] transition-colors hover:bg-[#FBBF24] active:scale-[0.98]"
                  >
                    {active.action}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={startingSolo}
                    onClick={async () => {
                      setStartingSolo(true);
                      try {
                        await onQuickPlaySolo(active.format);
                      } finally {
                        setStartingSolo(false);
                      }
                    }}
                    className="cursor-pointer inline-flex min-h-[46px] items-center justify-center whitespace-nowrap rounded-xl border border-white/[0.16] px-4 text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#F59E0B]/60 hover:text-[#F59E0B] disabled:opacity-60"
                  >
                    Solo vs AI
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </section>

      {/* Feature Split: Live Auction Room + Mini-Games */}
      <section className="mt-14 grid gap-6 lg:grid-cols-2">
        <div className="group flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#111A2E]">
          <div className="relative h-56 overflow-hidden bg-[#0B1120]">
            <img
              src={GAVEL_IMG}
              alt="Wooden auctioneer gavel on a dark podium"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#111A2E] via-transparent to-transparent" />
          </div>
          <div className="flex flex-1 flex-col justify-between p-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-[#94A3B8]">
                <Users className="h-3.5 w-3.5" />
                <span>Multiplayer · {publicRooms.length} public room{publicRooms.length === 1 ? '' : 's'}</span>
              </div>
              <h3 className="font-display mt-2 text-3xl font-bold tracking-wide text-[#F8FAFC]">
                Browse Live Auction Rooms
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#CBD5E1]">
                Drop into open lobbies, claim an available franchise seat, chat with rival owners,
                and out-bluff the room under the gavel clock.
              </p>
            </div>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => onNavigate('rooms')}
                className="cursor-pointer inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-white/[0.15] px-4 py-2 text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#F59E0B] hover:text-[#F59E0B]"
              >
                Open Live Rooms
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="group flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#111A2E]">
          <div className="relative h-56 overflow-hidden bg-[#0B1120]">
            <img
              src={GRID_IMG}
              alt="Red leather cricket ball next to wooden stumps"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#111A2E] via-transparent to-transparent" />
          </div>
          <div className="flex flex-1 flex-col justify-between p-6">
            <div>
              <div className="text-xs font-medium text-[#94A3B8]">
                Trivia Mini-Games · Instant Replay
              </div>
              <h3 className="font-display mt-2 text-3xl font-bold tracking-wide text-[#F8FAFC]">
                Cricket Grid &amp; Odd One Out
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#CBD5E1]">
                Test your franchise memory in a 3×3 IPL intersection grid or spot the outlier in
                rapid-fire Odd One Out rounds between auctions.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('grid')}
                className="cursor-pointer inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[#F59E0B] px-4 py-2 text-sm font-semibold text-[#0B1120] transition-colors hover:bg-[#FBBF24]"
              >
                <Grid3X3 className="h-4 w-4" />
                Cricket Grid
              </button>
              <button
                type="button"
                onClick={() => onNavigate('oddoneout')}
                className="cursor-pointer inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-white/[0.15] px-4 py-2 text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#F59E0B] hover:text-[#F59E0B]"
              >
                <HelpCircle className="h-4 w-4" />
                Odd One Out
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Saved Auction History */}
      {history.length > 0 && (
        <section className="mt-14">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-[#F59E0B]" />
            <h2 className="font-display text-3xl font-bold tracking-wide text-[#F8FAFC]">
              Recent Auctions
            </h2>
          </div>
          <div className="mt-5 overflow-x-auto rounded-xl border border-white/[0.08] bg-[#111A2E]">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-white/[0.07] text-xs font-medium text-[#94A3B8]">
                <tr>
                  <th className="px-5 py-3.5">Franchise</th>
                  <th className="px-5 py-3.5">Room</th>
                  <th className="px-5 py-3.5">Rank</th>
                  <th className="px-5 py-3.5">Score</th>
                  <th className="px-5 py-3.5">Top Buy</th>
                  <th className="px-5 py-3.5 text-right">Purse Left</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {history.slice(0, 6).map((rec) => (
                  <tr key={rec.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <TeamCrest teamCode={rec.userTeamCode} size="xs" />
                        <span className="font-semibold text-[#F8FAFC]">{rec.userTeamCode}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-[#CBD5E1]">
                      {rec.roomName}
                      <span className="mx-1.5 text-[#64748B]">·</span>
                      <span className="text-xs text-[#94A3B8]">{rec.format}</span>
                    </td>
                    <td className="tabular-nums px-5 py-3.5 font-mono text-[#F8FAFC]">
                      #{rec.userRank} / {rec.totalTeams}
                    </td>
                    <td className="tabular-nums px-5 py-3.5 font-mono font-semibold text-[#F59E0B]">
                      {rec.userScore}
                    </td>
                    <td className="px-5 py-3.5 text-[#CBD5E1]">
                      {rec.topBuyName}
                      {rec.topBuyPriceLakhs > 0 && (
                        <span className="tabular-nums ml-1.5 font-mono text-xs text-[#94A3B8]">
                          {formatLakhsToCrores(rec.topBuyPriceLakhs)}
                        </span>
                      )}
                    </td>
                    <td className="tabular-nums px-5 py-3.5 text-right font-mono text-[#10B981]">
                      {formatLakhsToCrores(rec.purseLeftLakhs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
};
