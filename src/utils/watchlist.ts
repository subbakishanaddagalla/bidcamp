export interface WatchlistEntry {
  playerId: string;
  maxBidLakhs?: number;
}

export type WatchlistMap = Record<string, WatchlistEntry>;

function storageKey(roomId: string): string {
  return `bidcamp_watchlist_${roomId}`;
}

export function loadWatchlist(roomId: string): WatchlistMap {
  if (!roomId || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(storageKey(roomId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: WatchlistMap = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (val && typeof val === 'object' && typeof (val as WatchlistEntry).playerId === 'string') {
        const entry = val as WatchlistEntry;
        out[key] = {
          playerId: entry.playerId,
          maxBidLakhs:
            typeof entry.maxBidLakhs === 'number' && Number.isFinite(entry.maxBidLakhs) && entry.maxBidLakhs > 0
              ? entry.maxBidLakhs
              : undefined,
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveWatchlist(roomId: string, map: WatchlistMap): void {
  if (!roomId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(roomId), JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}
