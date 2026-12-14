# Data findings

Everything the draft engine assumes, measured against the official GRID feed for
the Cloud9 x JetBrains "Sky's The Limit" 2026 hackathon.

**Scope and honesty about sample size.** Findings below come from **11 LoL series /
24 games** pulled from the starter repo (LCK Cup 2025, LCK Split 2 & 3 2025,
LEC Winter 2025, LEC Versus 2026, LEC Spring 2026, LCS Split 1 2026). They were
not randomly sampled — they were the first two series per event, plus two
seeded probes. The full dataset is **745 series / 1741 games**; the ingest
pipeline is designed to re-run these checks at full scale. Treat the numbers
here as strong indications, not final rates.

Reproduce with the scripts described at the bottom.

---

## 1. Draft shape is invariant

Every one of the 24 games contains **exactly 20 draft actions**:

| Phase | Bans | Picks |
|---|---|---|
| Phase 1 | 6 (3 per side) | 6 |
| Phase 2 | 4 (2 per side) | 4 |
| **Total** | **10** | **10** |

Each side ends up with 5 bans and 5 picks. No game deviated.

## 2. There are exactly two mirrored draft orders

Not one order — **two**, and they are exact mirrors of each other.

```
Blue-first (16 of 24 games)
Bb Br Bb Br Bb Br  Pb Pr Pr Pb Pb Pr  Br Bb Br Bb  Pr Pb Pb Pr

Red-first (8 of 24 games)
Br Bb Br Bb Br Bb  Pr Pb Pb Pr Pr Pb  Bb Br Bb Br  Pb Pr Pr Pb
```

`B` = ban, `P` = pick, `b`/`r` = blue/red.

Reading the blue-first order: each side's first three bans alternate, then each
side's first three picks, then two more bans each, then two more picks each.

**Invariant found:** the side that places the first ban also takes the first
pick. In all 24 games, first-ban side and first-pick side matched
(blue 16, red 8).

**Not found:** any rule predicting *which* side goes first. It does not reliably
follow the previous game's winner (8 winner / 5 loser across 13 game-to-game
transitions) and sides were unchanged across games in some series while the
order still flipped. Conclusion: **never infer it — read it from the feed, or
let the user choose it.**

This is why `src/domain/draft.ts` exposes `draftOrder(firstBanSide)` instead of
a single constant, and why the UI must record first-ban side per game.

## 3. Fearless draft is in effect — but the lockout is not in the data

**Repeat-pick test.** In a fearless series, a champion picked in an earlier game
cannot be picked again. Across the 8 series with at least 2 games:

| Metric | Value |
|---|---|
| Testable series (Bo3+) | 8 |
| Total picks | 210 |
| Repeat picks across games | **0** |

Zero repeats in 210 picks, spread across LCK 2025, LCS 2026 and LEC 2026, is
consistent with a fearless constraint being enforced in all of them. (Bo1s were
excluded — a single game cannot demonstrate a cross-game rule.)

**But the feed never records the lockout.** Two checks:

1. No field exists for it — no "unavailable" flag, no disabled list.
2. Game 1's ten picks were banned **0 times** in game 2, in both testable Bo3s
   (`carriedBans 0/30` and `0/10`). If the feed encoded fearless as automatic
   bans, those picks would have inherited.

So the rule is enforced outside the recording, and **any tool that wants to show
a coach what is still available must compute the lockout itself**. That is the
core premise of this project, and it is evidence-backed rather than assumed.

Consequence for the model: `FearlessMode` is user-configurable (`off` / `soft` /
`hard`) because the feed cannot tell you which variant an event used.

## 4. Bans do not lock champions between games

Only picks contribute to the lockout. Bans are treated as per-game. Verified by
the `carriedBans 0/N` result above — if bans were cumulative, game 2 would have
inherited game 1's picks as bans, which it did not.

## 5. Traps in the feed

| Trap | Detail | Handling |
|---|---|---|
| No `gameNumber` | Game objects have `id`, `startedAt`, `sequenceNumber` — **not** `gameNumber` | Sort by `startedAt`, or join `meta/games.csv.game_number` on `game_id` |
| `team.score` is kills | A 18–2 "score" is kills, not map wins | Use `team.won` for results |
| Mixed titles in `meta/` | Every table has a `title` column (`val`/`lol`) | Always filter `title === 'lol'` |
| Incomplete champion list | `characters.csv` holds **155 LoL champions** — only those that appeared | Own champion list needed for a full pool UI |
| Invalid rows | **142** of 3817 `games.csv` rows are `session_valid=False`; 5 rows are a second feed session | Filter before counting |
| Names are unstable | Team names change by broadcast (`MIBR (2)`); two teams can share a name | Join on `team_id` |
| Undo events | `!` prefix reverses an earlier event | Handle rollbacks when replaying |

## 6. The data structure to use

`draftActions` on each game in the **last full state** is the clean source — no
need to replay the event stream:

```json
{ "sequenceNumber": 7, "type": "pick",
  "drafter":   { "id": "52817", "type": "team" },
  "draftable": { "id": "52ab36ab-...", "type": "character", "name": "Skarner" } }
```

- sort by `sequenceNumber`
- `type` is `pick` or `ban`
- `drafter.id` → team → side via `game.teams[].side`
- `draftable.name` is already resolved; `draftable.id` is the stable key

---

## Reproducing

The probe scripts live outside this repository (they read licensed data).
Required: the data repo cloned **beside** this project, never inside it.

```
Desktop/
├── stl-hackathon-2026-grid-starter/   ← licensed data, never committed
└── cloud 9/                           ← this project
```

Scripts used, in order:

1. `probe.mjs <events_*.zst>` — dumps real event/schema shape for one series
2. `detect2.mjs` — repeat-pick test; excludes Bo1s, reports repeats per series
3. `orders2.mjs` — tallies draft-order signatures across all downloaded games
4. `correlate.mjs` — tests whether first-pick side follows the previous winner

Run the full-scale version by pointing the ingest pipeline at
`STL_DATA_DIR` once it exists.
