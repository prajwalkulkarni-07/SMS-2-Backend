import express from "express";
import {
  getAllTeachers,
  getTeacherById,
  updateTeacher,
  getTeacherSubjects,
  getTeacherStudents,
  getTeacherAssessments,
  addTeacherAssignment,
  getTeacherMarkClasses,
  getTeacherExamMarks,
  upsertTeacherExamMarks,
  getTeacherPerformanceSummary,
} from "../controllers/teachersController.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Routes accessible by admin and teacher
router.get("/", authorize("admin", "teacher"), getAllTeachers);
router.get("/:id", getTeacherById);
router.put("/:id", authorize("admin"), updateTeacher);

// Teacher-specific routes
router.get("/:id/subjects", getTeacherSubjects);
router.get("/:id/students", getTeacherStudents);
router.get("/:id/assessments", getTeacherAssessments);
router.post("/:id/assignments", authorize("admin"), addTeacherAssignment);
router.get("/:id/mark-classes", authorize("teacher", "admin"), getTeacherMarkClasses);
router.get("/:id/marks", authorize("teacher", "admin"), getTeacherExamMarks);
router.post("/:id/marks", authorize("teacher", "admin"), upsertTeacherExamMarks);
router.get("/:id/performance-summary", authorize("teacher", "admin"), getTeacherPerformanceSummary);

export default router;
