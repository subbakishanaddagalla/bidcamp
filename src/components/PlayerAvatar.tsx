import React, { useEffect, useId, useRef, useState } from 'react';
import { PLAYER_MAP } from '../data/players.ts';
import { FRANCHISE_MAP } from '../data/teams.ts';
import type { PlayerRole } from '../shared/types.ts';

interface PlayerAvatarProps {
  playerId: string;
  name?: string;
  role?: PlayerRole;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const ROLE_RING: Record<PlayerRole, string> = {
  BAT: 'from-[#0e1d2e] to-[#06090F] border-accent/20',
  BOWL: 'from-[#22132e] to-[#06090F] border-accent/20',
  AR: 'from-[#0b291e] to-[#06090F] border-accent/20',
  WK: 'from-[#2e230b] to-[#06090F] border-accent/20',
};

const ROLE_BADGE_COLORS: Record<PlayerRole, string> = {
  BAT: '#38BDF8',
  BOWL: '#F472B6',
  AR: '#34D399',
  WK: '#FBBF24',
};

const SIZE_CLASSES: Record<NonNullable<PlayerAvatarProps['size']>, { box: string; text: string }> = {
  xs: { box: 'h-7 w-7 rounded-full', text: 'text-[10px]' },
  sm: { box: 'h-9 w-9 rounded-full', text: 'text-xs' },
  md: { box: 'h-12 w-12 rounded-lg', text: 'text-sm' },
  lg: { box: 'h-16 w-16 rounded-lg', text: 'text-lg' },
  xl: { box: 'h-28 w-28 sm:h-36 sm:w-36 rounded-xl', text: 'text-3xl sm:text-4xl' },
};

// Short-lived client miss cache (3m, shared in sessionStorage) so refreshes don't re-spam misses
const FAILED_PHOTO_TTL_MS = 180_000;
const FAILED_STORAGE_KEY = 'bidcamp_photo_misses_v1';
const failedPhotoAt = new Map<string, number>();

try {
  const raw = sessionStorage.getItem(FAILED_STORAGE_KEY);
  if (raw) {
    const parsed = JSON.parse(raw) as Record<string, number>;
    const now = Date.now();
    for (const [k, ts] of Object.entries(parsed)) {
      if (typeof ts === 'number' && now - ts <= FAILED_PHOTO_TTL_MS) {
        failedPhotoAt.set(k, ts);
      }
    }
  }
} catch {
  // ignore sessionStorage errors
}

function saveMissCache(): void {
  try {
    const now = Date.now();
    const obj: Record<string, number> = {};
    for (const [k, ts] of failedPhotoAt.entries()) {
      if (now - ts <= FAILED_PHOTO_TTL_MS) obj[k] = ts;
    }
    sessionStorage.setItem(FAILED_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // ignore
  }
}

function isRecentlyFailed(playerId: string): boolean {
  const ts = failedPhotoAt.get(playerId);
  if (!ts) return false;
  if (Date.now() - ts > FAILED_PHOTO_TTL_MS) {
    failedPhotoAt.delete(playerId);
    return false;
  }
  return true;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  playerId,
  name,
  role,
  size = 'md',
  className = '',
}) => {
  const player = PLAYER_MAP[playerId];
  const displayName = name || player?.name || 'Player';
  const displayRole: PlayerRole = role || player?.role || 'BAT';
  const lastFranchiseCode = player?.franchises?.[player.franchises.length - 1];
  const franchise = lastFranchiseCode ? FRANCHISE_MAP[lastFranchiseCode] : undefined;
  const primaryHex = franchise?.primaryColor || ROLE_BADGE_COLORS[displayRole];
  const accentHex = franchise?.accentColor || '#F8FAFC';
  const showCardDetails = size === 'md' || size === 'lg' || size === 'xl';
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bgGradId = `pav-bg-${uid}`;
  const jerseyGradId = `pav-jr-${uid}`;

  const [failed, setFailed] = useState(() => isRecentlyFailed(playerId));
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setFailed(isRecentlyFailed(playerId));
    setLoaded(false);
  }, [playerId]);

  // Catch browser-cached images that already finished loading before onLoad attached
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
      setFailed(false);
    }
  }, [playerId]);

  const dims = SIZE_CLASSES[size];
  const gradient = ROLE_RING[displayRole];
  const src = `/api/player-photo/${encodeURIComponent(playerId)}`;

  const handleError = () => {
    failedPhotoAt.set(playerId, Date.now());
    saveMissCache();
    setFailed(true);
  };

  const initials = getInitials(displayName);
  const showFallback = !(loaded && !failed);

  return (
    <div
      className={`${dims.box} ${className} relative inline-flex shrink-0 items-center justify-center overflow-hidden border bg-gradient-to-br ${gradient} select-none shadow-sm`}
      title={displayName}
    >
      {/* Franchise-styled cricket player silhouette portrait fallback (never a bare empty circle) */}
      <div
        className={`absolute inset-0 flex items-center justify-center transition-opacity duration-200 ${
          showFallback ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden={!showFallback}
      >
        <svg
          viewBox="0 0 100 100"
          className="h-full w-full"
          preserveAspectRatio="xMidYMid slice"
          role="presentation"
        >
          <defs>
            <linearGradient id={bgGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={primaryHex} stopOpacity="0.46" />
              <stop offset="55%" stopColor="#0d1527" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#06090F" stopOpacity="1" />
            </linearGradient>
            <linearGradient id={jerseyGradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={primaryHex} stopOpacity="0.95" />
              <stop offset="100%" stopColor={primaryHex} stopOpacity="0.55" />
            </linearGradient>
          </defs>

          <rect width="100" height="100" fill={`url(#${bgGradId})`} />

          {/* Subtle stadium spotlight arc */}
          <circle cx="50" cy="30" r="32" fill={accentHex} fillOpacity="0.11" />

          {/* Cricketer shoulders & collared jersey silhouette */}
          <path
            d="M14 102 C16 79 29 69 40 66 L50 74 L60 66 C71 69 84 79 86 102 Z"
            fill={`url(#${jerseyGradId})`}
          />
          {/* Jersey collar V-trim */}
          <path
            d="M39 66 L50 77 L61 66 L57 62 L50 70 L43 62 Z"
            fill={accentHex}
            fillOpacity="0.88"
          />
          {/* Subtle shoulder stripe */}
          <path
            d="M23 79 Q31 73 40 70 L39 74 Q32 76 26 82 Z"
            fill={accentHex}
            fillOpacity="0.45"
          />
          <path
            d="M77 79 Q69 73 60 70 L61 74 Q68 76 74 82 Z"
            fill={accentHex}
            fillOpacity="0.45"
          />

          {/* Neck */}
          <rect x="44" y="54" width="12" height="13" rx="4" fill="#CBD5E1" fillOpacity="0.28" />

          {/* Head silhouette */}
          <ellipse cx="50" cy="39" rx="16.5" ry="19" fill="#E2E8F0" fillOpacity="0.22" />
          <ellipse cx="50" cy="39" rx="16.5" ry="19" fill={primaryHex} fillOpacity="0.15" />

          {/* Player monogram cleanly positioned on jersey chest */}
          <text
            x="50"
            y={showCardDetails ? '91' : '58'}
            textAnchor="middle"
            fill="#F8FAFC"
            fontFamily="Barlow Condensed, system-ui, sans-serif"
            fontWeight="700"
            fontSize={showCardDetails ? '17' : '34'}
            letterSpacing="1"
          >
            {initials}
          </text>
        </svg>

        {showCardDetails && (
          <span
            className="absolute right-1.5 top-1.5 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider"
            style={{ color: ROLE_BADGE_COLORS[displayRole] }}
          >
            {displayRole}
          </span>
        )}
      </div>

      {!failed && (
        <img
          ref={imgRef}
          src={src}
          alt={displayName}
          loading={size === 'xl' ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => {
            failedPhotoAt.delete(playerId);
            setLoaded(true);
            setFailed(false);
          }}
          onError={handleError}
          className={`absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
};
