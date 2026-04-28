import express from "express";
import cors from "cors";
import pool from "./config/db.js";

// Import routes
import authRoutes from "./routes/authRoutes.js";
import usersRoutes from "./routes/usersRoutes.js";
import studentsRoutes from "./routes/studentsRoutes.js";
import teachersRoutes from "./routes/teachersRoutes.js";
import classesRoutes from "./routes/classesRoutes.js";
import subjectsRoutes from "./routes/subjectsRoutes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import assessmentsRoutes from "./routes/assessmentsRoutes.js";
import questionsRoutes from "./routes/questionsRoutes.js";
import attemptsRoutes from "./routes/attemptsRoutes.js";
import studentSubjectsRoutes from "./routes/studentSubjectsRoutes.js";
import studentClassesRoutes from "./routes/studentClassesRoutes.js";

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Root route
app.get("/", (req, res) => {
  res.json({
    message: "🏫 School Management System API",
    version: "1.0.0",
    status: "Running",
    endpoints: {
      auth: "/api/auth",
      users: "/api/users",
      students: "/api/students",
      teachers: "/api/teachers",
      classes: "/api/classes",
      subjects: "/api/subjects",
      studentSubjects: "/api/student-subjects",
      studentClasses: "/api/student-classes",
      attendance: "/api/attendance",
      assessments: "/api/assessments",
      marks: "/api/teachers/:id/marks",
      questions: "/api/questions",
      attempts: "/api/attempts",
    },
  });
});

// Database test route
app.get("/test-db", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");
    res.json({
      success: true,
      message: "Database connected successfully",
      timestamp: result.rows[0],
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      error: "Database connection failed",
    });
  }
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/students", studentsRoutes);
app.use("/api/teachers", teachersRoutes);
app.use("/api/classes", classesRoutes);
app.use("/api/subjects", subjectsRoutes);
app.use("/api/student-classes", studentClassesRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/assessments", assessmentsRoutes);
app.use("/api/questions", questionsRoutes);
app.use("/api/attempts", attemptsRoutes);
app.use("/api/student-subjects", studentSubjectsRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: "Route not found",
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Global error:", err);
  res.status(500).json({
    success: false,
    error: "Internal server error",
    message: process.env.NODE_ENV === "development" ? err.message : undefined,
  });
});

export default app;