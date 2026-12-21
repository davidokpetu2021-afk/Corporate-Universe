// Checks the notice grouping rules and the Corporate Mail filter.
// Run with: npx tsx scripts/notice-mail-check.ts
import assert from "node:assert/strict";
import { appLabel, isLifeEventNotification, isMailNotification, notificationTone } from "../src/lib/format.ts";
import {
  NOTICE_DEDUPE_MS,
  NOTICE_GROUP_WINDOW_MS,
  decideNoticeAction,
  noticeTitle,
} from "../server/noticeRules.ts";

// --- Corporate Mail filter ---
assert.equal(isMailNotification({ app: "world", title: "Kemi has died" }), false);
assert.equal(isMailNotification({ app: "world", title: "Ada is now child" }), false);
assert.equal(isMailNotification({ app: "world", title: "Ada is now middle age" }), false);
assert.equal(isMailNotification({ app: "world", title: "Ada is now old age" }), false);
assert.equal(isMailNotification({ app: "notice", title: "Choose two different accounts." }), false);
assert.equal(isMailNotification({ app: "messages", title: "Kemi" }), false);
assert.equal(isMailNotification({ app: "newswire", title: "Ada retired" }), false);
assert.equal(isMailNotification({ app: "world", title: "Kemi had a baby" }), true);
assert.equal(isMailNotification({ app: "world", title: "Kemi is expecting" }), true);
assert.equal(isMailNotification({ app: "world", title: "Trained at Lekota Gym" }), false);
assert.equal(isMailNotification({ app: "bank", title: "Wallet cover active" }), true);
assert.equal(isMailNotification({ app: "mail", title: "Offer letter" }), true);
assert.equal(isMailNotification({ app: "hospital", title: "Hospital bill - Antenatal visit" }), false);
assert.equal(isMailNotification({ app: "gym", title: "Gym membership restored" }), false);
assert.equal(isMailNotification({ app: "housing", title: "New home ready" }), false);
assert.equal(isMailNotification({ app: "police", title: "Police report filed" }), false);
assert.equal(isMailNotification({ app: "food", title: "Meal" }), false);

// --- Notice box tone ---
assert.equal(notificationTone({ sender: "Update" }), "good");
assert.equal(notificationTone({ sender: "Alert" }), "bad");
assert.equal(notificationTone({ sender: null }), "good");

// --- Life events for relations ---
assert.equal(isLifeEventNotification({ app: "world", title: "Kemi has died" }), true);
assert.equal(isLifeEventNotification({ app: "world", title: "Ada is now old age" }), true);
assert.equal(isLifeEventNotification({ app: "world", title: "Kemi had a baby" }), true);
assert.equal(isLifeEventNotification({ app: "world", title: "Kemi is managing a condition" }), true);
assert.equal(isLifeEventNotification({ app: "world", title: "Trained at Lekota Gym" }), false);
assert.equal(isLifeEventNotification({ app: "world", title: "Meal" }), false);
assert.equal(isLifeEventNotification({ app: "world", title: "Ada retired" }), false);
assert.equal(isLifeEventNotification({ app: "notice", title: "Kemi has died" }), false);

// --- Bar notice grouping ---
const now = Date.parse("2026-12-20T12:00:00.000Z");
assert.equal(decideNoticeAction(undefined, now), "insert");
assert.equal(decideNoticeAction({ created_at: new Date(now - 500).toISOString() }, now), "skip");
assert.equal(decideNoticeAction({ created_at: new Date(now - NOTICE_DEDUPE_MS).toISOString() }, now), "group");
assert.equal(decideNoticeAction({ created_at: new Date(now - 5 * 3600_000).toISOString() }, now), "group");
assert.equal(
  decideNoticeAction({ created_at: new Date(now - NOTICE_GROUP_WINDOW_MS - 1).toISOString() }, now),
  "insert",
);
assert.equal(decideNoticeAction({ created_at: new Date(now + 3600_000).toISOString() }, now), "insert");
assert.equal(decideNoticeAction({ created_at: "not a date" }, now), "insert");

// --- Notice title ---
assert.equal(noticeTitle("Short line"), "Short line");
assert.equal(noticeTitle("x".repeat(90)), "x".repeat(90));
const longTitle = noticeTitle("y".repeat(120));
assert.equal(longTitle.length, 90);
assert.ok(longTitle.endsWith("…"));

// --- App labels ---
assert.equal(appLabel("notice"), "Notice");
assert.equal(appLabel("world"), "World");
assert.equal(appLabel("something"), "Something");
assert.equal(appLabel("police"), "Police");
assert.equal(appLabel("housing"), "Housing");
assert.equal(appLabel("gym"), "Gym");
assert.equal(appLabel("hospital"), "Hospital");
assert.equal(appLabel("food"), "Food");

console.log("Notice and mail check passed.");
