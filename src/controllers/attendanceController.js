import pool from "../config/db.js";
import { successResponse, errorResponse } from "../utils/response.js";

// Get all attendance records
export const getAllAttendance = async (req, res) => {
  try {
    const { student_id, subject_id, date, status } = req.query;

    let query = `
      SELECT a.id, a.student_id, a.subject_id, a.date, a.status, a.marked_by, a.created_at,
             u.name as student_name,
             sub.name as subject_name,
             tu.name as marked_by_name
      FROM attendance a
      INNER JOIN users u ON a.student_id = u.id
      INNER JOIN subjects sub ON a.subject_id = sub.id
      LEFT JOIN users tu ON a.marked_by = tu.id
      WHERE 1=1`;

    const params = [];

    if (student_id) {
      params.push(student_id);
      query += ` AND a.student_id = $${params.length}`;
    }

    if (subject_id) {
      params.push(subject_id);
      query += ` AND a.subject_id = $${params.length}`;
    }

    if (date) {
      params.push(date);
      query += ` AND a.date = $${params.length}`;
    }

    if (status) {
      params.push(status);
      query += ` AND a.status = $${params.length}`;
    }

    query += " ORDER BY a.date DESC, st.roll_number";

    const result = await pool.query(query, params);

    successResponse(res, result.rows, "Attendance records fetched successfully");
  } catch (error) {
    console.error("Get all attendance error:", error);
    errorResponse(res, "Failed to fetch attendance records", 500);
  }
};

// Get attendance by ID
export const getAttendanceById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT a.id, a.student_id, a.subject_id, a.date, a.status, a.marked_by, a.created_at,
              u.name as student_name,
              sub.name as subject_name,
              tu.name as marked_by_name
       FROM attendance a
       INNER JOIN users u ON a.student_id = u.id
       INNER JOIN subjects sub ON a.subject_id = sub.id
       LEFT JOIN users tu ON a.marked_by = tu.id
       WHERE a.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "Attendance record not found", 404);
    }

    successResponse(res, result.rows[0], "Attendance record fetched successfully");
  } catch (error) {
    console.error("Get attendance by ID error:", error);
    errorResponse(res, "Failed to fetch attendance record", 500);
  }
};

// Mark attendance (Teacher only)
export const markAttendance = async (req, res) => {
  try {
    const { student_id, subject_id, date, status } = req.body;

    // Validation
    if (!student_id || !subject_id || !date || !status) {
      return errorResponse(res, "student_id, subject_id, date, and status are required", 400);
    }

    if (!["present", "absent"].includes(status)) {
      return errorResponse(res, "Status must be 'present' or 'absent'", 400);
    }

    // Verify teacher is assigned to this subject (unless admin)
    if (req.user.role !== "admin") {
      const assignmentCheck = await pool.query(
        "SELECT id FROM teacher_assignments WHERE teacher_id = $1 AND subject_id = $2",
        [req.user.id, subject_id]
      );

      if (assignmentCheck.rows.length === 0) {
        return errorResponse(res, "You are not authorized to mark attendance for this subject", 403);
      }
    }

    // Check if student exists
    const studentCheck = await pool.query(
      "SELECT id FROM users WHERE id = $1 AND role = 'student'",
      [student_id]
    );

    if (studentCheck.rows.length === 0) {
      return errorResponse(res, "Student not found", 404);
    }

    // Check if attendance already marked for this student, subject, and date
    const existingAttendance = await pool.query(
      "SELECT id FROM attendance WHERE student_id = $1 AND subject_id = $2 AND date = $3",
      [student_id, subject_id, date]
    );

    if (existingAttendance.rows.length > 0) {
      return errorResponse(res, "Attendance already marked for this date", 409);
    }

    const result = await pool.query(
      `INSERT INTO attendance (student_id, subject_id, date, status, marked_by, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       RETURNING *`,
      [student_id, subject_id, date, status, req.user.id]
    );

    successResponse(res, result.rows[0], "Attendance marked successfully", 201);
  } catch (error) {
    console.error("Mark attendance error:", error);
    errorResponse(res, "Failed to mark attendance", 500);
  }
};

// Mark bulk attendance (Teacher only)
export const markBulkAttendance = async (req, res) => {
  const client = await pool.connect();
  try {
    const { subject_id, date, attendance_records } = req.body;

    // Validation
    if (!subject_id || !date || !attendance_records || !Array.isArray(attendance_records)) {
      return errorResponse(res, "subject_id, date, and attendance_records array are required", 400);
    }

    // Verify teacher is assigned to this subject (unless admin)
    if (req.user.role !== "admin") {
      const assignmentCheck = await pool.query(
        "SELECT id FROM teacher_assignments WHERE teacher_id = $1 AND subject_id = $2",
        [req.user.id, subject_id]
      );

      if (assignmentCheck.rows.length === 0) {
        return errorResponse(res, "You are not authorized to mark attendance for this subject", 403);
      }
    }

    await client.query("BEGIN");

    const insertedRecords = [];

    for (const record of attendance_records) {
      const { student_id, status } = record;

      if (!student_id || !status) {
        await client.query("ROLLBACK");
        return errorResponse(res, "Each record must have student_id and status", 400);
      }

      if (!["present", "absent"].includes(status)) {
        await client.query("ROLLBACK");
        return errorResponse(res, "Status must be 'present' or 'absent'", 400);
      }

      // Check if already marked
      const existing = await client.query(
        "SELECT id FROM attendance WHERE student_id = $1 AND subject_id = $2 AND date = $3",
        [student_id, subject_id, date]
      );

      if (existing.rows.length === 0) {
        const result = await client.query(
          `INSERT INTO attendance (student_id, subject_id, date, status, marked_by, created_at)
           VALUES ($1, $2, $3, $4, $5, NOW())
           RETURNING *`,
          [student_id, subject_id, date, status, req.user.id]
        );
        insertedRecords.push(result.rows[0]);
      }
    }

    await client.query("COMMIT");

    successResponse(res, {
      marked_count: insertedRecords.length,
      records: insertedRecords,
    }, "Bulk attendance marked successfully", 201);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Mark bulk attendance error:", error);
    errorResponse(res, "Failed to mark bulk attendance", 500);
  } finally {
    client.release();
  }
};

// Update attendance (Teacher only)
export const updateAttendance = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status || !["present", "absent"].includes(status)) {
      return errorResponse(res, "Valid status ('present' or 'absent') is required", 400);
    }

    // Check if attendance record exists and verify authorization
    const attendanceCheck = await pool.query(
      `SELECT a.id FROM attendance a
       INNER JOIN teacher_assignments ta ON a.subject_id = ta.subject_id
       WHERE a.id = $1 AND (ta.teacher_id = $2 OR $3 = 'admin')`,
      [id, req.user.id, req.user.role]
    );

    if (attendanceCheck.rows.length === 0) {
      return errorResponse(res, "Attendance record not found or unauthorized", 404);
    }

    const result = await pool.query(
      `UPDATE attendance 
       SET status = $1
       WHERE id = $2
       RETURNING *`,
      [status, id]
    );

    successResponse(res, result.rows[0], "Attendance updated successfully");
  } catch (error) {
    console.error("Update attendance error:", error);
    errorResponse(res, "Failed to update attendance", 500);
  }
};

// Delete attendance (Admin or Teacher who marked it)
export const deleteAttendance = async (req, res) => {
  try {
    const { id } = req.params;

    // Delete (only if admin or the teacher who marked it)
    let query = "DELETE FROM attendance WHERE id = $1";
    const params = [id];

    if (req.user.role !== "admin") {
      query += " AND marked_by = $2";
      params.push(req.user.id);
    }

    query += " RETURNING *";

    const result = await pool.query(query, params);

    if (result.rows.length === 0) {
      return errorResponse(res, "Attendance record not found or unauthorized", 404);
    }

    successResponse(res, null, "Attendance deleted successfully");
  } catch (error) {
    console.error("Delete attendance error:", error);
    errorResponse(res, "Failed to delete attendance", 500);
  }
};

// Get attendance statistics
export const getAttendanceStatistics = async (req, res) => {
  try {
    const { subject_id, class_id, start_date, end_date } = req.query;

    let query = `
      SELECT u.id as student_id, u.name as student_name,
             COUNT(*) as total_days,
             SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) as present_days,
             SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) as absent_days,
             ROUND((SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END)::numeric / COUNT(*)::numeric) * 100, 2) as attendance_percentage
      FROM users u
      INNER JOIN attendance a ON u.id = a.student_id
      INNER JOIN subjects sub ON a.subject_id = sub.id
      WHERE u.role = 'student'`;

    const params = [];

    if (subject_id) {
      params.push(subject_id);
      query += ` AND a.subject_id = $${params.length}`;
    }

    if (class_id) {
      params.push(class_id);
      query += ` AND EXISTS (
        SELECT 1 FROM student_classes sc 
        WHERE sc.student_id = u.id AND sc.class_id = $${params.length}
      )`;
    }

    if (start_date) {
      params.push(start_date);
      query += ` AND a.date >= $${params.length}`;
    }

    if (end_date) {
      params.push(end_date);
      query += ` AND a.date <= $${params.length}`;
    }

    query += `
      GROUP BY st.id, u.name, st.roll_number
      ORDER BY st.roll_number`;

    const result = await pool.query(query, params);

    successResponse(res, result.rows, "Attendance statistics fetched successfully");
  } catch (error) {
    console.error("Get attendance statistics error:", error);
    errorResponse(res, "Failed to fetch attendance statistics", 500);
  }
};
