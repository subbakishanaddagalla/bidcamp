import React, { useEffect, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';

interface WelcomeNameModalProps {
  open: boolean;
  initialName?: string;
  canClose: boolean;
  onSave: (name: string) => void;
  onClose?: () => void;
}

export const WelcomeNameModal: React.FC<WelcomeNameModalProps> = ({
  open,
  initialName = '',
  canClose,
  onSave,
  onClose,
}) => {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setError(null);
    }
  }, [open, initialName]);

  useEffect(() => {
    if (!open || !canClose || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, canClose, onClose]);

  if (!open) return null;

  const trimmed = name.trim();
  const initials = trimmed
    ? trimmed
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('')
    : '?';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (trimmed.length < 2) {
      setError('Please enter at least 2 characters.');
      return;
    }
    setError(null);
    onSave(trimmed.slice(0, 24));
  };

  return (
    <div
      className="bc-modal-backdrop fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-5 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-name-title"
      onClick={(e) => {
        if (canClose && onClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-sheet-up relative w-full max-w-md overflow-hidden rounded-t-[24px] border border-line bg-surface shadow-[0_24px_64px_rgba(0,0,0,0.65)] sm:rounded-[20px]">
        <div className="px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-3 sm:px-7 sm:py-7">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-input-line sm:hidden" />

          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/assets/aistudio/image_ecc051bb.png"
                alt="BidCamp logo"
                className="h-11 w-11 shrink-0 rounded-xl object-cover ring-1 ring-white/15 shadow-sm"
              />
              <div>
                <p className="text-xs font-semibold text-accent-text">BidCamp</p>
                <h2
                  id="welcome-name-title"
                  className="font-display mt-1 text-3xl font-bold leading-none tracking-wide text-ink sm:text-[34px]"
                >
                  {canClose ? 'Change Your Name' : 'What should we call you?'}
                </h2>
              </div>
            </div>
            {canClose && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="cursor-pointer flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          <p className="mt-2 text-sm leading-relaxed text-muted">
            We use this as your manager name at every auction table, in room chat, and on quiz leaderboards.
          </p>

          {/* Live Perforated Manager Pass Preview */}
          <div className="relative mt-5 overflow-hidden rounded-xl border border-line bg-canvas">
            <span
              aria-hidden="true"
              className="absolute -left-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-r border-line bg-surface"
            />
            <span
              aria-hidden="true"
              className="absolute -right-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-l border-line bg-surface"
            />
            <div className="flex items-center">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center border-r border-dashed border-input-line font-display text-2xl font-bold text-accent-text">
                {initials}
              </div>
              <div className="min-w-0 flex-1 px-4 py-3">
                <div className="text-[11px] font-medium text-muted">Franchise Manager Pass</div>
                <div className="font-display truncate text-2xl font-bold leading-tight text-ink">
                  {trimmed || 'Your Name'}
                </div>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="entry-manager-name" className="block text-xs font-semibold text-ink">
                Your name
              </label>
              <input
                id="entry-manager-name"
                type="text"
                maxLength={24}
                autoComplete="given-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g. Kishan"
                className="mt-1.5 min-h-[48px] w-full rounded-lg border border-input-line bg-surface px-3.5 text-base font-medium text-ink placeholder-placeholder transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15"
              />
              {error && <p className="mt-1.5 text-xs font-medium text-crimson">{error}</p>}
            </div>

            <button
              type="submit"
              className="cursor-pointer inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.99]"
            >
              <span>{canClose ? 'Save Name' : 'Enter BidCamp'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
