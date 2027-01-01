import React, { useEffect } from 'react';
import { Mic, Volume2, X } from 'lucide-react';
import {
  AUCTIONEER_VOICE_PROFILES,
  detectVoiceGender,
  type AuctioneerVoiceProfileId,
} from '../utils/auctioneerVoice.ts';

interface VoiceMenuPanelProps {
  open: boolean;
  voices: SpeechSynthesisVoice[];
  selectedVoiceURI: string;
  selectedProfileId: AuctioneerVoiceProfileId;
  onSelectVoice: (uri: string) => void;
  onSelectProfile: (profileId: AuctioneerVoiceProfileId) => void;
  onPreview: () => void;
  onClose: () => void;
}

export const VoiceMenuPanel: React.FC<VoiceMenuPanelProps> = ({
  open,
  voices,
  selectedVoiceURI,
  selectedProfileId,
  onSelectVoice,
  onSelectProfile,
  onPreview,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-md sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up relative max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 pb-sheet shadow-[0_24px_64px_rgba(0,0,0,0.75)] sm:rounded-2xl sm:p-6 sm:pb-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
          style={{
            background: 'linear-gradient(90deg, transparent, var(--bc-accent, #00f0ff), transparent)',
          }}
        />

        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-input-line sm:hidden" />

        <div className="flex items-center justify-between gap-2 border-b border-subtle pb-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
              <Mic className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-ink">Auctioneer Voices</h3>
              <p className="truncate text-[11px] text-muted">
                6 commentary styles · {voices.length} device voice{voices.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onPreview}
              className="cursor-pointer inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-accent/35 bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent-text transition-colors hover:bg-accent/20"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Test</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close voice settings"
              className="cursor-pointer flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-ink sm:h-9 sm:w-9"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Section 1: 6 Distinct Auctioneer Styles */}
        <div className="mt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            1. Auctioneer Persona
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {AUCTIONEER_VOICE_PROFILES.map((profile) => {
              const active = selectedProfileId === profile.id;
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => onSelectProfile(profile.id)}
                  className={`cursor-pointer flex min-h-[58px] flex-col justify-center rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line bg-canvas text-ink-soft hover:border-input-line hover:text-ink'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-xs font-bold text-ink">{profile.name}</span>
                    <span className="shrink-0 whitespace-nowrap text-[10px] font-medium text-muted">
                      {profile.preferredGender === 'female' ? 'Female' : 'Male'}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-muted">{profile.tagline}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 2: System / Browser Voice Engine */}
        <div className="mt-5 border-t border-subtle pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              2. Device Voice Engine
            </span>
            {selectedVoiceURI && (
              <button
                type="button"
                onClick={() => onSelectVoice('')}
                className="cursor-pointer whitespace-nowrap text-[11px] font-semibold text-accent-text hover:underline"
              >
                Reset to Auto
              </button>
            )}
          </div>

          <div className="mt-2.5 max-h-52 space-y-1 overflow-y-auto pr-1">
            <button
              type="button"
              onClick={() => onSelectVoice('')}
              className={`cursor-pointer flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                !selectedVoiceURI
                  ? 'bg-accent/15 font-semibold text-accent-text'
                  : 'text-ink-soft hover:bg-canvas hover:text-ink'
              }`}
            >
              <span className="truncate">Auto (Best match for selected persona)</span>
              <span className="shrink-0 whitespace-nowrap font-mono text-[10px] opacity-75">
                Smart
              </span>
            </button>

            {voices.length === 0 ? (
              <p className="px-2 py-2.5 text-xs text-muted">
                Using your browser&apos;s default synthesizer tuned to the selected persona.
              </p>
            ) : (
              voices.map((v) => {
                const active = selectedVoiceURI === v.voiceURI;
                const gender = detectVoiceGender(v);
                return (
                  <button
                    key={v.voiceURI}
                    type="button"
                    onClick={() => onSelectVoice(v.voiceURI)}
                    className={`cursor-pointer flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'bg-accent/15 font-semibold text-accent-text'
                        : 'text-ink-soft hover:bg-canvas hover:text-ink'
                    }`}
                  >
                    <span className="truncate">{v.name}</span>
                    <span className="shrink-0 whitespace-nowrap font-mono text-[10px] opacity-75">
                      {v.lang}
                      {gender !== 'neutral' ? ` · ${gender === 'female' ? 'F' : 'M'}` : ''}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
