import { championName } from '../data/champions';
import { nextStep, type Side } from '../domain/draft';
import { GAME_LIMIT, currentGame, isGameComplete, seriesComplete, type Series } from '../state/series';

const phaseLabel = (seq: number): string =>
  seq <= 6 ? 'Ban phase 1' : seq <= 12 ? 'Pick phase 1' : seq <= 16 ? 'Ban phase 2' : 'Pick phase 2';

interface SlotProps {
  championId: string | undefined;
  kind: 'ban' | 'pick';
  index: number;
  active: boolean;
}

function Slot({ championId, kind, index, active }: SlotProps) {
  const classes = ['slot', kind, championId ? 'filled' : 'empty', active ? 'active' : ''].join(' ');
  return (
    <div className={classes} title={championId ? championName(championId) : undefined}>
      <span className="slot-idx">{index + 1}</span>
      <span className="slot-name">{championId ? championName(championId) : '—'}</span>
    </div>
  );
}

interface TeamPanelProps {
  side: Side;
  name: string;
  series: Series;
}

function TeamPanel({ side, name, series }: TeamPanelProps) {
  const game = currentGame(series);
  const actions = game?.actions ?? [];
  const step = game ? nextStep(game) : undefined;

  const bans = actions.filter((a) => a.type === 'ban' && a.side === side);
  const picks = actions.filter((a) => a.type === 'pick' && a.side === side);
  const activeIdx = (kind: 'ban' | 'pick') =>
    step?.side === side && step.type === kind ? (kind === 'ban' ? bans.length : picks.length) : -1;

  return (
    <section className={`team ${side}`}>
      <header>
        <span className={`dot ${side}`} />
        <h2>{name}</h2>
        <span className="side-label">{side} side</span>
      </header>

      <div className="row-label">Bans</div>
      <div className="slots">
        {Array.from({ length: 5 }, (_, i) => (
          <Slot key={i} kind="ban" index={i} championId={bans[i]?.championId} active={activeIdx('ban') === i} />
        ))}
      </div>

      <div className="row-label">Picks</div>
      <div className="slots">
        {Array.from({ length: 5 }, (_, i) => (
          <Slot key={i} kind="pick" index={i} championId={picks[i]?.championId} active={activeIdx('pick') === i} />
        ))}
      </div>
    </section>
  );
}

export interface DraftBoardProps {
  series: Series;
  onStartGame: (firstBanSide: Side) => void;
  onTeam: (side: Side, name: string) => void;
}

export function DraftBoard({ series, onStartGame, onTeam }: DraftBoardProps) {
  const game = currentGame(series);
  const limit = GAME_LIMIT[series.format];

  if (!game) {
    return (
      <section className="start">
        <h2>Start the series</h2>
        <p className="muted">
          {series.format} · {series.games.length === 0 ? 'no games yet' : `${series.games.length} played`}
        </p>
        <p className="muted small">
          Which side takes the first ban? The side that bans first also picks first — the two are linked in
          every game of the dataset.
        </p>
        <div className="start-actions">
          <button className="btn blue" onClick={() => onStartGame('blue')}>
            Blue bans first
          </button>
          <button className="btn red" onClick={() => onStartGame('red')}>
            Red bans first
          </button>
        </div>
      </section>
    );
  }

  const step = nextStep(game);
  const complete = isGameComplete(game);
  const done = seriesComplete(series);

  return (
    <section className="board">
      <div className="board-head">
        <div className="game-tabs">
          <span className="tab on">Game {game.gameNumber}</span>
          <span className="muted small">
            of {limit} · {game.gameNumber}/{series.games.length}
          </span>
        </div>
        <div className="step-info">
          {step ? (
            <>
              <span className={`dot ${step.side}`} />
              <strong>Step {step.seq}</strong>
              <span className="muted">/ 20 · {phaseLabel(step.seq)}</span>
            </>
          ) : (
            <span className="muted">Draft complete</span>
          )}
        </div>
      </div>

      <div className="teams">
        <TeamPanel side="blue" name={series.teams.blue} series={series} />
        <TeamPanel side="red" name={series.teams.red} series={series} />
      </div>

      <div className="board-foot">
        <input
          className="team-input"
          value={series.teams.blue}
          onChange={(e) => onTeam('blue', e.target.value)}
          aria-label="Blue team name"
        />
        <input
          className="team-input"
          value={series.teams.red}
          onChange={(e) => onTeam('red', e.target.value)}
          aria-label="Red team name"
        />
        {complete && !done && (
          <button className="btn" onClick={() => onStartGame('blue')}>
            Start game {game.gameNumber + 1}
          </button>
        )}
        {complete && done && <span className="muted small">Series complete</span>}
      </div>
    </section>
  );
}
