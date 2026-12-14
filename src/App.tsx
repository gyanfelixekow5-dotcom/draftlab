import { ChampionPool } from './components/ChampionPool';
import { DraftBoard } from './components/DraftBoard';
import { SeriesBar } from './components/SeriesBar';
import { nextStep } from './domain/draft';
import { currentGame, lockedFor, priorGames, usedThisGame } from './state/series';
import { useSeries } from './state/useSeries';

export default function App() {
  const [series, dispatch] = useSeries();

  const game = currentGame(series);
  const step = game ? nextStep(game) : undefined;
  const locked = step ? lockedFor(series.mode, priorGames(series), step.side) : new Map();
  const used = usedThisGame(game);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="mark">DL</span>
          <div>
            <h1>DraftLab</h1>
            <p>Fearless draft board for League of Legends</p>
          </div>
        </div>
        <SeriesBar series={series} dispatch={dispatch} />
      </header>

      <div className="layout">
        <ChampionPool
          locked={locked}
          used={used}
          currentSide={step?.side}
          disabled={!game || !step}
          onPick={(championId) => dispatch({ type: 'draft', championId })}
        />

        <main className="stage">
          <DraftBoard
            series={series}
            onStartGame={(firstBanSide) => dispatch({ type: 'start-game', firstBanSide })}
            onTeam={(side, name) => dispatch({ type: 'set-team', side, name })}
          />
          <p className="footnote">
            Grayed champions are unavailable: already used this game, or locked by fearless draft. The
            number badge shows which game locked it.
          </p>
        </main>
      </div>
    </div>
  );
}
