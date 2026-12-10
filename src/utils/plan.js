import { daysBetween } from "./streak.js";
import { parseLocalDate } from "./validate.js";

export const PLAN_TYPES = ["pectorals", "deltoids", "pull", "legs", "core", "full_body"];
export const FULL_BODY_ORDER = ["pectorals", "deltoids", "pull", "legs", "core"];
export const PLAN_LENGTH_DAYS = 30;

// Day 1 = the start date itself.
export const planDayNumber = (startLocalDate, localDate) => daysBetween(startLocalDate, localDate) + 1;

// 5-on / 2-off cycle. Single-region plans train that region every on-day;
// Full Body rotates one region per on-day.
export function scheduleForDay(planType, dayNumber) {
  const pos = (dayNumber - 1) % 7;
  if (pos >= 5) return { type: "rest" };
  return { type: "train", region: planType === "full_body" ? FULL_BODY_ORDER[pos] : planType };
}

// Default suggestion when no plan is active (Section 5a).
const WEEKLY = {
  1: { type: "train", region: "pectorals" }, // Mon
  2: { type: "train", region: "pull" },
  3: { type: "train", region: "legs" },
  4: { type: "train", region: "core" },
  5: { type: "train", region: "deltoids" },
  6: { type: "train", region: "full_body" }, // Sat — light circuit across all regions
  0: { type: "rest" }, // Sun
};
export const weeklyFocus = (localDate) => WEEKLY[parseLocalDate(localDate).getUTCDay()];

// Is `date` a scheduled rest day? The active plan's schedule applies while it's running;
// otherwise the weekly split does (Sunday). Used so rest days don't break streaks.
export function restDayChecker(plan) {
  return (date) => {
    if (plan && plan.startLocalDate) {
      const day = planDayNumber(plan.startLocalDate, date);
      if (day >= 1 && day <= PLAN_LENGTH_DAYS) return scheduleForDay(plan.planType, day).type === "rest";
    }
    return weeklyFocus(date).type === "rest";
  };
}