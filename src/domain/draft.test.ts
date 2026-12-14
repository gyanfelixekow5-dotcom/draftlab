import { describe, expect, it } from 'vitest';
import {
  DRAFT_ORDER_BLUE_FIRST,
  DRAFT_ORDER_RED_FIRST,
  availableChampions,
  bansFor,
  draftOrder,
  isAvailable,
  lockedChampions,
  nextStep,
  picksFor,
  validateGame,
  type Champion,
  type DraftAction,
  type GameDraft,
} from './draft';

/** Compact signature: type initial + side initial, e.g. "Bb Br Pb Pr ...". */
const signature = (steps: readonly { type: string; side: string }[]) =>
  steps.map((s) => `${s.type[0].toUpperCase()}${s.side[0]}`).join(' ');

const action = (seq: number, type: 'ban' | 'pick', side: 'blue' | 'red', championId: string): DraftAction =>
  ({ seq, type, side, championId });

describe('draft order', () => {
  // This exact string was extracted from GRID series 2914448, then found in
  // 15 more games. If this test breaks, the order no longer matches reality.
  const OBSERVED_BLUE_FIRST = 'Bb Br Bb Br Bb Br Pb Pr Pr Pb Pb Pr Br Bb Br Bb Pr Pb Pb Pr';

  it('matches the order observed in the GRID feed', () => {
    expect(signature(DRAFT_ORDER_BLUE_FIRST)).toBe(OBSERVED_BLUE_FIRST);
  });

  it('has 20 steps: 6 bans, 6 picks, 4 bans, 4 picks', () => {
    expect(DRAFT_ORDER_BLUE_FIRST).toHaveLength(20);
    expect(DRAFT_ORDER_BLUE_FIRST.map((s) => s.type).join(',')).toBe(
      'ban,ban,ban,ban,ban,ban,pick,pick,pick,pick,pick,pick,ban,ban,ban,ban,pick,pick,pick,pick',
    );
  });

  it('gives each side 5 bans and 5 picks', () => {
    for (const side of ['blue', 'red'] as const) {
      const steps = DRAFT_ORDER_BLUE_FIRST.filter((s) => s.side === side);
      expect(steps.filter((s) => s.type === 'ban')).toHaveLength(5);
      expect(steps.filter((s) => s.type === 'pick')).toHaveLength(5);
    }
  });

  it('red-first order is the exact mirror', () => {
    expect(DRAFT_ORDER_RED_FIRST).toHaveLength(20);
    DRAFT_ORDER_BLUE_FIRST.forEach((blueStep, i) => {
      const redStep = DRAFT_ORDER_RED_FIRST[i];
      expect(redStep.seq).toBe(blueStep.seq);
      expect(redStep.type).toBe(blueStep.type);
      expect(redStep.side).not.toBe(blueStep.side);
    });
  });

  it('the side that bans first also picks first', () => {
    for (const order of [DRAFT_ORDER_BLUE_FIRST, DRAFT_ORDER_RED_FIRST]) {
      const firstBan = order.find((s) => s.type === 'ban')!;
      const firstPick = order.find((s) => s.type === 'pick')!;
      expect(firstPick.side).toBe(firstBan.side);
    }
  });

  it('draftOrder selects by first-ban side', () => {
    expect(draftOrder('blue')).toBe(DRAFT_ORDER_BLUE_FIRST);
    expect(draftOrder('red')).toBe(DRAFT_ORDER_RED_FIRST);
  });
});

describe('stepping a draft', () => {
  const empty: GameDraft = { gameNumber: 1, firstBanSide: 'blue', actions: [] };

  it('starts at step 1 and advances as actions are recorded', () => {
    expect(nextStep(empty)?.seq).toBe(1);
    expect(nextStep({ ...empty, actions: [action(1, 'ban', 'blue', 'a')] })?.seq).toBe(2);
  });

  it('is undefined once all 20 steps are done', () => {
    const full = DRAFT_ORDER_BLUE_FIRST.map((s, i) => action(s.seq, s.type, s.side, `c${i}`));
    expect(nextStep({ ...empty, actions: full })).toBeUndefined();
  });
});

describe('fearless lockout', () => {
  const game1: GameDraft = {
    gameNumber: 1,
    firstBanSide: 'blue',
    actions: [
      action(1, 'ban', 'blue', 'ban-only-blue'),
      action(2, 'ban', 'red', 'ban-only-red'),
      action(7, 'pick', 'blue', 'Azir'),
      action(8, 'pick', 'red', 'Rumble'),
    ],
  };

  it("'off' locks nothing", () => {
    expect(lockedChampions('off', [game1], 'blue').size).toBe(0);
    expect(isAvailable('off', [game1], 'blue', 'Azir')).toBe(true);
  });

  it("'soft' locks a champion only for the team that picked it", () => {
    expect(isAvailable('soft', [game1], 'blue', 'Azir')).toBe(false);
    expect(isAvailable('soft', [game1], 'red', 'Azir')).toBe(true);
    expect(isAvailable('soft', [game1], 'red', 'Rumble')).toBe(false);
    expect(isAvailable('soft', [game1], 'blue', 'Rumble')).toBe(true);
  });

  it("'hard' locks a champion for both teams", () => {
    expect(isAvailable('hard', [game1], 'blue', 'Azir')).toBe(false);
    expect(isAvailable('hard', [game1], 'red', 'Azir')).toBe(false);
    expect(isAvailable('hard', [game1], 'red', 'Rumble')).toBe(false);
  });

  it('bans do NOT lock champions across games', () => {
    // Verified in the data: game 2 banned 0 of game 1's picks, and bans are
    // re-usable between games in practice.
    for (const mode of ['soft', 'hard'] as const) {
      expect(isAvailable(mode, [game1], 'blue', 'ban-only-blue')).toBe(true);
      expect(isAvailable(mode, [game1], 'red', 'ban-only-blue')).toBe(true);
    }
  });

  it('locks accumulate across multiple games', () => {
    const game2: GameDraft = {
      gameNumber: 2,
      firstBanSide: 'red',
      actions: [action(7, 'pick', 'red', 'Ashe')],
    };
    const locked = lockedChampions('hard', [game1, game2], 'blue');
    expect([...locked].sort()).toEqual(['Ashe', 'Azir', 'Rumble']);
  });

  it('availableChampions filters the pool', () => {
    const pool: Champion[] = [
      { id: 'Azir', name: 'Azir' },
      { id: 'Jinx', name: 'Jinx' },
    ];
    expect(availableChampions('hard', [game1], 'blue', pool).map((c) => c.name)).toEqual(['Jinx']);
  });
});

describe('validateGame', () => {
  const game1: GameDraft = {
    gameNumber: 1,
    firstBanSide: 'blue',
    actions: [
      action(1, 'pick', 'blue', 'Azir'), // wrong: step 1 is a ban
      action(2, 'ban', 'red', 'Azir'),
      action(3, 'ban', 'blue', 'Azir'), // duplicate
    ],
  };

  it('reports wrong action types and sides', () => {
    const { ok, errors } = validateGame(game1);
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('step 1'))).toBe(true);
  });

  it('reports a champion used twice in one game', () => {
    const { errors } = validateGame(game1);
    expect(errors.some((e) => e.includes('used twice'))).toBe(true);
  });

  it('accepts a correctly ordered game', () => {
    const clean: GameDraft = {
      gameNumber: 1,
      firstBanSide: 'blue',
      actions: DRAFT_ORDER_BLUE_FIRST.map((s, i) => action(s.seq, s.type, s.side, `c${i}`)),
    };
    expect(validateGame(clean)).toEqual({ ok: true, errors: [] });
  });

  it('rejects a pick that fearless has already locked', () => {
    const prior: GameDraft = {
      gameNumber: 1,
      firstBanSide: 'blue',
      actions: [action(7, 'pick', 'blue', 'Azir')],
    };
    const next: GameDraft = {
      gameNumber: 2,
      firstBanSide: 'blue',
      actions: DRAFT_ORDER_BLUE_FIRST.map((s, i) =>
        action(s.seq, s.type, s.side, i === 6 ? 'Azir' : `c${i}`)),
    };
    const { errors } = validateGame(next, [prior], 'hard');
    expect(errors.some((e) => e.includes('locked'))).toBe(true);
  });
});

describe('helpers', () => {
  it('splits picks and bans by side', () => {
    const game: GameDraft = {
      gameNumber: 1,
      firstBanSide: 'blue',
      actions: [
        action(1, 'ban', 'blue', 'b1'),
        action(2, 'ban', 'red', 'b2'),
        action(7, 'pick', 'blue', 'Azir'),
        action(8, 'pick', 'red', 'Rumble'),
        action(9, 'pick', 'red', 'Ashe'),
      ],
    };
    expect(picksFor(game, 'blue')).toEqual(['Azir']);
    expect(picksFor(game, 'red')).toEqual(['Rumble', 'Ashe']);
    expect(bansFor(game, 'blue')).toEqual(['b1']);
    expect(bansFor(game, 'red')).toEqual(['b2']);
  });
});
