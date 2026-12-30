import React, { useRef, useState } from 'react';
import { ArrowRight, ClipboardPaste, Hash, X } from 'lucide-react';

interface RoomCodeInputProps {
  onJoin: (code: string) => void;
  label?: string;
  compact?: boolean;
  className?: string;
}

const SLOT_COUNT = 6;

export const RoomCodeInput: React.FC<RoomCodeInputProps> = ({
  onJoin,
  label = 'Join a friend’s room',
  compact = false,
  className = '',
}) => {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const cleaned = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const isReady = cleaned.length >= 4;

  const triggerError = (msg: string) => {
    setError(msg);
    setErrorKey((k) => k + 1);
    inputRef.current?.focus();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (cleaned.length < 4) {
      triggerError('Enter at least 4 characters (e.g. ABCD12).');
      return;
    }
    setError(null);
    onJoin(cleaned);
  };

  const handlePaste = async () => {
    try {
      if (navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        const next = text.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
        if (next.length > 0) {
          setCode(next);
          setError(null);
          inputRef.current?.focus();
          return;
        }
      }
    } catch {
      // Clipboard blocked — fall back to focusing input
    }
    inputRef.current?.focus();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`w-full ${className}`}
      noValidate
    >
      {label && (
        <div className="mb-2 flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-white">
            <Hash className="h-3.5 w-3.5 text-accent-text" />
            {label}
          </span>
          <span
            className={`font-mono text-[11px] tabular-nums transition-colors ${
              isReady ? 'font-semibold text-stage-highlight' : 'text-slate-400'
            }`}
          >
            {isReady ? 'Ready to join' : `${cleaned.length}/${SLOT_COUNT} chars`}
          </span>
        </div>
      )}

      <div
        key={error ? `err-${errorKey}` : 'ok'}
        data-ready={isReady}
        data-error={Boolean(error)}
        data-cursor-glow
        className={`bc-code-shell overflow-hidden border bg-[#070c16]/90 backdrop-blur-xl ${
          error
            ? 'border-crimson/70'
            : isReady
              ? 'border-stage-highlight/70'
              : 'border-accent/40'
        } ${compact ? 'p-1.5' : 'p-2'}`}
      >
        <div className="relative z-10 flex items-center gap-1.5 sm:gap-2">
          <div className="relative flex min-w-0 flex-1 items-center">
            <input
              ref={inputRef}
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={8}
              value={cleaned}
              onChange={(e) => {
                const next = e.target.value
                  .toUpperCase()
                  .replace(/[^A-Z0-9]/g, '')
                  .slice(0, 8);
                setCode(next);
                if (error) setError(null);
              }}
              placeholder={compact ? 'ROOM CODE' : 'ENTER CODE (E.G. ABCD12)'}
              aria-label="Room code"
              className={`font-mono w-full bg-transparent text-base font-bold uppercase tracking-[0.22em] text-white placeholder-slate-500 focus:outline-none ${
                compact ? 'min-h-[44px] pl-3 pr-9 sm:text-sm' : 'min-h-[46px] pl-3 pr-9 sm:text-[15px]'
              }`}
            />

            {cleaned.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setCode('');
                  setError(null);
                  inputRef.current?.focus();
                }}
                aria-label="Clear room code"
                className="cursor-pointer absolute right-1 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-white/10 hover:text-white active:scale-90"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handlePaste()}
                title="Paste room code"
                aria-label="Paste room code"
                className="cursor-pointer absolute right-1 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-white/10 hover:text-accent-text active:scale-90"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="submit"
            className={`group cursor-pointer inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 sm:px-5 text-sm font-bold transition-all active:scale-95 ${
              compact ? 'min-h-[44px]' : 'min-h-[46px]'
            } ${
              isReady
                ? 'bc-cta-shimmer bg-accent text-accent-ink shadow-[0_0_20px_rgba(var(--bc-spot-rgb),0.35)] hover:bg-accent-hover'
                : 'bg-white/10 text-white hover:bg-white/18'
            }`}
          >
            <span>Join</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </button>
        </div>

        {/* Live 6-slot progress meter lighting up character by character */}
        <div
          aria-hidden="true"
          className={`relative z-10 grid grid-cols-6 gap-1.5 px-2.5 ${
            compact ? 'pb-0.5 pt-1' : 'pb-1 pt-1.5'
          }`}
        >
          {Array.from({ length: SLOT_COUNT }).map((_, i) => {
            const filled = i < cleaned.length;
            return (
              <span
                key={`${i}-${filled ? cleaned[i] : 'empty'}`}
                className={`h-[3px] rounded-full transition-colors duration-200 ${
                  filled
                    ? isReady
                      ? 'bc-slot-pop bg-stage-highlight shadow-[0_0_8px_rgba(0,255,157,0.65)]'
                      : 'bc-slot-pop bg-accent shadow-[0_0_8px_rgba(var(--bc-spot-rgb),0.65)]'
                    : 'bg-white/10'
                }`}
              />
            );
          })}
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-crimson-strong">
          {error}
        </p>
      )}
    </form>
  );
};
