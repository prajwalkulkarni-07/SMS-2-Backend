import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import pool from "../config/db.js";
import { successResponse, errorResponse } from "../utils/response.js";

// Register new user
export const register = async (req, res) => {
  return errorResponse(res, "Self registration is disabled", 403);
};

// Login
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validation
    if (!email || !password) {
      return errorResponse(res, "Email and password are required", 400);
    }

    // Find user
    const result = await pool.query(
      "SELECT id, name, email, phone, password, role, must_change_password FROM users WHERE email = $1",
      [email]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "Invalid email or password", 401);
    }

    const user = result.rows[0];

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return errorResponse(res, "Invalid email or password", 401);
    }

    // Generate token
    const token = jwt.sign(
      { userId: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    // Remove password from response
    delete user.password;

    successResponse(res, { user, token }, "Login successful");
  } catch (error) {
    console.error("Login error:", error);
    errorResponse(res, "Failed to login", 500);
  }
};

// Get current user profile
export const getProfile = async (req, res) => {
  try {
    const userId = req.user.id;

    const result = await pool.query(
      `SELECT id, name, email, phone, role, must_change_password, created_at 
       FROM users WHERE id = $1`,
      [userId]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "User not found", 404);
    }

    const user = result.rows[0];

    // Get additional info based on role
    if (user.role === "student") {
      // Get student's class info from student_classes table
      const studentClassResult = await pool.query(
        `SELECT sc.id, sc.class_id, sc.academic_year, c.name as class_name
         FROM student_classes sc
         LEFT JOIN classes c ON sc.class_id = c.id
         WHERE sc.student_id = $1`,
        [userId]
      );
      user.class_info = studentClassResult.rows[0] || null;
    } else if (user.role === "teacher") {
      // Get teacher's assignments
      const assignmentsResult = await pool.query(
        `SELECT ta.id, ta.class_id, ta.subject_id, 
                c.name as class_name, s.name as subject_name
         FROM teacher_assignments ta
         LEFT JOIN classes c ON ta.class_id = c.id
         LEFT JOIN subjects s ON ta.subject_id = s.id
         WHERE ta.teacher_id = $1`,
        [userId]
      );
      user.assignments = assignmentsResult.rows || [];
    }

    successResponse(res, user, "Profile fetched successfully");
  } catch (error) {
    console.error("Get profile error:", error);
    errorResponse(res, "Failed to fetch profile", 500);
  }
};

// Update profile
export const updateProfile = async (req, res) => {
  try {
    const userId = req.user.id;
    const { name, phone } = req.body;

    const result = await pool.query(
      `UPDATE users 
       SET name = COALESCE($1, name),
           phone = COALESCE($2, phone)
       WHERE id = $3
       RETURNING id, name, email, phone, role`,
      [name, phone, userId]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "User not found", 404);
    }

    successResponse(res, result.rows[0], "Profile updated successfully");
  } catch (error) {
    console.error("Update profile error:", error);
    errorResponse(res, "Failed to update profile", 500);
  }
};

// Change password
export const changePassword = async (req, res) => {
  try {
    const userId = req.user.id;
    const { currentPassword, newPassword } = req.body;

    if (!newPassword) {
      return errorResponse(res, "New password is required", 400);
    }

    // Get current password and password-change state
    const userResult = await pool.query(
      "SELECT password, must_change_password FROM users WHERE id = $1",
      [userId]
    );

    if (userResult.rows.length === 0) {
      return errorResponse(res, "User not found", 404);
    }

    const user = userResult.rows[0];

    // Require current password only for normal password changes.
    if (!user.must_change_password) {
      if (!currentPassword) {
        return errorResponse(res, "Current password is required", 400);
      }

      const isValid = await bcrypt.compare(currentPassword, user.password);

      if (!isValid) {
        return errorResponse(res, "Current password is incorrect", 401);
      }
    }

    // New password should not match existing password
    const sameAsOld = await bcrypt.compare(newPassword, user.password);
    if (sameAsOld) {
      return errorResponse(res, "New password cannot be the same as current password", 400);
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update password
    await pool.query(
      "UPDATE users SET password = $1, must_change_password = false WHERE id = $2",
      [hashedPassword, userId]
    );

    successResponse(res, null, "Password changed successfully");
  } catch (error) {
    console.error("Change password error:", error);
    errorResponse(res, "Failed to change password", 500);
  }
};
