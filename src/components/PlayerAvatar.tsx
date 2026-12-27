import React, { useEffect, useRef, useState } from 'react';
import { PLAYER_MAP } from '../data/players.ts';
import type { PlayerRole } from '../shared/types.ts';

interface PlayerAvatarProps {
  playerId: string;
  name?: string;
  role?: PlayerRole;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const ROLE_RING: Record<PlayerRole, string> = {
  BAT: 'from-[#1E3A5F] to-[#0F172A] border-[#38BDF8]/35',
  BOWL: 'from-[#3B1D38] to-[#0F172A] border-[#F472B6]/35',
  AR: 'from-[#1B3A2F] to-[#0F172A] border-[#34D399]/35',
  WK: 'from-[#3E2C12] to-[#0F172A] border-[#F59E0B]/45',
};

const SIZE_CLASSES: Record<NonNullable<PlayerAvatarProps['size']>, { box: string; text: string }> = {
  xs: { box: 'h-7 w-7 rounded-full', text: 'text-[10px]' },
  sm: { box: 'h-9 w-9 rounded-full', text: 'text-xs' },
  md: { box: 'h-12 w-12 rounded-lg', text: 'text-sm' },
  lg: { box: 'h-16 w-16 rounded-lg', text: 'text-lg' },
  xl: { box: 'h-28 w-28 sm:h-36 sm:w-36 rounded-xl', text: 'text-3xl sm:text-4xl' },
};

// Short-lived client miss cache (45s) so transient 429/timeout failures recover automatically
const FAILED_PHOTO_TTL_MS = 45_000;
const failedPhotoAt = new Map<string, number>();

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
  const [failed, setFailed] = useState(() => isRecentlyFailed(playerId));
  const [loaded, setLoaded] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const retryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (retryTimerRef.current) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setFailed(isRecentlyFailed(playerId));
    setLoaded(false);
    setRetryCount(0);
  }, [playerId]);

  // Catch browser-cached images that already finished loading before onLoad attached
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
      setFailed(false);
    }
  }, [playerId, retryCount]);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
    };
  }, []);

  const dims = SIZE_CLASSES[size];
  const gradient = ROLE_RING[displayRole];
  const baseSrc = `/api/player-photo/${encodeURIComponent(playerId)}`;
  const src = retryCount > 0 ? `${baseSrc}?retry=${retryCount}` : baseSrc;

  const handleError = () => {
    if (retryCount < 1) {
      // Retry once after a brief pause in case the server hit a transient upstream limit
      retryTimerRef.current = window.setTimeout(() => {
        setRetryCount((c) => c + 1);
      }, 1200);
      return;
    }
    failedPhotoAt.set(playerId, Date.now());
    setFailed(true);
  };

  return (
    <div
      className={`${dims.box} ${className} relative inline-flex shrink-0 items-center justify-center overflow-hidden border bg-gradient-to-br ${gradient} select-none shadow-sm`}
      title={displayName}
    >
      {/* Styled monogram fallback (always present underneath for zero flicker) */}
      <span
        className={`font-display ${dims.text} font-bold tracking-wider text-[#E2E8F0] transition-opacity duration-200 ${
          loaded && !failed ? 'opacity-0' : 'opacity-100'
        }`}
        aria-hidden={loaded && !failed}
      >
        {getInitials(displayName)}
      </span>

      {!failed && (
        <img
          ref={imgRef}
          src={src}
          alt={displayName}
          loading={size === 'xl' || size === 'lg' || size === 'md' ? 'eager' : 'lazy'}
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
