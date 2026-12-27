import React, { useState } from 'react';
import { ArrowRight, RotateCcw, Trophy, CheckCircle2, XCircle } from 'lucide-react';
import { PLAYERS } from '../data/players.ts';
import { FRANCHISE_MAP } from '../data/teams.ts';
import type { Player, TeamCode } from '../shared/types.ts';
import { ROLE_LABELS } from '../shared/types.ts';
import { playQuizCorrect, playQuizWrong } from '../utils/sound.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import { QuizDuelPanel } from './QuizDuelPanel.tsx';

interface OddOneOutViewProps {
  sessionId: string;
  displayName: string;
}

interface TriviaQuestion {
  prompt: string;
  options: Player[];
  oddPlayerId: string;
  explanation: string;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateQuestion(usedOddIds: Set<string>): TriviaQuestion {
  const builders: (() => TriviaQuestion | null)[] = [
    // Rule 1: Three played for a franchise, one never did
    () => {
      const codes = shuffle(Object.keys(FRANCHISE_MAP) as TeamCode[]);
      for (const code of codes) {
        const played = shuffle(PLAYERS.filter((p) => p.franchises.includes(code)));
        const never = shuffle(
          PLAYERS.filter((p) => !p.franchises.includes(code) && !usedOddIds.has(p.id))
        );
        if (played.length >= 3 && never.length >= 1) {
          const odd = never[0];
          const options = shuffle([...played.slice(0, 3), odd]);
          return {
            prompt: 'Which player has NEVER represented the franchise linking the other three?',
            options,
            oddPlayerId: odd.id,
            explanation: `${odd.name} never played for ${FRANCHISE_MAP[code].name}, while the other three all have.`,
          };
        }
      }
      return null;
    },
    // Rule 2: Three won an IPL title, one has not
    () => {
      const winners = shuffle(PLAYERS.filter((p) => p.wonTitle));
      const nonWinners = shuffle(PLAYERS.filter((p) => !p.wonTitle && !usedOddIds.has(p.id)));
      if (winners.length >= 3 && nonWinners.length >= 1) {
        const odd = nonWinners[0];
        const options = shuffle([...winners.slice(0, 3), odd]);
        return {
          prompt: 'Spot the player who does NOT share the IPL title milestone with the other three.',
          options,
          oddPlayerId: odd.id,
          explanation: `${odd.name} hasn't won an IPL title yet in this pool, whereas the other three are title winners.`,
        };
      }
      return null;
    },
    // Rule 3: Role outlier
    () => {
      const roles = shuffle(['BAT', 'BOWL', 'AR', 'WK'] as const);
      const majorityRole = roles[0];
      const oddRole = roles[1];
      const maj = shuffle(PLAYERS.filter((p) => p.role === majorityRole));
      const oddPool = shuffle(PLAYERS.filter((p) => p.role === oddRole && !usedOddIds.has(p.id)));
      if (maj.length >= 3 && oddPool.length >= 1) {
        const odd = oddPool[0];
        return {
          prompt: 'One player differs from the other three by primary role. Who is the odd one out?',
          options: shuffle([...maj.slice(0, 3), odd]),
          oddPlayerId: odd.id,
          explanation: `${odd.name} is listed as a ${ROLE_LABELS[odd.role]}, while the other three are ${ROLE_LABELS[majorityRole]}s.`,
        };
      }
      return null;
    },
    // Rule 4: Indian vs Overseas
    () => {
      const majorityOverseas = Math.random() > 0.5;
      const maj = shuffle(PLAYERS.filter((p) => p.overseas === majorityOverseas));
      const oddPool = shuffle(
        PLAYERS.filter((p) => p.overseas !== majorityOverseas && !usedOddIds.has(p.id))
      );
      if (maj.length >= 3 && oddPool.length >= 1) {
        const odd = oddPool[0];
        return {
          prompt: 'Who is the odd one out based on domestic vs overseas status?',
          options: shuffle([...maj.slice(0, 3), odd]),
          oddPlayerId: odd.id,
          explanation: majorityOverseas
            ? `${odd.name} is an Indian player; the other three are overseas signings.`
            : `${odd.name} is an overseas player (${odd.country}); the other three are Indian.`,
        };
      }
      return null;
    },
    // Rule 5: Orange / Purple Cap outlier
    () => {
      const capWinners = shuffle(PLAYERS.filter((p) => p.orangeCap || p.purpleCap));
      const others = shuffle(
        PLAYERS.filter((p) => !p.orangeCap && !p.purpleCap && !usedOddIds.has(p.id))
      );
      if (capWinners.length >= 3 && others.length >= 1) {
        const odd = others[0];
        return {
          prompt: 'Three of these players have won an Orange or Purple Cap. Who has not?',
          options: shuffle([...capWinners.slice(0, 3), odd]),
          oddPlayerId: odd.id,
          explanation: `${odd.name} has never won an Orange or Purple Cap, unlike the other three.`,
        };
      }
      return null;
    },
  ];

  for (const fn of shuffle(builders)) {
    const q = fn();
    if (q) return q;
  }

  return builders[0]()!;
}

const TOTAL_ROUNDS = 10;
const BEST_STREAK_KEY = 'crickauction_odd_best_v1';

export const OddOneOutView: React.FC<OddOneOutViewProps> = ({ sessionId, displayName }) => {
  const [mode, setMode] = useState<'solo' | 'duel'>('solo');
  const [round, setRound] = useState(1);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(BEST_STREAK_KEY)) || 0;
    } catch {
      return 0;
    }
  });
  const [usedIds, setUsedIds] = useState<Set<string>>(() => new Set());
  const [question, setQuestion] = useState<TriviaQuestion>(() => generateQuestion(new Set()));
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  const handlePick = (player: Player) => {
    if (pickedId || completed) return;
    setPickedId(player.id);
    if (player.id === question.oddPlayerId) {
      playQuizCorrect();
      setScore((s) => s + 1);
      setStreak((st) => {
        const next = st + 1;
        if (next > bestStreak) {
          setBestStreak(next);
          localStorage.setItem(BEST_STREAK_KEY, String(next));
        }
        return next;
      });
    } else {
      playQuizWrong();
      setStreak(0);
    }
  };

  const handleNext = () => {
    if (round >= TOTAL_ROUNDS) {
      setCompleted(true);
      return;
    }
    const nextUsed = new Set(usedIds);
    nextUsed.add(question.oddPlayerId);
    setUsedIds(nextUsed);
    setQuestion(generateQuestion(nextUsed));
    setPickedId(null);
    setRound((r) => r + 1);
  };

  const handleRestart = () => {
    const empty = new Set<string>();
    setUsedIds(empty);
    setRound(1);
    setScore(0);
    setStreak(0);
    setPickedId(null);
    setCompleted(false);
    setQuestion(generateQuestion(empty));
  };

  return (
    <main className="mx-auto max-w-[820px] px-4 pb-24 pt-7 sm:px-8 sm:pt-10 md:pb-20">
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-xs font-medium text-[#F59E0B]">Mini-Game · 10-Round Challenge</div>
          <h1 className="font-display mt-1 text-4xl font-bold tracking-wide text-[#F8FAFC] sm:text-5xl">
            Odd One Out
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            Find the one player who breaks the hidden franchise, role, or trophy connection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <div className="flex items-center rounded-lg bg-[#111A2E] p-1 border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setMode('solo')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'solo'
                  ? 'bg-[#F59E0B] text-[#0B1120]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Solo Run
            </button>
            <button
              type="button"
              onClick={() => setMode('duel')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'duel'
                  ? 'bg-[#F59E0B] text-[#0B1120]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              1v1 Live Duel
            </button>
          </div>
          {mode === 'solo' && (
            <button
              type="button"
              onClick={handleRestart}
              className="cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.12] px-3.5 py-2 text-xs font-semibold text-[#CBD5E1] transition-colors hover:bg-white/[0.05]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restart
            </button>
          )}
        </div>
      </div>

      {mode === 'duel' ? (
        <div className="mt-6">
          <QuizDuelPanel sessionId={sessionId} displayName={displayName} />
        </div>
      ) : (
        <>
          {/* HUD */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/[0.08] bg-[#111A2E] px-5 py-3.5 text-sm">
        <div className="flex items-center gap-6">
          <div>
            <span className="text-xs text-[#94A3B8]">Round </span>
            <span className="tabular-nums font-mono font-semibold text-[#F8FAFC]">
              {round}/{TOTAL_ROUNDS}
            </span>
          </div>
          <div>
            <span className="text-xs text-[#94A3B8]">Score </span>
            <span className="tabular-nums font-mono font-semibold text-[#10B981]">{score}</span>
          </div>
          <div>
            <span className="text-xs text-[#94A3B8]">Streak </span>
            <span className="tabular-nums font-mono font-semibold text-[#F59E0B]">{streak}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
          <Trophy className="h-3.5 w-3.5 text-[#F59E0B]" />
          <span>
            Best Streak <strong className="font-mono text-[#F8FAFC]">{bestStreak}</strong>
          </span>
        </div>
      </div>

      {completed ? (
        <div className="mt-8 rounded-xl border border-white/[0.1] bg-[#111A2E] p-10 text-center">
          <Trophy className="mx-auto h-10 w-10 text-[#F59E0B]" />
          <h2 className="font-display mt-4 text-4xl font-bold text-[#F8FAFC]">
            You scored {score} / {TOTAL_ROUNDS}
          </h2>
          <p className="mt-2 text-sm text-[#94A3B8]">
            {score >= 8
              ? 'Scout-level franchise knowledge.'
              : score >= 5
                ? 'Solid read on IPL rosters and records.'
                : 'Warm up with another run before your next Mega Auction.'}
          </p>
          <button
            type="button"
            onClick={handleRestart}
            className="cursor-pointer mt-7 rounded-md bg-[#F59E0B] px-6 py-3 text-sm font-semibold text-[#0B1120] hover:bg-[#FBBF24]"
          >
            Play Again
          </button>
        </div>
      ) : (
        <section className="mt-8 rounded-xl border border-white/[0.08] bg-[#111A2E] p-6 sm:p-8">
          <h2 className="font-display text-2xl font-bold leading-snug text-[#F8FAFC] sm:text-3xl">
            {question.prompt}
          </h2>

          <div className="mt-6 grid gap-3.5 sm:grid-cols-2">
            {question.options.map((player) => {
              const isPicked = pickedId === player.id;
              const isOdd = player.id === question.oddPlayerId;
              const showResult = pickedId !== null;

              let borderClass = 'border-white/[0.1] bg-[#0B1120] hover:border-[#F59E0B]/70';
              if (showResult) {
                if (isOdd) borderClass = 'border-[#10B981] bg-[#10B981]/12';
                else if (isPicked) borderClass = 'border-[#EF4444] bg-[#EF4444]/12';
                else borderClass = 'border-white/[0.05] bg-[#0B1120]/50 opacity-70';
              }

              return (
                <button
                  key={player.id}
                  type="button"
                  disabled={showResult}
                  onClick={() => handlePick(player)}
                  className={`cursor-pointer flex min-h-[96px] flex-col items-start justify-center rounded-lg border p-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] disabled:cursor-default ${borderClass}`}
                >
                  <div className="flex w-full items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <PlayerAvatar
                        playerId={player.id}
                        name={player.name}
                        role={player.role}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-display text-2xl font-bold text-[#F8FAFC]">
                          {player.name}
                        </div>
                        <div className="mt-0.5 text-xs text-[#94A3B8]">
                          {showResult
                            ? `${player.country} · ${ROLE_LABELS[player.role]} · ${player.franchises.join(', ')}`
                            : 'Tap to select'}
                        </div>
                      </div>
                    </div>
                    {showResult && isOdd && (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-[#10B981]" />
                    )}
                    {showResult && isPicked && !isOdd && (
                      <XCircle className="h-5 w-5 shrink-0 text-[#EF4444]" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {pickedId && (
            <div className="mt-6 flex flex-col gap-4 border-t border-white/[0.08] pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-[#CBD5E1]">{question.explanation}</p>
              <button
                type="button"
                onClick={handleNext}
                className="cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-[#F59E0B] px-5 py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#FBBF24]"
              >
                {round >= TOTAL_ROUNDS ? 'See Final Score' : 'Next Round'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </section>
      )}
        </>
      )}
    </main>
  );
};
