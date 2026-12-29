import { FRANCHISE_MAP } from '../data/teams.ts';
import {
  formatLakhsToCrores,
  type BoughtPlayer,
  type ManualLineupConfig,
  type TeamSlotState,
} from '../shared/types.ts';
import { evaluateTeamSquad } from './squadEvaluator.ts';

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
    ? `Status: DISQUALIFIED (${team.players.length}/${ev.minRequiredPlayers} players minimum) · Purse Left ${formatLakhsToCrores(team.purseLakhs)}`
    : `Rank #${rank}/${totalTeams} · Score ${ev.overallScore} (${ev.grade}) · Purse Left ${formatLakhsToCrores(team.purseLakhs)}`;

  const lines = [
    `${f.name} (${team.teamCode}) — BidCamp Squad`,
    statusLine,
    '',
    'Playing XI:',
    ...xi.map((p, idx) => {
      const tags = [
        lineup?.captainId === p.playerId ? 'C' : '',
        lineup?.viceCaptainId === p.playerId ? 'VC' : '',
        p.overseas ? 'OS' : '',
      ].filter(Boolean);
      return `${idx + 1}. ${p.name}${tags.length ? ` (${tags.join(', ')})` : ''} · ${p.role} · ${formatLakhsToCrores(p.priceLakhs)}`;
    }),
  ];
  if (lineup?.impactPlayerId && playersMap.has(lineup.impactPlayerId)) {
    const imp = playersMap.get(lineup.impactPlayerId)!;
    lines.push(`Impact Player: ${imp.name} (${imp.role})`);
  }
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

  const renderCard = (logoImg: HTMLImageElement | null) => {
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#06090F');
    grad.addColorStop(0.55, '#0D121F');
    grad.addColorStop(1, '#050811');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Accent top band
    ctx.fillStyle = f.primaryColor;
    ctx.fillRect(0, 0, W, 14);

    // Subtle geometric line border
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 56, W - 96, H - 112);

    // Header metadata
    ctx.fillStyle = '#F5C55B';
    ctx.font = '600 24px sans-serif';
    ctx.fillText(`BIDCAMP  ·  ${roomName.toUpperCase()}`, 88, 120);

    // Franchise crest badge (official logo when loaded, monogram fallback otherwise)
    if (logoImg) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(88, 152, 118, 118);
      ctx.strokeStyle = f.primaryColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(88, 152, 118, 118);
      const pad = 10;
      const box = 118 - pad * 2;
      const scale = Math.min(box / logoImg.naturalWidth, box / logoImg.naturalHeight);
      const drawW = logoImg.naturalWidth * scale;
      const drawH = logoImg.naturalHeight * scale;
      ctx.drawImage(
        logoImg,
        88 + (118 - drawW) / 2,
        152 + (118 - drawH) / 2,
        drawW,
        drawH
      );
    } else {
      ctx.fillStyle = f.primaryColor;
      ctx.fillRect(88, 152, 118, 118);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(team.teamCode, 147, 226);
      ctx.textAlign = 'left';
    }

  // Franchise title
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText(f.name, 232, 206);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 26px sans-serif';
  ctx.fillText(
    ev.disqualified
      ? `Manager: ${team.managerName}  ·  DISQUALIFIED (${team.players.length}/${ev.minRequiredPlayers})`
      : `Manager: ${team.managerName}  ·  Rank #${rank} of ${totalTeams}`,
    232,
    250
  );

  // Stat boxes
  const stats = [
    {
      label: ev.disqualified ? 'STATUS' : 'SQUAD SCORE',
      value: ev.disqualified ? 'DQ (<18)' : `${ev.overallScore} (${ev.grade})`,
      color: ev.disqualified ? '#F87171' : '#F59E0B',
    },
    { label: 'BATTING / BOWL', value: `${ev.battingRating} / ${ev.bowlingRating}`, color: '#F8FAFC' },
    { label: 'PURSE LEFT', value: formatLakhsToCrores(team.purseLakhs), color: '#10B981' },
  ];
  stats.forEach((st, i) => {
    const x = 88 + i * 310;
    ctx.fillStyle = 'rgba(11,17,32,0.85)';
    ctx.fillRect(x, 310, 284, 112);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.strokeRect(x, 310, 284, 112);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 18px sans-serif';
    ctx.fillText(st.label, x + 22, 348);
    ctx.fillStyle = st.color;
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(st.value, x + 22, 396);
  });

  // Playing XI title
  ctx.fillStyle = '#F59E0B';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('PLAYING XI', 88, 488);

  // Rows
  xi.slice(0, 11).forEach((p, idx) => {
    const y = 528 + idx * 58;
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'transparent';
    ctx.fillRect(88, y - 34, W - 176, 52);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 22px monospace';
    ctx.fillText(String(idx + 1).padStart(2, '0'), 104, y);

    const tags = [
      lineup?.captainId === p.playerId ? 'C' : '',
      lineup?.viceCaptainId === p.playerId ? 'VC' : '',
      p.overseas ? 'OS' : '',
    ].filter(Boolean);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 26px sans-serif';
    ctx.fillText(
      `${p.name}${tags.length ? `  [${tags.join(' · ')}]` : ''}`,
      160,
      y
    );

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 20px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(p.role, 790, y);

    ctx.fillStyle = '#10B981';
    ctx.font = '600 22px monospace';
    ctx.fillText(formatLakhsToCrores(p.priceLakhs), W - 108, y);
    ctx.textAlign = 'left';
  });

  // Impact Player footer
  if (lineup?.impactPlayerId && playersMap.has(lineup.impactPlayerId)) {
    const imp = playersMap.get(lineup.impactPlayerId)!;
    ctx.fillStyle = 'rgba(245,158,11,0.12)';
    ctx.fillRect(88, 1180, W - 176, 58);
    ctx.fillStyle = '#F59E0B';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('IMPACT PLAYER', 112, 1216);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 24px sans-serif';
    ctx.fillText(`${imp.name}  ·  ${imp.role}`, 300, 1216);
  }

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 18px sans-serif';
  ctx.fillText('Generated with BidCamp  ·  Created by Subba Kishan Addagalla', 88, H - 72);

    const link = document.createElement('a');
    link.download = `bidcamp-${team.teamCode.toLowerCase()}-squad.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const logo = new Image();
  logo.crossOrigin = 'anonymous';
  logo.onload = () => renderCard(logo);
  logo.onerror = () => renderCard(null);
  logo.src = `/src/assets/logos/${team.teamCode.toLowerCase()}.png`;
}
