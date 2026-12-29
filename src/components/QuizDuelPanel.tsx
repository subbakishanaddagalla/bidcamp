import React, { useEffect, useRef, useState } from 'react';
import { Copy, Check, Users, Trophy, ArrowRight, RotateCcw } from 'lucide-react';
import { PLAYER_MAP } from '../data/players.ts';
import { ROLE_LABELS, type ClientToServerMessage, type DuelRoomState, type ServerToClientMessage } from '../shared/types.ts';
import { playQuizCorrect, playQuizWrong } from '../utils/sound.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';

interface QuizDuelPanelProps {
  sessionId: string;
  displayName: string;
}

export const QuizDuelPanel: React.FC<QuizDuelPanelProps> = ({ sessionId, displayName }) => {
  const [duel, setDuel] = useState<DuelRoomState | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  const connectDuel = (code: string) => {
    if (wsRef.current) {
      wsRef.current.close();
    }
    setError(null);
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'duel:join',
          duelId: code,
          sessionId,
          displayName,
        } satisfies ClientToServerMessage)
      );
    };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data as string) as ServerToClientMessage;
        if (msg.type === 'duel:state' && msg.duelState) {
          setDuel((prev) => {
            if (prev && prev.currentIndex !== msg.duelState!.currentIndex) {
              setPickedId(null);
            }
            return msg.duelState!;
          });
        } else if (msg.type === 'room:error' && msg.error) {
          setError(msg.error);
        }
      } catch {
        // ignore
      }
    };
  };

  const handleCreateDuel = async () => {
    setError(null);
    const res = await fetch('/api/duels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hostSessionId: sessionId }),
    });
    if (!res.ok) {
      setError('Could not create duel room.');
      return;
    }
    const data = (await res.json()) as { duelId: string };
    connectDuel(data.duelId);
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    connectDuel(cleaned);
  };

  const send = (msg: ClientToServerMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  };

  const handleCopy = async () => {
    if (!duel) return;
    try {
      await navigator.clipboard.writeText(duel.duelId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (!duel) {
    return (
      <section className="mt-6 rounded-2xl bg-surface p-6 shadow-[0_2px_12px_rgba(18,24,22,0.06)]">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent-text">
              <Users className="h-3.5 w-3.5" />
              <span>Real-Time 1v1 Duel</span>
            </div>
            <h2 className="font-display mt-1 text-3xl font-bold text-ink">
              Challenge a Friend Head-to-Head
            </h2>
            <p className="mt-1 text-sm text-muted">
              Share a duel code for an 8-round synced Odd One Out race.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCreateDuel}
              className="cursor-pointer whitespace-nowrap rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              Create 1v1 Duel
            </button>
            <form onSubmit={handleJoin} className="flex items-center gap-2">
              <input
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Duel code"
                className="font-mono w-28 rounded-lg border border-input-line bg-canvas px-3 py-2 text-base sm:text-sm uppercase tracking-wider text-ink placeholder-placeholder focus:border-accent focus:bg-surface focus:outline-none"
              />
              <button
                type="submit"
                className="cursor-pointer rounded-lg border border-input-line bg-surface px-3.5 py-2 text-sm font-semibold text-ink transition-colors hover:bg-subtle"
              >
                Join
              </button>
            </form>
          </div>
        </div>
        {error && <p className="mt-3 text-xs font-medium text-crimson">{error}</p>}
      </section>
    );
  }

  const me = duel.players.find((p) => p.sessionId === sessionId);
  const currentQ = duel.questions[duel.currentIndex];
  const isHost = duel.hostSessionId === sessionId;
  const alreadyAnswered = Boolean(me?.answeredIndices.includes(duel.currentIndex));

  return (
    <section className="mt-6 rounded-2xl bg-surface p-6 shadow-[0_2px_12px_rgba(18,24,22,0.06)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle pb-4">
        <div className="flex items-center gap-3">
          <span className="font-display text-2xl font-bold text-ink">1v1 Quiz Duel</span>
          <button
            type="button"
            onClick={handleCopy}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-subtle px-2.5 py-1 font-mono text-xs font-bold text-ink transition-colors hover:bg-subtle-hover"
          >
            {duel.duelId}
            {copied ? <Check className="h-3.5 w-3.5 text-accent-text" /> : <Copy className="h-3.5 w-3.5 text-muted" />}
          </button>
        </div>

        <div className="flex items-center gap-4 text-sm">
          {duel.players.map((p) => (
            <div key={p.sessionId} className="font-semibold text-ink">
              {p.name}:{' '}
              <span className="tabular-nums font-mono text-accent-text">{p.score}</span>
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              wsRef.current?.close();
              setDuel(null);
            }}
            className="cursor-pointer text-xs font-medium text-muted hover:text-ink"
          >
            Exit
          </button>
        </div>
      </div>

      {duel.phase === 'WAITING' && (
        <div className="py-10 text-center">
          <p className="text-sm text-muted">
            {duel.players.length}/2 players connected. Share code{' '}
            <strong className="font-mono text-ink">{duel.duelId}</strong> or start right now.
          </p>
          <button
            type="button"
            onClick={() => send({ type: 'duel:start' })}
            className="cursor-pointer mt-5 rounded-lg bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
          >
            Start Duel
          </button>
        </div>
      )}

      {duel.phase === 'PLAYING' && currentQ && (
        <div className="mt-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted">
            Question {duel.currentIndex + 1} of {duel.questions.length}
          </div>
          <h3 className="font-display mt-1 text-2xl font-bold text-ink">{currentQ.prompt}</h3>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {currentQ.optionIds.map((pid) => {
              const p = PLAYER_MAP[pid];
              if (!p) return null;
              const isOdd = pid === currentQ.oddPlayerId;
              const isPicked = pickedId === pid;
              const show = alreadyAnswered || pickedId !== null;
              return (
                <button
                  key={pid}
                  type="button"
                  disabled={show}
                  onClick={() => {
                    setPickedId(pid);
                    if (isOdd) playQuizCorrect();
                    else playQuizWrong();
                    send({
                      type: 'duel:answer',
                      questionIndex: duel.currentIndex,
                      playerId: pid,
                    });
                  }}
                  className={`cursor-pointer flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    show
                      ? isOdd
                        ? 'border-accent bg-accent-soft'
                        : isPicked
                          ? 'border-crimson bg-crimson-soft'
                          : 'border-subtle bg-canvas opacity-60'
                      : 'border-line bg-surface-alt hover:border-accent hover:bg-surface'
                  }`}
                >
                  <PlayerAvatar playerId={p.id} name={p.name} role={p.role} size="md" />
                  <div>
                    <div className="font-display text-xl font-bold text-ink">{p.name}</div>
                    {show && (
                      <div className="text-xs text-muted">
                        {p.country} · {ROLE_LABELS[p.role]}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {(alreadyAnswered || pickedId) && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-subtle pt-4">
              <p className="text-xs text-ink">{currentQ.explanation}</p>
              {isHost || duel.players.length === 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setPickedId(null);
                    send({ type: 'duel:next' });
                  }}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                >
                  Next
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <span className="text-xs font-semibold text-gold">Waiting for host...</span>
              )}
            </div>
          )}
        </div>
      )}

      {duel.phase === 'FINISHED' && (
        <div className="py-8 text-center">
          <Trophy className="mx-auto h-9 w-9 text-gold" />
          <h3 className="font-display mt-3 text-3xl font-bold text-ink">
            {(() => {
              const sorted = [...duel.players].sort((a, b) => b.score - a.score);
              if (sorted.length >= 2 && sorted[0].score === sorted[1].score) return 'Tie Game!';
              return `${sorted[0]?.name ?? 'Winner'} Wins!`;
            })()}
          </h3>
          <div className="mt-3 flex justify-center gap-6 text-sm text-muted">
            {[...duel.players]
              .sort((a, b) => b.score - a.score)
              .map((p) => (
                <div key={p.sessionId}>
                  {p.name}: <strong className="font-mono text-accent-text">{p.score}</strong>/
                  {duel.questions.length}
                </div>
              ))}
          </div>
          <button
            type="button"
            onClick={handleCreateDuel}
            className="cursor-pointer mt-6 inline-flex items-center gap-1.5 rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
          >
            <RotateCcw className="h-4 w-4" />
            New Duel
          </button>
        </div>
      )}
    </section>
  );
};
