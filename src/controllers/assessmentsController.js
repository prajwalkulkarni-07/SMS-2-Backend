import pool from "../config/db.js";
import { successResponse, errorResponse } from "../utils/response.js";

// Get all assessments
export const getAllAssessments = async (req, res) => {
  try {
    const { subject_id } = req.query;
    // Teachers can only see their own assessments
    const createdByFilter = req.user?.role === "teacher" ? req.user.id : req.query.created_by;

    let query = `
      SELECT a.id, a.subject_id, a.title, a.created_by, a.scheduled_date, a.start_time, a.end_time, a.created_at,
        s.name as subject_name,
        u.name as created_by_name,
        COUNT(DISTINCT q.id) as question_count,
        ARRAY_REMOVE(ARRAY_AGG(DISTINCT ac.class_id), NULL) as class_ids,
        ARRAY_REMOVE(ARRAY_AGG(DISTINCT (c.standard::text || '-' || c.section)), NULL) as class_labels
      FROM assessments a
      LEFT JOIN subjects s ON a.subject_id = s.id
      LEFT JOIN users u ON a.created_by = u.id
      LEFT JOIN questions q ON a.id = q.assessment_id
      LEFT JOIN assessment_classes ac ON ac.assessment_id = a.id
      LEFT JOIN classes c ON ac.class_id = c.id
      WHERE 1=1`;

    const params = [];

    if (subject_id) {
      params.push(subject_id);
      query += ` AND a.subject_id = $${params.length}`;
    }

    if (createdByFilter) {
      params.push(createdByFilter);
      query += ` AND a.created_by = $${params.length}`;
    }

    query += `
      GROUP BY a.id, a.subject_id, a.title, a.created_by, a.scheduled_date, a.start_time, a.end_time, a.created_at,
           s.name, u.name
      ORDER BY a.created_at DESC`;

    const result = await pool.query(query, params);

    successResponse(res, result.rows, "Assessments fetched successfully");
  } catch (error) {
    console.error("Get all assessments error:", error);
    if (error.code === "42P01") {
      // Table does not exist in this schema; return empty list gracefully
      return successResponse(res, [], "Assessments table not present in schema");
    }
    errorResponse(res, "Failed to fetch assessments", 500);
  }
};

// Get assessment by ID
export const getAssessmentById = async (req, res) => {
  try {
    const { id } = req.params;
    const { include_questions, include_attempts } = req.query;

    const result = await pool.query(
      `SELECT a.id, a.subject_id, a.title, a.created_by, a.scheduled_date, a.start_time, a.end_time, a.created_at,
              s.name as subject_name,
              u.name as created_by_name,
              ARRAY_REMOVE(ARRAY_AGG(DISTINCT ac.class_id), NULL) as class_ids,
              ARRAY_REMOVE(ARRAY_AGG(DISTINCT (c.standard::text || '-' || c.section)), NULL) as class_labels
       FROM assessments a
       LEFT JOIN subjects s ON a.subject_id = s.id
       LEFT JOIN users u ON a.created_by = u.id
       LEFT JOIN assessment_classes ac ON ac.assessment_id = a.id
       LEFT JOIN classes c ON ac.class_id = c.id
       WHERE a.id = $1
       GROUP BY a.id, s.name, u.name`,
      [id]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "Assessment not found", 404);
    }

    const assessment = result.rows[0];

    // Teachers may only view their own assessments
    if (req.user?.role === "teacher" && assessment.created_by !== req.user.id) {
      return errorResponse(res, "Unauthorized", 403);
    }

    // Include questions if requested
    if (include_questions === "true") {
      const questionsResult = await pool.query(
        `SELECT id, question_text, option_a, option_b, option_c, option_d, correct_option, marks
         FROM questions
         WHERE assessment_id = $1
         ORDER BY id`,
        [id]
      );
      assessment.questions = questionsResult.rows;
    }

    // Attempts table not present in current schema; return empty list if requested
    if (include_attempts === "true") {
      assessment.attempts = [];
    }

    successResponse(res, assessment, "Assessment fetched successfully");
  } catch (error) {
    console.error("Get assessment by ID error:", error);
    errorResponse(res, "Failed to fetch assessment", 500);
  }
};

// Create assessment with questions (Teacher only)
export const createAssessment = async (req, res) => {
  const client = await pool.connect();
  try {
    const { title, questions, class_ids, scheduled_date, start_time, end_time } = req.body;

    if (!title || !scheduled_date || !start_time || !end_time) {
      return errorResponse(res, "title, scheduled_date, start_time, and end_time are required", 400);
    }

    if (!Array.isArray(class_ids) || class_ids.length === 0) {
      return errorResponse(res, "Select at least one target class", 400);
    }

    if (!Array.isArray(questions) || questions.length !== 10) {
      return errorResponse(res, "Exactly 10 questions are required", 400);
    }

    const startTs = new Date(`${scheduled_date}T${start_time}`);
    const endTs = new Date(`${scheduled_date}T${end_time}`);
    const durationMs = endTs.getTime() - startTs.getTime();

    if (!Number.isFinite(durationMs) || durationMs <= 0) {
      return errorResponse(res, "End time must be after start time", 400);
    }

    if (durationMs > 30 * 60 * 1000) {
      return errorResponse(res, "Assessment window cannot exceed 30 minutes", 400);
    }

    const teacher_id = req.user.id;

    const assignments = await pool.query(
      "SELECT class_id, subject_id FROM teacher_assignments WHERE teacher_id = $1",
      [teacher_id]
    );

    if (assignments.rows.length === 0) {
      return errorResponse(res, "No teaching assignments found for this teacher", 403);
    }

    const subjectIds = Array.from(new Set(assignments.rows.map((r) => Number(r.subject_id))));
    if (subjectIds.length !== 1) {
      return errorResponse(res, "Unable to infer subject because multiple subjects are assigned", 400);
    }

    const subject_id = subjectIds[0];
    const allowedClassIds = new Set(assignments.rows.map((r) => Number(r.class_id)));

    for (const cid of class_ids) {
      const numericCid = Number(cid);
      if (!allowedClassIds.has(numericCid)) {
        return errorResponse(res, "You are not assigned to one or more selected classes", 403);
      }
    }

    await client.query("BEGIN");

    const assessmentResult = await client.query(
      `INSERT INTO assessments (subject_id, title, created_by, scheduled_date, start_time, end_time, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       RETURNING *`,
      [subject_id, title, teacher_id, scheduled_date, start_time, end_time]
    );

    const assessment = assessmentResult.rows[0];

    for (const q of questions) {
      const { question_text, option_a, option_b, option_c, option_d, correct_option, marks } = q;

      if (!question_text || !option_a || !option_b || !option_c || !option_d) {
        await client.query("ROLLBACK");
        return errorResponse(res, "All question fields are required", 400);
      }

      const validOptions = ["A", "B", "C", "D"];
      if (!validOptions.includes(correct_option)) {
        await client.query("ROLLBACK");
        return errorResponse(res, "correct_option must be A, B, C, or D", 400);
      }

      const safeMarks = Number.isFinite(marks) ? Math.max(0, Number(marks)) : 0;

      await client.query(
        `INSERT INTO questions (assessment_id, question_text, option_a, option_b, option_c, option_d, correct_option, marks)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [assessment.id, question_text, option_a, option_b, option_c, option_d, correct_option, safeMarks]
      );
    }

    for (const cid of class_ids) {
      await client.query(
        `INSERT INTO assessment_classes (assessment_id, class_id)
         VALUES ($1, $2)
         ON CONFLICT (assessment_id, class_id) DO NOTHING`,
        [assessment.id, cid]
      );
    }

    await client.query("COMMIT");

    successResponse(res, assessment, "Assessment created successfully", 201);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Create assessment error:", error);

    if (error.code === "42P01") {
      return errorResponse(res, "Assessments feature is not available because required tables are missing", 500);
    }

    errorResponse(res, "Failed to create assessment", 500);
  } finally {
    client.release();
  }
};

// Update assessment (Teacher only)
export const updateAssessment = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { title, scheduled_date, start_time, end_time, class_ids } = req.body;

    const teacher_id = req.user.id;

    const existing = await pool.query("SELECT created_by FROM assessments WHERE id = $1", [id]);
    if (existing.rows.length === 0) {
      return errorResponse(res, "Assessment not found", 404);
    }

    if (req.user.role !== "admin" && existing.rows[0].created_by !== teacher_id) {
      return errorResponse(res, "Unauthorized to update this assessment", 403);
    }

    let durationMs;
    if (scheduled_date && start_time && end_time) {
      const startTs = new Date(`${scheduled_date}T${start_time}`);
      const endTs = new Date(`${scheduled_date}T${end_time}`);
      durationMs = endTs.getTime() - startTs.getTime();
      if (!Number.isFinite(durationMs) || durationMs <= 0) {
        return errorResponse(res, "End time must be after start time", 400);
      }
      if (durationMs > 30 * 60 * 1000) {
        return errorResponse(res, "Assessment window cannot exceed 30 minutes", 400);
      }
    }

    let validatedClassIds = null;
    if (Array.isArray(class_ids)) {
      const assignments = await pool.query(
        "SELECT class_id FROM teacher_assignments WHERE teacher_id = $1",
        [teacher_id]
      );
      const allowed = new Set(assignments.rows.map((r) => Number(r.class_id)));
      for (const cid of class_ids) {
        const numericCid = Number(cid);
        if (!allowed.has(numericCid)) {
          return errorResponse(res, "You are not assigned to one or more selected classes", 403);
        }
      }
      validatedClassIds = class_ids;
    }

    await client.query("BEGIN");

    const result = await client.query(
      `UPDATE assessments 
       SET title = COALESCE($1, title),
           scheduled_date = COALESCE($2, scheduled_date),
           start_time = COALESCE($3, start_time),
           end_time = COALESCE($4, end_time)
       WHERE id = $5
       RETURNING *`,
      [title, scheduled_date, start_time, end_time, id]
    );

    if (validatedClassIds) {
      await client.query("DELETE FROM assessment_classes WHERE assessment_id = $1", [id]);
      for (const cid of validatedClassIds) {
        await client.query(
          `INSERT INTO assessment_classes (assessment_id, class_id)
           VALUES ($1, $2)
           ON CONFLICT (assessment_id, class_id) DO NOTHING`,
          [id, cid]
        );
      }
    }

    await client.query("COMMIT");

    successResponse(res, result.rows[0], "Assessment updated successfully");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Update assessment error:", error);
    errorResponse(res, "Failed to update assessment", 500);
  } finally {
    client.release();
  }
};

// Delete assessment (Teacher only)
export const deleteAssessment = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    const existing = await pool.query("SELECT created_by FROM assessments WHERE id = $1", [id]);
    if (existing.rows.length === 0) {
      return errorResponse(res, "Assessment not found", 404);
    }

    if (req.user.role !== "admin" && existing.rows[0].created_by !== req.user.id) {
      return errorResponse(res, "Unauthorized", 403);
    }

    await client.query("BEGIN");

    // Delete will cascade to questions, attempts, and answers
    await client.query("DELETE FROM assessments WHERE id = $1", [id]);

    await client.query("COMMIT");

    successResponse(res, null, "Assessment deleted successfully");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Delete assessment error:", error);
    errorResponse(res, "Failed to delete assessment", 500);
  } finally {
    client.release();
  }
};

// Get assessment results
export const getAssessmentResults = async (req, res) => {
  try {
    // Attempts/results are not part of the current schema; return empty payload gracefully
    successResponse(res, { results: [], statistics: { total_attempts: 0, average_score: 0, highest_score: 0, lowest_score: 0 } }, "Assessment results not available in current schema");
  } catch (error) {
    console.error("Get assessment results error:", error);
    errorResponse(res, "Failed to fetch assessment results", 500);
  }
};

// Get assessments for student
export const getStudentAssessments = async (req, res) => {
  try {
    const studentId = req.user.id;

        const query = `
              SELECT a.id,
                a.subject_id,
                a.title,
                a.created_by,
                TO_CHAR(a.scheduled_date, 'YYYY-MM-DD') AS scheduled_date,
                TO_CHAR(a.start_time, 'HH24:MI') AS start_time,
                TO_CHAR(a.end_time, 'HH24:MI') AS end_time,
                a.created_at,
                s.name AS subject_name,
                ARRAY_REMOVE(ARRAY_AGG(DISTINCT ac.class_id), NULL) AS class_ids,
                ARRAY_REMOVE(ARRAY_AGG(DISTINCT (c.standard::text || '-' || c.section)), NULL) AS class_labels
              FROM assessments a
              INNER JOIN assessment_classes ac ON ac.assessment_id = a.id
              INNER JOIN classes c ON ac.class_id = c.id
              INNER JOIN student_classes sc ON sc.class_id = ac.class_id AND sc.student_id = $1
              INNER JOIN student_subjects ss ON ss.student_id = $1 AND ss.class_id = ac.class_id AND ss.subject_id = a.subject_id
              LEFT JOIN subjects s ON a.subject_id = s.id
              GROUP BY a.id, s.name
              ORDER BY a.scheduled_date, a.start_time`;

    const result = await pool.query(query, [studentId]);

    successResponse(res, result.rows, "Assessments fetched successfully");
  } catch (error) {
    console.error("Get student assessments error:", error);
    errorResponse(res, "Failed to fetch assessments", 500);
  }
};
