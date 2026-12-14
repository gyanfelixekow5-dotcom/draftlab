# DraftLab

A fearless-draft planning board for League of Legends coaches.

Built for the **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026** — Category 2
(League of Legends Macro Scouting & Draft Management System).

**Live demo:** https://gyanfelixekow5-dotcom.github.io/draftlab/
**Source:** https://github.com/gyanfelixekow5-dotcom/draftlab

> Status: working board. Draft engine, fearless lockout, champion pool and
> series state are implemented and tested (37 unit tests). Verified in-browser:
> completing game 1 of a Bo3 locks exactly 10 champions for game 2, each badged
> with the game that locked it.

---

## The problem

A coach has minutes before game 2 of a series. In a fearless format, every
champion picked in game 1 is gone for the rest of the series. Today that lives in
a spreadsheet that someone updates by hand, plus a group chat, plus memory.

The official match data makes this worse in a specific way: **it records every
pick and ban, but never records the fearless lockout.** There is no flag, no
auto-ban, no disabled list. Measured in `docs/data-findings.md`:

- 8 testable series, **210 picks, 0 repeats** → fearless is in effect
- game 1's ten picks were banned **0 times** in game 2 → the lockout is not in
  the feed

So the rule has to be *computed*, correctly, under time pressure. That is what
this tool does.

## What works today

- The 10-ban / 10-pick draft order, **extracted from the data, not memory**
- Both mirrored orders, selectable per game
- Fearless lockout engine with three modes: `off`, `soft` (locked for the picking
  team), `hard` (locked for both teams)
- Draft validation: wrong step, duplicate champion, illegally locked pick
- Test suite covering every rule above

```bash
npm install
npm test
npm run dev
```

## Data

Match data is **proprietary**, licensed by GRID and Cloud9 for this hackathon
only. It is **not** and must **not** be committed here — not the `.zst` files,
not decompressed `.jsonl`, not derived `.parquet`/`.sqlite`.

Clone the data repo **beside** this project:

```
hackathon/
├── stl-hackathon-2026-grid-starter/   ← licensed, never committed
└── cloud 9/                           ← this repo
```

`.gitignore` already excludes it. Before pushing:

```bash
git ls-files | grep -Ei '\.(zst|jsonl|parquet|sqlite|duckdb)$|stl-hackathon'
```

That must print nothing. Only aggregate statistics and original code may ship.

## JetBrains tools used

_Fill in as the build progresses — this section is judged._

| Tool | Used for |
|---|---|
| **WebStorm** | Primary IDE; project committed with `.idea/` as evidence |
| **Junie** | _to document_ |
| **JetBrains Air** | _to document_ |

## Architecture

```
src/
├── domain/
│   ├── draft.ts        # order templates, fearless engine, validation
│   └── draft.test.ts   # rules proven by tests
├── App.tsx             # read-only order preview (placeholder)
└── main.tsx
docs/
└── data-findings.md    # measured findings + the methodology backbone
```

The domain layer is pure TypeScript with no React or I/O — it can be unit-tested,
replayed against real series, and reused by an ingest script.

## Roadmap

- [x] Champion pool grid with search, tag filter, lock indicators
- [x] Live board: click to draft; used and locked champions refused
- [x] Series setup: Bo1/Bo3/Bo5, fearless mode, first-ban side per game
- [x] Local persistence (survives reload)
- [ ] Replay a real GRID series step by step
- [ ] Player comfort pools from `meta/rosters.csv`
- [ ] Export the series as text/image for the coach's notes
- [ ] Ingest pipeline: aggregated pick/ban rates at full scale (745 series)
- [ ] Deploy + demo video

## Deploying

The app is a static SPA with no backend — state lives in `localStorage`.

Live site is served from the `gh-pages` branch by GitHub Pages:

```bash
npm run build
# copy dist/ to a clean gh-pages branch and force-push
```

`vite.config.ts` sets `base: './'` so assets resolve correctly under the
`/<repo>/` subpath. `.nojekyll` is included so GitHub Pages serves the `assets/`
directory as-is.

## License

MIT — see `LICENSE`. GRID match data is licensed separately and is not included.
