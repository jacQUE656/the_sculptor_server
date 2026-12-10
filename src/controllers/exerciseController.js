import prisma from '../config/dbConnect.js';
import asyncHandler from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import { assert } from '../utils/validate.js';
import { exerciseId, isValidLadder } from '../data/exercises.js';
import { rowToEntry } from '../utils/progression.js';

function readLadder(query) {
  const { region, subLadder = 'primary' } = query;
  assert(isValidLadder(region, subLadder), 'Invalid region/subLadder combination');
  return { region, subLadder };
}

const findProgress = (userId, region, subLadder) =>
  prisma.progression.findUnique({ where: { userId_region_subLadder: { userId, region, subLadder } } });

// GET /exercises/current?region=pectorals&subLadder=primary
// Looks up the caller's current stage server-side, so the client never tracks or asserts its own stage.
const getCurrentExercise = asyncHandler(async (req, res) => {
  const { region, subLadder } = readLadder(req.query);

  const progress = await findProgress(req.uid, region, subLadder);
  if (!progress) throw new HttpError(404, `No progression for ${region}/${subLadder}`);

  const exercise = await prisma.exercise.findUnique({
    where: { id: exerciseId(region, subLadder, progress.currentStage) },
  });
  if (!exercise) throw new HttpError(404, 'Exercise not found — has the seed script been run?');

  return res.status(200).json({ exercise, progress: rowToEntry(progress) });
});

// GET /exercises/ladder?region=pull&subLadder=horizontal — every stage, for Screen 2's ladder drawer.
// Mounted with optionalAuthenticate: anonymous callers get currentStage: null.
const getLadder = asyncHandler(async (req, res) => {
  const { region, subLadder } = readLadder(req.query);
  const stages = await prisma.exercise.findMany({ where: { region, subLadder }, orderBy: { stage: 'asc' } });
  const progress = req.uid ? await findProgress(req.uid, region, subLadder) : null;
  return res.status(200).json({ stages, currentStage: progress ? progress.currentStage : null });
});

export default { getCurrentExercise, getLadder };