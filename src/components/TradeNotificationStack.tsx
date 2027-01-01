import React from 'react';
import { ArrowLeftRight, Check, X } from 'lucide-react';
import { FRANCHISE_MAP } from '../data/teams.ts';
import { formatCompactCurrency, type TeamCode, type TradeNotice } from '../shared/types.ts';
import { TeamCrest } from './TeamCrest.tsx';

interface TradeNotificationStackProps {
  notices: TradeNotice[];
  onAccept: (notice: TradeNotice) => void;
  onReject: (notice: TradeNotice) => void;
  onOpenDesk: (partnerCode?: TeamCode) => void;
  onDismiss: (noticeId: string) => void;
}

export const TradeNotificationStack: React.FC<TradeNotificationStackProps> = ({
  notices,
  onAccept,
  onReject,
  onOpenDesk,
  onDismiss,
}) => {
  if (notices.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed left-3 right-3 top-16 z-50 flex flex-col gap-2.5 sm:left-auto sm:right-5 sm:top-20 sm:w-[400px]"
    >
      {notices.map((notice) => {
        const isIncoming = notice.kind === 'INCOMING';
        const isAccepted = notice.kind === 'ACCEPTED';
        const counterpartyCode = isIncoming ? notice.fromTeam : notice.toTeam;
        const counterparty = FRANCHISE_MAP[counterpartyCode];
        const cashAbs = Math.abs(notice.cashFromSenderLakhs);

        return (
          <div
            key={notice.id}
            className={`bc-toast-in pointer-events-auto rounded-2xl border bg-surface/98 p-4 shadow-[0_18px_48px_rgba(0,0,0,0.68)] backdrop-blur-xl ${
              isIncoming
                ? 'border-gold/55'
                : isAccepted
                  ? 'border-accent/45'
                  : 'border-crimson/45'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <TeamCrest teamCode={counterpartyCode} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <ArrowLeftRight
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isIncoming
                          ? 'text-gold'
                          : isAccepted
                            ? 'text-accent-text'
                            : 'text-crimson'
                      }`}
                    />
                    <span
                      className={
                        isIncoming
                          ? 'text-gold'
                          : isAccepted
                            ? 'text-accent-text'
                            : 'text-crimson-strong'
                      }
                    >
                      {isIncoming
                        ? `Trade Offer from ${counterpartyCode}`
                        : isAccepted
                          ? `Deal Accepted by ${counterpartyCode}`
                          : `Offer Declined by ${counterpartyCode}`}
                    </span>
                  </div>
                  <p className="truncate text-xs text-muted">{counterparty.name}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onDismiss(notice.id)}
                aria-label="Dismiss trade alert"
                className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border border-line bg-canvas px-3 py-2.5 text-xs">
              <div className="min-w-0">
                <div className="text-[11px] text-muted">
                  {isIncoming ? `${notice.fromTeam} sends` : 'You sent'}
                </div>
                <div className="truncate font-semibold text-ink">{notice.offerPlayerName}</div>
                {notice.cashFromSenderLakhs > 0 && (
                  <div className="font-mono text-[11px] text-accent-text tabular-nums">
                    + {formatCompactCurrency(cashAbs)}
                  </div>
                )}
              </div>

              <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-muted" />

              <div className="min-w-0 text-right">
                <div className="text-[11px] text-muted">
                  {isIncoming ? 'You send' : `${notice.toTeam} sends`}
                </div>
                <div className="truncate font-semibold text-ink">
                  {notice.requestPlayerName ?? 'All-cash deal'}
                </div>
                {notice.cashFromSenderLakhs < 0 && (
                  <div className="font-mono text-[11px] text-gold tabular-nums">
                    + {formatCompactCurrency(cashAbs)}
                  </div>
                )}
              </div>
            </div>

            {notice.note && (
              <p className="mt-2 truncate text-[11px] text-muted">{notice.note}</p>
            )}

            {isIncoming && (
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onAccept(notice)}
                  className="cursor-pointer inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Accept</span>
                </button>
                <button
                  type="button"
                  onClick={() => onReject(notice)}
                  className="cursor-pointer min-h-[40px] flex-1 rounded-xl border border-input-line bg-surface-alt px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-subtle"
                >
                  Decline
                </button>
                <button
                  type="button"
                  onClick={() => onOpenDesk(notice.fromTeam)}
                  className="cursor-pointer min-h-[40px] rounded-xl px-2.5 py-2 text-xs font-semibold text-accent-text hover:bg-accent-soft"
                >
                  Open Desk
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
