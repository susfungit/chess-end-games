// King & queen vs lone king — the basic checkmate.
//
// The strong side always wins with correct play, so this category declares
// `goals: ["win"]` — random generation only serves winning exercises. What
// makes the positions non-trivial is the two classic failure modes the
// difficulty screen naturally selects for: stalemating the lone king, and
// hanging the queen next to it.

import { build, choice, randInt, sq } from "./base.js";

const PUZZLES = [
  {
    id: 1,
    theme: "The boxing method",
    title: "The full technique",
    fen: "4k3/8/8/8/8/8/8/Q3K3 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "From scratch: box the king in with queen moves a knight's distance away, " +
      "march your own king up, and mate on the edge. No checks needed until the end.",
  },
  {
    id: 2,
    theme: "The boxing method",
    title: "The knight's-move box",
    fen: "8/8/8/4k3/6Q1/8/8/K7 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "Keep the queen a knight's move from the enemy king: every retreat shrinks " +
      "his box without any checks. Stop boxing one rank early — then bring your king.",
  },
  {
    id: 3,
    theme: "The boxing method",
    title: "King support",
    fen: "8/3k4/5Q2/8/8/8/8/4K3 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "The queen already confines the king to the back ranks. The queen alone " +
      "can never mate — walk your own king up before delivering the final blow.",
  },
  {
    id: 4,
    theme: "Stalemate awareness",
    title: "The stalemate trap",
    fen: "k7/8/2KQ4/8/8/8/8/8 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "Mate is two moves away — but the most natural-looking queen move " +
      "stalemates the cornered king instantly. Leave him air.",
  },
  {
    id: 5,
    theme: "The finish",
    title: "Clean finish",
    fen: "8/8/8/8/8/6K1/Q7/7k w - - 0 1",
    player_color: "white",
    goal: "win",
    description: "Deliver mate in one. More than one move mates — find any of them.",
  },
];

// ---------- theme generators ----------

const KNIGHT_OFFSETS = [
  [1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2],
];

// The queen sits a knight's move from the enemy king — the boxing technique.
function boxing() {
  const bk = sq(randInt(0, 7), randInt(0, 7));
  const [df, dr] = choice(KNIGHT_OFFSETS);
  const q = sq(bk.f + df, bk.r + dr);
  const wk = sq(randInt(0, 7), randInt(0, 7));
  return build(wk, bk, [["q", q]], []);
}

// The enemy king is already near the edge; cut it off and close in.
function edgeHunt() {
  const bk = sq(randInt(0, 7), randInt(6, 7));
  const q = sq(randInt(0, 7), bk.r - randInt(1, 2));
  const wk = sq(bk.f + randInt(-3, 3), bk.r - randInt(2, 4));
  return build(wk, bk, [["q", q]], []);
}

// A cornered king with the queen close by — stalemate danger everywhere.
function cornerTrap() {
  const cf = choice([0, 7]);
  const bk = sq(cf === 0 ? randInt(0, 1) : 7 - randInt(0, 1), 7 - randInt(0, 1));
  const q = sq(bk.f + randInt(-3, 3), bk.r - randInt(0, 3));
  const wk = sq(bk.f + randInt(-4, 4), bk.r - randInt(1, 4));
  return build(wk, bk, [["q", q]], []);
}

// Fully random, but the queen starts near the enemy king so that careless
// moves (hanging the queen, stalemating) actually exist to be avoided.
function closeQuarters() {
  const bk = sq(randInt(0, 7), randInt(0, 7));
  const q = sq(bk.f + randInt(-3, 3), bk.r + randInt(-3, 3));
  const wk = sq(randInt(0, 7), randInt(0, 7));
  return build(wk, bk, [["q", q]], []);
}

const THEMES = [
  ["boxing", "Knight's-move box", boxing, "The boxing method"],
  ["edge-hunt", "Drive to the edge", edgeHunt, "The boxing method"],
  ["corner-trap", "Stalemate danger", cornerTrap, "Stalemate awareness"],
  ["free", "Anything goes", closeQuarters, null],
];

export const CATEGORY = {
  id: "queen-vs-king",
  name: "Queen vs King",
  description: "The basic queen checkmate: boxing, king support, and stalemate awareness.",
  puzzles: PUZZLES,
  themes: THEMES,
  goals: ["win"],
  // Most queen moves keep the win, so even good positions rarely have 40% of
  // moves spoiling; accept once a meaningful minority does.
  spoilTarget: 0.15,
};
