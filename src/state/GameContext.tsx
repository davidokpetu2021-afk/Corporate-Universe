import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, api, getPlayerKey, resetPlayerKey, setConnectionHandler, setPlayerKey } from "../lib/api";
import { barsToNoticesEnabled } from "../lib/noticePrefs";
import type { ActionOutcome, GameConfig, GameState } from "../types";

// Typing dots belong to one channel and one person. A phone reply never lights
// up the in-person talk screen, and the other way round.
export function typingKeyFor(npcId: string, channel: "phone" | "face_to_face" = "phone"): string {
  return `${channel}:${npcId}`;
}

interface GameContextValue {
  config: GameConfig | null;
  state: GameState | null;
  liveNow: string;
  lastSyncedAt: number;
  loading: boolean;
  typingNpcs: Record<string, boolean>;
  hiddenMessageIds: Set<string>;
  busy: string | null;
  error: string | null;
  offline: boolean;
  clearError: () => void;
  refresh: () => Promise<void>;
  createCharacter: (input: Record<string, unknown>) => Promise<void>;
  updateLook: (input: { face: string; skinTone: string; hair: string; attire: string; gender: string }) => Promise<string | null>;
  advanceTime: (days: number) => Promise<void>;
  visit: (locationId: string) => Promise<string | null>;
  waitUntil: (target: "opening" | "evening") => Promise<string | null>;
  sleep: (hours: number) => Promise<string | null>;
  purchase: (businessId: string, category: string, quantity?: number) => Promise<string | null>;
  transfer: (fromAccountId: string, toAccountId: string, amount: number) => Promise<string | null>;
  transferToPerson: (accountNumber: string, amount: number) => Promise<string | null>;
  requestLoan: (amount: number, termDays?: number) => Promise<string | null>;
  repayLoan: (loanId: string, mode?: "installment" | "full") => Promise<string | null>;
  buyProperty: (propertyId: string) => Promise<string | null>;
  sellProperty: (assetId: string) => Promise<string | null>;
  upgradeProperty: (assetId: string) => Promise<string | null>;
  payBill: (billId: string) => Promise<string | null>;
  trade: (ticker: string, side: "buy" | "sell", quantity: number) => Promise<string | null>;
  buyTicket: (fixtureId: string) => Promise<string | null>;
  sendMessage: (npcId: string, body: string, channel?: "phone" | "face_to_face") => Promise<void>;
  executeAction: (actionId: string, slot?: { startAt: string; minutes: number }) => Promise<ActionOutcome | null>;
  cancelAction: (actionId: string) => Promise<{ ok: boolean; status: string; message: string; state: GameState } | null>;
  askForNumber: (npcId: string) => Promise<{ given: boolean; phone: string | null; line: string } | null>;
  addContact: (number: string) => Promise<string | null>;
  applyToJob: (vacancyId: string) => Promise<string | null>;
  submitInterview: (applicationId: string, answers: string[]) => Promise<string | null>;
  respondToOffer: (
    applicationId: string,
    action: "accept" | "decline" | "negotiate",
  ) => Promise<string | null>;
  completeTask: (
    taskId: string,
    approach: "careful" | "fast" | "delegate" | "escalate",
  ) => Promise<string | null>;
  hustleShift: (job: string) => Promise<string | null>;
  hireStaff: (department: string) => Promise<string | null>;
  registerBusiness: (input: {
    categoryId: string;
    name: string;
    structure: string;
    capital: number;
    locationId: string;
    operatingLocationId?: string;
    ownership?: string;
  }) => Promise<string | null>;
  payBusinessDocument: (documentId: string) => Promise<string | null>;
  acquirePremises: (optionId: string) => Promise<string | null>;
  payBusinessLicence: (licenceId: string) => Promise<string | null>;
  businessAction: (action: string, payload?: Record<string, unknown>) => Promise<string | null>;
  buyBoughtBusiness: (listingId: string) => Promise<string | null>;
  setBoughtBusinessMode: (businessId: string, mode: "owner" | "manager" | "staff") => Promise<string | null>;
  workBoughtBusiness: (businessId: string) => Promise<string | null>;
  createPost: (body: string) => Promise<string | null>;
  toggleLike: (postId: string) => Promise<void>;
  markRead: (id?: string, app?: string) => Promise<void>;
  logNotice: (text: string, tone: "good" | "bad", action?: string) => void;
  reportRobbery: () => Promise<string | null>;
  buyInsurance: () => Promise<string | null>;
  complainToHr: (topic?: string, detail?: string) => Promise<string | null>;
  completeOnboarding: () => Promise<string | null>;
  replyMail: (notificationId: string, text: string) => Promise<string | null>;
  requestReview: () => Promise<string | null>;
  scheduleBoardMeeting: (input: {
    title: string;
    meetingType: string;
    inHours: number;
    durationMinutes: number;
    agenda: string[];
    directorIds?: string[];
  }) => Promise<string | null>;
  joinBoardMeeting: (meetingId: string) => Promise<string | null>;
  startBoardMeeting: (meetingId: string) => Promise<string | null>;
  submitBoardProposal: (input: {
    meetingId: string;
    title: string;
    proposalType: string;
    amount: number;
    percent: number;
    target?: string;
    detail?: string;
  }) => Promise<string | null>;
  boardVote: (agendaId: string, vote: string) => Promise<string | null>;
  closeBoardMeeting: (meetingId: string) => Promise<string | null>;
  attachBoardDocument: (input: {
    meetingId: string;
    name: string;
    kind?: string;
    summary?: string;
    body?: string;
  }) => Promise<string | null>;
  reviewBoardDocument: (documentId: string, status: "reviewed" | "flagged", note?: string) => Promise<string | null>;
  pursueDeal: (dealId: string) => Promise<string | null>;
  startTraining: (programId: string) => Promise<string | null>;
  startHustleTraining: (jobId: string) => Promise<string | null>;
  submitHustleExam: (jobId: string, answers: number[]) => Promise<{ passed: boolean; message: string } | null>;
  gymJoin: (gymId: string, plan: string, programme: string) => Promise<string | null>;
  gymPay: () => Promise<string | null>;
  gymCancel: () => Promise<string | null>;
  gymTrain: () => Promise<string | null>;
  rentHome: (householdId: string, mode: "rent" | "lease") => Promise<string | null>;
  buyHome: (householdId: string, mode: "buy" | "mortgage") => Promise<string | null>;
  moveInHome: (householdId: string) => Promise<string | null>;
  payHospitalBill: (billId: string) => Promise<string | null>;
  finalCare: (choice: "loved-ones" | "affairs" | "rest") => Promise<string | null>;
  nameChild: (pregnancyId: string, firstName: string, surname: string, delegate: boolean) => Promise<string | null>;
  registerBirth: (visitId: string) => Promise<string | null>;
  startAdoption: (ageGroup?: string) => Promise<string | null>;
  adoptionConsent: () => Promise<string | null>;
  adoptionPickChild: (childId: string) => Promise<string | null>;
  clearAdoption: () => Promise<string | null>;
  withdrawAdoption: () => Promise<string | null>;
  askOut: (npcId: string) => Promise<string | null>;
  proposeMarriage: (npcId: string, ringId?: string) => Promise<string | null>;
  answerProposal: (npcId: string, accept: boolean, ringId?: string) => Promise<string | null>;
  planWedding: (
    venueId: string,
    days: number,
    details?: { outfit?: string; vowStyle?: string; guests?: string[]; toastNpcId?: string | null },
  ) => Promise<string | null>;
  bookHoneymoon: (destinationId: string) => Promise<string | null>;
  planDateNight: (npcId: string, placeId?: string, days?: number) => Promise<string | null>;
  divorceMarriage: (action: "suggest" | "accept" | "decline") => Promise<string | null>;
  buyOutProperty: (assetId: string) => Promise<string | null>;
  closureTalk: (npcId?: string) => Promise<string | null>;
  restoreSave: (code: string) => Promise<string | null>;
  loginPlayer: (name: string, password: string) => Promise<string | null>;
  setSavePassword: (password: string) => Promise<string | null>;
  rotateRecoveryCode: () => Promise<string | null>;
  startNewGame: () => Promise<void>;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<GameConfig | null>(null);
  const [state, setState] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [syncedAt, setSyncedAt] = useState<number>(() => Date.now());
  const [typingNpcs, setTypingNpcs] = useState<Record<string, boolean>>({});
  const [hiddenMessageIds, setHiddenMessageIds] = useState<Set<string>>(new Set());
  const [liveNow, setLiveNow] = useState<string>(() => new Date().toISOString());


  // Stamp the real time whenever the saved game state changes so the on-screen
  // clock can keep ticking at the one game rate between server updates.
  useEffect(() => {
    if (state) setSyncedAt(Date.now());
  }, [state]);

  // Keep one live clock for the whole app. The server sends the rate (8):
  // 3 real hours make one game day.
  useEffect(() => {
    if (!state) return;
    const scale = config?.timeScale ?? 8;
    const update = () =>
      setLiveNow(new Date(Date.parse(state.save.now) + scale * (Date.now() - syncedAt)).toISOString());
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [state, syncedAt, config?.timeScale]);

  // Periodically sync with the server so the clock and world events advance
  // even while the player is not actively doing something.
  useEffect(() => {
    if (!state) return;
    const id = setInterval(() => {
      void refresh();
    }, 15_000);
    return () => clearInterval(id);
  }, [state]);

  const refresh = useCallback(async () => {
    try {
      const result = await api.loadState();
      setState("player" in result && result.player ? (result as GameState) : null);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load the save.");
    }
  }, []);

  // Every failed fetch marks the game offline; any successful fetch clears it.
  useEffect(() => {
    setConnectionHandler((online) => setOffline(!online));
    return () => setConnectionHandler(null);
  }, []);

  // Reconnect handling: react to network changes.
  useEffect(() => {
    const on = () => {
      setOffline(false);
      void refresh();
    };
    const off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [refresh]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [cfg, result] = await Promise.all([api.config(), api.loadState()]);
        if (cancelled) return;
        setConfig(cfg);
        setState("player" in result && result.player ? (result as GameState) : null);
      } catch (e) {
        if (!cancelled) setError(e instanceof ApiError ? e.message : "Could not reach the game server.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const wrap = useCallback(async (label: string, fn: () => Promise<GameState | void>) => {
    setBusy(label);
    setError(null);
    try {
      const result = await fn();
      if (result) setState(result);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That action did not complete.");
    } finally {
      setBusy(null);
    }
  }, []);

  const createCharacter = useCallback(
    (input: Record<string, unknown>) =>
      wrap("create", async () => {
        const next = await api.createCharacter(input);
        try {
          window.sessionStorage.setItem("cuniverse.show-briefing", "1");
        } catch {
          // The brief is still available from Profile.
        }
        return next;
      }),
    [wrap],
  );

  const updateLook = useCallback(
    async (input: { face: string; skinTone: string; hair: string; attire: string; gender: string }) => {
      setBusy("look");
      setError(null);
      try {
        const result = await api.updateLook(input);
        setState(result.state);
        return null;
      } catch (e) {
        const message = e instanceof ApiError ? e.message : "That action did not complete.";
        setError(message);
        return message;
      } finally {
        setBusy(null);
      }
    },
    [],
  );

  const waitUntil = useCallback(async (target: "opening" | "evening") => {
    setBusy("visit");
    setError(null);
    try {
      const result = await api.waitUntil(target);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That action did not complete.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const advanceTime = useCallback(
    (days: number) => wrap("time", async () => (await api.advanceTime(days)).state),
    [wrap],
  );

  const visit = useCallback(async (locationId: string) => {
    setBusy("visit");
    setError(null);
    try {
      const result = await api.visit(locationId);
      setState(result.state);
      return result.summary;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That action did not complete.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const sleep = useCallback(async (hours: number) => {
    setBusy("sleep");
    setError(null);
    try {
      const result = await api.sleep(hours);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Sleep did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const purchase = useCallback(async (businessId: string, category: string, quantity: number = 1) => {
    setBusy("purchase");
    setError(null);
    try {
      const result = await api.purchase(businessId, category, quantity);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The purchase did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const transfer = useCallback(async (fromAccountId: string, toAccountId: string, amount: number) => {
    setBusy("transfer");
    setError(null);
    try {
      const result = await api.transfer(fromAccountId, toAccountId, amount);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The transfer did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const transferToPerson = useCallback(async (accountNumber: string, amount: number) => {
    setBusy("send");
    setError(null);
    try {
      const result = await api.transferToPerson(accountNumber, amount);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The transfer did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const requestLoan = useCallback(async (amount: number, termDays?: number) => {
    setBusy("loan");
    setError(null);
    try {
      const result = await api.requestLoan(amount, termDays);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The loan request did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const repayLoan = useCallback(async (loanId: string, mode: "installment" | "full" = "full") => {
    setBusy("repay");
    setError(null);
    try {
      const result = await api.repayLoan(loanId, mode);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The repayment did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const buyProperty = useCallback(async (propertyId: string) => {
    setBusy("property");
    setError(null);
    try {
      const result = await api.buyProperty(propertyId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The purchase did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const sellProperty = useCallback(async (assetId: string) => {
    setBusy("property");
    setError(null);
    try {
      const result = await api.sellProperty(assetId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The sale did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const upgradeProperty = useCallback(async (assetId: string) => {
    setBusy("property");
    setError(null);
    try {
      const result = await api.upgradeProperty(assetId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The upgrade did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const payBill = useCallback(async (billId: string) => {
    setBusy("bill");
    setError(null);
    try {
      const result = await api.payBill(billId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The bill did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const trade = useCallback(async (ticker: string, side: "buy" | "sell", quantity: number) => {
    setBusy("trade");
    setError(null);
    try {
      const result = await api.trade(ticker, side, quantity);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The trade did not fill.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const buyTicket = useCallback(async (fixtureId: string) => {
    setBusy("ticket");
    setError(null);
    try {
      const result = await api.buyTicket(fixtureId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The ticket did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const sendMessage = useCallback(
    async (npcId: string, body: string, channel?: "phone" | "face_to_face") => {
      setBusy("message");
      setError(null);
      try {
        const channelKey = channel ?? "phone";
        const result = await api.sendMessage(npcId, body, channelKey);
        const oldIds = new Set((state?.messages ?? []).map((m) => m.id));
        const newReply = (result.state.messages ?? []).find(
          (m) =>
            m.sender === "npc" &&
            m.npc_id === npcId &&
            (m.channel ?? "phone") === channelKey &&
            !oldIds.has(m.id),
        );
        const typingKey = typingKeyFor(npcId, channelKey);
        // Typing dots only appear when a reply comes now. Queued, delayed or
        // unavailable replies (AI down, person busy or asleep) never animate.
        if (newReply && result.reply) {
          const delay = Math.min(7000, Math.max(3000, result.reply.length * 50));
          setHiddenMessageIds((prev) => {
            const next = new Set(prev);
            next.add(newReply.id);
            return next;
          });
          setTypingNpcs((prev) => ({ ...prev, [typingKey]: true }));
          setState(result.state);
          window.setTimeout(() => {
            setHiddenMessageIds((prev) => {
              const next = new Set(prev);
              next.delete(newReply.id);
              return next;
            });
            setTypingNpcs((prev) => ({ ...prev, [typingKey]: false }));
          }, delay);
        } else {
          setState(result.state);
        }
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "That action did not complete.");
      } finally {
        setBusy(null);
      }
    },
    [state],
  );

  const executeAction = useCallback(async (actionId: string, slot?: { startAt: string; minutes: number }) => {
    setBusy("action");
    setError(null);
    try {
      const result = await api.executeAction(actionId, slot);
      setState(result.state);
      // A refusal is logged in the chat, then the NPC comments. Do not repeat it in a banner.
      if (!result.ok && result.status !== "refused") setError(result.message);
      return result;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That action did not complete.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const cancelAction = useCallback(async (actionId: string) => {
    setBusy("action");
    setError(null);
    try {
      const result = await api.cancelAction(actionId);
      setState(result.state);
      return result;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That action could not be cancelled.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const askForNumber = useCallback(async (npcId: string) => {
    setBusy("number");
    setError(null);
    try {
      const result = await api.askForNumber(npcId);
      setState(result.state);
      return { given: result.given, phone: result.phone, line: result.line };
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "You could not ask for the number.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const addContact = useCallback(async (number: string) => {
    setBusy("contact");
    setError(null);
    try {
      const result = await api.addContact(number);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That number did not connect.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const applyToJob = useCallback(async (vacancyId: string) => {
    setBusy("apply");
    setError(null);
    try {
      const result = await api.applyToJob(vacancyId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The application did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const submitInterview = useCallback(async (applicationId: string, answers: string[]) => {
    setBusy("interview");
    setError(null);
    try {
      const result = await api.submitInterview(applicationId, answers);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The interview did not submit.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const respondToOffer = useCallback(
    async (applicationId: string, action: "accept" | "decline" | "negotiate") => {
      setBusy("offer");
      setError(null);
      try {
        const result = await api.respondToOffer(applicationId, action);
        setState(result.state);
        return result.message;
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "The offer response did not go through.");
        return null;
      } finally {
        setBusy(null);
      }
    },
    [],
  );

  const completeTask = useCallback(async (taskId: string, approach: "careful" | "fast" | "delegate" | "escalate") => {
    setBusy("task");
    setError(null);
    try {
      const result = await api.completeTask(taskId, approach);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The task did not close.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const hustleShift = useCallback(async (job: string) => {
    setBusy("hustle");
    setError(null);
    try {
      const result = await api.hustleShift(job);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The shift did not close.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const hireStaff = useCallback(async (department: string) => {
    setBusy("hire");
    setError(null);
    try {
      const result = await api.hireStaff(department);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The hire did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const createPost = useCallback(async (body: string) => {
    setBusy("post");
    setError(null);
    try {
      const result = await api.createPost(body);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The post did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const toggleLike = useCallback(async (postId: string) => {
    setError(null);
    try {
      const result = await api.toggleLike(postId);
      setState(result.state);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The reaction did not save.");
    }
  }, []);

  const markRead = useCallback(
    (id?: string, app?: string) => wrap("read", async () => (await api.markRead(id, app)).state),
    [wrap],
  );

  // Every red or green feedback bar also becomes a notification. The server
  // saves it under the "notice" app, which stays out of Corporate Mail, and
  // groups repeats of the same line with a count. The player can turn this off.
  const logNotice = useCallback((text: string, tone: "good" | "bad", action?: string) => {
    const clean = text.trim();
    if (!clean || !barsToNoticesEnabled()) return;
    void api
      .recordNotice(clean, tone, action)
      .then((result) => setState(result.state))
      .catch(() => undefined);
  }, []);

  const complainToHr = useCallback(async (topic?: string, detail?: string) => {
    setBusy("hr");
    setError(null);
    try {
      const result = await api.complainToHr(topic, detail);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The complaint did not send.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const completeOnboarding = useCallback(async () => {
    setBusy("onboard");
    setError(null);
    try {
      const result = await api.completeOnboarding();
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Onboarding did not complete.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const replyMail = useCallback(async (notificationId: string, text: string) => {
    setBusy("mail");
    setError(null);
    try {
      const result = await api.replyMail(notificationId, text);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Reply did not send.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const requestReview = useCallback(async () => {
    setBusy("review");
    setError(null);
    try {
      const result = await api.requestReview();
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The review did not save.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const payBusinessDocument = useCallback(async (documentId: string) => {
    setBusy("business");
    setError(null);
    try {
      const result = await api.payBusinessDocument(documentId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The document did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const acquirePremises = useCallback(async (optionId: string) => {
    setBusy("business");
    setError(null);
    try {
      const result = await api.acquirePremises(optionId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The premises did not complete.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const payBusinessLicence = useCallback(async (licenceId: string) => {
    setBusy("business");
    setError(null);
    try {
      const result = await api.payBusinessLicence(licenceId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The licence did not go through.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const businessAction = useCallback(async (action: string, payload: Record<string, unknown> = {}) => {
    setBusy("business");
    setError(null);
    try {
      const result = await api.businessAction(action, payload);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The business action did not complete.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const buyBoughtBusiness = useCallback(async (listingId: string) => {
    setBusy("bought");
    setError(null);
    try {
      const result = await api.buyBoughtBusiness(listingId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The business was not bought.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const setBoughtBusinessMode = useCallback(async (businessId: string, mode: "owner" | "manager" | "staff") => {
    setBusy("bought");
    setError(null);
    try {
      const result = await api.setBoughtBusinessMode(businessId, mode);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The business mode did not change.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const workBoughtBusiness = useCallback(async (businessId: string) => {
    setBusy("bought-work");
    setError(null);
    try {
      const result = await api.workBoughtBusiness(businessId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The shift did not complete.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const scheduleBoardMeeting = useCallback(
    async (input: {
      title: string;
      meetingType: string;
      inHours: number;
      durationMinutes: number;
      agenda: string[];
      directorIds?: string[];
    }) => {
      setBusy("board");
      setError(null);
      try {
        const result = await api.scheduleBoardMeeting(input);
        setState(result.state);
        return result.message;
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "The meeting did not schedule.");
        return null;
      } finally {
        setBusy(null);
      }
    },
    [],
  );

  const joinBoardMeeting = useCallback(async (meetingId: string) => {
    setBusy("board");
    setError(null);
    try {
      const result = await api.joinBoardMeeting(meetingId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "You could not join the meeting.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const startBoardMeeting = useCallback(async (meetingId: string) => {
    setBusy("board");
    setError(null);
    try {
      const result = await api.startBoardMeeting(meetingId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The meeting did not start.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const submitBoardProposal = useCallback(
    async (input: {
      meetingId: string;
      title: string;
      proposalType: string;
      amount: number;
      percent: number;
      target?: string;
      detail?: string;
    }) => {
      setBusy("board");
      setError(null);
      try {
        const result = await api.submitBoardProposal(input);
        setState(result.state);
        return result.message;
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "The proposal did not file.");
        return null;
      } finally {
        setBusy(null);
      }
    },
    [],
  );

  const boardVote = useCallback(async (agendaId: string, vote: string) => {
    setBusy("board");
    setError(null);
    try {
      const result = await api.boardVote(agendaId, vote);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The vote did not save.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const closeBoardMeeting = useCallback(async (meetingId: string) => {
    setBusy("board");
    setError(null);
    try {
      const result = await api.closeBoardMeeting(meetingId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The minutes did not save.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const attachBoardDocument = useCallback(
    async (input: { meetingId: string; name: string; kind?: string; summary?: string; body?: string }) => {
      setBusy("board");
      setError(null);
      try {
        const result = await api.attachBoardDocument(input);
        setState(result.state);
        return result.message;
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "The document was not saved.");
        return null;
      } finally {
        setBusy(null);
      }
    },
    [],
  );

  const reviewBoardDocument = useCallback(
    async (documentId: string, status: "reviewed" | "flagged", note?: string) => {
      setBusy("board");
      setError(null);
      try {
        const result = await api.reviewBoardDocument(documentId, status, note);
        setState(result.state);
        return result.message;
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "The review was not saved.");
        return null;
      } finally {
        setBusy(null);
      }
    },
    [],
  );

  const pursueDeal = useCallback(async (dealId: string) => {
    setBusy("deal");
    setError(null);
    try {
      const result = await api.pursueDeal(dealId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The deal did not start.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const startTraining = useCallback(async (programId: string) => {
    setBusy("train");
    setError(null);
    try {
      const result = await api.startTraining(programId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The programme did not complete.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const startHustleTraining = useCallback(async (jobId: string) => {
    setBusy("train");
    setError(null);
    try {
      const result = await api.startHustleTraining(jobId);
      setState(result.state);
      return result.message;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The training did not start.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const submitHustleExam = useCallback(async (jobId: string, answers: number[]) => {
    setBusy("train");
    setError(null);
    try {
      const result = await api.submitHustleExam(jobId, answers);
      setState(result.state);
      return { passed: result.passed, message: result.message };
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The exam did not submit.");
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const registerBusiness = useCallback(
    async (input: {
      categoryId: string;
      name: string;
      structure: string;
      capital: number;
      locationId: string;
      operatingLocationId?: string;
      ownership?: string;
    }) => {
      setBusy("business");
      setError(null);
      try {
        const result = await api.registerBusiness(input);
        setState(result.state);
        return result.message;
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "The registration did not go through.");
        return null;
      } finally {
        setBusy(null);
      }
    },
    [],
  );

  // Gym, housing, hospital and naming all answer with a line and a new save.
  const act = useCallback(
    async (label: string, fn: () => Promise<{ message: string; state: GameState }>) => {
      setBusy(label);
      setError(null);
      try {
        const result = await fn();
        setState(result.state);
        return result.message;
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "That action did not complete.");
        return null;
      } finally {
        setBusy(null);
      }
    },
    [],
  );

  const gymJoin = useCallback(
    (gymId: string, plan: string, programme: string) => act("gym", () => api.gymJoin(gymId, plan, programme)),
    [act],
  );
  const gymPay = useCallback(() => act("gym", () => api.gymPay()), [act]);
  const gymCancel = useCallback(() => act("gym", () => api.gymCancel()), [act]);
  const gymTrain = useCallback(() => act("gym", () => api.gymTrain()), [act]);
  const rentHome = useCallback(
    (householdId: string, mode: "rent" | "lease") => act("housing", () => api.housingRent(householdId, mode)),
    [act],
  );
  const buyHome = useCallback(
    (householdId: string, mode: "buy" | "mortgage") => act("housing", () => api.housingBuy(householdId, mode)),
    [act],
  );
  const moveInHome = useCallback(
    (householdId: string) => act("housing", () => api.housingMoveIn(householdId)),
    [act],
  );
  const payHospitalBill = useCallback((billId: string) => act("hospital", () => api.hospitalPayBill(billId)), [act]);
  const finalCare = useCallback(
    (choice: "loved-ones" | "affairs" | "rest") => act("hospital", () => api.hospitalFinalCare(choice)),
    [act],
  );
  const nameChild = useCallback(
    (pregnancyId: string, firstName: string, surname: string, delegate: boolean) =>
      act("family", () => api.familyNameChild(pregnancyId, firstName, surname, delegate)),
    [act],
  );
  const registerBirth = useCallback((visitId: string) => act("family", () => api.familyRegisterBirth(visitId)), [act]);
  const startAdoption = useCallback((ageGroup?: string) => act("adoption", () => api.adoptionStart(ageGroup)), [act]);
  const adoptionConsent = useCallback(() => act("adoption", () => api.adoptionConsent()), [act]);
  const adoptionPickChild = useCallback((childId: string) => act("adoption", () => api.adoptionPickChild(childId)), [act]);
  const clearAdoption = useCallback(() => act("adoption", () => api.adoptionClear()), [act]);
  const withdrawAdoption = useCallback(() => act("adoption", () => api.adoptionWithdraw()), [act]);
  const askOut = useCallback((npcId: string) => act("romance", () => api.romanceAsk(npcId)), [act]);
  const proposeMarriage = useCallback(
    (npcId: string, ringId?: string) => act("romance", () => api.romancePropose(npcId, ringId)),
    [act],
  );
  const answerProposal = useCallback(
    (npcId: string, accept: boolean, ringId?: string) => act("romance", () => api.romanceAnswer(npcId, accept, ringId)),
    [act],
  );
  const planWedding = useCallback(
    (
      venueId: string,
      days: number,
      details?: { outfit?: string; vowStyle?: string; guests?: string[]; toastNpcId?: string | null },
    ) => act("romance", () => api.romanceWedding(venueId, days, details)),
    [act],
  );
  const bookHoneymoon = useCallback(
    (destinationId: string) => act("romance", () => api.romanceHoneymoon(destinationId)),
    [act],
  );
  const planDateNight = useCallback(
    (npcId: string, placeId?: string, days?: number) => act("romance", () => api.romanceDate(npcId, placeId, days)),
    [act],
  );
  const divorceMarriage = useCallback(
    (action: "suggest" | "accept" | "decline") => act("romance", () => api.romanceDivorce(action)),
    [act],
  );
  const buyOutProperty = useCallback(
    (assetId: string) => act("romance", () => api.romanceBuyout(assetId)),
    [act],
  );
  const closureTalk = useCallback(
    (npcId?: string) => act("romance", () => api.romanceClosure(npcId)),
    [act],
  );
  const reportRobbery = useCallback(() => act("police", () => api.reportRobbery()), [act]);
  const buyInsurance = useCallback(() => act("insurance", () => api.buyInsurance()), [act]);

  // Open a save on this device from its recovery code. The old device key
  // stays on the server, so the code can open the same save again later.
  const restoreSave = useCallback(async (rawCode: string) => {
    const code = rawCode.trim();
    if (code.length < 8) return "Enter the full recovery code.";
    setBusy("restore");
    setError(null);
    try {
      const result = await api.loadStateForKey(code);
      if (!("player" in result) || !result.player) return "No save was found for that code.";
      setPlayerKey(code);
      setState(result as GameState);
      return null;
    } catch (e) {
      return e instanceof ApiError ? e.message : "Could not open that save.";
    } finally {
      setBusy(null);
    }
  }, []);

  // Open a save with the player name and password set at character creation.
  const loginPlayer = useCallback(async (name: string, password: string) => {
    setBusy("login");
    setError(null);
    try {
      const result = await api.loginPlayer(name.trim(), password);
      setPlayerKey(result.playerKey);
      const next = await api.loadStateForKey(result.playerKey);
      if (!("player" in next) || !next.player) return "No save was found for that player.";
      setState(next as GameState);
      return null;
    } catch (e) {
      return e instanceof ApiError ? e.message : "Could not open that save.";
    } finally {
      setBusy(null);
    }
  }, []);

  const setSavePassword = useCallback(async (password: string) => {
    setBusy("password");
    setError(null);
    try {
      await api.setPlayerPassword(password);
      await refresh();
      return null;
    } catch (e) {
      return e instanceof ApiError ? e.message : "Could not set the password.";
    } finally {
      setBusy(null);
    }
  }, [refresh]);

  const rotateRecoveryCode = useCallback(async () => {
    setBusy("rotate");
    setError(null);
    try {
      const result = await api.rotateRecoveryCode(getPlayerKey());
      setPlayerKey(result.playerKey);
      return null;
    } catch (e) {
      return e instanceof ApiError ? e.message : "Could not change the recovery code.";
    } finally {
      setBusy(null);
    }
  }, []);

  const startNewGame = useCallback(async () => {
    setBusy("new-game");
    setError(null);
    try {
      // Delete the old save on the server first. Keep it if that fails.
      await api.deleteGame();
      resetPlayerKey();
      setState(null);
      await refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not delete the old save.");
    } finally {
      setBusy(null);
    }
  }, [refresh]);

  const value = useMemo<GameContextValue>(
    () => ({
      config,
      state,
      liveNow,
      lastSyncedAt: syncedAt,
      loading,
      typingNpcs,
      hiddenMessageIds,
      busy,
      error,
      offline,
      clearError: () => setError(null),
      refresh,
      createCharacter,
      updateLook,
      advanceTime,
      visit,
      waitUntil,
      sleep,
      purchase,
      transfer,
      transferToPerson,
      requestLoan,
      repayLoan,
      buyProperty,
      sellProperty,
      upgradeProperty,
      payBill,
      trade,
      buyTicket,
      sendMessage,
      executeAction,
      cancelAction,
      askForNumber,
      addContact,
      applyToJob,
      submitInterview,
      respondToOffer,
      completeTask,
      hustleShift,
      hireStaff,
      registerBusiness,
      payBusinessDocument,
      acquirePremises,
      payBusinessLicence,
      businessAction,
      buyBoughtBusiness,
      setBoughtBusinessMode,
      workBoughtBusiness,
      createPost,
      toggleLike,
      markRead,
      logNotice,
      reportRobbery,
      buyInsurance,
      complainToHr,
      completeOnboarding,
      replyMail,
      requestReview,
      scheduleBoardMeeting,
      joinBoardMeeting,
      startBoardMeeting,
      submitBoardProposal,
      boardVote,
      closeBoardMeeting,
      attachBoardDocument,
      reviewBoardDocument,
      pursueDeal,
      startTraining,
      startHustleTraining,
      submitHustleExam,
      gymJoin,
      gymPay,
      gymCancel,
      gymTrain,
      rentHome,
      buyHome,
      moveInHome,
      payHospitalBill,
      finalCare,
      nameChild,
      registerBirth,
      startAdoption,
      adoptionConsent,
      adoptionPickChild,
      clearAdoption,
      withdrawAdoption,
      askOut,
      proposeMarriage,
      answerProposal,
      planWedding,
      bookHoneymoon,
      planDateNight,
      divorceMarriage,
      buyOutProperty,
      closureTalk,
      restoreSave,
      loginPlayer,
      setSavePassword,
      rotateRecoveryCode,
      startNewGame,
    }),
    [
      config,
      state,
      liveNow,
      syncedAt,
      loading,
      typingNpcs,
      hiddenMessageIds,
      busy,
      error,
      offline,
      refresh,
      createCharacter,
      updateLook,
      advanceTime,
      visit,
      waitUntil,
      sleep,
      purchase,
      transfer,
      transferToPerson,
      requestLoan,
      repayLoan,
      buyProperty,
      sellProperty,
      upgradeProperty,
      payBill,
      trade,
      buyTicket,
      sendMessage,
      executeAction,
      cancelAction,
      askForNumber,
      addContact,
      applyToJob,
      submitInterview,
      respondToOffer,
      completeTask,
      hustleShift,
      hireStaff,
      registerBusiness,
      payBusinessDocument,
      acquirePremises,
      payBusinessLicence,
      businessAction,
      buyBoughtBusiness,
      setBoughtBusinessMode,
      workBoughtBusiness,
      createPost,
      toggleLike,
      markRead,
      logNotice,
      reportRobbery,
      buyInsurance,
      complainToHr,
      requestReview,
      scheduleBoardMeeting,
      joinBoardMeeting,
      startBoardMeeting,
      submitBoardProposal,
      boardVote,
      closeBoardMeeting,
      attachBoardDocument,
      reviewBoardDocument,
      pursueDeal,
      startTraining,
      startHustleTraining,
      submitHustleExam,
      act,
      moveInHome,
      gymJoin,
      gymPay,
      gymCancel,
      gymTrain,
      rentHome,
      buyHome,
      moveInHome,
      payHospitalBill,
      finalCare,
      nameChild,
      registerBirth,
      startAdoption,
      adoptionConsent,
      adoptionPickChild,
      clearAdoption,
      withdrawAdoption,
      askOut,
      proposeMarriage,
      answerProposal,
      planWedding,
      bookHoneymoon,
      planDateNight,
      divorceMarriage,
      buyOutProperty,
      closureTalk,
      restoreSave,
      loginPlayer,
      setSavePassword,
      rotateRecoveryCode,
      startNewGame,
    ],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error("useGame must be used inside GameProvider");
  return ctx;
}

export function useGameState(): GameState {
  const { state } = useGame();
  if (!state) throw new Error("No active save");
  return state;
}
