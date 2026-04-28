import express from "express";
import {
  getAllStudents,
  getStudentById,
  updateStudent,
  getStudentAttendance,
  getStudentAssessments,
  getStudentSubjectExams,
  getStudentsByClass,
} from "../controllers/studentsController.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Routes accessible by admin and teacher
router.get("/", authorize("admin", "teacher"), getAllStudents);
router.get("/class/:class_id", authorize("admin", "teacher"), getStudentsByClass);
router.get("/:id", getStudentById);
router.put("/:id", authorize("admin", "teacher"), updateStudent);

// Student-specific routes
router.get("/:id/attendance", getStudentAttendance);
router.get("/:id/assessments", getStudentAssessments);
router.get("/:id/exams", getStudentSubjectExams);

export default router;
