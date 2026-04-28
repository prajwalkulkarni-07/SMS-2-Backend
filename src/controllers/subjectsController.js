import pool from "../config/db.js";
import { successResponse, errorResponse } from "../utils/response.js";

// Get all subjects
export const getAllSubjects = async (req, res) => {
  try {
    const query = `
      SELECT s.id, s.name, s.created_at,
             COUNT(DISTINCT ta.id) as assignment_count
      FROM subjects s
      LEFT JOIN teacher_assignments ta ON s.id = ta.subject_id
      GROUP BY s.id, s.name, s.created_at
      ORDER BY s.name`;

    const result = await pool.query(query);

    successResponse(res, result.rows, "Subjects fetched successfully");
  } catch (error) {
    console.error("Get all subjects error:", error);
    errorResponse(res, "Failed to fetch subjects", 500);
  }
};

// Get subject by ID
export const getSubjectById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT s.id, s.name, s.created_at,
              COUNT(DISTINCT ta.id) as assignment_count
       FROM subjects s
       LEFT JOIN teacher_assignments ta ON s.id = ta.subject_id
       WHERE s.id = $1
       GROUP BY s.id, s.name, s.created_at`,
      [id]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "Subject not found", 404);
    }

    const subject = result.rows[0];

    // Get teacher assignments for this subject
    const assignmentsResult = await pool.query(
      `SELECT ta.id, ta.teacher_id, ta.class_id,
              u.name as teacher_name, c.name as class_name
       FROM teacher_assignments ta
       INNER JOIN users u ON ta.teacher_id = u.id
       INNER JOIN classes c ON ta.class_id = c.id
       WHERE ta.subject_id = $1
       ORDER BY c.name, u.name`,
      [id]
    );

    subject.assignments = assignmentsResult.rows;

    successResponse(res, subject, "Subject fetched successfully");
  } catch (error) {
    console.error("Get subject by ID error:", error);
    errorResponse(res, "Failed to fetch subject", 500);
  }
};

// Create subject (Admin only)
export const createSubject = async (req, res) => {
  try {
    const { name } = req.body;

    // Validation
    if (!name) {
      return errorResponse(res, "Subject name is required", 400);
    }

    // Check for duplicate subject name
    const duplicateCheck = await pool.query(
      "SELECT id FROM subjects WHERE name = $1",
      [name]
    );

    if (duplicateCheck.rows.length > 0) {
      return errorResponse(res, "Subject with this name already exists", 409);
    }

    const result = await pool.query(
      `INSERT INTO subjects (name, created_at)
       VALUES ($1, NOW())
       RETURNING *`,
      [name]
    );

    successResponse(res, result.rows[0], "Subject created successfully", 201);
  } catch (error) {
    console.error("Create subject error:", error);
    errorResponse(res, "Failed to create subject", 500);
  }
};

// Update subject (Admin only)
export const updateSubject = async (req, res) => {
  try {
    const { id } = req.params;
    const { name } = req.body;

    // Check if subject exists
    const existingSubject = await pool.query(
      "SELECT id FROM subjects WHERE id = $1",
      [id]
    );

    if (existingSubject.rows.length === 0) {
      return errorResponse(res, "Subject not found", 404);
    }

    // Check for duplicate name
    if (name) {
      const duplicateCheck = await pool.query(
        "SELECT id FROM subjects WHERE name = $1 AND id != $2",
        [name, id]
      );

      if (duplicateCheck.rows.length > 0) {
        return errorResponse(res, "Subject with this name already exists", 409);
      }
    }

    const result = await pool.query(
      `UPDATE subjects 
       SET name = COALESCE($1, name)
       WHERE id = $2
       RETURNING *`,
      [name, id]
    );

    successResponse(res, result.rows[0], "Subject updated successfully");
  } catch (error) {
    console.error("Update subject error:", error);
    errorResponse(res, "Failed to update subject", 500);
  }
};

// Delete subject (Admin only)
export const deleteSubject = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if subject has any teacher assignments
    const assignmentsCheck = await pool.query(
      "SELECT COUNT(*) as count FROM teacher_assignments WHERE subject_id = $1",
      [id]
    );

    if (parseInt(assignmentsCheck.rows[0].count) > 0) {
      return errorResponse(res, "Cannot delete subject with active assignments", 400);
    }

    // Delete subject (CASCADE will handle tests via ON DELETE CASCADE)
    const result = await pool.query(
      "DELETE FROM subjects WHERE id = $1 RETURNING *",
      [id]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "Subject not found", 404);
    }

    successResponse(res, null, "Subject deleted successfully");
  } catch (error) {
    console.error("Delete subject error:", error);
    errorResponse(res, "Failed to delete subject", 500);
  }
};
