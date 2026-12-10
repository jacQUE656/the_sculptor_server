import { EXERCISES } from "../data/exercises.js";

export const SESSIONS_TO_ADVANCE = 2; // consecutive sessions meeting the target (spec Section 4)

// Key for a ladder in the nested progressionState object: pull splits into vertical/horizontal.
export const stateKey = (region, subLadder) =>
  region === "pull" ? `pull.${subLadder === "horizontal" ? "horizontal" : "vertical"}` : region;

const isHold = (ex) => ex.targetHoldSeconds != null;

const freshEntry = (ex) => ({
  currentStage: ex.stage,
  stageName: ex.name,
  bestVolume: 0,
  bestHoldSeconds: 0,
  consecutiveMet: 0,
});

// Progression rows a new user starts with: stage 1 of every ladder.
export function defaultProgressionRows() {
  return EXERCISES.filter((e) => e.stage === 1).map((ex) => ({
    region: ex.region,
    subLadder: ex.subLadder,
    ...freshEntry(ex),
  }));
}

const ENTRY_FIELDS = ["currentStage", "stageName", "bestVolume", "bestHoldSeconds", "consecutiveMet"];
export const rowToEntry = (row) => Object.fromEntries(ENTRY_FIELDS.map((k) => [k, row[k]]));
export const entryToData = rowToEntry;

// DB rows -> the nested shape the client uses: { pectorals: {...}, pull: { vertical: {...}, horizontal: {...} } }
export function rowsToState(rows) {
  const state = {};
  for (const row of rows) {
    const [a, b] = stateKey(row.region, row.subLadder).split(".");
    if (b) {
      state[a] = state[a] || {};
      state[a][b] = rowToEntry(row);
    } else {
      state[a] = rowToEntry(row);
    }
  }
  return state;
}

// sets: [{ reps?: n, holdSeconds?: n }]
export function evaluateSession(exercise, sets) {
  const meets = (s) =>
    isHold(exercise)
      ? (s.holdSeconds || 0) >= exercise.targetHoldSeconds
      : exercise.targetRepsMin != null && (s.reps || 0) >= exercise.targetRepsMin;
  const hasTarget = isHold(exercise) || exercise.targetRepsMin != null;
  return {
    targetMet: hasTarget && sets.filter(meets).length >= exercise.targetSets,
    volume: sets.reduce((sum, s) => sum + (s.reps || 0), 0),
    bestHold: sets.reduce((max, s) => Math.max(max, s.holdSeconds || 0), 0),
  };
}

// Pure: returns the updated ladder entry plus what happened.
export function applySession(entry, exercise, nextExercise, sets) {
  const ev = evaluateSession(exercise, sets);
  let updated = { ...entry, consecutiveMet: ev.targetMet ? (entry.consecutiveMet || 0) + 1 : 0 };
  if (isHold(exercise)) updated.bestHoldSeconds = Math.max(entry.bestHoldSeconds || 0, ev.bestHold);
  else updated.bestVolume = Math.max(entry.bestVolume || 0, ev.volume);

  let advanced = null;
  if (updated.consecutiveMet >= SESSIONS_TO_ADVANCE && exercise.nextStage != null && nextExercise) {
    advanced = { fromStage: entry.currentStage, toStage: nextExercise.stage, stageName: nextExercise.name };
    updated = freshEntry(nextExercise);
  }
  return { entry: updated, targetMet: ev.targetMet, volume: ev.volume, advanced };
}