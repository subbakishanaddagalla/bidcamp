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
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/82 p-0 sm:items-center sm:p-5 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-name-title"
      onClick={(e) => {
        if (canClose && onClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-sheet-up relative w-full max-w-md overflow-hidden rounded-t-[24px] bg-[#0B111E] shadow-[0_24px_80px_rgba(0,0,0,0.8)] sm:rounded-[20px]">
        {/* Ambient stadium spotlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-44"
          style={{
            background:
              'radial-gradient(ellipse 90% 80% at 50% -20%, rgba(245, 158, 11, 0.24), transparent 70%)',
          }}
        />

        <div className="relative z-10 px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-3 sm:px-7 sm:py-7">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/[0.2] sm:hidden" />

          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] font-semibold tracking-wider text-[#F59E0B]">
                BidCamp
              </p>
              <h2
                id="welcome-name-title"
                className="font-display mt-1 text-3xl font-bold leading-none tracking-wide text-[#F8FAFC] sm:text-[34px]"
              >
                {canClose ? 'Change Your Name' : 'What should we call you?'}
              </h2>
            </div>
            {canClose && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="cursor-pointer flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#94A3B8] transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
            Your name is used as your manager name at every auction table, in room chat, and on
            quiz leaderboards.
          </p>

          {/* Live Perforated Manager Credential Preview */}
          <div className="relative mt-5 overflow-hidden rounded-xl border border-white/[0.12] bg-[#080D17]/85">
            <span
              aria-hidden="true"
              className="absolute -left-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-r border-white/[0.12] bg-[#0B111E]"
            />
            <span
              aria-hidden="true"
              className="absolute -right-2 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-l border-white/[0.12] bg-[#0B111E]"
            />
            <div className="flex items-center">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center border-r border-dashed border-white/[0.16] font-display text-2xl font-bold text-[#F59E0B]">
                {initials}
              </div>
              <div className="min-w-0 flex-1 px-4 py-3">
                <div className="text-[11px] text-[#64748B]">Franchise Manager Pass</div>
                <div className="font-display truncate text-2xl font-bold leading-tight text-[#F8FAFC]">
                  {trimmed || 'Your Name'}
                </div>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="entry-manager-name" className="block text-xs font-semibold text-[#CBD5E1]">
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
                className="mt-1.5 min-h-[48px] w-full rounded-t-lg border-b-2 border-white/[0.2] bg-white/[0.04] px-3.5 text-base font-medium text-white placeholder-[#64748B] transition-colors focus:border-[#F59E0B] focus:outline-none"
              />
              {error && <p className="mt-1.5 text-xs font-medium text-[#F87171]">{error}</p>}
            </div>

            <button
              type="submit"
              className="cursor-pointer inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-5 text-sm font-bold text-[#080E1A] transition-colors hover:bg-[#FBBF24] active:scale-[0.99]"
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
