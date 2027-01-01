import {
  formatCompactCurrency,
  type AuctionFormat,
  type Player,
  type TeamSlotState,
} from '../shared/types.ts';
import { evaluateTeamSquad } from './squadEvaluator.ts';

export type LiveAlertTone = 'crimson' | 'gold' | 'accent' | 'muted';

export interface LiveSquadAlert {
  id: string;
  text: string;
  shortText: string;
  tone: LiveAlertTone;
}

export interface LiveSquadStatus {
  wkCount: number;
  batCount: number;
  arCount: number;
  bowlCount: number;
  osLeft: number;
  paceScore: number;
  spinScore: number;
  battingScore: number;
  bowlingScore: number;
  alerts: LiveSquadAlert[];
}

function isPaceBowler(p: Player | undefined): boolean {
  if (!p || !p.bowlingStyle || p.bowlingStyle === 'None') return false;
  const s = p.bowlingStyle.toLowerCase();
  return s.includes('fast') || s.includes('medium') || s.includes('seam') || s.includes('pace');
}

function isSpinBowler(p: Player | undefined): boolean {
  if (!p || !p.bowlingStyle || p.bowlingStyle === 'None') return false;
  const s = p.bowlingStyle.toLowerCase();
  return (
    s.includes('spin') ||
    s.includes('off-break') ||
    s.includes('leg-break') ||
    s.includes('orthodox') ||
    s.includes('chinaman') ||
    s.includes('wrist')
  );
}

export function computeLiveSquadStatus(
  team: TeamSlotState,
  currentPlayer: Player | null,
  playerLookup: Map<string, Player>,
  format: AuctionFormat,
  enforceMin18?: boolean
): LiveSquadStatus {
  const ev = evaluateTeamSquad(team, enforceMin18);
  const { WK: wkCount, BAT: batCount, AR: arCount, BOWL: bowlCount, overseas: osCount } = ev.counts;
  const osLeft = Math.max(0, team.maxOverseas - osCount);
  const slotsToMin = Math.max(0, team.minSquad - team.players.length);

  // Measure pace & spin unit ratings (target 3 pace options, 2 spin options for balanced 20 overs)
  const paceRatings: number[] = [];
  const spinRatings: number[] = [];

  for (const bp of team.players) {
    if (bp.role !== 'BOWL' && bp.role !== 'AR') continue;
    const full = playerLookup.get(bp.playerId);
    const weight = bp.role === 'BOWL' ? 1 : 0.85;
    const val = Math.round(bp.rating * weight);
    if (isPaceBowler(full)) {
      paceRatings.push(val);
    } else if (isSpinBowler(full)) {
      spinRatings.push(val);
    } else {
      paceRatings.push(val);
    }
  }

  paceRatings.sort((a, b) => b - a);
  spinRatings.sort((a, b) => b - a);

  const topPace = paceRatings.slice(0, 3);
  const paceScore =
    topPace.length === 0
      ? 0
      : Math.min(
          99,
          Math.round((topPace.reduce((s, v) => s + v, 0) / topPace.length) * Math.min(1, topPace.length / 3))
        );

  const topSpin = spinRatings.slice(0, 2);
  const spinScore =
    topSpin.length === 0
      ? 0
      : Math.min(
          99,
          Math.round((topSpin.reduce((s, v) => s + v, 0) / topSpin.length) * Math.min(1, topSpin.length / 2))
        );

  const alerts: LiveSquadAlert[] = [];

  // Positive current-lot synergy check
  if (currentPlayer) {
    if (currentPlayer.overseas && osLeft === 0) {
      alerts.push({
        id: 'os-cap-hit',
        text: `Overseas cap full (0/${team.maxOverseas} left)`,
        shortText: `OS Full (0/${team.maxOverseas})`,
        tone: 'crimson',
      });
    } else if (currentPlayer.role === 'WK' && wkCount === 0) {
      alerts.push({
        id: 'fit-wk',
        text: `Fills missing WK spot`,
        shortText: `Fills WK gap`,
        tone: 'accent',
      });
    } else if (
      (currentPlayer.role === 'BOWL' || currentPlayer.role === 'AR') &&
      isPaceBowler(currentPlayer) &&
      paceScore < 72
    ) {
      alerts.push({
        id: 'fit-pace',
        text: `Boosts Pace (${paceScore}/100)`,
        shortText: `Boosts Pace`,
        tone: 'accent',
      });
    } else if (
      (currentPlayer.role === 'BOWL' || currentPlayer.role === 'AR') &&
      isSpinBowler(currentPlayer) &&
      spinScore < 68
    ) {
      alerts.push({
        id: 'fit-spin',
        text: `Boosts Spin (${spinScore}/100)`,
        shortText: `Boosts Spin`,
        tone: 'accent',
      });
    }
  }

  // Overseas slot warning
  if (osLeft === 1) {
    alerts.push({
      id: 'os-1-left',
      text: 'Only 1 Overseas slot left',
      shortText: 'Only 1 OS left',
      tone: 'gold',
    });
  } else if (osLeft === 0 && !(currentPlayer?.overseas)) {
    alerts.push({
      id: 'os-0-left',
      text: '0 Overseas slots left',
      shortText: '0 OS left',
      tone: 'muted',
    });
  }

  // Wicketkeeper warning
  if (wkCount === 0) {
    const urgent = slotsToMin <= 4 && team.players.length >= 4;
    alerts.push({
      id: 'need-wk',
      text: urgent ? 'Need 1 more WK urgently' : 'Need 1 more WK',
      shortText: 'Need 1 WK',
      tone: urgent ? 'crimson' : 'gold',
    });
  }

  // Purse squeeze warning
  const minSlotReserve = format === 'WPL' ? 10 : 30;
  if (slotsToMin > 0 && team.players.length >= 3) {
    const avgPerSlot = Math.floor(team.purseLakhs / slotsToMin);
    if (avgPerSlot <= minSlotReserve * 2.5) {
      alerts.push({
        id: 'purse-squeeze',
        text: `Tight purse · ${formatCompactCurrency(avgPerSlot)}/slot for ${slotsToMin} left`,
        shortText: `Tight ₹ · ${slotsToMin} slots left`,
        tone: 'crimson',
      });
    }
  }

  // Pace bowling weakness
  if (team.players.length >= 3 && paceScore < 75) {
    alerts.push({
      id: 'pace-weak',
      text: `Pace bowling weak — ${paceScore}/100`,
      shortText: `Pace weak (${paceScore})`,
      tone: paceScore < 50 ? 'crimson' : 'gold',
    });
  }

  // Spin bowling weakness
  if (team.players.length >= 5 && spinScore < 65) {
    alerts.push({
      id: 'spin-weak',
      text: `Spin unit thin — ${spinScore}/100`,
      shortText: `Spin thin (${spinScore})`,
      tone: 'gold',
    });
  }

  // Specialist Batter / All-Rounder depth
  if (team.players.length >= 4 && batCount < 3) {
    const needBat = 3 - batCount;
    alerts.push({
      id: 'need-bat',
      text: `Need ${needBat} more BAT`,
      shortText: `Need ${needBat} BAT`,
      tone: 'gold',
    });
  }

  if (team.players.length >= 5 && arCount < 2) {
    const needAr = 2 - arCount;
    alerts.push({
      id: 'need-ar',
      text: `Need ${needAr} more AR`,
      shortText: `Need ${needAr} AR`,
      tone: 'muted',
    });
  }

  // Healthy summary when no red/amber issues
  if (alerts.length === 0 && team.players.length >= 4) {
    alerts.push({
      id: 'balanced',
      text: `Balanced XI · ${ev.battingRating} BAT · ${ev.bowlingRating} BOWL`,
      shortText: `Balanced · ${ev.battingRating}/${ev.bowlingRating}`,
      tone: 'accent',
    });
  }

  // Deduplicate and return top 3 alerts prioritized (crimson -> gold -> accent -> muted)
  const priority: Record<LiveAlertTone, number> = {
    crimson: 0,
    gold: 1,
    accent: 2,
    muted: 3,
  };
  const deduped = alerts.filter(
    (item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx
  );
  deduped.sort((a, b) => priority[a.tone] - priority[b.tone]);

  return {
    wkCount,
    batCount,
    arCount,
    bowlCount,
    osLeft,
    paceScore,
    spinScore,
    battingScore: ev.battingRating,
    bowlingScore: ev.bowlingRating,
    alerts: deduped.slice(0, 3),
  };
}
