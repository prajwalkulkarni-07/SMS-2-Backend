import express from "express";
import {
  getAllAttendance,
  getAttendanceById,
  markAttendance,
  markBulkAttendance,
  updateAttendance,
  deleteAttendance,
  getAttendanceStatistics,
} from "../controllers/attendanceController.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Routes accessible by admin and teacher
router.get("/", authorize("admin", "teacher"), getAllAttendance);
router.get("/statistics", authorize("admin", "teacher"), getAttendanceStatistics);
router.get("/:id", authorize("admin", "teacher"), getAttendanceById);

router.post("/", authorize("admin", "teacher"), markAttendance);
router.post("/bulk", authorize("admin", "teacher"), markBulkAttendance);
router.put("/:id", authorize("admin", "teacher"), updateAttendance);
router.delete("/:id", authorize("admin", "teacher"), deleteAttendance);

export default router;
