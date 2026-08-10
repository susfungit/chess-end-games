# Endgame Trainer

An interactive chess endgame trainer that plays perfectly against you, powered
by the [Lichess endgame tablebase](https://tablebase.lichess.ovh). Learn the
classic endgames as structured lessons, then test yourself against randomly
generated positions — with a blunder guard that objectively knows when a move
throws away the win.

**Live app:** https://susfungit.github.io/chess-end-games/
(on a phone, use *Add to Home Screen* to install it as an app)

## What's inside

| Category | Lessons |
|---|---|
| **King & Pawn** | Rule of the square, opposition & key squares, triangulation, defending the draw, classic studies (Réti) |
| **Queen vs King** | The boxing method, stalemate awareness, the finish |
| **Rook vs King** | The box method, opposition & the waiting move, back-rank mate |
| **Rook & Pawn vs Rook** | The Lucena bridge, the Philidor defense |
| **Queen vs Pawn** | The check ladder, the rook & bishop pawn fortress draws |

### Two modes

- **Lesson** — curated positions organized by theme, like a course outline.
  Every position is verified against the tablebase: the stated goal (win or
  draw) is objectively correct, and the featured idea really is the best plan.
- **Test** — randomly generated positions shaped like a theme, with the theme
  hidden while you play and revealed when the game ends. Fail a test and a
  *"Review lesson"* button jumps you to the matching lesson section.

### While you play

- **Blunder guard** — a move that throws away the win (or the draw) is
  rejected with an explanation, and you try again. Verdicts come from the
  tablebase, so they are never wrong.
- **Perfect defense** — the engine replies with tablebase-best moves; a lost
  opponent plays the most stubborn defense.
- **Two-stage hints** — first the piece that must move, then the full move.
- **Progress** — solved puzzles are checkmarked per lesson section and
  persist across sessions.

## How it works

There is no server. The entire app is static HTML/CSS/JS:

- [chess.js](https://github.com/jhlywa/chess.js) (vendored) handles rules,
  legality, and game-over detection in the browser.
- The browser queries the Lichess tablebase API directly (it allows
  cross-origin requests) for goal classification, blunder checking, engine
  replies, and hints. Probes are cached in memory. An internet connection is
  required to play.
- Random positions are produced by per-theme generators that only bias the
  *shape* of the position; the tablebase assigns the true goal, and a
  difficulty screen rejects trivial candidates (a position is only served if
  some legal moves actually spoil the result).
- A service worker caches the app shell, and a web manifest makes the app
  installable (PWA).

The tablebase serves positions with **at most 7 pieces** — a hard constraint
on every category and generator.

## Running locally

Any static file server works (ES modules won't load from `file://`):

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Project structure

```
index.html, style.css       app shell
sw.js, manifest.webmanifest PWA plumbing
icons/                      app icons
js/
  chess.js                  vendored chess.js 1.4.0
  engine.js                 game engine: tablebase probes (cached), blunder
                            guard, move loop, random-position screening, hints
  app.js                    UI: board, modes, lesson list, persistence
  categories/
    index.js                category registry
    base.js                 shared generator helpers (build, mirror/flip)
    king_pawn.js            one module per endgame category
    queen_vs_king.js
    rook_vs_king.js
    rook_pawn_rook.js
    queen_vs_pawn.js
```

## Adding a category

Create `js/categories/<name>.js` exporting a `CATEGORY` object (see
`king_pawn.js` for the full contract):

```js
export const CATEGORY = {
  id: "my-endgame",
  name: "My Endgame",
  description: "Shown under the dropdown.",
  puzzles: [ /* curated, tablebase-verified, grouped by `theme` */ ],
  themes:  [ /* [key, name, generator, lessonTheme?] for random mode */ ],
  goals: ["win"],        // optional: restrict random goals
  spoilTarget: 0.15,     // optional: difficulty screen threshold
  earlySuccess,          // optional: async hook to end decided games early
};
```

then register it in `js/categories/index.js`. Keep every position within the
7-piece tablebase limit, and verify curated FENs against the tablebase before
shipping.

## Credits

- [Lichess](https://lichess.org) — free, public endgame tablebase API
- [chess.js](https://github.com/jhlywa/chess.js) — move generation and rules
