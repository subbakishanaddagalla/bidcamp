import React, { useEffect, useState } from 'react';
import { Check, Megaphone, Pencil, Trash2, X } from 'lucide-react';
import type { SiteAnnouncement } from '../firebase/careerService.ts';

interface SiteAnnouncementBarProps {
  announcement: SiteAnnouncement | null;
  isSiteOwner: boolean;
  onSaveAnnouncement: (payload: { text: string; roomCode?: string; active: boolean }) => Promise<void>;
  onJoinRoomCode?: (code: string) => void;
  className?: string;
}

export const SiteAnnouncementBar: React.FC<SiteAnnouncementBarProps> = ({
  announcement,
  isSiteOwner,
  onSaveAnnouncement,
  onJoinRoomCode,
  className = '',
}) => {
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [draftCode, setDraftCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [dismissedText, setDismissedText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) {
      setDraftText(announcement?.text ?? '');
      setDraftCode(announcement?.roomCode ?? '');
    }
  }, [announcement, editing]);

  const hasLiveBanner = Boolean(
    announcement && announcement.active && announcement.text.trim().length > 0
  );
  const isDismissed = Boolean(hasLiveBanner && dismissedText === announcement?.text && !isSiteOwner);

  if (!hasLiveBanner && !isSiteOwner) return null;
  if (isDismissed) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSaveAnnouncement({
        text: draftText.trim(),
        roomCode: draftCode.trim().toUpperCase(),
        active: draftText.trim().length > 0,
      });
      setEditing(false);
    } catch {
      setError('Could not save notice. Make sure the latest Firestore rules are published.');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSaveAnnouncement({ text: '', roomCode: '', active: false });
      setEditing(false);
    } catch {
      setError('Could not clear notice.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={className}>
      {!editing && hasLiveBanner && announcement && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/40 bg-gradient-to-r from-gold/14 via-surface to-surface px-4 py-2.5 text-xs text-ink">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Megaphone className="h-4 w-4 shrink-0 text-gold" />
            <span className="truncate font-semibold text-ink sm:whitespace-normal">
              {announcement.text}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {announcement.roomCode && onJoinRoomCode && (
              <button
                type="button"
                onClick={() => onJoinRoomCode(announcement.roomCode)}
                className="cursor-pointer inline-flex min-h-[30px] items-center rounded-lg bg-gold px-2.5 font-mono text-[11px] font-bold text-[#050811] hover:bg-gold/90"
              >
                Join {announcement.roomCode}
              </button>
            )}
            {isSiteOwner && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                aria-label="Edit site announcement"
                className="cursor-pointer rounded-lg p-1.5 text-gold hover:bg-gold/15"
                title="Edit announcement"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
            {!isSiteOwner && (
              <button
                type="button"
                onClick={() => setDismissedText(announcement.text)}
                aria-label="Dismiss announcement"
                className="cursor-pointer rounded-lg p-1 text-muted hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {!editing && !hasLiveBanner && isSiteOwner && (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="cursor-pointer inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-dashed border-gold/40 bg-gold/6 px-3 text-xs font-semibold text-gold transition-colors hover:bg-gold/12"
        >
          <Megaphone className="h-3.5 w-3.5" />
          <span>Post site announcement</span>
        </button>
      )}

      {editing && isSiteOwner && (
        <form
          onSubmit={handleSave}
          className="flex flex-col gap-2.5 rounded-xl border border-gold/45 bg-surface p-3.5 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            maxLength={140}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder="e.g. Sunday Mega Auction at 8 PM IST!"
            aria-label="Site announcement message"
            className="min-h-[38px] flex-1 rounded-lg border border-input-line bg-canvas px-3 text-base text-ink placeholder-placeholder focus:border-gold focus:outline-none sm:text-xs"
          />
          <input
            type="text"
            maxLength={12}
            value={draftCode}
            onChange={(e) => setDraftCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            placeholder="Room code (opt)"
            aria-label="Optional room code"
            className="min-h-[38px] w-full rounded-lg border border-input-line bg-canvas px-3 font-mono text-base uppercase text-ink placeholder-placeholder focus:border-gold focus:outline-none sm:w-36 sm:text-xs"
          />
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="submit"
              disabled={saving || !draftText.trim()}
              className="cursor-pointer inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-gold px-3 text-xs font-bold text-[#050811] hover:bg-gold/90 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Publish'}</span>
            </button>
            {hasLiveBanner && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleClear()}
                aria-label="Clear announcement"
                title="Clear announcement"
                className="cursor-pointer inline-flex min-h-[38px] items-center justify-center rounded-lg border border-crimson/40 bg-crimson-soft px-2.5 text-crimson hover:opacity-90 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setEditing(false);
                setError(null);
              }}
              aria-label="Cancel editing"
              className="cursor-pointer inline-flex min-h-[38px] items-center justify-center rounded-lg border border-line bg-canvas px-2.5 text-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {error && <p className="text-xs text-crimson sm:col-span-full">{error}</p>}
        </form>
      )}
    </div>
  );
};
