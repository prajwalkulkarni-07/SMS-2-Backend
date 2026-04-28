import pool from "../config/db.js";
import { successResponse, errorResponse } from "../utils/response.js";

const ALLOWED_EXAM_TYPES = [
  "Periodic Test 1",
  "Periodic Test 2",
  "Mid Term Exam",
  "Periodic Test 3",
  "Periodic Test 4",
  "End Term Exam",
];

const canAccessTeacherScope = (reqUser, teacherId) => {
  if (!reqUser) return false;
  if (reqUser.role === "admin") return true;
  return reqUser.role === "teacher" && Number(reqUser.id) === Number(teacherId);
};

// Get all teachers (from unified users + teacher_assignments)
export const getAllTeachers = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone, u.created_at,
              COUNT(DISTINCT ta.id) AS assignment_count
       FROM users u
       LEFT JOIN teacher_assignments ta ON ta.teacher_id = u.id
       WHERE u.role = 'teacher'
       GROUP BY u.id
       ORDER BY u.name`
    );

    successResponse(res, result.rows, "Teachers fetched successfully");
  } catch (error) {
    console.error("Get all teachers error:", error);
    errorResponse(res, "Failed to fetch teachers", 500);
  }
};

// Get teacher by ID
export const getTeacherById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone, u.created_at, u.subject_id, s.name as subject_name
       FROM users u
       LEFT JOIN subjects s ON u.subject_id = s.id
       WHERE u.id = $1 AND u.role = 'teacher'`,
      [id]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "Teacher not found", 404);
    }

    const teacher = result.rows[0];

    // Get subjects assigned to this teacher
    const subjectsResult = await pool.query(
            `SELECT ta.id, ta.class_id, ta.subject_id,
              c.standard, c.section,
              s.name as subject_name
       FROM teacher_assignments ta
       LEFT JOIN classes c ON ta.class_id = c.id
       LEFT JOIN subjects s ON ta.subject_id = s.id
       WHERE ta.teacher_id = $1
       ORDER BY c.standard, c.section, s.name`,
      [id]
    );

    teacher.assignments = subjectsResult.rows;

    successResponse(res, teacher, "Teacher fetched successfully");
  } catch (error) {
    console.error("Get teacher by ID error:", error);
    errorResponse(res, "Failed to fetch teacher", 500);
  }
};

// Update teacher info (Admin only)
export const updateTeacher = async (req, res) => {
  try {
    const { id } = req.params;
    const { qualification } = req.body;

    const result = await pool.query(
      `UPDATE teachers 
       SET qualification = COALESCE($1, qualification)
       WHERE id = $2
       RETURNING *`,
      [qualification, id]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "Teacher not found", 404);
    }

    successResponse(res, result.rows[0], "Teacher updated successfully");
  } catch (error) {
    console.error("Update teacher error:", error);
    errorResponse(res, "Failed to update teacher", 500);
  }
};

// Get teacher's subjects (via assignments)
export const getTeacherSubjects = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
            `SELECT ta.id, s.id as subject_id, s.name, ta.class_id,
              c.standard, c.section,
              COUNT(DISTINCT ss.student_id) as student_count
             FROM teacher_assignments ta
             INNER JOIN subjects s ON ta.subject_id = s.id
             INNER JOIN classes c ON ta.class_id = c.id
             LEFT JOIN student_classes sc ON sc.class_id = ta.class_id
             LEFT JOIN student_subjects ss ON ss.student_id = sc.student_id AND ss.class_id = sc.class_id AND ss.subject_id = ta.subject_id
             WHERE ta.teacher_id = $1
             GROUP BY ta.id, s.id, s.name, ta.class_id, c.standard, c.section
             ORDER BY c.standard, c.section, s.name`,
      [id]
    );

    successResponse(res, result.rows, "Teacher subjects fetched successfully");
  } catch (error) {
    console.error("Get teacher subjects error:", error);
    errorResponse(res, "Failed to fetch teacher subjects", 500);
  }
};

// Get teacher's students (all classes they teach)
export const getTeacherStudents = async (req, res) => {
  try {
    const { id } = req.params;
    const { subject_id } = req.query;

    const params = [id];
    let filter = "";
    if (subject_id) {
      params.push(subject_id);
      filter = ` AND ta.subject_id = $${params.length}`;
    }

    const result = await pool.query(
      `SELECT DISTINCT u.id, u.name, u.email, u.phone,
              sc.class_id, c.standard, c.section
       FROM teacher_assignments ta
       INNER JOIN student_classes sc ON sc.class_id = ta.class_id
       INNER JOIN users u ON sc.student_id = u.id
       INNER JOIN classes c ON sc.class_id = c.id
       WHERE ta.teacher_id = $1 ${filter}
       ORDER BY c.standard, c.section, u.name`,
      params
    );

    successResponse(res, result.rows, "Teacher students fetched successfully");
  } catch (error) {
    console.error("Get teacher students error:", error);
    errorResponse(res, "Failed to fetch teacher students", 500);
  }
};

// Get teacher's assessments (tests not implemented in current schema)
export const getTeacherAssessments = async (_req, res) => {
  successResponse(res, [], "Teacher assessments fetched successfully");
};

// Add teacher assignment (admin)
export const addTeacherAssignment = async (req, res) => {
  try {
    const { id } = req.params; // teacher id
    const { class_id, subject_id } = req.body;

    if (!class_id) {
      return errorResponse(res, "class_id is required", 400);
    }

    // Ensure teacher exists
    const teacherResult = await pool.query("SELECT id, subject_id FROM users WHERE id = $1 AND role = 'teacher'", [id]);
    if (teacherResult.rows.length === 0) {
      return errorResponse(res, "Teacher not found", 404);
    }

    const effectiveSubjectId = subject_id || teacherResult.rows[0].subject_id;
    if (!effectiveSubjectId) {
      return errorResponse(res, "subject_id is required for teacher assignments", 400);
    }

    await pool.query(
      `INSERT INTO teacher_assignments (teacher_id, class_id, subject_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (teacher_id, class_id, subject_id) DO NOTHING`,
      [id, class_id, effectiveSubjectId]
    );

    successResponse(res, null, "Assignment added");
  } catch (error) {
    console.error("Add teacher assignment error:", error);
    errorResponse(res, "Failed to add assignment", 500);
  }
};

// Get classes assigned to this teacher for marks upload
export const getTeacherMarkClasses = async (req, res) => {
  try {
    const { id } = req.params;

    if (!canAccessTeacherScope(req.user, id)) {
      return errorResponse(res, "Access denied", 403);
    }

    const result = await pool.query(
      `SELECT DISTINCT c.id, c.standard, c.section,
              CONCAT(c.standard, '-', c.section) AS class_label
       FROM teacher_assignments ta
       INNER JOIN classes c ON c.id = ta.class_id
       WHERE ta.teacher_id = $1
       ORDER BY c.standard, c.section`,
      [id]
    );

    successResponse(res, result.rows, "Teacher classes fetched successfully");
  } catch (error) {
    console.error("Get teacher mark classes error:", error);
    errorResponse(res, "Failed to fetch teacher classes", 500);
  }
};

// Get class students + existing uploaded marks for exam type
export const getTeacherExamMarks = async (req, res) => {
  try {
    const { id } = req.params;
    const { class_id, exam_type } = req.query;

    if (!canAccessTeacherScope(req.user, id)) {
      return errorResponse(res, "Access denied", 403);
    }

    if (!class_id || !exam_type) {
      return errorResponse(res, "class_id and exam_type are required", 400);
    }

    if (!ALLOWED_EXAM_TYPES.includes(String(exam_type))) {
      return errorResponse(res, "Invalid exam_type", 400);
    }

    const assignmentCheck = await pool.query(
      "SELECT 1 FROM teacher_assignments WHERE teacher_id = $1 AND class_id = $2 LIMIT 1",
      [id, class_id]
    );

    if (assignmentCheck.rows.length === 0 && req.user.role !== "admin") {
      return errorResponse(res, "Unauthorized for this class", 403);
    }

    const studentsResult = await pool.query(
      `SELECT sc.student_id, u.name AS student_name, u.email
       FROM student_classes sc
       INNER JOIN users u ON u.id = sc.student_id
       WHERE sc.class_id = $1
       ORDER BY u.name`,
      [class_id]
    );

    const marksheetResult = await pool.query(
      `SELECT id, class_id, exam_type, max_marks
       FROM exam_marksheets
       WHERE class_id = $1 AND exam_type = $2
       LIMIT 1`,
      [class_id, exam_type]
    );

    const marksheet = marksheetResult.rows[0] || null;
    let existingEntries = [];

    if (marksheet) {
      const entriesResult = await pool.query(
        `SELECT student_id, obtained_marks, lab_marks
         FROM exam_mark_entries
         WHERE marksheet_id = $1`,
        [marksheet.id]
      );
      existingEntries = entriesResult.rows;
    }

    const byStudent = new Map(existingEntries.map((e) => [Number(e.student_id), e]));

    const students = studentsResult.rows.map((s) => {
      const existing = byStudent.get(Number(s.student_id));
      return {
        student_id: s.student_id,
        student_name: s.student_name,
        email: s.email,
        obtained_marks: existing?.obtained_marks ?? null,
        lab_marks: existing?.lab_marks ?? null,
      };
    });

    successResponse(
      res,
      {
        class_id: Number(class_id),
        exam_type,
        marksheet_id: marksheet?.id ?? null,
        max_marks: marksheet?.max_marks ?? null,
        students,
      },
      "Exam marks fetched successfully"
    );
  } catch (error) {
    console.error("Get teacher exam marks error:", error);
    errorResponse(res, "Failed to fetch exam marks", 500);
  }
};

// Upload or update exam marks for a class
export const upsertTeacherExamMarks = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { class_id, exam_type, max_marks, entries } = req.body;

    if (!canAccessTeacherScope(req.user, id)) {
      return errorResponse(res, "Access denied", 403);
    }

    if (!class_id || !exam_type || max_marks == null || !Array.isArray(entries)) {
      return errorResponse(res, "class_id, exam_type, max_marks and entries are required", 400);
    }

    if (!ALLOWED_EXAM_TYPES.includes(String(exam_type))) {
      return errorResponse(res, "Invalid exam_type", 400);
    }

    const numericMaxMarks = Number(max_marks);
    if (!Number.isFinite(numericMaxMarks) || numericMaxMarks <= 0) {
      return errorResponse(res, "max_marks must be a positive number", 400);
    }

    const assignmentCheck = await client.query(
      "SELECT 1 FROM teacher_assignments WHERE teacher_id = $1 AND class_id = $2 LIMIT 1",
      [id, class_id]
    );

    if (assignmentCheck.rows.length === 0 && req.user.role !== "admin") {
      return errorResponse(res, "Unauthorized for this class", 403);
    }

    const classStudentsResult = await client.query(
      "SELECT student_id FROM student_classes WHERE class_id = $1",
      [class_id]
    );
    const classStudentIds = new Set(classStudentsResult.rows.map((r) => Number(r.student_id)));

    for (const row of entries) {
      const sid = Number(row.student_id);
      if (!classStudentIds.has(sid)) {
        return errorResponse(res, `Student ${sid} is not enrolled in this class`, 400);
      }

      if (row.obtained_marks != null) {
        const obtained = Number(row.obtained_marks);
        if (!Number.isFinite(obtained) || obtained < 0 || obtained > numericMaxMarks) {
          return errorResponse(res, `Invalid obtained_marks for student ${sid}`, 400);
        }
      }

      if (row.lab_marks != null) {
        const lab = Number(row.lab_marks);
        if (!Number.isFinite(lab) || lab < 0) {
          return errorResponse(res, `Invalid lab_marks for student ${sid}`, 400);
        }
      }
    }

    await client.query("BEGIN");

    const marksheetResult = await client.query(
      `INSERT INTO exam_marksheets (class_id, exam_type, max_marks, uploaded_by)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (class_id, exam_type)
       DO UPDATE SET
         max_marks = EXCLUDED.max_marks,
         uploaded_by = EXCLUDED.uploaded_by,
         updated_at = CURRENT_TIMESTAMP
       RETURNING id`,
      [class_id, exam_type, numericMaxMarks, id]
    );

    const marksheetId = marksheetResult.rows[0].id;

    await client.query("DELETE FROM exam_mark_entries WHERE marksheet_id = $1", [marksheetId]);

    for (const row of entries) {
      await client.query(
        `INSERT INTO exam_mark_entries (marksheet_id, student_id, obtained_marks, lab_marks)
         VALUES ($1, $2, $3, $4)`,
        [
          marksheetId,
          row.student_id,
          row.obtained_marks == null || row.obtained_marks === "" ? null : Number(row.obtained_marks),
          exam_type === "End Term Exam"
            ? (row.lab_marks == null || row.lab_marks === "" ? null : Number(row.lab_marks))
            : null,
        ]
      );
    }

    await client.query("COMMIT");

    successResponse(
      res,
      { marksheet_id: marksheetId },
      "Marks uploaded successfully"
    );
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Upsert teacher exam marks error:", error);
    errorResponse(res, "Failed to upload marks", 500);
  } finally {
    client.release();
  }
};

// Get class-level and student-level performance summary across exams for a teacher
export const getTeacherPerformanceSummary = async (req, res) => {
  try {
    const { id } = req.params;
    const { exam_type } = req.query;

    if (!canAccessTeacherScope(req.user, id)) {
      return errorResponse(res, "Access denied", 403);
    }

    if (exam_type && !ALLOWED_EXAM_TYPES.includes(String(exam_type))) {
      return errorResponse(res, "Invalid exam_type", 400);
    }

    const params = [id];
    let classExamTypeFilter = "";
    if (exam_type) {
      params.push(String(exam_type));
      classExamTypeFilter = ` AND em.exam_type = $${params.length}`;
    }

    const availableExamTypesResult = await pool.query(
      `SELECT DISTINCT em.exam_type
       FROM teacher_assignments ta
       INNER JOIN exam_marksheets em ON em.class_id = ta.class_id AND em.subject_id = ta.subject_id
       WHERE ta.teacher_id = $1
       ORDER BY em.exam_type`,
      [id]
    );

    const classAveragesResult = await pool.query(
      `SELECT c.id AS class_id,
              c.standard,
              c.section,
              CONCAT(c.standard, '-', c.section) AS class_label,
              ROUND(
                AVG(
                  CASE
                    WHEN em.max_marks > 0
                      THEN (COALESCE(eme.obtained_marks, COALESCE(eme.theory_marks, 0) + COALESCE(eme.lab_marks, 0))::numeric / em.max_marks::numeric) * 100
                    ELSE NULL
                  END
                ),
                2
              ) AS avg_percentage,
              COUNT(*) AS exam_records
       FROM teacher_assignments ta
       INNER JOIN exam_marksheets em ON em.class_id = ta.class_id AND em.subject_id = ta.subject_id
       INNER JOIN exam_mark_entries eme ON eme.marksheet_id = em.id
       INNER JOIN classes c ON c.id = em.class_id
       WHERE ta.teacher_id = $1
       ${classExamTypeFilter}
       GROUP BY c.id, c.standard, c.section
       ORDER BY c.standard, c.section`,
      params
    );

    const studentsResult = await pool.query(
      `SELECT u.id AS student_id,
              u.name AS student_name,
              u.email,
              c.id AS class_id,
              c.standard,
              c.section,
              CONCAT(c.standard, '-', c.section) AS class_label,
              ROUND(
                AVG(
                  CASE
                    WHEN em.max_marks > 0
                      THEN (COALESCE(eme.obtained_marks, COALESCE(eme.theory_marks, 0) + COALESCE(eme.lab_marks, 0))::numeric / em.max_marks::numeric) * 100
                    ELSE NULL
                  END
                ),
                2
              ) AS avg_percentage,
              COUNT(*) AS exam_records
       FROM teacher_assignments ta
       INNER JOIN exam_marksheets em ON em.class_id = ta.class_id AND em.subject_id = ta.subject_id
       INNER JOIN exam_mark_entries eme ON eme.marksheet_id = em.id
       INNER JOIN users u ON u.id = eme.student_id
       INNER JOIN classes c ON c.id = em.class_id
       WHERE ta.teacher_id = $1
         AND u.role = 'student'
       GROUP BY u.id, u.name, u.email, c.id, c.standard, c.section
       ORDER BY c.standard, c.section, u.name`,
      [id]
    );

    successResponse(
      res,
      {
        class_averages: classAveragesResult.rows,
        students: studentsResult.rows,
        available_exam_types: availableExamTypesResult.rows.map((r) => r.exam_type),
      },
      "Teacher performance summary fetched successfully"
    );
  } catch (error) {
    console.error("Get teacher performance summary error:", error);
    errorResponse(res, "Failed to fetch teacher performance summary", 500);
  }
};
