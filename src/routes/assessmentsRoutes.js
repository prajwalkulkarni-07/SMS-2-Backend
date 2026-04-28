import express from "express";
import {
  getAllAssessments,
  getAssessmentById,
  createAssessment,
  updateAssessment,
  deleteAssessment,
  getAssessmentResults,
  getStudentAssessments,
} from "../controllers/assessmentsController.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Student route
router.get("/my-assessments", authorize("student"), getStudentAssessments);

// Routes accessible by admin and teacher
router.get("/", authorize("admin", "teacher"), getAllAssessments);
router.get("/:id", getAssessmentById);
router.get("/:id/results", authorize("admin", "teacher"), getAssessmentResults);

router.post("/", authorize("admin", "teacher"), createAssessment);
router.put("/:id", authorize("admin", "teacher"), updateAssessment);
router.delete("/:id", authorize("admin", "teacher"), deleteAssessment);

export default router;
