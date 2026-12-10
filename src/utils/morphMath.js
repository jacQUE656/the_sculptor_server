import { assertNumberInRange } from "./validate.js";

// Sane input bounds (cm) — rejects typos like 1045 instead of 104.5.
export const BOUNDS = {
  heightCm: [100, 250],
  chest: [50, 200],
  waist: [40, 200],
  arms: [15, 80],
  thighs: [25, 120],
  calves: [20, 70],
};

// Each measurement is converted to a ratio of height, then mapped linearly across a
// [min, max] ratio range onto 0..1. Ranges are tunable — adjust once the real GLB shape keys
// exist and you can see how 0 and 1 actually look on the avatar.
export const RATIO_RANGES = {
  chest: [0.45, 0.7],
  waist: [0.35, 0.65],
  arms: [0.14, 0.25],
  thighs: [0.22, 0.38],
  calves: [0.15, 0.23],
};

const round3 = (n) => Number(n.toFixed(3));
const clamp01 = (n) => Math.min(Math.max(n, 0), 1);

function weightFor(value, heightCm, [min, max]) {
  return round3(clamp01((value / heightCm - min) / (max - min)));
}

export function validateMeasurements(m) {
  assertNumberInRange(m.heightCm, ...BOUNDS.heightCm, "heightCm");
  for (const key of ["chest", "waist", "arms", "thighs", "calves"]) {
    assertNumberInRange(m[key], ...BOUNDS[key], key);
  }
}

// -> { morph_chest, morph_waist, morph_arms, morph_thighs, morph_calves }
// Key names must match the shape-key names exported in the GLB exactly.
export function calculateMorphWeights({ chest, waist, arms, thighs, calves, heightCm }) {
  const out = {};
  for (const [key, value] of Object.entries({ chest, waist, arms, thighs, calves })) {
    if (Number.isFinite(value)) out[`morph_${key}`] = weightFor(value, heightCm, RATIO_RANGES[key]);
  }
  return out;
}