import { Router } from "express";
import authRoutes from "./authRoutes.js";
import userRoutes from "./userRoutes.js";
import trainingRoutes from "./trainingRoutes.js";
import adminRoutes from "./adminRoutes.js";
import authenticate from "../middleware/authMiddleware.js";
import optionalAuthenticate from "../middleware/optionalAuthenticate.js";
import exerciseController from "../controllers/exerciseController.js";

const router = Router();

// ---------- public / optionally-authenticated ----------
router.use(authRoutes); // /register, /login, /google, /refresh-token, /logout, /logout-all

// Works for anonymous callers too (currentStage is null for them).
router.get("/exercises/ladder", optionalAuthenticate, exerciseController.getLadder);

// ---------- everything below needs a valid, active account ----------
router.use(authenticate);

router.use("/users", userRoutes);
router.use(trainingRoutes);
router.use("/admin", adminRoutes);

export default router;