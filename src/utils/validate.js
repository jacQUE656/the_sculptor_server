import { HttpError } from "./httpError.js";

export function assert(cond, msg) {
  if (!cond) throw new HttpError(400, msg);
}

export const isNum = (v) => typeof v === "number" && Number.isFinite(v);

export function assertNumberInRange(v, min, max, name) {
  assert(isNum(v) && v >= min && v <= max, `${name} must be a number between ${min} and ${max}`);
}

// For columns that are Int in the schema — Prisma rejects 12.5 for an Int.
export function assertIntInRange(v, min, max, name) {
  assert(Number.isInteger(v) && v >= min && v <= max, `${name} must be an integer between ${min} and ${max}`);
}

const LOCAL_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseLocalDate(s) {
  if (typeof s !== "string" || !LOCAL_DATE_RE.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : d;
}

// Client sends its own calendar date (YYYY-MM-DD) so "same day" respects the user's timezone.
// Real local dates are never more than 1 day from the UTC date, so anything further is rejected —
// otherwise a client could send far-future dates to farm streaks.
export function assertLocalDate(s, name = "localDate") {
  const d = parseLocalDate(s);
  assert(d, `${name} must be a valid YYYY-MM-DD date`);
  const todayUtc = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const diffDays = Math.abs(Math.round((d - todayUtc) / 86400000));
  assert(diffDays <= 1, `${name} is too far from the server date`);
  return s;
}

export function pick(obj, keys) {
  const out = {};
  for (const k of keys) if (obj && obj[k] !== undefined) out[k] = obj[k];
  return out;
}