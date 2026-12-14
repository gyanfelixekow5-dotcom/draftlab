import type { Dispatch } from 'react';
import type { FearlessMode } from '../domain/draft';
import { GAME_LIMIT, type Series, type SeriesAction, type SeriesFormat } from '../state/series';

const MODES: ReadonlyArray<{ value: FearlessMode; label: string; hint: string }> = [
  { value: 'hard', label: 'Hard', hint: 'picked once = gone for both teams' },
  { value: 'soft', label: 'Soft', hint: 'locked only for the team that picked it' },
  { value: 'off', label: 'Off', hint: 'no lockout' },
];

export function SeriesBar({
  series,
  dispatch,
}: {
  series: Series;
  dispatch: Dispatch<SeriesAction>;
}) {
  const mode = MODES.find((m) => m.value === series.mode)!;

  return (
    <div className="bar">
      <label className="field">
        <span>Format</span>
        <select
          value={series.format}
          onChange={(e) => dispatch({ type: 'set-format', format: e.target.value as SeriesFormat })}
        >
          {(Object.keys(GAME_LIMIT) as SeriesFormat[]).map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </label>

      <div className="field grow">
        <span>Fearless</span>
        <div className="seg">
          {MODES.map((m) => (
            <button
              key={m.value}
              className={series.mode === m.value ? 'seg-btn on' : 'seg-btn'}
              onClick={() => dispatch({ type: 'set-mode', mode: m.value })}
              title={m.hint}
            >
              {m.label}
            </button>
          ))}
        </div>
        <small className="muted">{mode.hint}</small>
      </div>

      <div className="bar-actions">
        <button className="btn ghost" onClick={() => dispatch({ type: 'undo' })}>
          Undo
        </button>
        <button
          className="btn ghost"
          onClick={() => {
            if (confirm('Clear this series and start over?')) dispatch({ type: 'reset' });
          }}
        >
          Reset
        </button>
      </div>
    </div>
  );
}
