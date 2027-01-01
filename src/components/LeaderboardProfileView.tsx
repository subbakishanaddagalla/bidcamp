import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Crown,
  Download,
  Eye,
  EyeOff,
  LogIn,
  LogOut,
  Pencil,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  FORMAT_LABELS,
  formatLakhsToCrores,
  type SavedAuctionRecord,
  type TeamCode,
} from '../shared/types.ts';
import { useFirebaseAuth } from '../firebase/AuthContext.tsx';
import {
  deleteProfileByOwner,
  fetchGlobalLeaderboard,
  fetchSeasons,
  getResultTimestampMs,
  moderateProfile,
  resetSeasonByOwner,
  type CareerProfile,
  type SeasonDoc,
  type SiteAnnouncement,
} from '../firebase/careerService.ts';
import { FRANCHISE_MAP } from '../data/teams.ts';
import { TeamCrest } from './TeamCrest.tsx';
import { SiteAnnouncementBar } from './SiteAnnouncementBar.tsx';

type PageTab = 'leaderboard' | 'profile';
type LeaderboardMetric = 'trophies' | 'winRate' | 'bestXi' | 'bestSteal';

interface LeaderboardProfileViewProps {
  initialTab?: PageTab;
  guestName: string;
  guestHistory: SavedAuctionRecord[];
  announcement?: SiteAnnouncement | null;
  onSaveAnnouncement?: (payload: { text: string; roomCode?: string; active: boolean }) => Promise<void>;
  onJoinRoomCode?: (code: string) => void;
  onEditGuestName: () => void;
  onSyncDisplayName: (name: string) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BC';
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function formatDateShort(ms: number): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

function isValidTeamCode(code: string): code is TeamCode {
  return Boolean(code && code in FRANCHISE_MAP);
}

const ProfileAvatar: React.FC<{ name: string; photoURL?: string; size?: 'sm' | 'lg' }> = ({
  name,
  photoURL,
  size = 'sm',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const dim = size === 'lg' ? 'h-16 w-16 text-xl' : 'h-9 w-9 text-xs';
  if (photoURL && !imgFailed) {
    return (
      <img
        src={photoURL}
        alt={name}
        onError={() => setImgFailed(true)}
        referrerPolicy="no-referrer"
        className={`${dim} shrink-0 rounded-full object-cover ring-1 ring-white/15`}
      />
    );
  }
  return (
    <span
      className={`${dim} flex shrink-0 items-center justify-center rounded-full bg-subtle font-mono font-bold text-accent-text ring-1 ring-white/10`}
    >
      {getInitials(name)}
    </span>
  );
};

export const LeaderboardProfileView: React.FC<LeaderboardProfileViewProps> = ({
  initialTab = 'leaderboard',
  guestName,
  guestHistory,
  announcement = null,
  onSaveAnnouncement,
  onJoinRoomCode,
  onEditGuestName,
  onSyncDisplayName,
}) => {
  const {
    authReady,
    user,
    profile,
    results,
    profileLoading,
    authBusy,
    authError,
    isSiteOwner,
    signInWithGoogle,
    signOutUser,
    refreshProfile,
    updatePreferences,
  } = useFirebaseAuth();

  const [tab, setTab] = useState<PageTab>(initialTab);
  const [metric, setMetric] = useState<LeaderboardMetric>('trophies');
  const [multiplayerOnly, setMultiplayerOnly] = useState(false);
  const [leaders, setLeaders] = useState<CareerProfile[]>([]);
  const [loadingLeaders, setLoadingLeaders] = useState(false);
  const [leaderError, setLeaderError] = useState<string | null>(null);
  const [currentSeason, setCurrentSeason] = useState<SeasonDoc>({
    seasonNumber: 1,
    label: 'Season 1',
    isCurrent: true,
    championUid: '',
    championName: '',
    championTrophies: 0,
    championWinRatePct: 0,
    championBestXiScore: 0,
  });
  const [seasonArchives, setSeasonArchives] = useState<SeasonDoc[]>([]);
  const [confirmSeasonReset, setConfirmSeasonReset] = useState(false);
  const [resettingSeason, setResettingSeason] = useState(false);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [moderatingUid, setModeratingUid] = useState<string | null>(null);
  const [renamingUid, setRenamingUid] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [ownerFeedback, setOwnerFeedback] = useState<string | null>(null);

  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [savingPrefs, setSavingPrefs] = useState(false);

  const loadLeaderboard = useCallback(async () => {
    setLoadingLeaders(true);
    setLeaderError(null);
    try {
      const [list, seasonData] = await Promise.all([
        fetchGlobalLeaderboard(100, isSiteOwner),
        fetchSeasons(),
      ]);
      setLeaders(list);
      setCurrentSeason(seasonData.current);
      setSeasonArchives(seasonData.archives);
    } catch {
      setLeaderError('Could not load global rankings right now. Please retry.');
    } finally {
      setLoadingLeaders(false);
    }
  }, [isSiteOwner]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const rankedLeaders = useMemo(() => {
    const base = leaders.filter((p) => {
      if (multiplayerOnly) return p.multiplayerPlayed > 0;
      return true;
    });

    const getWinRate = (p: CareerProfile) =>
      multiplayerOnly
        ? p.multiplayerPlayed > 0
          ? (p.multiplayerWins * 100) / p.multiplayerPlayed
          : 0
        : p.winRatePct;

    const getPlayed = (p: CareerProfile) =>
      multiplayerOnly ? p.multiplayerPlayed : p.auctionsPlayed;

    const getWins = (p: CareerProfile) =>
      multiplayerOnly ? p.multiplayerWins : p.trophies;

    return [...base].sort((a, b) => {
      if (metric === 'trophies') {
        return (
          getWins(b) - getWins(a) ||
          getWinRate(b) - getWinRate(a) ||
          b.bestXiScore - a.bestXiScore ||
          getPlayed(b) - getPlayed(a)
        );
      }
      if (metric === 'winRate') {
        const aQual = getPlayed(a) >= 2 ? 1 : 0;
        const bQual = getPlayed(b) >= 2 ? 1 : 0;
        return (
          bQual - aQual ||
          getWinRate(b) - getWinRate(a) ||
          getWins(b) - getWins(a) ||
          getPlayed(b) - getPlayed(a)
        );
      }
      if (metric === 'bestXi') {
        return (
          b.bestXiScore - a.bestXiScore ||
          getWins(b) - getWins(a) ||
          getPlayed(b) - getPlayed(a)
        );
      }
      // bestSteal
      return (
        b.bestStealValueIndex - a.bestStealValueIndex ||
        b.bestStealRating - a.bestStealRating ||
        getWins(b) - getWins(a)
      );
    });
  }, [leaders, metric, multiplayerOnly]);

  const myGlobalRank = useMemo(() => {
    if (!user) return -1;
    return rankedLeaders.findIndex((p) => p.uid === user.uid);
  }, [rankedLeaders, user]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.trim().slice(0, 32);
    if (!cleaned || !profile) return;
    setSavingPrefs(true);
    try {
      await updatePreferences({ displayName: cleaned });
      onSyncDisplayName(cleaned);
      setEditingName(false);
      void loadLeaderboard();
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleTogglePublic = async () => {
    if (!profile) return;
    setSavingPrefs(true);
    try {
      await updatePreferences({ isPublic: !profile.isPublic });
      void loadLeaderboard();
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleToggleHiddenRow = async (entry: CareerProfile) => {
    if (!isSiteOwner) return;
    setModeratingUid(entry.uid);
    setOwnerFeedback(null);
    setLeaderError(null);
    const nextHidden = !entry.isHidden;
    try {
      await moderateProfile(entry.uid, {
        isHidden: nextHidden,
        isPublic: !nextHidden,
      });
      setLeaders((prev) =>
        prev.map((p) =>
          p.uid === entry.uid ? { ...p, isHidden: nextHidden, isPublic: !nextHidden } : p
        )
      );
      setOwnerFeedback(
        nextHidden
          ? `Hidden "${entry.displayName}" from public rankings.`
          : `Restored "${entry.displayName}" to public rankings.`
      );
    } catch {
      setLeaderError('Could not update visibility for that manager.');
    } finally {
      setModeratingUid(null);
    }
  };

  const handleDeleteRow = async (entry: CareerProfile) => {
    if (!isSiteOwner) return;
    setModeratingUid(entry.uid);
    setOwnerFeedback(null);
    setLeaderError(null);
    try {
      await deleteProfileByOwner(entry.uid);
      setLeaders((prev) => prev.filter((p) => p.uid !== entry.uid));
      setConfirmDeleteUid(null);
      setOwnerFeedback(`Removed "${entry.displayName}" from the leaderboard.`);
    } catch {
      setLeaderError('Could not remove that leaderboard entry.');
    } finally {
      setModeratingUid(null);
    }
  };

  const handleSaveRenameRow = async (entry: CareerProfile) => {
    if (!isSiteOwner) return;
    const cleaned = renameDraft.trim().slice(0, 24);
    if (!cleaned || cleaned === entry.displayName) {
      setRenamingUid(null);
      return;
    }
    setModeratingUid(entry.uid);
    setOwnerFeedback(null);
    setLeaderError(null);
    try {
      await moderateProfile(entry.uid, { displayName: cleaned });
      setLeaders((prev) =>
        prev.map((p) => (p.uid === entry.uid ? { ...p, displayName: cleaned } : p))
      );
      setRenamingUid(null);
      setOwnerFeedback(`Renamed "${entry.displayName}" to "${cleaned}".`);
    } catch {
      setLeaderError('Could not rename that manager. Make sure the latest Firestore rules are published.');
    } finally {
      setModeratingUid(null);
    }
  };

  const handleToggleVerifiedHostRow = async (entry: CareerProfile) => {
    if (!isSiteOwner) return;
    setModeratingUid(entry.uid);
    setOwnerFeedback(null);
    setLeaderError(null);
    const nextVerified = !entry.isVerifiedHost;
    try {
      await moderateProfile(entry.uid, { isVerifiedHost: nextVerified });
      setLeaders((prev) =>
        prev.map((p) => (p.uid === entry.uid ? { ...p, isVerifiedHost: nextVerified } : p))
      );
      setOwnerFeedback(
        nextVerified
          ? `Promoted "${entry.displayName}" to Verified Co-Host.`
          : `Removed Verified Host badge from "${entry.displayName}".`
      );
    } catch {
      setLeaderError('Could not update Verified Host badge for that manager.');
    } finally {
      setModeratingUid(null);
    }
  };

  const handleExportCsv = () => {
    const csvEscape = (v: string | number) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = [
      'Rank',
      'Manager',
      'VerifiedHost',
      'Hidden',
      'Played',
      'MPPlayed',
      'Trophies',
      'WinRatePct',
      'BestXIScore',
      'BestXIGrade',
      'BestSteal',
      'BestStealPriceLakhs',
    ];
    const rows = rankedLeaders.map((e, i) => [
      i + 1,
      e.displayName,
      e.isVerifiedHost ? 'yes' : 'no',
      e.isHidden ? 'yes' : 'no',
      e.auctionsPlayed,
      e.multiplayerPlayed,
      e.trophies,
      Math.round(e.winRatePct),
      e.bestXiScore,
      e.bestXiGrade || '',
      e.bestStealName || '',
      e.bestStealPriceLakhs || 0,
    ]);
    const csv = [header, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bidcamp-leaderboard-${currentSeason.label.toLowerCase().replace(/\s+/g, '-')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setOwnerFeedback(`Exported ${rankedLeaders.length} manager rows to CSV.`);
  };

  const handleCopyTop10 = async () => {
    const top10 = publicRankedLeaders.slice(0, 10);
    if (top10.length === 0) {
      setOwnerFeedback('No public managers to copy yet.');
      return;
    }
    const lines = [
      `BidCamp ${currentSeason.label} Standings (Top ${top10.length})`,
      ...top10.map((e, i) => {
        const trophies = multiplayerOnly ? e.multiplayerWins : e.trophies;
        const wr = multiplayerOnly
          ? e.multiplayerPlayed > 0
            ? Math.round((e.multiplayerWins * 100) / e.multiplayerPlayed)
            : 0
          : Math.round(e.winRatePct);
        return `${i + 1}. ${e.displayName} — ${trophies} 🏆 · ${wr}% WR${e.bestXiScore > 0 ? ` · XI ${e.bestXiScore}` : ''}`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setOwnerFeedback(`Copied Top ${top10.length} standings to clipboard.`);
    } catch {
      setLeaderError('Could not copy standings to clipboard.');
    }
  };

  const handleResetSeason = async () => {
    if (!isSiteOwner) return;
    setResettingSeason(true);
    setOwnerFeedback(null);
    setLeaderError(null);
    try {
      const publicCandidates = [...leaders]
        .filter((p) => p.isPublic && !p.isHidden)
        .sort(
          (a, b) =>
            b.trophies - a.trophies ||
            b.winRatePct - a.winRatePct ||
            b.bestXiScore - a.bestXiScore
        );
      const champion = publicCandidates[0] ?? null;
      const result = await resetSeasonByOwner(currentSeason, champion);
      setCurrentSeason(result.current);
      setSeasonArchives((prev) => [
        result.archive,
        ...prev.filter((s) => s.seasonNumber !== result.archive.seasonNumber),
      ]);
      setConfirmSeasonReset(false);
      setOwnerFeedback(
        `${result.archive.label} archived${champion ? ` · Champion: ${champion.displayName}` : ''}. Now live: ${result.current.label}.`
      );
    } catch {
      setLeaderError('Could not archive and reset the season right now.');
    } finally {
      setResettingSeason(false);
    }
  };

  const publicRankedLeaders = useMemo(
    () => rankedLeaders.filter((p) => !p.isHidden),
    [rankedLeaders]
  );
  const seasonChampionCandidate = useMemo(
    () =>
      [...leaders]
        .filter((p) => p.isPublic && !p.isHidden)
        .sort(
          (a, b) =>
            b.trophies - a.trophies ||
            b.winRatePct - a.winRatePct ||
            b.bestXiScore - a.bestXiScore
        )[0] ?? null,
    [leaders]
  );
  const topThree = publicRankedLeaders.slice(0, 3);

  return (
    <main className="mx-auto max-w-[1560px] px-4 pb-28 pt-6 sm:px-8 sm:pt-8 md:pb-20">
      {/* Hero Header */}
      <section className="relative overflow-hidden rounded-2xl border border-line bg-stage p-5 text-white sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-gold/12 blur-3xl"
        />
        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-gold">
              <Trophy className="h-3.5 w-3.5" />
              <span>Career Records &amp; Hall of Fame · {currentSeason.label}</span>
            </div>
            <h1 className="font-display mt-1.5 text-4xl font-bold leading-none tracking-wide text-white sm:text-5xl">
              Global Leaderboard &amp; Profiles
            </h1>
            <p className="mt-2 max-w-xl text-sm text-stage-muted">
              Track career trophies, win rate, highest-rated XI, and biggest draft steals across every completed room.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            {!user ? (
              <button
                type="button"
                disabled={authBusy || !authReady}
                onClick={async () => {
                  const ok = await signInWithGoogle(guestName);
                  if (ok) {
                    setTab('profile');
                    void loadLeaderboard();
                  }
                }}
                className="cursor-pointer inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-accent px-5 text-sm font-bold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" />
                <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setTab('profile')}
                  className="cursor-pointer inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-white/15 bg-white/8 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/14"
                >
                  <ProfileAvatar name={profile?.displayName ?? user.displayName ?? 'Manager'} photoURL={profile?.photoURL || user.photoURL || undefined} size="sm" />
                  <div className="text-left">
                    <div className="leading-tight font-bold">
                      {profile?.displayName ?? user.displayName ?? 'Manager'}
                    </div>
                    <div className="font-mono text-[10px] text-gold">
                      {profile ? `${profile.trophies} 🏆 · ${profile.auctionsPlayed} played` : 'Loading...'}
                    </div>
                  </div>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Page Tab Switcher */}
        <div className="relative z-10 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="flex items-center gap-1 rounded-xl bg-white/8 p-1">
            <button
              type="button"
              onClick={() => setTab('leaderboard')}
              className={`cursor-pointer inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg px-4 text-xs font-semibold transition-colors ${
                tab === 'leaderboard'
                  ? 'bg-accent text-accent-ink'
                  : 'text-stage-muted hover:text-white'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>All-Time Leaderboard</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('profile')}
              className={`cursor-pointer inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg px-4 text-xs font-semibold transition-colors ${
                tab === 'profile'
                  ? 'bg-accent text-accent-ink'
                  : 'text-stage-muted hover:text-white'
              }`}
            >
              <Award className="h-3.5 w-3.5" />
              <span>My Career Profile</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSiteOwner && tab === 'leaderboard' && (
              <button
                type="button"
                onClick={() => setConfirmSeasonReset((v) => !v)}
                className="cursor-pointer inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-3 text-xs font-semibold text-gold transition-colors hover:bg-gold/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Season</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                void loadLeaderboard();
                if (user) void refreshProfile();
              }}
              className="cursor-pointer inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-stage-muted transition-colors hover:bg-white/12 hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingLeaders || profileLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {isSiteOwner && confirmSeasonReset && tab === 'leaderboard' && (
          <div className="relative z-10 mt-4 flex flex-col gap-3 rounded-xl border border-gold/40 bg-black/40 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-white">
              Archive <span className="font-semibold text-gold">{currentSeason.label}</span> Champion
              {seasonChampionCandidate ? (
                <>
                  {' '}
                  (<span className="font-semibold">{seasonChampionCandidate.displayName}</span> · {seasonChampionCandidate.trophies} trophies)
                </>
              ) : (
                ' (Unclaimed)'
              )}{' '}
              and start <span className="font-semibold text-accent-text">Season {currentSeason.seasonNumber + 1}</span>?
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={resettingSeason}
                onClick={() => void handleResetSeason()}
                className="cursor-pointer inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-gold px-3.5 text-xs font-bold text-[#050811] hover:bg-gold/90 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{resettingSeason ? 'Archiving...' : 'Crown & Start Next'}</span>
              </button>
              <button
                type="button"
                disabled={resettingSeason}
                onClick={() => setConfirmSeasonReset(false)}
                className="cursor-pointer inline-flex min-h-[36px] items-center rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-stage-muted hover:text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {authError && (
          <div className="mt-3 rounded-xl border border-crimson/40 bg-crimson-soft px-3.5 py-2 text-xs text-crimson-strong">
            {authError}
          </div>
        )}
      </section>

      {/* ==================== GLOBAL LEADERBOARD TAB ==================== */}
      {tab === 'leaderboard' && (
        <div className="mt-6 space-y-6">
          {onSaveAnnouncement && (
            <SiteAnnouncementBar
              announcement={announcement}
              isSiteOwner={isSiteOwner}
              onSaveAnnouncement={onSaveAnnouncement}
              onJoinRoomCode={onJoinRoomCode}
            />
          )}

          {/* Metric Filters & Scope */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1">
              {[
                { id: 'trophies' as const, label: 'Most Trophies' },
                { id: 'winRate' as const, label: 'Win Rate' },
                { id: 'bestXi' as const, label: 'Highest-Rated XI' },
                { id: 'bestSteal' as const, label: 'Best Steal' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMetric(m.id)}
                  className={`cursor-pointer min-h-[38px] whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                    metric === m.id
                      ? 'bg-accent text-accent-ink'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMultiplayerOnly((v) => !v)}
              className={`cursor-pointer inline-flex min-h-[40px] items-center gap-2 self-start whitespace-nowrap rounded-xl border px-3.5 text-xs font-semibold transition-colors sm:self-auto ${
                multiplayerOnly
                  ? 'border-gold/55 bg-gold-soft text-gold'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>{multiplayerOnly ? 'Multiplayer Only: On' : 'All Rooms (Solo + MP)'}</span>
            </button>
          </div>

          {metric === 'winRate' && (
            <p className="text-xs text-muted">
              Managers with 2+ completed auctions rank ahead on Win Rate so single-game runs don&apos;t crowd out consistent champions.
            </p>
          )}

          {ownerFeedback && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-gold/35 bg-gold-soft px-4 py-2.5 text-xs font-medium text-gold">
              <span>{ownerFeedback}</span>
              <button
                type="button"
                onClick={() => setOwnerFeedback(null)}
                aria-label="Dismiss notice"
                className="cursor-pointer p-0.5 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {leaderError && (
            <div className="rounded-xl border border-crimson/40 bg-crimson-soft px-4 py-3 text-xs text-crimson-strong">
              {leaderError}
            </div>
          )}

          {seasonArchives.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-gold">
                <Crown className="h-3.5 w-3.5" />
                <span>Past Season Champions:</span>
              </span>
              {seasonArchives.slice(0, 5).map((s) => (
                <span
                  key={s.seasonNumber}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2.5 py-1 text-ink"
                >
                  <span className="font-mono text-[11px] text-muted">{s.label}</span>
                  <span className="font-semibold">{s.championName || 'Unclaimed'}</span>
                  {s.championTrophies > 0 && (
                    <span className="font-mono text-[11px] text-gold">{s.championTrophies} 🏆</span>
                  )}
                </span>
              ))}
            </div>
          )}

          {/* Top 3 Podium Cards */}
          {!loadingLeaders && topThree.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-3">
              {topThree.map((entry, idx) => {
                const rank = idx + 1;
                const isMe = Boolean(user && entry.uid === user.uid);
                const borderCls =
                  rank === 1
                    ? 'border-gold/55 bg-gradient-to-b from-gold/12 to-surface'
                    : rank === 2
                      ? 'border-slate-300/35 bg-surface'
                      : 'border-amber-600/35 bg-surface';
                const accentText =
                  rank === 1 ? 'text-gold' : rank === 2 ? 'text-slate-200' : 'text-amber-300';
                const primaryValue =
                  metric === 'trophies'
                    ? `${multiplayerOnly ? entry.multiplayerWins : entry.trophies} 🏆`
                    : metric === 'winRate'
                      ? `${Math.round(
                          multiplayerOnly
                            ? entry.multiplayerPlayed > 0
                              ? (entry.multiplayerWins * 100) / entry.multiplayerPlayed
                              : 0
                            : entry.winRatePct
                        )}%`
                      : metric === 'bestXi'
                        ? entry.bestXiScore > 0
                          ? `${entry.bestXiScore} (${entry.bestXiGrade})`
                          : '—'
                        : entry.bestStealName
                          ? `Rtg ${entry.bestStealRating}`
                          : '—';
                const subValue =
                  metric === 'bestSteal'
                    ? entry.bestStealName
                      ? `${entry.bestStealName} · ${formatLakhsToCrores(entry.bestStealPriceLakhs)}`
                      : 'No steal recorded yet'
                    : metric === 'bestXi'
                      ? entry.bestXiTeamCode
                        ? `${entry.bestXiTeamCode} · ${entry.bestXiRoomName}`
                        : 'No completed XI yet'
                      : `${multiplayerOnly ? entry.multiplayerPlayed : entry.auctionsPlayed} completed · ${entry.podiums} podiums`;

                return (
                  <div
                    key={entry.uid}
                    className={`rounded-2xl border p-5 ${borderCls} ${isMe ? 'ring-1 ring-accent/60' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`inline-flex items-center gap-1.5 font-mono text-xs font-bold ${accentText}`}>
                        {rank === 1 && <Crown className="h-4 w-4" />}
                        #{rank}
                      </span>
                      {isMe && (
                        <span className="text-[11px] font-semibold text-accent-text">You</span>
                      )}
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <ProfileAvatar name={entry.displayName} photoURL={entry.photoURL} size="lg" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <div className="truncate font-display text-2xl font-bold leading-none text-ink">
                            {entry.displayName}
                          </div>
                          {entry.isVerifiedHost && (
                            <span
                              title="BidCamp Creator / Official Host"
                              className="inline-flex shrink-0 items-center gap-0.5 rounded border border-gold/45 bg-gold-soft px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold"
                            >
                              <ShieldCheck className="h-2.5 w-2.5" />
                              Creator
                            </span>
                          )}
                        </div>
                        <div className={`mt-1.5 font-mono text-lg font-bold tabular-nums ${accentText}`}>
                          {primaryValue}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-muted">{subValue}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Full Standings Table */}
          <section className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle px-5 py-4">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-display text-2xl font-bold text-ink">
                  All-Time Manager Standings
                </h2>
                <span className="font-mono text-xs text-muted">
                  {rankedLeaders.length} manager{rankedLeaders.length === 1 ? '' : 's'}
                  {myGlobalRank >= 0 ? ` · You are #${myGlobalRank + 1}` : ''}
                </span>
              </div>
              {isSiteOwner && rankedLeaders.length > 0 && (
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <button
                    type="button"
                    onClick={() => void handleCopyTop10()}
                    className="cursor-pointer inline-flex min-h-[36px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg border border-line bg-canvas px-3 text-xs font-semibold text-ink transition-colors hover:border-gold/45 hover:text-gold"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Top 10</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="cursor-pointer inline-flex min-h-[36px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-3 text-xs font-semibold text-gold transition-colors hover:bg-gold/20"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              )}
            </div>

            {loadingLeaders ? (
              <div className="px-6 py-12 text-center text-sm text-muted">
                Loading global standings...
              </div>
            ) : rankedLeaders.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <Trophy className="mx-auto h-10 w-10 text-gold/70" />
                <h3 className="font-display mt-3 text-2xl font-bold text-ink">
                  No public managers yet
                </h3>
                <p className="mx-auto mt-1.5 max-w-md text-xs text-muted">
                  Sign in with Google and finish a mock auction to claim the very first spot on the global BidCamp leaderboard.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-subtle text-xs font-semibold text-muted">
                    <tr>
                      <th className="px-4 py-3">#</th>
                      <th className="px-4 py-3">Manager</th>
                      <th className="px-4 py-3 text-right">Played</th>
                      <th className="px-4 py-3 text-right">Trophies</th>
                      <th className="px-4 py-3 text-right">Win Rate</th>
                      <th className="px-4 py-3">Best XI</th>
                      <th className="px-4 py-3">Best Steal</th>
                      {isSiteOwner && <th className="px-4 py-3 text-right">Host</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider">
                    {rankedLeaders.map((entry, idx) => {
                      const isMe = Boolean(user && entry.uid === user.uid);
                      const played = multiplayerOnly ? entry.multiplayerPlayed : entry.auctionsPlayed;
                      const wins = multiplayerOnly ? entry.multiplayerWins : entry.trophies;
                      const wr = multiplayerOnly
                        ? entry.multiplayerPlayed > 0
                          ? Math.round((entry.multiplayerWins * 100) / entry.multiplayerPlayed)
                          : 0
                        : Math.round(entry.winRatePct);
                      return (
                        <tr
                          key={entry.uid}
                          className={`${
                            isMe ? 'bg-accent-soft/70' : 'hover:bg-surface-alt'
                          } ${entry.isHidden ? 'opacity-55' : ''}`}
                        >
                          <td className="px-4 py-3.5 font-mono text-xs font-bold text-muted tabular-nums">
                            {idx === 0 ? (
                              <span className="text-gold">#1</span>
                            ) : idx === 1 ? (
                              <span className="text-slate-200">#2</span>
                            ) : idx === 2 ? (
                              <span className="text-amber-300">#3</span>
                            ) : (
                              idx + 1
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <ProfileAvatar name={entry.displayName} photoURL={entry.photoURL} />
                              <div className="min-w-0">
                                {isSiteOwner && renamingUid === entry.uid ? (
                                  <form
                                    onSubmit={(e) => {
                                      e.preventDefault();
                                      void handleSaveRenameRow(entry);
                                    }}
                                    className="flex items-center gap-1"
                                  >
                                    <input
                                      type="text"
                                      maxLength={24}
                                      autoFocus
                                      value={renameDraft}
                                      onChange={(e) => setRenameDraft(e.target.value)}
                                      aria-label="New display name"
                                      className="h-7 w-36 rounded border border-gold/55 bg-canvas px-2 text-xs font-semibold text-ink focus:outline-none"
                                    />
                                    <button
                                      type="submit"
                                      disabled={moderatingUid === entry.uid || !renameDraft.trim()}
                                      aria-label="Save name"
                                      className="cursor-pointer rounded bg-gold p-1 text-[#050811] hover:bg-gold/90 disabled:opacity-50"
                                    >
                                      <Check className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setRenamingUid(null)}
                                      aria-label="Cancel rename"
                                      className="cursor-pointer rounded p-1 text-muted hover:text-ink"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </form>
                                ) : (
                                  <div className="flex flex-wrap items-center gap-1.5 font-semibold text-ink">
                                    <span className="truncate">{entry.displayName}</span>
                                    {entry.isVerifiedHost && (
                                      <span
                                        title="BidCamp Verified Host"
                                        className="inline-flex shrink-0 items-center gap-0.5 rounded border border-gold/45 bg-gold-soft px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold"
                                      >
                                        <ShieldCheck className="h-2.5 w-2.5" />
                                        {isMe ? 'Creator' : 'Host'}
                                      </span>
                                    )}
                                    {isMe && (
                                      <span className="text-[11px] font-semibold text-accent-text">
                                        You
                                      </span>
                                    )}
                                    {isSiteOwner && entry.isHidden && (
                                      <span className="text-[10px] font-semibold uppercase tracking-wider text-crimson">
                                        Hidden
                                      </span>
                                    )}
                                  </div>
                                )}
                                <div className="text-[11px] text-muted">
                                  {entry.multiplayerPlayed} MP · {entry.podiums} podiums
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-ink">
                            {played}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-xs font-bold tabular-nums text-gold">
                            {wins}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-ink">
                            {wr}%
                          </td>
                          <td className="px-4 py-3.5">
                            {entry.bestXiScore > 0 ? (
                              <div className="flex items-center gap-2">
                                {isValidTeamCode(entry.bestXiTeamCode) && (
                                  <TeamCrest teamCode={entry.bestXiTeamCode} size="xs" className="!h-6 !w-6 !rounded-md" />
                                )}
                                <span className="font-mono text-xs font-semibold tabular-nums text-ink">
                                  {entry.bestXiScore}{' '}
                                  <span className="text-accent-text">({entry.bestXiGrade})</span>
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-muted">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            {entry.bestStealName ? (
                              <div className="text-xs">
                                <div className="font-semibold text-ink">{entry.bestStealName}</div>
                                <div className="font-mono text-[11px] text-muted">
                                  Rtg {entry.bestStealRating} · {formatLakhsToCrores(entry.bestStealPriceLakhs)}
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-muted">—</span>
                            )}
                          </td>
                          {isSiteOwner && (
                            <td className="px-4 py-3.5 text-right">
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  disabled={moderatingUid === entry.uid}
                                  onClick={() => {
                                    setRenamingUid(entry.uid);
                                    setRenameDraft(entry.displayName);
                                  }}
                                  title="Rename manager"
                                  aria-label={`Rename ${entry.displayName}`}
                                  className="cursor-pointer rounded-lg p-1.5 text-muted transition-colors hover:bg-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={moderatingUid === entry.uid || isMe}
                                  onClick={() => void handleToggleVerifiedHostRow(entry)}
                                  title={entry.isVerifiedHost ? 'Remove Verified Co-Host badge' : 'Promote to Verified Co-Host'}
                                  aria-label={entry.isVerifiedHost ? 'Remove Verified Co-Host badge' : 'Promote to Verified Co-Host'}
                                  className={`cursor-pointer rounded-lg p-1.5 transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-30 ${
                                    entry.isVerifiedHost ? 'text-gold' : 'text-muted hover:text-gold'
                                  }`}
                                >
                                  <ShieldCheck className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={moderatingUid === entry.uid || isMe}
                                  onClick={() => void handleToggleHiddenRow(entry)}
                                  title={entry.isHidden ? 'Restore to leaderboard' : 'Hide from leaderboard'}
                                  aria-label={entry.isHidden ? 'Restore to leaderboard' : 'Hide from leaderboard'}
                                  className="cursor-pointer rounded-lg p-1.5 text-muted transition-colors hover:bg-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
                                >
                                  {entry.isHidden ? (
                                    <Eye className="h-4 w-4 text-accent-text" />
                                  ) : (
                                    <EyeOff className="h-4 w-4" />
                                  )}
                                </button>
                                {confirmDeleteUid === entry.uid ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={moderatingUid === entry.uid}
                                      onClick={() => void handleDeleteRow(entry)}
                                      className="cursor-pointer rounded-lg bg-crimson px-2 py-1 text-[10px] font-bold text-white hover:opacity-90 disabled:opacity-50"
                                    >
                                      Remove
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUid(null)}
                                      className="cursor-pointer rounded-lg p-1 text-muted hover:text-ink"
                                      aria-label="Cancel remove"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={moderatingUid === entry.uid || isMe}
                                    onClick={() => setConfirmDeleteUid(entry.uid)}
                                    title="Remove entry from leaderboard"
                                    aria-label="Remove entry from leaderboard"
                                    className="cursor-pointer rounded-lg p-1.5 text-muted transition-colors hover:bg-crimson-soft hover:text-crimson disabled:cursor-not-allowed disabled:opacity-30"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== MY CAREER PROFILE TAB ==================== */}
      {tab === 'profile' && (
        <div className="mt-6 space-y-6">
          {!user ? (
            <div className="grid gap-6 lg:grid-cols-12">
              <section className="rounded-2xl border border-line bg-surface p-6 text-center sm:p-10 lg:col-span-7">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gold-soft text-gold">
                  <ShieldCheck className="h-7 w-7" />
                </div>
                <h2 className="font-display mt-4 text-3xl font-bold text-ink">
                  Save Your Career Forever
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-muted">
                  Sign in with Google to sync your trophies, win rate, highest-rated Playing XI, and best draft steals across every phone and laptop — and compete on the all-time leaderboard.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={authBusy || !authReady}
                    onClick={async () => {
                      const ok = await signInWithGoogle(guestName);
                      if (ok) void loadLeaderboard();
                    }}
                    className="cursor-pointer inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-accent px-6 text-sm font-bold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>{authBusy ? 'Signing in...' : 'Continue with Google'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onEditGuestName}
                    className="cursor-pointer inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-input-line bg-canvas px-4 text-xs font-semibold text-ink hover:bg-subtle"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit Guest Name ({guestName || 'Set'})</span>
                  </button>
                </div>
              </section>

              <section className="rounded-2xl border border-line bg-surface p-5 lg:col-span-5">
                <h3 className="font-display text-xl font-bold text-ink">
                  Local Guest History ({guestHistory.length})
                </h3>
                <p className="mt-0.5 text-xs text-muted">
                  Saved only in this browser until you sign in.
                </p>
                {guestHistory.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted">
                    Complete an auction to see your recent finishes here.
                  </p>
                ) : (
                  <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
                    {guestHistory.map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-canvas px-3 py-2.5 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <TeamCrest teamCode={h.userTeamCode} size="xs" />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-ink">{h.roomName}</div>
                            <div className="text-[11px] text-muted">
                              #{h.userRank}/{h.totalTeams} · {h.userTeamCode} · {FORMAT_LABELS[h.format]}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono shrink-0 font-bold text-accent-text">
                          {h.userScore}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : (
            <>
              {/* Signed-In Manager Card */}
              <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4">
                    <ProfileAvatar
                      name={profile?.displayName ?? user.displayName ?? 'Manager'}
                      photoURL={profile?.photoURL || user.photoURL || undefined}
                      size="lg"
                    />
                    <div className="min-w-0">
                      {editingName ? (
                        <form onSubmit={handleSaveName} className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            maxLength={32}
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            className="h-9 rounded-lg border border-input-line bg-canvas px-3 text-base sm:text-sm font-semibold text-ink focus:border-accent focus:outline-none"
                            placeholder="Manager name"
                          />
                          <button
                            type="submit"
                            disabled={savingPrefs || !draftName.trim()}
                            className="cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-ink disabled:opacity-40"
                            aria-label="Save name"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingName(false)}
                            className="cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-canvas text-muted hover:text-ink"
                            aria-label="Cancel"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </form>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-3xl font-bold leading-none text-ink">
                            {profile?.displayName ?? user.displayName ?? 'Manager'}
                          </h2>
                          {(profile?.isVerifiedHost || isSiteOwner) && (
                            <span
                              title="BidCamp Creator / Official Host"
                              className="inline-flex shrink-0 items-center gap-1 rounded border border-gold/45 bg-gold-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold"
                            >
                              <ShieldCheck className="h-3 w-3" />
                              Creator
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setDraftName(profile?.displayName ?? user.displayName ?? '');
                              setEditingName(true);
                            }}
                            aria-label="Edit display name"
                            className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-ink"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                      <div className="mt-1 text-xs text-muted">
                        Signed in as {user.email}
                        {myGlobalRank >= 0 ? ` · Global #${myGlobalRank + 1}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingPrefs || !profile}
                      onClick={handleTogglePublic}
                      className={`cursor-pointer inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                        profile?.isPublic
                          ? 'border-accent/45 bg-accent-soft text-accent-text'
                          : 'border-line bg-canvas text-muted hover:text-ink'
                      }`}
                    >
                      {profile?.isPublic ? (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          <span>Listed on Leaderboard</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          <span>Private Profile</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void signOutUser()}
                      className="cursor-pointer inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-canvas px-3.5 text-xs font-semibold text-muted hover:border-crimson/40 hover:text-crimson"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>

                {/* Career KPI Strip */}
                <div className="mt-6 grid grid-cols-2 gap-3 border-t border-subtle pt-5 lg:grid-cols-4">
                  <div className="rounded-xl bg-canvas p-4">
                    <div className="text-[11px] font-medium text-muted">Career Trophies</div>
                    <div className="font-display mt-1 tabular-nums text-3xl font-bold text-gold">
                      {profile?.trophies ?? 0}
                    </div>
                    <div className="mt-0.5 text-xs text-muted">
                      {profile?.multiplayerWins ?? 0} multiplayer titles
                    </div>
                  </div>
                  <div className="rounded-xl bg-canvas p-4">
                    <div className="text-[11px] font-medium text-muted">Win Rate</div>
                    <div className="font-display mt-1 tabular-nums text-3xl font-bold text-ink">
                      {Math.round(profile?.winRatePct ?? 0)}%
                    </div>
                    <div className="mt-0.5 text-xs text-muted">
                      {profile?.auctionsPlayed ?? 0} played · {profile?.podiums ?? 0} podiums
                    </div>
                  </div>
                  <div className="rounded-xl bg-canvas p-4">
                    <div className="text-[11px] font-medium text-muted">Highest-Rated XI</div>
                    <div className="font-display mt-1 tabular-nums text-3xl font-bold text-accent-text">
                      {profile && profile.bestXiScore > 0
                        ? `${profile.bestXiScore} (${profile.bestXiGrade})`
                        : '—'}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted">
                      {profile?.bestXiTeamCode
                        ? `${profile.bestXiTeamCode} · ${profile.bestXiRoomName}`
                        : 'Finish an auction to set'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-canvas p-4">
                    <div className="flex items-center gap-1 text-[11px] font-medium text-muted">
                      <Sparkles className="h-3 w-3 text-gold" />
                      <span>Best Draft Steal</span>
                    </div>
                    <div className="mt-1 truncate font-display text-2xl font-bold text-ink">
                      {profile?.bestStealName || '—'}
                    </div>
                    <div className="mt-0.5 font-mono text-xs text-muted">
                      {profile?.bestStealName
                        ? `Rtg ${profile.bestStealRating} · ${formatLakhsToCrores(profile.bestStealPriceLakhs)}`
                        : 'Land a bargain in live auction'}
                    </div>
                  </div>
                </div>
              </section>

              {/* Completed Auction History Table */}
              <section className="overflow-hidden rounded-2xl border border-line bg-surface">
                <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
                  <h3 className="font-display text-2xl font-bold text-ink">
                    Saved Auction History
                  </h3>
                  <span className="font-mono text-xs text-muted">
                    {results.length} completed room{results.length === 1 ? '' : 's'}
                  </span>
                </div>

                {profileLoading ? (
                  <div className="px-6 py-10 text-center text-sm text-muted">
                    Loading your saved rooms...
                  </div>
                ) : results.length === 0 ? (
                  <div className="px-6 py-12 text-center text-sm text-muted">
                    No cloud-saved auctions yet. Finish your next auction room while signed in and it will appear here automatically.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-sm">
                      <thead className="border-b border-subtle text-xs font-semibold text-muted">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Room</th>
                          <th className="px-4 py-3">Franchise</th>
                          <th className="px-4 py-3">Finish</th>
                          <th className="px-4 py-3 text-right">Score</th>
                          <th className="px-4 py-3 text-right">Purse Left</th>
                          <th className="px-4 py-3">Steal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-divider">
                        {results.map((r) => (
                          <tr key={r.roomId} className="hover:bg-surface-alt">
                            <td className="px-4 py-3 font-mono text-xs text-muted">
                              {formatDateShort(getResultTimestampMs(r))}
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-ink">{r.roomName}</div>
                              <div className="text-[11px] text-muted">
                                {FORMAT_LABELS[r.format]} ·{' '}
                                {r.humanTeams >= 2 ? `${r.humanTeams} humans (MP)` : 'Solo vs AI'}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                {isValidTeamCode(r.teamCode) && (
                                  <TeamCrest teamCode={r.teamCode} size="xs" className="!h-6 !w-6 !rounded-md" />
                                )}
                                <span className="font-mono text-xs font-bold text-ink">
                                  {r.teamCode}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs font-semibold">
                              {r.disqualified ? (
                                <span className="text-crimson">DQ</span>
                              ) : r.won ? (
                                <span className="text-gold">#1 Champion</span>
                              ) : (
                                <span className="text-ink">
                                  #{r.rank}/{r.totalTeams}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums text-accent-text">
                              {r.score} ({r.grade})
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-ink">
                              {formatLakhsToCrores(r.purseLeftLakhs)}
                            </td>
                            <td className="px-4 py-3 text-xs">
                              {r.stealName ? (
                                <span className="text-ink">
                                  {r.stealName}{' '}
                                  <span className="font-mono text-muted">
                                    ({formatLakhsToCrores(r.stealPriceLakhs)})
                                  </span>
                                </span>
                              ) : (
                                <span className="text-muted">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </main>
  );
};
