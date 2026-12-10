// Single source of truth for the six ladders (spec Section 4). Used by the seed script
// and to build each user's default progressionState.
// Rep-based stages advance when `targetSets` sets each reach `targetRepsMin`;
// hold-based stages when each set reaches `targetHoldSeconds`. nextStage:null = top of ladder.

const r = (region, subLadder, stage, name, f) => ({
  region,
  subLadder,
  stage,
  name,
  targetSets: 3,
  ...f,
});

export const EXERCISES = Object.freeze([
  // Pectorals
  r('pectorals', 'primary', 1, 'Incline / Knee Push-up', { targetRepsMin: 12, targetRepsMax: 15, nextStage: 2 }),
  r('pectorals', 'primary', 2, 'Standard Push-up', { targetRepsMin: 12, targetRepsMax: 15, nextStage: 3 }),
  r('pectorals', 'primary', 3, 'Diamond / Close-Grip Push-up', { targetRepsMin: 10, targetRepsMax: 12, nextStage: 4 }),
  r('pectorals', 'primary', 4, 'Decline (Feet-Elevated) Push-up', { targetRepsMin: 10, targetRepsMax: 12, nextStage: 5 }),
  r('pectorals', 'primary', 5, 'Archer Push-up', { targetRepsMin: 6, targetRepsMax: 8, nextStage: 6 }),
  r('pectorals', 'primary', 6, 'Pseudo-Planche Push-up', { targetRepsMin: 8, targetRepsMax: 8, nextStage: 7 }),
  r('pectorals', 'primary', 7, 'One-Arm Push-up progression', { targetRepsMin: 5, targetRepsMax: 5, nextStage: null }),

  // Deltoids
  r('deltoids', 'primary', 1, 'Pike Push-up', { targetRepsMin: 10, targetRepsMax: 12, nextStage: 2 }),
  r('deltoids', 'primary', 2, 'Elevated Pike Push-up', { targetRepsMin: 8, targetRepsMax: 10, nextStage: 3 }),
  r('deltoids', 'primary', 3, 'Wall Handstand Hold', { targetSets: 1, targetHoldSeconds: 45, nextStage: 4 }),
  r('deltoids', 'primary', 4, 'Wall Handstand Push-up (partial ROM)', { targetRepsMin: 6, targetRepsMax: 8, nextStage: 5 }),
  r('deltoids', 'primary', 5, 'Full Wall Handstand Push-up', { targetRepsMin: 5, targetRepsMax: 8, nextStage: 6 }),
  r('deltoids', 'primary', 6, 'Free-Standing HSPU progressions', { targetRepsMin: 3, targetRepsMax: 5, nextStage: 7 }),
  r('deltoids', 'primary', 7, '90°+ HSPU / Planche lean work', { nextStage: null }),

  // Pull: vertical (subLadder 'primary')
  r('pull', 'primary', 1, 'Dead Hang', { targetSets: 1, targetHoldSeconds: 45, nextStage: 2 }),
  r('pull', 'primary', 2, 'Scapular Pulls / Active Hang', { targetRepsMin: 10, targetRepsMax: 12, nextStage: 3 }),
  r('pull', 'primary', 3, 'Negative (Eccentric) Pull-up', { targetRepsMin: 5, targetRepsMax: 6, nextStage: 4 }),
  r('pull', 'primary', 4, 'Band-Assisted / Jumping Pull-up', { targetRepsMin: 1, nextStage: 5 }),
  r('pull', 'primary', 5, 'Strict Pull-up / Chin-up', { targetRepsMin: 8, targetRepsMax: 12, nextStage: 6 }),
  r('pull', 'primary', 6, 'Chest-to-Bar or L-Sit Pull-up', { targetRepsMin: 6, targetRepsMax: 8, nextStage: 7 }),
  r('pull', 'primary', 7, 'Archer / Typewriter → One-Arm progressions', { targetRepsMin: 5, targetRepsMax: 5, nextStage: 8 }),
  r('pull', 'primary', 8, 'Muscle-Up (bar or rings)', { targetRepsMin: 3, targetRepsMax: 5, nextStage: null }),

  // Pull: horizontal / Front Lever
  r('pull', 'horizontal', 1, 'Inverted Row (high angle)', { targetRepsMin: 12, targetRepsMax: 15, nextStage: 2 }),
  r('pull', 'horizontal', 2, 'Inverted Row (horizontal)', { targetRepsMin: 10, targetRepsMax: 12, nextStage: 3 }),
  r('pull', 'horizontal', 3, 'Feet-Elevated or Wide-Grip Row', { targetRepsMin: 8, targetRepsMax: 10, nextStage: 4 }),
  r('pull', 'horizontal', 4, 'Tuck Front Lever Hold', { targetSets: 1, targetHoldSeconds: 15, nextStage: 5 }),
  r('pull', 'horizontal', 5, 'Advanced Tuck Front Lever', { targetSets: 1, targetHoldSeconds: 10, nextStage: 6 }),
  r('pull', 'horizontal', 6, 'One-Leg / Straddle Front Lever', { targetSets: 1, targetHoldSeconds: 8, nextStage: 7 }),
  r('pull', 'horizontal', 7, 'Full Front Lever', { targetSets: 1, targetHoldSeconds: 5, nextStage: null }),

  // Legs
  r('legs', 'primary', 1, 'Bodyweight Squat (full depth)', { targetRepsMin: 20, targetRepsMax: 20, nextStage: 2 }),
  r('legs', 'primary', 2, 'Split Squat / Reverse Lunge', { targetRepsMin: 12, targetRepsMax: 12, nextStage: 3 }),
  r('legs', 'primary', 3, 'Bulgarian Split Squat', { targetRepsMin: 10, targetRepsMax: 10, nextStage: 4 }),
  r('legs', 'primary', 4, 'Assisted Pistol Squat', { targetRepsMin: 6, targetRepsMax: 8, nextStage: 5 }),
  r('legs', 'primary', 5, 'Pistol Squat (full)', { targetRepsMin: 5, targetRepsMax: 5, nextStage: 6 }),
  r('legs', 'primary', 6, 'Shrimp Squat / Weighted Pistol variations', { targetRepsMin: 5, nextStage: null }),

  // Core
  r('core', 'primary', 1, 'Plank', { targetSets: 1, targetHoldSeconds: 60, nextStage: 2 }),
  r('core', 'primary', 2, 'Hollow Body Hold', { targetSets: 1, targetHoldSeconds: 30, nextStage: 3 }),
  r('core', 'primary', 3, 'Tuck L-Sit', { targetSets: 1, targetHoldSeconds: 20, nextStage: 4 }),
  r('core', 'primary', 4, 'L-Sit (parallettes or floor)', { targetSets: 1, targetHoldSeconds: 15, nextStage: 5 }),
  r('core', 'primary', 5, 'Hanging Knee Raise → Leg Raise', { targetRepsMin: 10, targetRepsMax: 12, nextStage: 6 }),
  r('core', 'primary', 6, 'Dragon Flag progressions', { targetRepsMin: 5, targetRepsMax: 8, nextStage: 7 }),
  r('core', 'primary', 7, 'Front Lever / Planche core work', { targetSets: 1, nextStage: null }),
]);

// Derived from EXERCISES so the two can never drift apart.
export const LADDERS = Object.freeze(
  EXERCISES.reduce((acc, { region, subLadder }) => {
    acc[region] ??= [];
    if (!acc[region].includes(subLadder)) acc[region].push(subLadder);
    return acc;
  }, {})
);

export const exerciseId = (region, subLadder, stage) => `${region}_${subLadder}_stage${stage}`;

// Own-property check: `?region=constructor` / `__proto__` must not reach Object.prototype members.
export const isValidLadder = (region, subLadder) =>
  typeof region === 'string' &&
  typeof subLadder === 'string' &&
  Object.hasOwn(LADDERS, region) &&
  LADDERS[region].includes(subLadder);

// Full Exercise row for seeding. Media starts empty; the upload route fills it from Cloudinary.
// Anything on `ex` wins over the defaults.
export function buildExerciseDoc(ex) {
  const id = exerciseId(ex.region, ex.subLadder, ex.stage);
  const isHold = ex.targetHoldSeconds != null;
  return {
    id,
    targetRepsMin: null,
    targetRepsMax: null,
    targetHoldSeconds: null,
    mediaType: 'images',
    videoPublicId: null,
    imagePublicIds: [],
    defaultRestSeconds: isHold ? 30 : 60,
    ...ex,
  };
}