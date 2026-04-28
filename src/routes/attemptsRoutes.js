import express from "express";
import {
  getAllAttempts,
  getAttemptById,
  submitAttempt,
  getMyAttempts,
  deleteAttempt,
  getAttemptReview,
} from "../controllers/attemptsController.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Student routes
router.post("/submit", authorize("student"), submitAttempt);
router.get("/my-attempts", authorize("student"), getMyAttempts);

// Routes accessible by all authenticated users
router.get("/:id/review", getAttemptReview);

// Routes accessible by admin and teacher
router.get("/", authorize("admin", "teacher"), getAllAttempts);
router.get("/:id", authorize("admin", "teacher"), getAttemptById);
router.delete("/:id", authorize("admin"), deleteAttempt);

export default router;
