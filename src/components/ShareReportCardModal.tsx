import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Image as ImageIcon, Share2, X } from 'lucide-react';
import type { ManualLineupConfig, TeamCode, TeamSlotState } from '../shared/types.ts';
import { FRANCHISE_MAP } from '../data/teams.ts';
import { evaluateTeamSquad } from '../utils/squadEvaluator.ts';
import {
  buildSquadTextSummary,
  downloadSquadCardPng,
  renderDraftReportCardImage,
  type RenderedReportCard,
} from '../utils/squadCardExport.ts';
import { TeamCrest } from './TeamCrest.tsx';

interface ShareReportCardModalProps {
  open: boolean;
  onClose: () => void;
  teams: TeamSlotState[];
  rankings: { team: TeamSlotState; eval: ReturnType<typeof evaluateTeamSquad> }[];
  initialTeamCode: TeamCode | null;
  roomName: string;
  enforceMin18?: boolean;
  lineup?: ManualLineupConfig;
}

export const ShareReportCardModal: React.FC<ShareReportCardModalProps> = ({
  open,
  onClose,
  teams,
  rankings,
  initialTeamCode,
  roomName,
  enforceMin18,
  lineup,
}) => {
  const [selectedCode, setSelectedCode] = useState<TeamCode>(
    initialTeamCode ?? rankings[0]?.team.teamCode ?? teams[0]?.teamCode ?? 'CSK'
  );
  const [rendered, setRendered] = useState<RenderedReportCard | null>(null);
  const [rendering, setRendering] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialTeamCode) setSelectedCode(initialTeamCode);
  }, [open, initialTeamCode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const rankIdx = rankings.findIndex((r) => r.team.teamCode === selectedCode);
  const selectedEntry =
    rankIdx >= 0 ? rankings[rankIdx] : rankings[0] ?? null;

  useEffect(() => {
    if (!open || !selectedEntry) return;
    let cancelled = false;
    setRendering(true);
    setShareNote(null);

    const activeLineup =
      initialTeamCode && selectedEntry.team.teamCode === initialTeamCode ? lineup : undefined;

    renderDraftReportCardImage(
      selectedEntry.team,
      rankIdx >= 0 ? rankIdx + 1 : 1,
      teams.length,
      roomName,
      activeLineup,
      enforceMin18
    )
      .then((res) => {
        if (!cancelled) {
          setRendered(res);
          setRendering(false);
        }
      })
      .catch(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, selectedEntry, rankIdx, teams.length, roomName, initialTeamCode, lineup, enforceMin18]);

  if (!open || !selectedEntry) return null;

  const franchise = FRANCHISE_MAP[selectedEntry.team.teamCode];
  const rank = rankIdx >= 0 ? rankIdx + 1 : 1;
  const activeLineup =
    initialTeamCode && selectedEntry.team.teamCode === initialTeamCode ? lineup : undefined;

  const handleDownload = () => {
    if (rendered?.dataUrl) {
      const a = document.createElement('a');
      a.href = rendered.dataUrl;
      a.download = rendered.filename;
      a.click();
      setShareNote('Draft card PNG downloaded.');
      return;
    }
    downloadSquadCardPng(
      selectedEntry.team,
      rank,
      teams.length,
      roomName,
      activeLineup,
      enforceMin18
    );
  };

  const handleNativeShare = async () => {
    const summary = buildSquadTextSummary(
      selectedEntry.team,
      rank,
      teams.length,
      activeLineup,
      enforceMin18
    );
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        if (rendered?.blob && 'canShare' in navigator) {
          const file = new File([rendered.blob], rendered.filename, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: `${franchise.name} · Draft Grade ${selectedEntry.eval.grade}`,
              text: `${franchise.name} finished #${rank} in ${roomName} with Grade ${selectedEntry.eval.grade}!`,
            });
            setShareNote('Shared card.');
            return;
          }
        }
        await navigator.share({
          title: `${franchise.name} · BidCamp Draft Report`,
          text: summary,
        });
        setShareNote('Shared summary.');
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    // Desktop fallback: copy text summary and download image
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 1800);
    } catch {
      // ignore
    }
    handleDownload();
    setShareNote('Summary copied & PNG downloaded for WhatsApp/Instagram.');
  };

  const handleCopyImage = async () => {
    if (!rendered?.blob || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      handleDownload();
      return;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': rendered.blob })]);
      setCopiedImage(true);
      setShareNote('Card image copied to clipboard.');
      window.setTimeout(() => setCopiedImage(false), 1800);
    } catch {
      handleDownload();
    }
  };

  const handleCopySummary = async () => {
    const summary = buildSquadTextSummary(
      selectedEntry.team,
      rank,
      teams.length,
      activeLineup,
      enforceMin18
    );
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedText(true);
      setShareNote('WhatsApp text summary copied.');
      window.setTimeout(() => setCopiedText(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-0 backdrop-blur-md sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 pb-sheet shadow-[0_24px_64px_rgba(0,0,0,0.78)] sm:rounded-2xl sm:p-6 sm:pb-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
          style={{
            background: `linear-gradient(90deg, transparent, ${franchise.primaryColor}, transparent)`,
          }}
        />
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-input-line sm:hidden" />

        <div className="flex items-start justify-between gap-3 border-b border-subtle pb-4">
          <div>
            <h3 className="font-display text-3xl font-bold leading-none text-ink">
              Shareable Draft Report Card
            </h3>
            <p className="mt-1 text-xs text-muted">
              1080×1350 Instagram &amp; WhatsApp ready summary · Grade {selectedEntry.eval.grade}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close draft report card"
            className="cursor-pointer flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-ink sm:h-9 sm:w-9"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Franchise Switcher */}
        <div className="no-scrollbar mt-4 flex items-center gap-2 overflow-x-auto pb-1">
          {rankings.map((entry, idx) => {
            const active = entry.team.teamCode === selectedEntry.team.teamCode;
            return (
              <button
                key={entry.team.teamCode}
                type="button"
                onClick={() => setSelectedCode(entry.team.teamCode)}
                className={`cursor-pointer flex min-h-[38px] shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-accent bg-accent-soft text-ink'
                    : 'border-line bg-canvas text-muted hover:text-ink'
                }`}
              >
                <TeamCrest teamCode={entry.team.teamCode} size="xs" />
                <span>{entry.team.teamCode}</span>
                <span className="font-mono text-[10px] opacity-75">
                  #{idx + 1} · {entry.eval.grade}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-5 grid gap-6 md:grid-cols-12 md:items-start">
          {/* Card Preview */}
          <div className="md:col-span-7">
            <div className="overflow-hidden rounded-2xl border border-line bg-canvas">
              {rendering && !rendered ? (
                <div className="flex aspect-[4/5] items-center justify-center text-xs text-muted">
                  Rendering report card...
                </div>
              ) : rendered?.dataUrl ? (
                <img
                  src={rendered.dataUrl}
                  alt={`${franchise.name} Draft Report Card`}
                  className="block h-auto w-full object-contain"
                />
              ) : (
                <div className="flex aspect-[4/5] items-center justify-center text-xs text-muted">
                  Preview unavailable
                </div>
              )}
            </div>
          </div>

          {/* One-Tap Share Controls */}
          <div className="space-y-4 md:col-span-5">
            <div className="rounded-2xl border border-line bg-canvas p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Included Highlights
              </div>
              <dl className="mt-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted">Squad Grade</dt>
                  <dd className="font-display text-xl font-bold text-gold">
                    {selectedEntry.eval.grade} ({selectedEntry.eval.overallScore}/100)
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted">Best Value Buy</dt>
                  <dd className="truncate font-semibold text-ink">
                    {selectedEntry.eval.bestValueBuy?.name ?? '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted">Playing XI</dt>
                  <dd className="font-mono font-semibold text-ink">
                    {selectedEntry.eval.playingXI.length}/11 Starters
                  </dd>
                </div>
              </dl>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="bc-cta-shimmer cursor-pointer flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-accent-ink hover:bg-accent-hover active:scale-[0.98]"
              >
                <Share2 className="h-4 w-4" />
                <span>One-Tap Share (WhatsApp / IG)</span>
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="cursor-pointer flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-line bg-canvas px-4 text-xs font-semibold text-ink transition-colors hover:border-input-line hover:bg-subtle"
              >
                <Download className="h-4 w-4" />
                <span>Download Portrait PNG</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyImage()}
                  className="cursor-pointer flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-ink transition-colors hover:bg-subtle"
                >
                  {copiedImage ? (
                    <Check className="h-3.5 w-3.5 text-accent-text" />
                  ) : (
                    <ImageIcon className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedImage ? 'Copied' : 'Copy Image'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopySummary()}
                  className="cursor-pointer flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-ink transition-colors hover:bg-subtle"
                >
                  {copiedText ? (
                    <Check className="h-3.5 w-3.5 text-accent-text" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedText ? 'Copied' : 'Copy Text'}</span>
                </button>
              </div>

              {shareNote && (
                <p className="text-center text-xs font-medium text-accent-text">{shareNote}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
