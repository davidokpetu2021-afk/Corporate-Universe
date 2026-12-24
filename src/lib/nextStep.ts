import type { GameState } from "../types";

export interface NextStep {
  title: string;
  detail: string;
  to?: string;
  cta?: string;
}

/**
 * Pick one clear action for the player. The list is ordered by urgency:
 * jail, low needs, overdue money or meetings, then work, then general progress.
 */
export function nextStepFor(state: GameState): NextStep {
  const c = state.character;
  const homeLocation = state.housing?.home?.location_id ?? "ogene-villa";

  if (state.jail.active) {
    return {
      title: "Serve your sentence",
      detail: `You are in a cell for ${state.jail.reason}. Advance time on the More page to finish it.`,
      to: "/more",
      cta: "Open More",
    };
  }

  const energy = c.energy ?? 100;
  const food = c.food ?? 100;
  const water = c.hydration ?? 100;
  if (energy <= 20 || food <= 20 || water <= 20) {
    const need = energy <= 20 ? "energy" : food <= 20 ? "food" : "water";
    return {
      title: `Restore your ${need}`,
      detail: "Go home to eat, drink and sleep. Low levels drain your day.",
      to: `/world/${homeLocation}`,
      cta: "Go home",
    };
  }

  const overdueBill = state.bills.find((b) => b.status !== "paid" && b.overdue);
  if (overdueBill) {
    return {
      title: `Pay your ${overdueBill.title.toLowerCase()} bill`,
      detail: `${overdueBill.provider} is waiting for payment.`,
      to: "/phone/bills",
      cta: "Open Bills",
    };
  }

  const overdueEvent = state.calendar.find((e) => e.status === "overdue");
  if (overdueEvent) {
    return {
      title: overdueEvent.title,
      detail: "This calendar item is overdue.",
      to: "/phone/calendar",
      cta: "Open Calendar",
    };
  }

  const employment = state.employment;
  if (employment) {
    if (!employment.access_card && !employment.onboarding_completed_at) {
      return {
        title: "Collect your access card",
        detail: "Go to your office to finish onboarding.",
        to: `/world/${employment.company_location}`,
        cta: "Go to office",
      };
    }
    const openTask = state.workTasks.find((t) => t.status === "open");
    if (openTask) {
      const atOffice = c.location_id === employment.company_location;
      if (atOffice) {
        return {
          title: `Finish: ${openTask.title}`,
          detail: "It is open on this page under Work tasks. Pick an approach to complete it.",
        };
      }
      return {
        title: `Finish: ${openTask.title}`,
        detail: "Go to your office to work on it.",
        to: `/world/${employment.company_location}`,
        cta: "Go to office",
      };
    }
  } else {
    return {
      title: "Find work",
      detail: "Open Career to see open roles, or check the phone for hustle training.",
      to: "/career",
      cta: "Open Career",
    };
  }

  if (state.notifications.some((n) => !n.read)) {
    return {
      title: "Read your updates",
      detail: "You have unread notices waiting.",
      to: "/notifications",
      cta: "Open inbox",
    };
  }

  return {
    title: "Check the market",
    detail: "Open Trade on your phone to review prices and your holdings.",
    to: "/phone/tradedesk",
    cta: "Open Trade",
  };
}
