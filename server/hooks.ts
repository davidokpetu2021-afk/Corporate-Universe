// The few game services that the new simulation files need from domain.ts.
//
// domain.ts imports fitness, housing and family, so those files must not import
// domain.ts back. domain.ts fills in these functions at load time instead.
export interface GameHooks {
  /** Send a notification to the player. */
  notify(playerId: string, app: string, title: string, body: string, eventId?: string | null): void;
  /** Take money from the personal wallet. False when the wallet is short. */
  charge(playerId: string, amount: number, type: string, description: string, timestamp: string): boolean;
  /** Add money to the personal wallet. */
  credit(playerId: string, amount: number, type: string, description: string, timestamp: string): void;
  /** Write a world event and return its id. */
  recordEvent(playerId: string, type: string, payload: unknown, source: string): string;
  /** Move the game clock forward and run the days that pass. */
  advanceMinutes(playerId: string, minutes: number): string;
  /** The saved game time for this player. */
  getNow(playerId: string): string;
}

/** A rule the player broke. The API turns it into a clear 400 message. */
export class RuleError extends Error {}

let installed: GameHooks | null = null;

export function setGameHooks(hooks: GameHooks): void {
  installed = hooks;
}

export function gameHooks(): GameHooks {
  if (!installed) throw new Error("Game hooks are not installed yet.");
  return installed;
}
