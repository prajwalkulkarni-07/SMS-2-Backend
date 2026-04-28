import express from "express";
import { authenticate, authorize } from "../middleware/auth.js";
import { getStudentSubjects, setStudentSubjects } from "../controllers/studentSubjectsController.js";
import { errorResponse } from "../utils/response.js";

const router = express.Router();

router.use(authenticate);

// Allow admin/teacher; students can fetch their own (ignore path id for students)
router.get("/:studentId", (req, res, next) => {
  if (req.user.role === "student") {
    req.params.studentId = String(req.user.id); // enforce self
    return getStudentSubjects(req, res, next);
  }
  const { studentId } = req.params;
  if (req.user.role === "admin" || req.user.role === "teacher" || req.user.id === Number(studentId)) {
    return getStudentSubjects(req, res, next);
  }
  return errorResponse(res, "Access denied", 403);
});

// Only admin/teacher can set subjects
router.put("/:studentId", authorize("admin", "teacher"), setStudentSubjects);

export default router;
