/**
 * Draft domain logic for LoL Fearless Draft.
 *
 * Everything in this file is derived from the GRID 2026 hackathon data and
 * verified against it — see /docs/data-findings.md. Do not "simplify" the
 * order or the lockout rules without re-checking the findings, because the
 * data contradicts most assumptions people make about draft.
 */

export type Side = 'blue' | 'red';
export type DraftActionType = 'ban' | 'pick';

/**
 * Fearless lockout modes.
 *
 * The match data records picks and bans but NEVER records the fearless
 * lockout itself: there is no flag, no auto-ban, no disabled list. We
 * measured 8 best-of-3+ series across LCK/LEC/LCS (210 picks, 0 repeats),
 * so fearless is in effect — but which variant is a coaching assumption,
 * not a fact in the feed. Hence: configurable, never guessed.
 *
 *  - 'off'   no lockout (pre-fearless formats, showmatches)
 *  - 'soft'  a champion is locked for the team that picked it
 *  - 'hard'  a champion is locked for both teams once anyone picks it
 */
export type FearlessMode = 'off' | 'soft' | 'hard';

export interface DraftStep {
  readonly seq: number;
  readonly type: DraftActionType;
  readonly side: Side;
}

export interface Champion {
  readonly id: string;
  readonly name: string;
}

export interface DraftAction {
  readonly seq: number;
  readonly type: DraftActionType;
  readonly side: Side;
  readonly championId: string;
}

export interface GameDraft {
  readonly gameNumber: number;
  /** Which of the two mirrored orders this game used. */
  readonly firstBanSide: Side;
  readonly actions: readonly DraftAction[];
}

export interface SeriesState {
  readonly mode: FearlessMode;
  readonly games: readonly GameDraft[];
}

/**
 * The 10-ban / 10-pick order, as observed in every game of the dataset.
 *
 * This is ONE of exactly two variants that appear in the data (24 games,
 * 16 blue-first / 8 red-first). The other is its exact mirror; see
 * `draftOrder`. The side that bans first is also the side that picks first,
 * and that pairing is the only invariant we found.
 */
const BLUE_FIRST_TEMPLATE: ReadonlyArray<readonly [DraftActionType, Side]> = [
  ['ban', 'blue'], ['ban', 'red'], ['ban', 'blue'], ['ban', 'red'], ['ban', 'blue'], ['ban', 'red'],
  ['pick', 'blue'], ['pick', 'red'], ['pick', 'red'], ['pick', 'blue'], ['pick', 'blue'], ['pick', 'red'],
  ['ban', 'red'], ['ban', 'blue'], ['ban', 'red'], ['ban', 'blue'],
  ['pick', 'red'], ['pick', 'blue'], ['pick', 'blue'], ['pick', 'red'],
];

const withSeq = (template: ReadonlyArray<readonly [DraftActionType, Side]>): DraftStep[] =>
  template.map(([type, side], i) => ({ seq: i + 1, type, side }));

const opposite = (side: Side): Side => (side === 'blue' ? 'red' : 'blue');

export const DRAFT_ORDER_BLUE_FIRST: readonly DraftStep[] = withSeq(BLUE_FIRST_TEMPLATE);

/** The mirrored order: red bans first, red picks first. */
export const DRAFT_ORDER_RED_FIRST: readonly DraftStep[] =
  DRAFT_ORDER_BLUE_FIRST.map((s) => ({ ...s, side: opposite(s.side) }));

/** Both orders, for UI pickers and replay. */
export const DRAFT_ORDERS: Readonly<Record<Side, readonly DraftStep[]>> = {
  blue: DRAFT_ORDER_BLUE_FIRST,
  red: DRAFT_ORDER_RED_FIRST,
};

export function draftOrder(firstBanSide: Side): readonly DraftStep[] {
  return DRAFT_ORDERS[firstBanSide];
}

/** The next step of a game, or undefined once the draft is complete. */
export function nextStep(game: Pick<GameDraft, 'firstBanSide' | 'actions'>): DraftStep | undefined {
  return draftOrder(game.firstBanSide)[game.actions.length];
}

/**
 * Champions unavailable to `side` in the NEXT game of a series.
 *
 * Only picks lock a champion. Bans are per-game: in the data, game 2's bans
 * were zero of game 1's picks, so treat bans as non-locking.
 */
export function lockedChampions(
  mode: FearlessMode,
  priorGames: readonly GameDraft[],
  side: Side,
): ReadonlySet<string> {
  const locked = new Set<string>();
  if (mode === 'off') return locked;

  for (const game of priorGames) {
    for (const action of game.actions) {
      if (action.type !== 'pick') continue;
      if (mode === 'hard' || action.side === side) locked.add(action.championId);
    }
  }
  return locked;
}

export function isAvailable(
  mode: FearlessMode,
  priorGames: readonly GameDraft[],
  side: Side,
  championId: string,
): boolean {
  return !lockedChampions(mode, priorGames, side).has(championId);
}

export function availableChampions(
  mode: FearlessMode,
  priorGames: readonly GameDraft[],
  side: Side,
  champions: readonly Champion[],
): Champion[] {
  const locked = lockedChampions(mode, priorGames, side);
  return champions.filter((c) => !locked.has(c.id));
}

/** Locks a champion for the whole series once picked (hard mode only). */
export function seriesWideLocked(mode: FearlessMode, priorGames: readonly GameDraft[]): ReadonlySet<string> {
  if (mode !== 'hard') return new Set();
  const locked = new Set<string>();
  for (const game of priorGames) {
    for (const action of game.actions) if (action.type === 'pick') locked.add(action.championId);
  }
  return locked;
}

export interface DraftValidation {
  readonly ok: boolean;
  readonly errors: readonly string[];
}

/**
 * Validates a recorded game against the rules. Used to spot-check our
 * understanding against the real feed, and to stop the UI accepting an
 * impossible draft.
 */
export function validateGame(
  game: GameDraft,
  priorGames: readonly GameDraft[] = [],
  mode: FearlessMode = 'hard',
  championName: (id: string) => string = (id) => id,
): DraftValidation {
  const errors: string[] = [];
  const order = draftOrder(game.firstBanSide);

  if (game.actions.length > order.length) {
    errors.push(`game has ${game.actions.length} actions, expected at most ${order.length}`);
  }

  const used = new Set<string>();
  game.actions.forEach((action, i) => {
    const expected = order[i];
    if (!expected) return;
    if (action.type !== expected.type || action.side !== expected.side) {
      errors.push(
        `step ${i + 1}: expected ${expected.type} for ${expected.side}, got ${action.type} for ${action.side}`,
      );
    }
    if (used.has(action.championId)) {
      errors.push(`step ${i + 1}: ${championName(action.championId)} used twice in one game`);
    }
    used.add(action.championId);

    if (action.type === 'pick' && !isAvailable(mode, priorGames, action.side, action.championId)) {
      errors.push(
        `step ${i + 1}: ${championName(action.championId)} is locked for ${action.side} under '${mode}' fearless`,
      );
    }
  });

  return { ok: errors.length === 0, errors };
}

/** Convenience: the champions a side ended up with in one game. */
export function picksFor(game: GameDraft, side: Side): string[] {
  return game.actions.filter((a) => a.type === 'pick' && a.side === side).map((a) => a.championId);
}

/** Convenience: bans a side spent in one game. */
export function bansFor(game: GameDraft, side: Side): string[] {
  return game.actions.filter((a) => a.type === 'ban' && a.side === side).map((a) => a.championId);
}
