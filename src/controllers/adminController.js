import prisma from "../config/dbConnect.js";
import asyncHandler from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import { assert, assertIntInRange, isNum, pick } from '../utils/validate.js';
import { buildExerciseDoc, isValidLadder } from '../data/exercises.js';
import { defaultProgressionRows } from '../utils/progression.js';
import { presentUser, presentUserSummary } from '../utils/present.js';

// Every admin write is recorded: who, what, on what, when. Returned as an un-awaited Prisma promise
// so it can sit in the SAME $transaction as the write — no write without its audit row.
const auditOp = (actorId, action, target, details) =>
  prisma.adminAction.create({ data: { actorId, action, target, ...(details ? { details } : {}) } });

// region/subLadder/stage are baked into the id, so they can't be edited — only set on create.
// Media files are uploaded via POST /admin/exercises/:id/media; the public-id fields are here
// only for manual corrections.
const EDITABLE = [
  'name', 'mediaType', 'videoPublicId', 'imagePublicIds', 'targetSets', 'targetRepsMin', 'targetRepsMax',
  'targetHoldSeconds', 'defaultRestSeconds', 'nextStage',
];

const nullableInt = (v, min, max, name) => { if (v !== null) assertIntInRange(v, min, max, name); };
const idString = (s) => typeof s === 'string' && s.length > 0 && s.length <= 200;

// These columns are Int in the schema — validate here so the client gets a clear 400, not "Invalid field value".
function validateExerciseFields(f, stage) {
  if (f.name !== undefined) assert(typeof f.name === 'string' && f.name.trim() && f.name.length <= 100, 'name must be a non-empty string (max 100 chars)');
  if (f.mediaType !== undefined) assert(['video', 'images'].includes(f.mediaType), 'mediaType must be "video" or "images"');
  if (f.videoPublicId !== undefined && f.videoPublicId !== null) assert(idString(f.videoPublicId), 'videoPublicId must be a string or null');
  if (f.imagePublicIds !== undefined) assert(Array.isArray(f.imagePublicIds) && f.imagePublicIds.length <= 12 && f.imagePublicIds.every(idString), 'imagePublicIds must be an array of up to 12 strings');
  if (f.targetSets !== undefined) assertIntInRange(f.targetSets, 1, 20, 'targetSets');
  if (f.targetRepsMin !== undefined) nullableInt(f.targetRepsMin, 1, 500, 'targetRepsMin');
  if (f.targetRepsMax !== undefined) nullableInt(f.targetRepsMax, 1, 500, 'targetRepsMax');
  if (f.targetHoldSeconds !== undefined) nullableInt(f.targetHoldSeconds, 1, 600, 'targetHoldSeconds');
  if (f.defaultRestSeconds !== undefined) assertIntInRange(f.defaultRestSeconds, 0, 600, 'defaultRestSeconds');
  if (f.nextStage !== undefined) {
    nullableInt(f.nextStage, 1, 99, 'nextStage');
    if (f.nextStage !== null) assert(f.nextStage > stage, 'nextStage must be later than this stage');
  }
}

const assertRepRange = ({ targetRepsMin: min, targetRepsMax: max }) => {
  if (isNum(min) && isNum(max)) assert(min <= max, 'targetRepsMin cannot exceed targetRepsMax');
};

// ---------- content ----------
const listExercises = asyncHandler(async (req, res) => {
  const exercises = await prisma.exercise.findMany({
    orderBy: [{ region: 'asc' }, { subLadder: 'asc' }, { stage: 'asc' }], // numeric stage order (stage10 after stage9)
  });
  res.status(200).json({ exercises });
});

const createExercise = asyncHandler(async (req, res) => {
  const { region, subLadder = 'primary', stage } = req.body;
  assert(isValidLadder(region, subLadder), 'Invalid region/subLadder combination');
  assert(Number.isInteger(stage) && stage >= 1 && stage <= 99, 'stage must be a positive integer');

  const fields = pick(req.body, EDITABLE);
  assert(typeof fields.name === 'string' && fields.name.trim(), 'name is required');
  validateExerciseFields(fields, stage);
  assertRepRange(fields);
  fields.name = fields.name.trim();

  // buildExerciseDoc supplies the same defaults as the seed script (rest time, empty media, ...).
  // nextStage is not required to exist yet, so a ladder can be built in any order.
  const doc = buildExerciseDoc({ region, subLadder, stage, ...fields });
  try {
    await prisma.$transaction([
      prisma.exercise.create({ data: doc }),
      auditOp(req.uid, 'exercise.create', doc.id),
    ]);
  } catch (err) {
    if (err.code === 'P2002') throw new HttpError(409, `Exercise ${doc.id} already exists`);
    throw err;
  }
  res.status(201).json({ exerciseId: doc.id });
});

// Mounted behind authorizeExerciseAccess("update"), which loads the exercise into req.exercise (404 if missing).
const updateExercise = asyncHandler(async (req, res) => {
  const ex = req.exercise;
  const updates = pick(req.body, EDITABLE);
  assert(Object.keys(updates).length > 0, `Nothing to update. Editable fields: ${EDITABLE.join(', ')}`);
  validateExerciseFields(updates, ex.stage);
  assertRepRange({ ...ex, ...updates });
  if (updates.name !== undefined) updates.name = updates.name.trim();

  if (updates.nextStage != null) {
    const target = await prisma.exercise.findUnique({
      where: { region_subLadder_stage: { region: ex.region, subLadder: ex.subLadder, stage: updates.nextStage } },
    });
    if (!target) throw new HttpError(400, `Stage ${updates.nextStage} doesn't exist in ${ex.region}/${ex.subLadder}`);
  }

  await prisma.$transaction([
    prisma.exercise.update({ where: { id: ex.id }, data: updates }),
    auditOp(req.uid, 'exercise.update', ex.id, { fields: Object.keys(updates) }),
  ]);
  res.status(200).json({ success: true });
});

// Refuses to delete a stage that users are currently on — it would break their workout screen.
const deleteExercise = asyncHandler(async (req, res) => {
  const ex = req.exercise;
  const inUse = await prisma.progression.count({
    where: { region: ex.region, subLadder: ex.subLadder, currentStage: ex.stage },
  });
  if (inUse > 0) {
    throw new HttpError(409, `${inUse} user(s) are currently on this stage. Move or reset them before deleting it.`);
  }
  await prisma.$transaction([
    prisma.exercise.delete({ where: { id: ex.id } }),
    auditOp(req.uid, 'exercise.delete', ex.id),
  ]);
  res.status(200).json({ success: true });
});

// ---------- users ----------
// GET /admin/users?limit=50&cursor=<lastUserId>&search=<part of email / username, or an exact id>
const listUsers = asyncHandler(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
  const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : '';
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);

  const rows = await prisma.user.findMany({
    where: search
      ? {
        OR: [
          { email: { contains: search, mode: 'insensitive' } },
          { username: { contains: search, mode: 'insensitive' } },
          { id: search },
        ],
      }
      : {},
    orderBy: { id: 'asc' },
    take: limit + 1, // one extra row tells us whether another page exists
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const users = hasMore ? rows.slice(0, limit) : rows;
  res.status(200).json({
    users: users.map(presentUserSummary),
    nextCursor: hasMore ? users[users.length - 1].id : null,
  });
});

const getUserDetail = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.userId },
    include: { progressions: true, measurements: { orderBy: { createdAt: 'desc' }, take: 1 } },
  });
  if (!user) throw new HttpError(404, 'User not found');
  res.status(200).json(presentUser(user));
});

// PATCH /admin/users/:userId/status { accountStatus }
// Deactivating also bumps tokenVersion, which revokes the user's refresh tokens immediately
// (authenticate already blocks deactivated users on every request).
const setUserStatus = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { accountStatus } = req.body;
  assert(['active', 'deactivated'].includes(accountStatus), 'accountStatus must be "active" or "deactivated"');
  if (userId === req.uid) throw new HttpError(400, 'You cannot change your own account status');

  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId }, // P2025 -> 404
      data: { accountStatus, ...(accountStatus === 'deactivated' ? { tokenVersion: { increment: 1 } } : {}) },
    }),
    auditOp(req.uid, `user.${accountStatus}`, userId),
  ]);
  res.status(200).json({ success: true });
});

// POST /admin/users/:userId/reset-progress — ladder stages back to 1 and streak to 0
const resetUserProgress = asyncHandler(async (req, res) => {
  const userId = req.params.userId;
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId }, // P2025 -> 404
      data: { streakCount: 0, lastWorkoutAt: null, lastWorkoutLocalDate: null },
    }),
    prisma.progression.deleteMany({ where: { userId } }),
    prisma.progression.createMany({ data: defaultProgressionRows().map((r) => ({ userId, ...r })) }),
    auditOp(req.uid, 'user.reset-progress', userId),
  ]);
  res.status(200).json({ success: true });
});

// DELETE /admin/users/:userId — permanently removes the user and their data
// (measurements, progressions, sessions and plans cascade via the schema).
const deleteUser = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  if (userId === req.uid) throw new HttpError(400, 'You cannot delete your own account');

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, username: true, role: true },
  });
  if (!user) throw new HttpError(404, 'User not found');
  if (user.role === 'admin') throw new HttpError(403, 'Admin accounts cannot be deleted here');

  await prisma.$transaction([
    prisma.user.delete({ where: { id: userId } }),
    // The user row is gone afterwards, so keep who it was in the audit details.
    auditOp(req.uid, 'user.delete', userId, { email: user.email, username: user.username }),
  ]);
  res.status(200).json({ success: true });
});

export default {
  listExercises, createExercise, updateExercise, deleteExercise,
  listUsers, getUserDetail, setUserStatus, resetUserProgress, deleteUser
};