import { Router } from "express";
import userController from "../controllers/userController.js";

const router = Router();

router.post("/init", userController.initUser);
router.get("/me", userController.getMe);
router.patch("/me/material", userController.setMaterial);
router.delete("/me", userController.deleteMe);

export default router;