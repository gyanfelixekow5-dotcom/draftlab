import { useMemo, useState } from 'react';
import { ALL_TAGS, CHAMPIONS } from '../data/champions';
import type { Side } from '../domain/draft';

export interface ChampionPoolProps {
  locked: ReadonlyMap<string, { readonly side: Side; readonly gameNumber: number }>;
  used: ReadonlySet<string>;
  currentSide: Side | undefined;
  disabled: boolean;
  onPick: (championId: string) => void;
}

export function ChampionPool({ locked, used, currentSide, disabled, onPick }: ChampionPoolProps) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CHAMPIONS.filter((c) => {
      if (tag && !c.tags.includes(tag)) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.tags.some((t) => t.toLowerCase().includes(q));
    });
  }, [query, tag]);

  const availableCount = visible.filter((c) => !used.has(c.id) && !locked.has(c.id)).length;

  return (
    <aside className="pool">
      <div className="pool-head">
        <div className="pool-title-row">
          <div>
            <p className="eyebrow">Champion Pool</p>
            <h2 className="pool-title">Pick or ban a champion</h2>
          </div>
          <span className="pill">{visible.length} shown</span>
        </div>
        <input
          className="search"
          type="search"
          placeholder="Search champions..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search champions"
        />
        <div className="counts">
          {currentSide ? (
            <>
              <span className={`dot ${currentSide}`} />
              <strong className={currentSide}>{currentSide}</strong> to act
            </>
          ) : (
            <span className="muted">Start a game to draft</span>
          )}
          <span className="muted">· {availableCount} available</span>
        </div>
      </div>

      <div className="tags">
        <button className={tag === null ? 'tag on' : 'tag'} onClick={() => setTag(null)}>
          All
        </button>
        {ALL_TAGS.map((t) => (
          <button key={t} className={tag === t ? 'tag on' : 'tag'} onClick={() => setTag(t)}>
            {t}
          </button>
        ))}
      </div>

      <div className="grid" aria-label="Champion grid">
        {visible.map((c) => {
          const lock = locked.get(c.id);
          const isUsed = used.has(c.id);
          const bad = isUsed || Boolean(lock);
          const status = isUsed ? 'used' : lock ? 'locked' : 'open';
          return (
            <button
              key={c.id}
              type="button"
              className={`champ ${status} ${disabled ? 'idle' : ''}`}
              disabled={disabled || bad}
              onClick={() => onPick(c.id)}
              title={
                isUsed
                  ? 'Already used in this game'
                  : lock
                    ? `Locked: picked by ${lock.side} in game ${lock.gameNumber}`
                    : c.tags.join(', ')
              }
            >
              <span className="champ-name">{c.name}</span>
              {lock && <span className="champ-lock" aria-label={`Locked in game ${lock.gameNumber}`}>{lock.gameNumber}</span>}
            </button>
          );
        })}
        {visible.length === 0 && <p className="muted empty">No champions match that filter.</p>}
      </div>
    </aside>
  );
}
