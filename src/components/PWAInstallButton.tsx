import React, { useState } from 'react';
import { Download, Share, MoreVertical, X, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="Download BidCamp app"
        aria-label="Download BidCamp app"
        className={`cursor-pointer inline-flex h-9 w-9 sm:h-auto sm:w-auto sm:min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-line bg-surface text-xs font-semibold text-ink transition-colors hover:border-accent hover:text-accent-text active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          compact ? 'p-0 sm:px-2.5 sm:py-1.5' : 'p-0 sm:px-3.5 sm:py-1.5'
        }`}
      >
        <Download className="h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0" />
        <span className="hidden sm:inline">Download</span>
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4 backdrop-blur-md"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="animate-sheet-up w-full max-w-sm rounded-t-2xl border border-line bg-surface p-5 pb-sheet text-ink shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:rounded-2xl sm:p-6 sm:pb-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-input-line sm:hidden" />
            <div className="flex items-start justify-between gap-3 border-b border-subtle pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                  <Smartphone className="h-4.5 w-4.5" />
                </span>
                <div>
                  <h3 className="font-display text-2xl font-bold leading-none text-ink">
                    Install BidCamp
                  </h3>
                  <p className="mt-0.5 text-[11px] text-muted">bidcamp.ai.studio</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install guide"
                className="cursor-pointer rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-4 space-y-2.5 text-sm text-ink-soft">
                <p>Add BidCamp to your iPhone or iPad home screen for a full-screen app experience:</p>
                <ol className="space-y-2 rounded-xl border border-subtle bg-canvas p-3.5 text-xs">
                  <li className="flex items-center gap-2">
                    <Share className="h-4 w-4 shrink-0 text-accent-text" />
                    <span>
                      Tap the <strong>Share</strong> button in Safari.
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Download className="h-4 w-4 shrink-0 text-accent-text" />
                    <span>
                      Scroll down and tap <strong>Add to Home Screen</strong>.
                    </span>
                  </li>
                </ol>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5 text-sm text-ink-soft">
                <p>No download needed — you can play right in the browser, or install it as an app:</p>
                <ol className="space-y-2 rounded-xl border border-subtle bg-canvas p-3.5 text-xs">
                  <li className="flex items-center gap-2">
                    <MoreVertical className="h-4 w-4 shrink-0 text-accent-text" />
                    <span>
                      Open your browser menu (Chrome, Edge, or Android).
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Download className="h-4 w-4 shrink-0 text-accent-text" />
                    <span>
                      Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                    </span>
                  </li>
                </ol>
              </div>
            )}

            <p className="mt-3 text-[11px] text-muted">
              Opening <strong>bidcamp.ai.studio</strong> directly works on every device without installing.
            </p>

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="cursor-pointer mt-4 min-h-[42px] w-full rounded-xl bg-accent text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
