# Session report — Wordplay, the long arc

A consolidated record of where Wordplay stands, what it became, and what's
worth doing next. Written to be the thing you read when you pick this up cold,
alongside `README.md` (what it is), `docs/DEVELOPMENT.md` (how to work on it),
and `docs/BUILD-LOG.md` (how the codex was found).

---

## 1. What Wordplay is now

A fully-offline wordplay toolkit whose soul is a single thesis — **everything
is connected** — made touchable. It exists in two lives:

- **Native macOS (SwiftUI), frozen at v7.2.0.** The reference implementation:
  nine tools behind a sidebar (Anagrams, Rack Solver, Crossword, Word Ladder,
  Cryptic, Rhymes & Sounds, Fusions, Minimal Pairs, Web). Still builds and
  tests; not developed further.
- **Web (TypeScript / Vite), the live codebase at `app/`, now v0.3.0.** The
  engine is a pure 1:1 port of the Swift original (47 tests). The one shipped
  experience is the **Web** tool: the living **codex** (flat) and the
  **orrery** (the same web in 3D), over one shared model.

The codex is the heart: sigil circles on aged parchment, connections in curved
script around hand-wobbled rings, the nine relation dimensions marked with the
nine planetary glyphs (☉ ☽ ☿ ♀ ♂ ♃ ♄ ♅ ♆), frontier ink (verdigris = unopened,
sepia = opened, ochre = the codex's own hand). It writes itself, ages its ink,
forgets its oldest unopened words, remembers across launches, and can speak.

## 2. The nine dimensions

Every pair of words may be connected across nine kinds of relation, each a
classical planet:

| Glyph | Dimension | Meaning |
|---|---|---|
| ☉ | anagram | same letters, rearranged |
| ☽ | oneLetter | change / add / drop one letter |
| ☿ | homophone | pronounced identically |
| ♀ | rhyme | shared tail from the last stressed vowel |
| ♂ | fusion | overlapping phonetic blend (brain⋈angel → brangel) |
| ♄ | hidden | spelled inside the word |
| ♃ | audible | heard inside the pronunciation |
| ♆ | reversal | the word spelled backwards |
| ♅ | association | semantic kinship (Apple NLEmbedding, dumped to data) |

## 3. The arc, in versions

The native app: 4.0 (Fusions + the first Web constellation) → 5.x (molecular /
neuron / glitch / viral skins, **all rejected** — the lesson: *change the
object, not the skin*) → 6.0 (the self-writing crossword) → 6.1 (**the
codex** — the register finally named: esoteric, mystic, da-Vinci, *not*
churchy) → 6.2–6.4 (living: evolution, memory, voice, minimal pairs) → 7.0 (the
**orrery**, 3D) → 7.2 (frozen).

The web app: 0.1 (engine port) → 0.2 (the codex on the new stack, orrery
ported) → **0.3 (the Ninefold Way, this session).**

## 4. This session's work

- **The Ninefold Way (v0.3.0).** The "divine a way between two words"
  pilgrimage — the thesis made literal — crossed only six of the nine
  dimensions. Completed it *without regressing the flagship*:
  `PathFinder.path()` now takes an optional relation set; the default is the
  classic six (so `fire → firm → term → water` is unchanged), and
  `ALL_PATH_RELATIONS` opens all nine. The headline is **association**: a road
  that leaps by *meaning* (king → queen) where letters and sounds never could.
  A `⁘ deep` HUD toggle chooses the road. +4 tests.
- **Version surfaced at last** — a mirror-written "the codex · 0.3.0" in the
  low margin (ochre), and package.json reconciled 0.1.0 → 0.3.0.
- **Orrery reframe** — `orreryReset()` was built but never wired; double-click
  now reframes the sphere (the 3D-app convention).
- **Repos made public** (earlier in the arc): `eyelanoesis/wordplay` and
  `eyelanoesis/resolve-agent`, both building clean from a fresh clone.
- **A web port of the codex** as a single self-contained HTML file, and a
  published shareable artifact.

## 5. Correction / optimization backlog (from the full-app survey)

Ranked by value ÷ risk. None are shipped yet unless noted.

**High value, low risk**
- **Four fully-built engines have no web UI at all:** AnagramEngine,
  RackSolver, PatternMatcher (Crossword), MinimalPairFinder — ported and
  tested, surfaced nowhere. Each is a small standalone page. (This is the bulk
  of the roadmap.)
- **First-run shows nothing.** All nine dimensions ship *off* by default
  (`settings.ts` `relationsOn = new Set()`), so a new user types a word, hits
  Inscribe, and gets a lone seed with status "all dimensions are dark." Either
  default a couple of dimensions on, or make the empty state teach the toggles.
- **Boot fetches ~4.9 MB it doesn't need.** `dataSource.loadData()` eagerly
  `Promise.all`s every data file including the 4.9 MB association dump, though
  association starts off. Lazy-load it on first association use / first deep
  path.

**Medium**
- **Single-file build silently drops association (♅).** `dataRaw.ts` ships
  empty assoc strings, so `build:single` has no semantic neighbors — the
  Ninefold Way's headline dimension is absent offline. Embedding the dump
  (gzip + base64 via `DecompressionStream`) is the open decision.
- **Path-finding ignored the dimension toggles** — still true for the codex's
  browsing rings vs. the path; by design the path uses its own relation set,
  but worth making intentional/visible.
- **`Clear` has no confirmation** — one click wipes the page and log.

**Low / cleanup**
- Dead code: `model.toggleAutoSpread`, `engineAdapter.isKnownWord` /
  `activeWordList`, `cryptic.charades` / `isAnagramPair` (built + tested, used
  nowhere). Keep for parity or prune deliberately.
- No CI: a one-line GitHub Action running `npm test` would enforce the repo's
  own "tests are the spec / always green" convention.
- No `git` tags for releases.
- Codex UI (`model`, `render`, `input`, `hud`, `orrery`, ~1600 lines) has zero
  tests; the pure logic in `model.ts` (ring geometry, decay/reap) is testable.

## 6. Two next-version candidates worth building (survey, ranked)

- **Conjunctions** — when two words align across *two or more* dimensions at
  once (an anagram that is *also* a rhyme): paired glyphs, a doubled ring, a
  chord instead of a chime. "Conjunction" is the astrological term for planets
  aligning — the mystic register deepening from within. `ConnectionWeb` already
  computes every dimension per word; this is the data it currently discards to
  dedup.
- **Ley Lines** — a word that lives in more than one loaded dictionary
  (Scrabble / Biblical / Dance) marked as a bridge between worlds. "Everything
  is connected" at the level of whole corpora. All three dictionaries already
  load; it's a membership check plus a mark.

## 7. Where the code lives

`app/src/engine/` pure engine · `app/src/codex/` the codex + orrery UI ·
`app/tests/` the vitest suite · `app/public/data/` dictionaries + lexicon +
association dumps · `tools/assoc-dump/` the macOS-only NLEmbedding dumper.
Build: `npm run dev` / `npm run build` / `npm run build:single`. Every session
ends committed and pushed to `origin/master`.
