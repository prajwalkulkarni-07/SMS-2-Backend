import express from "express";
import {
  getAllStudentClasses,
  enrollStudent,
  updateEnrollment,
  removeEnrollment,
  getStudentsByClass,
  getClassByStudent,
} from "../controllers/studentClassesController.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Get all student-class enrollments (Admin/Teacher)
router.get("/", authorize("admin", "teacher"), getAllStudentClasses);

// Get students by class
router.get("/class/:classId/students", authorize("admin", "teacher"), getStudentsByClass);

// Get class by student
router.get("/student/:studentId/class", getClassByStudent);

// Admin-only routes
router.post("/", authorize("admin"), enrollStudent);
router.put("/:id", authorize("admin"), updateEnrollment);
router.delete("/:id", authorize("admin"), removeEnrollment);

export default router;
