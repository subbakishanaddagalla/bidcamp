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
      <section className="mt-8 rounded-xl border border-white/[0.08] bg-[#111A2E] p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F59E0B]">
              <Users className="h-3.5 w-3.5" />
              <span>Real-Time 1v1 Duel</span>
            </div>
            <h2 className="font-display mt-1 text-3xl font-bold text-[#F8FAFC]">
              Challenge a Friend Head-to-Head
            </h2>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Share a duel code for an 8-round synced Odd One Out race.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCreateDuel}
              className="cursor-pointer whitespace-nowrap rounded-md bg-[#F59E0B] px-4 py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#FBBF24]"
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
                className="font-mono w-28 rounded-md border border-white/[0.12] bg-[#0B1120] px-3 py-2 text-base sm:text-sm uppercase tracking-wider text-white placeholder-[#64748B] focus:border-[#F59E0B] focus:outline-none"
              />
              <button
                type="submit"
                className="cursor-pointer rounded-md border border-white/[0.15] px-3.5 py-2 text-sm font-medium text-[#CBD5E1] hover:border-[#F59E0B] hover:text-[#F59E0B]"
              >
                Join
              </button>
            </form>
          </div>
        </div>
        {error && <p className="mt-3 text-xs text-[#EF4444]">{error}</p>}
      </section>
    );
  }

  const me = duel.players.find((p) => p.sessionId === sessionId);
  const currentQ = duel.questions[duel.currentIndex];
  const isHost = duel.hostSessionId === sessionId;
  const alreadyAnswered = Boolean(me?.answeredIndices.includes(duel.currentIndex));

  return (
    <section className="mt-8 rounded-xl border border-[#F59E0B]/35 bg-[#111A2E] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-3">
          <span className="font-display text-2xl font-bold text-[#F8FAFC]">1v1 Quiz Duel</span>
          <button
            type="button"
            onClick={handleCopy}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2.5 py-1 font-mono text-xs font-semibold text-[#F59E0B]"
          >
            {duel.duelId}
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div className="flex items-center gap-4 text-sm">
          {duel.players.map((p) => (
            <div key={p.sessionId} className="font-semibold text-[#CBD5E1]">
              {p.name}:{' '}
              <span className="tabular-nums font-mono text-[#F59E0B]">{p.score}</span>
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              wsRef.current?.close();
              setDuel(null);
            }}
            className="cursor-pointer text-xs text-[#94A3B8] hover:text-white"
          >
            Exit
          </button>
        </div>
      </div>

      {duel.phase === 'WAITING' && (
        <div className="py-10 text-center">
          <p className="text-sm text-[#CBD5E1]">
            {duel.players.length}/2 players connected. Share code{' '}
            <strong className="font-mono text-[#F59E0B]">{duel.duelId}</strong> or start right now.
          </p>
          <button
            type="button"
            onClick={() => send({ type: 'duel:start' })}
            className="cursor-pointer mt-5 rounded-md bg-[#F59E0B] px-6 py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#FBBF24]"
          >
            Start Duel
          </button>
        </div>
      )}

      {duel.phase === 'PLAYING' && currentQ && (
        <div className="mt-5">
          <div className="text-xs text-[#94A3B8]">
            Question {duel.currentIndex + 1} of {duel.questions.length}
          </div>
          <h3 className="font-display mt-1 text-2xl font-bold text-[#F8FAFC]">{currentQ.prompt}</h3>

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
                  className={`cursor-pointer flex items-center gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                    show
                      ? isOdd
                        ? 'border-[#10B981] bg-[#10B981]/12'
                        : isPicked
                          ? 'border-[#EF4444] bg-[#EF4444]/12'
                          : 'border-white/[0.06] bg-[#0B1120] opacity-60'
                      : 'border-white/[0.1] bg-[#0B1120] hover:border-[#F59E0B]'
                  }`}
                >
                  <PlayerAvatar playerId={p.id} name={p.name} role={p.role} size="md" />
                  <div>
                    <div className="font-display text-xl font-bold text-[#F8FAFC]">{p.name}</div>
                    {show && (
                      <div className="text-xs text-[#94A3B8]">
                        {p.country} · {ROLE_LABELS[p.role]}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {(alreadyAnswered || pickedId) && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
              <p className="text-xs text-[#CBD5E1]">{currentQ.explanation}</p>
              {isHost || duel.players.length === 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setPickedId(null);
                    send({ type: 'duel:next' });
                  }}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-md bg-[#F59E0B] px-4 py-2 text-xs font-semibold text-[#0B1120]"
                >
                  Next
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <span className="text-xs text-[#F59E0B]">Waiting for host...</span>
              )}
            </div>
          )}
        </div>
      )}

      {duel.phase === 'FINISHED' && (
        <div className="py-8 text-center">
          <Trophy className="mx-auto h-9 w-9 text-[#F59E0B]" />
          <h3 className="font-display mt-3 text-3xl font-bold text-[#F8FAFC]">
            {(() => {
              const sorted = [...duel.players].sort((a, b) => b.score - a.score);
              if (sorted.length >= 2 && sorted[0].score === sorted[1].score) return 'Tie Game!';
              return `${sorted[0]?.name ?? 'Winner'} Wins!`;
            })()}
          </h3>
          <div className="mt-3 flex justify-center gap-6 text-sm text-[#CBD5E1]">
            {[...duel.players]
              .sort((a, b) => b.score - a.score)
              .map((p) => (
                <div key={p.sessionId}>
                  {p.name}: <strong className="font-mono text-[#F59E0B]">{p.score}</strong>/
                  {duel.questions.length}
                </div>
              ))}
          </div>
          <button
            type="button"
            onClick={handleCreateDuel}
            className="cursor-pointer mt-6 inline-flex items-center gap-1.5 rounded-md bg-[#F59E0B] px-5 py-2.5 text-sm font-semibold text-[#0B1120]"
          >
            <RotateCcw className="h-4 w-4" />
            New Duel
          </button>
        </div>
      )}
    </section>
  );
};
