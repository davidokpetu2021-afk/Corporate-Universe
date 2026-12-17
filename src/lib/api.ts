import type { GameConfig, GameState, MealOption } from "../types";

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

export class ApiError extends Error {}

async function request<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("No connection to the game server. Your last state is still on screen.");
  }
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) throw new ApiError(data.error ?? "Request failed.");
  return data as T;
}

export const api = {
  config: () => request<GameConfig>("/api/config"),
  loadState: () => request<GameState | { player: null }>(`/api/state?key=${encodeURIComponent(getPlayerKey())}`),
  createCharacter: (input: Record<string, unknown>) =>
    request<GameState>("/api/character", { playerKey: getPlayerKey(), ...input }),
  advanceTime: (days: number) => request<{ state: GameState }>("/api/time", { playerKey: getPlayerKey(), days }),
  visit: (locationId: string) =>
    request<{ summary: string; state: GameState }>("/api/visit", { playerKey: getPlayerKey(), locationId }),
  meals: () => request<{ place: "home" | "restaurant" | "hotel"; meals: MealOption[] }>(`/api/meals?key=${encodeURIComponent(getPlayerKey())}`),
  orderMeal: (mealId: string) =>
    request<{ message: string; state: GameState }>("/api/meals", { playerKey: getPlayerKey(), mealId }),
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
  suggestions: (npcId: string, channel: "phone" | "face_to_face" = "phone", refresh = false) =>
    request<{ suggestions: string[]; provider: "ai" | "scripted" }>("/api/suggestions", {
      playerKey: getPlayerKey(),
      npcId,
      channel,
      refresh,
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
  startProject: (templateId: string) =>
    request<{ message: string; state: GameState }>("/api/company/projects", {
      playerKey: getPlayerKey(),
      templateId,
    }),
  createPost: (body: string) =>
    request<{ message: string; state: GameState }>("/api/posts", { playerKey: getPlayerKey(), body }),
  toggleLike: (postId: string) =>
    request<{ liked: boolean; state: GameState }>(`/api/posts/${encodeURIComponent(postId)}/like`, {
      playerKey: getPlayerKey(),
    }),
  markRead: (id?: string) =>
    request<{ state: GameState }>("/api/notifications/read", { playerKey: getPlayerKey(), id }),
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
  listTraining: () => request<{ programs: any[] }>(`/api/training?key=${encodeURIComponent(getPlayerKey())}`),
  startTraining: (programId: string) =>
    request<{ message: string; state: GameState }>("/api/training/start", { playerKey: getPlayerKey(), programId }),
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
  familyNameChild: (pregnancyId: string, firstName: string, surname: string, delegate: boolean) =>
    request<{ message: string; state: GameState }>("/api/family/name", {
      playerKey: getPlayerKey(),
      pregnancyId,
      firstName,
      surname,
      delegate,
    }),
  adoptionStart: () => request<{ message: string; state: GameState }>("/api/adoption/start", { playerKey: getPlayerKey() }),
  adoptionClear: () => request<{ message: string; state: GameState }>("/api/adoption/clear", { playerKey: getPlayerKey() }),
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
};
