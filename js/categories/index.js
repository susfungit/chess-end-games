// Endgame category registry.
//
// To add a new endgame type (e.g. queen vs pawn), create a module in this
// folder exporting a CATEGORY object (see king_pawn.js for the contract) and
// add it to ALL below. Remember: the Lichess tablebase caps positions at
// 7 pieces — curated puzzles and theme generators must stay within that limit.

import { CATEGORY as kingPawn } from "./king_pawn.js";
import { CATEGORY as queenVsKing } from "./queen_vs_king.js";
import { CATEGORY as rookVsKing } from "./rook_vs_king.js";
import { CATEGORY as rookPawnRook } from "./rook_pawn_rook.js";
import { CATEGORY as queenVsPawn } from "./queen_vs_pawn.js";

const ALL = [kingPawn, queenVsKing, rookVsKing, rookPawnRook, queenVsPawn];

export const listCategories = () =>
  ALL.map(({ id, name, description }) => ({ id, name, description }));

export const getCategory = (id) => ALL.find((c) => c.id === id);
