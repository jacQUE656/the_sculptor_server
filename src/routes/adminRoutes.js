import { Router } from "express";
import authorizeExerciseAccess, {
  authorizeExerciseManage,
  authorizeUserList,
  authorizeUserReadAny,
  authorizeUserManage,
} from "../middleware/authorizeAccess.js";
import { exerciseMediaUpload } from "../config/upload.js";
import adminController from "../controllers/adminController.js";
import { uploadExerciseMedia } from "../controllers/exerciseMediaController.js";

// Permission is checked server-side on every request; :id routes also load the exercise into req.exercise.
const router = Router();

// ---------- exercises ----------
router.get("/exercises", authorizeExerciseManage, adminController.listExercises);
router.post("/exercises", authorizeExerciseManage, adminController.createExercise);
router.patch("/exercises/:id", authorizeExerciseAccess("update"), adminController.updateExercise);
router.delete("/exercises/:id", authorizeExerciseAccess("delete"), adminController.deleteExercise);
// Order matters: authorise first, then let multer buffer the files.
router.post("/exercises/:id/media", authorizeExerciseAccess("update"), exerciseMediaUpload, uploadExerciseMedia);

// ---------- users ----------
router.get("/users", authorizeUserList, adminController.listUsers);
router.get("/users/:userId", authorizeUserReadAny, adminController.getUserDetail);
router.patch("/users/:userId/status", authorizeUserManage, adminController.setUserStatus);
router.post("/users/:userId/reset-progress", authorizeUserManage, adminController.resetUserProgress);
router.delete("/users/:userId", authorizeUserManage, adminController.deleteUser);

export default router;