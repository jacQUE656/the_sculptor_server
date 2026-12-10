import { prisma, lockUser } from '../config/dbConnect.js';
import asyncHandler from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import { assert, assertNumberInRange, assertLocalDate, isNum } from '../utils/validate.js';
import { nextStreak } from '../utils/streak.js';
import { rowToEntry, entryToData, applySession } from '../utils/progression.js';
import { exerciseId, isValidLadder } from '../data/exercises.js';
import { PLAN_LENGTH_DAYS, planDayNumber, scheduleForDay, restDayChecker } from '../utils/plan.js';

const MAX_SETS = 20;
const MAX_REPS = 500;
const MAX_HOLD_SECONDS = 600;

function validateSets(sets) {
  assert(Array.isArray(sets) && sets.length >= 1 && sets.length <= MAX_SETS, `sets must be an array of 1–${MAX_SETS} items`);
  return sets.map((s, i) => {
    assert(s && typeof s === 'object', `sets[${i}] must be an object`);
    const out = {};
    if (s.reps !== undefined) { assertNumberInRange(s.reps, 0, MAX_REPS, `sets[${i}].reps`); out.reps = Math.floor(s.reps); }
    if (s.holdSeconds !== undefined) { assertNumberInRange(s.holdSeconds, 0, MAX_HOLD_SECONDS, `sets[${i}].holdSeconds`); out.holdSeconds = s.holdSeconds; }
    assert(isNum(out.reps) || isNum(out.holdSeconds), `sets[${i}] needs reps or holdSeconds`);
    return out;
  });
}

// POST /workouts/complete
// { region, subLadder?, sets:[{reps|holdSeconds}], durationSeconds, warmupStatus, localDate }
// One transaction (user row locked): logs the session, updates streak, applies ladder progression,
// credits the active plan day.
const completeSession = asyncHandler(async (req, res) => {
  const { region, subLadder = 'primary', durationSeconds, warmupStatus = 'skipped', localDate } = req.body;
  assert(isValidLadder(region, subLadder), 'Invalid region/subLadder combination');
  assert(['completed', 'skipped'].includes(warmupStatus), 'warmupStatus must be "completed" or "skipped"');
  assertNumberInRange(durationSeconds, 0, 6 * 3600, 'durationSeconds');
  assertLocalDate(localDate);
  const sets = validateSets(req.body.sets);
  const duration = Math.round(durationSeconds); // column is Int

  const result = await prisma.$transaction(async (tx) => {
    await lockUser(tx, req.uid);
    const user = await tx.user.findUnique({ where: { id: req.uid } });
    if (!user) throw new HttpError(404, 'User not found');

    const progression = await tx.progression.findUnique({
      where: { userId_region_subLadder: { userId: req.uid, region, subLadder } },
    });
    if (!progression) throw new HttpError(409, `No progression for ${region}/${subLadder}`);

    const exercise = await tx.exercise.findUnique({
      where: { id: exerciseId(region, subLadder, progression.currentStage) },
    });
    if (!exercise) throw new HttpError(409, 'Exercise data missing — run the seed script');

    const nextExercise = exercise.nextStage != null
      ? await tx.exercise.findUnique({ where: { id: exerciseId(region, subLadder, exercise.nextStage) } })
      : null;

    const plan = await tx.commitmentPlan.findFirst({
      where: { userId: req.uid, status: 'active' }, orderBy: { createdAt: 'desc' },
    });

    const progress = applySession(rowToEntry(progression), exercise, nextExercise, sets);
    const streakCount = nextStreak(user, localDate, restDayChecker(plan));

    // Never move "last workout date" backwards (clock skew / a late-arriving older date).
    const isLater = !user.lastWorkoutLocalDate || localDate > user.lastWorkoutLocalDate;

    await tx.progression.update({ where: { id: progression.id }, data: entryToData(progress.entry) });
    await tx.user.update({
      where: { id: req.uid },
      data: {
        streakCount,
        lastWorkoutAt: new Date(),
        ...(isLater ? { lastWorkoutLocalDate: localDate } : {}),
      },
    });
    const session = await tx.workoutSession.create({
      data: {
        userId: req.uid, localDate, region, subLadder,
        stage: progression.currentStage, exerciseName: exercise.name,
        sets, totalVolumeReps: progress.volume, durationSeconds: duration, warmupStatus, targetMet: progress.targetMet,
      },
    });

    let planCredited = false;
    if (plan) {
      const day = planDayNumber(plan.startLocalDate, localDate);
      if (day > PLAN_LENGTH_DAYS) {
        await tx.commitmentPlan.update({ where: { id: plan.id }, data: { status: 'completed' } });
      } else if (day >= 1) {
        const sched = scheduleForDay(plan.planType, day);
        if (sched.type === 'train' && sched.region === region && !plan.daysCompleted.includes(day)) {
          await tx.commitmentPlan.update({ where: { id: plan.id }, data: { daysCompleted: { push: day } } });
          planCredited = true;
        }
      }
    }

    return {
      sessionId: session.id,
      streakCount,
      targetMet: progress.targetMet,
      consecutiveMet: progress.entry.consecutiveMet,
      advanced: progress.advanced,
      planCredited,
    };
  });

  return res.status(201).json(result);
});

// GET /workouts?limit=30 — newest first
const listSessions = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 100);
  const sessions = await prisma.workoutSession.findMany({
    where: { userId: req.uid }, orderBy: { createdAt: 'desc' }, take: limit,
  });
  return res.status(200).json({ sessions });
});

export default { completeSession, listSessions };