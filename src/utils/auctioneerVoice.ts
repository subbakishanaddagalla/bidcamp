import { FRANCHISE_MAP } from '../data/teams.ts';
import { ROLE_LABELS, type Player, type TeamCode } from '../shared/types.ts';

const VOICE_ENABLED_KEY = 'crickauction_voice_enabled_v1';
const VOICE_URI_KEY = 'crickauction_voice_uri_v1';
const VOICE_PROFILE_KEY = 'crickauction_voice_profile_v1';

export type AuctioneerVoiceProfileId =
  | 'MALLIKA'
  | 'HUGH'
  | 'RAVI'
  | 'MEERA'
  | 'VIKRAM'
  | 'ARIA';

export interface AuctioneerVoiceProfile {
  id: AuctioneerVoiceProfileId;
  name: string;
  tagline: string;
  preferredGender: 'female' | 'male';
  preferredLangs: string[];
  basePitch: number;
  baseRate: number;
  previewLine: string;
}

export const AUCTIONEER_VOICE_PROFILES: AuctioneerVoiceProfile[] = [
  {
    id: 'MALLIKA',
    name: 'Mallika',
    tagline: 'Crisp IPL Host',
    preferredGender: 'female',
    preferredLangs: ['en-in', 'en-gb', 'en-au', 'en-us'],
    basePitch: 1.08,
    baseRate: 1.04,
    previewLine: 'Welcome to the IPL floor! Franchises, raise your paddles for our next marquee star.',
  },
  {
    id: 'HUGH',
    name: 'Hugh',
    tagline: 'Classic British Gavel',
    preferredGender: 'male',
    preferredLangs: ['en-gb', 'en-au', 'en-in', 'en-us'],
    basePitch: 0.9,
    baseRate: 0.98,
    previewLine: 'Good evening ladies and gentlemen. The gavel is poised—do I hear an opening bid?',
  },
  {
    id: 'RAVI',
    name: 'Ravi',
    tagline: 'Stadium Hype MC',
    preferredGender: 'male',
    preferredLangs: ['en-in', 'en-au', 'en-gb', 'en-us'],
    basePitch: 1.02,
    baseRate: 1.12,
    previewLine: 'What an atmosphere inside the arena tonight! Let the bidding war begin!',
  },
  {
    id: 'MEERA',
    name: 'Meera',
    tagline: 'Fast Blitz Caller',
    preferredGender: 'female',
    preferredLangs: ['en-in', 'en-us', 'en-gb', 'en-au'],
    basePitch: 1.14,
    baseRate: 1.18,
    previewLine: 'Clock is ticking fast! Keep those paddles up—going once, going twice!',
  },
  {
    id: 'VIKRAM',
    name: 'Vikram',
    tagline: 'Deep Hammer Baritone',
    preferredGender: 'male',
    preferredLangs: ['en-in', 'en-gb', 'en-us', 'en-au'],
    basePitch: 0.82,
    baseRate: 0.95,
    previewLine: 'Big money on the table. Hold your nerve as the hammer comes down.',
  },
  {
    id: 'ARIA',
    name: 'Aria',
    tagline: 'Studio Broadcast Pro',
    preferredGender: 'female',
    preferredLangs: ['en-us', 'en-gb', 'en-au', 'en-in'],
    basePitch: 1.03,
    baseRate: 1.02,
    previewLine: 'Live from the BidCamp war room—every franchise purse and slot matters here.',
  },
];

const FEMALE_NAME_HINTS = [
  'neerja',
  'veena',
  'lekha',
  'heera',
  'aditi',
  'kavya',
  'priya',
  'swara',
  'google uk english female',
  'google us english',
  'samantha',
  'karen',
  'moira',
  'victoria',
  'tessa',
  'fiona',
  'serena',
  'zira',
  'aria',
  'jenny',
  'emma',
  'sonia',
  'libby',
  'natasha',
  'hazel',
  'susan',
  'catherine',
  'martha',
  'claire',
  'kate',
  'amy',
  'joanna',
  'kendra',
  'kimberly',
  'salli',
  'nicole',
  'clara',
  'fiona',
  'female',
];

const MALE_NAME_HINTS = [
  'google uk english male',
  'male',
  'david',
  'mark',
  'george',
  'daniel',
  'alex',
  'fred',
  'rishi',
  'prabhat',
  'ravi',
  'thomas',
  'oliver',
  'ryan',
  'guy',
  'andrew',
  'james',
  'richard',
  'lee',
  'arthur',
  'gordon',
  'aaron',
  'albert',
  'bruce',
  'eddy',
  'junior',
  'ralph',
  'reed',
  'rocko',
  'sandy',
  'christopher',
  'eric',
  'liam',
  'william',
  'connor',
  'mitchell',
];

export function detectVoiceGender(v: SpeechSynthesisVoice): 'female' | 'male' | 'neutral' {
  const name = v.name.toLowerCase();
  if (name.includes('female')) return 'female';
  if (name.includes('male') && !name.includes('female')) return 'male';
  if (FEMALE_NAME_HINTS.some((h) => name.includes(h))) return 'female';
  if (MALE_NAME_HINTS.some((h) => name.includes(h))) return 'male';
  return 'neutral';
}

function scoreVoiceForProfile(
  v: SpeechSynthesisVoice,
  profile: AuctioneerVoiceProfile
): number {
  const name = v.name.toLowerCase();
  const lang = v.lang.toLowerCase();
  const isEnglish = lang.startsWith('en');
  if (!isEnglish) return -100;

  let score = 0;
  const langIdx = profile.preferredLangs.findIndex((l) => lang.startsWith(l));
  if (langIdx !== -1) {
    score += 50 - langIdx * 10;
  } else {
    score += 10;
  }

  const gender = detectVoiceGender(v);
  if (gender === profile.preferredGender) {
    score += 80;
  } else if (gender === 'neutral') {
    score += 20;
  } else {
    score -= 25;
  }

  if (name.includes('natural') || name.includes('neural') || name.includes('online')) {
    score += 30;
  }
  if (name.includes('google')) {
    score += 15;
  }

  return score;
}

function scoreGeneralVoice(v: SpeechSynthesisVoice): number {
  const name = v.name.toLowerCase();
  const lang = v.lang.toLowerCase();
  if (!lang.startsWith('en')) return -100;
  let score = 10;
  if (lang.startsWith('en-in')) score += 40;
  else if (lang.startsWith('en-gb')) score += 32;
  else if (lang.startsWith('en-au')) score += 26;
  else if (lang.startsWith('en-us')) score += 22;
  if (name.includes('natural') || name.includes('neural') || name.includes('online')) score += 30;
  if (name.includes('google')) score += 18;
  if (detectVoiceGender(v) !== 'neutral') score += 10;
  return score;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function isVoiceEnabled(): boolean {
  try {
    const raw = localStorage.getItem(VOICE_ENABLED_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function setVoiceEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(VOICE_ENABLED_KEY, String(enabled));
  } catch {
    // ignore
  }
  if (!enabled) {
    cancelVoiceover();
  }
}

export function getPreferredVoiceURI(): string {
  try {
    return localStorage.getItem(VOICE_URI_KEY) || '';
  } catch {
    return '';
  }
}

export function setPreferredVoiceURI(uri: string): void {
  try {
    localStorage.setItem(VOICE_URI_KEY, uri);
  } catch {
    // ignore
  }
}

export function getPreferredVoiceProfileId(): AuctioneerVoiceProfileId {
  try {
    const raw = localStorage.getItem(VOICE_PROFILE_KEY) as AuctioneerVoiceProfileId | null;
    if (raw && AUCTIONEER_VOICE_PROFILES.some((p) => p.id === raw)) {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'MALLIKA';
}

export function setPreferredVoiceProfileId(id: AuctioneerVoiceProfileId): void {
  try {
    localStorage.setItem(VOICE_PROFILE_KEY, id);
  } catch {
    // ignore
  }
}

export function getActiveVoiceProfile(): AuctioneerVoiceProfile {
  const id = getPreferredVoiceProfileId();
  return AUCTIONEER_VOICE_PROFILES.find((p) => p.id === id) ?? AUCTIONEER_VOICE_PROFILES[0];
}

export function getAllAuctionVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const seen = new Set<string>();
  const unique = english.filter((v) => {
    if (seen.has(v.voiceURI)) return false;
    seen.add(v.voiceURI);
    return true;
  });
  return [...unique].sort((a, b) => scoreGeneralVoice(b) - scoreGeneralVoice(a));
}

export function getRankedFemaleVoices(): SpeechSynthesisVoice[] {
  return getAllAuctionVoices();
}

function resolveVoice(profile: AuctioneerVoiceProfile): {
  voice: SpeechSynthesisVoice | null;
  genderMatched: boolean;
} {
  if (!isSpeechSupported()) return { voice: null, genderMatched: false };
  const all = window.speechSynthesis.getVoices();
  const savedUri = getPreferredVoiceURI();
  if (savedUri) {
    const match = all.find((v) => v.voiceURI === savedUri);
    if (match) {
      return {
        voice: match,
        genderMatched: detectVoiceGender(match) === profile.preferredGender,
      };
    }
  }
  const candidates = getAllAuctionVoices().sort(
    (a, b) => scoreVoiceForProfile(b, profile) - scoreVoiceForProfile(a, profile)
  );
  const top = candidates[0] ?? null;
  return {
    voice: top,
    genderMatched: top ? detectVoiceGender(top) === profile.preferredGender : false,
  };
}

export function subscribeVoices(cb: (voices: SpeechSynthesisVoice[]) => void): () => void {
  if (!isSpeechSupported()) return () => {};
  const emit = () => cb(getAllAuctionVoices());
  emit();
  window.speechSynthesis.addEventListener('voiceschanged', emit);
  return () => {
    window.speechSynthesis.removeEventListener('voiceschanged', emit);
  };
}

export function cancelVoiceover(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function formatSpokenAmount(lakhs: number): string {
  if (lakhs <= 0) return 'zero';
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    if (Number.isInteger(cr)) {
      return `${cr} crore`;
    }
    const clean = cr % 0.1 === 0 ? cr.toFixed(1) : cr.toFixed(2).replace(/0$/, '');
    return `${clean} crore`;
  }
  return `${lakhs} lakhs`;
}

function speakLine(
  text: string,
  options?: { interrupt?: boolean; rate?: number; pitchOffset?: number; force?: boolean }
): void {
  if (!isSpeechSupported()) return;
  if (!options?.force && !isVoiceEnabled()) return;

  const profile = getActiveVoiceProfile();
  const { interrupt = true, rate = 1.0, pitchOffset = 0 } = options ?? {};
  try {
    if (interrupt) {
      window.speechSynthesis.cancel();
    }
    const utterance = new SpeechSynthesisUtterance(text);
    const { voice, genderMatched } = resolveVoice(profile);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = 'en-IN';
    }

    // Apply subtle pitch nudge if browser only had an opposite/neutral voice
    let calibratedBase = profile.basePitch;
    if (voice && !genderMatched) {
      const detected = detectVoiceGender(voice);
      if (profile.preferredGender === 'female' && detected !== 'female') {
        calibratedBase = Math.max(calibratedBase, 1.18);
      } else if (profile.preferredGender === 'male' && detected === 'female') {
        calibratedBase = Math.min(calibratedBase, 0.84);
      }
    }

    utterance.pitch = Math.max(0.7, Math.min(1.5, calibratedBase + pitchOffset));
    utterance.rate = Math.max(0.85, Math.min(1.35, rate * profile.baseRate));
    utterance.volume = 0.95;
    window.speechSynthesis.speak(utterance);
  } catch {
    // ignore speech errors in restricted environments
  }
}

let bidPhraseIdx = 0;

export function speakPlayerIntro(player: Player): void {
  const role = ROLE_LABELS[player.role];
  const base = formatSpokenAmount(player.basePriceLakhs);
  const profile = getActiveVoiceProfile();

  const line =
    profile.id === 'HUGH'
      ? `Lot coming to the floor: ${player.name}. ${role} from ${player.country}. Opening reserve ${base}.`
      : profile.id === 'RAVI'
        ? `Make some noise for ${player.name}! ${role} from ${player.country}, starting at ${base}!`
        : profile.id === 'VIKRAM'
          ? `${player.name}. ${role}, ${player.country}. Base price stands at ${base}.`
          : `Next up, ${player.name}. ${role} from ${player.country}. Base price ${base}.`;

  speakLine(line, {
    interrupt: true,
    rate: 1.0,
  });
}

export function speakBidCall(teamCode: TeamCode, amountLakhs: number, isOpening: boolean): void {
  const franchise = FRANCHISE_MAP[teamCode];
  const amt = formatSpokenAmount(amountLakhs);

  if (isOpening) {
    speakLine(`Opening bid, ${amt} from ${franchise.name}.`, {
      interrupt: true,
      rate: 1.08,
      pitchOffset: 0.03,
    });
    return;
  }

  const phrases = [
    `${amt} to ${franchise.shortName}.`,
    `${franchise.shortName} raises to ${amt}.`,
    `We have ${amt} with ${franchise.name}.`,
    `${franchise.shortName} steps in at ${amt}.`,
  ];
  const line = phrases[bidPhraseIdx % phrases.length];
  bidPhraseIdx++;
  speakLine(line, { interrupt: true, rate: 1.1, pitchOffset: 0.04 });
}

export function speakGoingOnce(): void {
  speakLine('Going once!', { interrupt: true, rate: 1.06, pitchOffset: 0.06 });
}

export function speakGoingTwice(): void {
  speakLine('Going twice!', { interrupt: true, rate: 1.08, pitchOffset: 0.08 });
}

export function speakSold(playerName: string, teamCode: TeamCode, amountLakhs: number): void {
  const franchise = FRANCHISE_MAP[teamCode];
  const amt = formatSpokenAmount(amountLakhs);
  const profile = getActiveVoiceProfile();
  const line =
    amountLakhs >= 1000
      ? profile.id === 'RAVI'
        ? `Hammer down! Blockbuster signing! ${playerName} joins ${franchise.name} for ${amt}!`
        : `Sold! Huge signing! ${playerName} goes to ${franchise.name} for ${amt}!`
      : `Sold! ${playerName} to ${franchise.name} for ${amt}.`;
  speakLine(line, { interrupt: true, rate: 0.98, pitchOffset: 0.05 });
}

export function speakUnsold(playerName: string): void {
  speakLine(`${playerName} goes unsold.`, { interrupt: true, rate: 0.98, pitchOffset: -0.04 });
}

export function speakRoundBreak(unsoldCount: number): void {
  speakLine(
    `Main pool complete. ${unsoldCount} unsold players are ready for the accelerated round.`,
    { interrupt: true, rate: 1.0 }
  );
}

export function speakAuctionComplete(): void {
  speakLine('That concludes the auction. Final squad rankings are now ready.', {
    interrupt: true,
    rate: 1.0,
  });
}

export function speakPaused(paused: boolean): void {
  speakLine(paused ? 'Auction paused.' : 'Back live under the gavel.', {
    interrupt: true,
    rate: 1.02,
  });
}

export function speakVoicePreview(): void {
  const profile = getActiveVoiceProfile();
  speakLine(profile.previewLine, {
    interrupt: true,
    rate: 1.0,
    force: true,
  });
}

export function speakRtmChance(teamCode: TeamCode, playerName: string, amountLakhs: number): void {
  const franchise = FRANCHISE_MAP[teamCode];
  speakLine(
    `Right to Match card in play! ${franchise.name}, do you match ${formatSpokenAmount(amountLakhs)} for ${playerName}?`,
    { interrupt: true, rate: 1.02, pitchOffset: 0.05 }
  );
}

export function speakRtmUsed(teamCode: TeamCode, playerName: string): void {
  const franchise = FRANCHISE_MAP[teamCode];
  speakLine(`RTM exercised! ${playerName} stays with ${franchise.name}!`, {
    interrupt: true,
    rate: 1.0,
    pitchOffset: 0.08,
  });
}

export function speakBiddingWar(teamA: TeamCode, teamB: TeamCode): void {
  speakLine(
    `Bidding war between ${FRANCHISE_MAP[teamA].shortName} and ${FRANCHISE_MAP[teamB].shortName}!`,
    { interrupt: false, rate: 1.08, pitchOffset: 0.06 }
  );
}

export function speakChampion(teamCode: TeamCode): void {
  const franchise = FRANCHISE_MAP[teamCode];
  speakLine(`And your season champion is ${franchise.name}! What a campaign!`, {
    interrupt: true,
    rate: 1.0,
    pitchOffset: 0.06,
  });
}
