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
  AuctioneerMode,
  CustomPlayerInput,
  PlayerRole,
  TeamCode,
} from '../shared/types.ts';
import { ROLE_LABELS, formatLakhsToCrores } from '../shared/types.ts';
import { getFranchisePersonality } from '../shared/franchiseAI.ts';
import { TeamCrest } from './TeamCrest.tsx';
import { IPL_PLAYERS } from '../data/players.ts';

export interface CreateRoomPayload {
  roomName: string;
  format: AuctionFormat;
  teamCount: number;
  timerSeconds: number;
  isPublic: boolean;
  aiSpeed: 'FAST' | 'NORMAL' | 'DRAMATIC';
  auctioneerMode?: AuctioneerMode;
  teamCode: TeamCode;
  displayName: string;
  autoStart: boolean;
  enableRetentions: boolean;
  enableRtm: boolean;
  includeAiPlayers: boolean;
  enforceMin18Rule: boolean;
  customPlayers: CustomPlayerInput[];
  isOfficial?: boolean;
}

interface CreateRoomModalProps {
  open: boolean;
  initialFormat?: AuctionFormat;
  initialDisplayName: string;
  isSiteOwner?: boolean;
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
    duration: '~75 min',
    tagline: 'Full IPL 574-player rebuild with retentions, RTM & trades',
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
    count: '359',
    unit: 'players',
    purse: '₹42–72 Cr',
    duration: '~45 min',
    tagline: 'Real carryover squads, asymmetric purses & ₹18 Cr OS cap',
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
    count: '85',
    unit: 'stars',
    purse: '₹15 Cr',
    duration: '~15 min',
    tagline: '5-team WPL draft · ₹10L–₹50L slabs · max 6 overseas',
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

const WPL_BASE_PRICE_OPTIONS: { lakhs: number; label: string }[] = [
  { lakhs: 10, label: '10L' },
  { lakhs: 20, label: '20L' },
  { lakhs: 30, label: '30L' },
  { lakhs: 40, label: '40L' },
  { lakhs: 50, label: '50L' },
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
  return lum > 0.52 ? '#050811' : '#FFFFFF';
}

function getReadableOnDark(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#38f4ff';
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum >= 0.36) return hex;
  // Blend dark team primaries toward white so text/borders stay legible on dark surfaces
  const factor = Math.min(0.68, (0.45 - lum) * 1.45);
  const mix = (c: number) => Math.round(c + (255 - c) * factor);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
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
    className={`group flex w-full items-center justify-between gap-4 py-3.5 text-left transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
      disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer hover:opacity-95'
    }`}
  >
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="text-[14px] font-semibold text-white">{title}</span>
        <span
          className={`font-mono text-[11px] font-semibold ${
            checked && !disabled ? 'text-accent' : 'text-muted'
          }`}
        >
          {stateLabel}
        </span>
      </div>
      <p className="mt-0.5 text-[12px] leading-snug text-muted">{description}</p>
    </div>

    <span
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
        checked && !disabled ? 'border-accent bg-accent' : 'border-line bg-subtle'
      }`}
      aria-hidden="true"
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full shadow-sm transition-transform duration-150 ${
          checked && !disabled ? 'translate-x-6 bg-accent-ink' : 'translate-x-0.5 bg-muted'
        }`}
      />
    </span>
  </button>
);

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({
  open,
  initialFormat = 'EXPRESS',
  initialDisplayName,
  isSiteOwner = false,
  onClose,
  onCreate,
}) => {
  const [step, setStep] = useState<BuilderStep>('format');
  const [stepDir, setStepDir] = useState<'right' | 'left'>('right');
  const [roomName, setRoomName] = useState(ROOM_NAME_IDEAS[0]);
  const [format, setFormat] = useState<AuctionFormat>(initialFormat);
  const [teamCount, setTeamCount] = useState(initialFormat === 'WPL' ? 5 : 10);
  const [timerSeconds, setTimerSeconds] = useState(12);
  const [aiSpeed, setAiSpeed] = useState<'FAST' | 'NORMAL' | 'DRAMATIC'>('NORMAL');
  const [auctioneerMode, setAuctioneerMode] = useState<AuctioneerMode>('CLASSIC');
  const [isPublic, setIsPublic] = useState(false);
  const [isOfficial, setIsOfficial] = useState(false);
  const [includeAiPlayers, setIncludeAiPlayers] = useState(true);
  const [enforceMin18Rule, setEnforceMin18Rule] = useState(
    initialFormat === 'MEGA' || initialFormat === 'MINI'
  );
  const [autoStart, setAutoStart] = useState(false);
  const [enableRetentions, setEnableRetentions] = useState(initialFormat === 'MINI');
  const [enableRtm, setEnableRtm] = useState(
    initialFormat === 'MEGA' || initialFormat === 'EXPRESS'
  );
  const [displayName, setDisplayName] = useState(initialDisplayName || 'Skipper');
  const [teamCode, setTeamCode] = useState<TeamCode>('RCB');
  const [customPlayers, setCustomPlayers] = useState<CustomPlayerInput[]>([]);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [cpName, setCpName] = useState('');
  const [cpCountry, setCpCountry] = useState('India');
  const [cpRole, setCpRole] = useState<PlayerRole>('BAT');
  const [cpBaseLakhs, setCpBaseLakhs] = useState(initialFormat === 'WPL' ? 30 : 100);
  const [cpRating, setCpRating] = useState(84);
  const [cpSpecialty, setCpSpecialty] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setStep('format');
      setStepDir('right');
      setFormat(initialFormat);
      setTeamCount(initialFormat === 'WPL' ? 5 : 10);
      setEnforceMin18Rule(initialFormat === 'MEGA' || initialFormat === 'MINI');
      setEnableRetentions(initialFormat === 'MINI');
      setEnableRtm(initialFormat === 'MEGA' || initialFormat === 'EXPRESS');
      setCpBaseLakhs(initialFormat === 'WPL' ? 30 : 100);
      setDisplayName(initialDisplayName || 'Skipper');
      setIsOfficial(false);
      setError(null);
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
  const rawAccentHex = activeFranchise.primaryColor;
  // Keep team colors crisp and readable on the dark stadium modal
  const accentHex = getReadableOnDark(rawAccentHex);
  const accentFill = rawAccentHex;
  const accentInk = getContrastInk(accentFill);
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
    setEnforceMin18Rule(next === 'MEGA' || next === 'MINI');
    if (next === 'WPL') {
      setTeamCount(5);
      setEnableRetentions(false);
      setEnableRtm(false);
      setCpBaseLakhs(30);
    } else if (next === 'MINI') {
      setTeamCount((prev) => (prev === 5 ? 10 : prev));
      setEnableRetentions(true);
      setEnableRtm(false);
      setCpBaseLakhs(100);
    } else if (next === 'MEGA') {
      setTeamCount((prev) => (prev === 5 ? 10 : prev));
      setEnableRetentions(false);
      setEnableRtm(true);
      setCpBaseLakhs(100);
    } else if (next === 'EXPRESS') {
      setTeamCount((prev) => (prev === 5 ? 10 : prev));
      setEnableRetentions(false);
      setEnableRtm(true);
      setCpBaseLakhs(100);
    } else {
      setTeamCount((prev) => (prev === 5 ? 10 : prev));
      setEnableRetentions(false);
      setEnableRtm(false);
      setCpBaseLakhs(100);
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
        auctioneerMode,
        teamCode: activeTeam,
        displayName: displayName.trim() || 'Skipper',
        autoStart,
        enableRetentions: isIplFormat ? enableRetentions : false,
        enableRtm: isIplFormat && format !== 'MINI' ? enableRtm : false,
        includeAiPlayers: isPublic ? true : includeAiPlayers,
        enforceMin18Rule,
        customPlayers,
        ...(isSiteOwner && isOfficial ? { isOfficial: true } : {}),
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
      className="bc-modal-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-5 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-room-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-sheet-up relative flex max-h-[93dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[24px] bg-surface shadow-[0_24px_64px_rgba(0,0,0,0.6)] sm:rounded-[20px] border border-line">
        {/* Subtle cyan-tinted top wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-44 transition-colors duration-300"
          style={{
            background: 'linear-gradient(180deg, rgba(0, 240, 255, 0.08) 0%, transparent 100%)',
          }}
        />

        {/* Sheet Grabber + Title Row */}
        <div className="relative z-10 shrink-0 px-4 pt-2.5 sm:px-7 sm:pt-5">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-input-line sm:hidden" />

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="create-room-title"
                className="font-display text-[26px] font-bold leading-none tracking-wide text-white sm:text-[32px]"
              >
                Host Auction Room
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="cursor-pointer flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Live Perforated Match-Day Auction Pass */}
          <div className="relative mt-3.5 overflow-hidden rounded-xl border border-line bg-canvas transition-colors duration-300">
            <span
              aria-hidden="true"
              className="absolute -left-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-r border-line bg-surface"
            />
            <span
              aria-hidden="true"
              className="absolute -right-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-l border-line bg-surface"
            />

            <div className="flex items-stretch">
              <button
                type="button"
                onClick={() => goToStep('table')}
                title="Change franchise seat"
                className="cursor-pointer flex shrink-0 flex-col items-center justify-center gap-1 border-r border-dashed border-input-line px-4 py-3 transition-colors hover:bg-subtle/60 sm:px-5"
              >
                <div key={activeTeam} className="animate-seat-pop">
                  <TeamCrest teamCode={activeTeam} size="sm" />
                </div>
                <span
                  className="font-mono text-[11px] font-bold tracking-wider text-accent"
                >
                  {activeFranchise.code}
                </span>
              </button>

              <div className="min-w-0 flex-1 px-4 py-2.5 sm:px-5 sm:py-3">
                <div className="truncate font-display text-[20px] font-bold leading-tight tracking-wide text-white sm:text-[22px]">
                  {roomName.trim() || 'Untitled Auction'}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted sm:text-xs">
                  <span className="font-semibold text-white">{activeFormatMeta.title}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-ink-soft">{activeFormatMeta.purse}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-ink-soft">{teamCount} seats</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-ink-soft">{timerSeconds}s</span>
                </div>
                <div className="mt-1 flex items-center gap-1.5 truncate text-[11px] text-muted">
                  <MapPin className="h-3 w-3 shrink-0 text-accent" />
                  <span className="truncate">{activeFranchise.homeGround}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{displayName.trim() || 'Skipper'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* 3-Step Direct-Jump Progress Rail */}
          <div className="mt-3.5 grid grid-cols-3 border-b border-subtle">
            {STEPS.map((s) => {
              const active = step === s.id;
              const visited = STEPS.findIndex((x) => x.id === s.id) < stepIndex;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goToStep(s.id)}
                  className={`cursor-pointer relative flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:text-sm ${
                    active ? 'text-white' : visited ? 'text-ink-soft' : 'text-muted hover:text-white'
                  }`}
                >
                  <span
                    className={`font-mono text-[11px] font-bold ${
                      active ? 'text-accent' : 'text-muted'
                    }`}
                  >
                    {s.num}
                  </span>
                  <span>{s.label}</span>
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 bottom-0 h-[2px] transition-all duration-200 ${
                      active ? 'bg-accent opacity-100 shadow-[0_0_8px_rgba(0,240,255,0.7)]' : 'bg-transparent opacity-0'
                    }`}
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
                <div className="divide-y divide-subtle sm:grid sm:grid-cols-2 sm:gap-x-6 sm:divide-y-0">
                  {FORMAT_DETAILS.map((item) => {
                    const selected = format === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleFormatChange(item.id)}
                        className={`cursor-pointer group relative flex w-full items-center gap-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:border-b sm:border-subtle sm:py-3.5 ${
                          item.flagship ? 'sm:col-span-2' : ''
                        }`}
                      >
                        <div className="flex w-14 shrink-0 flex-col items-end pr-1 sm:w-16">
                          <span
                            className={`font-display tabular-nums text-[30px] font-bold leading-none transition-colors sm:text-[34px] ${
                              selected ? 'text-accent' : 'text-muted'
                            }`}
                          >
                            {item.count}
                          </span>
                          <span className="font-mono text-[10px] leading-tight text-muted">
                            {item.unit}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span
                              className={`text-[15px] font-bold transition-colors sm:text-base ${
                                selected ? 'text-white' : 'text-ink-soft group-hover:text-white'
                              }`}
                            >
                              {item.title}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-muted">
                              {item.purse} · {item.duration}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[12px] text-muted sm:whitespace-normal">
                            {item.tagline}
                          </p>
                        </div>

                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-all duration-150 ${
                            selected
                              ? 'border-accent bg-accent text-accent-ink shadow-xs'
                              : 'border-line bg-subtle text-transparent'
                          }`}
                          aria-hidden="true"
                        >
                          <Check className="h-3.5 w-3.5 stroke-[2.8]" />
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 grid gap-4 border-t border-subtle pt-5 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="room-name" className="text-xs font-semibold text-white">
                        Room name
                      </label>
                      <button
                        type="button"
                        onClick={shuffleRoomName}
                        className="cursor-pointer inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:text-accent-hover transition-colors"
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
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-input-line bg-surface px-3 py-2 text-base font-medium text-ink placeholder-placeholder transition-colors focus:border-accent focus:outline-none sm:text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="manager-name" className="block text-xs font-semibold text-ink">
                      Your name (manager)
                    </label>
                    <input
                      id="manager-name"
                      type="text"
                      maxLength={24}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Arjun"
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-input-line bg-surface px-3 py-2 text-base font-medium text-ink placeholder-placeholder transition-colors focus:border-accent focus:outline-none sm:text-sm"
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-ink">Tap a seat to claim it</div>
                    <div className="text-[11px] text-muted">
                      {availableTeams.length} franchises around the table
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-0.5 rounded-lg bg-subtle p-0.5 border border-line">
                    {[4, 5, 6, 8, 10].map((count) => {
                      const active = teamCount === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setTeamCount(count)}
                          className={`cursor-pointer min-h-[38px] min-w-[38px] rounded-md px-2.5 font-mono text-xs font-bold tabular-nums transition-colors ${
                            active
                              ? 'bg-accent text-accent-ink shadow-xs'
                              : 'text-muted hover:text-white hover:bg-subtle-hover'
                          }`}
                        >
                          {count}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Interactive Oval Auction Table */}
                <div className="relative mx-auto mt-3 h-[272px] w-full max-w-[460px] select-none sm:h-[300px]">
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-[8%] inset-y-[10%] rounded-full border border-accent/25 transition-colors duration-300"
                    style={{
                      background: 'radial-gradient(ellipse at center, rgba(0, 240, 255, 0.16) 0%, #0d1527 58%, #060a14 100%)',
                      boxShadow: '0 0 28px rgba(0, 240, 255, 0.10), inset 0 0 24px rgba(0,0,0,0.7)',
                    }}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-[22%] inset-y-[24%] rounded-full border border-dashed border-accent/20"
                  />

                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-12 text-center">
                    <Gavel className="mb-1.5 h-5 w-5 text-accent" />
                    <div
                      key={activeTeam}
                      className="animate-seat-pop font-display text-[26px] sm:text-[30px] font-bold leading-none tracking-wide text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]"
                    >
                      {activeFranchise.name}
                    </div>
                    <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft">
                      <Trophy className="h-3.5 w-3.5 text-gold shrink-0" />
                      <span className="truncate">{titleText}</span>
                    </div>
                    <div className="mt-1 font-mono text-xs text-accent font-semibold">
                      {activeFormatMeta.purse} purse
                    </div>
                  </div>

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
                          borderColor: selected ? franchise.primaryColor : 'rgba(148, 163, 184, 0.28)',
                          boxShadow: selected
                            ? `0 0 0 3px ${hexToRgba(franchise.primaryColor, 0.45)}, 0 0 20px ${hexToRgba(franchise.primaryColor, 0.5)}`
                            : '0 2px 8px rgba(0,0,0,0.5)',
                        }}
                        className={`cursor-pointer absolute flex h-[54px] w-[54px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-2 bg-surface transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:h-[60px] sm:w-[60px] ${
                          selected ? 'z-20 scale-110 ring-2 ring-white/70' : 'z-10 opacity-85 hover:opacity-100'
                        }`}
                      >
                        <TeamCrest teamCode={code} size="xs" className="!h-6 !w-6 !rounded-md sm:!h-7 sm:!w-7" />
                        <span className="mt-0.5 font-mono text-[9px] font-bold leading-none text-white sm:text-[10px]">
                          {franchise.code}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <p className="mt-1 text-center text-xs text-muted">
                  Playing as{' '}
                  <strong className="font-semibold text-white">{activeFranchise.name}</strong>
                  {' · '}
                  <span className="text-ink-soft">{activeFranchise.homeGround}</span>
                </p>
                <p className="mt-0.5 text-center text-[11px] text-muted">
                  AI scouting style:{' '}
                  <span className="text-accent-text">{getFranchisePersonality(activeTeam).styleLabel}</span>
                </p>

                <div className="mt-5 grid gap-4 border-t border-subtle pt-4 sm:grid-cols-2">
                  <div>
                    <span className="text-xs font-semibold text-white">
                      Empty seats filled by
                    </span>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isPublic}
                        onClick={() => setIncludeAiPlayers(true)}
                        className={`cursor-pointer min-h-[44px] rounded-lg border text-xs font-semibold transition-colors disabled:opacity-70 ${
                          isPublic || includeAiPlayers
                            ? 'border-accent bg-accent text-accent-ink shadow-xs'
                            : 'border-input-line text-muted hover:text-white'
                        }`}
                      >
                        AI Managers
                      </button>
                      <button
                        type="button"
                        disabled={isPublic}
                        onClick={() => setIncludeAiPlayers(false)}
                        className={`cursor-pointer min-h-[44px] rounded-lg border text-xs font-semibold transition-colors disabled:opacity-40 ${
                          !isPublic && !includeAiPlayers
                            ? 'border-accent bg-accent text-accent-ink shadow-xs'
                            : 'border-input-line text-muted hover:text-white'
                        }`}
                      >
                        Friends Only
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="text-xs font-semibold text-ink">AI bidding pace</span>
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
                              active ? '' : 'border-input-line text-muted hover:text-ink'
                            }`}
                            style={
                              active
                                ? { backgroundColor: hexToRgba(accentFill, 0.22), borderColor: accentHex, color: '#FFFFFF' }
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
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">Bid clock per paddle</span>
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
                            active ? '' : 'border-input-line bg-canvas text-ink hover:border-muted'
                          }`}
                          style={
                            active
                              ? { backgroundColor: accentFill, borderColor: accentFill, color: accentInk }
                              : undefined
                          }
                        >
                          <span className="font-display tabular-nums text-[22px] font-bold leading-none">
                            {opt.sec}s
                          </span>
                          <span
                            className="mt-0.5 text-[10px] font-medium"
                            style={{ color: active ? accentInk : 'var(--bc-muted)', opacity: active ? 0.85 : 1 }}
                          >
                            {opt.feel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Auctioneer Vibe Mode */}
                <div className="mt-4 border-t border-subtle pt-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">Auctioneer Vibe</span>
                    <span className="text-[11px] text-muted">Controls clock tension &amp; pace</span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'CLASSIC', label: 'Classic', desc: 'Measured gavel' },
                        { id: 'BLITZ', label: 'Blitz', desc: 'Rapid fire' },
                        { id: 'DRAMA', label: 'Drama', desc: 'Slow suspense' },
                      ] as const
                    ).map((m) => {
                      const active = auctioneerMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setAuctioneerMode(m.id)}
                          className={`cursor-pointer rounded-lg border px-2.5 py-2 text-center transition-colors ${
                            active
                              ? 'border-accent bg-accent-soft text-ink'
                              : 'border-input-line bg-canvas text-muted hover:text-ink'
                          }`}
                        >
                          <div className={`text-xs font-bold ${active ? 'text-accent-text' : 'text-ink'}`}>
                            {m.label}
                          </div>
                          <div className="text-[10px] text-muted">{m.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 divide-y divide-subtle border-t border-subtle">
                  <SwitchRow
                    title="18-player minimum rule"
                    description="Disqualify any franchise finishing with fewer than 18 players."
                    checked={enforceMin18Rule}
                    accentHex={accentFill}
                    stateLabel={enforceMin18Rule ? 'DQ under 18' : 'Relaxed'}
                    onToggle={() => setEnforceMin18Rule((v) => !v)}
                  />
                  <SwitchRow
                    title="Right to Match (RTM) cards"
                    description={
                      !isIplFormat
                        ? 'Available in IPL Mega & Express formats only.'
                        : format === 'MINI'
                          ? 'Real IPL rule: RTM cards are disabled in Mini Auctions (₹18 Cr overseas fee cap applies).'
                          : 'Previous franchise raises RTM, winning bidder gets ONE final hike, then RTM decides.'
                    }
                    checked={isIplFormat && format !== 'MINI' && enableRtm}
                    disabled={!isIplFormat || format === 'MINI'}
                    accentHex={accentFill}
                    stateLabel={
                      !isIplFormat
                        ? 'IPL only'
                        : format === 'MINI'
                          ? 'Mega only'
                          : enableRtm
                            ? 'On (New Rule)'
                            : 'Off'
                    }
                    onToggle={() => setEnableRtm((v) => !v)}
                  />
                  <SwitchRow
                    title={format === 'MINI' ? 'Carryover franchise squads' : 'Pre-auction retentions'}
                    description={
                      !isIplFormat
                        ? 'Available in IPL formats only.'
                        : format === 'MINI'
                          ? 'Teams start with 11–13 retained players deducted from ₹120 Cr (realistic ₹42–72 Cr left).'
                          : 'Open the Retention & RTM Room (up to 6 total: max 5 capped, max 2 Indian uncapped).'
                    }
                    checked={isIplFormat && enableRetentions}
                    disabled={!isIplFormat}
                    accentHex={accentFill}
                    stateLabel={
                      !isIplFormat
                        ? 'IPL only'
                        : format === 'MINI'
                          ? enableRetentions
                            ? 'Carryover Cores'
                            : 'Blank ₹55 Cr'
                          : enableRetentions
                            ? 'Retention Room'
                            : 'Off'
                    }
                    onToggle={() => setEnableRetentions((v) => !v)}
                  />
                  <SwitchRow
                    title="List in Public Rooms"
                    description="Open your room for anyone browsing Rooms (includes AI seats)."
                    checked={isPublic}
                    accentHex={accentFill}
                    stateLabel={isPublic ? 'Public' : 'Invite code'}
                    onToggle={() => setIsPublic((v) => !v)}
                  />
                  {isSiteOwner && (
                    <SwitchRow
                      title="Verified Official Tournament"
                      description="Marks this table with the Official badge and keeps your Creator Host powers active across devices."
                      checked={isOfficial}
                      accentHex={accentFill}
                      stateLabel={isOfficial ? 'Official' : 'Standard'}
                      onToggle={() => setIsOfficial((v) => !v)}
                    />
                  )}
                  <SwitchRow
                    title="Start immediately"
                    description={
                      (format === 'MEGA' || format === 'EXPRESS') && enableRetentions
                        ? 'Skip the lobby and jump straight into the Retention & RTM Room.'
                        : 'Skip the lobby waiting room and drop lot 1 as soon as you enter.'
                    }
                    checked={autoStart}
                    accentHex={accentFill}
                    stateLabel={autoStart ? 'Instant' : 'Lobby first'}
                    onToggle={() => setAutoStart((v) => !v)}
                  />
                </div>

                <div className="mt-2 border-t border-subtle pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCustomForm((v) => !v)}
                    className="cursor-pointer flex min-h-[46px] w-full items-center justify-between text-left"
                  >
                    <span className="text-sm font-semibold text-ink">
                      Add custom players{' '}
                      <span className="font-mono text-xs font-normal text-muted">
                        {customPlayers.length > 0 ? `(${customPlayers.length}/20 added)` : 'optional'}
                      </span>
                    </span>
                    {showCustomForm ? (
                      <ChevronUp className="h-4 w-4 text-muted" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted" />
                    )}
                  </button>

                  {showCustomForm && (
                    <div className="space-y-4 pb-2 pt-2">
                      <div
                        className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3"
                        style={{
                          background: `linear-gradient(110deg, ${hexToRgba(accentFill, 0.16)} 0%, var(--bc-canvas) 65%)`,
                        }}
                      >
                        <div className="min-w-0">
                          <div className="font-display truncate text-[22px] font-bold leading-tight text-ink">
                            {cpName.trim() || 'Your Custom Star'}
                          </div>
                          <div className="mt-0.5 truncate text-xs text-muted">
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
                          <div className="font-mono text-[10px] text-muted">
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
                          className="col-span-2 min-h-[42px] rounded-lg border border-input-line bg-surface px-3 text-base text-ink placeholder-placeholder focus:border-accent focus:outline-none sm:col-span-1 sm:text-sm"
                        />
                        <input
                          type="text"
                          maxLength={24}
                          value={cpCountry}
                          onChange={(e) => setCpCountry(e.target.value)}
                          placeholder="Country"
                          aria-label="Custom player country"
                          className="col-span-2 min-h-[42px] rounded-lg border border-input-line bg-surface px-3 text-base text-ink placeholder-placeholder focus:border-accent focus:outline-none sm:col-span-1 sm:text-sm"
                        />
                        <input
                          type="text"
                          maxLength={30}
                          value={cpSpecialty}
                          onChange={(e) => setCpSpecialty(e.target.value)}
                          placeholder="Specialty (e.g. Finisher)"
                          aria-label="Custom player specialty"
                          className="col-span-2 min-h-[42px] rounded-lg border border-input-line bg-surface px-3 text-base text-ink placeholder-placeholder focus:border-accent focus:outline-none sm:text-sm"
                        />
                      </div>

                      <div className="grid grid-cols-4 gap-1.5">
                        {(['BAT', 'BOWL', 'AR', 'WK'] as PlayerRole[]).map((r) => {
                          const active = cpRole === r;
                          return (
                            <button
                              key={r}
                              type="button"
                              onClick={() => setCpRole(r)}
                              className={`cursor-pointer min-h-[40px] rounded-lg border text-xs font-bold transition-colors ${
                                active ? '' : 'border-input-line text-muted hover:text-ink'
                              }`}
                              style={
                                active
                                  ? { backgroundColor: accentFill, borderColor: accentFill, color: accentInk }
                                  : undefined
                              }
                            >
                              {r}
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-5 gap-1.5">
                        {(format === 'WPL' ? WPL_BASE_PRICE_OPTIONS : BASE_PRICE_OPTIONS).map((bp) => {
                          const active = cpBaseLakhs === bp.lakhs;
                          return (
                            <button
                              key={bp.lakhs}
                              type="button"
                              onClick={() => setCpBaseLakhs(bp.lakhs)}
                              className={`cursor-pointer min-h-[38px] rounded-lg border font-mono text-[11px] font-semibold transition-colors ${
                                active ? '' : 'border-input-line text-muted hover:text-ink'
                              }`}
                              style={
                                active
                                  ? { backgroundColor: hexToRgba(accentFill, 0.22), borderColor: accentHex, color: '#FFFFFF' }
                                  : undefined
                              }
                            >
                              {bp.label}
                            </button>
                          );
                        })}
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-xs text-muted">
                          <span>Rating strength</span>
                          <span className="font-mono font-bold text-ink tabular-nums">{cpRating}</span>
                        </div>
                        <input
                          type="range"
                          min={65}
                          max={98}
                          value={cpRating}
                          onChange={(e) => setCpRating(Number(e.target.value))}
                          className="mt-1.5 h-2 w-full cursor-pointer appearance-none rounded-full bg-subtle"
                          style={{ accentColor: accentFill }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleAddCustomPlayer}
                        disabled={!cpName.trim() || customPlayers.length >= 20}
                        className="cursor-pointer inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-4 text-xs font-bold transition-colors disabled:opacity-40"
                        style={{
                          borderColor: accentHex,
                          color: accentHex,
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add player to pool
                      </button>

                      {customPlayers.length > 0 && (
                        <ul className="divide-y divide-subtle text-xs">
                          {customPlayers.map((p, idx) => (
                            <li key={`${p.name}-${idx}`} className="flex items-center justify-between gap-2 py-2">
                              <span className="min-w-0 truncate text-ink">
                                {p.name}{' '}
                                <span className="font-mono text-muted">
                                  · {p.role} · {formatLakhsToCrores(p.basePriceLakhs)} · {p.rating}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomPlayers((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label={`Remove ${p.name}`}
                                className="cursor-pointer shrink-0 p-1.5 text-muted hover:text-crimson"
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

            {error && <p className="mt-3 text-sm font-medium text-crimson">{error}</p>}
          </div>

          {/* Pinned Action Footer */}
          <div className="shrink-0 border-t border-subtle bg-canvas px-4 pt-3 pb-[calc(0.85rem+env(safe-area-inset-bottom,0px))] sm:px-7">
            <div className="flex items-center gap-2.5">
              {stepIndex > 0 ? (
                <button
                  type="button"
                  onClick={() => goToStep(STEPS[stepIndex - 1].id)}
                  className="cursor-pointer inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1 rounded-xl border border-input-line bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle sm:px-4"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span className="hidden sm:inline">Back</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer min-h-[46px] shrink-0 whitespace-nowrap rounded-xl border border-input-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-subtle"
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
                    className="cursor-pointer min-h-[46px] whitespace-nowrap rounded-xl px-3 text-xs font-semibold text-muted transition-colors hover:text-ink disabled:opacity-50"
                  >
                    {submitting ? 'Launching...' : 'Quick launch'}
                  </button>
                  <button
                    type="button"
                    onClick={() => goToStep(STEPS[stepIndex + 1].id)}
                    className="cursor-pointer inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-5 text-sm font-semibold transition-transform active:scale-[0.99]"
                    style={{ backgroundColor: accentFill, color: accentInk }}
                  >
                    <span>Next: {STEPS[stepIndex + 1].label}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  className="cursor-pointer inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 text-sm font-semibold transition-transform active:scale-[0.99] disabled:opacity-60"
                  style={{ backgroundColor: accentFill, color: accentInk }}
                >
                  <Gavel className="h-4 w-4" />
                  <span>
                    {submitting
                      ? 'Creating room...'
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
