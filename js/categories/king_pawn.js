// King & pawn endgames — the first category module.
//
// A category module exports a single CATEGORY object:
//   id / name / description  — shown in the category dropdown
//   puzzles                  — curated positions, ids unique within the category
//   themes                   — [key, name, generator] tuples for random positions
//   earlySuccess (optional)  — async hook(game, goal, wasPromotion, probe)
//                              called after each half-move once the goal is
//                              known to be preserved; returns a success
//                              message to end the game early, or null to play
//                              on. `probe()` lazily resolves tablebase data
//                              for the current board.
//
// Every curated FEN has been verified against the Lichess endgame tablebase:
// the `goal` (win/draw) is the objectively best achievable result for the
// player's side, and in each position only a subset of the legal moves
// preserves it.

import { build, choice, pawns, randInt, sample, sq } from "./base.js";

// Puzzles are ordered by lesson theme; the UI renders one section per
// contiguous `theme` value, so keep same-theme puzzles adjacent.
// The rule-of-the-square and triangulation positions were mined by
// generating candidates and keeping only those whose tablebase move-list
// matches the theme's signature (e.g. "only the pawn push wins", "only a
// quiet tempo-losing king move wins").
const PUZZLES = [
  {
    id: 1,
    theme: "The rule of the square",
    title: "Push, don't shepherd",
    fen: "8/8/8/4P3/2k5/8/8/7K w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "Your king is far away — and the pawn doesn't need it. Count the square: " +
      "of your four moves, only the pawn push wins. Anything slower and the " +
      "black king steps inside the square and catches it.",
  },
  {
    id: 2,
    theme: "The rule of the square",
    title: "Race into the square",
    fen: "8/8/2P5/4k3/8/8/1K6/8 b - - 0 1",
    player_color: "black",
    goal: "draw",
    description:
      "White's king can't help the pawn, so this is a pure footrace. Only two " +
      "of your eight moves enter the square of the pawn in time — find one and " +
      "the game is a dead draw.",
  },
  {
    id: 3,
    theme: "Opposition & key squares",
    title: "King on the sixth",
    fen: "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "Your king already stands on the sixth rank in front of the pawn. " +
      "With the right king moves the pawn will promote by force.",
  },
  {
    id: 4,
    theme: "Opposition & key squares",
    title: "Key squares",
    fen: "8/3k4/8/3K4/8/4P3/8/8 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "Your king occupies a key square of the e3-pawn. " +
      "Use the spare pawn move to win the opposition battle.",
  },
  {
    id: 5,
    theme: "Opposition & key squares",
    title: "Knight-file escort",
    fen: "6k1/8/6K1/6P1/8/8/8/8 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "Same idea near the edge of the board: escort the g-pawn home. " +
      "Careful — near the rim there are more drawing traps.",
  },
  {
    id: 6,
    theme: "Opposition & key squares",
    title: "Escort the passer",
    fen: "8/8/8/8/8/4k3/4p3/4K3 b - - 0 1",
    player_color: "black",
    goal: "win",
    description:
      "Your pawn is one step from promotion but White's king blocks the way. " +
      "Outflank with your king to force the pawn through.",
  },
  {
    id: 7,
    theme: "Triangulation",
    title: "The key-square duel",
    fen: "8/5k2/4p3/3KP3/8/8/8/8 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "The pawns are locked, so this is a pure king duel for the key squares. " +
      "Half of your moves throw the win away — sidestep, don't charge, and " +
      "Black's king runs out of good squares first.",
  },
  {
    id: 8,
    theme: "Triangulation",
    title: "The outflanking march",
    fen: "3k4/8/2p5/2P5/1K6/8/8/8 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "Blocked c-pawns, and exactly one of your six moves wins: a king march " +
      "that looks like it's walking away from the action. Outflank around the " +
      "edge — the direct route runs into the opposition.",
  },
  {
    id: 9,
    theme: "Triangulation",
    title: "Lose a tempo to win",
    fen: "8/2k5/3p4/2pP4/2P5/3K4/8/8 w - - 0 1",
    player_color: "white",
    goal: "win",
    description:
      "The pawn chain is frozen and the kings mirror each other — whoever must " +
      "commit first gives ground. Only one move wins: start the triangle and " +
      "hand the move back to Black.",
  },
  {
    id: 10,
    theme: "Defending the draw",
    title: "Hold the draw",
    fen: "4k3/8/8/4PK2/8/8/8/8 b - - 0 1",
    player_color: "black",
    goal: "draw",
    description:
      "White's king and pawn are advancing, but the position is a book draw. " +
      "Defend precisely — only two of your five legal moves hold.",
  },
  {
    id: 11,
    theme: "Defending the draw",
    title: "The corner fortress",
    fen: "2k5/8/1K6/P7/8/8/8/8 b - - 0 1",
    player_color: "black",
    goal: "draw",
    description:
      "Against a rook pawn the defender draws by reaching the corner. " +
      "Exactly one move holds here — find it.",
  },
  {
    id: 12,
    theme: "Classic studies",
    title: "Réti's miracle",
    fen: "7K/8/k1P5/7p/8/8/8/8 w - - 0 1",
    player_color: "white",
    goal: "draw",
    description:
      "Richard Réti, 1921. Black's h-pawn looks unstoppable and your c-pawn " +
      "looks doomed — yet one miraculous king move saves the game.",
  },
];

// ---------- theme generators ----------

// Kings face off in direct opposition, one pawn behind the attacker.
function opposition() {
  const f = randInt(0, 7);
  const r = randInt(1, 4);
  const kf = f + choice([-1, 0, 1]);
  const kr = r + choice([1, 2]);
  return build(sq(kf, kr), sq(kf, kr + 2), pawns([sq(f, r)]));
}

// Same fight, but the kings start 3 or 5 squares apart.
function distantOpposition() {
  const f = randInt(0, 7);
  const r = randInt(1, 3);
  const kf = f + choice([-1, 0, 1]);
  const kr = r + choice([1, 2]);
  return build(sq(kf, kr), sq(kf, kr + choice([4, 6])), pawns([sq(f, r)]));
}

// Attacking king ahead of its own pawn, defender rushing back.
function kingInFront() {
  const f = randInt(0, 7);
  const r = randInt(1, 4);
  const wk = sq(f, r + choice([1, 2]));
  const bk = sq(f + randInt(-2, 2), r + randInt(3, 5));
  return build(wk, bk, pawns([sq(f, r)]));
}

// Kings side by side — the attacker bodies the defender away from the pawn.
function shouldering() {
  const f = randInt(0, 7);
  const r = randInt(2, 5);
  const wkf = f + choice([-1, 1]);
  const wkr = r + choice([0, 1]);
  const bk = sq(wkf + choice([-2, 2]), wkr + randInt(-1, 1));
  return build(sq(wkf, wkr), bk, pawns([sq(f, r)]));
}

// A passed pawn guarded by its neighbour; the defender must blockade.
function protectedPasser() {
  const f = randInt(1, 6);
  const r = randInt(3, 5);
  const passer = sq(f, r);
  const guard = sq(f + choice([-1, 1]), r - 1);
  const bk = sq(f + choice([-1, 0, 1]), r + randInt(1, 2));
  const wk = sq(randInt(0, 7), randInt(0, r));
  const black = Math.random() < 0.5 ? pawns([sq(randInt(0, 7), randInt(2, 5))]) : [];
  return build(wk, bk, pawns([passer, guard]), black);
}

// Two passers on adjacent files advancing together.
function connectedPassers() {
  const f = randInt(0, 6);
  const r = randInt(2, 5);
  const p1 = sq(f, r);
  const p2 = sq(f + 1, r + choice([-1, 0, 1]));
  const bk = sq(f + randInt(0, 1), r + randInt(2, 3));
  const wk = sq(f + randInt(-2, 3), r + randInt(-2, 0));
  const black = Math.random() < 0.5 ? pawns([sq(randInt(0, 7), randInt(2, 5))]) : [];
  return build(wk, bk, pawns([p1, p2]), black);
}

// Two passers far apart stretch the defending king in two directions.
function separatedPassers() {
  const f1 = randInt(0, 4);
  const f2 = f1 + randInt(2, Math.min(4, 7 - f1));
  const r1 = randInt(2, 5);
  const r2 = randInt(2, 5);
  const bk = sq(randInt(f1, f2), Math.max(r1, r2) + randInt(0, 2));
  const wk = sq(randInt(Math.max(0, f1 - 1), Math.min(7, f2 + 1)), randInt(0, Math.min(r1, r2)));
  return build(wk, bk, pawns([sq(f1, r1), sq(f2, r2)]));
}

// A blocked pair on one wing plus a distracting passer on the far wing.
function outsidePasser() {
  const cf = randInt(4, 7);
  const cr = randInt(2, 4);
  const wp = sq(cf, cr);
  const bp = sq(cf, cr + 1);
  const passer = sq(randInt(0, 1), randInt(2, 4));
  const wk = sq(cf + randInt(-2, 1), cr + randInt(-1, 1));
  const bk = sq(cf + randInt(-2, 1), cr + randInt(1, 3));
  return build(wk, bk, pawns([wp, passer]), pawns([bp]));
}

// A wing pawn majority that can sacrifice its way to a passer.
function breakthrough() {
  const base = choice([0, 5]);
  const r = randInt(3, 4);
  const files = [base, base + 1, base + 2];
  const white = pawns(files.map((f) => sq(f, r)));
  const black = pawns(sample(files, 2).map((f) => sq(f, r + choice([1, 2]))));
  const farWing = base === 0 ? [5, 6, 7] : [0, 1, 2];
  const wk = sq(choice(farWing), randInt(0, 7));
  const bk = sq(choice(farWing), randInt(0, 7));
  return build(wk, bk, white, black);
}

// A blocked pair decided by who still has a pawn move in reserve.
function spareTempo() {
  const f = randInt(2, 5);
  const r = randInt(2, 4);
  const wp = sq(f, r);
  const bp = sq(f, r + 1);
  const g = f + choice([-4, -3, 3, 4]);
  const wp2 = sq(g, randInt(1, 3));
  const bp2 = sq(g + choice([0, 1]), randInt(4, 6));
  const wk = sq(f + choice([-1, 1]), r - randInt(0, 1));
  const bk = sq(f + choice([-1, 1]), r + randInt(1, 2));
  return build(wk, bk, pawns([wp, wp2]), pawns([bp, bp2]));
}

// Kings maneuver around a blocked pair — triangulate to lose a tempo.
function zugzwang() {
  const f = randInt(0, 7);
  const r = randInt(2, 4);
  const white = [sq(f, r)];
  const black = [sq(f, r + 1)];
  if (Math.random() < 0.4) {
    // A second blocked pair on a nearby file widens the maneuvering zone.
    const g = f + choice([-2, -1, 1, 2]);
    const wp2 = sq(g, r + choice([-1, 0, 1]));
    if (wp2 !== null) {
      white.push(wp2);
      black.push(sq(g, wp2.r + 1));
    }
  }
  const wk = sq(f + randInt(-2, 2), r + randInt(-2, 0));
  const bk = sq(f + randInt(-2, 2), r + randInt(1, 3));
  return build(wk, bk, pawns(white), pawns(black));
}

// Fully random: kings plus a balanced handful of pawns anywhere.
function freeForAll() {
  const counts = [[1, 0], [0, 1], [1, 1], [1, 1], [2, 1], [1, 2], [2, 2], [2, 2], [3, 2], [2, 3]];
  const [wp, bp] = choice(counts);
  const allSquares = [];
  for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) allSquares.push({ f, r });
  const [wk, bk] = sample(allSquares, 2);
  const free = allSquares.filter(
    (s) => s.r >= 1 && s.r <= 6 && !(s.f === wk.f && s.r === wk.r) && !(s.f === bk.f && s.r === bk.r)
  );
  const picked = sample(free, wp + bp);
  return build(wk, bk, pawns(picked.slice(0, wp)), pawns(picked.slice(wp)));
}

// Fourth element: the curated lesson section this theme corresponds to
// (used by the "review this lesson" link after a test), or null if none.
const THEMES = [
  ["opposition", "Opposition", opposition, "Opposition & key squares"],
  ["distant-opposition", "Distant opposition", distantOpposition, "Opposition & key squares"],
  ["king-in-front", "King in front of the pawn", kingInFront, "Opposition & key squares"],
  ["shouldering", "Shouldering", shouldering, "Opposition & key squares"],
  ["protected-passer", "Protected passed pawn", protectedPasser, null],
  ["connected-passers", "Connected passed pawns", connectedPassers, null],
  ["separated-passers", "Separated passed pawns", separatedPassers, "The rule of the square"],
  ["outside-passer", "Outside passed pawn", outsidePasser, null],
  ["breakthrough", "Pawn breakthrough", breakthrough, null],
  ["spare-tempo", "Reserve tempo", spareTempo, "Triangulation"],
  ["zugzwang", "Zugzwang & triangulation", zugzwang, "Triangulation"],
  ["free", "Anything goes", freeForAll, null],
];

// ---------- category-specific game logic ----------

function pawnCounts(fen) {
  const placement = fen.split(" ")[0];
  return {
    white: (placement.match(/P/g) || []).length,
    black: (placement.match(/p/g) || []).length,
  };
}

// End the game early once the result is beyond doubt: promotion with no enemy
// pawns left means the win is routine; with all pawns gone a tablebase draw
// cannot be lost.
async function earlySuccess(game, goal, wasPromotion, probe) {
  const { white, black } = pawnCounts(game.fen());
  const sideToMovePawns = game.turn() === "w" ? white : black;
  if (goal === "win" && wasPromotion && sideToMovePawns === 0) {
    return "Promotion! The rest is routine — puzzle solved!";
  }
  if (goal === "draw" && white + black === 0) {
    const data = await probe();
    if (data && data.category === "draw") {
      return "No pawns left and the position is a book draw — puzzle solved!";
    }
  }
  return null;
}

export const CATEGORY = {
  id: "king-pawn",
  name: "King & Pawn",
  description: "Pure pawn endings: opposition, key squares, breakthroughs and zugzwang.",
  puzzles: PUZZLES,
  themes: THEMES,
  earlySuccess,
};
