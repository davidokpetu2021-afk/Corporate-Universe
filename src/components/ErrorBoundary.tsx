import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

const RELOAD_FLAG = "cuniverse.chunk-reload";
/** Do not auto-reload again inside this window, so a still-broken file shows the message instead of looping. */
const RELOAD_WINDOW_MS = 10000;

/** True when a deploy replaced the old files while this tab was open. */
function isChunkError(error: Error): boolean {
  return /dynamically imported module|Importing a module script failed|Loading chunk .* failed|error loading dynamically imported module/i.test(
    String(error?.message ?? ""),
  );
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error("ErrorBoundary caught:", error, info.componentStack);
    // A chunk error means the game was updated. Refresh once, then show the message if it still fails.
    if (isChunkError(error)) {
      try {
        const lastReload = Number(sessionStorage.getItem(RELOAD_FLAG) ?? 0);
        if (!lastReload || Date.now() - lastReload > RELOAD_WINDOW_MS) {
          sessionStorage.setItem(RELOAD_FLAG, String(Date.now()));
          window.location.reload();
        }
      } catch {
        // Storage blocked: the Reload button still works.
      }
    }
  }

  reset = () => this.setState({ error: null });

  render() {
    if (this.state.error) {
      const chunk = isChunkError(this.state.error);
      return (
        <div className="center-load">
          <span style={{ fontWeight: 650 }}>
            {chunk ? "A new version of the game is out." : "Something went wrong."}
          </span>
          <span className="small muted">
            {chunk ? "Reload to open the latest version." : "Reload the page and try again."}
          </span>
          <div className="row" style={{ gap: 8, marginTop: 12 }}>
            {!chunk ? (
              <button type="button" className="btn btn-sm" onClick={this.reset}>
                Try again
              </button>
            ) : null}
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
