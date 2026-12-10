import jwt from "jsonwebtoken";
import prisma from "../config/dbConnect.js";

const AUTH_SELECT = {
  id: true,
  email: true,
  role: true,
  accountStatus: true,
  heightCm: true,
};

export function getToken(req) {
  const authHeader = req.headers.authorization;
  const headerToken = authHeader?.startsWith("Bearer ") ? authHeader.split(" ")[1] : null;
  return req.cookies?.accessToken || headerToken || null;
}

// Verifies the token and loads the user. Returns { user } or { status, error } — never throws on auth failure
// (DB errors do throw, so callers can forward them to the error handler).
export async function resolveUser(req) {
  const token = getToken(req);
  if (!token) return { status: 401, error: "Not authenticated" };

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    return { status: 401, error: "Invalid or expired token" };
  }
  if (typeof decoded.userId !== "string") return { status: 401, error: "Invalid or expired token" };

  const user = await prisma.user.findUnique({ where: { id: decoded.userId }, select: AUTH_SELECT });
  if (!user) return { status: 401, error: "User not found" };
  if (user.accountStatus === "deactivated") return { status: 403, error: "Account deactivated" };
  return { user };
}

// Role comes from the DB, not the token, so role changes apply immediately.
export function attachUser(req, user) {
  req.uid = user.id;
  req.user = {
    id: user.id,
    userId: user.id,
    userEmail: user.email,
    userRole: user.role,
    accountStatus: user.accountStatus,
    heightCm: user.heightCm,
  };
}

async function authenticate(req, res, next) {
  try {
    const result = await resolveUser(req);
    if (result.error) return res.status(result.status).json({ error: result.error });
    attachUser(req, result.user);
    return next();
  } catch (err) {
    return next(err);
  }
}

export default authenticate;