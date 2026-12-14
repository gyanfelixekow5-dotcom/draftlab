import {
  draftOrder,
  lockedChampions,
  nextStep,
  type DraftAction,
  type FearlessMode,
  type GameDraft,
  type Side,
} from '../domain/draft';

export type SeriesFormat = 'Bo1' | 'Bo3' | 'Bo5';

export const GAME_LIMIT: Readonly<Record<SeriesFormat, number>> = { Bo1: 1, Bo3: 3, Bo5: 5 };

export interface Series {
  readonly format: SeriesFormat;
  readonly mode: FearlessMode;
  readonly teams: Readonly<Record<Side, string>>;
  readonly games: readonly GameDraft[];
}

export type SeriesAction =
  | { type: 'set-mode'; mode: FearlessMode }
  | { type: 'set-format'; format: SeriesFormat }
  | { type: 'set-team'; side: Side; name: string }
  | { type: 'start-game'; firstBanSide: Side }
  | { type: 'draft'; championId: string }
  | { type: 'undo' }
  | { type: 'reset'; format?: SeriesFormat };

export function createSeries(format: SeriesFormat = 'Bo3', mode: FearlessMode = 'hard'): Series {
  return {
    format,
    mode,
    teams: { blue: 'Blue', red: 'Red' },
    games: [],
  };
}

export const otherSide = (side: Side): Side => (side === 'blue' ? 'red' : 'blue');

export function currentGame(series: Series): GameDraft | undefined {
  return series.games.at(-1);
}

export function priorGames(series: Series): readonly GameDraft[] {
  return series.games.slice(0, -1);
}

export function isGameComplete(game: GameDraft | undefined): boolean {
  if (!game) return false;
  return game.actions.length >= draftOrder(game.firstBanSide).length;
}

/**
 * True when the series has used all its games. Deliberately does NOT decide a
 * winner: the feed records `team.won`, and a draft tool has no business
 * inventing results. Winners are supplied separately via `recordedWins`.
 */
export function seriesComplete(series: Series): boolean {
  return series.games.length >= GAME_LIMIT[series.format];
}

/**
 * Map-champion lockout for one side.
 *
 * Returns every champion the feed would refuse for `side` in the next game,
 * with where the lock came from. Under 'hard' both sides are locked, so the
 * map is the same for either side.
 */
export function lockedFor(
  mode: FearlessMode,
  prior: readonly GameDraft[],
  side: Side,
): Map<string, { readonly side: Side; readonly gameNumber: number }> {
  const locked = new Map<string, { side: Side; gameNumber: number }>();
  for (const game of prior) {
    for (const action of game.actions) {
      if (action.type !== 'pick') continue;
      if (mode === 'hard' || action.side === side) {
        if (!locked.has(action.championId)) {
          locked.set(action.championId, { side: action.side, gameNumber: game.gameNumber });
        }
      }
    }
  }
  // Trust the domain layer as the source of truth for membership.
  const authoritative = lockedChampions(mode, prior, side);
  for (const id of locked.keys()) if (!authoritative.has(id)) locked.delete(id);
  return locked;
}

export function usedThisGame(game: GameDraft | undefined): Set<string> {
  return new Set(game?.actions.map((a) => a.championId) ?? []);
}

export function canDraft(
  mode: FearlessMode,
  prior: readonly GameDraft[],
  game: GameDraft | undefined,
  championId: string,
): { ok: true } | { ok: false; reason: string } {
  if (!game) return { ok: false, reason: 'Start a game first' };
  const step = nextStep(game);
  if (!step) return { ok: false, reason: 'Draft is complete' };
  if (usedThisGame(game).has(championId)) return { ok: false, reason: 'Already used this game' };
  if (lockedFor(mode, prior, step.side).has(championId)) {
    return { ok: false, reason: 'Locked by fearless draft' };
  }
  return { ok: true };
}

/** Wins only count games that were explicitly marked as finished. */
export function recordedWins(series: Series, winners: Readonly<Record<number, Side>>): Record<Side, number> {
  const wins: Record<Side, number> = { blue: 0, red: 0 };
  for (const game of series.games) {
    const side = winners[game.gameNumber];
    if (side) wins[side]++;
  }
  return wins;
}

export function seriesReducer(series: Series, action: SeriesAction): Series {
  switch (action.type) {
    case 'set-mode':
      return { ...series, mode: action.mode };

    case 'set-format': {
      const games = series.games.slice(0, GAME_LIMIT[action.format]);
      return { ...series, format: action.format, games };
    }

    case 'set-team':
      return { ...series, teams: { ...series.teams, [action.side]: action.name } };

    case 'start-game': {
      if (series.games.length >= GAME_LIMIT[series.format]) return series;
      const last = currentGame(series);
      if (last && !isGameComplete(last)) return series;
      const game: GameDraft = {
        gameNumber: series.games.length + 1,
        firstBanSide: action.firstBanSide,
        actions: [],
      };
      return { ...series, games: [...series.games, game] };
    }

    case 'draft': {
      const game = currentGame(series);
      if (!canDraft(series.mode, priorGames(series), game, action.championId).ok) return series;
      const step = nextStep(game!)!;
      const next: DraftAction = {
        seq: step.seq,
        type: step.type,
        side: step.side,
        championId: action.championId,
      };
      return {
        ...series,
        games: [...series.games.slice(0, -1), { ...game!, actions: [...game!.actions, next] }],
      };
    }

    case 'undo': {
      const game = currentGame(series);
      if (!game) return series;
      if (game.actions.length > 0) {
        return {
          ...series,
          games: [...series.games.slice(0, -1), { ...game, actions: game.actions.slice(0, -1) }],
        };
      }
      return { ...series, games: series.games.slice(0, -1) };
    }

    case 'reset':
      return createSeries(action.format ?? series.format, series.mode);

    default:
      return series;
  }
}
