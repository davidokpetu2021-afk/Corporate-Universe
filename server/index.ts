import express from "express";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { facilityAudit } from "./facilities.ts";
import {
  GameError,
  addContactByNumber,
  adoptionClear,
  adoptionConsent,
  adoptionPickChild,
  adoptionStart,
  adoptionWithdraw,
  advanceTime,
  applyToVacancy,
  askForNumber,
  buyProperty,
  sellProperty,
  upgradeProperty,
  completeWorkTask,
  listMeals,
  orderMeal,
  cafeteriaMeal,
  sleepRest,
  purchaseFromBusiness,
  createCharacter,
  updateCharacterLook,
  createPlayerPost,
  getState,
  ledgerFor,
  markNotificationsRead,
  monthlySpendingFor,
  hireCompanyStaff,
  registerBusiness,
  dealOffersFor,
  requirePlayer,
  waitUntil,
  respondToOffer,
  sendMessage,
  executeNpcAction,
  cancelNpcAction,
  cancelCalendarEvent,
  rescheduleCalendarEvent,
  flushPendingActionReplies,
  threadArchive,
  clearChat,
  listTrainingPrograms,
  submitInterview,
  startTraining,
  trainingOverview,
  hustleOverview,
  startHustleTraining,
  submitHustleExam,
  togglePostLike,
  transferFunds,
  transferToPerson,
  requestLoan,
  repayLoan,
  visitLocation,
  payBill,
  tradeShares,
  buyMatchTicket,
  retryPendingReplies,
  retryPendingHrComplaints,
  complainToHr,
  completeOnboarding,
  getMailReplySuggestions,
  replyToMail,
  reportRobbery,
  recordNotice,
  buyWalletInsurance,
  requestPerformanceReview,
  pursueDeal,
  gymJoin,
  gymPay,
  gymCancel,
  gymSession,
  housingRent,
  housingPurchase,
  housingMoveIn,
  hospitalPayBill,
  familyNameChild,
  familyRegisterBirth,
  doHustleShift,
} from "./domain.ts";
import { aiEnabled, aiHealth, aiModelInfo } from "./ai.ts";
import {
  adminDeletePlayer,
  adminLogin,
  adminLogout,
  adminPlayers,
  adminStatus,
  checkAdminRateLimit,
  clearAdminRateLimit,
  regenerateAdminRecoveryCode,
  requireAdmin,
  resetAdminPassword,
  setupAdminPassword,
} from "./admin.ts";
import { deletePlayerByKey, loginPlayer, rotatePlayerKey, setPlayerPassword } from "./account.ts";
import { finalCareChoice } from "./family.ts";
import { hashText, portraitForNpc, portraitForPlayer, portraitPreview } from "./portraits.ts";
import { answerDivorce, answerProposal, askOut, bookHoneymoon, buyOutDivorcedShare, closureTalk, planDateNight, planWedding, propose as proposeRomance, requestDivorce, resetRomance } from "./romance.ts";
import { backupStatus, checkBackup, restoreBackup } from "./db.ts";
import { RuleError } from "./hooks.ts";
import { one } from "./domain.ts";
import {
  ALLOCATION_POINTS,
  ATTRIBUTE_KEYS,
  BACKGROUNDS,
  BASE_ATTRIBUTE,
  CITY_NAME,
  CURRENCY,
  DISTRICTS,
  COMMUNITIES,
  GATEWAYS,
  BUSINESSES,
  LOCATIONS,
  NEIGHBOURHOODS,
  SCHOOLS,
  HEALTH_FACILITIES,
  RELIGIOUS_INSTITUTIONS,
  SPORT_FACILITIES,
  CIVIC_INSTITUTIONS,
  CORPORATE_LOCATIONS,
  PUBLIC_SPACES,
  LOCATION_HOURS,
  PERSONALITIES,
  START_PATHS,
  TRANSPORT_ROUTES,
  PROPERTY_CATALOGUE,
} from "./world.ts";
import { PUBLIC_HOLIDAYS } from "./domain.ts";
import { BUSINESS_CATEGORIES, SIM } from "./sim.ts";
import {
  acquireBusinessPremises,
  businessAction,
  buyBoughtBusiness,
  payBusinessDocument,
  payBusinessLicence,
  setBoughtBusinessMode,
  workBoughtBusiness,
} from "./business.ts";
import {
  attachBoardDocument,
  castBoardVote,
  closeBoardMeeting,
  joinBoardMeeting,
  reviewBoardDocument,
  scheduleBoardMeeting,
  startBoardMeetingNow,
  submitBoardProposal,
} from "./boardroom.ts";

const app = express();
app.set("trust proxy", true);
app.use(express.json({ limit: "64kb" }));

const asyncRoute =
  (handler: (req: express.Request, res: express.Response) => Promise<void>) =>
  (req: express.Request, res: express.Response, next: express.NextFunction) => {
    handler(req, res).catch(next);
  };

const PORT = Number(process.env.PORT ?? 3010);

app.get("/api/health", (_req, res) => res.json({ ok: true, ai: aiHealth() }));

// ---- Admin page: double tap the header, set a password, read player summaries.
function adminClientIp(req: express.Request): string {
  const flyIp = req.headers["fly-client-ip"];
  if (typeof flyIp === "string" && flyIp.trim()) return flyIp.trim();
  if (Array.isArray(flyIp) && flyIp[0]) return flyIp[0];
  return req.ip ?? req.socket.remoteAddress ?? "unknown";
}

app.get("/api/admin/status", (_req, res) => {
  res.json(adminStatus());
});

app.post("/api/admin/setup", (req, res) => {
  const ip = adminClientIp(req);
  checkAdminRateLimit("setup", ip);
  const result = setupAdminPassword(req.body?.password);
  clearAdminRateLimit("setup", ip);
  res.status(201).json(result);
});

app.post("/api/admin/login", (req, res) => {
  const ip = adminClientIp(req);
  checkAdminRateLimit("login", ip);
  const result = adminLogin(req.body?.password);
  clearAdminRateLimit("login", ip);
  res.json(result);
});

app.post("/api/admin/reset", (req, res) => {
  const ip = adminClientIp(req);
  checkAdminRateLimit("reset", ip);
  const result = resetAdminPassword(req.body?.recoveryCode, req.body?.newPassword);
  clearAdminRateLimit("reset", ip);
  res.json(result);
});

app.post("/api/admin/recovery", (req, res) => {
  requireAdmin(req.headers.authorization);
  res.status(201).json(regenerateAdminRecoveryCode());
});

app.post("/api/admin/logout", (req, res) => {
  res.json(adminLogout(req.body?.token));
});

app.get("/api/admin/players", (req, res) => {
  requireAdmin(req.headers.authorization);
  res.json(adminPlayers());
});

app.post("/api/admin/players/delete", (req, res) => {
  requireAdmin(req.headers.authorization);
  res.json(adminDeletePlayer(req.body?.playerId));
});

app.get("/api/admin/storage", (req, res) => {
  requireAdmin(req.headers.authorization);
  res.json(backupStatus());
});

app.post("/api/admin/backup/check", (req, res) => {
  requireAdmin(req.headers.authorization);
  res.json(checkBackup(req.body?.name));
});

app.post("/api/admin/backup/restore", (req, res) => {
  const ip = adminClientIp(req);
  requireAdmin(req.headers.authorization);
  checkAdminRateLimit("restore", ip);
  const result = restoreBackup(req.body?.name);
  clearAdminRateLimit("restore", ip);
  res.json(result);
});

// Start a new game: the old save on this device is deleted for good.
app.post("/api/player/delete", (req, res) => {
  const result = deletePlayerByKey(req.body?.playerKey);
  res.json(result);
});

app.post("/api/player/login", (req, res) => {
  res.json(loginPlayer(req.body?.name, req.body?.password));
});

app.post("/api/player/password", (req, res) => {
  res.json(setPlayerPassword(req.body?.playerKey, req.body?.password));
});

app.post("/api/player/rotate", (req, res) => {
  const ip = adminClientIp(req);
  checkAdminRateLimit("rotate", ip);
  const result = rotatePlayerKey(req.body?.playerKey);
  clearAdminRateLimit("rotate", ip);
  res.json(result);
});

app.get("/api/config", (_req, res) => {
  res.json({
    city: CITY_NAME,
    currency: CURRENCY,
    attributes: ATTRIBUTE_KEYS,
    baseAttribute: BASE_ATTRIBUTE,
    allocationPoints: ALLOCATION_POINTS,
    backgrounds: BACKGROUNDS,
    personalities: PERSONALITIES,
    startPaths: START_PATHS,
    locations: LOCATIONS,
    districts: DISTRICTS,
    communities: COMMUNITIES,
    neighbourhoods: NEIGHBOURHOODS,
    schools: SCHOOLS,
    healthFacilities: HEALTH_FACILITIES,
    religiousInstitutions: RELIGIOUS_INSTITUTIONS,
    sportFacilities: SPORT_FACILITIES,
    civicInstitutions: CIVIC_INSTITUTIONS,
    corporateLocations: CORPORATE_LOCATIONS,
    parks: PUBLIC_SPACES,
    businesses: BUSINESSES,
    gateways: GATEWAYS,
    transportRoutes: TRANSPORT_ROUTES,
    businessCategories: BUSINESS_CATEGORIES,
    timeScale: SIM.timeScale,
    realHoursPerGameDay: SIM.realHoursPerGameDay,
    paydayDay: SIM.paydayDay,
    energyStates: SIM.energyStates,
    lifeStages: SIM.lifeStages,
    properties: PROPERTY_CATALOGUE,
    locationHours: LOCATION_HOURS,
    publicHolidays: [...PUBLIC_HOLIDAYS],
    aiAvailable: aiEnabled,
    aiModels: aiModelInfo(),
    facilities: facilityAudit(),
  });
});

// Returns the full save for this device, or { player: null }.
app.get("/api/state", (req, res) => {
  const key = req.query.key;
  if (typeof key !== "string" || key.length < 8) return res.status(401).json({ error: "Missing player key." });
  const player = one("SELECT * FROM players WHERE player_key = ?", key);
  if (!player) return res.json({ player: null });
  res.json(getState(player.id as string));
});

app.get("/api/ledger", (req, res) => {
  const player = requirePlayer(req.query.key);
  res.json(ledgerFor(player.id as string));
});

app.get("/api/spending", (req, res) => {
  const player = requirePlayer(req.query.key);
  res.json({ spending: monthlySpendingFor(player.id as string) });
});

app.post("/api/character", (req, res) => {
  const { playerKey, ...input } = req.body ?? {};
  const playerId = createCharacter(playerKey, input);
  res.status(201).json(getState(playerId));
});

app.post("/api/character/look", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const { playerKey: _key, ...input } = req.body ?? {};
  const result = updateCharacterLook(player.id as string, input);
  res.json({ ...result, state: getState(player.id as string) });
});

app.post("/api/time", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = advanceTime(player.id as string, req.body?.days);
  res.json({ ...result, state: getState(player.id as string) });
});

app.post("/api/visit", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = visitLocation(player.id as string, req.body?.locationId);
  res.json({ ...result, state: getState(player.id as string) });
});

app.post("/api/wait", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = waitUntil(player.id as string, req.body?.target);
  res.json({ ...result, state: getState(player.id as string) });
});

app.get("/api/meals", (req, res) => {
  const player = requirePlayer(req.query.key);
  res.json(listMeals(player.id as string, { delivery: req.query.delivery === "1" }));
});

app.post("/api/meals", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = orderMeal(player.id as string, req.body?.mealId, req.body?.delivery === true);
  res.json(result);
});

app.post("/api/cafeteria", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = cafeteriaMeal(player.id as string);
  res.json(result);
});

app.post("/api/sleep", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = sleepRest(player.id as string, req.body?.hours);
  res.json(result);
});

app.post("/api/purchase", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = purchaseFromBusiness(player.id as string, req.body?.businessId, req.body?.category, req.body?.quantity);
  res.json(result);
});

app.post("/api/transfer", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = transferFunds(player.id as string, req.body?.fromAccountId, req.body?.toAccountId, req.body?.amount);
  res.json(result);
});

app.post("/api/transfer/person", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = transferToPerson(player.id as string, req.body?.accountNumber, req.body?.amount);
  res.json(result);
});

app.post("/api/loans", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = requestLoan(player.id as string, req.body?.amount, req.body?.termDays);
  res.json(result);
});

app.post("/api/property/buy", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = buyProperty(player.id as string, req.body?.propertyId);
  res.json(result);
});

app.post("/api/property/sell", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = sellProperty(player.id as string, req.body?.assetId);
  res.json(result);
});

app.post("/api/property/upgrade", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = upgradeProperty(player.id as string, req.body?.assetId);
  res.json(result);
});

app.post("/api/loans/:id/repay", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = repayLoan(player.id as string, req.params.id, req.body?.mode);
  res.json(result);
});

app.post("/api/bills/:id/pay", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(payBill(player.id as string, req.params.id));
});

app.post("/api/hr/complain", async (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    res.json(await complainToHr(player.id as string, req.body?.topic, req.body?.detail));
  } catch (error) {
    next(error);
  }
});

app.post("/api/onboarding/complete", async (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    res.json(await completeOnboarding(player.id as string));
  } catch (error) {
    next(error);
  }
});

app.post("/api/mail/reply", async (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    res.json(await replyToMail(player.id as string, req.body?.notificationId, req.body?.text));
  } catch (error) {
    next(error);
  }
});

app.post("/api/mail/suggestions", async (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    res.json(await getMailReplySuggestions(player.id as string, req.body?.notificationId));
  } catch (error) {
    next(error);
  }
});

app.post("/api/review/request", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(requestPerformanceReview(player.id as string));
});

app.post("/api/company/documents", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = payBusinessDocument(player.id as string, req.body?.documentId);
    res.json({ message: result.message, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/company/premises", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = acquireBusinessPremises(player.id as string, req.body?.optionId);
    res.json({ message: result.message, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/company/licences", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = payBusinessLicence(player.id as string, req.body?.licenceId);
    res.json({ message: result.message, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/business/action", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = businessAction(player.id as string, req.body?.action, req.body?.payload ?? {});
    res.json({ message: result.message, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/business/buy", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = buyBoughtBusiness(player.id as string, req.body?.listingId);
    res.json({ message: result.message, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/business/owned/mode", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = setBoughtBusinessMode(player.id as string, req.body?.businessId, req.body?.mode);
    res.json({ message: result.message, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/business/owned/work", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = workBoughtBusiness(player.id as string, req.body?.businessId);
    res.json({ message: result.message, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/board/schedule", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = scheduleBoardMeeting(player.id as string, {
      title: req.body?.title,
      meetingType: req.body?.meetingType,
      inHours: req.body?.inHours,
      durationMinutes: req.body?.durationMinutes,
      agenda: req.body?.agenda,
      directorIds: req.body?.directorIds,
    });
    res.json({ message: result.message, meetingId: result.meetingId, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/board/join", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = joinBoardMeeting(player.id as string, req.body?.meetingId);
    res.json({ message: result.message, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/board/start", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = startBoardMeetingNow(player.id as string, req.body?.meetingId);
    res.json({ message: result.message, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/board/proposal", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = submitBoardProposal(player.id as string, req.body?.meetingId, {
      title: req.body?.title,
      proposalType: req.body?.proposalType,
      amount: req.body?.amount,
      percent: req.body?.percent,
      target: req.body?.target,
      detail: req.body?.detail,
    });
    res.json({ message: result.message, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/board/vote", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = castBoardVote(player.id as string, req.body?.agendaId, req.body?.vote);
    res.json({ message: result.message, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/board/close", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = closeBoardMeeting(player.id as string, req.body?.meetingId);
    res.json({ message: result.message, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/board/document", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = attachBoardDocument(player.id as string, req.body?.meetingId, {
      name: req.body?.name,
      kind: req.body?.kind,
      summary: req.body?.summary,
      body: req.body?.body,
      agendaId: req.body?.agendaId,
    });
    res.json({ message: result.message, documentId: result.documentId, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/board/document/review", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = reviewBoardDocument(player.id as string, req.body?.documentId, {
      status: req.body?.status,
      note: req.body?.note,
    });
    res.json({ message: result.message, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/deals/pursue", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(pursueDeal(player.id as string, req.body?.dealId));
});

app.get("/api/deals/board", (req, res) => {
  const player = requirePlayer(req.query.key);
  const type = typeof req.query.type === "string" && req.query.type ? req.query.type : undefined;
  const now = String(one("SELECT now FROM saves WHERE player_id = ?", player.id as string)?.now ?? "");
  res.json(dealOffersFor(player.id as string, now, type));
});

app.post("/api/gym/join", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(gymJoin(player.id as string, req.body?.gymId, req.body?.plan, req.body?.programme));
});

app.post("/api/gym/pay", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(gymPay(player.id as string));
});

app.post("/api/gym/cancel", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(gymCancel(player.id as string));
});

app.post("/api/gym/train", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(gymSession(player.id as string));
});

app.post("/api/housing/rent", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(housingRent(player.id as string, req.body?.householdId, req.body?.mode));
});

app.post("/api/housing/buy", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(housingPurchase(player.id as string, req.body?.householdId, req.body?.mode));
});

app.post("/api/housing/move-in", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(housingMoveIn(player.id as string, req.body?.householdId));
});

app.post("/api/hospital/bills/:id/pay", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(hospitalPayBill(player.id as string, req.params.id));
});

app.post("/api/hospital/final-care", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = finalCareChoice(player.id as string, req.body?.choice);
  res.json({ ...result, state: getState(player.id as string) });
});

app.post("/api/family/name", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(familyNameChild(player.id as string, req.body?.pregnancyId, req.body?.firstName, req.body?.surname, req.body?.delegate));
});

app.post("/api/family/register-birth", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(familyRegisterBirth(player.id as string, req.body?.visitId));
});

app.post("/api/romance/ask", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = askOut(player.id as string, req.body?.npcId);
    res.json({ ...result, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/romance/propose", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = proposeRomance(player.id as string, req.body?.npcId, undefined, req.body?.ringId);
    res.json({ ...result, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/romance/answer", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = answerProposal(player.id as string, req.body?.npcId, req.body?.accept === true, undefined, req.body?.ringId);
    res.json({ ...result, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/romance/wedding", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = planWedding(player.id as string, req.body?.venueId, req.body?.days, undefined, {
      outfit: req.body?.outfit,
      vowStyle: req.body?.vowStyle,
      guests: req.body?.guests,
      toastNpcId: req.body?.toastNpcId,
    });
    res.json({ ...result, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/romance/honeymoon", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = bookHoneymoon(player.id as string, req.body?.destinationId);
    res.json({ ...result, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/romance/date", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = planDateNight(player.id as string, req.body?.npcId, req.body?.placeId, req.body?.days);
    res.json({ ...result, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/romance/divorce", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const action = String(req.body?.action ?? "suggest");
    const result =
      action === "accept"
        ? answerDivorce(player.id as string, true)
        : action === "decline"
          ? answerDivorce(player.id as string, false)
          : requestDivorce(player.id as string);
    res.json({ ...result, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/romance/buyout", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = buyOutDivorcedShare(player.id as string, req.body?.assetId);
    res.json({ ...result, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/romance/closure", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    const result = closureTalk(player.id as string, req.body?.npcId);
    res.json({ ...result, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/romance/reset", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    resetRomance(player.id as string);
    res.json({ ok: true, state: getState(player.id as string) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/adoption/start", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    res.json(adoptionStart(player.id as string, req.body?.ageGroup));
  } catch (error) {
    next(error);
  }
});

app.post("/api/adoption/consent", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    res.json(adoptionConsent(player.id as string));
  } catch (error) {
    next(error);
  }
});

app.post("/api/adoption/pick-child", (req, res, next) => {
  try {
    const player = requirePlayer(req.body?.playerKey);
    res.json(adoptionPickChild(player.id as string, req.body?.childId));
  } catch (error) {
    next(error);
  }
});

app.post("/api/adoption/clear", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(adoptionClear(player.id as string));
});

app.post("/api/adoption/withdraw", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(adoptionWithdraw(player.id as string));
});

app.get("/api/training", (req, res) => {
  const key = req.query.key;
  if (typeof key !== "string" || key.length < 8) return res.status(401).json({ error: "Missing player key." });
  const player = one("SELECT * FROM players WHERE player_key = ?", key);
  if (!player) return res.status(404).json({ error: "Player not found." });
  res.json(trainingOverview(player.id as string));
});

app.post("/api/training/start", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = startTraining(player.id as string, req.body?.programId);
  res.json(result);
});

app.get("/api/hustle", (req, res) => {
  const key = req.query.key;
  if (typeof key !== "string" || key.length < 8) return res.status(401).json({ error: "Missing player key." });
  const player = one("SELECT * FROM players WHERE player_key = ?", key);
  if (!player) return res.status(404).json({ error: "Player not found." });
  res.json(hustleOverview(player.id as string));
});

app.post("/api/training/hustle/start", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = startHustleTraining(player.id as string, req.body?.jobId);
  res.json(result);
});

app.post("/api/training/hustle/exam", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = submitHustleExam(player.id as string, req.body?.jobId, req.body?.answers);
  res.json(result);
});

app.post("/api/trade", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = tradeShares(player.id as string, req.body?.ticker, req.body?.side, req.body?.quantity);
  res.json(result);
});

app.post("/api/sports/ticket", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(buyMatchTicket(player.id as string, req.body?.fixtureId));
});

app.post("/api/contacts/ask", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = askForNumber(player.id as string, req.body?.npcId);
  res.json({ ...result, state: getState(player.id as string) });
});

app.post("/api/contacts/add", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = addContactByNumber(player.id as string, req.body?.number);
  res.status(201).json({ ...result, state: getState(player.id as string) });
});

app.post("/api/messages", asyncRoute(async (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = await sendMessage(player.id as string, req.body?.npcId, req.body?.body, req.body?.channel);
  res.json({ ...result, state: getState(player.id as string) });
}));

app.post("/api/npc-actions/execute", asyncRoute(async (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(await executeNpcAction(player.id as string, req.body?.actionId, req.body?.slot));
}));

app.post("/api/npc-actions/cancel", asyncRoute(async (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = cancelNpcAction(player.id as string, req.body?.actionId);
  // A stopped running action gets a short follow-up reply when possible.
  if (result.status === "cancelled") void flushPendingActionReplies(player.id as string).catch(() => {});
  res.json(result);
}));

app.post("/api/calendar/cancel", asyncRoute(async (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(cancelCalendarEvent(player.id as string, req.body?.eventId));
}));

app.post("/api/calendar/reschedule", asyncRoute(async (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(rescheduleCalendarEvent(player.id as string, req.body?.eventId, req.body?.slot));
}));

app.get("/api/messages/archive", (req, res) => {
  const player = requirePlayer(req.query.key);
  res.json({ messages: threadArchive(player.id as string, req.query.npcId, req.query.channel) });
});

app.post("/api/messages/clear", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  res.json(clearChat(player.id as string, req.body?.npcId, req.body?.channel));
});

app.post("/api/applications", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = applyToVacancy(player.id as string, req.body?.vacancyId);
  res.status(201).json({ ...result, state: getState(player.id as string) });
});

app.post("/api/applications/:id/interview", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = submitInterview(player.id as string, req.params.id, req.body?.answers);
  res.json(result);
});

app.post("/api/applications/:id/offer", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = respondToOffer(player.id as string, req.params.id, req.body?.action);
  res.json(result);
});

app.post("/api/tasks/:id/complete", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = completeWorkTask(player.id as string, req.params.id, req.body?.approach);
  res.json(result);
});

app.post("/api/hustle", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = doHustleShift(player.id as string, req.body?.job);
  res.json(result);
});

app.post("/api/company/register", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = registerBusiness(player.id as string, {
    categoryId: req.body?.categoryId,
    name: req.body?.name,
    structure: req.body?.structure,
    capital: req.body?.capital,
    locationId: req.body?.locationId,
    operatingLocationId: req.body?.operatingLocationId,
    ownership: req.body?.ownership,
  });
  res.status(201).json(result);
});

app.post("/api/company/hire", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = hireCompanyStaff(player.id as string, req.body?.department);
  res.json(result);
});

app.post("/api/posts", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = createPlayerPost(player.id as string, req.body?.body);
  res.status(201).json({ ...result, state: getState(player.id as string) });
});

app.post("/api/posts/:id/like", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = togglePostLike(player.id as string, req.params.id);
  res.json({ ...result, state: getState(player.id as string) });
});

app.post("/api/police/report-robbery", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = reportRobbery(player.id as string);
  res.json({ message: result.message, state: getState(player.id as string) });
});

app.post("/api/bank/insurance", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = buyWalletInsurance(player.id as string);
  res.json({ message: result.message, state: getState(player.id as string) });
});

app.post("/api/notifications/note", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  const result = recordNotice(player.id as string, req.body?.text, req.body?.tone, req.body?.action);
  res.json(result);
});

app.post("/api/notifications/read", (req, res) => {
  const player = requirePlayer(req.body?.playerKey);
  markNotificationsRead(player.id as string, { id: req.body?.id, app: req.body?.app });
  res.json({ state: getState(player.id as string) });
});

// Preview of the player avatar while the creation picks are still unsaved.
app.get("/api/portrait-preview", (req, res) => {
  const q = (key: string) => (typeof req.query[key] === "string" ? String(req.query[key]) : "");
  const result = portraitPreview({
    name: q("name"),
    age: Number(q("age")) || 25,
    gender: q("gender"),
    face: q("face"),
    skinTone: q("skinTone"),
    hair: q("hair"),
    attire: q("attire"),
  });
  res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.send(result.svg);
});

// The player's own portrait. Built from the picks saved at character creation.
app.get("/api/portrait/player/:id", (req, res) => {
  const id = String(req.params.id ?? "").replace(/\.svg$/i, "");
  const result = id ? portraitForPlayer(id) : null;
  if (!result) {
    res.status(404).json({ error: "Portrait not found." });
    return;
  }
  res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
  res.setHeader("ETag", result.etag);
  if (req.headers["if-none-match"] === result.etag) {
    res.status(304).end();
    return;
  }
  res.send(result.svg);
});

// Deterministic illustrated NPC portraits. Cached in memory and by the browser.
app.get("/api/portrait/:id", (req, res) => {
  const id = String(req.params.id ?? "").replace(/\.svg$/i, "");
  const result = id ? portraitForNpc(id) : null;
  if (!result) {
    res.status(404).json({ error: "Portrait not found." });
    return;
  }
  res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
  res.setHeader("ETag", result.etag);
  if (req.headers["if-none-match"] === result.etag) {
    res.status(304).end();
    return;
  }
  res.send(result.svg);
});

// One picture per story: the scene with both people cut into it. The player
// stands on the left and the partner on the right. The image is one SVG so
// the story screen shows a single picture.
const STORY_SCENE_FILES: Record<string, string> = {
  day1: "day1.svg",
  "wedding-gracefield-community-church": "wedding-gracefield-community-church.svg",
  "wedding-civic-square": "wedding-civic-square.svg",
  "wedding-unity-community-park": "wedding-unity-community-park.svg",
  "honeymoon-nairobi": "honeymoon-nairobi.svg",
  "honeymoon-cape-town": "honeymoon-cape-town.svg",
  "honeymoon-paris": "honeymoon-paris.svg",
  "divorce-talk": "divorce-talk.svg",
  "closure-talk": "closure-talk.svg",
  interview: "interview.svg",
  "date-dinner": "date-dinner.svg",
  "date-cinema": "date-cinema.svg",
  "date-picnic": "date-picnic.svg",
  "date-safari": "date-safari.svg",
  "date-theme-park": "date-theme-park.svg",
  "date-beach": "date-beach.svg",
  "date-live-music": "date-live-music.svg",
  "date-museum": "date-museum.svg",
  "date-boat": "date-boat.svg",
  "date-cooking": "date-cooking.svg",
};
const storySceneCache = new Map<string, { body: string; etag: string }>();
app.get("/api/story-scene", (req, res) => {
  const scene = typeof req.query.scene === "string" ? req.query.scene : "";
  const playerId = typeof req.query.player === "string" ? req.query.player : "";
  const npcId = typeof req.query.npc === "string" ? req.query.npc : "";
  const file = STORY_SCENE_FILES[scene];
  if (!file || !playerId) {
    res.status(404).json({ error: "Scene not found." });
    return;
  }
  const key = `${scene}|${playerId}|${npcId}`;
  let hit = storySceneCache.get(key);
  if (!hit) {
    const scenePath = [resolve("dist/story-scenes", file), resolve("public/story-scenes", file)].find((p) => existsSync(p));
    if (!scenePath) {
      res.status(404).json({ error: "Scene image not found." });
      return;
    }
    const sceneB64 = readFileSync(scenePath).toString("base64");
    const sceneMime = file.endsWith(".svg") ? "image/svg+xml" : "image/jpeg";
    const playerSvg = portraitForPlayer(playerId, true)?.svg ?? "";
    const npcSvg = npcId ? portraitForNpc(npcId, true)?.svg ?? "" : "";
    const size = 250;
    const floor = 540 - size + 6;
    const playerX = npcSvg ? 36 : 355;
    const npcX = 960 - 36 - size;
    const cut = (svg: string, x: number) =>
      svg
        ? `<image href="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}" x="${x}" y="${floor}" width="${size}" height="${size}" preserveAspectRatio="xMidYMax meet" filter="url(#cut)"/>`
        : "";
    const body = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
      <defs>
        <filter id="cut" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000" flood-opacity="0.45"/></filter>
        <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.4"/></linearGradient>
      </defs>
      <image href="data:${sceneMime};base64,${sceneB64}" x="0" y="0" width="960" height="540" preserveAspectRatio="xMidYMid slice"/>
      <rect x="0" y="0" width="960" height="540" fill="url(#shade)"/>
      ${cut(playerSvg, playerX)}
      ${cut(npcSvg, npcX)}
    </svg>`;
    hit = { body, etag: `"scene-${hashText(`${key}|${sceneB64.length}|${playerSvg.length}|${npcSvg.length}`).toString(36)}"` };
    storySceneCache.set(key, hit);
    if (storySceneCache.size > 300) {
      const oldest = storySceneCache.keys().next().value;
      if (oldest !== undefined) storySceneCache.delete(oldest);
    }
  }
  res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
  res.setHeader("ETag", hit.etag);
  if (req.headers["if-none-match"] === hit.etag) {
    res.status(304).end();
    return;
  }
  res.send(hit.body);
});

app.use("/api", (_req, res) => res.status(404).json({ error: "Unknown API route." }));

// Serve the built client in production (single-service deployment).
const dist = resolve("dist");
if (existsSync(dist)) {
  // Scene files keep their names across builds, so they cache for 30 days.
  app.use("/story-scenes", express.static(resolve(dist, "story-scenes"), { maxAge: "30d", immutable: true }));
  // The page shell is never cached, so a new deploy cannot point an old tab at
  // missing files. Hashed assets keep their default cache rules.
  app.use(express.static(dist, { index: false }));
  app.get("*", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.sendFile(resolve(dist, "index.html"));
  });
}

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof GameError) return res.status(err.status).json({ error: err.message });
  if (err instanceof RuleError) return res.status(err.status ?? 400).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: "Something went wrong. Try again." });
});

// Chat that the AI could not answer is retried here until it lands.
setInterval(() => {
  void retryPendingReplies().catch((error) => {
    console.error("Reply sweep failed:", error instanceof Error ? error.message : error);
  });
  void flushPendingActionReplies().catch((error) => {
    console.error("Action reply sweep failed:", error instanceof Error ? error.message : error);
  });
  void retryPendingHrComplaints().catch((error) => {
    console.error("HR complaint sweep failed:", error instanceof Error ? error.message : error);
  });
}, 25_000);

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Corporate Universe API on http://0.0.0.0:${PORT}`);
});
