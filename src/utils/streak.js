import { parseLocalDate } from "./validate.js";

// Whole days from a to b, both 'YYYY-MM-DD'.
export function daysBetween(a, b) {
  return Math.round((parseLocalDate(b) - parseLocalDate(a)) / 86400000);
}

export function addDays(localDate, n) {
  const d = parseLocalDate(localDate);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// True if every day strictly between `last` and `today` was a scheduled rest day.
// Rest days neither break the streak nor add to it.
function onlyRestDaysBetween(last, today, isRestDay) {
  const gap = daysBetween(last, today);
  for (let i = 1; i < gap; i += 1) {
    if (!isRestDay(addDays(last, i))) return false;
  }
  return true;
}

const noRestDays = () => false;

// Streak after logging a workout on `localDate`.
export function nextStreak({ streakCount = 0, lastWorkoutLocalDate = null }, localDate, isRestDay = noRestDays) {
  if (!lastWorkoutLocalDate) return 1;
  if (daysBetween(lastWorkoutLocalDate, localDate) <= 0) return Math.max(streakCount, 1); // same day / clock skew
  return onlyRestDaysBetween(lastWorkoutLocalDate, localDate, isRestDay) ? streakCount + 1 : 1;
}

// Streak to *display* today: broken if a non-rest day has been missed since the last workout.
export function effectiveStreak({ streakCount = 0, lastWorkoutLocalDate = null }, todayLocalDate, isRestDay = noRestDays) {
  if (!lastWorkoutLocalDate) return 0;
  return onlyRestDaysBetween(lastWorkoutLocalDate, todayLocalDate, isRestDay) ? streakCount : 0;
}