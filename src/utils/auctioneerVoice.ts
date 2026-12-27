import { FRANCHISE_MAP } from '../data/teams.ts';
import { ROLE_LABELS, type Player, type TeamCode } from '../shared/types.ts';

const VOICE_ENABLED_KEY = 'crickauction_voice_enabled_v1';
const VOICE_URI_KEY = 'crickauction_voice_uri_v1';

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
  'female',
];

const MALE_NAME_HINTS = [
  'male',
  'david',
  'mark',
  'george',
  'daniel',
  'alex',
  'fred',
  'rishi',
  'prabhat',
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
];

function scoreVoice(v: SpeechSynthesisVoice): number {
  const name = v.name.toLowerCase();
  const lang = v.lang.toLowerCase();
  const isEnglish = lang.startsWith('en');

  if (!isEnglish) return -100;
  if (MALE_NAME_HINTS.some((m) => name.includes(m)) && !name.includes('female')) {
    return -50;
  }

  let score = 0;
  if (lang === 'en-in' || lang.startsWith('en-in')) score += 45;
  else if (lang.startsWith('en-gb')) score += 30;
  else if (lang.startsWith('en-au')) score += 20;
  else if (lang.startsWith('en-us')) score += 15;

  const hintIdx = FEMALE_NAME_HINTS.findIndex((h) => name.includes(h));
  if (hintIdx !== -1) {
    score += 100 - hintIdx;
  }

  if (name.includes('natural') || name.includes('neural') || name.includes('online')) {
    score += 25;
  }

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

export function getRankedFemaleVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const ranked = [...english].sort((a, b) => scoreVoice(b) - scoreVoice(a));
  const likelyFemale = ranked.filter((v) => scoreVoice(v) > 0);
  return likelyFemale.length > 0 ? likelyFemale : ranked;
}

function resolveVoice(): { voice: SpeechSynthesisVoice | null; isConfirmedFemale: boolean } {
  if (!isSpeechSupported()) return { voice: null, isConfirmedFemale: false };
  const all = window.speechSynthesis.getVoices();
  const savedUri = getPreferredVoiceURI();
  if (savedUri) {
    const match = all.find((v) => v.voiceURI === savedUri);
    if (match) {
      return { voice: match, isConfirmedFemale: scoreVoice(match) >= 100 };
    }
  }
  const ranked = getRankedFemaleVoices();
  const top = ranked[0] ?? null;
  return {
    voice: top,
    isConfirmedFemale: top ? scoreVoice(top) >= 80 : false,
  };
}

export function subscribeVoices(cb: (voices: SpeechSynthesisVoice[]) => void): () => void {
  if (!isSpeechSupported()) return () => {};
  const emit = () => cb(getRankedFemaleVoices());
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

  const { interrupt = true, rate = 1.06, pitchOffset = 0 } = options ?? {};
  try {
    if (interrupt) {
      window.speechSynthesis.cancel();
    }
    const utterance = new SpeechSynthesisUtterance(text);
    const { voice, isConfirmedFemale } = resolveVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = 'en-IN';
    }
    // Keep natural pitch for confirmed female voices; slightly raise if browser falls back
    const basePitch = isConfirmedFemale ? 1.06 : 1.24;
    utterance.pitch = Math.max(0.9, Math.min(1.5, basePitch + pitchOffset));
    utterance.rate = rate;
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
  speakLine(`Next up, ${player.name}. ${role} from ${player.country}. Base price ${base}.`, {
    interrupt: true,
    rate: 1.04,
  });
}

export function speakBidCall(teamCode: TeamCode, amountLakhs: number, isOpening: boolean): void {
  const franchise = FRANCHISE_MAP[teamCode];
  const amt = formatSpokenAmount(amountLakhs);

  if (isOpening) {
    speakLine(`Opening bid, ${amt} from ${franchise.name}.`, {
      interrupt: true,
      rate: 1.12,
      pitchOffset: 0.03,
    });
    return;
  }

  const phrases = [
    `${amt} to ${franchise.shortName}.`,
    `${franchise.shortName} raises to ${amt}.`,
    `We have ${amt} with ${franchise.name}.`,
  ];
  const line = phrases[bidPhraseIdx % phrases.length];
  bidPhraseIdx++;
  speakLine(line, { interrupt: true, rate: 1.15, pitchOffset: 0.04 });
}

export function speakGoingOnce(): void {
  speakLine('Going once!', { interrupt: true, rate: 1.12, pitchOffset: 0.06 });
}

export function speakGoingTwice(): void {
  speakLine('Going twice!', { interrupt: true, rate: 1.14, pitchOffset: 0.08 });
}

export function speakSold(playerName: string, teamCode: TeamCode, amountLakhs: number): void {
  const franchise = FRANCHISE_MAP[teamCode];
  const amt = formatSpokenAmount(amountLakhs);
  const line =
    amountLakhs >= 1000
      ? `Sold! Huge signing! ${playerName} goes to ${franchise.name} for ${amt}!`
      : `Sold! ${playerName} to ${franchise.name} for ${amt}.`;
  speakLine(line, { interrupt: true, rate: 1.02, pitchOffset: 0.05 });
}

export function speakUnsold(playerName: string): void {
  speakLine(`${playerName} goes unsold.`, { interrupt: true, rate: 1.0, pitchOffset: -0.04 });
}

export function speakRoundBreak(unsoldCount: number): void {
  speakLine(
    `Main pool complete. ${unsoldCount} unsold players are ready for the accelerated round.`,
    { interrupt: true, rate: 1.02 }
  );
}

export function speakAuctionComplete(): void {
  speakLine('That concludes the auction. Final squad rankings are now ready.', {
    interrupt: true,
    rate: 1.02,
  });
}

export function speakPaused(paused: boolean): void {
  speakLine(paused ? 'Auction paused.' : 'Back live under the gavel.', {
    interrupt: true,
    rate: 1.06,
  });
}

export function speakVoicePreview(): void {
  speakLine('Welcome to CrickAuction! Ladies and gentlemen, raise your paddles.', {
    interrupt: true,
    rate: 1.04,
    force: true,
  });
}

export function speakRtmChance(teamCode: TeamCode, playerName: string, amountLakhs: number): void {
  const franchise = FRANCHISE_MAP[teamCode];
  speakLine(
    `Right to Match card in play! ${franchise.name}, do you match ${formatSpokenAmount(amountLakhs)} for ${playerName}?`,
    { interrupt: true, rate: 1.06, pitchOffset: 0.05 }
  );
}

export function speakRtmUsed(teamCode: TeamCode, playerName: string): void {
  const franchise = FRANCHISE_MAP[teamCode];
  speakLine(`RTM exercised! ${playerName} stays with ${franchise.name}!`, {
    interrupt: true,
    rate: 1.04,
    pitchOffset: 0.08,
  });
}

export function speakBiddingWar(teamA: TeamCode, teamB: TeamCode): void {
  speakLine(
    `Bidding war between ${FRANCHISE_MAP[teamA].shortName} and ${FRANCHISE_MAP[teamB].shortName}!`,
    { interrupt: false, rate: 1.14, pitchOffset: 0.06 }
  );
}

export function speakChampion(teamCode: TeamCode): void {
  const franchise = FRANCHISE_MAP[teamCode];
  speakLine(`And your season champion is ${franchise.name}! What a campaign!`, {
    interrupt: true,
    rate: 1.02,
    pitchOffset: 0.06,
  });
}
