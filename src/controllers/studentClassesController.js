import pool from "../config/db.js";
import { successResponse, errorResponse } from "../utils/response.js";

// Get all student-class enrollments
export const getAllStudentClasses = async (req, res) => {
  try {
    const { class_id, student_id, academic_year } = req.query;

    let query = `
      SELECT sc.id, sc.student_id, sc.class_id, sc.academic_year,
             u.name as student_name, u.email as student_email,
             c.name as class_name
      FROM student_classes sc
      INNER JOIN users u ON sc.student_id = u.id
      LEFT JOIN classes c ON sc.class_id = c.id
      WHERE 1=1`;
    
    const params = [];

    if (class_id) {
      params.push(class_id);
      query += ` AND sc.class_id = $${params.length}`;
    }

    if (student_id) {
      params.push(student_id);
      query += ` AND sc.student_id = $${params.length}`;
    }

    if (academic_year) {
      params.push(academic_year);
      query += ` AND sc.academic_year = $${params.length}`;
    }

    query += " ORDER BY c.name, u.name";

    const result = await pool.query(query, params);

    successResponse(res, result.rows, "Student enrollments fetched successfully");
  } catch (error) {
    console.error("Get all student classes error:", error);
    errorResponse(res, "Failed to fetch student enrollments", 500);
  }
};

// Enroll student in class
export const enrollStudent = async (req, res) => {
  try {
    const { student_id, class_id, academic_year } = req.body;

    // Validation
    if (!student_id || !class_id || !academic_year) {
      return errorResponse(res, "student_id, class_id, and academic_year are required", 400);
    }

    // Check if student exists and is a student
    const studentCheck = await pool.query(
      "SELECT id FROM users WHERE id = $1 AND role = 'student'",
      [student_id]
    );

    if (studentCheck.rows.length === 0) {
      return errorResponse(res, "Invalid student ID", 400);
    }

    // Check if class exists
    const classCheck = await pool.query(
      "SELECT id FROM classes WHERE id = $1",
      [class_id]
    );

    if (classCheck.rows.length === 0) {
      return errorResponse(res, "Class not found", 404);
    }

    // Check if student is already enrolled in a class for this academic year
    const existingEnrollment = await pool.query(
      "SELECT id FROM student_classes WHERE student_id = $1 AND academic_year = $2",
      [student_id, academic_year]
    );

    if (existingEnrollment.rows.length > 0) {
      return errorResponse(res, "Student is already enrolled in a class for this academic year", 409);
    }

    const result = await pool.query(
      `INSERT INTO student_classes (student_id, class_id, academic_year)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [student_id, class_id, academic_year]
    );

    successResponse(res, result.rows[0], "Student enrolled successfully", 201);
  } catch (error) {
    console.error("Enroll student error:", error);
    if (error.code === "23505") { // Unique constraint violation
      return errorResponse(res, "Student is already enrolled in this class for this academic year", 409);
    }
    errorResponse(res, "Failed to enroll student", 500);
  }
};

// Update student enrollment
export const updateEnrollment = async (req, res) => {
  try {
    const { id } = req.params;
    const { class_id, academic_year } = req.body;

    // Check if enrollment exists
    const existingEnrollment = await pool.query(
      "SELECT student_id FROM student_classes WHERE id = $1",
      [id]
    );

    if (existingEnrollment.rows.length === 0) {
      return errorResponse(res, "Enrollment not found", 404);
    }

    // If academic year is being updated, check for conflicts
    if (academic_year) {
      const student_id = existingEnrollment.rows[0].student_id;
      const conflictCheck = await pool.query(
        "SELECT id FROM student_classes WHERE student_id = $1 AND academic_year = $2 AND id != $3",
        [student_id, academic_year, id]
      );

      if (conflictCheck.rows.length > 0) {
        return errorResponse(res, "Student already has an enrollment for this academic year", 409);
      }
    }

    const result = await pool.query(
      `UPDATE student_classes 
       SET class_id = COALESCE($1, class_id),
           academic_year = COALESCE($2, academic_year)
       WHERE id = $3
       RETURNING *`,
      [class_id, academic_year, id]
    );

    successResponse(res, result.rows[0], "Enrollment updated successfully");
  } catch (error) {
    console.error("Update enrollment error:", error);
    errorResponse(res, "Failed to update enrollment", 500);
  }
};

// Remove student from class
export const removeEnrollment = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      "DELETE FROM student_classes WHERE id = $1 RETURNING *",
      [id]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "Enrollment not found", 404);
    }

    successResponse(res, null, "Student removed from class successfully");
  } catch (error) {
    console.error("Remove enrollment error:", error);
    errorResponse(res, "Failed to remove student from class", 500);
  }
};

// Get students by class
export const getStudentsByClass = async (req, res) => {
  try {
    const { classId } = req.params;
    const { academic_year } = req.query;

    let query = `
      SELECT sc.id as enrollment_id, sc.academic_year, sc.student_id,
             u.id as user_id, u.name, u.email, u.phone
      FROM student_classes sc
      INNER JOIN users u ON sc.student_id = u.id
      WHERE sc.class_id = $1`;

    const params = [classId];

    if (academic_year) {
      params.push(academic_year);
      query += ` AND sc.academic_year = $${params.length}`;
    }

    query += " ORDER BY u.name";

    const result = await pool.query(query, params);

    successResponse(res, result.rows, "Students fetched successfully");
  } catch (error) {
    console.error("Get students by class error:", error);
    errorResponse(res, "Failed to fetch students", 500);
  }
};

// Get class by student
export const getClassByStudent = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { academic_year } = req.query;

    let query = `
      SELECT sc.id as enrollment_id, sc.academic_year,
             c.id as class_id, c.name as class_name, c.class_teacher_id,
             u.name as class_teacher_name
      FROM student_classes sc
      INNER JOIN classes c ON sc.class_id = c.id
      LEFT JOIN users u ON c.class_teacher_id = u.id
      WHERE sc.student_id = $1`;

    const params = [studentId];

    if (academic_year) {
      params.push(academic_year);
      query += ` AND sc.academic_year = $${params.length}`;
    }

    query += " ORDER BY sc.academic_year DESC";

    const result = await pool.query(query, params);

    successResponse(res, result.rows, "Class information fetched successfully");
  } catch (error) {
    console.error("Get class by student error:", error);
    errorResponse(res, "Failed to fetch class information", 500);
  }
};
