import { Router } from "express";
import rateLimit from "express-rate-limit";
import authenticate from "../middleware/authMiddleware.js";
import {
  login,
  register,
  logout,
  logoutAll,
  refreshToken,
  googleAuth,
} from "../controllers/authControllers.js";

const router = Router();

// Brute-force / abuse guard for the endpoints that mint tokens.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many attempts, please try again later" },
});

// Stricter limit for password guessing. Only failed attempts count.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many login attempts, please try again later" },
});

// POST /api/v1/register — email + username + password
router.post("/register", authLimiter, register);

// POST /api/v1/login — email or username + password
router.post("/login", loginLimiter, login);

// POST /api/v1/google — exchange a Google access token for our cookies + access token
router.post("/google", authLimiter, googleAuth);

// POST /api/v1/refresh-token — mint a new access token using the httpOnly refresh cookie
router.post("/refresh-token", authLimiter, refreshToken);

// POST /api/v1/logout — clear this browser's cookies
router.post("/logout", logout);

// POST /api/v1/logout-all — clear cookies AND revoke all refresh tokens (needs a valid session)
router.post("/logout-all", authenticate, logoutAll);

export default router;