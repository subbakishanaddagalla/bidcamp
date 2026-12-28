import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Dices,
  Gavel,
  MapPin,
  Plus,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { DEFAULT_TEAM_ORDER, FRANCHISE_MAP } from '../data/teams.ts';
import type {
  AuctionFormat,
  CustomPlayerInput,
  PlayerRole,
  TeamCode,
} from '../shared/types.ts';
import { ROLE_LABELS, formatLakhsToCrores } from '../shared/types.ts';
import { TeamCrest } from './TeamCrest.tsx';
import { IPL_PLAYERS } from '../data/players.ts';

export interface CreateRoomPayload {
  roomName: string;
  format: AuctionFormat;
  teamCount: number;
  timerSeconds: number;
  isPublic: boolean;
  aiSpeed: 'FAST' | 'NORMAL' | 'DRAMATIC';
  teamCode: TeamCode;
  displayName: string;
  autoStart: boolean;
  enableRetentions: boolean;
  enableRtm: boolean;
  includeAiPlayers: boolean;
  enforceMin18Rule: boolean;
  customPlayers: CustomPlayerInput[];
}

interface CreateRoomModalProps {
  open: boolean;
  initialFormat?: AuctionFormat;
  initialDisplayName: string;
  onClose: () => void;
  onCreate: (payload: CreateRoomPayload) => Promise<void>;
}

type BuilderStep = 'format' | 'table' | 'rules';

const STEPS: { id: BuilderStep; num: string; label: string }[] = [
  { id: 'format', num: '01', label: 'Format' },
  { id: 'table', num: '02', label: 'Table' },
  { id: 'rules', num: '03', label: 'Rules' },
];

const ROOM_NAME_IDEAS = [
  'Friday Night Auction',
  'Chinnaswamy Bidding War',
  'Wankhede Final Call',
  'Eden Gardens Mega Draft',
  'Powerplay Purses',
  'Midnight Gavel Club',
  'Super Over Spend-Off',
  'Champions Mock Table',
  'Chepauk War Room',
  'Under the Floodlights',
];

const FORMAT_DETAILS: {
  id: AuctionFormat;
  title: string;
  count: string;
  unit: string;
  purse: string;
  duration: string;
  tagline: string;
  flagship?: boolean;
}[] = [
  {
    id: 'MEGA',
    title: 'Mega Auction',
    count: `${IPL_PLAYERS.length}`,
    unit: 'players',
    purse: '₹120 Cr',
    duration: '~50 min',
    tagline: 'Full 7-set rebuild with retentions, RTM & trades',
    flagship: true,
  },
  {
    id: 'EXPRESS',
    title: 'Express 80',
    count: '80',
    unit: 'players',
    purse: '₹85 Cr',
    duration: '~15 min',
    tagline: 'Fast marquee & match-winner sprint',
  },
  {
    id: 'MINI',
    title: 'Mini Auction',
    count: '120',
    unit: 'players',
    purse: '₹55 Cr',
    duration: '~22 min',
    tagline: 'Tight purse, clever value steals',
  },
  {
    id: 'LEGENDS',
    title: 'All-Time Legends',
    count: '80',
    unit: 'icons',
    purse: '₹120 Cr',
    duration: '~18 min',
    tagline: 'Vintage greats meet modern superstars',
  },
  {
    id: 'WPL',
    title: 'WPL Stars',
    count: '64',
    unit: 'stars',
    purse: '₹85 Cr',
    duration: '~14 min',
    tagline: 'Expanded marquee showcase pool',
  },
];

const CLOCK_OPTIONS: { sec: number; feel: string }[] = [
  { sec: 8, feel: 'Blitz' },
  { sec: 10, feel: 'Snappy' },
  { sec: 12, feel: 'Classic' },
  { sec: 15, feel: 'Tactical' },
  { sec: 20, feel: 'Unhurried' },
];

const BASE_PRICE_OPTIONS: { lakhs: number; label: string }[] = [
  { lakhs: 30, label: '30L' },
  { lakhs: 50, label: '50L' },
  { lakhs: 100, label: '1 Cr' },
  { lakhs: 150, label: '1.5 Cr' },
  { lakhs: 200, label: '2 Cr' },
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return `rgba(245, 158, 11, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getContrastInk(hex: string): string {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.56 ? '#090D16' : '#FFFFFF';
}

interface SwitchRowProps {
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  accentHex: string;
  stateLabel: string;
  onToggle: () => void;
}

const SwitchRow: React.FC<SwitchRowProps> = ({
  title,
  description,
  checked,
  disabled = false,
  accentHex,
  stateLabel,
  onToggle,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={onToggle}
    className={`group flex w-full items-center justify-between gap-4 py-3.5 text-left transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
      disabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:opacity-95'
    }`}
  >
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="text-[14px] font-semibold text-[#F8FAFC]">{title}</span>
        <span
          className="font-mono text-[11px] font-medium"
          style={{ color: checked && !disabled ? accentHex : '#64748B' }}
        >
          {stateLabel}
        </span>
      </div>
      <p className="mt-0.5 text-[12px] leading-snug text-[#94A3B8]">{description}</p>
    </div>

    <span
      className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors"
      style={{
        backgroundColor: checked && !disabled ? accentHex : 'rgba(255,255,255,0.06)',
        borderColor: checked && !disabled ? accentHex : 'rgba(255,255,255,0.16)',
      }}
      aria-hidden="true"
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full shadow-sm transition-transform duration-150 ${
          checked && !disabled ? 'translate-x-6' : 'translate-x-0.5'
        }`}
        style={{
          backgroundColor: checked && !disabled ? getContrastInk(accentHex) : '#94A3B8',
        }}
      />
    </span>
  </button>
);

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({
  open,
  initialFormat = 'EXPRESS',
  initialDisplayName,
  onClose,
  onCreate,
}) => {
  const [step, setStep] = useState<BuilderStep>('format');
  const [stepDir, setStepDir] = useState<'right' | 'left'>('right');
  const [roomName, setRoomName] = useState(ROOM_NAME_IDEAS[0]);
  const [format, setFormat] = useState<AuctionFormat>(initialFormat);
  const [teamCount, setTeamCount] = useState(10);
  const [timerSeconds, setTimerSeconds] = useState(12);
  const [aiSpeed, setAiSpeed] = useState<'FAST' | 'NORMAL' | 'DRAMATIC'>('NORMAL');
  const [isPublic, setIsPublic] = useState(false);
  const [includeAiPlayers, setIncludeAiPlayers] = useState(true);
  const [enforceMin18Rule, setEnforceMin18Rule] = useState(initialFormat === 'MEGA');
  const [autoStart, setAutoStart] = useState(false);
  const [enableRetentions, setEnableRetentions] = useState(false);
  const [enableRtm, setEnableRtm] = useState(true);
  const [displayName, setDisplayName] = useState(initialDisplayName || 'Skipper');
  const [teamCode, setTeamCode] = useState<TeamCode>('RCB');
  const [customPlayers, setCustomPlayers] = useState<CustomPlayerInput[]>([]);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [cpName, setCpName] = useState('');
  const [cpCountry, setCpCountry] = useState('India');
  const [cpRole, setCpRole] = useState<PlayerRole>('BAT');
  const [cpBaseLakhs, setCpBaseLakhs] = useState(100);
  const [cpRating, setCpRating] = useState(84);
  const [cpSpecialty, setCpSpecialty] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setStep('format');
      setStepDir('right');
      setFormat(initialFormat);
      setEnforceMin18Rule(initialFormat === 'MEGA');
      setDisplayName(initialDisplayName || 'Skipper');
      setError(null);
      if (initialFormat === 'LEGENDS' || initialFormat === 'WPL') {
        setEnableRetentions(false);
      }
    }
  }, [open, initialFormat, initialDisplayName]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const availableTeams = DEFAULT_TEAM_ORDER.slice(0, teamCount);
  const activeTeam: TeamCode = availableTeams.includes(teamCode) ? teamCode : availableTeams[0];
  const activeFranchise = FRANCHISE_MAP[activeTeam];
  const accentHex = activeFranchise.primaryColor;
  const accentInk = getContrastInk(accentHex);
  const isIplFormat = format !== 'LEGENDS' && format !== 'WPL';
  const activeFormatMeta = FORMAT_DETAILS.find((f) => f.id === format) ?? FORMAT_DETAILS[0];
  const stepIndex = STEPS.findIndex((s) => s.id === step);

  // Calculate oval auction table coordinates for 4, 6, 8, or 10 franchise seats
  const seatPositions = useMemo(() => {
    return availableTeams.map((code, idx) => {
      const angle = (idx / availableTeams.length) * Math.PI * 2 - Math.PI / 2;
      // Percent coordinates inside the oval container so it scales cleanly on any phone width
      const x = 50 + Math.cos(angle) * 41.5;
      const y = 50 + Math.sin(angle) * 38.5;
      return { code, x, y };
    });
  }, [availableTeams]);

  if (!open) return null;

  const goToStep = (target: BuilderStep) => {
    const nextIdx = STEPS.findIndex((s) => s.id === target);
    setStepDir(nextIdx >= stepIndex ? 'right' : 'left');
    setStep(target);
  };

  const shuffleRoomName = () => {
    const candidates = ROOM_NAME_IDEAS.filter((n) => n !== roomName);
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    if (pick) setRoomName(pick);
  };

  const handleFormatChange = (next: AuctionFormat) => {
    setFormat(next);
    setEnforceMin18Rule(next === 'MEGA');
    if (next === 'LEGENDS' || next === 'WPL') {
      setEnableRetentions(false);
    }
  };

  const handleAddCustomPlayer = () => {
    const trimmed = cpName.trim();
    if (!trimmed || customPlayers.length >= 20) return;
    setCustomPlayers((prev) => [
      ...prev,
      {
        name: trimmed,
        country: cpCountry.trim() || 'India',
        role: cpRole,
        basePriceLakhs: cpBaseLakhs,
        rating: Math.max(65, Math.min(98, cpRating)),
        specialty: cpSpecialty.trim() || undefined,
      },
    ]);
    setCpName('');
    setCpSpecialty('');
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await onCreate({
        roomName: roomName.trim() || `${format} Auction Room`,
        format,
        teamCount,
        timerSeconds,
        isPublic,
        aiSpeed,
        teamCode: activeTeam,
        displayName: displayName.trim() || 'Skipper',
        autoStart,
        enableRetentions: isIplFormat ? enableRetentions : false,
        enableRtm: isIplFormat ? enableRtm : false,
        includeAiPlayers: isPublic ? true : includeAiPlayers,
        enforceMin18Rule,
        customPlayers,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create room.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeClock = CLOCK_OPTIONS.find((c) => c.sec === timerSeconds);
  const titleText =
    activeFranchise.titles === 0
      ? 'Hunting maiden title'
      : `${activeFranchise.titles}× IPL champion${activeFranchise.titles > 1 ? 's' : ''}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-room-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-sheet-up relative flex max-h-[93dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[24px] bg-[#0B111E] shadow-[0_24px_80px_rgba(0,0,0,0.75)] sm:rounded-[20px]">
        {/* Subtle franchise-tinted ambient wash across the top stage */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-52 transition-colors duration-300"
          style={{
            background: `radial-gradient(ellipse 95% 80% at 22% -10%, ${hexToRgba(accentHex, 0.28)}, transparent 70%), linear-gradient(180deg, ${hexToRgba(accentHex, 0.08)} 0%, transparent 100%)`,
          }}
        />

        {/* Sheet Grabber + Title Row */}
        <div className="relative z-10 shrink-0 px-4 pt-2.5 sm:px-7 sm:pt-5">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/[0.2] sm:hidden" />

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="create-room-title"
                className="font-display text-[26px] font-bold leading-none tracking-wide text-[#F8FAFC] sm:text-[32px]"
              >
                Host Auction Table
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="cursor-pointer flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#94A3B8] transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Live Perforated Match-Day Auction Pass (updates dynamically with every choice!) */}
          <div
            className="relative mt-3.5 overflow-hidden rounded-xl border border-white/[0.12] bg-[#080D17]/80 backdrop-blur-sm transition-colors duration-300"
            style={{
              boxShadow: `inset 0 1px 0 ${hexToRgba(accentHex, 0.35)}`,
            }}
          >
            {/* Ticket notch cutouts */}
            <span
              aria-hidden="true"
              className="absolute -left-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-[#0B111E] border-r border-white/[0.12]"
            />
            <span
              aria-hidden="true"
              className="absolute -right-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-[#0B111E] border-l border-white/[0.12]"
            />

            <div className="flex items-stretch">
              {/* Left Stub: Franchise Seat */}
              <button
                type="button"
                onClick={() => goToStep('table')}
                title="Change franchise seat"
                className="cursor-pointer flex shrink-0 flex-col items-center justify-center gap-1 border-r border-dashed border-white/[0.16] px-4 py-3 transition-colors hover:bg-white/[0.04] sm:px-5"
              >
                <div key={activeTeam} className="animate-seat-pop">
                  <TeamCrest teamCode={activeTeam} size="sm" />
                </div>
                <span
                  className="font-mono text-[11px] font-bold tracking-wider"
                  style={{ color: accentHex }}
                >
                  {activeFranchise.code}
                </span>
              </button>

              {/* Right Ticket Body: Live Room Summary */}
              <div className="min-w-0 flex-1 px-4 py-2.5 sm:px-5 sm:py-3">
                <div className="truncate font-display text-[20px] font-bold leading-tight tracking-wide text-[#F8FAFC] sm:text-[22px]">
                  {roomName.trim() || 'Untitled Auction'}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#94A3B8] sm:text-xs">
                  <span className="font-medium text-[#CBD5E1]">{activeFormatMeta.title}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{activeFormatMeta.purse}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{teamCount} seats</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{timerSeconds}s</span>
                </div>
                <div className="mt-1 flex items-center gap-1.5 truncate text-[11px] text-[#64748B]">
                  <MapPin className="h-3 w-3 shrink-0" style={{ color: accentHex }} />
                  <span className="truncate">{activeFranchise.homeGround}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{displayName.trim() || 'Skipper'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* 3-Step Direct-Jump Progress Rail */}
          <div className="mt-3.5 grid grid-cols-3 border-b border-white/[0.08]">
            {STEPS.map((s) => {
              const active = step === s.id;
              const visited = STEPS.findIndex((x) => x.id === s.id) < stepIndex;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goToStep(s.id)}
                  className={`cursor-pointer relative flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/50 sm:text-sm ${
                    active ? 'text-[#F8FAFC]' : visited ? 'text-[#CBD5E1]' : 'text-[#64748B] hover:text-[#94A3B8]'
                  }`}
                >
                  <span
                    className="font-mono text-[11px]"
                    style={{ color: active ? accentHex : undefined }}
                  >
                    {s.num}
                  </span>
                  <span>{s.label}</span>
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] transition-all duration-200"
                    style={{
                      backgroundColor: active ? accentHex : 'transparent',
                      opacity: active ? 1 : 0,
                    }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="relative z-10 flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-7 sm:py-5">
            {/* STEP 01: FORMAT & ROOM IDENTITY */}
            {step === 'format' && (
              <div
                key="step-format"
                className={stepDir === 'right' ? 'animate-step-right' : 'animate-step-left'}
              >
                {/* Editorial Draft Format Strips (zero box-soup, huge tabular numbers!) */}
                <div className="divide-y divide-white/[0.07] sm:grid sm:grid-cols-2 sm:gap-x-6 sm:divide-y-0">
                  {FORMAT_DETAILS.map((item) => {
                    const selected = format === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleFormatChange(item.id)}
                        className={`cursor-pointer group relative flex w-full items-center gap-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 sm:border-b sm:border-white/[0.07] sm:py-3.5 ${
                          item.flagship ? 'sm:col-span-2' : ''
                        }`}
                      >
                        {/* Bold Draft Number Column */}
                        <div className="flex w-14 shrink-0 flex-col items-end pr-1 sm:w-16">
                          <span
                            className="font-display tabular-nums text-[30px] font-bold leading-none transition-colors sm:text-[34px]"
                            style={{ color: selected ? accentHex : '#E2E8F0' }}
                          >
                            {item.count}
                          </span>
                          <span className="font-mono text-[10px] leading-tight text-[#64748B]">
                            {item.unit}
                          </span>
                        </div>

                        {/* Format Details */}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span
                              className={`text-[15px] font-bold transition-colors sm:text-base ${
                                selected ? 'text-white' : 'text-[#CBD5E1] group-hover:text-white'
                              }`}
                            >
                              {item.title}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-[#94A3B8]">
                              {item.purse} · {item.duration}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[12px] text-[#64748B] sm:whitespace-normal">
                            {item.tagline}
                          </p>
                        </div>

                        {/* Clean Check Indicator */}
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-all duration-150"
                          style={{
                            borderColor: selected ? accentHex : 'rgba(255,255,255,0.16)',
                            backgroundColor: selected ? accentHex : 'transparent',
                            color: selected ? accentInk : 'transparent',
                          }}
                          aria-hidden="true"
                        >
                          <Check className="h-3.5 w-3.5 stroke-[2.8]" />
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Room Name & Manager Name (clean open inputs with Dice shuffle!) */}
                <div className="mt-5 grid gap-4 border-t border-white/[0.08] pt-5 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="room-name" className="text-xs font-semibold text-[#94A3B8]">
                        Room name
                      </label>
                      <button
                        type="button"
                        onClick={shuffleRoomName}
                        className="cursor-pointer inline-flex items-center gap-1 text-[11px] font-semibold transition-opacity hover:opacity-80"
                        style={{ color: accentHex }}
                      >
                        <Dices className="h-3.5 w-3.5" />
                        Shuffle
                      </button>
                    </div>
                    <input
                      id="room-name"
                      type="text"
                      maxLength={40}
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      placeholder="e.g. Wankhede Final Call"
                      className="mt-1.5 min-h-[44px] w-full border-b-2 border-white/[0.16] bg-white/[0.03] px-3 py-2 text-base font-medium text-white placeholder-[#64748B] rounded-t-lg transition-colors focus:border-white/70 focus:outline-none sm:text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="manager-name" className="block text-xs font-semibold text-[#94A3B8]">
                      Your name (manager)
                    </label>
                    <input
                      id="manager-name"
                      type="text"
                      maxLength={24}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Arjun"
                      className="mt-1.5 min-h-[44px] w-full border-b-2 border-white/[0.16] bg-white/[0.03] px-3 py-2 text-base font-medium text-white placeholder-[#64748B] rounded-t-lg transition-colors focus:border-white/70 focus:outline-none sm:text-sm"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 02: INTERACTIVE OVAL AUCTION TABLE */}
            {step === 'table' && (
              <div
                key="step-table"
                className={stepDir === 'right' ? 'animate-step-right' : 'animate-step-left'}
              >
                {/* Table Size Selector */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#CBD5E1]">Tap a seat to claim it</div>
                    <div className="text-[11px] text-[#64748B]">
                      {availableTeams.length} franchises around the table
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-0.5 border-b border-white/[0.12] pb-0.5">
                    {[4, 6, 8, 10].map((count) => {
                      const active = teamCount === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setTeamCount(count)}
                          className={`cursor-pointer min-h-[40px] min-w-[40px] rounded-lg px-2.5 font-mono text-xs font-bold tabular-nums transition-colors ${
                            active ? 'text-[#080D17]' : 'text-[#94A3B8] hover:text-white'
                          }`}
                          style={active ? { backgroundColor: accentHex, color: accentInk } : undefined}
                        >
                          {count}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Interactive Oval Auction Table */}
                <div className="relative mx-auto mt-3 h-[268px] w-full max-w-[440px] select-none sm:h-[296px]">
                  {/* Outer Table Ring */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-[10%] inset-y-[12%] rounded-full border border-white/[0.1] transition-colors duration-300"
                    style={{
                      background: `radial-gradient(ellipse at center, ${hexToRgba(accentHex, 0.14)} 0%, rgba(15,24,42,0.85) 68%, rgba(8,13,23,0.9) 100%)`,
                    }}
                  />
                  {/* Inner Pitch/Stage Dashed Ring */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-[23%] inset-y-[25%] rounded-full border border-dashed border-white/[0.14]"
                  />

                  {/* Center Gavel Hub showing claimed franchise */}
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-16 text-center">
                    <Gavel className="mb-1 h-4 w-4 transition-colors duration-300" style={{ color: accentHex }} />
                    <div
                      key={activeTeam}
                      className="animate-seat-pop font-display text-[22px] font-bold leading-none tracking-wide text-white sm:text-[26px]"
                    >
                      {activeFranchise.shortName}
                    </div>
                    <div className="mt-1 flex items-center gap-1 text-[10px] font-medium text-[#94A3B8]">
                      <Trophy className="h-3 w-3 shrink-0" style={{ color: accentHex }} />
                      <span className="truncate">{titleText}</span>
                    </div>
                  </div>

                  {/* Interactive Franchise Seats around the Oval */}
                  {seatPositions.map(({ code, x, y }) => {
                    const franchise = FRANCHISE_MAP[code];
                    const selected = activeTeam === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setTeamCode(code)}
                        aria-label={`Claim ${franchise.name}`}
                        aria-pressed={selected}
                        style={{
                          left: `${x}%`,
                          top: `${y}%`,
                          borderColor: selected ? franchise.primaryColor : 'rgba(255,255,255,0.14)',
                          boxShadow: selected
                            ? `0 0 0 3px ${hexToRgba(franchise.primaryColor, 0.28)}, 0 6px 18px rgba(0,0,0,0.45)`
                            : '0 4px 12px rgba(0,0,0,0.35)',
                        }}
                        className={`cursor-pointer absolute flex h-[54px] w-[54px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-2 bg-[#0B1220] transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-[60px] sm:w-[60px] ${
                          selected ? 'z-20 scale-110' : 'z-10'
                        }`}
                      >
                        <TeamCrest teamCode={code} size="xs" className="!h-6 !w-6 !rounded-md sm:!h-7 sm:!w-7" />
                        <span
                          className="mt-0.5 font-mono text-[9px] font-bold leading-none sm:text-[10px]"
                          style={{ color: selected ? franchise.primaryColor : '#CBD5E1' }}
                        >
                          {franchise.code}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Full name confirmation line */}
                <p className="mt-1 text-center text-xs text-[#94A3B8]">
                  Playing as{' '}
                  <strong className="font-semibold text-white">{activeFranchise.name}</strong>
                  {' · '}
                  {activeFranchise.homeGround}
                </p>

                {/* Opponents Mode + AI Pace (clean open segmented controls) */}
                <div className="mt-5 grid gap-4 border-t border-white/[0.08] pt-4 sm:grid-cols-2">
                  <div>
                    <span className="text-xs font-semibold text-[#94A3B8]">
                      Empty seats filled by
                    </span>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isPublic}
                        onClick={() => setIncludeAiPlayers(true)}
                        className={`cursor-pointer min-h-[44px] rounded-lg border text-xs font-bold transition-colors disabled:opacity-70 ${
                          isPublic || includeAiPlayers ? '' : 'border-white/[0.12] text-[#94A3B8] hover:text-white'
                        }`}
                        style={
                          isPublic || includeAiPlayers
                            ? { backgroundColor: accentHex, borderColor: accentHex, color: accentInk }
                            : undefined
                        }
                      >
                        AI Managers
                      </button>
                      <button
                        type="button"
                        disabled={isPublic}
                        onClick={() => setIncludeAiPlayers(false)}
                        className={`cursor-pointer min-h-[44px] rounded-lg border text-xs font-bold transition-colors disabled:opacity-40 ${
                          !isPublic && !includeAiPlayers ? '' : 'border-white/[0.12] text-[#94A3B8] hover:text-white'
                        }`}
                        style={
                          !isPublic && !includeAiPlayers
                            ? { backgroundColor: accentHex, borderColor: accentHex, color: accentInk }
                            : undefined
                        }
                      >
                        Friends Only
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="text-xs font-semibold text-[#94A3B8]">AI bidding pace</span>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'FAST', label: 'Fast' },
                          { id: 'NORMAL', label: 'Balanced' },
                          { id: 'DRAMATIC', label: 'Dramatic' },
                        ] as const
                      ).map((pace) => {
                        const disabledPace = !isPublic && !includeAiPlayers;
                        const active = aiSpeed === pace.id && !disabledPace;
                        return (
                          <button
                            key={pace.id}
                            type="button"
                            disabled={disabledPace}
                            onClick={() => setAiSpeed(pace.id)}
                            className={`cursor-pointer min-h-[44px] rounded-lg border text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                              active ? '' : 'border-white/[0.12] text-[#94A3B8] hover:text-white'
                            }`}
                            style={
                              active
                                ? { backgroundColor: hexToRgba(accentHex, 0.2), borderColor: accentHex, color: '#F8FAFC' }
                                : undefined
                            }
                          >
                            {pace.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 03: HOUSE RULES & LIVE CUSTOM PLAYER CARD */}
            {step === 'rules' && (
              <div
                key="step-rules"
                className={stepDir === 'right' ? 'animate-step-right' : 'animate-step-left'}
              >
                {/* Tactile Bid Clock Selector (zero native dropdowns!) */}
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-[#94A3B8]">Bid clock per paddle</span>
                    <span className="font-mono text-xs font-semibold" style={{ color: accentHex }}>
                      {timerSeconds}s · {activeClock?.feel}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-5 gap-2">
                    {CLOCK_OPTIONS.map((opt) => {
                      const active = timerSeconds === opt.sec;
                      return (
                        <button
                          key={opt.sec}
                          type="button"
                          onClick={() => setTimerSeconds(opt.sec)}
                          className={`cursor-pointer flex min-h-[54px] flex-col items-center justify-center rounded-lg border transition-transform active:scale-95 ${
                            active ? '' : 'border-white/[0.1] bg-white/[0.02] text-[#CBD5E1] hover:border-white/[0.24]'
                          }`}
                          style={
                            active
                              ? { backgroundColor: accentHex, borderColor: accentHex, color: accentInk }
                              : undefined
                          }
                        >
                          <span className="font-display tabular-nums text-[22px] font-bold leading-none">
                            {opt.sec}s
                          </span>
                          <span
                            className="mt-0.5 text-[10px] font-medium"
                            style={{ color: active ? accentInk : '#64748B', opacity: active ? 0.85 : 1 }}
                          >
                            {opt.feel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Open Hairline Switchboard */}
                <div className="mt-4 divide-y divide-white/[0.07] border-t border-white/[0.08]">
                  <SwitchRow
                    title="18-player minimum rule"
                    description="Disqualify any franchise finishing with fewer than 18 players."
                    checked={enforceMin18Rule}
                    accentHex={accentHex}
                    stateLabel={enforceMin18Rule ? 'DQ under 18' : 'Relaxed'}
                    onToggle={() => setEnforceMin18Rule((v) => !v)}
                  />
                  <SwitchRow
                    title="Right to Match (RTM) cards"
                    description={
                      isIplFormat
                        ? 'Previous franchise gets the final call to match the winning bid.'
                        : 'Available in IPL formats only.'
                    }
                    checked={isIplFormat && enableRtm}
                    disabled={!isIplFormat}
                    accentHex={accentHex}
                    stateLabel={isIplFormat ? (enableRtm ? 'On' : 'Off') : 'IPL only'}
                    onToggle={() => setEnableRtm((v) => !v)}
                  />
                  <SwitchRow
                    title="Pre-auction retentions"
                    description={
                      isIplFormat
                        ? 'Auto-retain 2 marquee stars per franchise before round 1.'
                        : 'Available in IPL formats only.'
                    }
                    checked={isIplFormat && enableRetentions}
                    disabled={!isIplFormat}
                    accentHex={accentHex}
                    stateLabel={isIplFormat ? (enableRetentions ? '2 stars/team' : 'Off') : 'IPL only'}
                    onToggle={() => setEnableRetentions((v) => !v)}
                  />
                  <SwitchRow
                    title="List in Live Rooms"
                    description="Make your table open for anyone browsing Live Rooms (includes AI seats)."
                    checked={isPublic}
                    accentHex={accentHex}
                    stateLabel={isPublic ? 'Public' : 'Invite code'}
                    onToggle={() => setIsPublic((v) => !v)}
                  />
                  <SwitchRow
                    title="Start immediately"
                    description="Skip the lobby waiting room and drop lot 1 as soon as you enter."
                    checked={autoStart}
                    accentHex={accentHex}
                    stateLabel={autoStart ? 'Instant' : 'Lobby first'}
                    onToggle={() => setAutoStart((v) => !v)}
                  />
                </div>

                {/* Expandable Custom Player Card Builder */}
                <div className="mt-2 border-t border-white/[0.08] pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCustomForm((v) => !v)}
                    className="cursor-pointer flex min-h-[46px] w-full items-center justify-between text-left"
                  >
                    <span className="text-sm font-semibold text-[#F8FAFC]">
                      Add custom players{' '}
                      <span className="font-mono text-xs font-normal text-[#94A3B8]">
                        {customPlayers.length > 0 ? `(${customPlayers.length}/20 added)` : 'optional'}
                      </span>
                    </span>
                    {showCustomForm ? (
                      <ChevronUp className="h-4 w-4 text-[#94A3B8]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#94A3B8]" />
                    )}
                  </button>

                  {showCustomForm && (
                    <div className="space-y-4 pb-2 pt-2">
                      {/* Live Trading Card Preview */}
                      <div
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.12] px-4 py-3"
                        style={{
                          background: `linear-gradient(110deg, ${hexToRgba(accentHex, 0.2)} 0%, rgba(15,24,42,0.85) 60%)`,
                        }}
                      >
                        <div className="min-w-0">
                          <div className="font-display truncate text-[22px] font-bold leading-tight text-white">
                            {cpName.trim() || 'Your Custom Star'}
                          </div>
                          <div className="mt-0.5 truncate text-xs text-[#CBD5E1]">
                            {ROLE_LABELS[cpRole]} · {cpCountry.trim() || 'India'}
                            {cpSpecialty.trim() ? ` · ${cpSpecialty.trim()}` : ''}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div
                            className="font-display tabular-nums text-[30px] font-bold leading-none"
                            style={{ color: accentHex }}
                          >
                            {cpRating}
                          </div>
                          <div className="font-mono text-[10px] text-[#CBD5E1]">
                            Base {formatLakhsToCrores(cpBaseLakhs)}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <input
                          type="text"
                          maxLength={32}
                          value={cpName}
                          onChange={(e) => setCpName(e.target.value)}
                          placeholder="Player name"
                          aria-label="Custom player name"
                          className="col-span-2 min-h-[42px] rounded-t-lg border-b-2 border-white/[0.16] bg-white/[0.03] px-3 text-base text-white placeholder-[#64748B] focus:border-white/70 focus:outline-none sm:col-span-1 sm:text-sm"
                        />
                        <input
                          type="text"
                          maxLength={24}
                          value={cpCountry}
                          onChange={(e) => setCpCountry(e.target.value)}
                          placeholder="Country"
                          aria-label="Custom player country"
                          className="col-span-2 min-h-[42px] rounded-t-lg border-b-2 border-white/[0.16] bg-white/[0.03] px-3 text-base text-white placeholder-[#64748B] focus:border-white/70 focus:outline-none sm:col-span-1 sm:text-sm"
                        />
                        <input
                          type="text"
                          maxLength={30}
                          value={cpSpecialty}
                          onChange={(e) => setCpSpecialty(e.target.value)}
                          placeholder="Specialty (e.g. Finisher)"
                          aria-label="Custom player specialty"
                          className="col-span-2 min-h-[42px] rounded-t-lg border-b-2 border-white/[0.16] bg-white/[0.03] px-3 text-base text-white placeholder-[#64748B] focus:border-white/70 focus:outline-none sm:text-sm"
                        />
                      </div>

                      {/* Tactile Role Chips */}
                      <div className="grid grid-cols-4 gap-1.5">
                        {(['BAT', 'BOWL', 'AR', 'WK'] as PlayerRole[]).map((r) => {
                          const active = cpRole === r;
                          return (
                            <button
                              key={r}
                              type="button"
                              onClick={() => setCpRole(r)}
                              className={`cursor-pointer min-h-[40px] rounded-lg border text-xs font-bold transition-colors ${
                                active ? '' : 'border-white/[0.1] text-[#94A3B8] hover:text-white'
                              }`}
                              style={
                                active
                                  ? { backgroundColor: accentHex, borderColor: accentHex, color: accentInk }
                                  : undefined
                              }
                            >
                              {r}
                            </button>
                          );
                        })}
                      </div>

                      {/* Base Price Strip */}
                      <div className="grid grid-cols-5 gap-1.5">
                        {BASE_PRICE_OPTIONS.map((bp) => {
                          const active = cpBaseLakhs === bp.lakhs;
                          return (
                            <button
                              key={bp.lakhs}
                              type="button"
                              onClick={() => setCpBaseLakhs(bp.lakhs)}
                              className={`cursor-pointer min-h-[38px] rounded-lg border font-mono text-[11px] font-semibold transition-colors ${
                                active ? '' : 'border-white/[0.1] text-[#94A3B8] hover:text-white'
                              }`}
                              style={
                                active
                                  ? { backgroundColor: hexToRgba(accentHex, 0.22), borderColor: accentHex, color: '#FFFFFF' }
                                  : undefined
                              }
                            >
                              {bp.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Tactile Rating Slider */}
                      <div>
                        <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                          <span>Rating strength</span>
                          <span className="font-mono font-bold text-white tabular-nums">{cpRating}</span>
                        </div>
                        <input
                          type="range"
                          min={65}
                          max={98}
                          value={cpRating}
                          onChange={(e) => setCpRating(Number(e.target.value))}
                          className="mt-1.5 h-2 w-full cursor-pointer appearance-none rounded-full bg-white/[0.12]"
                          style={{ accentColor: accentHex }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleAddCustomPlayer}
                        disabled={!cpName.trim() || customPlayers.length >= 20}
                        className="cursor-pointer inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-4 text-xs font-bold transition-colors disabled:opacity-40"
                        style={{
                          borderColor: hexToRgba(accentHex, 0.65),
                          color: accentHex,
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add player to pool
                      </button>

                      {customPlayers.length > 0 && (
                        <ul className="divide-y divide-white/[0.06] text-xs">
                          {customPlayers.map((p, idx) => (
                            <li key={`${p.name}-${idx}`} className="flex items-center justify-between gap-2 py-2">
                              <span className="min-w-0 truncate text-[#F8FAFC]">
                                {p.name}{' '}
                                <span className="font-mono text-[#94A3B8]">
                                  · {p.role} · {formatLakhsToCrores(p.basePriceLakhs)} · {p.rating}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomPlayers((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label={`Remove ${p.name}`}
                                className="cursor-pointer shrink-0 p-1.5 text-[#94A3B8] hover:text-[#EF4444]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {error && <p className="mt-3 text-sm font-medium text-[#EF4444]">{error}</p>}
          </div>

          {/* Pinned Interactive Action Footer */}
          <div className="shrink-0 border-t border-white/[0.08] bg-[#090E1A]/95 px-4 pt-3 pb-[calc(0.85rem+env(safe-area-inset-bottom,0px))] backdrop-blur-md sm:px-7">
            <div className="flex items-center gap-2.5">
              {stepIndex > 0 ? (
                <button
                  type="button"
                  onClick={() => goToStep(STEPS[stepIndex - 1].id)}
                  className="cursor-pointer inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1 rounded-xl border border-white/[0.14] px-3.5 text-sm font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.06] sm:px-4"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span className="hidden sm:inline">Back</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer min-h-[46px] shrink-0 whitespace-nowrap rounded-xl border border-white/[0.14] px-4 text-sm font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
              )}

              {stepIndex < STEPS.length - 1 ? (
                <>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSubmit()}
                    className="cursor-pointer min-h-[46px] whitespace-nowrap rounded-xl px-3 text-xs font-semibold text-[#94A3B8] transition-colors hover:text-white disabled:opacity-50"
                  >
                    {submitting ? 'Launching...' : 'Quick launch'}
                  </button>
                  <button
                    type="button"
                    onClick={() => goToStep(STEPS[stepIndex + 1].id)}
                    className="cursor-pointer inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-5 text-sm font-bold transition-transform active:scale-[0.99]"
                    style={{ backgroundColor: accentHex, color: accentInk }}
                  >
                    <span>Next: {STEPS[stepIndex + 1].label}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  className="cursor-pointer inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 text-sm font-bold transition-transform active:scale-[0.99] disabled:opacity-60"
                  style={{ backgroundColor: accentHex, color: accentInk }}
                >
                  <Gavel className="h-4 w-4" />
                  <span>
                    {submitting
                      ? 'Creating table...'
                      : autoStart
                        ? `Launch ${activeFranchise.code}`
                        : `Create ${activeFranchise.code} Room`}
                  </span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
