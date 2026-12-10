import { Router } from "express";
import measurementController from "../controllers/measurementController.js";
import exerciseController from "../controllers/exerciseController.js";
import workoutController from "../controllers/workoutController.js";
import commitmentController from "../controllers/commitmentController.js";

const router = Router();

// measurements
router.post("/measurements", measurementController.logMeasurements);
router.get("/measurements", measurementController.listMeasurements);

// exercises & workouts
router.get("/exercises/current", exerciseController.getCurrentExercise);
router.post("/workouts/complete", workoutController.completeSession);
router.get("/workouts", workoutController.listSessions);

// focus & commitment plans
router.get("/focus/today", commitmentController.getTodaysFocus);
router.post("/commitment-plans", commitmentController.startPlan);
router.get("/commitment-plans/active", commitmentController.getActivePlan);
router.patch("/commitment-plans/:planId/notifications", commitmentController.updateNotificationPrefs);
router.post("/commitment-plans/:planId/abandon", commitmentController.abandonPlan);

export default router;