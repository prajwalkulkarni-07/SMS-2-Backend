import pool from "../config/db.js";
import { successResponse, errorResponse } from "../utils/response.js";

// Get all students (from unified users + student_classes)
export const getAllStudents = async (req, res) => {
  try {
    const { class_id } = req.query;

    const params = [];
    let where = "u.role = 'student'";

    if (class_id) {
      params.push(class_id);
      where += ` AND sc.class_id = $${params.length}`;
    }

    const result = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone, u.created_at,
              sc.class_id, sc.academic_year,
              c.standard, c.section
       FROM users u
       LEFT JOIN student_classes sc ON sc.student_id = u.id
       LEFT JOIN classes c ON sc.class_id = c.id
       WHERE ${where}
       ORDER BY u.created_at DESC`,
      params
    );

    successResponse(res, result.rows, "Students fetched successfully");
  } catch (error) {
    console.error("Get all students error:", error);
    errorResponse(res, "Failed to fetch students", 500);
  }
};

// Get student by ID
export const getStudentById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone, u.created_at,
              sc.class_id, sc.academic_year,
              c.standard, c.section
       FROM users u
       LEFT JOIN student_classes sc ON sc.student_id = u.id
       LEFT JOIN classes c ON sc.class_id = c.id
       WHERE u.id = $1 AND u.role = 'student'`,
      [id]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "Student not found", 404);
    }

    successResponse(res, result.rows[0], "Student fetched successfully");
  } catch (error) {
    console.error("Get student by ID error:", error);
    errorResponse(res, "Failed to fetch student", 500);
  }
};

// Update student enrollment (class/academic_year)
export const updateStudent = async (req, res) => {
  try {
    const { id } = req.params; // user id
    const { class_id, academic_year } = req.body;

    // ensure student exists
    const exists = await pool.query("SELECT id FROM users WHERE id = $1 AND role = 'student'", [id]);
    if (exists.rows.length === 0) return errorResponse(res, "Student not found", 404);

    // upsert enrollment for this student
    const result = await pool.query(
      `INSERT INTO student_classes (student_id, class_id, academic_year)
       VALUES ($1, $2, $3)
       ON CONFLICT (student_id, academic_year)
       DO UPDATE SET class_id = EXCLUDED.class_id
       RETURNING *`,
      [id, class_id, academic_year]
    );

    successResponse(res, result.rows[0], "Student enrollment updated");
  } catch (error) {
    console.error("Update student error:", error);
    errorResponse(res, "Failed to update student", 500);
  }
};

// Attendance endpoints not implemented in current schema; return empty
export const getStudentAttendance = async (_req, res) => {
  successResponse(res, { attendance: [], statistics: { total_days: 0, present_days: 0, absent_days: 0, attendance_percentage: 0 } }, "Attendance fetched successfully");
};

// Assessments not implemented; return empty
export const getStudentAssessments = async (_req, res) => {
  successResponse(res, [], "Assessments fetched successfully");
};

// Get exam performance for a student in a specific subject
export const getStudentSubjectExams = async (req, res) => {
  try {
    const { id } = req.params;
    const { subject_id, class_id } = req.query;

    const targetStudentId = Number(id);
    const requesterId = Number(req.user?.id);
    const hasSubjectFilter = subject_id != null && String(subject_id).trim() !== "";
    const subjectId = hasSubjectFilter ? Number(subject_id) : null;
    const hasClassFilter = class_id != null && String(class_id).trim() !== "";
    const classId = hasClassFilter ? Number(class_id) : null;

    if (
      !Number.isFinite(targetStudentId) ||
      (hasSubjectFilter && !Number.isFinite(subjectId)) ||
      (hasClassFilter && !Number.isFinite(classId))
    ) {
      return errorResponse(res, "Valid student id, subject_id and class_id are required", 400);
    }

    if (!req.user || (req.user.role !== "admin" && req.user.role !== "teacher" && requesterId !== targetStudentId)) {
      return errorResponse(res, "Access denied", 403);
    }

    const studentCheck = await pool.query(
      "SELECT id FROM users WHERE id = $1 AND role = 'student'",
      [targetStudentId]
    );

    if (studentCheck.rows.length === 0) {
      return errorResponse(res, "Student not found", 404);
    }

    const params = [targetStudentId];
    let subjectFilterSql = "";
    let classFilterSql = "";
    let teacherScopeSql = "";

    if (hasSubjectFilter) {
      params.push(subjectId);
      subjectFilterSql = ` AND em.subject_id = $${params.length}`;
    }

    if (hasClassFilter) {
      params.push(classId);
      classFilterSql = ` AND em.class_id = $${params.length}`;
    }

    if (req.user?.role === "teacher") {
      params.push(requesterId);
      teacherScopeSql = ` AND EXISTS (
          SELECT 1
          FROM teacher_assignments ta
          WHERE ta.teacher_id = $${params.length}
            AND ta.class_id = em.class_id
            AND ta.subject_id = em.subject_id
        )`;
    }

    const result = await pool.query(
      `SELECT em.id AS marksheet_id,
              em.exam_type,
              em.max_marks,
              COALESCE(em.updated_at, em.created_at) AS exam_date,
              c.id AS class_id,
              c.standard,
              c.section,
              CONCAT(c.standard, '-', c.section) AS class_label,
              s.name AS subject_name,
              em.subject_id,
              eme.obtained_marks,
              eme.theory_marks,
              eme.lab_marks,
              COALESCE(eme.obtained_marks, COALESCE(eme.theory_marks, 0) + COALESCE(eme.lab_marks, 0)) AS effective_obtained_marks,
              CASE
                WHEN em.max_marks > 0
                  THEN ROUND((COALESCE(eme.obtained_marks, COALESCE(eme.theory_marks, 0) + COALESCE(eme.lab_marks, 0))::numeric / em.max_marks::numeric) * 100, 2)
                ELSE NULL
              END AS percentage
       FROM exam_mark_entries eme
       INNER JOIN exam_marksheets em ON em.id = eme.marksheet_id
       INNER JOIN classes c ON c.id = em.class_id
       INNER JOIN subjects s ON s.id = em.subject_id
       WHERE eme.student_id = $1
         ${subjectFilterSql}
         ${classFilterSql}
         ${teacherScopeSql}
         AND EXISTS (
           SELECT 1
           FROM student_subjects ss
           WHERE ss.student_id = eme.student_id
             AND ss.class_id = em.class_id
             AND ss.subject_id = em.subject_id
         )
       ORDER BY COALESCE(em.updated_at, em.created_at) ASC,
                CASE em.exam_type
                  WHEN 'Periodic Test 1' THEN 1
                  WHEN 'Periodic Test 2' THEN 2
                  WHEN 'Mid Term Exam' THEN 3
                  WHEN 'Periodic Test 3' THEN 4
                  WHEN 'Periodic Test 4' THEN 5
                  WHEN 'End Term Exam' THEN 6
                  ELSE 7
                END ASC`,
      params
    );

    successResponse(res, result.rows, "Student subject exams fetched successfully");
  } catch (error) {
    console.error("Get student subject exams error:", error);
    errorResponse(res, "Failed to fetch student subject exams", 500);
  }
};

// Get students by class (for teachers and admins)
export const getStudentsByClass = async (req, res) => {
  try {
    const { class_id } = req.params;

    const result = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone,
              sc.class_id, sc.academic_year
       FROM student_classes sc
       INNER JOIN users u ON sc.student_id = u.id
       WHERE sc.class_id = $1
       ORDER BY u.name`,
      [class_id]
    );

    successResponse(res, result.rows, "Students fetched successfully");
  } catch (error) {
    console.error("Get students by class error:", error);
    errorResponse(res, "Failed to fetch students", 500);
  }
};
