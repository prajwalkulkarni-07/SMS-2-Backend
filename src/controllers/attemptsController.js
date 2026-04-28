import pool from "../config/db.js";
import { successResponse, errorResponse } from "../utils/response.js";

// Get all attempts
export const getAllAttempts = async (req, res) => {
  try {
    const { assessment_id, student_id, created_by, class_id } = req.query;

    let query = `
            SELECT saa.id, saa.student_id, saa.assessment_id, saa.score, saa.submitted_at,
              u.name as student_name,
              a.title as assessment_title,
              a.subject_id,
              s.name as subject_name,
              qsum.total_marks,
              cls.class_id,
              cls.standard,
              cls.section
      FROM student_assessment_attempts saa
      INNER JOIN users u ON saa.student_id = u.id
      INNER JOIN assessments a ON saa.assessment_id = a.id
      INNER JOIN subjects s ON a.subject_id = s.id
            LEFT JOIN (
         SELECT assessment_id, SUM(marks) AS total_marks
         FROM questions
         GROUP BY assessment_id
            ) qsum ON qsum.assessment_id = saa.assessment_id
      LEFT JOIN LATERAL (
        SELECT ac.class_id, c.standard, c.section
        FROM assessment_classes ac
        INNER JOIN student_classes sc ON sc.class_id = ac.class_id AND sc.student_id = saa.student_id
        INNER JOIN student_subjects ss ON ss.student_id = saa.student_id AND ss.class_id = ac.class_id AND ss.subject_id = a.subject_id
        INNER JOIN classes c ON c.id = ac.class_id
        WHERE ac.assessment_id = saa.assessment_id
        ORDER BY sc.academic_year DESC
        LIMIT 1
      ) cls ON TRUE
      WHERE 1=1`;

    const params = [];

    if (assessment_id) {
      params.push(assessment_id);
      query += ` AND saa.assessment_id = $${params.length}`;
    }

    if (student_id) {
      params.push(student_id);
      query += ` AND saa.student_id = $${params.length}`;
    }

    if (created_by) {
      params.push(created_by);
      query += ` AND a.created_by = $${params.length}`;
    }

    if (class_id) {
      params.push(class_id);
      query += ` AND cls.class_id = $${params.length}`;
    }

    query += " ORDER BY saa.submitted_at DESC";

    const result = await pool.query(query, params);

    successResponse(res, result.rows, "Attempts fetched successfully");
  } catch (error) {
    console.error("Get all attempts error:", error);
    errorResponse(res, "Failed to fetch attempts", 500);
  }
};

// Get attempt by ID
export const getAttemptById = async (req, res) => {
  try {
    const { id } = req.params;
    const { include_answers } = req.query;

    const result = await pool.query(
      `SELECT saa.id, saa.student_id, saa.assessment_id, saa.score, saa.submitted_at,
              u.name as student_name,
              a.title as assessment_title, a.total_marks,
              s.name as subject_name
       FROM student_assessment_attempts saa
       INNER JOIN users u ON saa.student_id = u.id
       INNER JOIN assessments a ON saa.assessment_id = a.id
       INNER JOIN subjects s ON a.subject_id = s.id
       WHERE saa.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "Attempt not found", 404);
    }

    const attempt = result.rows[0];

    // Include student answers if requested
    if (include_answers === "true") {
      const answersResult = await pool.query(
        `SELECT sa.id, sa.question_id, sa.selected_option,
                q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option,
                CASE WHEN sa.selected_option = q.correct_option THEN true ELSE false END as is_correct
         FROM student_answers sa
         INNER JOIN questions q ON sa.question_id = q.id
         WHERE sa.attempt_id = $1
         ORDER BY sa.question_id`,
        [id]
      );
      attempt.answers = answersResult.rows;
    }

    successResponse(res, attempt, "Attempt fetched successfully");
  } catch (error) {
    console.error("Get attempt by ID error:", error);
    errorResponse(res, "Failed to fetch attempt", 500);
  }
};

// Submit assessment attempt (Student only)
export const submitAttempt = async (req, res) => {
  const client = await pool.connect();
  try {
    const { assessment_id, answers } = req.body;

    // Validation
    if (!assessment_id || !answers || !Array.isArray(answers) || answers.length === 0) {
      return errorResponse(res, "assessment_id and answers array are required", 400);
    }

    const student_id = req.user.id;

    // Ensure the student is in a class targeted by the assessment AND takes the subject for that class
    const eligibleClass = await pool.query(
      `SELECT ac.class_id
       FROM assessment_classes ac
       INNER JOIN assessments a ON a.id = ac.assessment_id
       INNER JOIN student_classes sc ON sc.class_id = ac.class_id AND sc.student_id = $1
       INNER JOIN student_subjects ss ON ss.student_id = $1 AND ss.class_id = ac.class_id AND ss.subject_id = a.subject_id
       WHERE ac.assessment_id = $2
       ORDER BY sc.academic_year DESC
       LIMIT 1`,
      [student_id, assessment_id]
    );

    if (eligibleClass.rows.length === 0) {
      return errorResponse(res, "This assessment is not assigned to your subject/class", 403);
    }

    // Check if student has already attempted this assessment
    const existingAttempt = await pool.query(
      "SELECT id FROM student_assessment_attempts WHERE student_id = $1 AND assessment_id = $2",
      [student_id, assessment_id]
    );

    if (existingAttempt.rows.length > 0) {
      return errorResponse(res, "You have already attempted this assessment", 409);
    }

    await client.query("BEGIN");

    // Get all questions with correct answers
    const questionsResult = await client.query(
      "SELECT id, correct_option, marks FROM questions WHERE assessment_id = $1",
      [assessment_id]
    );

    const questionsMap = {};
    let totalMarks = 0;
    questionsResult.rows.forEach((q) => {
      questionsMap[q.id] = { correct_option: q.correct_option, marks: Number(q.marks) || 0 };
      totalMarks += Number(q.marks) || 0;
    });

    // Calculate score
    let score = 0;

    for (const answer of answers) {
      const { question_id, selected_option } = answer;

      if (!question_id || !selected_option) {
        await client.query("ROLLBACK");
        return errorResponse(res, "Each answer must have question_id and selected_option", 400);
      }

      if (!["A", "B", "C", "D"].includes(selected_option)) {
        await client.query("ROLLBACK");
        return errorResponse(res, "selected_option must be A, B, C, or D", 400);
      }

      const qinfo = questionsMap[question_id];
      if (!qinfo) {
        await client.query("ROLLBACK");
        return errorResponse(res, "Invalid question in answers", 400);
      }

      if (qinfo.correct_option === selected_option) {
        score += qinfo.marks;
      }
    }

    // Round score to 2 decimal places
    score = Math.round(score * 100) / 100;

    // Create attempt record
    const attemptResult = await client.query(
      `INSERT INTO student_assessment_attempts (student_id, assessment_id, score, submitted_at)
       VALUES ($1, $2, $3, NOW())
       RETURNING *`,
      [student_id, assessment_id, score]
    );

    const attempt = attemptResult.rows[0];

    // Save student answers
    for (const answer of answers) {
      const { question_id, selected_option } = answer;

      await client.query(
        `INSERT INTO student_answers (attempt_id, question_id, selected_option)
         VALUES ($1, $2, $3)`,
        [attempt.id, question_id, selected_option]
      );
    }

    await client.query("COMMIT");

    successResponse(res, {
      attempt_id: attempt.id,
      score: attempt.score,
      total_marks: totalMarks,
      percentage: totalMarks > 0 ? ((score / totalMarks) * 100).toFixed(2) : "0.00",
    }, "Assessment submitted successfully", 201);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Submit attempt error:", error);
    errorResponse(res, "Failed to submit assessment", 500);
  } finally {
    client.release();
  }
};

// Get my attempts (Student only)
export const getMyAttempts = async (req, res) => {
  try {
    // Get student (user) id and latest enrollment
    const enrollmentResult = await pool.query(
      "SELECT sc.student_id AS id FROM student_classes sc WHERE sc.student_id = $1 ORDER BY sc.academic_year DESC LIMIT 1",
      [req.user.id]
    );

    if (enrollmentResult.rows.length === 0) {
      return errorResponse(res, "Student enrollment not found", 404);
    }

    const student_id = enrollmentResult.rows[0].id;

    const result = await pool.query(
            `SELECT saa.id,
              saa.assessment_id,
              saa.score,
              saa.submitted_at,
              a.title AS assessment_title,
              a.subject_id,
              s.name AS subject_name,
              COALESCE(qsum.total_marks, 0) AS total_marks,
              CASE WHEN COALESCE(qsum.total_marks, 0) > 0
             THEN ROUND((saa.score::numeric / qsum.total_marks::numeric) * 100, 2)
             ELSE 0 END AS percentage
       FROM student_assessment_attempts saa
       INNER JOIN assessments a ON saa.assessment_id = a.id
       INNER JOIN subjects s ON a.subject_id = s.id
       LEFT JOIN (
         SELECT assessment_id, SUM(marks) AS total_marks
         FROM questions
         GROUP BY assessment_id
       ) qsum ON qsum.assessment_id = saa.assessment_id
       WHERE saa.student_id = $1
       ORDER BY saa.submitted_at DESC`,
      [student_id]
    );

    successResponse(res, result.rows, "Attempts fetched successfully");
  } catch (error) {
    console.error("Get my attempts error:", error);
    errorResponse(res, "Failed to fetch attempts", 500);
  }
};

// Delete attempt (Admin only)
export const deleteAttempt = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    await client.query("BEGIN");

    // Delete student answers first (due to foreign key)
    await client.query("DELETE FROM student_answers WHERE attempt_id = $1", [id]);

    // Delete attempt
    const result = await client.query(
      "DELETE FROM student_assessment_attempts WHERE id = $1 RETURNING *",
      [id]
    );

    if (result.rows.length === 0) {
      await client.query("ROLLBACK");
      return errorResponse(res, "Attempt not found", 404);
    }

    await client.query("COMMIT");

    successResponse(res, null, "Attempt deleted successfully");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Delete attempt error:", error);
    errorResponse(res, "Failed to delete attempt", 500);
  } finally {
    client.release();
  }
};

// Get detailed attempt review (with correct/incorrect answers)
export const getAttemptReview = async (req, res) => {
  try {
    const { id } = req.params;

    // Get attempt details
    const attemptResult = await pool.query(
      `SELECT saa.id, saa.student_id, saa.assessment_id, saa.score, saa.submitted_at,
              u.id as user_id, u.name as student_name,
              a.title as assessment_title,
              a.subject_id,
              s.name as subject_name,
              COALESCE(qsum.total_marks, 0) AS total_marks
       FROM student_assessment_attempts saa
       INNER JOIN users u ON saa.student_id = u.id
       INNER JOIN assessments a ON saa.assessment_id = a.id
       INNER JOIN subjects s ON a.subject_id = s.id
       LEFT JOIN (
         SELECT assessment_id, SUM(marks) AS total_marks
         FROM questions
         GROUP BY assessment_id
       ) qsum ON qsum.assessment_id = a.id
       WHERE saa.id = $1`,
      [id]
    );

    if (attemptResult.rows.length === 0) {
      return errorResponse(res, "Attempt not found", 404);
    }

    const attempt = attemptResult.rows[0];

    // Check authorization: student can only view their own, teachers can view all
    if (req.user.role === "student" && attempt.user_id !== req.user.id) {
      return errorResponse(res, "Unauthorized to view this attempt", 403);
    }

    // Get student answers with question details
    const answersResult = await pool.query(
            `SELECT sa.id, sa.question_id, sa.selected_option,
              q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option, q.marks,
              CASE WHEN sa.selected_option = q.correct_option THEN true ELSE false END as is_correct
       FROM student_answers sa
       INNER JOIN questions q ON sa.question_id = q.id
       WHERE sa.attempt_id = $1
       ORDER BY sa.question_id`,
      [id]
    );

    attempt.answers = answersResult.rows;

    // Calculate statistics
    const totalQuestions = answersResult.rows.length;
    const correctAnswers = answersResult.rows.filter(a => a.is_correct).length;
    const incorrectAnswers = totalQuestions - correctAnswers;

    attempt.statistics = {
      total_questions: totalQuestions,
      correct_answers: correctAnswers,
      incorrect_answers: incorrectAnswers,
      percentage: attempt.total_marks > 0 ? ((attempt.score / attempt.total_marks) * 100).toFixed(2) : "0.00",
    };

    successResponse(res, attempt, "Attempt review fetched successfully");
  } catch (error) {
    console.error("Get attempt review error:", error);
    errorResponse(res, "Failed to fetch attempt review", 500);
  }
};
