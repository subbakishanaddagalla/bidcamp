import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2, ChevronDown, ChevronUp } from 'lucide-react';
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
  customPlayers: CustomPlayerInput[];
}

interface CreateRoomModalProps {
  open: boolean;
  initialFormat?: AuctionFormat;
  initialDisplayName: string;
  onClose: () => void;
  onCreate: (payload: CreateRoomPayload) => Promise<void>;
}

const FORMAT_DETAILS: {
  id: AuctionFormat;
  title: string;
  meta: string;
}[] = [
  { id: 'EXPRESS', title: 'Express 36', meta: '36 players · ₹85 Cr' },
  { id: 'MINI', title: 'Mini Auction', meta: '52 players · ₹55 Cr' },
  { id: 'MEGA', title: 'Mega Auction', meta: `${IPL_PLAYERS.length} players · ₹120 Cr` },
  { id: 'LEGENDS', title: 'All-Time Legends', meta: '40 icons · ₹120 Cr' },
  { id: 'WPL', title: 'WPL Stars', meta: '32 stars · ₹85 Cr' },
];

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({
  open,
  initialFormat = 'EXPRESS',
  initialDisplayName,
  onClose,
  onCreate,
}) => {
  const [roomName, setRoomName] = useState('Friday Night IPL Auction');
  const [format, setFormat] = useState<AuctionFormat>(initialFormat);
  const [teamCount, setTeamCount] = useState(10);
  const [timerSeconds, setTimerSeconds] = useState(12);
  const [aiSpeed, setAiSpeed] = useState<'FAST' | 'NORMAL' | 'DRAMATIC'>('NORMAL');
  const [isPublic, setIsPublic] = useState(false);
  const [includeAiPlayers, setIncludeAiPlayers] = useState(true);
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
  const [cpRating, setCpRating] = useState('84');
  const [cpSpecialty, setCpSpecialty] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setFormat(initialFormat);
      setDisplayName(initialDisplayName || 'Skipper');
      setError(null);
      if (initialFormat === 'LEGENDS' || initialFormat === 'WPL') {
        setEnableRetentions(false);
      }
    }
  }, [open, initialFormat, initialDisplayName]);

  if (!open) return null;

  const availableTeams = DEFAULT_TEAM_ORDER.slice(0, teamCount);
  const activeTeam = availableTeams.includes(teamCode) ? teamCode : availableTeams[0];
  const isIplFormat = format !== 'LEGENDS' && format !== 'WPL';

  const handleAddCustomPlayer = () => {
    const trimmed = cpName.trim();
    if (!trimmed) return;
    if (customPlayers.length >= 20) return;
    const parsedRating = Number.parseInt(cpRating, 10);
    const safeRating = Number.isFinite(parsedRating)
      ? Math.max(65, Math.min(98, parsedRating))
      : 82;
    setCustomPlayers((prev) => [
      ...prev,
      {
        name: trimmed,
        country: cpCountry.trim() || 'India',
        role: cpRole,
        basePriceLakhs: cpBaseLakhs,
        rating: safeRating,
        specialty: cpSpecialty.trim() || undefined,
      },
    ]);
    setCpName('');
    setCpSpecialty('');
  };

  const handleFormatChange = (next: AuctionFormat) => {
    setFormat(next);
    if (next === 'LEGENDS' || next === 'WPL') {
      setEnableRetentions(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
        customPlayers,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create room.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-room-title"
    >
      <div className="animate-sheet-up w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-xl border border-white/[0.1] bg-[#111A2E] p-5 sm:p-8 pb-safe shadow-2xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/[0.15] sm:hidden" />
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] pb-4">
          <div>
            <h2
              id="create-room-title"
              className="font-display text-3xl font-bold tracking-wide text-[#F8FAFC]"
            >
              Create Auction Room
            </h2>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Play solo against AI managers or share the room code with friends.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="cursor-pointer rounded-md p-2 text-[#94A3B8] transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="room-name" className="block text-sm font-medium text-[#CBD5E1]">
                Room name
              </label>
              <input
                id="room-name"
                type="text"
                maxLength={40}
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-white/[0.1] bg-[#0B1120] px-3.5 py-2.5 text-sm text-white placeholder-[#64748B] focus:border-[#F59E0B] focus:outline-none"
                placeholder="e.g. Champions Mock Draft"
              />
            </div>
            <div>
              <label htmlFor="manager-name" className="block text-sm font-medium text-[#CBD5E1]">
                Your manager name
              </label>
              <input
                id="manager-name"
                type="text"
                maxLength={24}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-white/[0.1] bg-[#0B1120] px-3.5 py-2.5 text-sm text-white placeholder-[#64748B] focus:border-[#F59E0B] focus:outline-none"
                placeholder="e.g. Arjun"
              />
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-[#CBD5E1]">Auction format</span>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {FORMAT_DETAILS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleFormatChange(item.id)}
                  className={`cursor-pointer rounded-md border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                    format === item.id
                      ? 'border-[#F59E0B] bg-[#F59E0B]/10'
                      : 'border-white/[0.08] bg-[#0B1120] hover:border-white/[0.2]'
                  }`}
                >
                  <div className="text-sm font-semibold text-[#F8FAFC]">{item.title}</div>
                  <div className="mt-0.5 text-xs text-[#94A3B8]">{item.meta}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="team-count" className="block text-sm font-medium text-[#CBD5E1]">
                Franchises
              </label>
              <select
                id="team-count"
                value={teamCount}
                onChange={(e) => setTeamCount(Number(e.target.value))}
                className="mt-1.5 w-full rounded-md border border-white/[0.1] bg-[#0B1120] px-3 py-2.5 text-sm text-white focus:border-[#F59E0B] focus:outline-none"
              >
                <option value={4}>4 Teams</option>
                <option value={6}>6 Teams</option>
                <option value={8}>8 Teams</option>
                <option value={10}>10 Teams</option>
              </select>
            </div>
            <div>
              <label htmlFor="timer-sec" className="block text-sm font-medium text-[#CBD5E1]">
                Bid clock
              </label>
              <select
                id="timer-sec"
                value={timerSeconds}
                onChange={(e) => setTimerSeconds(Number(e.target.value))}
                className="mt-1.5 w-full rounded-md border border-white/[0.1] bg-[#0B1120] px-3 py-2.5 text-sm text-white focus:border-[#F59E0B] focus:outline-none"
              >
                <option value={8}>8 seconds</option>
                <option value={10}>10 seconds</option>
                <option value={12}>12 seconds</option>
                <option value={15}>15 seconds</option>
                <option value={20}>20 seconds</option>
              </select>
            </div>
            <div>
              <label htmlFor="ai-pace" className="block text-sm font-medium text-[#CBD5E1]">
                AI bidding pace
              </label>
              <select
                id="ai-pace"
                disabled={!isPublic && !includeAiPlayers}
                value={aiSpeed}
                onChange={(e) => setAiSpeed(e.target.value as 'FAST' | 'NORMAL' | 'DRAMATIC')}
                className="mt-1.5 w-full rounded-md border border-white/[0.1] bg-[#0B1120] px-3 py-2.5 text-sm text-white focus:border-[#F59E0B] focus:outline-none disabled:opacity-45"
              >
                <option value="FAST">Fast</option>
                <option value="NORMAL">Balanced</option>
                <option value="DRAMATIC">Dramatic</option>
              </select>
            </div>
          </div>

          {/* Private Room Prompt: Are AI players needed? */}
          {!isPublic && (
            <div className="rounded-lg border border-[#F59E0B]/35 bg-[#F59E0B]/8 p-4">
              <div className="text-sm font-semibold text-[#F8FAFC]">
                Do you need AI players in this private room?
              </div>
              <p className="mt-0.5 text-xs text-[#CBD5E1]">
                Choose whether empty franchise seats should be controlled by smart AI managers or left open for friends only.
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setIncludeAiPlayers(true)}
                  className={`cursor-pointer rounded-md border px-3.5 py-2.5 text-left transition-colors ${
                    includeAiPlayers
                      ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#F8FAFC]'
                      : 'border-white/[0.1] bg-[#0B1120] text-[#CBD5E1] hover:border-white/[0.25]'
                  }`}
                >
                  <div className="text-sm font-semibold">Yes, include AI players</div>
                  <div className="mt-0.5 text-xs text-[#94A3B8]">
                    AI bids for any unclaimed team seats
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setIncludeAiPlayers(false)}
                  className={`cursor-pointer rounded-md border px-3.5 py-2.5 text-left transition-colors ${
                    !includeAiPlayers
                      ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#F8FAFC]'
                      : 'border-white/[0.1] bg-[#0B1120] text-[#CBD5E1] hover:border-white/[0.25]'
                  }`}
                >
                  <div className="text-sm font-semibold">No, humans only</div>
                  <div className="mt-0.5 text-xs text-[#94A3B8]">
                    Only invited players will bid
                  </div>
                </button>
              </div>
            </div>
          )}

          <div>
            <span className="block text-sm font-medium text-[#CBD5E1]">Select your franchise</span>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {availableTeams.map((code) => {
                const selected = activeTeam === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setTeamCode(code)}
                    className={`cursor-pointer flex items-center gap-2 rounded-md border p-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                      selected
                        ? 'border-[#F59E0B] bg-[#F59E0B]/12'
                        : 'border-white/[0.08] bg-[#0B1120] hover:border-white/[0.2]'
                    }`}
                  >
                    <TeamCrest teamCode={code} size="xs" />
                    <span className="truncate text-xs font-semibold text-[#F8FAFC]">
                      {FRANCHISE_MAP[code].code}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rules Toggles */}
          <div className="rounded-lg border border-white/[0.07] bg-[#0B1120]/60 p-4">
            <div className="text-xs font-semibold text-[#94A3B8]">Room Rules</div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label
                className={`flex items-center gap-2.5 text-sm ${
                  isIplFormat ? 'cursor-pointer text-[#CBD5E1]' : 'opacity-45 text-[#64748B]'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!isIplFormat}
                  checked={isIplFormat && enableRetentions}
                  onChange={(e) => setEnableRetentions(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#F59E0B]"
                />
                <span>Pre-auction retentions (2 stars/team)</span>
              </label>
              <label
                className={`flex items-center gap-2.5 text-sm ${
                  isIplFormat ? 'cursor-pointer text-[#CBD5E1]' : 'opacity-45 text-[#64748B]'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!isIplFormat}
                  checked={isIplFormat && enableRtm}
                  onChange={(e) => setEnableRtm(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#F59E0B]"
                />
                <span>Enable Right to Match (RTM) cards</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#F59E0B]"
                />
                <span>List in Live Rooms</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={autoStart}
                  onChange={(e) => setAutoStart(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#F59E0B]"
                />
                <span>Start immediately</span>
              </label>
            </div>
          </div>

          {/* Custom Player Pool Builder */}
          <div className="rounded-lg border border-white/[0.07] bg-[#0B1120]/60">
            <button
              type="button"
              onClick={() => setShowCustomForm((v) => !v)}
              className="cursor-pointer flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-[#CBD5E1] hover:text-white"
            >
              <span>
                Add Custom Players{' '}
                {customPlayers.length > 0 && (
                  <span className="ml-1.5 font-mono text-xs text-[#F59E0B]">
                    ({customPlayers.length})
                  </span>
                )}
              </span>
              {showCustomForm ? (
                <ChevronUp className="h-4 w-4 text-[#94A3B8]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#94A3B8]" />
              )}
            </button>

            {showCustomForm && (
              <div className="space-y-3 border-t border-white/[0.07] p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cp-name" className="block text-[11px] font-medium text-[#94A3B8]">
                      Player name
                    </label>
                    <input
                      id="cp-name"
                      type="text"
                      maxLength={32}
                      value={cpName}
                      onChange={(e) => setCpName(e.target.value)}
                      placeholder="e.g. Aryan Sharma"
                      className="mt-1 min-h-[40px] w-full rounded-md border border-white/[0.1] bg-[#111A2E] px-3 py-2 text-xs text-white placeholder-[#64748B] focus:border-[#F59E0B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="cp-country" className="block text-[11px] font-medium text-[#94A3B8]">
                      Country
                    </label>
                    <input
                      id="cp-country"
                      type="text"
                      maxLength={24}
                      value={cpCountry}
                      onChange={(e) => setCpCountry(e.target.value)}
                      placeholder="e.g. India"
                      className="mt-1 min-h-[40px] w-full rounded-md border border-white/[0.1] bg-[#111A2E] px-3 py-2 text-xs text-white placeholder-[#64748B] focus:border-[#F59E0B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="cp-role" className="block text-[11px] font-medium text-[#94A3B8]">
                      Role
                    </label>
                    <select
                      id="cp-role"
                      value={cpRole}
                      onChange={(e) => setCpRole(e.target.value as PlayerRole)}
                      className="mt-1 min-h-[40px] w-full rounded-md border border-white/[0.1] bg-[#111A2E] px-3 py-2 text-xs text-white focus:border-[#F59E0B] focus:outline-none"
                    >
                      <option value="BAT">Batter</option>
                      <option value="BOWL">Bowler</option>
                      <option value="AR">All-Rounder</option>
                      <option value="WK">Wicketkeeper</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cp-base" className="block text-[11px] font-medium text-[#94A3B8]">
                      Base price
                    </label>
                    <select
                      id="cp-base"
                      value={cpBaseLakhs}
                      onChange={(e) => setCpBaseLakhs(Number(e.target.value))}
                      className="mt-1 min-h-[40px] w-full rounded-md border border-white/[0.1] bg-[#111A2E] px-3 py-2 text-xs text-white focus:border-[#F59E0B] focus:outline-none"
                    >
                      <option value={30}>Base ₹30 L</option>
                      <option value={50}>Base ₹50 L</option>
                      <option value={100}>Base ₹1 Cr</option>
                      <option value={150}>Base ₹1.5 Cr</option>
                      <option value={200}>Base ₹2 Cr</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cp-rating" className="block text-[11px] font-medium text-[#94A3B8]">
                      Overall rating (65–98)
                    </label>
                    <input
                      id="cp-rating"
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      value={cpRating}
                      onChange={(e) => setCpRating(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="84"
                      className="mt-1 min-h-[40px] w-full rounded-md border border-white/[0.1] bg-[#111A2E] px-3 py-2 text-xs font-mono text-white placeholder-[#64748B] focus:border-[#F59E0B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="cp-spec" className="block text-[11px] font-medium text-[#94A3B8]">
                      Specialty (optional)
                    </label>
                    <input
                      id="cp-spec"
                      type="text"
                      maxLength={30}
                      value={cpSpecialty}
                      onChange={(e) => setCpSpecialty(e.target.value)}
                      placeholder="e.g. Finisher"
                      className="mt-1 min-h-[40px] w-full rounded-md border border-white/[0.1] bg-[#111A2E] px-3 py-2 text-xs text-white placeholder-[#64748B] focus:border-[#F59E0B] focus:outline-none"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-[#64748B]">
                  Rating controls AI bidding aggression, trade value, and match simulation strength.
                </p>
                <button
                  type="button"
                  onClick={handleAddCustomPlayer}
                  disabled={!cpName.trim()}
                  className="cursor-pointer inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#F59E0B]/50 bg-[#F59E0B]/10 px-3.5 py-2 text-xs font-semibold text-[#F59E0B] hover:bg-[#F59E0B]/20 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add to Pool
                </button>

                {customPlayers.length > 0 && (
                  <ul className="divide-y divide-white/[0.06] pt-1 text-xs">
                    {customPlayers.map((p, idx) => (
                      <li key={`${p.name}-${idx}`} className="flex items-center justify-between py-2">
                        <span className="text-[#F8FAFC]">
                          {p.name}{' '}
                          <span className="text-[#94A3B8]">
                            · {ROLE_LABELS[p.role]} · {p.country} · {formatLakhsToCrores(p.basePriceLakhs)} · {p.rating} OVR
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCustomPlayers((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`Remove ${p.name}`}
                          className="cursor-pointer p-1 text-[#94A3B8] hover:text-[#EF4444]"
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

          {error && <p className="text-sm text-[#EF4444]">{error}</p>}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer whitespace-nowrap rounded-md border border-white/[0.12] px-4 py-2.5 text-sm font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.05]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer whitespace-nowrap rounded-md bg-[#F59E0B] px-5 py-2.5 text-sm font-semibold text-[#0B1120] transition-colors hover:bg-[#FBBF24] disabled:opacity-60"
            >
              {submitting ? 'Creating...' : autoStart ? 'Start Auction' : 'Create Room'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
