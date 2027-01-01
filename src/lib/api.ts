import type { ActionOutcome, DealsInfo, GameConfig, GameState, LedgerEntry, MealOption, Message, MonthlySpending } from "../types";

const KEY_STORAGE = "corporate-universe.player-key";

export function getPlayerKey(): string {
  let key = localStorage.getItem(KEY_STORAGE);
  if (!key) {
    key = crypto.randomUUID();
    localStorage.setItem(KEY_STORAGE, key);
  }
  return key;
}

export function resetPlayerKey(): string {
  const key = crypto.randomUUID();
  localStorage.setItem(KEY_STORAGE, key);
  return key;
}

export function setPlayerKey(key: string): void {
  localStorage.setItem(KEY_STORAGE, key);
}

export class ApiError extends Error {
  /** True when the browser could not reach the server at all. */
  network: boolean;
  constructor(message: string, network = false) {
    super(message);
    this.network = network;
  }
}

// One listener for the connection state, set by the game provider.
let connectionHandler: ((online: boolean) => void) | null = null;
export function setConnectionHandler(fn: ((online: boolean) => void) | null): void {
  connectionHandler = fn;
}

async function request<T>(path: string, body?: unknown, extraHeaders?: Record<string, string>): Promise<T> {
  let response: Response;
  const headers: Record<string, string> = { ...(extraHeaders ?? {}) };
  if (body) headers["Content-Type"] = "application/json";
  try {
    response = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: Object.keys(headers).length ? headers : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    connectionHandler?.(false);
    throw new ApiError("No connection to the game server. Your last state is still on screen.", true);
  }
  connectionHandler?.(true);
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) throw new ApiError(data.error ?? "Request failed.");
  return data as T;
}

const ADMIN_TOKEN_STORAGE = "cuniverse.admin-token";

export function getAdminToken(): string {
  try {
    return localStorage.getItem(ADMIN_TOKEN_STORAGE) ?? "";
  } catch {
    return "";
  }
}

export function setAdminToken(token: string): void {
  try {
    if (token) localStorage.setItem(ADMIN_TOKEN_STORAGE, token);
    else localStorage.removeItem(ADMIN_TOKEN_STORAGE);
  } catch {
    // The page still works for this visit if storage is blocked.
  }
}

export interface AdminPlayerSummary {
  id: string;
  displayName: string;
  createdAt: string;
  hasPassword: boolean;
  game: { now: string | null; day: number; objective: string; lastSeenAt: string | null } | null;
  character: {
    name: string;
    age: number;
    background: string;
    personality: string;
    startPath: string;
    xp: number;
    energy: number;
    food: number;
    hydration: number;
    status: string;
    locationId: string;
    locationName: string;
  } | null;
  home: {
    label: string;
    locationId: string;
    locationName: string;
    kind: string;
    tenancy: string | null;
    monthlyRent: number;
    householdSize: number;
  } | null;
  job: { role: string; company: string | null; department: string; salary: number; status: string } | null;
  accounts: { count: number; wallet: number; totalBalance: number };
  companies: { id: string; name: string; industry: string; status: string; valuation: number; cash: number }[];
  assets: { count: number; value: number };
  loans: { active: number; outstanding: number };
  activity: { unreadNotifications: number; contacts: number; messages: number };
}

export interface AdminBuildInfo {
  aiAvailable: boolean;
  aiModels: { primary: string; fallbacks?: string[] };
  worldId: string;
  saveVersion: number;
  timeScale: number;
  realHoursPerGameDay: number;
}

export interface AdminPlayersResponse {
  generatedAt: string;
  totalPlayers: number;
  players: AdminPlayerSummary[];
  build?: AdminBuildInfo;
}

export interface AdminStorageResponse {
  databaseBytes: number;
  backupCount: number;
  lastBackupAt: string | null;
  stale: boolean;
  backups: { name: string; bytes: number; createdAt: string }[];
}

export interface AdminCheckResponse {
  ok: true;
  name: string;
  tables: number;
  players: number;
  saves: number;
}

export const api = {
  config: () => request<GameConfig>("/api/config"),
  deleteGame: () => request<{ ok: boolean }>("/api/player/delete", { playerKey: getPlayerKey() }),
  loginPlayer: (name: string, password: string) =>
    request<{ playerKey: string }>("/api/player/login", { name, password }),
  setPlayerPassword: (password: string) =>
    request<{ ok: boolean }>("/api/player/password", { playerKey: getPlayerKey(), password }),
  rotateRecoveryCode: (playerKey: string) =>
    request<{ playerKey: string }>("/api/player/rotate", { playerKey }),
  adminStatus: () => request<{ hasPassword: boolean; hasRecoveryCode: boolean }>("/api/admin/status"),
  adminSetup: (password: string) =>
    request<{ token: string; recoveryCode: string }>("/api/admin/setup", { password }),
  adminLogin: (password: string) =>
    request<{ token: string; recoveryCode?: string }>("/api/admin/login", { password }),
  adminReset: (recoveryCode: string, newPassword: string) =>
    request<{ token: string; recoveryCode: string }>("/api/admin/reset", { recoveryCode, newPassword }),
  adminRecovery: (token: string) =>
    request<{ recoveryCode: string }>("/api/admin/recovery", {}, { Authorization: `Bearer ${token}` }),
  adminLogout: (token: string) => request<{ ok: boolean }>("/api/admin/logout", { token }),
  adminPlayers: (token: string) =>
    request<AdminPlayersResponse>("/api/admin/players", undefined, { Authorization: `Bearer ${token}` }),
  adminDeletePlayer: (token: string, playerId: string) =>
    request<{ ok: boolean; id: string }>("/api/admin/players/delete", { playerId }, { Authorization: `Bearer ${token}` }),
  adminStorage: (token: string) =>
    request<AdminStorageResponse>("/api/admin/storage", undefined, { Authorization: `Bearer ${token}` }),
  adminCheckBackup: (token: string, name: string) =>
    request<AdminCheckResponse>("/api/admin/backup/check", { name }, { Authorization: `Bearer ${token}` }),
  adminRestoreBackup: (token: string, name: string) =>
    request<{ ok: boolean; restored: string; safetyBackup: string | null }>(
      "/api/admin/backup/restore",
      { name },
      { Authorization: `Bearer ${token}` },
    ),
  loadState: () => request<GameState | { player: null }>(`/api/state?key=${encodeURIComponent(getPlayerKey())}`),
  loadStateForKey: (key: string) => request<GameState | { player: null }>(`/api/state?key=${encodeURIComponent(key)}`),
  ledger: () =>
    request<{ transactions: LedgerEntry[] }>(`/api/ledger?key=${encodeURIComponent(getPlayerKey())}`),
  spending: () =>
    request<{ spending: MonthlySpending[] }>(`/api/spending?key=${encodeURIComponent(getPlayerKey())}`),
  createCharacter: (input: Record<string, unknown>) =>
    request<GameState>("/api/character", { playerKey: getPlayerKey(), ...input }),
  updateLook: (input: { face: string; skinTone: string; hair: string; attire: string; gender: string }) =>
    request<{ message: string; state: GameState }>("/api/character/look", { playerKey: getPlayerKey(), ...input }),
  advanceTime: (days: number) => request<{ state: GameState }>("/api/time", { playerKey: getPlayerKey(), days }),
  visit: (locationId: string) =>
    request<{ summary: string; state: GameState }>("/api/visit", { playerKey: getPlayerKey(), locationId }),
  waitUntil: (target: "opening" | "evening") =>
    request<{ message: string; state: GameState }>("/api/wait", { playerKey: getPlayerKey(), target }),
  meals: () => request<{ place: "home" | "restaurant" | "hotel"; meals: MealOption[] }>(`/api/meals?key=${encodeURIComponent(getPlayerKey())}`),
  deliveryMeals: () =>
    request<{ place: "delivery"; deliveryFee: number; meals: MealOption[] }>(
      `/api/meals?key=${encodeURIComponent(getPlayerKey())}&delivery=1`,
    ),
  orderMeal: (mealId: string, delivery = false) =>
    request<{ message: string; state: GameState }>("/api/meals", {
      playerKey: getPlayerKey(),
      mealId,
      ...(delivery ? { delivery: true } : {}),
    }),
  cafeteriaMeal: () =>
    request<{ message: string; state: GameState }>("/api/cafeteria", { playerKey: getPlayerKey() }),
  sleep: (hours: number) =>
    request<{ message: string; state: GameState }>("/api/sleep", { playerKey: getPlayerKey(), hours }),
  purchase: (businessId: string, category: string, quantity: number) =>
    request<{ message: string; state: GameState }>("/api/purchase", { playerKey: getPlayerKey(), businessId, category, quantity }),
  sendMessage: (npcId: string, body: string, channel: "phone" | "face_to_face" = "phone") =>
    request<{ reply: string | null; fallback?: boolean; state: GameState }>("/api/messages", {
      playerKey: getPlayerKey(),
      npcId,
      body,
      channel,
    }),
  threadArchive: (npcId: string, channel: "phone" | "face_to_face" = "phone") =>
    request<{ messages: Message[] }>(
      `/api/messages/archive?key=${encodeURIComponent(getPlayerKey())}&npcId=${encodeURIComponent(npcId)}&channel=${channel}`,
    ),
  clearChat: (npcId: string, channel: "phone" | "face_to_face" = "phone") =>
    request<{ cleared: number; state: GameState }>("/api/messages/clear", {
      playerKey: getPlayerKey(),
      npcId,
      channel,
    }),
  askForNumber: (npcId: string) =>
    request<{ given: boolean; phone: string | null; line: string; state: GameState }>("/api/contacts/ask", {
      playerKey: getPlayerKey(),
      npcId,
    }),
  addContact: (number: string) =>
    request<{ npcId: string; name: string; phone: string; message: string; state: GameState }>(
      "/api/contacts/add",
      { playerKey: getPlayerKey(), number },
    ),
  executeAction: (actionId: string, slot?: { startAt: string; minutes: number }) =>
    request<ActionOutcome>("/api/npc-actions/execute", {
      playerKey: getPlayerKey(),
      actionId,
      ...(slot ? { slot } : {}),
    }),
  cancelAction: (actionId: string) =>
    request<{ ok: boolean; status: string; message: string; state: GameState }>("/api/npc-actions/cancel", { playerKey: getPlayerKey(), actionId }),
  cancelCalendarEvent: (eventId: string) =>
    request<{ message: string; state: GameState }>("/api/calendar/cancel", { playerKey: getPlayerKey(), eventId }),
  rescheduleCalendarEvent: (eventId: string, slot: { startAt: string; minutes: number }) =>
    request<{ message: string; state: GameState }>("/api/calendar/reschedule", {
      playerKey: getPlayerKey(),
      eventId,
      slot,
    }),
  applyToJob: (vacancyId: string) =>
    request<{ message: string; state: GameState }>("/api/applications", { playerKey: getPlayerKey(), vacancyId }),
  submitInterview: (applicationId: string, answers: string[]) =>
    request<{ status: string; message: string; state: GameState }>(
      `/api/applications/${encodeURIComponent(applicationId)}/interview`,
      { playerKey: getPlayerKey(), answers },
    ),
  respondToOffer: (applicationId: string, action: "accept" | "decline" | "negotiate") =>
    request<{ status: string; message: string; state: GameState }>(
      `/api/applications/${encodeURIComponent(applicationId)}/offer`,
      { playerKey: getPlayerKey(), action },
    ),
  completeTask: (taskId: string, approach: "careful" | "fast" | "delegate" | "escalate") =>
    request<{ status: string; score: number; bonus: number; message: string; state: GameState }>(
      `/api/tasks/${encodeURIComponent(taskId)}/complete`,
      { playerKey: getPlayerKey(), approach },
    ),
  hireStaff: (department: string) =>
    request<{ message: string; state: GameState }>("/api/company/hire", {
      playerKey: getPlayerKey(),
      department,
    }),
  registerBusiness: (input: {
    categoryId: string;
    name: string;
    structure: string;
    capital: number;
    locationId: string;
    operatingLocationId?: string;
    ownership?: string;
  }) =>
    request<{ message: string; state: GameState }>("/api/company/register", {
      playerKey: getPlayerKey(),
      ...input,
    }),
  payBusinessDocument: (documentId: string) =>
    request<{ message: string; state: GameState }>("/api/company/documents", {
      playerKey: getPlayerKey(),
      documentId,
    }),
  acquirePremises: (optionId: string) =>
    request<{ message: string; state: GameState }>("/api/company/premises", {
      playerKey: getPlayerKey(),
      optionId,
    }),
  payBusinessLicence: (licenceId: string) =>
    request<{ message: string; state: GameState }>("/api/company/licences", {
      playerKey: getPlayerKey(),
      licenceId,
    }),
  businessAction: (action: string, payload: Record<string, unknown> = {}) =>
    request<{ message: string; state: GameState }>("/api/business/action", {
      playerKey: getPlayerKey(),
      action,
      payload,
    }),
  buyBoughtBusiness: (listingId: string) =>
    request<{ message: string; state: GameState }>("/api/business/buy", {
      playerKey: getPlayerKey(),
      listingId,
    }),
  setBoughtBusinessMode: (businessId: string, mode: "owner" | "manager" | "staff") =>
    request<{ message: string; state: GameState }>("/api/business/owned/mode", {
      playerKey: getPlayerKey(),
      businessId,
      mode,
    }),
  workBoughtBusiness: (businessId: string) =>
    request<{ message: string; state: GameState }>("/api/business/owned/work", {
      playerKey: getPlayerKey(),
      businessId,
    }),
  createPost: (body: string) =>
    request<{ message: string; state: GameState }>("/api/posts", { playerKey: getPlayerKey(), body }),
  toggleLike: (postId: string) =>
    request<{ liked: boolean; state: GameState }>(`/api/posts/${encodeURIComponent(postId)}/like`, {
      playerKey: getPlayerKey(),
    }),
  markRead: (id?: string, app?: string) =>
    request<{ state: GameState }>("/api/notifications/read", { playerKey: getPlayerKey(), id, app }),
  recordNotice: (text: string, tone: "good" | "bad", action?: string) =>
    request<{ state: GameState }>("/api/notifications/note", { playerKey: getPlayerKey(), text, tone, action }),
  reportRobbery: () =>
    request<{ message: string; state: GameState }>("/api/police/report-robbery", { playerKey: getPlayerKey() }),
  buyInsurance: () =>
    request<{ message: string; state: GameState }>("/api/bank/insurance", { playerKey: getPlayerKey() }),
  complainToHr: (topic?: string, detail?: string) => request<{ message: string; state: GameState }>("/api/hr/complain", { playerKey: getPlayerKey(), topic, detail }),
  completeOnboarding: () => request<{ message: string; state: GameState }>("/api/onboarding/complete", { playerKey: getPlayerKey() }),
  replyMail: (notificationId: string, text: string) => request<{ message: string; state: GameState }>("/api/mail/reply", { playerKey: getPlayerKey(), notificationId, text }),
  mailSuggestions: (notificationId: string) => request<{ suggestions: string[]; state: GameState }>("/api/mail/suggestions", { playerKey: getPlayerKey(), notificationId }),
  requestReview: () => request<{ message: string; state: GameState }>("/api/review/request", { playerKey: getPlayerKey() }),
  scheduleBoardMeeting: (input: {
    title: string;
    meetingType: string;
    inHours: number;
    durationMinutes: number;
    agenda: string[];
    directorIds?: string[];
  }) =>
    request<{ message: string; meetingId: string; state: GameState }>("/api/board/schedule", {
      playerKey: getPlayerKey(),
      ...input,
    }),
  joinBoardMeeting: (meetingId: string) =>
    request<{ message: string; state: GameState }>("/api/board/join", { playerKey: getPlayerKey(), meetingId }),
  startBoardMeeting: (meetingId: string) =>
    request<{ message: string; state: GameState }>("/api/board/start", { playerKey: getPlayerKey(), meetingId }),
  submitBoardProposal: (input: {
    meetingId: string;
    title: string;
    proposalType: string;
    amount: number;
    percent: number;
    target?: string;
    detail?: string;
  }) =>
    request<{ message: string; state: GameState }>("/api/board/proposal", {
      playerKey: getPlayerKey(),
      ...input,
    }),
  boardVote: (agendaId: string, vote: string) =>
    request<{ message: string; state: GameState }>("/api/board/vote", { playerKey: getPlayerKey(), agendaId, vote }),
  closeBoardMeeting: (meetingId: string) =>
    request<{ message: string; state: GameState }>("/api/board/close", { playerKey: getPlayerKey(), meetingId }),
  attachBoardDocument: (input: {
    meetingId: string;
    name: string;
    kind?: string;
    summary?: string;
    body?: string;
  }) =>
    request<{ message: string; documentId: string; state: GameState }>("/api/board/document", {
      playerKey: getPlayerKey(),
      ...input,
    }),
  reviewBoardDocument: (documentId: string, status: "reviewed" | "flagged", note?: string) =>
    request<{ message: string; state: GameState }>("/api/board/document/review", {
      playerKey: getPlayerKey(),
      documentId,
      status,
      note,
    }),
  pursueDeal: (dealId: string) => request<{ message: string; state: GameState }>("/api/deals/pursue", { playerKey: getPlayerKey(), dealId }),
  dealBoard: (type: string) =>
    request<DealsInfo>(`/api/deals/board?key=${encodeURIComponent(getPlayerKey())}&type=${encodeURIComponent(type)}`),
  listTraining: () => request<{ programs: any[]; hustle: any }>(`/api/training?key=${encodeURIComponent(getPlayerKey())}`),
  startTraining: (programId: string) =>
    request<{ message: string; state: GameState }>("/api/training/start", { playerKey: getPlayerKey(), programId }),
  hustleOverview: () => request<any>(`/api/hustle?key=${encodeURIComponent(getPlayerKey())}`),
  startHustleTraining: (jobId: string) =>
    request<{ message: string; state: GameState }>("/api/training/hustle/start", { playerKey: getPlayerKey(), jobId }),
  submitHustleExam: (jobId: string, answers: number[]) =>
    request<{ passed: boolean; score: number; message: string; state: GameState }>("/api/training/hustle/exam", {
      playerKey: getPlayerKey(),
      jobId,
      answers,
    }),
  transfer: (fromAccountId: string, toAccountId: string, amount: number) =>
    request<{ message: string; state: GameState }>("/api/transfer", {
      playerKey: getPlayerKey(),
      fromAccountId,
      toAccountId,
      amount,
    }),
  transferToPerson: (accountNumber: string, amount: number) =>
    request<{ message: string; state: GameState }>("/api/transfer/person", {
      playerKey: getPlayerKey(),
      accountNumber,
      amount,
    }),
  requestLoan: (amount: number, termDays?: number) =>
    request<{ approved: boolean; pending?: boolean; reviewAt?: string; message: string; state: GameState }>(
      "/api/loans",
      {
        playerKey: getPlayerKey(),
        amount,
        termDays,
      },
    ),
  buyProperty: (propertyId: string) =>
    request<{ message: string; state: GameState }>("/api/property/buy", {
      playerKey: getPlayerKey(),
      propertyId,
    }),
  repayLoan: (loanId: string, mode: "installment" | "full" = "full") =>
    request<{ message: string; state: GameState }>(`/api/loans/${encodeURIComponent(loanId)}/repay`, {
      playerKey: getPlayerKey(),
      mode,
    }),
  payBill: (billId: string) =>
    request<{ message: string; state: GameState }>(`/api/bills/${encodeURIComponent(billId)}/pay`, {
      playerKey: getPlayerKey(),
    }),
  trade: (ticker: string, side: "buy" | "sell", quantity: number) =>
    request<{ message: string; state: GameState }>("/api/trade", {
      playerKey: getPlayerKey(),
      ticker,
      side,
      quantity,
    }),
  buyTicket: (fixtureId: string) =>
    request<{ message: string; state: GameState }>("/api/sports/ticket", {
      playerKey: getPlayerKey(),
      fixtureId,
    }),
  sellProperty: (assetId: string) =>
    request<{ message: string; state: GameState }>("/api/property/sell", {
      playerKey: getPlayerKey(),
      assetId,
    }),
  gymJoin: (gymId: string, plan: string, programme: string) =>
    request<{ message: string; state: GameState }>("/api/gym/join", { playerKey: getPlayerKey(), gymId, plan, programme }),
  gymPay: () => request<{ message: string; state: GameState }>("/api/gym/pay", { playerKey: getPlayerKey() }),
  gymCancel: () => request<{ message: string; state: GameState }>("/api/gym/cancel", { playerKey: getPlayerKey() }),
  gymTrain: () => request<{ message: string; state: GameState }>("/api/gym/train", { playerKey: getPlayerKey() }),
  housingRent: (householdId: string, mode: "rent" | "lease") =>
    request<{ message: string; state: GameState }>("/api/housing/rent", { playerKey: getPlayerKey(), householdId, mode }),
  housingBuy: (householdId: string, mode: "buy" | "mortgage") =>
    request<{ message: string; state: GameState }>("/api/housing/buy", { playerKey: getPlayerKey(), householdId, mode }),
  housingMoveIn: (householdId: string) =>
    request<{ message: string; state: GameState }>("/api/housing/move-in", { playerKey: getPlayerKey(), householdId }),
  hospitalPayBill: (billId: string) =>
    request<{ message: string; state: GameState }>(`/api/hospital/bills/${encodeURIComponent(billId)}/pay`, {
      playerKey: getPlayerKey(),
    }),
  hospitalFinalCare: (choice: "loved-ones" | "affairs" | "rest") =>
    request<{ message: string; state: GameState }>("/api/hospital/final-care", {
      playerKey: getPlayerKey(),
      choice,
    }),
  familyNameChild: (pregnancyId: string, firstName: string, surname: string, delegate: boolean) =>
    request<{ message: string; state: GameState }>("/api/family/name", {
      playerKey: getPlayerKey(),
      pregnancyId,
      firstName,
      surname,
      delegate,
    }),
  romanceAsk: (npcId: string) =>
    request<{ message: string; state: GameState }>("/api/romance/ask", { playerKey: getPlayerKey(), npcId }),
  romancePropose: (npcId: string, ringId?: string) =>
    request<{ message: string; state: GameState }>("/api/romance/propose", { playerKey: getPlayerKey(), npcId, ringId }),
  romanceAnswer: (npcId: string, accept: boolean, ringId?: string) =>
    request<{ message: string; state: GameState }>("/api/romance/answer", { playerKey: getPlayerKey(), npcId, accept, ringId }),
  romanceWedding: (
    venueId: string,
    days: number,
    details?: { outfit?: string; vowStyle?: string; guests?: string[]; toastNpcId?: string | null },
  ) => request<{ message: string; state: GameState }>("/api/romance/wedding", { playerKey: getPlayerKey(), venueId, days, ...details }),
  romanceHoneymoon: (destinationId: string) =>
    request<{ message: string; state: GameState }>("/api/romance/honeymoon", { playerKey: getPlayerKey(), destinationId }),
  romanceDate: (npcId: string, placeId?: string, days?: number) =>
    request<{ message: string; state: GameState }>("/api/romance/date", { playerKey: getPlayerKey(), npcId, placeId, days }),
  romanceDivorce: (action: "suggest" | "accept" | "decline") =>
    request<{ message: string; state: GameState }>("/api/romance/divorce", { playerKey: getPlayerKey(), action }),
  romanceBuyout: (assetId: string) =>
    request<{ message: string; state: GameState }>("/api/romance/buyout", { playerKey: getPlayerKey(), assetId }),
  romanceClosure: (npcId?: string) =>
    request<{ message: string; state: GameState }>("/api/romance/closure", { playerKey: getPlayerKey(), npcId }),
  adoptionStart: (ageGroup?: string) =>
    request<{ message: string; state: GameState }>("/api/adoption/start", { playerKey: getPlayerKey(), ageGroup }),
  adoptionConsent: () =>
    request<{ message: string; state: GameState }>("/api/adoption/consent", { playerKey: getPlayerKey() }),
  adoptionPickChild: (childId: string) =>
    request<{ message: string; state: GameState }>("/api/adoption/pick-child", { playerKey: getPlayerKey(), childId }),
  adoptionClear: () => request<{ message: string; state: GameState }>("/api/adoption/clear", { playerKey: getPlayerKey() }),
  adoptionWithdraw: () => request<{ message: string; state: GameState }>("/api/adoption/withdraw", { playerKey: getPlayerKey() }),
  familyRegisterBirth: (visitId: string) =>
    request<{ message: string; state: GameState }>("/api/family/register-birth", {
      playerKey: getPlayerKey(),
      visitId,
    }),
  upgradeProperty: (assetId: string) =>
    request<{ message: string; state: GameState }>("/api/property/upgrade", {
      playerKey: getPlayerKey(),
      assetId,
    }),
  hustleShift: (job: string) =>
    request<{ message: string; state: GameState }>("/api/hustle", {
      playerKey: getPlayerKey(),
      job,
    }),
};
