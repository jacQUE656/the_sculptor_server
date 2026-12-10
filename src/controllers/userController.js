import { AvatarMaterial } from '@prisma/client';
import bcrypt from 'bcryptjs';
import prisma from '../config/dbConnect.js';
import asyncHandler from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import { assert, assertNumberInRange, assertLocalDate } from '../utils/validate.js';
import { BOUNDS } from '../utils/morphMath.js';
import { defaultProgressionRows } from '../utils/progression.js';
import { effectiveStreak } from '../utils/streak.js';
import { restDayChecker } from '../utils/plan.js';
import { presentUser } from '../utils/present.js';
import { clearAuthCookies } from '../utils/tokenUtils.js';

// Derived from the Prisma enum so the API and the database can't drift apart.
const MATERIALS = Object.values(AvatarMaterial);

// POST /users/init  { heightCm, avatarMaterial? } — once, at the end of onboarding. Idempotent.
// The user row and the starting ladders already exist (created at Google sign-in), so this only
// records the onboarding answers. A repeat call after onboarding changes nothing.
const initUser = asyncHandler(async (req, res) => {
  const { heightCm, avatarMaterial = 'antique_bronze' } = req.body;
  assertNumberInRange(heightCm, ...BOUNDS.heightCm, 'heightCm');
  assert(MATERIALS.includes(avatarMaterial), `avatarMaterial must be one of: ${MATERIALS.join(', ')}`);

  if (req.user.heightCm != null) return res.status(200).json({ created: false });

  await prisma.$transaction([
    prisma.user.update({ where: { id: req.uid }, data: { avatarMaterial, heightCm } }),
    // Safety net for accounts created before ladders were made at sign-up.
    prisma.progression.createMany({
      data: defaultProgressionRows().map((r) => ({ userId: req.uid, ...r })),
      skipDuplicates: true,
    }),
  ]);
  return res.status(201).json({ created: true });
});

// GET /users/me?localDate=YYYY-MM-DD
const getMe = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.uid },
    include: { progressions: true, measurements: { orderBy: { createdAt: 'desc' }, take: 1 } },
  });
  const out = presentUser(user);
  if (req.query.localDate) {
    const localDate = assertLocalDate(req.query.localDate);
    const plan = await prisma.commitmentPlan.findFirst({ where: { userId: req.uid, status: 'active' } });
    out.effectiveStreak = effectiveStreak(user, localDate, restDayChecker(plan));
  }
  return res.status(200).json(out);
});

// PATCH /users/me/material { avatarMaterial }
const setMaterial = asyncHandler(async (req, res) => {
  const { avatarMaterial } = req.body;
  assert(MATERIALS.includes(avatarMaterial), `avatarMaterial must be one of: ${MATERIALS.join(', ')}`);
  await prisma.user.update({ where: { id: req.uid }, data: { avatarMaterial } });
  return res.status(200).json({ success: true });
});

// DELETE /users/me { confirm: "DELETE", password? } — permanently deletes your own account.
// Measurements, progressions, sessions and plans are removed with it (cascade in the schema).
// Accounts with a password must send it; Google-only accounts just send the confirmation.
const deleteMe = asyncHandler(async (req, res) => {
  const { confirm, password } = req.body ?? {};
  if (confirm !== 'DELETE') throw new HttpError(400, 'Send { "confirm": "DELETE" } to delete your account');

  const user = await prisma.user.findUnique({
    where: { id: req.uid },
    select: { id: true, role: true, passwordHash: true },
  });
  if (!user) throw new HttpError(404, 'User not found');
  if (user.role === 'admin') throw new HttpError(403, 'Admin accounts cannot be deleted here');

  if (user.passwordHash) {
    if (typeof password !== 'string' || !password) throw new HttpError(400, 'Password is required');
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw new HttpError(401, 'Incorrect password');
  }

  await prisma.user.delete({ where: { id: req.uid } });
  clearAuthCookies(res);
  return res.status(200).json({ success: true });
});

export default { initUser, getMe, setMaterial, deleteMe, MATERIALS };