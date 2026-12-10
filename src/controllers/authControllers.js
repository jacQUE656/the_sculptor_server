import bcrypt from "bcryptjs";
import prisma from "../config/dbConnect.js";
import asyncHandler from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { verifyGoogleAccessToken } from "../utils/google.js";
import { defaultProgressionRows } from "../utils/progression.js";
import {
  signInWithGoogle,
  findUserById,
  findUserByIdentifier,
  recordLogin,
  bumpTokenVersion,
} from "../db_services/userService.js";
import {
  generateTokens,
  generateAccessToken,
  verifyRefreshToken,
  setAccessCookie,
  clearAuthCookies,
} from "../utils/tokenUtils.js";

const MAX_PASSWORD_LENGTH = 128;

// Compared against when the user doesn't exist, so response time doesn't reveal valid accounts
const DUMMY_HASH = bcrypt.hashSync("dummy-password", 12);

const toPublicUser = (user) => ({
  id: user.id,
  email: user.email,
  username: user.username,
  role: user.role,
  lastLogin: user.lastLogin,
});

// POST /register { email, username, password }
export const register = asyncHandler(async (req, res) => {
  const { email, username, password } = req.body ?? {};

  if (typeof email !== "string" || typeof username !== "string" || typeof password !== "string") {
    throw new HttpError(400, "Email, username and password are required");
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanUsername = username.trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new HttpError(400, "Enter a valid email address");
  }
  if (!/^[a-z0-9_]{3,30}$/.test(cleanUsername)) {
    throw new HttpError(400, "Username must be 3-30 characters: letters, numbers, underscore");
  }
  if (password.length < 8 || password.length > MAX_PASSWORD_LENGTH) {
    throw new HttpError(400, `Password must be 8-${MAX_PASSWORD_LENGTH} characters`);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  let user;
  try {
    user = await prisma.user.create({
      data: {
        email: cleanEmail,
        username: cleanUsername,
        passwordHash,
        progressions: { createMany: { data: defaultProgressionRows() } },
      },
    });
  } catch (err) {
    if (err.code === "P2002") throw new HttpError(409, "Email or username already in use");
    throw err;
  }

  const updated = await recordLogin(user.id);
  const { accessToken } = generateTokens(updated, res);

  return res.status(201).json({
    status: "success",
    data: { user: toPublicUser(updated), accessToken },
  });
});

// POST /login { identifier, password } — identifier is email or username
export const login = asyncHandler(async (req, res) => {
  const { identifier, password } = req.body ?? {};

  if (
    typeof identifier !== "string" || !identifier.trim() ||
    typeof password !== "string" || !password
  ) {
    throw new HttpError(400, "Email/username and password are required");
  }

  if (password.length > MAX_PASSWORD_LENGTH) {
    throw new HttpError(400, "Password is too long");
  }

  const user = await findUserByIdentifier(identifier);

  // Google-only accounts have no passwordHash, so they fall through to the same generic failure
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.passwordHash || !valid) {
    throw new HttpError(401, "Invalid credentials");
  }

  if (user.accountStatus === "deactivated") {
    throw new HttpError(403, "Account is deactivated");
  }

  const updated = await recordLogin(user.id);
  const { accessToken } = generateTokens(updated, res);

  return res.status(200).json({
    status: "success",
    data: { user: toPublicUser(updated), accessToken },
  });
});

// POST /refresh-token — mint a new access token from the httpOnly refresh cookie
export const refreshToken = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken;
  if (!token) throw new HttpError(401, "Refresh token missing");

  const reject = () => {
    clearAuthCookies(res);
    throw new HttpError(403, "Invalid or expired refresh token");
  };

  let decoded;
  try {
    decoded = verifyRefreshToken(token);
  } catch {
    reject();
  }

  const user = await findUserById(decoded.userId);
  // Gone, deactivated, or revoked (tokenVersion bumped by deactivation / "log out everywhere").
  if (!user || user.accountStatus === "deactivated" || (user.tokenVersion ?? 0) !== (decoded.tv ?? 0)) {
    reject();
  }

  const accessToken = generateAccessToken(user.id, user.email, user.role);
  setAccessCookie(res, accessToken);
  return res.status(200).json({ status: "success", data: { accessToken } });
});

// POST /google { accessToken } — Google sign-in / sign-up
export const googleAuth = asyncHandler(async (req, res) => {
  const googleAccessToken = req.body?.accessToken;
  if (typeof googleAccessToken !== "string" || !googleAccessToken) {
    throw new HttpError(400, "Google accessToken is required");
  }

  const profile = await verifyGoogleAccessToken(googleAccessToken); // checks audience + verified email
  const user = await signInWithGoogle({ googleId: profile.sub, email: profile.email });

  if (user.accountStatus === "deactivated") {
    throw new HttpError(403, "Account is deactivated");
  }

  const { accessToken } = generateTokens(user, res);

  return res.status(200).json({
    status: "success",
    data: { user: toPublicUser(user), accessToken },
  });
});

// POST /logout — clears this browser's cookies
export const logout = (req, res) => {
  clearAuthCookies(res);
  return res.status(200).json({ status: "success", message: "Logged out successfully" });
};

// POST /logout-all (authenticated) — also revokes every refresh token this user has, on every device
export const logoutAll = asyncHandler(async (req, res) => {
  await bumpTokenVersion(req.uid);
  clearAuthCookies(res);
  return res.status(200).json({ status: "success", message: "Logged out everywhere" });
});