// The few game services that the new simulation files need from domain.ts.
//
// domain.ts imports fitness, housing and family, so those files must not import
// domain.ts back. domain.ts fills in these functions at load time instead.
export interface NotificationExtra {
  /** Who sent the message. Shown in the mail app. */
  sender?: string;
  /** A document that belongs to the message. */
  attachment?: { label: string; kind: string; ref: string };
  /** In-app route that opens the source record. */
  action?: string;
  /** High priority notifications get a banner immediately. */
  priority?: "normal" | "high";
  /** Calendar entry that this notification is about, so the player can act on it. */
  calendarEventId?: string;
}

export interface GameHooks {
  /** Send a notification to the player. */
  notify(
    playerId: string,
    app: string,
    title: string,
    body: string,
    eventId?: string | null,
    extra?: NotificationExtra,
  ): void;
  /** Balance of one ledger account. */
  balance(playerId: string, accountId: string): number;
  /** Post money to any account. False when the database refuses the entry. */
  post(
    playerId: string,
    accountId: string,
    amount: number,
    type: string,
    description: string,
    timestamp: string,
    idempotencyKey?: string,
  ): boolean;
  /** The operating account of the player's own company, if any. */
  companyAccount(playerId: string): string | null;
  /** Display name of the player. */
  playerName(playerId: string): string;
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

/** A rule the player broke. The API turns it into a clear message. */
export class RuleError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

let installed: GameHooks | null = null;

export function setGameHooks(hooks: GameHooks): void {
  installed = hooks;
}

export function gameHooks(): GameHooks {
  if (!installed) throw new Error("Game hooks are not installed yet.");
  return installed;
}
