// Rook & pawn vs rook — the most important practical endgame in chess.
//
// Both goals live here naturally: Lucena-type positions are winning
// exercises, Philidor-type positions are drawing exercises, and random
// generation serves a genuine mix. Every curated FEN below has been verified
// against the tablebase, including that the featured idea (the bridge, the
// third-rank defense, the immediate checks) really is the correct plan.

import { build, choice, randInt, sq } from "./base.js";

const PUZZLES = [
  {
    id: 1,
    theme: "The Lucena win",
    title: "Building the bridge",
    fen: "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "The oldest named position in chess (Lucena, 1497). Your king sits on the " +
      "promotion square; to step out you must silence the checks. Check the king " +
      "away, then build the famous bridge with your rook on the fourth rank.",
  },
  {
    id: 2,
    theme: "The Lucena win",
    title: "Rook to the fourth",
    fen: "1K6/1P2k3/8/8/8/8/r7/3R4 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "The bridge in one move: lift the rook to the fourth rank now, and when " +
      "the checks come your king walks down the board to shelter behind it.",
  },
  {
    id: 3,
    theme: "The Philidor draw",
    title: "The third-rank defense",
    fen: "4k3/6R1/8/4PK2/8/8/r7/8 b - - 0 1",
    player_color: "black",
    goal: "draw",
    description:
      "Philidor, 1777. Keep your rook on your third rank to hold the enemy king " +
      "back; the moment the pawn advances, swing the rook behind for endless " +
      "checks. Passive defense loses — stay active.",
  },
  {
    id: 4,
    theme: "The Philidor draw",
    title: "Checks from behind",
    fen: "5k2/R7/4PK2/8/8/8/8/6r1 b - - 0 1",
    player_color: "black",
    goal: "draw",
    description:
      "The pawn has reached the sixth and the quiet defense is gone. Exactly one " +
      "move holds the draw — start checking immediately, before the king finds " +
      "shelter.",
  },
];

// ---------- theme generators ----------

// Lucena-shaped: pawn on the 6th/7th, attacker king in front, defender cut off.
function lucena() {
  const pf = randInt(1, 6); // not a rook pawn — those are their own story
  const pr = randInt(5, 6);
  const pawn = sq(pf, pr);
  const wk = sq(pf + randInt(-1, 1), Math.min(7, pr + 1));
  const side = choice([-1, 1]);
  const bk = sq(pf + side * randInt(2, 3), randInt(5, 7));
  const wr = sq(randInt(0, 7), randInt(0, 3));
  const br = sq(randInt(0, 7), randInt(0, 2));
  return build(wk, bk, [["p", pawn], ["r", wr]], [["r", br]]);
}

// Philidor-shaped: defender king blocking the pawn's path, pawn mid-board.
function philidor() {
  const pf = randInt(0, 7);
  const pr = randInt(3, 4);
  const pawn = sq(pf, pr);
  const bk = sq(pf + randInt(-1, 1), pr + randInt(2, 3));
  const wk = sq(pf + randInt(-1, 1), pr + choice([-1, 0]));
  const wr = sq(randInt(0, 7), randInt(0, 7));
  const br = sq(randInt(0, 7), randInt(0, 1));
  return build(wk, bk, [["p", pawn], ["r", wr]], [["r", br]]);
}

// The attacker's rook fences the defending king away from the pawn.
function cutOff() {
  const pf = randInt(0, 5);
  const pr = randInt(3, 5);
  const side = choice([-1, 1]);
  const cutFile = pf + side * randInt(1, 2);
  const wr = sq(cutFile, randInt(0, 7));
  const bk = sq(cutFile + side * randInt(1, 3), randInt(3, 7));
  const wk = sq(pf + randInt(-1, 1), pr + randInt(-1, 1));
  const br = sq(randInt(0, 7), randInt(0, 1));
  return build(wk, bk, [["p", sq(pf, pr)], ["r", wr]], [["r", br]]);
}

// Rooks lined up on the pawn's file — who stands behind the passer?
function behindThePawn() {
  const pf = randInt(0, 7);
  const pr = randInt(3, 5);
  const wr = sq(pf, randInt(0, pr - 1));
  const br = sq(pf, 7);
  const wk = sq(pf + randInt(-2, 2), pr + randInt(-2, 1));
  const bk = sq(pf + randInt(-4, 4), randInt(4, 7));
  return build(wk, bk, [["p", sq(pf, pr)], ["r", wr]], [["r", br]]);
}

// Fully random rook endgame.
function freeForAll() {
  const pawn = sq(randInt(0, 7), randInt(1, 6));
  const wk = sq(randInt(0, 7), randInt(0, 7));
  const bk = sq(randInt(0, 7), randInt(0, 7));
  const wr = sq(randInt(0, 7), randInt(0, 7));
  const br = sq(randInt(0, 7), randInt(0, 7));
  return build(wk, bk, [["p", pawn], ["r", wr]], [["r", br]]);
}

const THEMES = [
  ["lucena", "Lucena: pawn on the brink", lucena, "The Lucena win"],
  ["philidor", "Philidor: blockade & defend", philidor, "The Philidor draw"],
  ["cut-off", "The cut-off king", cutOff, null],
  ["behind-the-pawn", "Rooks behind the passer", behindThePawn, null],
  ["free", "Anything goes", freeForAll, null],
];

// ---------- category-specific game logic ----------

function pawnsLeft(fen) {
  const placement = fen.split(" ")[0];
  return (placement.match(/[Pp]/g) || []).length;
}

// Promotion decides a won rook ending (Q vs R is a book win); a tablebase
// draw with the pawn gone cannot be lost.
async function earlySuccess(game, goal, wasPromotion, probe) {
  if (goal === "win" && wasPromotion) {
    return "Promotion! Queen vs rook is a book win — puzzle solved!";
  }
  if (goal === "draw" && pawnsLeft(game.fen()) === 0) {
    const data = await probe();
    if (data && data.category === "draw") {
      return "The pawn is gone and the position is a book draw — defense held!";
    }
  }
  return null;
}

export const CATEGORY = {
  id: "rook-pawn-rook",
  name: "Rook & Pawn vs Rook",
  description: "The heart of rook endings: the Lucena bridge, the Philidor defense, and cut-offs.",
  puzzles: PUZZLES,
  themes: THEMES,
  earlySuccess,
};
