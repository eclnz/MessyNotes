import { type Item, daysBetween } from "./model";

// SPEC 7 — orders everything outside the capped Now list, and proposes candidates for it.

export interface UrgencyInput {
  item: Item;
  blockingCount: number;
  projectMomentum: number;
  milestoneProximity: number;
  deferralCount: number;
  now: string;
}

export function duePressure(due: string | undefined, now: string): number {
  if (!due) return 0;
  const daysLeft = daysBetween(now, due);
  if (daysLeft <= 0) return 6 + Math.min(6, -daysLeft * 0.5);
  if (daysLeft <= 14) return 6 * ((14 - daysLeft) / 14) ** 2;
  return 0;
}

export function urgency(i: UrgencyInput): number {
  if (i.item.status !== "open") return 0;
  return (
    duePressure(i.item.due, i.now) +
    0.6 * i.blockingCount +
    0.4 * i.projectMomentum +
    0.3 * i.milestoneProximity -
    // Weak and capped. Deferral triggers the SPEC 3.3 conversation, it does not decide importance.
    0.1 * Math.min(5, i.deferralCount)
  );
}
