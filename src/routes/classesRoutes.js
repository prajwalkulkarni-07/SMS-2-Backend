import express from "express";
import {
  getAllClasses,
  getClassById,
  createClass,
  updateClass,
  deleteClass,
  getSectionsByClassNumber,
} from "../controllers/classesController.js";
import { authenticate, authorize } from "../middleware/auth.js";

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Routes accessible by all authenticated users (to view classes)
router.get("/", getAllClasses);
router.get("/by-class-number/:classNumber", getSectionsByClassNumber);
router.get("/:id", getClassById);

// Admin-only routes
router.post("/", authorize("admin"), createClass);
router.put("/:id", authorize("admin"), updateClass);
router.delete("/:id", authorize("admin"), deleteClass);

export default router;
