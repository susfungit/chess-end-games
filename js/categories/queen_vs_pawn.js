// Queen vs pawn on the brink of promotion.
//
// The classic asymmetry: the queen beats a center or knight pawn on the
// seventh (the check ladder wins a tempo to bring the king), but against a
// ROOK or BISHOP pawn the defender draws with stalemate tricks — unless the
// attacking king is already close. Both goals occur naturally, so random
// generation serves a real win/draw mix.
//
// Every curated FEN is tablebase-verified; theme entries carry a fourth
// element naming the lesson section they correspond to, used by the
// "review this lesson" link after a test.

import { build, choice, randInt, sq } from "./base.js";

const PUZZLES = [
  {
    id: 1,
    theme: "The check ladder",
    title: "Climbing the ladder",
    fen: "8/1K6/8/8/6Q1/8/4p3/3k4 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "A center pawn one step from queening — and still lost. Check, approach, " +
      "check again: each time the king is forced in front of its own pawn you " +
      "gain a free tempo to march your king closer.",
  },
  {
    id: 2,
    theme: "The check ladder",
    title: "Knight pawn, same story",
    fen: "8/8/8/3K4/1Q6/8/6p1/7k w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "The knight pawn also loses to the ladder, but precision matters here: " +
      "only two of your thirty-one moves win. Start the right check sequence.",
  },
  {
    id: 3,
    theme: "Rook & bishop pawn draws",
    title: "The bishop-pawn fortress",
    fen: "8/6K1/8/8/8/3Q4/2p5/1k6 b - - 0 1",
    player_color: "black",
    goal: "draw",
    description:
      "Against a bishop pawn the defender draws: slide into the corner and dare " +
      "the queen to take the pawn — capturing it is stalemate. The white king is " +
      "too far away to matter.",
  },
  {
    id: 4,
    theme: "Rook & bishop pawn draws",
    title: "The rook-pawn fortress",
    fen: "8/8/3Q4/4K3/8/k7/p7/8 b - - 0 1",
    player_color: "black",
    goal: "draw",
    description:
      "The rook pawn holds the same way — but exactly one of your three moves " +
      "does it. Stay glued to the pawn; the stalemate trick does the rest.",
  },
  {
    id: 5,
    theme: "When the king is close",
    title: "Close enough to punish",
    fen: "8/8/4Q3/8/2K5/8/p7/1k6 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "The fortress draws only work when the attacking king is far away. Here " +
      "it stands two squares off — even the rook pawn falls. Mate in four with " +
      "best play.",
  },
];

// ---------- theme generators ----------

// Any pawn one step from promotion, king beside it; queen and king converge.
function seventhRank() {
  const pf = randInt(0, 7);
  const bk = sq(pf + randInt(-1, 1), randInt(0, 1));
  const q = sq(randInt(0, 7), randInt(2, 6));
  const wk = sq(randInt(0, 7), randInt(3, 7));
  return build(wk, bk, [["q", q]], [["p", sq(pf, 1)]]);
}

// Rook/bishop pawns near the corner — stalemate-trick country.
function cornerTricks() {
  const pf = choice([0, 2, 5, 7]);
  const cornerFile = pf <= 2 ? 0 : 7;
  const bk = sq(cornerFile + (cornerFile === 0 ? randInt(0, 1) : -randInt(0, 1)), randInt(0, 2));
  const q = sq(randInt(0, 7), randInt(2, 5));
  const wk = sq(randInt(0, 7), randInt(4, 7));
  return build(wk, bk, [["q", q]], [["p", sq(pf, 1)]]);
}

// The attacking king already near the pawn — winning even the fortress files.
function kingApproach() {
  const pf = choice([0, 2, 5, 7]);
  const bk = sq(pf + randInt(-1, 1), randInt(0, 1));
  const q = sq(randInt(0, 7), randInt(3, 6));
  const wk = sq(pf + randInt(-3, 3), randInt(2, 4));
  return build(wk, bk, [["q", q]], [["p", sq(pf, 1)]]);
}

// Fully random: pawn further back, everything else anywhere.
function freeForAll() {
  const pawn = sq(randInt(0, 7), randInt(1, 3));
  const bk = sq(randInt(0, 7), randInt(0, 3));
  const q = sq(randInt(0, 7), randInt(0, 7));
  const wk = sq(randInt(0, 7), randInt(0, 7));
  return build(wk, bk, [["q", q]], [["p", pawn]]);
}

const THEMES = [
  ["seventh-rank", "Pawn on the brink", seventhRank, "The check ladder"],
  ["corner-tricks", "Corner stalemate tricks", cornerTricks, "Rook & bishop pawn draws"],
  ["king-approach", "The king closes in", kingApproach, "When the king is close"],
  ["free", "Anything goes", freeForAll, null],
];

// ---------- category-specific game logic ----------

function pawnsLeft(fen) {
  return (fen.split(" ")[0].match(/[Pp]/g) || []).length;
}

// Once the pawn falls in a won game, the rest is the basic queen mate; if the
// defender promotes and the tablebase confirms the draw, the defense held.
async function earlySuccess(game, goal, wasPromotion, probe) {
  if (goal === "win" && pawnsLeft(game.fen()) === 0) {
    // `category` is from the side-to-move's perspective; the winner here is
    // whichever side still has the queen.
    const queenColor = game.fen().split(" ")[0].includes("Q") ? "w" : "b";
    const want = game.turn() === queenColor ? "win" : "loss";
    const data = await probe();
    if (data && data.category === want) {
      return "The pawn is dealt with — the rest is the basic queen mate. Puzzle solved!";
    }
  }
  if (goal === "draw" && wasPromotion) {
    const data = await probe();
    if (data && data.category === "draw") {
      return "Promoted! Queen vs queen here is a dead draw — defense held!";
    }
  }
  return null;
}

export const CATEGORY = {
  id: "queen-vs-pawn",
  name: "Queen vs Pawn",
  description: "The promotion race: the check ladder, and the rook & bishop pawn fortress draws.",
  puzzles: PUZZLES,
  themes: THEMES,
  spoilTarget: 0.2,
  earlySuccess,
};
