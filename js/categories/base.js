// Shared helpers for category theme generators.
//
// Generators are written from White's point of view as the "active" side;
// `build` then randomizes the side to move, mirrors colors half the time (so
// the same ideas appear for Black), and flips the board left-right half the
// time (so wing patterns appear on both wings).
//
// Templates only bias the *shape* — the caller verifies the actual goal and
// the difficulty against the tablebase, so a generator does not need to
// guarantee a particular result.
//
// NOTE: the Lichess tablebase — used to assign goals, guard blunders, and
// pick engine replies — serves positions with at most 7 pieces. Every curated
// puzzle and every theme generator, in every category, must stay within that
// limit.

import { Chess } from "../chess.js";

export const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

export const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function sample(arr, k) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, k);
}

// Squares are {f, r} with 0-indexed file and rank; out of board -> null.
export function sq(file, rank) {
  return file >= 0 && file <= 7 && rank >= 0 && rank <= 7 ? { f: file, r: rank } : null;
}

export const pawns = (squares) => squares.map((s) => ["p", s]);

const squareName = (s) => "abcdefgh"[s.f] + (s.r + 1);

// Assemble a board; null if the placement is impossible or illegal.
// `white`/`black` are arrays of [pieceType, square] for the non-king pieces.
export function build(wk, bk, white = [], black = []) {
  const squares = [wk, bk, ...white.map(([, s]) => s), ...black.map(([, s]) => s)];
  if (squares.some((s) => s == null)) return null;
  const keys = squares.map((s) => s.f * 8 + s.r);
  if (new Set(keys).size !== keys.length) return null;
  if (Math.max(Math.abs(wk.f - bk.f), Math.abs(wk.r - bk.r)) <= 1) return null;
  for (const [type, s] of [...white, ...black]) {
    if (type === "p" && (s.r < 1 || s.r > 6)) return null;
  }

  let pieces = [
    ["K", wk],
    ["k", bk],
    ...white.map(([t, s]) => [t.toUpperCase(), s]),
    ...black.map(([t, s]) => [t.toLowerCase(), s]),
  ];
  let turn = Math.random() < 0.5 ? "w" : "b";
  if (Math.random() < 0.5) {
    pieces = pieces.map(([t, s]) => [t, { f: 7 - s.f, r: s.r }]); // a-file <-> h-file
  }
  if (Math.random() < 0.5) {
    // Mirror: swap colors, flip top-to-bottom, give the move to the other side.
    pieces = pieces.map(([t, s]) => [
      t === t.toUpperCase() ? t.toLowerCase() : t.toUpperCase(),
      { f: s.f, r: 7 - s.r },
    ]);
    turn = turn === "w" ? "b" : "w";
  }

  const grid = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (const [t, s] of pieces) grid[s.r][s.f] = t;
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = "";
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      if (grid[r][f] === null) {
        empty++;
      } else {
        if (empty) row += empty;
        empty = 0;
        row += grid[r][f];
      }
    }
    if (empty) row += empty;
    rows.push(row);
  }
  const fen = `${rows.join("/")} ${turn} - - 0 1`;

  let game;
  try {
    game = new Chess(fen);
  } catch {
    return null;
  }
  // The side not to move must not be in check, and the game must not be over.
  const oppKing = pieces.find(([t]) => t === (turn === "w" ? "k" : "K"))[1];
  if (game.isAttacked(squareName(oppKing), turn)) return null;
  if (game.isGameOver()) return null;
  return fen;
}

// Run a generator until it produces a legal board (they fail cheaply).
export function themedBoard(gen) {
  for (let i = 0; i < 500; i++) {
    const fen = gen();
    if (fen) return fen;
  }
  return null;
}
