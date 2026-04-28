import pool from "../config/db.js";
import { successResponse, errorResponse } from "../utils/response.js";

// Get all classes
export const getAllClasses = async (req, res) => {
  try {
    const query = `
      SELECT c.id, c.standard, c.section, 
             CONCAT(c.standard, '-', c.section) as name,
             c.class_teacher_id, c.created_at,
             u.name as class_teacher_name,
             COUNT(DISTINCT sc.student_id) as student_count,
             COUNT(DISTINCT ta.id) as subject_count
      FROM classes c
      LEFT JOIN users u ON c.class_teacher_id = u.id
      LEFT JOIN student_classes sc ON c.id = sc.class_id
      LEFT JOIN teacher_assignments ta ON c.id = ta.class_id
      GROUP BY c.id, c.standard, c.section, c.class_teacher_id, c.created_at, u.name
      ORDER BY c.standard, c.section`;

    const result = await pool.query(query);

    successResponse(res, result.rows, "Classes fetched successfully");
  } catch (error) {
    console.error("Get all classes error:", error);
    errorResponse(res, "Failed to fetch classes", 500);
  }
};

// Get class by ID
export const getClassById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT c.id, c.standard, c.section,
              CONCAT(c.standard, '-', c.section) as name,
              c.class_teacher_id, c.created_at,
              u.name as class_teacher_name,
              COUNT(DISTINCT sc.student_id) as student_count,
              COUNT(DISTINCT ta.id) as subject_count
       FROM classes c
       LEFT JOIN users u ON c.class_teacher_id = u.id
       LEFT JOIN student_classes sc ON c.id = sc.class_id
       LEFT JOIN teacher_assignments ta ON c.id = ta.class_id
       WHERE c.id = $1
       GROUP BY c.id, c.standard, c.section, c.class_teacher_id, c.created_at, u.name`,
      [id]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "Class not found", 404);
    }

    const classData = result.rows[0];

    // If teacher, ensure assignment and filter students by the teacher's subject(s) in this class
    let studentQuery = `
      SELECT sc.id, sc.student_id, sc.academic_year, u.name, u.email
      FROM student_classes sc
      INNER JOIN users u ON sc.student_id = u.id
      WHERE sc.class_id = $1
      ORDER BY u.name`;
    let studentParams = [id];

    if (req.user?.role === "teacher") {
      const assignmentRes = await pool.query(
        "SELECT subject_id FROM teacher_assignments WHERE teacher_id = $1 AND class_id = $2",
        [req.user.id, id]
      );

      if (assignmentRes.rows.length === 0) {
        return errorResponse(res, "Unauthorized for this class", 403);
      }

      const subjectIds = assignmentRes.rows.map((r) => Number(r.subject_id)).filter(Boolean);

      // Restrict students to those who take this teacher's subject(s) in this class
      studentQuery = `
        SELECT DISTINCT sc.id, sc.student_id, sc.academic_year, u.name, u.email
        FROM student_classes sc
        INNER JOIN users u ON sc.student_id = u.id
        INNER JOIN student_subjects ss ON ss.student_id = sc.student_id AND ss.class_id = sc.class_id AND ss.subject_id = ANY($2)
        WHERE sc.class_id = $1
        ORDER BY u.name`;
      studentParams = [id, subjectIds];
    }

    const studentsResult = await pool.query(studentQuery, studentParams);
    classData.students = studentsResult.rows;
    if (req.user?.role === "teacher") {
      classData.student_count = studentsResult.rowCount;
    }

    // Get teacher assignments (subjects taught in this class)
    const teacherAssignmentsResult = await pool.query(
      `SELECT ta.id, ta.teacher_id, ta.subject_id,
              u.name as teacher_name, s.name as subject_name
       FROM teacher_assignments ta
       INNER JOIN users u ON ta.teacher_id = u.id
       INNER JOIN subjects s ON ta.subject_id = s.id
       WHERE ta.class_id = $1
       ORDER BY s.name`,
      [id]
    );

    classData.teacher_assignments = teacherAssignmentsResult.rows;

    successResponse(res, classData, "Class fetched successfully");
  } catch (error) {
    console.error("Get class by ID error:", error);
    errorResponse(res, "Failed to fetch class", 500);
  }
};

// Create class (Admin only)
export const createClass = async (req, res) => {
  try {
    const { class_number, section, class_teacher_id } = req.body;

    // Validation
    if (!class_number || !section) {
      return errorResponse(res, "Class number and section are required", 400);
    }

    // Parse class_number to integer
    const standard = parseInt(class_number, 10);
    if (isNaN(standard) || standard < 1 || standard > 12) {
      return errorResponse(res, "Class number must be between 1 and 12", 400);
    }

    // Check if class with same standard and section exists
    const existingClass = await pool.query(
      "SELECT id FROM classes WHERE standard = $1 AND section = $2",
      [standard, section]
    );

    if (existingClass.rows.length > 0) {
      return errorResponse(res, "Class with this standard and section already exists", 409);
    }

    // If class_teacher_id provided, verify the user is a teacher
    if (class_teacher_id) {
      const teacherCheck = await pool.query(
        "SELECT id FROM users WHERE id = $1 AND role = 'teacher'",
        [class_teacher_id]
      );
      if (teacherCheck.rows.length === 0) {
        return errorResponse(res, "Invalid teacher ID", 400);
      }
    }

    const result = await pool.query(
      `INSERT INTO classes (standard, section, class_teacher_id, created_at)
       VALUES ($1, $2, $3, NOW())
       RETURNING *, CONCAT(standard, '-', section) as name`,
      [standard, section, class_teacher_id || null]
    );

    successResponse(res, result.rows[0], "Class created successfully", 201);
  } catch (error) {
    console.error("Create class error:", error);
    errorResponse(res, "Failed to create class", 500);
  }
};

// Update class (Admin only)
export const updateClass = async (req, res) => {
  try {
    const { id } = req.params;
    const { class_number, section, class_teacher_id } = req.body;

    // Check if class exists
    const existingClass = await pool.query(
      "SELECT id FROM classes WHERE id = $1",
      [id]
    );

    if (existingClass.rows.length === 0) {
      return errorResponse(res, "Class not found", 404);
    }

    let standard = null;
    // Parse and validate if class_number and section provided
    if (class_number && section) {
      standard = parseInt(class_number, 10);
      if (isNaN(standard) || standard < 1 || standard > 12) {
        return errorResponse(res, "Class number must be between 1 and 12", 400);
      }
      
      // Check for duplicate standard+section
      const duplicateCheck = await pool.query(
        "SELECT id FROM classes WHERE standard = $1 AND section = $2 AND id != $3",
        [standard, section, id]
      );

      if (duplicateCheck.rows.length > 0) {
        return errorResponse(res, "Class with this standard and section already exists", 409);
      }
    }

    // If class_teacher_id provided, verify the user is a teacher
    if (class_teacher_id) {
      const teacherCheck = await pool.query(
        "SELECT id FROM users WHERE id = $1 AND role = 'teacher'",
        [class_teacher_id]
      );
      if (teacherCheck.rows.length === 0) {
        return errorResponse(res, "Invalid teacher ID", 400);
      }
    }

    // Build dynamic update query
    let updateQuery = "UPDATE classes SET";
    const params = [];
    let paramCount = 1;

    if (standard && section) {
      updateQuery += ` standard = $${paramCount}, section = $${paramCount + 1}`;
      params.push(standard, section);
      paramCount += 2;
    }

    // Handle class_teacher_id explicitly - allow setting to null
    if (class_teacher_id !== undefined) {
      if (params.length > 0) updateQuery += ",";
      updateQuery += ` class_teacher_id = $${paramCount}`;
      params.push(class_teacher_id || null);
      paramCount++;
    }

    updateQuery += ` WHERE id = $${paramCount} RETURNING *, CONCAT(standard, '-', section) as name`;
    params.push(id);

    const result = await pool.query(updateQuery, params);

    successResponse(res, result.rows[0], "Class updated successfully");
  } catch (error) {
    console.error("Update class error:", error);
    errorResponse(res, "Failed to update class", 500);
  }
};

// Delete class (Admin only)
export const deleteClass = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if class has enrolled students
    const studentsCheck = await pool.query(
      "SELECT COUNT(*) as count FROM student_classes WHERE class_id = $1",
      [id]
    );

    if (parseInt(studentsCheck.rows[0].count) > 0) {
      return errorResponse(res, "Cannot delete class with enrolled students", 400);
    }

    // Delete class (CASCADE will handle teacher_assignments and test_classes)
    const result = await pool.query(
      "DELETE FROM classes WHERE id = $1 RETURNING *",
      [id]
    );

    if (result.rows.length === 0) {
      return errorResponse(res, "Class not found", 404);
    }

    successResponse(res, null, "Class deleted successfully");
  } catch (error) {
    console.error("Delete class error:", error);
    errorResponse(res, "Failed to delete class", 500);
  }
};

// Get sections by class number
export const getSectionsByClassNumber = async (req, res) => {
  try {
    const { classNumber } = req.params;

    const standard = parseInt(classNumber, 10);
    if (isNaN(standard)) {
      return errorResponse(res, "Invalid class number", 400);
    }

    // Get all classes that match the standard
    const result = await pool.query(
      `SELECT id, standard, section, class_teacher_id, created_at,
              CONCAT(standard, '-', section) as name
       FROM classes
       WHERE standard = $1
       ORDER BY section`,
      [standard]
    );

    // Map to section objects
    const sections = result.rows.map(cls => ({
      section: cls.section,
      classId: cls.id,
      className: cls.name,
      classTeacherId: cls.class_teacher_id
    }));

    successResponse(res, sections, "Sections fetched successfully");
  } catch (error) {
    console.error("Get sections by class number error:", error);
    errorResponse(res, "Failed to fetch sections", 500);
  }
};
