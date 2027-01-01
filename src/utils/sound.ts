import type { TeamCode } from '../shared/types.ts';

let audioCtx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setAudioMuted(nextMuted: boolean): void {
  muted = nextMuted;
}

export function isAudioMuted(): boolean {
  return muted;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  start: number,
  duration: number,
  type: OscillatorType,
  volume: number,
  slideToFreq?: number
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideToFreq) {
    osc.frequency.exponentialRampToValueAtTime(slideToFreq, start + duration * 0.75);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.025, duration * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function playBrassNote(
  ctx: AudioContext,
  freq: number,
  start: number,
  duration: number,
  volume: number,
  cutoff = 1500
): void {
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, start);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff * 1.4, start);
  filter.frequency.exponentialRampToValueAtTime(cutoff * 0.55, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function playDrumHit(
  ctx: AudioContext,
  start: number,
  freqStart: number,
  freqEnd: number,
  duration: number,
  volume: number
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freqStart, start);
  osc.frequency.exponentialRampToValueAtTime(freqEnd, start + duration);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function playHiHatBurst(ctx: AudioContext, start: number, volume = 0.03): void {
  const duration = 0.05;
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.setValueAtTime(5500, start);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(start);
}

export function playTeamSoldMusic(teamCode: TeamCode, isMegaBuy = false): void {
  const ctx = getCtx();
  if (!ctx) return;
  const t = ctx.currentTime + 0.09; // right after wooden gavel knock
  const boost = isMegaBuy ? 1.15 : 1;

  switch (teamCode) {
    case 'CSK': {
      // Bright stadium whistle melody + playful dhol groove
      playDrumHit(ctx, t, 155, 65, 0.14, 0.16 * boost);
      playDrumHit(ctx, t + 0.24, 155, 65, 0.13, 0.14 * boost);
      playDrumHit(ctx, t + 0.48, 170, 70, 0.15, 0.15 * boost);
      playTone(ctx, 1046.5, t, 0.14, 'sine', 0.075 * boost, 1174.7);
      playTone(ctx, 1318.5, t + 0.15, 0.12, 'sine', 0.075 * boost);
      playTone(ctx, 1174.7, t + 0.29, 0.11, 'sine', 0.07 * boost);
      playTone(ctx, 1318.5, t + 0.42, 0.13, 'sine', 0.075 * boost);
      playTone(ctx, 1568, t + 0.56, 0.38, 'sine', 0.08 * boost, 1661.2);
      playTone(ctx, 783.99, t + 0.56, 0.38, 'triangle', 0.04 * boost);
      break;
    }

    case 'MI': {
      // Bold stadium brass fanfare ("big royal blue anthem")
      playDrumHit(ctx, t, 135, 50, 0.2, 0.2 * boost);
      playBrassNote(ctx, 293.66, t, 0.18, 0.065 * boost, 1400);
      playBrassNote(ctx, 440, t + 0.16, 0.18, 0.07 * boost, 1700);
      playBrassNote(ctx, 523.25, t + 0.32, 0.18, 0.07 * boost, 1900);
      // Triumphant chord stab
      playDrumHit(ctx, t + 0.5, 140, 48, 0.24, 0.2 * boost);
      [293.66, 440, 587.33, 739.99].forEach((f) => {
        playBrassNote(ctx, f, t + 0.5, 0.52, 0.045 * boost, 2100);
      });
      break;
    }

    case 'RCB': {
      // High-energy electric synth-rock stadium riff
      playDrumHit(ctx, t, 130, 45, 0.13, 0.19 * boost);
      playHiHatBurst(ctx, t + 0.12, 0.035 * boost);
      playDrumHit(ctx, t + 0.24, 140, 48, 0.13, 0.18 * boost);
      playHiHatBurst(ctx, t + 0.36, 0.04 * boost);
      const riff = [
        { f: 329.63, dt: 0, d: 0.11 },
        { f: 329.63, dt: 0.12, d: 0.11 },
        { f: 392, dt: 0.24, d: 0.11 },
        { f: 440, dt: 0.36, d: 0.11 },
        { f: 659.25, dt: 0.48, d: 0.42 },
      ];
      riff.forEach((n) => {
        playTone(ctx, n.f, t + n.dt, n.d, 'square', 0.04 * boost);
        playBrassNote(ctx, n.f * 0.5, t + n.dt, n.d, 0.038 * boost, 1600);
      });
      break;
    }

    case 'KKR': {
      // Deep regal synth-organ chord flourish (dramatic purple & gold)
      playDrumHit(ctx, t, 115, 42, 0.28, 0.18 * boost);
      playBrassNote(ctx, 220, t, 0.28, 0.06 * boost, 1100);
      playBrassNote(ctx, 261.63, t + 0.14, 0.24, 0.06 * boost, 1300);
      playBrassNote(ctx, 329.63, t + 0.28, 0.24, 0.065 * boost, 1500);
      playDrumHit(ctx, t + 0.44, 125, 40, 0.3, 0.18 * boost);
      [220, 329.63, 440, 523.25].forEach((f) => {
        playTone(ctx, f, t + 0.44, 0.56, 'triangle', 0.05 * boost);
        playBrassNote(ctx, f, t + 0.44, 0.48, 0.03 * boost, 1450);
      });
      break;
    }

    case 'SRH': {
      // Fast fiery dhol percussion + sizzling orange-army brass hook
      [0, 0.1, 0.2, 0.36, 0.48].forEach((dt, idx) => {
        playDrumHit(ctx, t + dt, idx % 2 === 0 ? 190 : 140, 62, 0.11, 0.16 * boost);
      });
      playBrassNote(ctx, 523.25, t, 0.1, 0.055 * boost, 2200);
      playBrassNote(ctx, 587.33, t + 0.1, 0.1, 0.055 * boost, 2200);
      playBrassNote(ctx, 698.46, t + 0.2, 0.14, 0.065 * boost, 2400);
      playBrassNote(ctx, 783.99, t + 0.36, 0.12, 0.065 * boost, 2400);
      playBrassNote(ctx, 1046.5, t + 0.48, 0.42, 0.06 * boost, 2600);
      playTone(ctx, 523.25, t + 0.48, 0.42, 'triangle', 0.05 * boost);
      break;
    }

    case 'RR': {
      // Royal Rajasthani trumpet fanfare + bright sparkle
      playHiHatBurst(ctx, t + 0.14, 0.035 * boost);
      playHiHatBurst(ctx, t + 0.42, 0.035 * boost);
      playBrassNote(ctx, 392, t, 0.12, 0.065 * boost, 1900);
      playBrassNote(ctx, 392, t + 0.14, 0.12, 0.06 * boost, 1900);
      playBrassNote(ctx, 493.88, t + 0.28, 0.14, 0.065 * boost, 2100);
      playBrassNote(ctx, 587.33, t + 0.44, 0.14, 0.07 * boost, 2200);
      playTone(ctx, 783.99, t + 0.6, 0.36, 'triangle', 0.075 * boost);
      playTone(ctx, 987.77, t + 0.66, 0.32, 'sine', 0.06 * boost);
      playTone(ctx, 1174.7, t + 0.72, 0.28, 'sine', 0.05 * boost);
      break;
    }

    case 'DC': {
      // Punchy stadium stomp-stomp-clap + soaring lead hook
      playDrumHit(ctx, t, 120, 44, 0.16, 0.21 * boost);
      playDrumHit(ctx, t + 0.18, 120, 44, 0.16, 0.21 * boost);
      playHiHatBurst(ctx, t + 0.36, 0.06 * boost);
      playTone(ctx, 349.23, t, 0.16, 'triangle', 0.07 * boost);
      playTone(ctx, 440, t + 0.18, 0.16, 'triangle', 0.07 * boost);
      playBrassNote(ctx, 523.25, t + 0.36, 0.16, 0.065 * boost, 2000);
      playBrassNote(ctx, 698.46, t + 0.52, 0.38, 0.065 * boost, 2200);
      playTone(ctx, 349.23, t + 0.52, 0.38, 'triangle', 0.05 * boost);
      break;
    }

    case 'PBKS': {
      // Bouncy bhangra dhol groove + bright folk-pluck riff
      playDrumHit(ctx, t, 175, 58, 0.12, 0.18 * boost);
      playDrumHit(ctx, t + 0.16, 110, 48, 0.1, 0.13 * boost);
      playDrumHit(ctx, t + 0.28, 175, 58, 0.12, 0.18 * boost);
      playDrumHit(ctx, t + 0.44, 185, 62, 0.16, 0.19 * boost);
      playTone(ctx, 587.33, t, 0.1, 'triangle', 0.075 * boost, 622.25);
      playTone(ctx, 659.25, t + 0.12, 0.1, 'triangle', 0.075 * boost);
      playTone(ctx, 739.99, t + 0.24, 0.1, 'triangle', 0.075 * boost);
      playTone(ctx, 880, t + 0.36, 0.1, 'triangle', 0.08 * boost);
      playTone(ctx, 1174.7, t + 0.48, 0.34, 'sine', 0.075 * boost);
      playTone(ctx, 880, t + 0.48, 0.34, 'triangle', 0.05 * boost);
      break;
    }

    case 'GT': {
      // Sleek modern broadcast arpeggio + gleaming major-7th swell
      const arp = [392, 493.88, 587.33, 739.99, 783.99];
      arp.forEach((f, idx) => {
        playTone(ctx, f, t + idx * 0.075, 0.28, 'sine', 0.065 * boost);
      });
      playDrumHit(ctx, t + 0.38, 130, 50, 0.22, 0.15 * boost);
      [392, 493.88, 587.33, 739.99].forEach((f) => {
        playTone(ctx, f, t + 0.38, 0.56, 'triangle', 0.04 * boost);
      });
      break;
    }

    case 'LSG': {
      // Triumphant rising celebratory brass triad + shimmer
      playDrumHit(ctx, t, 145, 52, 0.18, 0.18 * boost);
      playBrassNote(ctx, 329.63, t, 0.16, 0.06 * boost, 1800);
      playBrassNote(ctx, 415.3, t + 0.14, 0.16, 0.065 * boost, 1950);
      playBrassNote(ctx, 493.88, t + 0.28, 0.16, 0.065 * boost, 2100);
      playDrumHit(ctx, t + 0.44, 150, 48, 0.24, 0.18 * boost);
      playHiHatBurst(ctx, t + 0.44, 0.04 * boost);
      [329.63, 493.88, 659.25, 830.61].forEach((f) => {
        playBrassNote(ctx, f, t + 0.44, 0.5, 0.038 * boost, 2300);
      });
      playTone(ctx, 1318.5, t + 0.52, 0.35, 'sine', 0.045 * boost);
      break;
    }
  }

  if (isMegaBuy) {
    playCrowdCheer();
  }
}

export function playBidSound(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.12);
}

export function playTickSound(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(880, now);
  gain.gain.setValueAtTime(0.045, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.06);
}

export function playGavelSoldSound(isMegaBuy = false, teamCode?: TeamCode): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Wooden gavel knock
  const knock = ctx.createOscillator();
  const knockGain = ctx.createGain();
  knock.type = 'triangle';
  knock.frequency.setValueAtTime(190, now);
  knock.frequency.exponentialRampToValueAtTime(62, now + 0.12);
  knockGain.gain.setValueAtTime(0.28, now);
  knockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
  knock.connect(knockGain);
  knockGain.connect(ctx.destination);
  knock.start(now);
  knock.stop(now + 0.16);

  if (teamCode) {
    playTeamSoldMusic(teamCode, isMegaBuy);
    return;
  }

  // Fallback confirm chord
  const notes = isMegaBuy ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const start = now + 0.1 + idx * 0.05;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.06, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.36);
  });
}

export function playUnsoldSound(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(210, now);
  osc.frequency.linearRampToValueAtTime(140, now + 0.24);
  gain.gain.setValueAtTime(0.045, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.28);
}

export function playQuizCorrect(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [587.33, 880].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const t = now + idx * 0.07;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.07, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.24);
  });
}

export function playQuizWrong(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(240, now);
  osc.frequency.linearRampToValueAtTime(165, now + 0.18);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.22);
}

export function playBiddingWarSting(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [392, 523.25, 659.25].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const t = now + idx * 0.055;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.075, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.19);
  });
}

export function playCrowdCheer(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const duration = 1.1;
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * 0.5;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(650, ctx.currentTime);
  filter.Q.setValueAtTime(0.8, ctx.currentTime);

  const gain = ctx.createGain();
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.09, now + 0.18);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(now);
}

let ambienceNode: AudioBufferSourceNode | null = null;
let ambienceGain: GainNode | null = null;

export function setStadiumAmbience(enabled: boolean): void {
  if (!enabled) {
    if (ambienceNode) {
      try {
        ambienceNode.stop();
      } catch {
        // ignore
      }
      ambienceNode.disconnect();
      ambienceNode = null;
      ambienceGain = null;
    }
    return;
  }
  const ctx = getCtx();
  if (!ctx || ambienceNode) return;
  const bufferSize = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    data[i] = (lastOut + 0.02 * white) / 1.02;
    lastOut = data[i];
    data[i] *= 0.9;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(420, ctx.currentTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.035, ctx.currentTime);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
  ambienceNode = source;
  ambienceGain = gain;
}

export function isStadiumAmbienceOn(): boolean {
  return ambienceNode !== null && ambienceGain !== null;
}

export function playReactionPop(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(660, now);
  osc.frequency.exponentialRampToValueAtTime(990, now + 0.07);
  gain.gain.setValueAtTime(0.04, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.1);
}

export function playSoundboardSting(soundId: 'STEAL' | 'WAR_HORN' | 'BIG_MONEY' | 'OUT_OF_PURSE'): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const tone = (
    freq: number,
    endFreq: number,
    offset: number,
    dur: number,
    type: OscillatorType,
    vol: number
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + offset);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + offset + dur);
    }
    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.linearRampToValueAtTime(vol, now + offset + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.02);
  };

  if (soundId === 'STEAL') {
    // Crisp high-alert double chime
    tone(784, 1046, 0, 0.14, 'triangle', 0.12);
    tone(1046, 1318, 0.11, 0.18, 'triangle', 0.11);
    tone(1568, 1568, 0.22, 0.22, 'sine', 0.09);
  } else if (soundId === 'WAR_HORN') {
    // Low stadium brass horn blast
    tone(146.8, 146.8, 0, 0.65, 'sawtooth', 0.09);
    tone(220, 220, 0.01, 0.64, 'sawtooth', 0.07);
    tone(146.8, 140, 0.58, 0.25, 'triangle', 0.06);
  } else if (soundId === 'BIG_MONEY') {
    // Sparkling cash-register arpeggio
    tone(523.25, 523.25, 0, 0.1, 'sine', 0.11);
    tone(659.25, 659.25, 0.07, 0.1, 'sine', 0.11);
    tone(783.99, 783.99, 0.14, 0.12, 'sine', 0.11);
    tone(1046.5, 1046.5, 0.22, 0.28, 'triangle', 0.12);
  } else if (soundId === 'OUT_OF_PURSE') {
    // Playful descending sad trombone slide
    tone(311.1, 293.7, 0, 0.22, 'sawtooth', 0.075);
    tone(293.7, 277.2, 0.23, 0.22, 'sawtooth', 0.075);
    tone(277.2, 233.1, 0.46, 0.42, 'sawtooth', 0.08);
  }
}

export function playHeartbeatPulse(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const thump = (offset: number, startFreq: number, vol: number) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now + offset);
    osc.frequency.exponentialRampToValueAtTime(42, now + offset + 0.14);
    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.linearRampToValueAtTime(vol, now + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.18);
  };

  thump(0, 92, 0.13);
  thump(0.18, 78, 0.085);
}

export function playBluffSting(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(340, now + 0.09);
  osc.frequency.exponentialRampToValueAtTime(610, now + 0.19);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.08, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.26);
}

export function playLightningCrackSound(mode: 'SOLD' | 'UNSOLD'): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Filtered noise burst for electric crack / thunder
  const bufferSize = Math.floor(ctx.sampleRate * 0.48);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.14));
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = mode === 'SOLD' ? 'bandpass' : 'lowpass';
  filter.frequency.setValueAtTime(mode === 'SOLD' ? 1400 : 880, now);
  filter.frequency.exponentialRampToValueAtTime(mode === 'SOLD' ? 280 : 120, now + 0.42);
  filter.Q.value = mode === 'SOLD' ? 0.9 : 1.4;

  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(mode === 'SOLD' ? 0.16 : 0.24, now);
  nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

  noise.connect(filter);
  filter.connect(nGain);
  nGain.connect(ctx.destination);
  noise.start(now);

  // Sub-bass impact thump
  const sub = ctx.createOscillator();
  const sGain = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(mode === 'SOLD' ? 135 : 105, now);
  sub.frequency.exponentialRampToValueAtTime(32, now + 0.28);
  sGain.gain.setValueAtTime(mode === 'SOLD' ? 0.22 : 0.26, now);
  sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
  sub.connect(sGain);
  sGain.connect(ctx.destination);
  sub.start(now);
  sub.stop(now + 0.34);

  if (mode === 'UNSOLD') {
    // Crisp wood-snap crack transient
    const snap = ctx.createOscillator();
    const snapGain = ctx.createGain();
    snap.type = 'sawtooth';
    snap.frequency.setValueAtTime(620, now + 0.015);
    snap.frequency.exponentialRampToValueAtTime(95, now + 0.1);
    snapGain.gain.setValueAtTime(0.14, now + 0.015);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    snap.connect(snapGain);
    snapGain.connect(ctx.destination);
    snap.start(now + 0.015);
    snap.stop(now + 0.12);
  }
}

export function playTradeNotificationSound(kind: 'INCOMING' | 'ACCEPTED' | 'REJECTED'): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  if (kind === 'INCOMING') {
    playTone(ctx, 783.99, now, 0.11, 'triangle', 0.085);
    playTone(ctx, 1046.5, now + 0.09, 0.13, 'triangle', 0.09);
    playTone(ctx, 1318.5, now + 0.19, 0.24, 'sine', 0.085);
  } else if (kind === 'ACCEPTED') {
    playTone(ctx, 523.25, now, 0.12, 'triangle', 0.075);
    playTone(ctx, 659.25, now + 0.09, 0.12, 'triangle', 0.08);
    playTone(ctx, 783.99, now + 0.18, 0.28, 'sine', 0.085);
  } else {
    playTone(ctx, 392, now, 0.12, 'triangle', 0.065);
    playTone(ctx, 293.66, now + 0.11, 0.22, 'triangle', 0.06);
  }
}



