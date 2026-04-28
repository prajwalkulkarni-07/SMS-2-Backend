import express from "express";
import {
  getQuestionsByAssessment,
  getQuestionById,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  bulkCreateQuestions,
} from "../controllers/questionsController.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Routes accessible by all authenticated users (students can view questions)
router.get("/assessment/:assessment_id", getQuestionsByAssessment);
router.get("/:id", getQuestionById);

// Routes accessible by admin and teacher only
router.post("/", authorize("admin", "teacher"), createQuestion);
router.post("/bulk", authorize("admin", "teacher"), bulkCreateQuestions);
router.put("/:id", authorize("admin", "teacher"), updateQuestion);
router.delete("/:id", authorize("admin", "teacher"), deleteQuestion);

export default router;
