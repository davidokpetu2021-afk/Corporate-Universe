import { useGame } from "../state/GameContext";
import { Banner } from "../components/Bits";
import { shortDate } from "../lib/format";

// Shown when a game ends. No game screen opens while this is on screen.
export default function GameOverScreen() {
  const { state, startNewGame, busy, error } = useGame();
  if (!state) return null;
  const c = state.character;
  return (
    <div className="onboard">
      <div className="col" style={{ gap: 8 }}>
        <span className="brand-mark">THE CORPORATE UNIVERSE</span>
        <h1 className="page-title">Game over</h1>
      </div>
      {error ? <Banner tone="bad">{error}</Banner> : null}
      <div className="card col" style={{ gap: 8 }}>
        <span style={{ fontWeight: 650 }}>
          {c.first_name} {c.surname}
        </span>
        <span className="small muted">
          {state.gameOver
            ? `The illness ran its course on ${shortDate(state.gameOver)}.`
            : "This game has ended."}
        </span>
        <span className="small muted">
          Day {state.save.day}. The story ends here. This game can no longer be played.
        </span>
      </div>
      <button className="btn btn-accent" disabled={busy !== null} onClick={() => void startNewGame()}>
        {busy === "new-game" ? "Clearing the old game…" : "Start a new game"}
      </button>
    </div>
  );
}
