import pool from "../config/db.js";
import { successResponse, errorResponse } from "../utils/response.js";

const CORE = ["physics", "chemistry", "maths", "mathematics", "english"];
const SECOND_LANG = ["kannada", "hindi", "sanskrit"];
const FOURTH_GROUP = ["biology", "statistics", "computer science", "computerscience", "computer_science"];

const normalize = (name = "") => name.trim().toLowerCase();

const ensureStudentExists = async (studentId) => {
  const res = await pool.query("SELECT id, role FROM users WHERE id = $1", [studentId]);
  if (res.rows.length === 0) return { ok: false, error: "Student not found" };
  if (res.rows[0].role !== "student") return { ok: false, error: "User is not a student" };
  return { ok: true };
};

export const getStudentSubjects = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { academic_year } = req.query;

    const targetId = Number(studentId);
    const requesterId = Number(req.user?.id);

    // Access: admin/teacher or the student themself
    if (!req.user || (req.user.role !== "admin" && req.user.role !== "teacher" && requesterId !== targetId)) {
      return errorResponse(res, "Access denied", 403);
    }

    // Pick year (latest if not provided)
    let year = academic_year;
    if (!year) {
      const latest = await pool.query(
        "SELECT academic_year FROM student_subjects WHERE student_id = $1 ORDER BY academic_year DESC LIMIT 1",
        [targetId]
      );
      if (latest.rows.length === 0) {
        return successResponse(res, { academic_year: null, subjects: [] }, "No subjects found");
      }
      year = latest.rows[0].academic_year;
    }

    const result = await pool.query(
      `SELECT ss.subject_id AS id,
              s.name AS name,
              ss.academic_year,
              ss.class_id,
              c.standard,
              c.section,
              CONCAT(c.standard, '-', c.section) AS class_label
       FROM student_subjects ss
       LEFT JOIN subjects s ON ss.subject_id = s.id
       LEFT JOIN classes c ON ss.class_id = c.id
       WHERE ss.student_id = $1 AND ss.academic_year = $2
       ORDER BY s.name`,
      [targetId, year]
    );

    successResponse(res, { academic_year: year, subjects: result.rows }, "Student subjects fetched successfully");
  } catch (error) {
    console.error("Get student subjects error:", error);
    errorResponse(res, "Failed to fetch student subjects", 500);
  }
};

export const setStudentSubjects = async (req, res) => {
  const client = await pool.connect();
  try {
    const { studentId } = req.params;
    const { academic_year, class_id, subject_ids } = req.body;

    if (!academic_year || !class_id) {
      return errorResponse(res, "academic_year and class_id are required", 400);
    }
    if (!Array.isArray(subject_ids) || subject_ids.length === 0) {
      return errorResponse(res, "subject_ids must be a non-empty array", 400);
    }

    // Validate student
    const studentCheck = await ensureStudentExists(studentId);
    if (!studentCheck.ok) return errorResponse(res, studentCheck.error, 404);

    // Validate class exists
    const classRes = await pool.query("SELECT id FROM classes WHERE id = $1", [class_id]);
    if (classRes.rows.length === 0) return errorResponse(res, "Class not found", 404);

    // Fetch subjects by ids
    const ids = subject_ids.map(Number);
    const subjectsRes = await pool.query("SELECT id, name FROM subjects WHERE id = ANY($1::bigint[])", [ids]);
    if (subjectsRes.rows.length !== ids.length) {
      return errorResponse(res, "One or more subjects not found", 400);
    }

    const names = subjectsRes.rows.map((r) => normalize(r.name));

    // Enforce rules: total 6, cores, one second language, one fourth-group
    if (ids.length !== 6) {
      return errorResponse(res, "Exactly 6 subjects are required", 400);
    }

    const hasCore = (core) => names.includes(core);
    const coreOk = hasCore("physics") && hasCore("chemistry") && (hasCore("maths") || hasCore("mathematics")) && hasCore("english");
    if (!coreOk) return errorResponse(res, "Core subjects (Physics, Chemistry, Maths, English) are required", 400);

    const secondCount = names.filter((n) => SECOND_LANG.includes(n)).length;
    if (secondCount !== 1) return errorResponse(res, "Select exactly one second language (Kannada/Hindi/Sanskrit)", 400);

    const fourthCount = names.filter((n) => FOURTH_GROUP.includes(n)).length;
    if (fourthCount !== 1) return errorResponse(res, "Select one fourth subject (Biology/Statistics/Computer Science)", 400);

    await client.query("BEGIN");
    await client.query("DELETE FROM student_subjects WHERE student_id = $1 AND academic_year = $2", [studentId, academic_year]);

    for (const sid of ids) {
      await client.query(
        "INSERT INTO student_subjects (student_id, class_id, academic_year, subject_id) VALUES ($1, $2, $3, $4)",
        [studentId, class_id, academic_year, sid]
      );
    }

    await client.query("COMMIT");
    successResponse(res, { student_id: Number(studentId), academic_year, subject_ids: ids }, "Student subjects saved");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Set student subjects error:", error);
    errorResponse(res, "Failed to save student subjects", 500);
  } finally {
    client.release();
  }
};
