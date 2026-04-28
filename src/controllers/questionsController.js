import pool from "../config/db.js";
import { successResponse, errorResponse } from "../utils/response.js";

// Get all questions for an assessment
export const getQuestionsByAssessment = async (req, res) => {
  try {
    const { assessment_id } = req.params;
    const { include_answers } = req.query;

    // Check if assessment exists
    const assessmentCheck = await pool.query(
      "SELECT id FROM assessments WHERE id = $1",
      [assessment_id]
    );

    if (assessmentCheck.rows.length === 0) {
      return errorResponse(res, "Assessment not found", 404);
    }

    let selectFields = "id, assessment_id, question_text, option_a, option_b, option_c, option_d";

    // Only include correct_option for teachers and admins
    if (req.user.role === "teacher" || req.user.role === "admin" || include_answers === "true") {
      selectFields += ", correct_option";
    }

    const result = await pool.query(
      `SELECT ${selectFields}
       FROM questions
       WHERE assessment_id = $1
       ORDER BY id`,
      [assessment_id]
    );

    successResponse(res, result.rows, "Questions fetched successfully");
  } catch (error) {
    console.error("Get questions by assessment error:", error);
    errorResponse(res, "Failed to fetch questions", 500);
  }
};

// Get question by ID
export const getQuestionById = async (req, res) => {
  try {
    const { id } = req.params;

    let selectFields = "id, assessment_id, question_text, option_a, option_b, option_c, option_d";

    // Only include correct_option for teachers and admins
    if (req.user.role === "teacher" || req.user.role === "admin") {
      selectFields += ", correct_option";
    }

    const result = await pool.query(
      `SELECT ${selectFields}
       FROM questions
       WHERE id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "Question not found", 404);
    }

    successResponse(res, result.rows[0], "Question fetched successfully");
  } catch (error) {
    console.error("Get question by ID error:", error);
    errorResponse(res, "Failed to fetch question", 500);
  }
};

// Create question (Teacher only)
export const createQuestion = async (req, res) => {
  try {
    const { assessment_id, question_text, option_a, option_b, option_c, option_d, correct_option } = req.body;

    // Validation
    if (!assessment_id || !question_text || !option_a || !option_b || !option_c || !option_d || !correct_option) {
      return errorResponse(res, "All fields are required", 400);
    }

    if (!["A", "B", "C", "D"].includes(correct_option)) {
      return errorResponse(res, "correct_option must be A, B, C, or D", 400);
    }

    // Get teacher ID
    const teacherResult = await pool.query(
      "SELECT id FROM teachers WHERE user_id = $1",
      [req.user.id]
    );

    if (teacherResult.rows.length === 0) {
      return errorResponse(res, "Teacher record not found", 404);
    }

    const teacher_id = teacherResult.rows[0].id;

    // Verify that the teacher created this assessment
    const assessmentCheck = await pool.query(
      "SELECT id FROM assessments WHERE id = $1 AND (created_by = $2 OR $3 = 'admin')",
      [assessment_id, teacher_id, req.user.role]
    );

    if (assessmentCheck.rows.length === 0) {
      return errorResponse(res, "Assessment not found or unauthorized", 404);
    }

    const result = await pool.query(
      `INSERT INTO questions (assessment_id, question_text, option_a, option_b, option_c, option_d, correct_option)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [assessment_id, question_text, option_a, option_b, option_c, option_d, correct_option]
    );

    successResponse(res, result.rows[0], "Question created successfully", 201);
  } catch (error) {
    console.error("Create question error:", error);
    errorResponse(res, "Failed to create question", 500);
  }
};

// Update question (Teacher only)
export const updateQuestion = async (req, res) => {
  try {
    const { id } = req.params;
    const { question_text, option_a, option_b, option_c, option_d, correct_option } = req.body;

    // Validate correct_option if provided
    if (correct_option && !["A", "B", "C", "D"].includes(correct_option)) {
      return errorResponse(res, "correct_option must be A, B, C, or D", 400);
    }

    // Get teacher ID
    const teacherResult = await pool.query(
      "SELECT id FROM teachers WHERE user_id = $1",
      [req.user.id]
    );

    if (teacherResult.rows.length === 0) {
      return errorResponse(res, "Teacher record not found", 404);
    }

    const teacher_id = teacherResult.rows[0].id;

    // Check if question exists and belongs to teacher's assessment
    const questionCheck = await pool.query(
      `SELECT q.id FROM questions q
       INNER JOIN assessments a ON q.assessment_id = a.id
       WHERE q.id = $1 AND (a.created_by = $2 OR $3 = 'admin')`,
      [id, teacher_id, req.user.role]
    );

    if (questionCheck.rows.length === 0) {
      return errorResponse(res, "Question not found or unauthorized", 404);
    }

    const result = await pool.query(
      `UPDATE questions 
       SET question_text = COALESCE($1, question_text),
           option_a = COALESCE($2, option_a),
           option_b = COALESCE($3, option_b),
           option_c = COALESCE($4, option_c),
           option_d = COALESCE($5, option_d),
           correct_option = COALESCE($6, correct_option)
       WHERE id = $7
       RETURNING *`,
      [question_text, option_a, option_b, option_c, option_d, correct_option, id]
    );

    successResponse(res, result.rows[0], "Question updated successfully");
  } catch (error) {
    console.error("Update question error:", error);
    errorResponse(res, "Failed to update question", 500);
  }
};

// Delete question (Teacher only)
export const deleteQuestion = async (req, res) => {
  try {
    const { id } = req.params;

    // Get teacher ID
    const teacherResult = await pool.query(
      "SELECT id FROM teachers WHERE user_id = $1",
      [req.user.id]
    );

    if (teacherResult.rows.length === 0 && req.user.role !== "admin") {
      return errorResponse(res, "Teacher record not found", 404);
    }

    const teacher_id = teacherResult.rows[0]?.id;

    // Check if question exists and belongs to teacher's assessment
    let query = `SELECT q.id FROM questions q
                 INNER JOIN assessments a ON q.assessment_id = a.id
                 WHERE q.id = $1`;
    const params = [id];

    if (req.user.role !== "admin") {
      query += " AND a.created_by = $2";
      params.push(teacher_id);
    }

    const questionCheck = await pool.query(query, params);

    if (questionCheck.rows.length === 0) {
      return errorResponse(res, "Question not found or unauthorized", 404);
    }

    await pool.query("DELETE FROM questions WHERE id = $1", [id]);

    successResponse(res, null, "Question deleted successfully");
  } catch (error) {
    console.error("Delete question error:", error);
    errorResponse(res, "Failed to delete question", 500);
  }
};

// Bulk create questions (Teacher only)
export const bulkCreateQuestions = async (req, res) => {
  const client = await pool.connect();
  try {
    const { assessment_id, questions } = req.body;

    // Validation
    if (!assessment_id || !questions || !Array.isArray(questions) || questions.length === 0) {
      return errorResponse(res, "assessment_id and questions array are required", 400);
    }

    // Get teacher ID
    const teacherResult = await pool.query(
      "SELECT id FROM teachers WHERE user_id = $1",
      [req.user.id]
    );

    if (teacherResult.rows.length === 0) {
      return errorResponse(res, "Teacher record not found", 404);
    }

    const teacher_id = teacherResult.rows[0].id;

    // Verify that the teacher created this assessment
    const assessmentCheck = await pool.query(
      "SELECT id FROM assessments WHERE id = $1 AND (created_by = $2 OR $3 = 'admin')",
      [assessment_id, teacher_id, req.user.role]
    );

    if (assessmentCheck.rows.length === 0) {
      return errorResponse(res, "Assessment not found or unauthorized", 404);
    }

    await client.query("BEGIN");

    const createdQuestions = [];

    for (const q of questions) {
      const { question_text, option_a, option_b, option_c, option_d, correct_option } = q;

      if (!question_text || !option_a || !option_b || !option_c || !option_d || !correct_option) {
        await client.query("ROLLBACK");
        return errorResponse(res, "All question fields are required", 400);
      }

      if (!["A", "B", "C", "D"].includes(correct_option)) {
        await client.query("ROLLBACK");
        return errorResponse(res, "correct_option must be A, B, C, or D", 400);
      }

      const result = await client.query(
        `INSERT INTO questions (assessment_id, question_text, option_a, option_b, option_c, option_d, correct_option)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [assessment_id, question_text, option_a, option_b, option_c, option_d, correct_option]
      );

      createdQuestions.push(result.rows[0]);
    }

    await client.query("COMMIT");

    successResponse(res, {
      count: createdQuestions.length,
      questions: createdQuestions,
    }, "Questions created successfully", 201);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Bulk create questions error:", error);
    errorResponse(res, "Failed to create questions", 500);
  } finally {
    client.release();
  }
};
