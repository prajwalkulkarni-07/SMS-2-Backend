import pool from "../config/db.js";
import bcrypt from "bcrypt";
import { successResponse, errorResponse } from "../utils/response.js";

const DEFAULT_USER_PASSWORD = "Password@123";

// Get all users (Admin only)
export const getAllUsers = async (req, res) => {
  try {
    const { role } = req.query;

    let query = `SELECT id, name, email, phone, role, created_at 
                 FROM users WHERE 1=1`;
    const params = [];

    if (role) {
      params.push(role);
      query += ` AND role = $${params.length}`;
    }

    query += " ORDER BY created_at DESC";

    const result = await pool.query(query, params);

    successResponse(res, result.rows, "Users fetched successfully");
  } catch (error) {
    console.error("Get all users error:", error);
    errorResponse(res, "Failed to fetch users", 500);
  }
};

// Get user by ID (Admin only)
export const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.subject_id, s.name as subject_name, u.created_at 
       FROM users u
       LEFT JOIN subjects s ON u.subject_id = s.id
       WHERE u.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "User not found", 404);
    }

    const user = result.rows[0];

    // Get additional info based on role
    if (user.role === "student") {
      const studentResult = await pool.query(
        `SELECT sc.id, sc.class_id, sc.academic_year,
                CONCAT(c.standard, '-', c.section) AS class_name,
                c.standard, c.section
         FROM student_classes sc
         LEFT JOIN classes c ON sc.class_id = c.id
         WHERE sc.student_id = $1`,
        [id]
      );
      user.enrollments = studentResult.rows || [];
    } else if (user.role === "teacher") {
      const teacherResult = await pool.query(
        `SELECT ta.id, ta.class_id, ta.subject_id, 
          CONCAT(c.standard, '-', c.section) as class_name, c.standard, c.section,
          s.name as subject_name
         FROM teacher_assignments ta
         LEFT JOIN classes c ON ta.class_id = c.id
         LEFT JOIN subjects s ON ta.subject_id = s.id
         WHERE ta.teacher_id = $1`,
        [id]
      );
      user.assignments = teacherResult.rows || [];
    }

    successResponse(res, user, "User fetched successfully");
  } catch (error) {
    console.error("Get user by ID error:", error);
    errorResponse(res, "Failed to fetch user", 500);
  }
};

// Create user (Admin only)
export const createUser = async (req, res) => {
  const client = await pool.connect();
  try {
    const { name, email, phone, role, subject_id, class_ids = [] } = req.body;

    // Validation
    if (!name || !email || !role || !phone) {
      return errorResponse(res, "Name, email, phone, and role are required", 400);
    }

    if (!["student", "teacher", "admin"].includes(role)) {
      return errorResponse(res, "Invalid role", 400);
    }

    if (role === "admin") {
      return errorResponse(res, "Creating admin users is not allowed", 403);
    }

    if (role === "teacher" && !subject_id) {
      return errorResponse(res, "subject_id is required for teachers", 400);
    }

    // Classes are optional at creation time; subject is mandatory for teachers

    // Check if email exists
    const existingUser = await pool.query(
      "SELECT id FROM users WHERE email = $1",
      [email]
    );

    if (existingUser.rows.length > 0) {
      return errorResponse(res, "Email already exists", 409);
    }

    // Hash default password
    const hashedPassword = await bcrypt.hash(DEFAULT_USER_PASSWORD, 10);

    await client.query("BEGIN");

    // Insert user
    const userResult = await client.query(
      `INSERT INTO users (name, email, password, must_change_password, phone, role, subject_id, created_at)
       VALUES ($1, $2, $3, true, $4, $5, $6, NOW())
       RETURNING id, name, email, phone, role, subject_id, must_change_password, created_at`,
      [name, email, hashedPassword, phone, role, role === "teacher" ? Number(subject_id) : null]
    );

    const user = userResult.rows[0];

    // If teacher, optionally create teacher_assignments rows when classes are provided
    if (role === "teacher" && Array.isArray(class_ids) && class_ids.length > 0) {
      const clsIds = class_ids.map(Number);
      for (const cid of clsIds) {
        await client.query(
          `INSERT INTO teacher_assignments (teacher_id, class_id, subject_id)
           VALUES ($1, $2, $3)
           ON CONFLICT (teacher_id, class_id, subject_id) DO NOTHING`,
          [user.id, cid, Number(subject_id)]
        );
      }
    }

    await client.query("COMMIT");

    successResponse(res, user, "User created successfully", 201);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Create user error:", error);
    errorResponse(res, "Failed to create user", 500);
  } finally {
    client.release();
  }
};

// Reset password (Admin only)
export const resetUserPassword = async (req, res) => {
  try {
    const { id } = req.params;

    const userResult = await pool.query(
      "SELECT id, role FROM users WHERE id = $1",
      [id]
    );

    if (userResult.rows.length === 0) {
      return errorResponse(res, "User not found", 404);
    }

    const target = userResult.rows[0];

    // Admins cannot reset other admin passwords from portal
    if (target.role === "admin") {
      return errorResponse(res, "Resetting admin passwords is not allowed from this portal", 403);
    }

    const hashedPassword = await bcrypt.hash(DEFAULT_USER_PASSWORD, 10);

    await pool.query(
      "UPDATE users SET password = $1, must_change_password = true WHERE id = $2",
      [hashedPassword, id]
    );

    successResponse(res, null, "Password reset to default successfully");
  } catch (error) {
    console.error("Reset user password error:", error);
    errorResponse(res, "Failed to reset password", 500);
  }
};

// Update user (Admin only)
export const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, phone } = req.body;

    // Check if user exists
    const existingUser = await pool.query(
      "SELECT id FROM users WHERE id = $1",
      [id]
    );

    if (existingUser.rows.length === 0) {
      return errorResponse(res, "User not found", 404);
    }

    // If email is being updated, check if it's unique
    if (email) {
      const emailCheck = await pool.query(
        "SELECT id FROM users WHERE email = $1 AND id != $2",
        [email, id]
      );

      if (emailCheck.rows.length > 0) {
        return errorResponse(res, "Email already exists", 409);
      }
    }

    const result = await pool.query(
      `UPDATE users 
       SET name = COALESCE($1, name),
           email = COALESCE($2, email),
           phone = COALESCE($3, phone)
       WHERE id = $4
       RETURNING id, name, email, phone, role, created_at`,
      [name, email, phone, id]
    );

    successResponse(res, result.rows[0], "User updated successfully");
  } catch (error) {
    console.error("Update user error:", error);
    errorResponse(res, "Failed to update user", 500);
  }
};

// Delete user (Admin only)
export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if user exists
    const userResult = await pool.query(
      "SELECT id FROM users WHERE id = $1",
      [id]
    );

    if (userResult.rows.length === 0) {
      return errorResponse(res, "User not found", 404);
    }

    const userRole = userResult.rows[0].role;
    if (userRole === "admin") {
      return errorResponse(res, "Deleting admin users is not allowed", 403);
    }

    // Delete user (CASCADE will handle related records)
    await pool.query("DELETE FROM users WHERE id = $1", [id]);

    successResponse(res, null, "User deleted successfully");
  } catch (error) {
    console.error("Delete user error:", error);
    errorResponse(res, "Failed to delete user", 500);
  }
};


