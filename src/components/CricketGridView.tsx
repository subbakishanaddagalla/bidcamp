import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, X, Eye, Trophy } from 'lucide-react';
import { PLAYERS } from '../data/players.ts';
import { FRANCHISE_MAP } from '../data/teams.ts';
import type { Player, TeamCode } from '../shared/types.ts';
import { playQuizCorrect, playQuizWrong } from '../utils/sound.ts';
import { TeamCrest } from './TeamCrest.tsx';
import { PlayerAvatar } from './PlayerAvatar.tsx';

interface GridClue {
  id: string;
  label: string;
  teamCode?: TeamCode;
  matches: (p: Player) => boolean;
}

const FRANCHISE_CLUES: GridClue[] = (
  ['RCB', 'MI', 'CSK', 'KKR', 'SRH', 'RR', 'DC', 'PBKS', 'GT', 'LSG'] as TeamCode[]
).map((code) => ({
  id: `team-${code}`,
  label: FRANCHISE_MAP[code].name,
  teamCode: code,
  matches: (p: Player) => p.franchises.includes(code),
}));

const TRAIT_CLUES: GridClue[] = [
  { id: 'os', label: 'Overseas Player', matches: (p) => p.overseas },
  { id: 'ind', label: 'Indian Player', matches: (p) => !p.overseas },
  { id: 'title', label: 'IPL Title Winner', matches: (p) => Boolean(p.wonTitle) },
  { id: 'wk', label: 'Wicketkeeper', matches: (p) => p.role === 'WK' },
  { id: 'ar', label: 'All-Rounder', matches: (p) => p.role === 'AR' },
  { id: 'bowl', label: 'Specialist Bowler', matches: (p) => p.role === 'BOWL' },
  { id: 'bat', label: 'Specialist Batter', matches: (p) => p.role === 'BAT' },
  { id: 'cap', label: 'IPL Captain', matches: (p) => Boolean(p.captain) },
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface GeneratedGrid {
  rows: GridClue[];
  cols: GridClue[];
}

function generateSolvableGrid(): GeneratedGrid {
  // Always ensure all 9 cells have at least 1 valid distinct player match
  for (let attempt = 0; attempt < 250; attempt++) {
    const rows = shuffle(FRANCHISE_CLUES).slice(0, 3);
    const remainingFranchises = FRANCHISE_CLUES.filter((f) => !rows.some((r) => r.id === f.id));
    const useTraits = attempt % 2 === 0;
    const colPool = useTraits
      ? [...shuffle(remainingFranchises).slice(0, 2), ...shuffle(TRAIT_CLUES).slice(0, 1)]
      : shuffle(remainingFranchises).slice(0, 3);
    const cols = shuffle(colPool);

    let allValid = true;
    for (const r of rows) {
      for (const c of cols) {
        const count = PLAYERS.filter((p) => r.matches(p) && c.matches(p)).length;
        if (count === 0) {
          allValid = false;
          break;
        }
      }
      if (!allValid) break;
    }

    if (allValid) {
      return { rows, cols };
    }
  }

  // Deterministic guaranteed-solvable fallback
  return {
    rows: [FRANCHISE_CLUES[0], FRANCHISE_CLUES[1], FRANCHISE_CLUES[2]], // RCB, MI, CSK
    cols: [TRAIT_CLUES[1], TRAIT_CLUES[2], TRAIT_CLUES[0]], // Indian, Title Winner, Overseas
  };
}

interface CellState {
  playerId: string | null;
  wrongFlash?: boolean;
}

const GRID_STATS_KEY = 'crickauction_grid_stats_v1';

interface GridStats {
  gridsWon: number;
  bestScore: number;
}

function loadGridStats(): GridStats {
  try {
    const raw = localStorage.getItem(GRID_STATS_KEY);
    if (raw) return JSON.parse(raw) as GridStats;
  } catch {
    // ignore
  }
  return { gridsWon: 0, bestScore: 0 };
}

export const CricketGridView: React.FC = () => {
  const [grid, setGrid] = useState<GeneratedGrid>(() => generateSolvableGrid());
  const [cells, setCells] = useState<CellState[]>(() =>
    Array.from({ length: 9 }, () => ({ playerId: null }))
  );
  const [guessesLeft, setGuessesLeft] = useState(9);
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [stats, setStats] = useState<GridStats>(loadGridStats);

  const solvedCount = cells.filter((c) => c.playerId !== null).length;
  const usedPlayerIds = useMemo(
    () => new Set(cells.map((c) => c.playerId).filter((id): id is string => Boolean(id))),
    [cells]
  );

  const finished = solvedCount === 9 || guessesLeft === 0 || revealed;

  useEffect(() => {
    if (solvedCount === 9 && !revealed) {
      setStats((prev) => {
        const next = {
          gridsWon: prev.gridsWon + 1,
          bestScore: Math.max(prev.bestScore, 9),
        };
        localStorage.setItem(GRID_STATS_KEY, JSON.stringify(next));
        return next;
      });
    }
  }, [solvedCount, revealed]);

  const handleNewGrid = () => {
    setGrid(generateSolvableGrid());
    setCells(Array.from({ length: 9 }, () => ({ playerId: null })));
    setGuessesLeft(9);
    setSelectedCell(null);
    setQuery('');
    setRevealed(false);
    setFeedback(null);
  };

  const handleGuess = (player: Player) => {
    if (selectedCell === null || finished) return;
    if (usedPlayerIds.has(player.id)) {
      setFeedback(`${player.name} is already placed in another square.`);
      return;
    }

    const r = Math.floor(selectedCell / 3);
    const c = selectedCell % 3;
    const rowClue = grid.rows[r];
    const colClue = grid.cols[c];
    const isMatch = rowClue.matches(player) && colClue.matches(player);

    setGuessesLeft((g) => Math.max(0, g - 1));
    setSelectedCell(null);
    setQuery('');

    if (isMatch) {
      playQuizCorrect();
      setCells((prev) =>
        prev.map((cell, idx) => (idx === selectedCell ? { playerId: player.id } : cell))
      );
      setFeedback(`Correct! ${player.name} matches ${rowClue.label} & ${colClue.label}.`);
      setStats((prev) => {
        const next = {
          ...prev,
          bestScore: Math.max(prev.bestScore, solvedCount + 1),
        };
        localStorage.setItem(GRID_STATS_KEY, JSON.stringify(next));
        return next;
      });
    } else {
      playQuizWrong();
      setCells((prev) =>
        prev.map((cell, idx) => (idx === selectedCell ? { ...cell, wrongFlash: true } : cell))
      );
      setTimeout(() => {
        setCells((prev) =>
          prev.map((cell, idx) => (idx === selectedCell ? { ...cell, wrongFlash: false } : cell))
        );
      }, 450);
      setFeedback(`Not a match: ${player.name} doesn't fit both clues.`);
    }
  };

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? PLAYERS.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.country.toLowerCase().includes(q)
        )
      : PLAYERS.slice(0, 14);
    return list.slice(0, 14);
  }, [query]);

  const activeRow = selectedCell !== null ? grid.rows[Math.floor(selectedCell / 3)] : null;
  const activeCol = selectedCell !== null ? grid.cols[selectedCell % 3] : null;

  return (
    <main className="mx-auto max-w-[960px] px-3 pb-24 pt-7 sm:px-8 sm:pt-10 md:pb-20">
      <div className="flex flex-col gap-5 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-xs font-medium text-[#F59E0B]">Mini-Game · 3×3 IPL Trivia</div>
          <h1 className="font-display mt-1 text-4xl font-bold tracking-wide text-[#F8FAFC] sm:text-5xl">
            Cricket Grid
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            Name a cricketer matching both the row and column clues. Each player can only be used
            once.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setRevealed(true)}
            disabled={finished}
            className="cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.12] px-3.5 py-2 text-xs font-semibold text-[#CBD5E1] transition-colors hover:bg-white/[0.05] disabled:opacity-40"
          >
            <Eye className="h-3.5 w-3.5" />
            Reveal Answers
          </button>
          <button
            type="button"
            onClick={handleNewGrid}
            className="cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#F59E0B] px-4 py-2 text-xs font-semibold text-[#0B1120] transition-colors hover:bg-[#FBBF24]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            New Grid
          </button>
        </div>
      </div>

      {/* Stats Strip */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/[0.08] bg-[#111A2E] px-5 py-3.5 text-sm">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <span className="text-xs text-[#94A3B8]">Solved </span>
            <span className="tabular-nums font-mono font-semibold text-[#10B981]">
              {solvedCount}/9
            </span>
          </div>
          <div>
            <span className="text-xs text-[#94A3B8]">Guesses Left </span>
            <span
              className={`tabular-nums font-mono font-semibold ${
                guessesLeft <= 2 ? 'text-[#EF4444]' : 'text-[#F59E0B]'
              }`}
            >
              {guessesLeft}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
            <Trophy className="h-3.5 w-3.5 text-[#F59E0B]" />
            <span>
              Best <strong className="font-mono text-[#F8FAFC]">{stats.bestScore}/9</strong> · Won{' '}
              <strong className="font-mono text-[#F8FAFC]">{stats.gridsWon}</strong>
            </span>
          </div>
        </div>

        {feedback && (
          <span
            className={`text-xs font-medium ${
              feedback.startsWith('Correct') ? 'text-[#10B981]' : 'text-[#F59E0B]'
            }`}
          >
            {feedback}
          </span>
        )}
      </div>

      {/* 3x3 Board (fits cleanly on 375px phones without scrolling) */}
      <div className="mt-5">
        <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
          {/* Corner */}
          <div className="flex items-center justify-center rounded-lg border border-white/[0.06] bg-[#0B1120] p-1.5 sm:p-4 text-center">
            <span className="font-display text-xs sm:text-lg font-bold text-[#64748B] leading-tight">
              IPL GRID
            </span>
          </div>

          {/* Column headers */}
          {grid.cols.map((col) => (
            <div
              key={col.id}
              className="flex flex-col items-center justify-center gap-1 sm:gap-2 rounded-lg border border-white/[0.08] bg-[#111A2E] px-1 py-2 sm:p-3 text-center"
            >
              {col.teamCode && <TeamCrest teamCode={col.teamCode} size="xs" />}
              <span className="text-[10px] sm:text-xs font-semibold leading-tight text-[#F8FAFC] break-words">
                {col.teamCode ? col.teamCode : col.label}
              </span>
            </div>
          ))}

          {/* Rows + interactive cells */}
          {grid.rows.map((row, rIdx) => (
            <React.Fragment key={row.id}>
              <div className="flex flex-col items-center justify-center gap-1 sm:gap-2 rounded-lg border border-white/[0.08] bg-[#111A2E] px-1 py-2 sm:p-3 text-center">
                {row.teamCode && <TeamCrest teamCode={row.teamCode} size="xs" />}
                <span className="text-[10px] sm:text-xs font-semibold leading-tight text-[#F8FAFC] break-words">
                  {row.teamCode ? row.teamCode : row.label}
                </span>
              </div>

              {grid.cols.map((col, cIdx) => {
                const cellIndex = rIdx * 3 + cIdx;
                const cell = cells[cellIndex];
                const solvedPlayer = cell.playerId
                  ? PLAYERS.find((p) => p.id === cell.playerId)
                  : null;
                const sampleMatches = revealed
                  ? PLAYERS.filter((p) => row.matches(p) && col.matches(p)).slice(0, 2)
                  : [];

                return (
                  <button
                    key={`${row.id}-${col.id}`}
                    type="button"
                    disabled={Boolean(solvedPlayer) || finished}
                    onClick={() => {
                      setSelectedCell(cellIndex);
                      setQuery('');
                      setFeedback(null);
                    }}
                    className={`cursor-pointer flex min-h-[86px] sm:min-h-[116px] flex-col items-center justify-center rounded-lg border p-1.5 sm:p-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                      solvedPlayer
                        ? 'border-[#10B981]/50 bg-[#10B981]/12'
                        : cell.wrongFlash
                          ? 'border-[#EF4444] bg-[#EF4444]/18'
                          : revealed
                            ? 'border-white/[0.1] bg-[#18233C]/70'
                            : 'border-white/[0.1] bg-[#18233C] hover:border-[#F59E0B]/70 hover:bg-[#1E2B4A]'
                    } disabled:cursor-default`}
                  >
                    {solvedPlayer ? (
                      <>
                        <PlayerAvatar
                          playerId={solvedPlayer.id}
                          name={solvedPlayer.name}
                          role={solvedPlayer.role}
                          size="sm"
                          className="ring-1 ring-[#10B981]/50"
                        />
                        <span className="font-display mt-1 text-xs sm:text-lg font-bold leading-tight text-[#F8FAFC] line-clamp-2">
                          {solvedPlayer.name}
                        </span>
                        <span className="hidden sm:inline mt-0.5 text-[11px] text-[#94A3B8]">
                          {solvedPlayer.country}
                        </span>
                      </>
                    ) : revealed ? (
                      <div className="space-y-0.5 sm:space-y-1">
                        <div className="hidden sm:block text-[10px] font-medium text-[#94A3B8]">
                          Examples
                        </div>
                        {sampleMatches.map((m) => (
                          <div key={m.id} className="text-[10px] sm:text-xs font-semibold leading-tight text-[#F59E0B]">
                            {m.name}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[10px] sm:text-xs font-medium text-[#64748B]">
                        Tap
                      </span>
                    )}
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Finished Banner */}
      {finished && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.1] bg-[#111A2E] p-6">
          <div>
            <h2 className="font-display text-3xl font-bold text-[#F8FAFC]">
              {solvedCount === 9
                ? 'Immaculate 9/9 Grid!'
                : revealed
                  ? 'Answers Revealed'
                  : `Finished with ${solvedCount}/9`}
            </h2>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Try a fresh randomized set of franchises and cricket criteria.
            </p>
          </div>
          <button
            type="button"
            onClick={handleNewGrid}
            className="cursor-pointer rounded-md bg-[#F59E0B] px-5 py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#FBBF24]"
          >
            Play Again
          </button>
        </div>
      )}

      {/* Searchable Player Picker Modal */}
      {selectedCell !== null && activeRow && activeCol && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-start sm:p-4 sm:pt-20 backdrop-blur-sm"
          onClick={() => setSelectedCell(null)}
        >
          <div
            className="animate-sheet-up w-full max-w-md rounded-t-2xl sm:rounded-xl border border-white/[0.12] bg-[#111A2E] p-5 pb-safe shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/[0.15] sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs text-[#94A3B8]">Select a player matching both</div>
                <div className="mt-1 font-semibold text-[#F8FAFC]">
                  {activeRow.label} <span className="text-[#F59E0B]">×</span> {activeCol.label}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                aria-label="Close player picker"
                className="cursor-pointer rounded-md p-1.5 text-[#94A3B8] hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative mt-4">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type player name..."
                className="w-full rounded-md border border-white/[0.12] bg-[#0B1120] py-2.5 pl-9 pr-3 text-base sm:text-sm text-white placeholder-[#64748B] focus:border-[#F59E0B] focus:outline-none"
              />
            </div>

            <ul className="mt-3 max-h-72 divide-y divide-white/[0.05] overflow-y-auto">
              {searchResults.length === 0 ? (
                <li className="py-6 text-center text-sm text-[#64748B]">No players matched.</li>
              ) : (
                searchResults.map((p) => {
                  const used = usedPlayerIds.has(p.id);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        disabled={used}
                        onClick={() => handleGuess(p)}
                        className="cursor-pointer flex w-full items-center justify-between px-2 py-2.5 text-left text-sm transition-colors hover:bg-white/[0.04] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PlayerAvatar playerId={p.id} name={p.name} role={p.role} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-[#F8FAFC]">{p.name}</div>
                            <div className="text-xs text-[#94A3B8]">
                              {p.country} · {p.role}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs text-[#F59E0B]">{used ? 'Used' : 'Select'}</span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        </div>
      )}
    </main>
  );
};
