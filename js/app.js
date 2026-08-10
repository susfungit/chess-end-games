import { getCategory, listCategories } from "./categories/index.js";
import { bestHint, playMove, randomPuzzle, startPosition } from "./engine.js";

// ︎ forces text presentation — without it, phones render some chess
// glyphs (notably the pawn) as emoji, which ignore CSS colors.
const GLYPHS = {
  K: "♚︎", Q: "♛︎", R: "♜︎", B: "♝︎", N: "♞︎", P: "♟︎",
};

const state = {
  categories: [],
  category: null,     // selected category id
  mode: "lesson",     // "lesson" (curated, by theme) | "test" (random, theme hidden)
  puzzles: [],
  current: null,      // current puzzle object
  fen: null,
  legalMoves: [],     // uci strings for the player's side
  selected: null,     // selected square name, e.g. "e2"
  lastMove: [],       // [from, to] square names to highlight
  checkSquare: null,
  playing: false,     // accepting player input
  solved: new Set(),
  moveLog: [],        // {num, white, black}
  hint: null,         // {move: {from, to, san}, stage: 1|2}
};

const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const goalEl = document.getElementById("goal-banner");
const listEl = document.getElementById("puzzle-list");
const retryBtn = document.getElementById("retry-btn");
const nextBtn = document.getElementById("next-btn");
const randomBtn = document.getElementById("random-btn");
const hintBtn = document.getElementById("hint-btn");
const reviewBtn = document.getElementById("review-btn");
const categoryEl = document.getElementById("category-select");
const blurbEl = document.getElementById("category-blurb");
const testBlurbEl = document.getElementById("test-blurb");
const lessonBtn = document.getElementById("lesson-btn");
const testBtn = document.getElementById("test-btn");
const movelogEl = document.getElementById("movelog");

// Solved-state is remembered per category and persisted across sessions.
const SOLVED_STORE = "endgame-trainer-solved";

function solvedKey(puzzle) {
  return `${state.category}:${puzzle.id}`;
}

function loadSolved() {
  try {
    return new Set(JSON.parse(localStorage.getItem(SOLVED_STORE)) || []);
  } catch {
    return new Set();
  }
}

function saveSolved() {
  try {
    localStorage.setItem(SOLVED_STORE, JSON.stringify([...state.solved]));
  } catch {
    // Private browsing or full storage — progress just won't persist.
  }
}

// ---------- FEN helpers ----------

function piecesFromFen(fen) {
  const placement = fen.split(" ")[0];
  const pieces = {}; // square name -> {type: 'K', color: 'white'}
  let rank = 7, file = 0;
  for (const ch of placement) {
    if (ch === "/") { rank--; file = 0; }
    else if (/\d/.test(ch)) { file += Number(ch); }
    else {
      const square = "abcdefgh"[file] + (rank + 1);
      pieces[square] = {
        type: ch.toUpperCase(),
        color: ch === ch.toUpperCase() ? "white" : "black",
      };
      file++;
    }
  }
  return pieces;
}

// ---------- rendering ----------

function renderBoard() {
  boardEl.innerHTML = "";
  const pieces = state.fen ? piecesFromFen(state.fen) : {};
  const flipped = state.current && state.current.player_color === "black";
  const targets = state.selected
    ? state.legalMoves.filter((m) => m.startsWith(state.selected)).map((m) => m.slice(2, 4))
    : [];
  const movableFrom = new Set(state.legalMoves.map((m) => m.slice(0, 2)));

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const rank = flipped ? row : 7 - row;
      const file = flipped ? 7 - col : col;
      const square = "abcdefgh"[file] + (rank + 1);
      const cell = document.createElement("div");
      cell.className = `square ${(rank + file) % 2 ? "light" : "dark"}`;
      cell.dataset.square = square;

      if (state.lastMove.includes(square)) cell.classList.add("last-move");
      if (square === state.selected) cell.classList.add("selected");
      if (square === state.checkSquare) cell.classList.add("check-square");
      if (state.hint) {
        if (square === state.hint.move.from) cell.classList.add("hint");
        if (state.hint.stage === 2 && square === state.hint.move.to) cell.classList.add("hint");
      }

      const piece = pieces[square];
      if (piece) {
        const span = document.createElement("span");
        span.className = `piece ${piece.color}`;
        span.textContent = GLYPHS[piece.type];
        cell.appendChild(span);
      }

      if (state.playing) {
        if (targets.includes(square)) {
          cell.classList.add("target");
          if (piece) cell.classList.add("capture");
        } else if (movableFrom.has(square)) {
          cell.classList.add("selectable");
        }
      }

      if (row === 7) {
        const f = document.createElement("span");
        f.className = "coord file";
        f.textContent = square[0];
        cell.appendChild(f);
      }
      if (col === 0) {
        const r = document.createElement("span");
        r.className = "coord rank";
        r.textContent = square[1];
        cell.appendChild(r);
      }

      cell.addEventListener("click", () => onSquareClick(square));
      boardEl.appendChild(cell);
    }
  }
}

function renderPuzzleList() {
  listEl.innerHTML = "";
  let currentTheme = null;
  for (const p of state.puzzles) {
    if (p.theme && p.theme !== currentTheme) {
      currentTheme = p.theme;
      const group = state.puzzles.filter((x) => x.theme === p.theme);
      const done = group.filter((x) => state.solved.has(solvedKey(x))).length;
      const head = document.createElement("li");
      head.className = "theme-head";
      head.textContent = `${p.theme} · ${done}/${group.length}`;
      listEl.appendChild(head);
    }
    const li = document.createElement("li");
    li.className =
      (state.current && state.current.id === p.id ? "active " : "") +
      (state.solved.has(solvedKey(p)) ? "solved" : "");
    const side = p.player_color === "white" ? "White" : "Black";
    li.innerHTML = `<div class="p-title">${p.id}. ${p.title}</div>
      <div class="p-meta">${side} to ${p.goal}</div>`;
    li.addEventListener("click", () => startPuzzle(p));
    listEl.appendChild(li);
  }
}

function renderMoveLog() {
  movelogEl.innerHTML = "";
  for (const entry of state.moveLog) {
    const li = document.createElement("li");
    li.innerHTML = `<span>${entry.num}.</span><span>${entry.white || "…"}</span><span>${entry.black || ""}</span>`;
    movelogEl.appendChild(li);
  }
  movelogEl.parentElement.scrollTop = movelogEl.parentElement.scrollHeight;
}

function setStatus(message, kind) {
  statusEl.textContent = message || "";
  statusEl.className = "status" + (kind ? ` ${kind}` : "");
}

function logMove(san, color) {
  const last = state.moveLog[state.moveLog.length - 1];
  if (color === "white") {
    state.moveLog.push({ num: state.moveLog.length + 1, white: san, black: "" });
  } else {
    if (last && !last.black) last.black = san;
    else state.moveLog.push({ num: state.moveLog.length + 1, white: "…", black: san });
  }
  renderMoveLog();
}

// ---------- interaction ----------

function onSquareClick(square) {
  if (!state.playing) return;
  const isTarget =
    state.selected &&
    state.legalMoves.some((m) => m.startsWith(state.selected) && m.slice(2, 4) === square);
  if (isTarget) {
    submitMove(state.selected, square);
    return;
  }
  const movable = state.legalMoves.some((m) => m.startsWith(square));
  state.selected = movable && square !== state.selected ? square : null;
  renderBoard();
}

function resetHint() {
  state.hint = null;
  hintBtn.textContent = "💡 Hint";
  hintBtn.disabled = false;
}

// Two-stage reveal: first show which piece must move, then the full move.
async function onHint() {
  if (!state.playing) return;
  if (!state.hint) {
    hintBtn.disabled = true;
    const move = await bestHint(state.current.goal, state.fen);
    hintBtn.disabled = false;
    if (!move) {
      setStatus("Could not fetch a hint — check your connection.", "error");
      return;
    }
    state.hint = { move, stage: 1 };
    hintBtn.textContent = "💡 Show move";
    renderBoard();
  } else if (state.hint.stage === 1) {
    state.hint.stage = 2;
    hintBtn.disabled = true;
    setStatus(`Hint: ${state.hint.move.san}`);
    renderBoard();
  }
}

async function submitMove(from, to) {
  state.playing = false;
  state.selected = null;
  resetHint();
  renderBoard();
  setStatus("Thinking", "thinking");
  const data = await playMove(
    getCategory(state.category),
    state.current.goal,
    state.current.player_color,
    state.fen,
    from,
    to
  );
  if (data.error) {
    setStatus(data.error, "error");
    state.playing = true;
    renderBoard();
    return;
  }
  applyResponse(data, from, to);
}

function applyResponse(data, from, to) {
  const playerColor = state.current.player_color;
  const engineColor = playerColor === "white" ? "black" : "white";

  if (data.status === "blunder" || data.status === "error") {
    // Move was rejected; position unchanged.
    state.fen = data.fen;
    state.legalMoves = data.legal_moves;
    state.playing = true;
    boardEl.classList.add("shake");
    setTimeout(() => boardEl.classList.remove("shake"), 600);
    setStatus(data.message, data.status);
    renderBoard();
    return;
  }

  if (data.player_san) logMove(data.player_san, playerColor);
  if (data.engine_san) logMove(data.engine_san, engineColor);

  state.fen = data.fen;
  state.legalMoves = data.legal_moves;
  state.lastMove = data.engine_move || [from, to];
  state.checkSquare = data.check_square;

  if (data.status === "playing") {
    state.playing = true;
    setStatus(data.message);
  } else {
    state.playing = false;
    hintBtn.hidden = true;
    let message = data.message;
    // Test mode: the theme was hidden during play — reveal it now.
    if (state.current.id === "random" && state.current.theme_name) {
      message += ` This was: ${state.current.theme_name}.`;
    }
    setStatus(message, data.status);
    // Failed (or finished) a test whose theme has a lesson section? Offer to
    // jump there — fail, learn, retest.
    if (
      state.current.id === "random" &&
      state.current.lesson_theme &&
      state.puzzles.some((p) => p.theme === state.current.lesson_theme)
    ) {
      reviewBtn.textContent = `📖 Review: ${state.current.lesson_theme}`;
      reviewBtn.dataset.theme = state.current.lesson_theme;
      reviewBtn.hidden = false;
    }
    // In test mode the 🎲 button is always visible, so no next-button needed.
    if (state.current.id !== "random" && data.status === "success") {
      state.solved.add(solvedKey(state.current));
      saveSolved();
      nextBtn.textContent = "Next puzzle";
      const next = state.puzzles.find((p) => !state.solved.has(solvedKey(p)));
      nextBtn.hidden = !next;
    }
    retryBtn.hidden = false;
    renderPuzzleList();
  }
  renderBoard();
}

function startPuzzle(puzzle) {
  state.current = puzzle;
  state.moveLog = [];
  state.selected = null;
  state.lastMove = [];
  state.checkSquare = null;
  retryBtn.hidden = true;
  nextBtn.hidden = true;
  reviewBtn.hidden = true;
  resetHint();
  hintBtn.hidden = false;
  renderMoveLog();
  renderPuzzleList();

  const side = puzzle.player_color === "white" ? "White" : "Black";
  goalEl.textContent = `${puzzle.title} — ${side} to move and ${puzzle.goal}`;
  setStatus(puzzle.description);

  const data = startPosition(puzzle.fen, puzzle.goal);
  state.fen = data.fen;
  state.legalMoves = data.legal_moves;
  state.playing = true;
  renderBoard();
  // On stacked (mobile) layouts the puzzle picker sits below the board.
  if (window.innerWidth <= 980) window.scrollTo({ top: 0, behavior: "smooth" });
}

async function newRandomPuzzle() {
  randomBtn.disabled = true;
  setStatus("Generating a random position…", "thinking");
  try {
    const data = await randomPuzzle(getCategory(state.category));
    if (data.error) {
      setStatus(data.error, "error");
      return;
    }
    startPuzzle(data);
  } finally {
    randomBtn.disabled = false;
  }
}

retryBtn.addEventListener("click", () => startPuzzle(state.current));
nextBtn.addEventListener("click", () => {
  const next = state.puzzles.find((p) => !state.solved.has(solvedKey(p)));
  if (next) startPuzzle(next);
});
randomBtn.addEventListener("click", newRandomPuzzle);
hintBtn.addEventListener("click", onHint);
reviewBtn.addEventListener("click", () => {
  const theme = reviewBtn.dataset.theme;
  setMode("lesson");
  const head = [...listEl.querySelectorAll("li.theme-head")].find((h) =>
    h.textContent.startsWith(theme)
  );
  if (head) {
    head.scrollIntoView({ behavior: "smooth", block: "center" });
    head.classList.add("flash");
    setTimeout(() => head.classList.remove("flash"), 2000);
  }
});

// ---------- init ----------

function loadCategory(id) {
  state.category = id;
  state.current = null;
  state.fen = null;
  state.legalMoves = [];
  state.selected = null;
  state.lastMove = [];
  state.checkSquare = null;
  state.playing = false;
  state.moveLog = [];
  retryBtn.hidden = true;
  nextBtn.hidden = true;
  reviewBtn.hidden = true;
  resetHint();
  hintBtn.hidden = true;
  goalEl.textContent =
    state.mode === "test" ? "Tap 🎲 New position to test yourself" : "Pick a puzzle to begin";
  setStatus("");
  const cat = state.categories.find((c) => c.id === id);
  blurbEl.textContent = cat ? cat.description : "";
  renderMoveLog();

  state.puzzles = getCategory(id).puzzles;
  renderPuzzleList();
  renderBoard();
}

function setMode(mode) {
  state.mode = mode;
  lessonBtn.classList.toggle("active", mode === "lesson");
  testBtn.classList.toggle("active", mode === "test");
  listEl.hidden = mode !== "lesson";
  blurbEl.hidden = mode !== "lesson";
  testBlurbEl.hidden = mode !== "test";
  randomBtn.hidden = mode !== "test";
  loadCategory(state.category);
}

(function init() {
  state.solved = loadSolved();
  state.categories = listCategories();
  for (const c of state.categories) {
    const opt = document.createElement("option");
    opt.value = c.id;
    opt.textContent = c.name;
    categoryEl.appendChild(opt);
  }
  categoryEl.addEventListener("change", () => loadCategory(categoryEl.value));
  lessonBtn.addEventListener("click", () => setMode("lesson"));
  testBtn.addEventListener("click", () => setMode("test"));
  state.category = state.categories[0].id;
  setMode("lesson");

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
