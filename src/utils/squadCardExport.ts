import { FRANCHISE_MAP } from '../data/teams.ts';
import {
  ROLE_LABELS,
  formatLakhsToCrores,
  type BoughtPlayer,
  type ManualLineupConfig,
  type PlayerRole,
  type TeamSlotState,
} from '../shared/types.ts';
import { evaluateTeamSquad } from './squadEvaluator.ts';

const LOGO_MODULES = import.meta.glob('../assets/logos/*.png', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

function resolveLogoUrl(teamCode: string): string {
  const target = `/${teamCode.toLowerCase()}.png`;
  for (const [path, url] of Object.entries(LOGO_MODULES)) {
    if (path.toLowerCase().endsWith(target)) return url;
  }
  return `/src/assets/logos/${teamCode.toLowerCase()}.png`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(245, 197, 91, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function stripEmoji(text: string): string {
  return text
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 6
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  family: string,
  weight: string,
  startSize: number,
  minSize: number,
  maxWidth: number
): number {
  let size = startSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 2;
  }
  return minSize;
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: {
    bg: string;
    border?: string;
    color: string;
    font?: string;
    padX?: number;
    height?: number;
    radius?: number;
  }
): number {
  const font = opts.font ?? '700 14px "Inter", "Segoe UI", sans-serif';
  const padX = opts.padX ?? 12;
  const height = opts.height ?? 28;
  const radius = opts.radius ?? height / 2;
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const w = tw + padX * 2;
  drawRoundRect(ctx, x, y, w, height, radius);
  ctx.fillStyle = opts.bg;
  ctx.fill();
  if (opts.border) {
    ctx.strokeStyle = opts.border;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.fillStyle = opts.color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX, y + height / 2 + 0.5);
  ctx.textBaseline = 'alphabetic';
  return w;
}

const ROLE_STYLES: Record<PlayerRole, { bg: string; border: string; text: string }> = {
  BAT: { bg: 'rgba(16, 185, 129, 0.16)', border: 'rgba(52, 211, 153, 0.45)', text: '#6EE7B7' },
  WK: { bg: 'rgba(56, 189, 248, 0.16)', border: 'rgba(56, 189, 248, 0.45)', text: '#7DD3FC' },
  AR: { bg: 'rgba(245, 197, 91, 0.16)', border: 'rgba(245, 197, 91, 0.45)', text: '#FCD34D' },
  BOWL: { bg: 'rgba(244, 63, 94, 0.16)', border: 'rgba(251, 113, 133, 0.45)', text: '#FDA4AF' },
};

function getGradePalette(grade: string): {
  stroke: string;
  bgTop: string;
  bgBot: string;
  text: string;
  glow: string;
} {
  if (grade === 'S') {
    return {
      stroke: 'rgba(34, 211, 238, 0.95)',
      bgTop: 'rgba(0, 240, 255, 0.28)',
      bgBot: 'rgba(14, 116, 144, 0.42)',
      text: '#67E8F9',
      glow: 'rgba(0, 240, 255, 0.42)',
    };
  }
  if (grade === 'A+' || grade === 'A') {
    return {
      stroke: 'rgba(245, 197, 91, 0.85)',
      bgTop: 'rgba(245, 197, 91, 0.24)',
      bgBot: 'rgba(120, 82, 12, 0.28)',
      text: '#FCD34D',
      glow: 'rgba(245, 197, 91, 0.35)',
    };
  }
  if (grade === 'B+' || grade === 'B') {
    return {
      stroke: 'rgba(34, 211, 238, 0.8)',
      bgTop: 'rgba(6, 182, 212, 0.22)',
      bgBot: 'rgba(8, 51, 68, 0.35)',
      text: '#67E8F9',
      glow: 'rgba(34, 211, 238, 0.28)',
    };
  }
  if (grade === 'C+' || grade === 'C') {
    return {
      stroke: 'rgba(251, 191, 36, 0.75)',
      bgTop: 'rgba(245, 158, 11, 0.2)',
      bgBot: 'rgba(69, 26, 3, 0.32)',
      text: '#FBBF24',
      glow: 'rgba(245, 158, 11, 0.24)',
    };
  }
  if (grade === 'DQ') {
    return {
      stroke: 'rgba(248, 113, 113, 0.9)',
      bgTop: 'rgba(220, 38, 38, 0.28)',
      bgBot: 'rgba(69, 10, 10, 0.45)',
      text: '#FCA5A5',
      glow: 'rgba(239, 68, 68, 0.32)',
    };
  }
  return {
    stroke: 'rgba(251, 113, 133, 0.78)',
    bgTop: 'rgba(244, 63, 94, 0.22)',
    bgBot: 'rgba(76, 5, 25, 0.38)',
    text: '#FDA4AF',
    glow: 'rgba(244, 63, 94, 0.26)',
  };
}

export function buildSquadTextSummary(
  team: TeamSlotState,
  rank: number,
  totalTeams: number,
  lineup?: ManualLineupConfig,
  enforceMin18?: boolean
): string {
  const f = FRANCHISE_MAP[team.teamCode];
  const ev = evaluateTeamSquad(team, enforceMin18);
  const playersMap = new Map(team.players.map((p) => [p.playerId, p]));
  const xi: BoughtPlayer[] =
    lineup && lineup.starterIds.length > 0
      ? lineup.starterIds
          .map((id) => playersMap.get(id))
          .filter((p): p is BoughtPlayer => Boolean(p))
      : ev.playingXI;

  const statusLine = ev.disqualified
    ? `Status: DISQUALIFIED (${team.players.length}/${ev.minRequiredPlayers} min) · Purse Left ${formatLakhsToCrores(team.purseLakhs)}`
    : `Rank #${rank}/${totalTeams} · Grade ${ev.grade} (Score ${ev.overallScore}/100) · ${ev.gradeTierLabel}`;

  const lines = [
    `${f.name} (${team.teamCode}) — ${ev.personaTitle}`,
    statusLine,
    `Purse Left: ${formatLakhsToCrores(team.purseLakhs)}${
      ev.bestValueBuy
        ? ` · Best Value: ${ev.bestValueBuy.name} (${formatLakhsToCrores(ev.bestValueBuy.priceLakhs)})`
        : ''
    }`,
    `Projection: ${ev.projectedFinish} · Title Odds ${ev.titleOdds} · Win Rate ${ev.winProbability}%`,
    '',
    `Playing XI (${xi.length}/11):`,
    ...xi.map((p, idx) => {
      const tags = [
        lineup?.captainId === p.playerId ? 'C' : '',
        lineup?.viceCaptainId === p.playerId ? 'VC' : '',
        p.overseas ? 'OS' : '',
      ].filter(Boolean);
      return `${idx + 1}. ${p.name}${tags.length ? ` (${tags.join(', ')})` : ''} · ${p.role} · ★${p.rating} · ${formatLakhsToCrores(p.priceLakhs)}`;
    }),
  ];
  if (lineup?.impactPlayerId && playersMap.has(lineup.impactPlayerId)) {
    const imp = playersMap.get(lineup.impactPlayerId)!;
    lines.push(`Impact Player: ${imp.name} (${imp.role})`);
  }
  lines.push('', 'Generated with BidCamp · Created by Subba Kishan Addagalla');
  return lines.join('\n');
}

export function downloadSquadCardPng(
  team: TeamSlotState,
  rank: number,
  totalTeams: number,
  roomName: string,
  lineup?: ManualLineupConfig,
  enforceMin18?: boolean
): void {
  const f = FRANCHISE_MAP[team.teamCode];
  const ev = evaluateTeamSquad(team, enforceMin18);
  const playersMap = new Map(team.players.map((p) => [p.playerId, p]));
  const xi: BoughtPlayer[] =
    lineup && lineup.starterIds.length > 0
      ? lineup.starterIds
          .map((id) => playersMap.get(id))
          .filter((p): p is BoughtPlayer => Boolean(p))
      : ev.playingXI;

  const displayXi = xi.slice(0, 11);
  const impactPlayer =
    lineup?.impactPlayerId && playersMap.has(lineup.impactPlayerId)
      ? playersMap.get(lineup.impactPlayerId)!
      : null;

  const shownVacant = displayXi.length < 11 ? ev.vacantSlots.slice(0, 3) : [];
  const hiddenVacantCount =
    displayXi.length < 11 ? Math.max(0, ev.vacantSlots.length - shownVacant.length) : 0;
  const highlights = ev.tacticalHighlights.slice(0, 4);
  const unspentPct = Math.round((team.purseLakhs / Math.max(1, team.initialPurseLakhs)) * 100);
  const spentPct = Math.min(100, Math.max(0, 100 - unspentPct));
  const gradePal = getGradePalette(ev.grade);

  const renderCard = (logoImg: HTMLImageElement | null) => {
    const W = 1080;
    const X = 76;
    const CW = W - X * 2; // 928
    const DISPLAY_FONT = '"Barlow Condensed", "Impact", "Arial Narrow", "Segoe UI", sans-serif';
    const BODY_FONT = '"Inter", "Segoe UI", system-ui, sans-serif';
    const MONO_FONT = '"JetBrains Mono", "SFMono-Regular", Consolas, monospace';

    // Scratch canvas for dynamic text height measurement
    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');
    if (!mCtx) return;

    mCtx.font = `400 20px ${BODY_FONT}`;
    const verdictLines = wrapLines(mCtx, ev.scoutVerdict, CW - 64, 5);

    const highlightRows = Math.ceil(highlights.length / 2);
    const benchPlayers = ev.bench.slice(0, 6);

    // Precompute exact canvas height so there is zero empty dead space
    const verdictBoxH = 62 + verdictLines.length * 29 + 54;
    const xiRowsH =
      displayXi.length === 0 ? 78 : displayXi.length * 64 + (shownVacant.length > 0 ? 6 : 0);
    const vacantH =
      shownVacant.length * 52 + (hiddenVacantCount > 0 ? 44 : 0);
    const impactH = impactPlayer ? 76 : 0;
    const benchH = benchPlayers.length > 0 ? 74 : 0;
    const highlightsH = highlights.length > 0 ? 44 + highlightRows * 130 : 0;

    const H =
      46 + // top pad
      52 + // masthead
      22 +
      196 + // hero header
      24 +
      168 + // persona + season projection strip
      22 +
      verdictBoxH +
      24 +
      154 + // 4-pillar metrics grid
      28 +
      44 + // Playing XI heading
      xiRowsH +
      vacantH +
      impactH +
      benchH +
      (highlightsH > 0 ? 28 + highlightsH : 0) +
      24 +
      76 + // footer
      40; // bottom pad

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // ======== 1. ATMOSPHERIC STADIUM BACKGROUND ========
    const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
    baseGrad.addColorStop(0, '#090F1D');
    baseGrad.addColorStop(0.45, '#070C17');
    baseGrad.addColorStop(1, '#04070F');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, W, H);

    // Top-left franchise floodlight glow
    const glowLeft = ctx.createRadialGradient(210, 185, 20, 210, 185, 620);
    glowLeft.addColorStop(0, hexToRgba(f.primaryColor, 0.34));
    glowLeft.addColorStop(0.45, hexToRgba(f.primaryColor, 0.08));
    glowLeft.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowLeft;
    ctx.fillRect(0, 0, W, 780);

    // Top-right honor grade spotlight glow
    const glowRight = ctx.createRadialGradient(W - 180, 200, 15, W - 180, 200, 460);
    glowRight.addColorStop(0, gradePal.glow);
    glowRight.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowRight;
    ctx.fillRect(0, 0, W, 620);

    // Subtle diagonal broadcast stripes
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.022)';
    ctx.lineWidth = 28;
    for (let sx = -H; sx < W + H; sx += 96) {
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + H * 0.45, H);
      ctx.stroke();
    }
    ctx.restore();

    // Top metallic ribbon
    const ribbonGrad = ctx.createLinearGradient(0, 0, W, 0);
    ribbonGrad.addColorStop(0, f.primaryColor);
    ribbonGrad.addColorStop(0.5, '#F5C55B');
    ribbonGrad.addColorStop(1, f.primaryColor);
    ctx.fillStyle = ribbonGrad;
    ctx.fillRect(0, 0, W, 10);

    // Crisp outer frame
    drawRoundRect(ctx, 32, 32, W - 64, H - 64, 24);
    ctx.strokeStyle = 'rgba(255,255,255,0.11)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Corner broadcast brackets
    const drawCorner = (cx: number, cy: number, dx: number, dy: number, col: string) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * 28);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * 28, cy);
      ctx.stroke();
    };
    drawCorner(32, 32, 1, 1, '#F5C55B');
    drawCorner(W - 32, 32, -1, 1, f.primaryColor);
    drawCorner(32, H - 32, 1, -1, f.primaryColor);
    drawCorner(W - 32, H - 32, -1, -1, '#F5C55B');

    let y = 60;

    // ======== 2. MASTHEAD ========
    drawPill(ctx, 'BIDCAMP', X, y, {
      bg: 'rgba(245, 197, 91, 0.16)',
      border: 'rgba(245, 197, 91, 0.5)',
      color: '#FCD34D',
      font: `800 16px ${MONO_FONT}`,
      padX: 14,
      height: 32,
      radius: 8,
    });

    ctx.fillStyle = '#CBD5E1';
    ctx.font = `600 18px ${BODY_FONT}`;
    ctx.fillText(`·   ${roomName.toUpperCase().slice(0, 34)}`, X + 118, y + 22);

    const statusTag = ev.disqualified ? 'DISQUALIFIED' : 'OFFICIAL DRAFT CARD';
    ctx.font = `700 14px ${MONO_FONT}`;
    const stW = ctx.measureText(statusTag).width + 26;
    drawPill(ctx, statusTag, X + CW - stW, y + 2, {
      bg: ev.disqualified ? 'rgba(239, 68, 68, 0.2)' : 'rgba(255,255,255,0.06)',
      border: ev.disqualified ? 'rgba(248, 113, 113, 0.6)' : 'rgba(255,255,255,0.16)',
      color: ev.disqualified ? '#FCA5A5' : '#94A3B8',
      font: `700 13px ${MONO_FONT}`,
      padX: 13,
      height: 28,
    });

    y += 58;

    // ======== 3. FRANCHISE HERO CARD ========
    drawRoundRect(ctx, X, y, CW, 192, 22);
    const heroGrad = ctx.createLinearGradient(X, y, X + CW, y + 192);
    heroGrad.addColorStop(0, hexToRgba(f.primaryColor, 0.34));
    heroGrad.addColorStop(0.55, 'rgba(13, 20, 36, 0.88)');
    heroGrad.addColorStop(1, 'rgba(7, 11, 20, 0.96)');
    ctx.fillStyle = heroGrad;
    ctx.fill();
    ctx.strokeStyle = hexToRgba(f.primaryColor, 0.42);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Rounded Crest Badge
    const crestSize = 132;
    const crestX = X + 28;
    const crestY = y + 30;
    ctx.save();
    ctx.shadowColor = hexToRgba(f.primaryColor, 0.55);
    ctx.shadowBlur = 22;
    drawRoundRect(ctx, crestX, crestY, crestSize, crestSize, 24);
    ctx.fillStyle = logoImg ? '#FFFFFF' : f.primaryColor;
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundRect(ctx, crestX, crestY, crestSize, crestSize, 24);
    ctx.clip();
    if (logoImg) {
      const pad = 12;
      const box = crestSize - pad * 2;
      const scale = Math.min(box / logoImg.naturalWidth, box / logoImg.naturalHeight);
      const dw = logoImg.naturalWidth * scale;
      const dh = logoImg.naturalHeight * scale;
      ctx.drawImage(
        logoImg,
        crestX + (crestSize - dw) / 2,
        crestY + (crestSize - dh) / 2,
        dw,
        dh
      );
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 46px ${DISPLAY_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(team.teamCode, crestX + crestSize / 2, crestY + crestSize / 2 + 16);
      ctx.textAlign = 'left';
    }
    ctx.restore();

    drawRoundRect(ctx, crestX, crestY, crestSize, crestSize, 24);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Franchise Title & Meta
    const infoX = crestX + crestSize + 28;
    const infoMaxW = CW - (infoX - X) - 188;
    const nameFontSize = fitFontSize(ctx, f.name, DISPLAY_FONT, '800', 54, 34, infoMaxW);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = `800 ${nameFontSize}px ${DISPLAY_FONT}`;
    ctx.fillText(f.name, infoX, y + 74);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = `500 20px ${BODY_FONT}`;
    const mgrText = ev.disqualified
      ? `Manager: ${team.managerName}  ·  Min ${ev.minRequiredPlayers} Required (${team.players.length} Signed)`
      : `Manager: ${team.managerName}  ·  Best XI (${displayXi.length}/11)`;
    ctx.fillText(mgrText, infoX, y + 108);

    // Style & Rank pills
    let pillX = infoX;
    const styleW = drawPill(ctx, ev.styleProfile.toUpperCase(), pillX, y + 128, {
      bg: 'rgba(0,0,0,0.45)',
      border: 'rgba(255,255,255,0.16)',
      color: '#E2E8F0',
      font: `700 13px ${BODY_FONT}`,
      padX: 14,
      height: 30,
    });
    pillX += styleW + 10;
    drawPill(ctx, `RANK #${rank} OF ${totalTeams}`, pillX, y + 128, {
      bg: hexToRgba('#F5C55B', 0.14),
      border: hexToRgba('#F5C55B', 0.45),
      color: '#FCD34D',
      font: `700 13px ${MONO_FONT}`,
      padX: 14,
      height: 30,
    });

    // Giant Franchise Honor Grade Seal
    const sealW = 148;
    const sealH = 128;
    const sealX = X + CW - sealW - 26;
    const sealY = y + 20;
    ctx.save();
    ctx.shadowColor = gradePal.glow;
    ctx.shadowBlur = 24;
    drawRoundRect(ctx, sealX, sealY, sealW, sealH, 20);
    const sealGrad = ctx.createLinearGradient(sealX, sealY, sealX, sealY + sealH);
    sealGrad.addColorStop(0, gradePal.bgTop);
    sealGrad.addColorStop(1, gradePal.bgBot);
    ctx.fillStyle = sealGrad;
    ctx.fill();
    ctx.restore();

    drawRoundRect(ctx, sealX, sealY, sealW, sealH, 20);
    ctx.strokeStyle = gradePal.stroke;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = gradePal.text;
    ctx.font = `900 ${ev.grade.length > 2 ? 52 : 66}px ${DISPLAY_FONT}`;
    ctx.fillText(ev.grade, sealX + sealW / 2, sealY + 72);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = `700 15px ${MONO_FONT}`;
    ctx.fillText(`SCORE ${ev.overallScore}`, sealX + sealW / 2, sealY + 105);

    ctx.fillStyle = '#94A3B8';
    ctx.font = `700 12px ${BODY_FONT}`;
    ctx.fillText(ev.gradeTierLabel, sealX + sealW / 2, sealY + sealH + 22);
    ctx.textAlign = 'left';

    y += 192 + 24;

    // ======== 4. PERSONA & SEASON PROJECTION WIRE ========
    drawRoundRect(ctx, X, y, CW, 168, 20);
    ctx.fillStyle = 'rgba(11, 17, 32, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Persona headline bar
    const personaSize = fitFontSize(ctx, ev.personaTitle, DISPLAY_FONT, '800', 30, 20, CW - 220);
    ctx.fillStyle = '#38BDF8';
    ctx.font = `800 ${personaSize}px ${DISPLAY_FONT}`;
    ctx.fillText(ev.personaTitle, X + 26, y + 40);

    drawPill(ctx, 'SEASON PROJECTION', X + CW - 190, y + 16, {
      bg: 'rgba(255,255,255,0.06)',
      border: 'rgba(255,255,255,0.12)',
      color: '#94A3B8',
      font: `700 11px ${MONO_FONT}`,
      padX: 12,
      height: 26,
    });

    // Subtle divider
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(X + 24, y + 56);
    ctx.lineTo(X + CW - 24, y + 56);
    ctx.stroke();

    // 3 projection boxes
    const finishParts = ev.projectedFinish.includes('(')
      ? [
          ev.projectedFinish.slice(0, ev.projectedFinish.indexOf('(')).trim(),
          ev.projectedFinish.slice(ev.projectedFinish.indexOf('(')).trim(),
        ]
      : [ev.projectedFinish, 'Simulated table finish'];
    const oddsParts = ev.titleOdds.includes('(')
      ? [
          ev.titleOdds.slice(0, ev.titleOdds.indexOf('(')).trim(),
          ev.titleOdds.slice(ev.titleOdds.indexOf('(')).trim(),
        ]
      : [ev.titleOdds, 'Pre-season futures'];

    const projBoxes = [
      { label: 'PROJECTED FINISH', value: finishParts[0], sub: finishParts[1], color: '#F8FAFC' },
      { label: 'TITLE ODDS', value: oddsParts[0], sub: oddsParts[1], color: '#FCD34D' },
      {
        label: 'WIN PROBABILITY',
        value: `${ev.winProbability}%`,
        sub: 'Matchday win model',
        color: '#38BDF8',
        bar: ev.winProbability,
      },
    ];
    const pGap = 16;
    const pW = (CW - 48 - pGap * 2) / 3;
    projBoxes.forEach((b, idx) => {
      const bx = X + 24 + idx * (pW + pGap);
      const by = y + 70;
      drawRoundRect(ctx, bx, by, pW, 82, 14);
      ctx.fillStyle = 'rgba(5, 8, 17, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.stroke();

      ctx.fillStyle = '#94A3B8';
      ctx.font = `700 11px ${MONO_FONT}`;
      ctx.fillText(b.label, bx + 16, by + 23);

      const vSize = fitFontSize(ctx, b.value, DISPLAY_FONT, '800', 30, 20, pW - 32);
      ctx.fillStyle = b.color;
      ctx.font = `800 ${vSize}px ${DISPLAY_FONT}`;
      ctx.fillText(b.value, bx + 16, by + 54);

      if (typeof b.bar === 'number') {
        const barX = bx + 16;
        const barY = by + 64;
        const barW = pW - 32;
        drawRoundRect(ctx, barX, barY, barW, 6, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.fill();
        drawRoundRect(ctx, barX, barY, Math.max(8, (barW * Math.min(100, b.bar)) / 100), 6, 3);
        ctx.fillStyle = '#38BDF8';
        ctx.fill();
      } else {
        ctx.fillStyle = '#64748B';
        ctx.font = `500 12px ${BODY_FONT}`;
        ctx.fillText(b.sub, bx + 16, by + 72);
      }
    });

    y += 168 + 22;

    // ======== 5. AUCTIONEER'S SCOUT VERDICT ========
    drawRoundRect(ctx, X, y, CW, verdictBoxH, 20);
    const vGrad = ctx.createLinearGradient(X, y, X + CW, y + verdictBoxH);
    vGrad.addColorStop(0, 'rgba(14, 165, 233, 0.14)');
    vGrad.addColorStop(1, 'rgba(11, 17, 32, 0.88)');
    ctx.fillStyle = vGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Left accent bar
    drawRoundRect(ctx, X, y, 6, verdictBoxH, 4);
    ctx.fillStyle = '#38BDF8';
    ctx.fill();

    ctx.fillStyle = '#7DD3FC';
    ctx.font = `800 13px ${MONO_FONT}`;
    ctx.fillText("AUCTIONEER'S SCOUT VERDICT", X + 28, y + 32);
    ctx.fillStyle = '#64748B';
    ctx.font = `600 12px ${MONO_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('LIVE APPRAISAL', X + CW - 26, y + 32);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#E2E8F0';
    ctx.font = `400 20px ${BODY_FONT}`;
    verdictLines.forEach((line, i) => {
      ctx.fillText(line, X + 28, y + 66 + i * 29);
    });

    // Anchor & War Chest pills
    const footY = y + verdictBoxH - 46;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(X + 28, footY - 12);
    ctx.lineTo(X + CW - 26, footY - 12);
    ctx.stroke();

    let vPillX = X + 28;
    if (ev.topBuy) {
      const anchorText = `ANCHOR: ${ev.topBuy.name.toUpperCase()} (${formatLakhsToCrores(ev.topBuy.priceLakhs)})`;
      const aw = drawPill(ctx, anchorText, vPillX, footY, {
        bg: 'rgba(0,0,0,0.45)',
        border: 'rgba(245, 197, 91, 0.35)',
        color: '#FCD34D',
        font: `700 13px ${MONO_FONT}`,
        padX: 14,
        height: 30,
        radius: 8,
      });
      vPillX += aw + 12;
    }
    drawPill(
      ctx,
      `WAR CHEST: ${formatLakhsToCrores(team.purseLakhs)} (${unspentPct}% UNSPENT)`,
      vPillX,
      footY,
      {
        bg: 'rgba(0,0,0,0.45)',
        border: 'rgba(52, 211, 153, 0.35)',
        color: '#6EE7B7',
        font: `700 13px ${MONO_FONT}`,
        padX: 14,
        height: 30,
        radius: 8,
      }
    );

    y += verdictBoxH + 24;

    // ======== 6. FOUR PERFORMANCE PILLARS ========
    ctx.fillStyle = '#94A3B8';
    ctx.font = `700 13px ${MONO_FONT}`;
    ctx.fillText('CORE SQUAD METRICS', X, y + 12);
    ctx.textAlign = 'right';
    ctx.fillText('SCALE / 100', X + CW, y + 12);
    ctx.textAlign = 'left';

    const pillars = [
      {
        label: 'BATTING',
        value: `${ev.battingRating}`,
        suffix: '/99',
        status: ev.battingRating >= 70 ? 'LETHAL' : ev.battingRating >= 40 ? 'MODERATE' : 'CRITICAL',
        statusColor: ev.battingRating >= 70 ? '#34D399' : ev.battingRating >= 40 ? '#FBBF24' : '#FB7185',
        barColor: '#22D3EE',
        pct: ev.battingRating,
      },
      {
        label: 'BOWLING',
        value: `${ev.bowlingRating}`,
        suffix: '/99',
        status: ev.bowlingRating >= 70 ? 'LOCKDOWN' : ev.bowlingRating >= 40 ? 'STEADY' : 'ABSENT',
        statusColor: ev.bowlingRating >= 70 ? '#34D399' : ev.bowlingRating >= 40 ? '#FBBF24' : '#FB7185',
        barColor: '#60A5FA',
        pct: ev.bowlingRating,
      },
      {
        label: 'BALANCE',
        value: `${ev.balanceScore}`,
        suffix: '/100',
        status: ev.balanceScore >= 75 ? 'SYMMETRIC' : ev.balanceScore >= 50 ? 'FLEXIBLE' : 'UNSTABLE',
        statusColor: ev.balanceScore >= 75 ? '#34D399' : ev.balanceScore >= 50 ? '#FBBF24' : '#FB7185',
        barColor: '#F5C55B',
        pct: ev.balanceScore,
      },
      {
        label: 'PURSE USED',
        value: formatLakhsToCrores(ev.spentLakhs),
        suffix: '',
        status: `${spentPct}% SPENT`,
        statusColor: '#34D399',
        barColor: '#10B981',
        pct: spentPct,
      },
    ];

    const mGap = 14;
    const mW = (CW - mGap * 3) / 4;
    pillars.forEach((p, idx) => {
      const mx = X + idx * (mW + mGap);
      const my = y + 26;
      drawRoundRect(ctx, mx, my, mW, 124, 16);
      ctx.fillStyle = 'rgba(11, 17, 32, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#94A3B8';
      ctx.font = `700 12px ${MONO_FONT}`;
      ctx.fillText(p.label, mx + 16, my + 28);

      ctx.textAlign = 'right';
      ctx.fillStyle = p.statusColor;
      ctx.font = `800 10px ${MONO_FONT}`;
      ctx.fillText(p.status, mx + mW - 16, my + 28);
      ctx.textAlign = 'left';

      const numSize = p.value.length > 5 ? 28 : 42;
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `800 ${numSize}px ${DISPLAY_FONT}`;
      ctx.fillText(p.value, mx + 16, my + 78);
      if (p.suffix) {
        const vw = ctx.measureText(p.value).width;
        ctx.fillStyle = '#64748B';
        ctx.font = `600 16px ${MONO_FONT}`;
        ctx.fillText(p.suffix, mx + 20 + vw, my + 78);
      }

      const barX = mx + 16;
      const barY = my + 98;
      const barW = mW - 32;
      drawRoundRect(ctx, barX, barY, barW, 8, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();
      drawRoundRect(ctx, barX, barY, Math.max(8, (barW * Math.min(100, Math.max(0, p.pct))) / 100), 8, 4);
      ctx.fillStyle = p.barColor;
      ctx.fill();
    });

    y += 154 + 28;

    // ======== 7. OPTIMAL PLAYING XI ========
    ctx.fillStyle = '#F8FAFC';
    ctx.font = `800 26px ${DISPLAY_FONT}`;
    ctx.fillText('OPTIMAL PLAYING XI', X, y + 24);
    const titleW = ctx.measureText('OPTIMAL PLAYING XI').width;
    drawPill(ctx, `${displayXi.length} / 11 SLOTS FILLED`, X + titleW + 14, y + 2, {
      bg: 'rgba(56, 189, 248, 0.14)',
      border: 'rgba(56, 189, 248, 0.35)',
      color: '#7DD3FC',
      font: `700 12px ${MONO_FONT}`,
      padX: 12,
      height: 26,
      radius: 7,
    });

    ctx.textAlign = 'right';
    ctx.fillStyle = '#94A3B8';
    ctx.font = `600 14px ${MONO_FONT}`;
    ctx.fillText(`OVERSEAS  ${ev.counts.overseas} / 4`, X + CW, y + 20);
    ctx.textAlign = 'left';

    y += 44;

    if (displayXi.length === 0) {
      drawRoundRect(ctx, X, y, CW, 66, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.stroke();
      ctx.fillStyle = '#94A3B8';
      ctx.font = `500 18px ${BODY_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('No players contracted yet during this auction.', X + CW / 2, y + 40);
      ctx.textAlign = 'left';
      y += 78;
    } else {
      displayXi.forEach((p, idx) => {
        const rowY = y + idx * 64;
        const isCornerstone = Boolean(ev.topBuy && p.playerId === ev.topBuy.playerId && p.rating >= 88);
        const roleSt = ROLE_STYLES[p.role];

        drawRoundRect(ctx, X, rowY, CW, 56, 13);
        ctx.fillStyle = isCornerstone
          ? 'rgba(245, 197, 91, 0.08)'
          : idx % 2 === 0
            ? 'rgba(15, 23, 42, 0.78)'
            : 'rgba(11, 17, 32, 0.56)';
        ctx.fill();
        ctx.strokeStyle = isCornerstone ? 'rgba(245, 197, 91, 0.35)' : 'rgba(255,255,255,0.07)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Slot Number
        ctx.fillStyle = '#64748B';
        ctx.font = `700 17px ${MONO_FONT}`;
        ctx.fillText(String(idx + 1).padStart(2, '0'), X + 18, rowY + 34);

        // Monogram Jersey Avatar Circle
        const avX = X + 74;
        const avY = rowY + 28;
        ctx.beginPath();
        ctx.arc(avX, avY, 19, 0, Math.PI * 2);
        const avGrad = ctx.createLinearGradient(avX - 19, avY - 19, avX + 19, avY + 19);
        avGrad.addColorStop(0, f.primaryColor);
        avGrad.addColorStop(1, '#0B1120');
        ctx.fillStyle = avGrad;
        ctx.fill();
        ctx.strokeStyle = roleSt.border;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `800 13px ${DISPLAY_FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(getInitials(p.name), avX, avY + 5);
        ctx.textAlign = 'left';

        // Player name
        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 22px ${BODY_FONT}`;
        ctx.fillText(p.name, X + 108, rowY + 35);
        let badgeX = X + 108 + ctx.measureText(p.name).width + 12;

        if (lineup?.captainId === p.playerId) {
          badgeX +=
            drawPill(ctx, 'C', badgeX, rowY + 16, {
              bg: 'rgba(245, 197, 91, 0.22)',
              border: 'rgba(245, 197, 91, 0.65)',
              color: '#FCD34D',
              font: `800 12px ${MONO_FONT}`,
              padX: 8,
              height: 24,
              radius: 6,
            }) + 6;
        }
        if (lineup?.viceCaptainId === p.playerId) {
          badgeX +=
            drawPill(ctx, 'VC', badgeX, rowY + 16, {
              bg: 'rgba(56, 189, 248, 0.2)',
              border: 'rgba(56, 189, 248, 0.6)',
              color: '#7DD3FC',
              font: `800 12px ${MONO_FONT}`,
              padX: 8,
              height: 24,
              radius: 6,
            }) + 6;
        }
        if (p.overseas) {
          badgeX +=
            drawPill(ctx, 'OS', badgeX, rowY + 16, {
              bg: 'rgba(251, 191, 36, 0.16)',
              border: 'rgba(251, 191, 36, 0.45)',
              color: '#FCD34D',
              font: `800 11px ${MONO_FONT}`,
              padX: 7,
              height: 24,
              radius: 6,
            }) + 6;
        }
        if (isCornerstone && badgeX + 120 < X + CW - 270) {
          drawPill(ctx, 'CORNERSTONE', badgeX, rowY + 16, {
            bg: 'rgba(245, 197, 91, 0.18)',
            border: 'rgba(245, 197, 91, 0.5)',
            color: '#FDE68A',
            font: `800 10px ${MONO_FONT}`,
            padX: 9,
            height: 24,
            radius: 6,
          });
        }

        // Right metrics: Role pill, Rating, Price
        drawPill(ctx, ROLE_LABELS[p.role].toUpperCase(), X + CW - 272, rowY + 15, {
          bg: roleSt.bg,
          border: roleSt.border,
          color: roleSt.text,
          font: `800 11px ${MONO_FONT}`,
          padX: 11,
          height: 26,
          radius: 7,
        });

        ctx.fillStyle = '#CBD5E1';
        ctx.font = `700 16px ${MONO_FONT}`;
        ctx.textAlign = 'right';
        ctx.fillText(`OVR ${p.rating}`, X + CW - 122, rowY + 34);

        ctx.fillStyle = '#34D399';
        ctx.font = `800 18px ${MONO_FONT}`;
        ctx.fillText(formatLakhsToCrores(p.priceLakhs), X + CW - 18, rowY + 34);
        ctx.textAlign = 'left';
      });
      y += displayXi.length * 64 + (shownVacant.length > 0 ? 6 : 0);
    }

    // Ghost Vacancy Slots when XI is incomplete
    shownVacant.forEach((v, idx) => {
      const vy = y + idx * 52;
      ctx.save();
      drawRoundRect(ctx, X, vy, CW, 44, 12);
      ctx.fillStyle = 'rgba(255,255,255,0.02)';
      ctx.fill();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#64748B';
      ctx.font = `600 15px ${MONO_FONT}`;
      ctx.fillText(String(v.slotNumber).padStart(2, '0'), X + 18, vy + 27);

      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 16px ${BODY_FONT}`;
      ctx.fillText(`+  ${v.label}`, X + 62, vy + 27);

      drawPill(ctx, 'VACANT SPOT', X + CW - 126, vy + 10, {
        bg: 'rgba(244, 63, 94, 0.14)',
        border: 'rgba(251, 113, 133, 0.35)',
        color: '#FDA4AF',
        font: `700 10px ${MONO_FONT}`,
        padX: 11,
        height: 24,
        radius: 6,
      });
    });
    y += shownVacant.length * 52;

    if (hiddenVacantCount > 0) {
      drawRoundRect(ctx, X, y, CW, 36, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 14px ${BODY_FONT}`;
      ctx.fillText(
        `+ ${hiddenVacantCount} more starting position${hiddenVacantCount === 1 ? '' : 's'} needed to complete Playing XI`,
        X + CW / 2,
        y + 23
      );
      ctx.textAlign = 'left';
      y += 44;
    }

    // Impact Player Banner
    if (impactPlayer) {
      y += 8;
      drawRoundRect(ctx, X, y, CW, 58, 14);
      ctx.fillStyle = 'rgba(245, 197, 91, 0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 197, 91, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      drawPill(ctx, 'IMPACT PLAYER', X + 16, y + 15, {
        bg: 'rgba(245, 197, 91, 0.22)',
        color: '#FCD34D',
        font: `800 12px ${MONO_FONT}`,
        padX: 12,
        height: 28,
        radius: 7,
      });
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `700 20px ${BODY_FONT}`;
      ctx.fillText(
        `${impactPlayer.name}  ·  ${ROLE_LABELS[impactPlayer.role]}`,
        X + 186,
        y + 36
      );
      ctx.textAlign = 'right';
      ctx.fillStyle = '#FCD34D';
      ctx.font = `700 17px ${MONO_FONT}`;
      ctx.fillText(formatLakhsToCrores(impactPlayer.priceLakhs), X + CW - 20, y + 36);
      ctx.textAlign = 'left';
      y += 68;
    }

    // Bench Reserves Strip
    if (benchPlayers.length > 0) {
      y += 10;
      drawRoundRect(ctx, X, y, CW, 56, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.stroke();
      ctx.fillStyle = '#94A3B8';
      ctx.font = `700 12px ${MONO_FONT}`;
      ctx.fillText(`BENCH (${ev.bench.length})`, X + 18, y + 33);
      const benchSummary = benchPlayers.map((p) => `${p.name} (${p.role})`).join('  ·  ');
      ctx.fillStyle = '#CBD5E1';
      ctx.font = `500 15px ${BODY_FONT}`;
      ctx.fillText(
        benchSummary.length > 78 ? `${benchSummary.slice(0, 75)}...` : benchSummary,
        X + 126,
        y + 34
      );
      y += 64;
    }

    // ======== 8. TACTICAL INTELLIGENCE 2x2 GRID ========
    if (highlights.length > 0) {
      y += 28;
      ctx.fillStyle = '#94A3B8';
      ctx.font = `700 13px ${MONO_FONT}`;
      ctx.fillText('TACTICAL INTELLIGENCE & PRIORITY FIXES', X, y + 14);
      y += 32;

      const tGap = 16;
      const tW = (CW - tGap) / 2;
      const tH = 116;

      highlights.forEach((th, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const tx = X + col * (tW + tGap);
        const ty = y + row * (tH + 14);

        const pal =
          th.type === 'critical'
            ? { bg: 'rgba(244, 63, 94, 0.11)', border: 'rgba(251, 113, 133, 0.4)', tag: '#FDA4AF' }
            : th.type === 'strength'
              ? { bg: 'rgba(16, 185, 129, 0.11)', border: 'rgba(52, 211, 153, 0.4)', tag: '#6EE7B7' }
              : { bg: 'rgba(245, 197, 91, 0.1)', border: 'rgba(245, 197, 91, 0.4)', tag: '#FCD34D' };

        drawRoundRect(ctx, tx, ty, tW, tH, 16);
        ctx.fillStyle = pal.bg;
        ctx.fill();
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = pal.tag;
        ctx.font = `800 11px ${MONO_FONT}`;
        ctx.fillText(stripEmoji(th.tag), tx + 18, ty + 26);

        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 18px ${BODY_FONT}`;
        ctx.fillText(th.title, tx + 18, ty + 52);

        ctx.fillStyle = '#CBD5E1';
        ctx.font = `400 13.5px ${BODY_FONT}`;
        const dLines = wrapLines(ctx, th.detail, tW - 36, 2);
        dLines.forEach((dl, di) => {
          ctx.fillText(dl, tx + 18, ty + 76 + di * 19);
        });
      });
      y += highlightRows * 130;
    }

    // ======== 9. FOOTER ATTRIBUTION ========
    y += 26;
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(X, y);
    ctx.lineTo(X + CW, y);
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = `600 15px ${BODY_FONT}`;
    ctx.fillText('Generated with BidCamp  ·  IPL Mock Auction Arena', X, y + 36);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#FCD34D';
    ctx.font = `700 15px ${BODY_FONT}`;
    ctx.fillText('Created by Subba Kishan Addagalla', X + CW, y + 36);
    ctx.textAlign = 'left';

    const link = document.createElement('a');
    link.download = `bidcamp-${team.teamCode.toLowerCase()}-squad.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const loadLogoAndRender = () => {
    const logo = new Image();
    logo.crossOrigin = 'anonymous';
    let finished = false;
    const finish = (img: HTMLImageElement | null) => {
      if (finished) return;
      finished = true;
      renderCard(img);
    };
    logo.onload = () => finish(logo);
    logo.onerror = () => finish(null);
    logo.src = resolveLogoUrl(team.teamCode);
  };

  // Ensure display fonts are ready when available without blocking indefinitely
  if (typeof document !== 'undefined' && 'fonts' in document) {
    Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 350)),
    ]).then(loadLogoAndRender);
  } else {
    loadLogoAndRender();
  }
}

export interface RenderedReportCard {
  dataUrl: string;
  blob: Blob | null;
  filename: string;
}

/**
 * Generates an Instagram/WhatsApp-ready 1080x1350 (4:5) Draft Report Card
 * highlighting Playing XI, Best Value Buy, Purse Remaining, and Squad Grade (S / A+ / ...).
 */
export async function renderDraftReportCardImage(
  team: TeamSlotState,
  rank: number,
  totalTeams: number,
  roomName: string,
  lineup?: ManualLineupConfig,
  enforceMin18?: boolean
): Promise<RenderedReportCard> {
  const f = FRANCHISE_MAP[team.teamCode];
  const ev = evaluateTeamSquad(team, enforceMin18);
  const playersMap = new Map(team.players.map((p) => [p.playerId, p]));
  const xi: BoughtPlayer[] =
    lineup && lineup.starterIds.length > 0
      ? lineup.starterIds
          .map((id) => playersMap.get(id))
          .filter((p): p is BoughtPlayer => Boolean(p))
      : ev.playingXI;
  const displayXi = xi.slice(0, 11);
  const gradePal = getGradePalette(ev.grade);

  if (typeof document !== 'undefined' && 'fonts' in document) {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 350)),
    ]);
  }

  const logoImg = await new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let done = false;
    const finish = (res: HTMLImageElement | null) => {
      if (done) return;
      done = true;
      resolve(res);
    };
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = resolveLogoUrl(team.teamCode);
  });

  const W = 1080;
  const H = 1350;
  const X = 64;
  const CW = W - X * 2; // 952
  const DISPLAY_FONT = '"Barlow Condensed", "Impact", "Arial Narrow", "Segoe UI", sans-serif';
  const BODY_FONT = '"Inter", "Segoe UI", system-ui, sans-serif';
  const MONO_FONT = '"JetBrains Mono", "SFMono-Regular", Consolas, monospace';

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: '', blob: null, filename: `bidcamp-${team.teamCode.toLowerCase()}-report.png` };
  }

  // Background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#091020');
  bg.addColorStop(0.5, '#070B16');
  bg.addColorStop(1, '#04060C');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(220, 170, 20, 220, 170, 600);
  glow.addColorStop(0, hexToRgba(f.primaryColor, 0.36));
  glow.addColorStop(0.5, hexToRgba(f.primaryColor, 0.08));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, 720);

  const rightGlow = ctx.createRadialGradient(W - 160, 180, 10, W - 160, 180, 420);
  rightGlow.addColorStop(0, gradePal.glow);
  rightGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rightGlow;
  ctx.fillRect(0, 0, W, 620);

  // Top bar
  const topBar = ctx.createLinearGradient(0, 0, W, 0);
  topBar.addColorStop(0, f.primaryColor);
  topBar.addColorStop(0.5, '#F5C55B');
  topBar.addColorStop(1, f.primaryColor);
  ctx.fillStyle = topBar;
  ctx.fillRect(0, 0, W, 10);

  drawRoundRect(ctx, 28, 28, W - 56, H - 56, 26);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  let y = 58;

  // Header strip
  drawPill(ctx, 'BIDCAMP DRAFT REPORT', X, y, {
    bg: 'rgba(0, 240, 255, 0.14)',
    border: 'rgba(0, 240, 255, 0.45)',
    color: '#67E8F9',
    font: `800 14px ${MONO_FONT}`,
    padX: 14,
    height: 30,
    radius: 8,
  });

  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 16px ${BODY_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${roomName.toUpperCase().slice(0, 30)}  ·  RANK #${rank}/${totalTeams}`, X + CW, y + 21);
  ctx.textAlign = 'left';

  y += 50;

  // Hero card
  drawRoundRect(ctx, X, y, CW, 174, 22);
  const hGrad = ctx.createLinearGradient(X, y, X + CW, y + 174);
  hGrad.addColorStop(0, hexToRgba(f.primaryColor, 0.34));
  hGrad.addColorStop(0.6, 'rgba(13, 20, 36, 0.9)');
  hGrad.addColorStop(1, 'rgba(7, 11, 20, 0.96)');
  ctx.fillStyle = hGrad;
  ctx.fill();
  ctx.strokeStyle = hexToRgba(f.primaryColor, 0.45);
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const crestSize = 118;
  const cx = X + 24;
  const cy = y + 28;
  drawRoundRect(ctx, cx, cy, crestSize, crestSize, 22);
  ctx.fillStyle = logoImg ? '#FFFFFF' : f.primaryColor;
  ctx.fill();

  ctx.save();
  drawRoundRect(ctx, cx, cy, crestSize, crestSize, 22);
  ctx.clip();
  if (logoImg) {
    const pad = 10;
    const box = crestSize - pad * 2;
    const sc = Math.min(box / logoImg.naturalWidth, box / logoImg.naturalHeight);
    const dw = logoImg.naturalWidth * sc;
    const dh = logoImg.naturalHeight * sc;
    ctx.drawImage(logoImg, cx + (crestSize - dw) / 2, cy + (crestSize - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 42px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(team.teamCode, cx + crestSize / 2, cy + crestSize / 2 + 14);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  const infoX = cx + crestSize + 24;
  const maxNameW = CW - (infoX - X) - 180;
  const fSize = fitFontSize(ctx, f.name, DISPLAY_FONT, '800', 50, 32, maxNameW);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `800 ${fSize}px ${DISPLAY_FONT}`;
  ctx.fillText(f.name, infoX, y + 70);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = `500 18px ${BODY_FONT}`;
  ctx.fillText(
    `Manager: ${team.managerName}  ·  ${team.players.length} Players Signed`,
    infoX,
    y + 102
  );

  ctx.fillStyle = '#38BDF8';
  ctx.font = `800 22px ${DISPLAY_FONT}`;
  ctx.fillText(ev.personaTitle, infoX, y + 138);

  // Squad Grade Badge
  const sw = 142;
  const sh = 126;
  const sx = X + CW - sw - 22;
  const sy = y + 24;
  drawRoundRect(ctx, sx, sy, sw, sh, 20);
  const sg = ctx.createLinearGradient(sx, sy, sx, sy + sh);
  sg.addColorStop(0, gradePal.bgTop);
  sg.addColorStop(1, gradePal.bgBot);
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.strokeStyle = gradePal.stroke;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = gradePal.text;
  ctx.font = `900 ${ev.grade.length > 2 ? 48 : 64}px ${DISPLAY_FONT}`;
  ctx.fillText(ev.grade, sx + sw / 2, sy + 68);
  ctx.fillStyle = '#94A3B8';
  ctx.font = `700 11px ${MONO_FONT}`;
  ctx.fillText(`GRADE · ${ev.overallScore}/100`, sx + sw / 2, sy + 96);
  ctx.fillStyle = '#E2E8F0';
  ctx.font = `700 10px ${MONO_FONT}`;
  ctx.fillText(ev.gradeTierLabel.slice(0, 18), sx + sw / 2, sy + 114);
  ctx.textAlign = 'left';

  y += 192;

  // 3 Highlight Summary Tiles: Purse Remaining | Best Value Buy | Projected Finish
  const cGap = 14;
  const cW = (CW - cGap * 2) / 3;
  const cards = [
    {
      kicker: 'PURSE REMAINING',
      title: formatLakhsToCrores(team.purseLakhs),
      sub: `${ev.spentPct}% spent of ${formatLakhsToCrores(team.initialPurseLakhs)}`,
      color: '#34D399',
    },
    {
      kicker: 'BEST VALUE BUY',
      title: ev.bestValueBuy ? ev.bestValueBuy.name : '—',
      sub: ev.bestValueBuy
        ? `${formatLakhsToCrores(ev.bestValueBuy.priceLakhs)} · ${ev.bestValueBuy.rating} OVR (${ev.bestValueBuy.role})`
        : 'No auction buys yet',
      color: '#FCD34D',
    },
    {
      kicker: 'SEASON OUTLOOK',
      title: `${ev.winProbability}% Win Rate`,
      sub: ev.projectedFinish,
      color: '#38BDF8',
    },
  ];

  cards.forEach((c, idx) => {
    const bx = X + idx * (cW + cGap);
    drawRoundRect(ctx, bx, y, cW, 108, 16);
    ctx.fillStyle = 'rgba(11, 17, 32, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = `700 11px ${MONO_FONT}`;
    ctx.fillText(c.kicker, bx + 16, y + 26);

    const tSize = fitFontSize(ctx, c.title, DISPLAY_FONT, '800', 32, 20, cW - 32);
    ctx.fillStyle = c.color;
    ctx.font = `800 ${tSize}px ${DISPLAY_FONT}`;
    ctx.fillText(c.title, bx + 16, y + 63);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = `500 13px ${BODY_FONT}`;
    const subText = c.sub.length > 32 ? `${c.sub.slice(0, 30)}…` : c.sub;
    ctx.fillText(subText, bx + 16, y + 89);
  });

  y += 126;

  // Playing XI Section Header
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `800 28px ${DISPLAY_FONT}`;
  ctx.fillText(`PLAYING XI (${displayXi.length}/11)`, X, y + 24);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#94A3B8';
  ctx.font = `700 13px ${MONO_FONT}`;
  ctx.fillText(
    `BAT ${ev.battingRating}  ·  BOWL ${ev.bowlingRating}  ·  OS ${ev.counts.overseas}/4`,
    X + CW,
    y + 22
  );
  ctx.textAlign = 'left';

  y += 38;

  // 11 Player Rows (compact 68px spacing -> fits 11 rows inside 1350px cleanly!)
  for (let idx = 0; idx < 11; idx++) {
    const p = displayXi[idx];
    const rowY = y + idx * 69;
    const rowH = 60;

    drawRoundRect(ctx, X, rowY, CW, rowH, 13);
    if (!p) {
      ctx.fillStyle = 'rgba(255,255,255,0.02)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.font = `600 15px ${MONO_FONT}`;
      ctx.fillText(String(idx + 1).padStart(2, '0'), X + 18, rowY + 36);
      ctx.fillText('Open Lineup Spot', X + 62, rowY + 36);
      continue;
    }

    const isBestVal = Boolean(ev.bestValueBuy && p.playerId === ev.bestValueBuy.playerId);
    const roleSt = ROLE_STYLES[p.role];
    ctx.fillStyle = isBestVal
      ? 'rgba(245, 197, 91, 0.09)'
      : idx % 2 === 0
        ? 'rgba(15, 23, 42, 0.8)'
        : 'rgba(11, 17, 32, 0.58)';
    ctx.fill();
    ctx.strokeStyle = isBestVal ? 'rgba(245, 197, 91, 0.4)' : 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = `700 16px ${MONO_FONT}`;
    ctx.fillText(String(idx + 1).padStart(2, '0'), X + 16, rowY + 36);

    const avX = X + 68;
    const avY = rowY + 30;
    ctx.beginPath();
    ctx.arc(avX, avY, 18, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(f.primaryColor, 0.8);
    ctx.fill();
    ctx.strokeStyle = roleSt.border;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 13px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(getInitials(p.name), avX, avY + 5);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#F8FAFC';
    ctx.font = `700 20px ${BODY_FONT}`;
    ctx.fillText(p.name, X + 100, rowY + 37);

    let bx = X + 100 + ctx.measureText(p.name).width + 10;
    if (lineup?.captainId === p.playerId) {
      bx +=
        drawPill(ctx, 'C', bx, rowY + 18, {
          bg: 'rgba(245, 197, 91, 0.22)',
          border: 'rgba(245, 197, 91, 0.65)',
          color: '#FCD34D',
          font: `800 11px ${MONO_FONT}`,
          padX: 7,
          height: 22,
          radius: 6,
        }) + 6;
    }
    if (lineup?.viceCaptainId === p.playerId) {
      bx +=
        drawPill(ctx, 'VC', bx, rowY + 18, {
          bg: 'rgba(56, 189, 248, 0.2)',
          border: 'rgba(56, 189, 248, 0.6)',
          color: '#7DD3FC',
          font: `800 11px ${MONO_FONT}`,
          padX: 7,
          height: 22,
          radius: 6,
        }) + 6;
    }
    if (p.overseas) {
      bx +=
        drawPill(ctx, 'OS', bx, rowY + 18, {
          bg: 'rgba(251, 191, 36, 0.16)',
          border: 'rgba(251, 191, 36, 0.45)',
          color: '#FCD34D',
          font: `800 10px ${MONO_FONT}`,
          padX: 6,
          height: 22,
          radius: 6,
        }) + 6;
    }
    if (isBestVal && bx + 95 < X + CW - 260) {
      drawPill(ctx, 'STEAL', bx, rowY + 18, {
        bg: 'rgba(16, 185, 129, 0.2)',
        border: 'rgba(52, 211, 153, 0.5)',
        color: '#6EE7B7',
        font: `800 10px ${MONO_FONT}`,
        padX: 8,
        height: 22,
        radius: 6,
      });
    }

    drawPill(ctx, ROLE_LABELS[p.role].toUpperCase(), X + CW - 262, rowY + 17, {
      bg: roleSt.bg,
      border: roleSt.border,
      color: roleSt.text,
      font: `800 10px ${MONO_FONT}`,
      padX: 10,
      height: 25,
      radius: 7,
    });

    ctx.textAlign = 'right';
    ctx.fillStyle = '#CBD5E1';
    ctx.font = `700 15px ${MONO_FONT}`;
    ctx.fillText(`OVR ${p.rating}`, X + CW - 116, rowY + 36);

    ctx.fillStyle = '#34D399';
    ctx.font = `800 17px ${MONO_FONT}`;
    ctx.fillText(formatLakhsToCrores(p.priceLakhs), X + CW - 16, rowY + 36);
    ctx.textAlign = 'left';
  }

  // Footer
  const fy = H - 84;
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(X, fy);
  ctx.lineTo(X + CW, fy);
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 15px ${BODY_FONT}`;
  ctx.fillText('BidCamp · IPL Mock Auction Arena', X, fy + 32);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#FCD34D';
  ctx.font = `700 15px ${BODY_FONT}`;
  ctx.fillText('Created by Subba Kishan Addagalla', X + CW, fy + 32);
  ctx.textAlign = 'left';

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );

  return {
    dataUrl,
    blob,
    filename: `bidcamp-${team.teamCode.toLowerCase()}-report-card.png`,
  };
}

