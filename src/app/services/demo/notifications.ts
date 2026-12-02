import type { SeenNotification } from "../contracts";
import { readStore, writeStore } from "../runtime";
import { opportunityStatus } from "../funding";
import { seedNotifications } from "./catalog";
import { FUNDING_LISTINGS as FUNDING_SEED } from "../data/fundingListings";

export function notificationsStore(): SeenNotification[] {
  let list = readStore<SeenNotification[] | null>("notifications", null);
  if (!list) {
    list = seedNotifications(new Date());
    writeStore("notifications", list);
  }
  // Drop seeded funding notices whose listing has since closed (earlier sessions stored a fixed date).
  const now = new Date();
  return list.filter(n => {
    if (!n.id.startsWith("n-funding-")) return true;
    const o = FUNDING_SEED.find(f => n.id === `n-funding-${f.id}` || n.id === "n-funding-cmf-dcpp" && f.id === n.target?.id);
    return !o || ["open", "closing-soon", "rolling", "upcoming"].includes(opportunityStatus(o, now));
  });
}

/** Push a notification from elsewhere in the app (e.g. after publishing or a review decision). */
export function pushNotification(n: Omit<SeenNotification, "id" | "createdAt" | "read">) {
  const list = notificationsStore();
  writeStore("notifications", [
    { ...n, id: `n-${Date.now().toString(36)}`, createdAt: new Date().toISOString(), read: false },
    ...list,
  ]);
}
