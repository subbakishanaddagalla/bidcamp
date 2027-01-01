import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { AuctionFormat, RoomState, TeamCode } from '../shared/types.ts';
import { isSiteOwnerEmail } from '../shared/owner.ts';
import { evaluateTeamSquad } from '../utils/squadEvaluator.ts';
import { OperationType, db, handleFirestoreError } from './config.ts';

export type ValidGrade = 'S' | 'A+' | 'A' | 'B+' | 'B' | 'C' | 'DQ' | '-';

const VALID_GRADES = new Set<ValidGrade>(['S', 'A+', 'A', 'B+', 'B', 'C', 'DQ', '-']);
const VALID_FORMATS = new Set<AuctionFormat>(['EXPRESS', 'MINI', 'MEGA', 'LEGENDS', 'WPL']);

export interface CareerProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  isPublic: boolean;
  auctionsPlayed: number;
  trophies: number;
  podiums: number;
  winRatePct: number;
  multiplayerWins: number;
  multiplayerPlayed: number;
  bestXiScore: number;
  bestXiGrade: ValidGrade;
  bestXiTeamCode: string;
  bestXiRoomName: string;
  bestStealName: string;
  bestStealRating: number;
  bestStealPriceLakhs: number;
  bestStealValueIndex: number;
  bestStealTeamCode: string;
  lastResultId: string;
  isVerifiedHost?: boolean;
  isHidden?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SeasonDoc {
  seasonNumber: number;
  label: string;
  isCurrent: boolean;
  championUid: string;
  championName: string;
  championTrophies: number;
  championWinRatePct: number;
  championBestXiScore: number;
  updatedAt?: { seconds?: number; toMillis?: () => number } | number;
}

export interface CareerAuctionResult {
  uid: string;
  roomId: string;
  roomName: string;
  format: AuctionFormat;
  teamCode: TeamCode;
  rank: number;
  totalTeams: number;
  humanTeams: number;
  score: number;
  grade: ValidGrade;
  playersBought: number;
  purseLeftLakhs: number;
  disqualified: boolean;
  won: boolean;
  topBuyName: string;
  topBuyPriceLakhs: number;
  stealName: string;
  stealRating: number;
  stealPriceLakhs: number;
  stealValueIndex: number;
  createdAt?: { seconds?: number; toMillis?: () => number } | number;
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Number(val.toFixed(2))));
}

function sanitizeDisplayName(name: string | null | undefined, fallback = 'Skipper'): string {
  const cleaned = (name ?? '').trim().slice(0, 32);
  return cleaned.length > 0 ? cleaned : fallback.trim().slice(0, 32) || 'Skipper';
}

function sanitizePhotoUrl(url: string | null | undefined): string {
  const trimmed = (url ?? '').trim().slice(0, 512);
  return trimmed.startsWith('https://') ? trimmed : '';
}

function sanitizeRoomId(roomId: string): string {
  const cleaned = roomId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  return cleaned.length > 0 ? cleaned : `R${Date.now().toString(36).toUpperCase()}`;
}

function sanitizeGrade(grade: string | undefined): ValidGrade {
  const upper = (grade ?? '-') as ValidGrade;
  return VALID_GRADES.has(upper) ? upper : '-';
}

function sanitizeFormat(format: string | undefined): AuctionFormat {
  const upper = (format ?? 'EXPRESS') as AuctionFormat;
  return VALID_FORMATS.has(upper) ? upper : 'EXPRESS';
}

function sanitizeTeamCode(code: string | undefined): string {
  return (code ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8);
}

export function computeStealValueIndex(rating: number, priceLakhs: number): number {
  if (rating <= 0 || priceLakhs <= 0) return 0;
  return clampNum((rating * 100) / (priceLakhs + 100), 0, 1000);
}

export function getResultTimestampMs(res: CareerAuctionResult): number {
  if (typeof res.createdAt === 'number') return res.createdAt;
  if (res.createdAt && typeof res.createdAt.toMillis === 'function') {
    return res.createdAt.toMillis();
  }
  if (res.createdAt && typeof res.createdAt.seconds === 'number') {
    return res.createdAt.seconds * 1000;
  }
  return 0;
}

export async function ensureUserProfileAndPrivateAccount(
  user: User,
  fallbackDisplayName?: string
): Promise<CareerProfile> {
  const uid = user.uid;
  const profilePath = `profiles/${uid}`;
  const privatePath = `users_private/${uid}`;

  // 1. Ensure private email record exists (PII isolated)
  if (user.email) {
    try {
      const privRef = doc(db, 'users_private', uid);
      const privSnap = await getDoc(privRef);
      if (!privSnap.exists()) {
        await setDoc(privRef, {
          uid,
          email: user.email.slice(0, 254),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  }

  // 2. Ensure public career profile exists
  try {
    const profileRef = doc(db, 'profiles', uid);
    const snap = await getDoc(profileRef);
    const ownerFlag = isSiteOwnerEmail(user.email, user.emailVerified);
    if (snap.exists()) {
      const existingData = snap.data() as CareerProfile;
      if (ownerFlag && !existingData.isVerifiedHost) {
        try {
          await updateDoc(profileRef, {
            isVerifiedHost: true,
            updatedAt: serverTimestamp(),
          });
          return { ...existingData, isVerifiedHost: true };
        } catch {
          return existingData;
        }
      }
      return existingData;
    }

    const freshProfile: CareerProfile = {
      uid,
      displayName: sanitizeDisplayName(user.displayName || fallbackDisplayName),
      photoURL: sanitizePhotoUrl(user.photoURL),
      isPublic: true,
      auctionsPlayed: 0,
      trophies: 0,
      podiums: 0,
      winRatePct: 0,
      multiplayerWins: 0,
      multiplayerPlayed: 0,
      bestXiScore: 0,
      bestXiGrade: '-',
      bestXiTeamCode: '',
      bestXiRoomName: '',
      bestStealName: '',
      bestStealRating: 0,
      bestStealPriceLakhs: 0,
      bestStealValueIndex: 0,
      bestStealTeamCode: '',
      lastResultId: '',
      isVerifiedHost: ownerFlag,
      isHidden: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(profileRef, freshProfile);
    return {
      ...freshProfile,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

export async function updateProfilePreferences(
  uid: string,
  patch: { displayName?: string; photoURL?: string; isPublic?: boolean }
): Promise<void> {
  const path = `profiles/${uid}`;
  try {
    const ref = doc(db, 'profiles', uid);
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.displayName !== undefined) {
      payload.displayName = sanitizeDisplayName(patch.displayName);
    }
    if (patch.photoURL !== undefined) {
      payload.photoURL = sanitizePhotoUrl(patch.photoURL);
    }
    if (patch.isPublic !== undefined) {
      payload.isPublic = Boolean(patch.isPublic);
    }
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserProfileAndResults(uid: string): Promise<{
  profile: CareerProfile | null;
  results: CareerAuctionResult[];
}> {
  let profile: CareerProfile | null = null;
  try {
    const snap = await getDoc(doc(db, 'profiles', uid));
    if (snap.exists()) {
      profile = snap.data() as CareerProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `profiles/${uid}`);
  }

  let results: CareerAuctionResult[] = [];
  if (profile) {
    const path = `profiles/${uid}/results`;
    try {
      const q = query(
        collection(db, path),
        where('uid', '==', uid),
        limit(30)
      );
      const resSnap = await getDocs(q);
      results = resSnap.docs
        .map((d) => d.data() as CareerAuctionResult)
        .sort((a, b) => getResultTimestampMs(b) - getResultTimestampMs(a));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  return { profile, results };
}

export async function fetchGlobalLeaderboard(
  limitCount = 100,
  includeHiddenForOwner = false
): Promise<CareerProfile[]> {
  const path = 'profiles';
  try {
    const bounded = Math.min(100, Math.max(10, limitCount));
    const q = includeHiddenForOwner
      ? query(collection(db, path), limit(bounded))
      : query(
          collection(db, path),
          where('isPublic', '==', true),
          limit(bounded)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as CareerProfile)
      .filter((p) => (includeHiddenForOwner ? true : !p.isHidden));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SiteAnnouncement {
  text: string;
  roomCode: string;
  active: boolean;
  updatedAt?: { seconds?: number; toMillis?: () => number } | number;
}

export async function fetchSiteAnnouncement(): Promise<SiteAnnouncement | null> {
  try {
    const snap = await getDoc(doc(db, 'config', 'announcement'));
    if (!snap.exists()) return null;
    const data = snap.data() as SiteAnnouncement;
    return {
      text: typeof data.text === 'string' ? data.text.slice(0, 140) : '',
      roomCode: typeof data.roomCode === 'string' ? data.roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) : '',
      active: Boolean(data.active),
      updatedAt: data.updatedAt,
    };
  } catch {
    return null;
  }
}

export async function saveSiteAnnouncementByOwner(payload: {
  text: string;
  roomCode?: string;
  active: boolean;
}): Promise<SiteAnnouncement> {
  const path = 'config/announcement';
  const cleanedText = payload.text.trim().slice(0, 140);
  const cleanedCode = (payload.roomCode ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
  const active = Boolean(payload.active && cleanedText.length > 0);
  try {
    await setDoc(doc(db, 'config', 'announcement'), {
      text: cleanedText,
      roomCode: cleanedCode,
      active,
      updatedAt: serverTimestamp(),
    });
    return {
      text: cleanedText,
      roomCode: cleanedCode,
      active,
      updatedAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function moderateProfile(
  targetUid: string,
  patch: {
    displayName?: string;
    isHidden?: boolean;
    isPublic?: boolean;
    isVerifiedHost?: boolean;
  }
): Promise<void> {
  const path = `profiles/${targetUid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.displayName !== undefined) {
      payload.displayName = sanitizeDisplayName(patch.displayName);
    }
    if (patch.isHidden !== undefined) payload.isHidden = Boolean(patch.isHidden);
    if (patch.isPublic !== undefined) payload.isPublic = Boolean(patch.isPublic);
    if (patch.isVerifiedHost !== undefined) payload.isVerifiedHost = Boolean(patch.isVerifiedHost);
    await updateDoc(doc(db, 'profiles', targetUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProfileByOwner(targetUid: string): Promise<void> {
  const path = `profiles/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'profiles', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchSeasons(): Promise<{ current: SeasonDoc; archives: SeasonDoc[] }> {
  const fallbackCurrent: SeasonDoc = {
    seasonNumber: 1,
    label: 'Season 1',
    isCurrent: true,
    championUid: '',
    championName: '',
    championTrophies: 0,
    championWinRatePct: 0,
    championBestXiScore: 0,
  };
  try {
    const q = query(
      collection(db, 'seasons'),
      where('seasonNumber', '>=', 1),
      limit(30)
    );
    const snap = await getDocs(q);
    const docs = snap.docs.map((d) => d.data() as SeasonDoc);
    const current = docs.find((d) => d.isCurrent) ?? fallbackCurrent;
    const archives = docs
      .filter((d) => !d.isCurrent)
      .sort((a, b) => b.seasonNumber - a.seasonNumber);
    return { current, archives };
  } catch {
    return { current: fallbackCurrent, archives: [] };
  }
}

export async function resetSeasonByOwner(
  currentSeason: SeasonDoc,
  champion: CareerProfile | null
): Promise<{ current: SeasonDoc; archive: SeasonDoc }> {
  const nextNumber = Math.min(999, Math.max(1, currentSeason.seasonNumber) + 1);
  const archiveId = `S${currentSeason.seasonNumber}`;
  const archiveDoc: SeasonDoc = {
    seasonNumber: currentSeason.seasonNumber,
    label: currentSeason.label.slice(0, 32),
    isCurrent: false,
    championUid: champion?.uid ?? '',
    championName: champion ? sanitizeDisplayName(champion.displayName) : 'Unclaimed',
    championTrophies: champion ? clampInt(champion.trophies, 0, 100000) : 0,
    championWinRatePct: champion ? clampNum(champion.winRatePct, 0, 100) : 0,
    championBestXiScore: champion ? clampInt(champion.bestXiScore, 0, 100) : 0,
    updatedAt: serverTimestamp() as unknown as number,
  };
  const nextCurrentDoc: SeasonDoc = {
    seasonNumber: nextNumber,
    label: `Season ${nextNumber}`,
    isCurrent: true,
    championUid: '',
    championName: '',
    championTrophies: 0,
    championWinRatePct: 0,
    championBestXiScore: 0,
    updatedAt: serverTimestamp() as unknown as number,
  };
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'seasons', archiveId), archiveDoc);
    batch.set(doc(db, 'seasons', 'current'), nextCurrentDoc);
    await batch.commit();
    return {
      current: { ...nextCurrentDoc, updatedAt: Date.now() },
      archive: { ...archiveDoc, updatedAt: Date.now() },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `seasons/${archiveId} + seasons/current`);
  }
}

export async function recordCompletedAuction(
  user: User,
  room: RoomState,
  sessionId: string
): Promise<{ recorded: boolean; profile?: CareerProfile }> {
  if (room.phase !== 'COMPLETED') return { recorded: false };
  const myTeam = room.teams.find((t) => t.sessionId === sessionId);
  if (!myTeam) return { recorded: false };

  const uid = user.uid;
  const resultId = sanitizeRoomId(room.roomId);
  const resultPath = `profiles/${uid}/results/${resultId}`;
  const profilePath = `profiles/${uid}`;

  // Ensure profile exists first
  const currentProfile = await ensureUserProfileAndPrivateAccount(user, myTeam.managerName);

  // Skip if this completed room was already recorded for this user
  try {
    const existingResult = await getDoc(doc(db, 'profiles', uid, 'results', resultId));
    if (existingResult.exists()) {
      return { recorded: false, profile: currentProfile };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, resultPath);
  }

  const ranked = room.teams
    .map((t) => ({ team: t, ev: evaluateTeamSquad(t, room.settings.enforceMin18Rule) }))
    .sort((a, b) => {
      if (a.ev.disqualified !== b.ev.disqualified) {
        return a.ev.disqualified ? 1 : -1;
      }
      return b.ev.overallScore - a.ev.overallScore || b.team.purseLakhs - a.team.purseLakhs;
    });

  const myRankIdx = ranked.findIndex((r) => r.team.teamCode === myTeam.teamCode);
  const myEval = ranked[myRankIdx]?.ev;
  if (!myEval || myRankIdx < 0) return { recorded: false, profile: currentProfile };

  const rank = clampInt(myRankIdx + 1, 1, 20);
  const totalTeams = clampInt(room.teams.length, 2, 20);
  const humanTeams = clampInt(room.teams.filter((t) => !t.isAI).length, 1, 20);
  const disqualified = Boolean(myEval.disqualified);
  const won = rank === 1 && !disqualified;
  const isPodium = rank <= 3 && !disqualified;
  const isMultiplayer = humanTeams >= 2;
  const score = clampInt(myEval.overallScore, 0, 100);
  const grade = sanitizeGrade(myEval.grade);

  const mySteal = [...myTeam.players]
    .filter((p) => !p.isRetained && p.priceLakhs > 0)
    .sort((a, b) => b.rating / (b.priceLakhs + 100) - a.rating / (a.priceLakhs + 100))[0];

  const stealName = (mySteal?.name ?? '').trim().slice(0, 64);
  const stealRating = mySteal ? clampInt(mySteal.rating, 0, 100) : 0;
  const stealPriceLakhs = mySteal ? clampInt(mySteal.priceLakhs, 0, 20000) : 0;
  const stealValueIndex = mySteal ? computeStealValueIndex(stealRating, stealPriceLakhs) : 0;

  const resultDoc = {
    uid,
    roomId: resultId,
    roomName: (room.roomName || 'BidCamp Auction').trim().slice(0, 64),
    format: sanitizeFormat(room.settings.format),
    teamCode: sanitizeTeamCode(myTeam.teamCode) || 'CSK',
    rank,
    totalTeams,
    humanTeams,
    score,
    grade,
    playersBought: clampInt(myTeam.players.length, 0, 35),
    purseLeftLakhs: clampInt(myTeam.purseLakhs, 0, 50000),
    disqualified,
    won,
    topBuyName: (myEval.topBuy?.name ?? '').trim().slice(0, 64),
    topBuyPriceLakhs: clampInt(myEval.topBuy?.priceLakhs ?? 0, 0, 20000),
    stealName,
    stealRating,
    stealPriceLakhs,
    stealValueIndex,
    createdAt: serverTimestamp(),
  };

  const nextPlayed = currentProfile.auctionsPlayed + 1;
  const nextTrophies = currentProfile.trophies + (won ? 1 : 0);
  const nextPodiums = currentProfile.podiums + (isPodium ? 1 : 0);
  const nextMpPlayed = currentProfile.multiplayerPlayed + (isMultiplayer ? 1 : 0);
  const nextMpWins = currentProfile.multiplayerWins + (won && isMultiplayer ? 1 : 0);
  const nextWinRatePct = clampNum((nextTrophies * 100) / Math.max(1, nextPlayed), 0, 100);

  const beatsBestXi = !disqualified && score > currentProfile.bestXiScore;
  const beatsBestSteal = stealValueIndex > currentProfile.bestStealValueIndex;

  const profileUpdate = {
    auctionsPlayed: nextPlayed,
    trophies: nextTrophies,
    podiums: nextPodiums,
    winRatePct: nextWinRatePct,
    multiplayerWins: nextMpWins,
    multiplayerPlayed: nextMpPlayed,
    bestXiScore: beatsBestXi ? score : currentProfile.bestXiScore,
    bestXiGrade: beatsBestXi ? grade : currentProfile.bestXiGrade,
    bestXiTeamCode: beatsBestXi ? resultDoc.teamCode : currentProfile.bestXiTeamCode,
    bestXiRoomName: beatsBestXi ? resultDoc.roomName : currentProfile.bestXiRoomName,
    bestStealName: beatsBestSteal ? stealName : currentProfile.bestStealName,
    bestStealRating: beatsBestSteal ? stealRating : currentProfile.bestStealRating,
    bestStealPriceLakhs: beatsBestSteal ? stealPriceLakhs : currentProfile.bestStealPriceLakhs,
    bestStealValueIndex: beatsBestSteal ? stealValueIndex : currentProfile.bestStealValueIndex,
    bestStealTeamCode: beatsBestSteal ? resultDoc.teamCode : currentProfile.bestStealTeamCode,
    lastResultId: resultId,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'profiles', uid, 'results', resultId), resultDoc);
    batch.update(doc(db, 'profiles', uid), profileUpdate);
    await batch.commit();

    return {
      recorded: true,
      profile: {
        ...currentProfile,
        ...profileUpdate,
        updatedAt: Date.now(),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${profilePath} + ${resultPath}`);
  }
}
