import { randomInt } from "node:crypto";
import { Role } from "@prisma/client";
import prisma from "../config/dbConnect.js";
import { HttpError } from "../utils/httpError.js";
import { defaultProgressionRows } from "../utils/progression.js";

// Spread into a Prisma args object: `prisma.user.findMany({ ...publicUserSelect })`.
export const publicUserSelect = {
  select: {
    id: true,
    username: true,
    email: true,
    role: true,
    accountStatus: true,
    avatarMaterial: true,
    heightCm: true,
    streakCount: true,
    lastWorkoutAt: true,
    lastWorkoutLocalDate: true,
    lastLogin: true,
    createdAt: true,
    updatedAt: true,
  },
};

//TRIMING THE EMAIL TO LOWERCASE
const normalizeEmail = (email) => email.trim().toLowerCase();

// Full row (includes tokenVersion) — for auth code only, never send it to a client as-is.
export const findUserById = (id) => prisma.user.findUnique({ where: { id } });

export const findUserByEmail = (email) =>
  prisma.user.findUnique({ where: { email: normalizeEmail(email) } });

export const getUserById = (id) =>
  prisma.user.findUnique({ where: { id }, ...publicUserSelect });

export const getAllUsers = ({ limit = 100 } = {}) =>
  prisma.user.findMany({ ...publicUserSelect, orderBy: { createdAt: "desc" }, take: limit });

// Creates the user AND their starting ladders in one statement (nested create = one transaction).
export function createUser({ email, googleId, passwordHash, username, role = Role.user }) {
  return prisma.user.create({
    data: {
      email: normalizeEmail(email),
      googleId,
      passwordHash,
      username,
      role,
      lastLogin: new Date(),
      progressions: { create: defaultProgressionRows() },
    },
  });
}
export const bumpTokenVersion = (userId) =>
  prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });

const usernameBase = (email) =>
  email.split("@")[0].toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20) || "user";

// Google sign-in / sign-up.
//  1. Match on Google's stable `sub` first, then on email (this is how a pre-seeded admin row gets linked).
//  2. A row already linked to a *different* Google account is refused.
//  3. Deactivated accounts never get tokens.
//  4. Unknown users are created with a generated unique username.
// Caller must only pass an email Google reports as verified.
export async function signInWithGoogle({ googleId, email }) {
  const normalized = normalizeEmail(email);
  const base = usernameBase(normalized);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing =
      (await prisma.user.findUnique({ where: { googleId } })) ||
      (await prisma.user.findUnique({ where: { email: normalized } }));

    if (existing) {
      if (existing.googleId && existing.googleId !== googleId) {
        throw new HttpError(401, "This email is linked to a different Google account");
      }
      if (existing.accountStatus === "deactivated") {
        throw new HttpError(403, "Account deactivated");
      }
      return prisma.user.update({
        where: { id: existing.id },
        data: { googleId, lastLogin: new Date() },
      });
    }

    try {
      const username = attempt === 0 ? base : `${base}${randomInt(1000, 10000)}`;
      return await createUser({ email: normalized, googleId, username });
    } catch (err) {
      // Unique clash: a parallel sign-in created the row, or the username is taken. Loop re-checks.
      if (err.code !== "P2002") throw err;
    }
  }
  throw new HttpError(500, "Could not create account, please try again");
}

// Login by email OR username (both are stored lowercase). Full row, for auth code only.
export const findUserByIdentifier = (identifier) => {
  const value = normalizeEmail(identifier);
  return prisma.user.findFirst({
    where: { OR: [{ email: value }, { username: value }] },
  });
};

// Returns the full row (with tokenVersion), same as signInWithGoogle, so generateTokens works.
export const recordLogin = (id) =>
  prisma.user.update({ where: { id }, data: { lastLogin: new Date() } });