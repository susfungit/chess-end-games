// King & rook vs lone king — the other elementary mate.
//
// Like the queen mate, always won for the strong side (`goals: ["win"]`).
// The human failure modes the difficulty screen selects for: hanging the
// rook to the enemy king, stalemating, and losing the cut-off. The technique
// adds one concept the queen mate lacks — the rook waiting move that passes
// the tempo when the kings stand in opposition.

import { build, choice, randInt, sq } from "./base.js";

const PUZZLES = [
  {
    id: 1,
    theme: "The box method",
    title: "The full technique",
    fen: "8/8/8/4k3/8/8/8/R3K3 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "From scratch: use the rook to fence the king into a box, then shrink it " +
      "rank by rank with your king's support. Checks rarely help — cut-offs do.",
  },
  {
    id: 2,
    theme: "The box method",
    title: "Shrink the box",
    fen: "8/8/8/4k3/R7/8/4K3/8 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "The rook already cuts the king off along the fourth rank. Bring your " +
      "king up and take the next rank only when it cannot be challenged.",
  },
  {
    id: 3,
    theme: "Opposition & tempo",
    title: "The waiting move",
    fen: "3k4/2R5/3K4/8/8/8/8/8 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "Kings in opposition, but it's your move — and the tempting check hangs " +
      "the rook. A quiet retreat down the c-file passes the tempo instead: the " +
      "king must step aside, and mate follows.",
  },
  {
    id: 4,
    theme: "Opposition & tempo",
    title: "Keep the rook safe",
    fen: "8/8/8/3k4/4R3/8/8/4K3 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "The king attacks your rook. Save it without giving up the fourth-rank " +
      "cut-off — swing it to the far side, where the king can never catch it.",
  },
  {
    id: 5,
    theme: "The finish",
    title: "Back-rank mate",
    fen: "4k3/R7/4K3/8/8/8/8/8 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "The classic finishing picture: your king takes the opposition, the rook " +
      "delivers mate along the back rank. One move ends it.",
  },
];

// ---------- theme generators ----------

// The rook fences the king off along a rank; own king backs it up.
function boxing() {
  const bk = sq(randInt(0, 7), randInt(1, 7));
  const rook = sq(randInt(0, 7), bk.r - 1);
  const wk = sq(bk.f + randInt(-2, 2), bk.r - randInt(2, 4));
  return build(wk, bk, [["r", rook]], []);
}

// Kings in (near-)opposition with the cut in place — find the tempo move.
function oppositionTempo() {
  const bk = sq(randInt(0, 7), randInt(2, 7));
  const wk = sq(bk.f + randInt(-1, 1), bk.r - 2);
  const rook = sq(randInt(0, 7), bk.r - 1);
  return build(wk, bk, [["r", rook]], []);
}

// The enemy king harasses the rook — keep it safe without losing the cut.
function kingChasesRook() {
  const bk = sq(randInt(0, 7), randInt(0, 7));
  const rook = sq(bk.f + randInt(-2, 2), bk.r + randInt(-2, 2));
  const wk = sq(randInt(0, 7), randInt(0, 7));
  return build(wk, bk, [["r", rook]], []);
}

// The enemy king is already near the edge; close in for the mating net.
function edgeHunt() {
  const bk = sq(randInt(0, 7), randInt(6, 7));
  const rook = sq(randInt(0, 7), bk.r - randInt(1, 2));
  const wk = sq(bk.f + randInt(-3, 3), bk.r - randInt(2, 4));
  return build(wk, bk, [["r", rook]], []);
}

// Fully random, rook near the enemy king so careless moves exist.
function closeQuarters() {
  const bk = sq(randInt(0, 7), randInt(0, 7));
  const rook = sq(bk.f + randInt(-3, 3), bk.r + randInt(-3, 3));
  const wk = sq(randInt(0, 7), randInt(0, 7));
  return build(wk, bk, [["r", rook]], []);
}

const THEMES = [
  ["boxing", "The box method", boxing, "The box method"],
  ["opposition-tempo", "Opposition & tempo", oppositionTempo, "Opposition & tempo"],
  ["king-chases-rook", "Rook under attack", kingChasesRook, "Opposition & tempo"],
  ["edge-hunt", "Drive to the edge", edgeHunt, "The box method"],
  ["free", "Anything goes", closeQuarters, null],
];

export const CATEGORY = {
  id: "rook-vs-king",
  name: "Rook vs King",
  description: "The rook checkmate: the box method, opposition, and the waiting move.",
  puzzles: PUZZLES,
  themes: THEMES,
  goals: ["win"],
  // As with the queen mate, most rook moves keep the win — accept once a
  // meaningful minority of moves spoils.
  spoilTarget: 0.15,
};
