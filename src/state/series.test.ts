import { describe, expect, it } from 'vitest';
import { DRAFT_ORDER_BLUE_FIRST } from '../domain/draft';
import {
  canDraft,
  createSeries,
  currentGame,
  isGameComplete,
  lockedFor,
  seriesReducer,
  usedThisGame,
  type Series,
} from './series';

/** Fill the current game completely with generated champion ids. */
function fillGame(series: Series, prefix = 'c'): Series {
  const game = currentGame(series);
  const order = game ? DRAFT_ORDER_BLUE_FIRST.length : 0;
  let s = series;
  for (let i = 0; i < order; i++) {
    s = seriesReducer(s, { type: 'draft', championId: `${prefix}${i + 1}` });
  }
  return s;
}

const started = (mode: 'off' | 'soft' | 'hard' = 'hard') =>
  seriesReducer(createSeries('Bo3', mode), { type: 'start-game', firstBanSide: 'blue' });

describe('series setup', () => {
  it('starts empty', () => {
    const s = createSeries();
    expect(s.games).toHaveLength(0);
    expect(s.format).toBe('Bo3');
    expect(s.mode).toBe('hard');
  });

  it('creates game 1 with no actions', () => {
    const s = started();
    expect(s.games).toHaveLength(1);
    expect(currentGame(s)?.gameNumber).toBe(1);
    expect(currentGame(s)?.actions).toHaveLength(0);
  });

  it('refuses a new game while the current one is incomplete', () => {
    const s = started();
    const again = seriesReducer(s, { type: 'start-game', firstBanSide: 'red' });
    expect(again).toBe(s);
  });

  it('allows a new game once the current one is complete', () => {
    const s = fillGame(started());
    expect(isGameComplete(currentGame(s))).toBe(true);
    const next = seriesReducer(s, { type: 'start-game', firstBanSide: 'red' });
    expect(next.games).toHaveLength(2);
    expect(currentGame(next)?.gameNumber).toBe(2);
    expect(currentGame(next)?.firstBanSide).toBe('red');
  });

  it('stops at the format limit', () => {
    let s = seriesReducer(createSeries('Bo1', 'hard'), { type: 'start-game', firstBanSide: 'blue' });
    s = fillGame(s);
    const extra = seriesReducer(s, { type: 'start-game', firstBanSide: 'blue' });
    expect(extra.games).toHaveLength(1);
  });

  it('truncates games when the format shrinks', () => {
    let s = fillGame(started());
    s = seriesReducer(s, { type: 'start-game', firstBanSide: 'red' });
    expect(s.games).toHaveLength(2);
    s = seriesReducer(s, { type: 'set-format', format: 'Bo1' });
    expect(s.games).toHaveLength(1);
  });
});

describe('drafting', () => {
  it('assigns actions to the side the order dictates', () => {
    let s = started();
    s = seriesReducer(s, { type: 'draft', championId: 'Aatrox' });
    const [first] = currentGame(s)!.actions;
    expect(first).toEqual({ seq: 1, type: 'ban', side: 'blue', championId: 'Aatrox' });
  });

  it('refuses the same champion twice in one game', () => {
    let s = started();
    s = seriesReducer(s, { type: 'draft', championId: 'Aatrox' });
    const before = s;
    s = seriesReducer(s, { type: 'draft', championId: 'Aatrox' });
    expect(s).toBe(before);
    expect(usedThisGame(currentGame(s)).has('Aatrox')).toBe(true);
  });

  it('refuses to draft before a game exists', () => {
    const s = createSeries();
    expect(seriesReducer(s, { type: 'draft', championId: 'Aatrox' })).toBe(s);
    expect(canDraft('hard', [], undefined, 'Aatrox').ok).toBe(false);
  });
});

describe('fearless across games', () => {
  // c7 is blue's first pick of game 1.
  const game1Done = () => fillGame(started('hard'));
  const game2 = (mode: 'off' | 'soft' | 'hard') =>
    seriesReducer(
      fillGame(seriesReducer(createSeries('Bo3', mode), { type: 'start-game', firstBanSide: 'blue' }), 'c'),
      { type: 'start-game', firstBanSide: 'blue' },
    );

  it("'hard' blocks a game-1 pick for both sides in game 2", () => {
    const s = game2('hard');
    // step 1 is a blue ban; draft it, then step 2 is red.
    const afterBan = seriesReducer(s, { type: 'draft', championId: 'x1' });
    expect(canDraft('hard', s.games.slice(0, -1), currentGame(afterBan), 'c7')).toEqual({
      ok: false,
      reason: 'Locked by fearless draft',
    });
  });

  it("'soft' blocks a game-1 pick only for the team that picked it", () => {
    const s = game2('soft');
    const prior = s.games.slice(0, -1);
    const afterBan = seriesReducer(s, { type: 'draft', championId: 'x1' });
    // step 2 belongs to red, who did not pick c7.
    expect(canDraft('soft', prior, currentGame(afterBan), 'c7')).toEqual({ ok: true });
    // step 1 belonged to blue, who did pick c7.
    expect(canDraft('soft', prior, currentGame(s), 'c7').ok).toBe(false);
  });

  it("'off' allows a repeat pick", () => {
    const s = game2('off');
    expect(canDraft('off', s.games.slice(0, -1), currentGame(s), 'c7')).toEqual({ ok: true });
  });

  it('reports where a lock came from', () => {
    const s = game1Done();
    const locked = lockedFor('hard', s.games, 'red');
    expect(locked.get('c7')).toEqual({ side: 'blue', gameNumber: 1 });
    expect(locked.size).toBe(10);
  });

  it('does not lock bans', () => {
    const s = game1Done();
    // c1 and c2 are the first two bans.
    const locked = lockedFor('hard', s.games, 'blue');
    expect(locked.has('c1')).toBe(false);
    expect(locked.has('c2')).toBe(false);
  });
});

describe('undo', () => {
  it('removes the last action', () => {
    let s = started();
    s = seriesReducer(s, { type: 'draft', championId: 'Aatrox' });
    s = seriesReducer(s, { type: 'undo' });
    expect(currentGame(s)?.actions).toHaveLength(0);
  });

  it('removes the game once it is empty', () => {
    let s = started();
    s = seriesReducer(s, { type: 'undo' });
    expect(s.games).toHaveLength(0);
  });

  it('does nothing on an empty series', () => {
    const s = createSeries();
    expect(seriesReducer(s, { type: 'undo' })).toBe(s);
  });
});

describe('reset', () => {
  it('clears games but keeps the mode', () => {
    const s = seriesReducer(fillGame(started('soft')), { type: 'reset' });
    expect(s.games).toHaveLength(0);
    expect(s.mode).toBe('soft');
  });
});
