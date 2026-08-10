// The game engine — a direct port of the old Flask backend (app.py).
//
// Everything is stateless: each call receives the current FEN. Engine replies
// come from the Lichess endgame tablebase (perfect play for positions with up
// to 7 pieces); without a connection the player is asked to retry.
//
// All functions return plain response objects with the same shape the old
// HTTP API used, so the UI code is unchanged from the Flask days.

import { Chess } from "./chess.js";
import { choice, themedBoard } from "./categories/base.js";

const TABLEBASE_URL = "https://tablebase.lichess.ovh/standard";

// Tablebase results are immutable, so cache them: retries, hints, and the
// blunder guard often revisit the same positions. Insertion-ordered Map as a
// simple LRU; ~500 entries is a few hundred KB at most.
const PROBE_CACHE = new Map();
const PROBE_CACHE_MAX = 500;

// Tablebase data for `fen`, or null if the API is unreachable.
export async function probeTablebase(fen) {
  // The halfmove clock matters (50-move rule verdicts); only the fullmove
  // number is irrelevant to the tablebase.
  const key = fen.split(" ").slice(0, 5).join(" ");
  if (PROBE_CACHE.has(key)) {
    const hit = PROBE_CACHE.get(key);
    PROBE_CACHE.delete(key);
    PROBE_CACHE.set(key, hit); // refresh recency
    return hit;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const resp = await fetch(`${TABLEBASE_URL}?fen=${encodeURIComponent(fen)}`, {
      signal: ctrl.signal,
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    PROBE_CACHE.set(key, data);
    if (PROBE_CACHE.size > PROBE_CACHE_MAX) {
      PROBE_CACHE.delete(PROBE_CACHE.keys().next().value);
    }
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const legalMovesUci = (game) =>
  game.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion || ""));

function kingSquare(game, color) {
  for (const row of game.board()) {
    for (const cell of row) {
      if (cell && cell.type === "k" && cell.color === color) return cell.square;
    }
  }
  return null;
}

// If the game is over on the board, classify it for the player.
function terminalState(game, goal, playerColor) {
  if (game.isCheckmate()) {
    const winner = game.turn() === "b" ? "white" : "black";
    if (winner === playerColor) return ["success", "Checkmate — puzzle solved!"];
    return ["failed", "You were checkmated."];
  }
  const halfmoves = Number(game.fen().split(" ")[4]);
  if (game.isStalemate() || game.isInsufficientMaterial() || halfmoves >= 100) {
    if (goal === "draw") return ["success", "Draw secured — puzzle solved!"];
    return ["failed", "The game is drawn — the win slipped away."];
  }
  return [null, null];
}

// Tablebase moves that keep the goal (move categories are given from the
// opponent's perspective after the move).
function preservingMoves(goal, moves) {
  if (goal === "win") return moves.filter((m) => m.category === "loss");
  return moves.filter((m) =>
    ["draw", "loss", "cursed-win", "blessed-loss"].includes(m.category)
  );
}

function respond(extra, game, status, message) {
  return {
    fen: game.fen(),
    legal_moves: ["playing", "blunder", "error"].includes(status) ? legalMovesUci(game) : [],
    status,
    message,
    check_square: game.isCheck() ? kingSquare(game, game.turn()) : null,
    ...extra,
  };
}

// A goal-preserving move for the current position, for the hint feature.
// Lichess sorts moves best-first, so this is also the *best* such move.
export async function bestHint(goal, fen) {
  const data = await probeTablebase(fen);
  if (!data || !data.moves || !data.moves.length) return null;
  const keep = preservingMoves(goal, data.moves);
  const m = (keep.length ? keep : data.moves)[0];
  return { from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), san: m.san };
}

// Start (or restart) a game from a FEN; mirrors the old /api/start response.
export function startPosition(fen, goal) {
  let game;
  try {
    game = new Chess(fen);
  } catch {
    return { error: "bad fen" };
  }
  const side = game.turn() === "w" ? "White" : "Black";
  return {
    fen: game.fen(),
    legal_moves: legalMovesUci(game),
    status: "playing",
    message: `${side} to move — ${side.toLowerCase()} must ${goal}.`,
  };
}

// Play the player's move and the engine's reply; mirrors the old /api/move.
export async function playMove(category, goal, playerColor, fen, from, to) {
  let game;
  try {
    game = new Chess(fen);
  } catch {
    return { error: "bad fen" };
  }

  // Auto-promote to a queen when a pawn reaches the last rank.
  const piece = game.get(from);
  const promo = piece && piece.type === "p" && (to[1] === "8" || to[1] === "1") ? "q" : undefined;
  let mv;
  try {
    mv = game.move({ from, to, promotion: promo });
  } catch {
    return { error: "illegal move" };
  }
  const playerSan = mv.san;
  const wasPromotion = Boolean(mv.promotion);
  const result = { player_san: playerSan, last_move: [from, to] };

  let [status, message] = terminalState(game, goal, playerColor);
  if (status) return respond(result, game, status, message);

  // Blunder guard: the position is now judged from the opponent's side, so
  // keeping a win means the opponent must be lost; keeping a draw means the
  // opponent must not be winning.
  const data = await probeTablebase(game.fen());
  if (data) {
    const threwWin = goal === "win" && data.category !== "loss";
    const threwDraw = goal === "draw" && !["draw", "loss"].includes(data.category);
    if (threwWin || threwDraw) {
      const verdict = threwWin ? "That move throws away the win" : "That move loses";
      return respond(
        {},
        new Chess(fen),
        "blunder",
        `${verdict} (${playerSan} makes the position ${threwWin ? "a draw" : "lost"}). Try again!`
      );
    }
    if (category.earlySuccess) {
      const msg = await category.earlySuccess(game, goal, wasPromotion, async () => data);
      if (msg) return respond(result, game, "success", msg);
    }
  }

  const reply = await probeTablebase(game.fen());
  const engineUci = reply && reply.moves && reply.moves.length ? reply.moves[0].uci : null;
  if (!engineUci) {
    return respond(
      {},
      new Chess(fen),
      "error",
      "Could not reach the Lichess tablebase. Check your internet connection and retry your move."
    );
  }
  // Lichess sorts moves best-first for the side to move, so for a losing side
  // this is the most stubborn defense.
  const emv = game.move({
    from: engineUci.slice(0, 2),
    to: engineUci.slice(2, 4),
    promotion: engineUci[4] || undefined,
  });
  result.engine_san = emv.san;
  result.engine_move = [emv.from, emv.to];

  [status, message] = terminalState(game, goal, playerColor);
  if (status) return respond(result, game, status, message);

  if (category.earlySuccess) {
    const msg = await category.earlySuccess(game, goal, false, () => probeTablebase(game.fen()));
    if (msg) return respond(result, game, "success", msg);
  }
  return respond(result, game, "playing", "Your move.");
}

// Generate a random position for a category and set its goal by tablebase;
// mirrors the old /api/random. One of the category's themes is chosen at
// random and its generator produces pattern-shaped candidates; the player's
// side falls out of the generator's random mirroring. Candidates are screened
// for difficulty: a position is only interesting if some legal moves throw
// the result away. Among candidates, prefer the one with the most ways to go
// wrong and the deepest win.
export async function randomPuzzle(category) {
  // Some endgames only make sense with one goal (KQ vs K is always a win for
  // the strong side); a category can restrict itself via `goals`.
  const allowedGoals = category.goals || ["win", "draw"];
  const desiredGoal = choice(allowedGoals);
  // How large a share of moves must spoil the result to accept a candidate
  // immediately. Categories where most moves keep the win (e.g. KQ vs K) set
  // a lower bar so generation doesn't exhaust all attempts every time.
  const spoilTarget = category.spoilTarget ?? 0.4;
  // Theme entries: [key, name, generator, lessonTheme?] — lessonTheme names
  // the curated lesson section this random theme corresponds to, if any.
  const [themeKey, themeName, generator, lessonTheme] = choice(category.themes);

  let best = null; // {score, fen, goal, keep, count}
  for (let i = 0; i < 20; i++) {
    const fen = themedBoard(generator);
    if (!fen) break; // generator can't produce a legal shape; use what we have
    const data = await probeTablebase(fen);
    if (!data) {
      if (best) break; // tablebase dropped mid-search; use what we found
      return {
        error:
          "Could not reach the Lichess tablebase — it is needed to set the " +
          "goal for a random position. Check your internet connection and try again.",
      };
    }
    const goal = data.category;
    if (!allowedGoals.includes(goal)) continue; // lost or off-goal positions are no fun
    const moves = data.moves || [];
    const keep = preservingMoves(goal, moves).length;
    if (keep === 0 || keep === moves.length) continue; // trivial — or impossible
    const spoil = 1 - keep / moves.length;
    const depth = Math.abs(data.dtm || 2 * (data.dtz || 0));
    const score = 100 * spoil + Math.min(depth, 30) + (goal === desiredGoal ? 25 : 0);
    if (!best || score > best.score) best = { score, fen, goal, keep, count: moves.length };
    // Good enough to stop early: right goal, a real chance to go wrong, and
    // (for wins) some depth to the winning plan.
    if (goal === desiredGoal && spoil >= spoilTarget && (goal === "draw" || depth >= 10)) break;
  }

  if (!best) return { error: "Could not find an interesting position — try again." };

  const game = new Chess(best.fen);
  const playerColor = game.turn() === "w" ? "white" : "black";
  const side = playerColor === "white" ? "White" : "Black";
  const verdict = best.goal === "win" ? `${side} can force a win` : `${side} can hold a draw`;
  return {
    id: "random",
    // The theme is deliberately not in the title or description — in test
    // mode the player should recognize the pattern; the UI reveals
    // theme_name when the game ends.
    title: "Random position",
    theme: themeKey,
    theme_name: themeName,
    lesson_theme: lessonTheme || null,
    fen: best.fen,
    player_color: playerColor,
    goal: best.goal,
    legal_moves: legalMovesUci(game),
    status: "playing",
    description:
      `The tablebase says ${verdict} — but only ` +
      `${best.keep} of your ${best.count} moves keep the result.`,
  };
}
