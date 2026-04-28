-- School Management System Database Schema
-- PostgreSQL Database Setup Script
-- Matches actual Neon database structure

-- Drop tables if they exist (in reverse order of dependencies)
DROP TABLE IF EXISTS test_attempts CASCADE;
DROP TABLE IF EXISTS test_classes CASCADE;
DROP TABLE IF EXISTS tests CASCADE;
DROP TABLE IF EXISTS exam_mark_entries CASCADE;
DROP TABLE IF EXISTS exam_marksheets CASCADE;
DROP TABLE IF EXISTS questions CASCADE;
DROP TABLE IF EXISTS student_answers CASCADE;
DROP TABLE IF EXISTS student_assessment_attempts CASCADE;
DROP TABLE IF EXISTS assessment_classes CASCADE;
DROP TABLE IF EXISTS assessments CASCADE;
DROP TABLE IF EXISTS teacher_assignments CASCADE;
DROP TABLE IF EXISTS student_classes CASCADE;
DROP TABLE IF EXISTS subjects CASCADE;
DROP TABLE IF EXISTS classes CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- 1. Users Table (unified for all roles: student, teacher, admin)
CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password TEXT NOT NULL,
    must_change_password BOOLEAN NOT NULL DEFAULT true,
    role VARCHAR(20) NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
    phone VARCHAR(20),
    subject_id BIGINT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Classes Table (standard + section model)
CREATE TABLE classes (
    id BIGSERIAL PRIMARY KEY,
    standard INTEGER NOT NULL,
    section VARCHAR(10) NOT NULL,
    class_teacher_id BIGINT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_standard_section UNIQUE(standard, section)
);

-- 3. Student Classes (student enrollments with academic year)
CREATE TABLE student_classes (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL,
    class_id BIGINT NOT NULL,
    academic_year VARCHAR(20) NOT NULL,
    CONSTRAINT unique_student_academic_year UNIQUE(student_id, academic_year)
);

-- 4. Subjects Table
CREATE TABLE subjects (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. Assessments Table
CREATE TABLE assessments (
    id BIGSERIAL PRIMARY KEY,
    subject_id BIGINT NOT NULL,
    title VARCHAR(200) NOT NULL,
    created_by BIGINT NOT NULL,
        scheduled_date DATE NOT NULL,
        start_time TIME NOT NULL,
        end_time TIME NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Enforce 30-minute window and ordering
ALTER TABLE assessments
    ADD CONSTRAINT assessments_time_window_chk
    CHECK (end_time > start_time AND (end_time - start_time) <= INTERVAL '30 minutes');

-- 6. Questions Table
CREATE TABLE questions (
    id BIGSERIAL PRIMARY KEY,
    assessment_id BIGINT NOT NULL,
    question_text TEXT NOT NULL,
    option_a TEXT NOT NULL,
    option_b TEXT NOT NULL,
    option_c TEXT NOT NULL,
    option_d TEXT NOT NULL,
    correct_option VARCHAR(1) NOT NULL CHECK (correct_option IN ('A', 'B', 'C', 'D')),
    marks INTEGER NOT NULL DEFAULT 0 CHECK (marks >= 0)
);

-- 6b. Student assessment attempts
CREATE TABLE student_assessment_attempts (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assessment_id BIGINT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
    score NUMERIC(10,2),
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_student_assessment UNIQUE(student_id, assessment_id)
);

-- 6c. Student answers
CREATE TABLE student_answers (
    id BIGSERIAL PRIMARY KEY,
    attempt_id BIGINT NOT NULL REFERENCES student_assessment_attempts(id) ON DELETE CASCADE,
    question_id BIGINT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    selected_option VARCHAR(1) NOT NULL CHECK (selected_option IN ('A', 'B', 'C', 'D'))
);
-- 7. Teacher Assignments (teacher teaches subject to class)
CREATE TABLE teacher_assignments (
    id BIGSERIAL PRIMARY KEY,
    teacher_id BIGINT NOT NULL,
    class_id BIGINT NOT NULL,
    subject_id BIGINT NOT NULL,
    CONSTRAINT teacher_assignments_teacher_id_class_id_subject_id_key UNIQUE(teacher_id, class_id, subject_id)
);

-- 8. Assessment Classes (target classes per assessment)
CREATE TABLE assessment_classes (
    id BIGSERIAL PRIMARY KEY,
    assessment_id BIGINT NOT NULL,
    class_id BIGINT NOT NULL,
    CONSTRAINT assessment_classes_assessment_id_class_id_key UNIQUE(assessment_id, class_id)
);

-- 8. Tests Table
CREATE TABLE tests (
    id BIGSERIAL PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    subject_id BIGINT NOT NULL,
    created_by BIGINT NOT NULL,
    total_marks INTEGER NOT NULL,
    time_limit INTEGER NOT NULL,
    passing_percentage INTEGER DEFAULT 40,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 9. Test Classes (tests assigned to classes)
CREATE TABLE test_classes (
    id BIGSERIAL PRIMARY KEY,
    test_id BIGINT NOT NULL,
    class_id BIGINT NOT NULL,
    CONSTRAINT test_classes_test_id_class_id_key UNIQUE(test_id, class_id)
);

-- 10. Test Attempts (student test submissions)
CREATE TABLE test_attempts (
    id BIGSERIAL PRIMARY KEY,
    test_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    score INTEGER,
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    CONSTRAINT test_attempts_test_id_student_id_key UNIQUE(test_id, student_id)
);

-- 11. student subjects table
CREATE TABLE student_subjects (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    academic_year VARCHAR(20) NOT NULL,
    subject_id BIGINT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    CONSTRAINT unique_student_year_subject UNIQUE(student_id, academic_year, subject_id)
);

-- 12. Exam marksheets (class & subject-wise marks upload by teacher)
CREATE TABLE exam_marksheets (
    id BIGSERIAL PRIMARY KEY,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    subject_id BIGINT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    exam_type VARCHAR(30) NOT NULL CHECK (exam_type IN (
        'Periodic Test 1',
        'Periodic Test 2',
        'Mid Term Exam',
        'Periodic Test 3',
        'Periodic Test 4',
        'End Term Exam'
    )),
    max_marks NUMERIC(10,2) NOT NULL CHECK (max_marks > 0),
    uploaded_by BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_class_subject_exam_type UNIQUE(class_id, subject_id, exam_type)
);

-- 13. Exam mark entries (student-wise marks per marksheet)
CREATE TABLE exam_mark_entries (
    id BIGSERIAL PRIMARY KEY,

    marksheet_id BIGINT NOT NULL REFERENCES exam_marksheets(id) ON DELETE CASCADE,
    student_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    obtained_marks NUMERIC(10,2),
    theory_marks NUMERIC(10,2),
    lab_marks NUMERIC(10,2),

    CONSTRAINT unique_marksheet_student 
        UNIQUE(marksheet_id, student_id),

    -- Optional safety constraint
    CONSTRAINT chk_marks_valid CHECK (
        obtained_marks IS NULL OR obtained_marks >= 0
    )
);


-- Add Foreign Keys
ALTER TABLE classes ADD CONSTRAINT classes_class_teacher_id_fkey FOREIGN KEY (class_teacher_id) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE student_classes ADD CONSTRAINT student_classes_student_id_fkey FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE student_classes ADD CONSTRAINT student_classes_class_id_fkey FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE;
ALTER TABLE assessments ADD CONSTRAINT assessments_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE;
ALTER TABLE assessments ADD CONSTRAINT assessments_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE assessment_classes ADD CONSTRAINT assessment_classes_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES assessments(id) ON DELETE CASCADE;
ALTER TABLE assessment_classes ADD CONSTRAINT assessment_classes_class_id_fkey FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE;
ALTER TABLE questions ADD CONSTRAINT questions_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES assessments(id) ON DELETE CASCADE;
ALTER TABLE teacher_assignments ADD CONSTRAINT teacher_assignments_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE teacher_assignments ADD CONSTRAINT teacher_assignments_class_id_fkey FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE;
ALTER TABLE teacher_assignments ADD CONSTRAINT teacher_assignments_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE;
ALTER TABLE users ADD CONSTRAINT users_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL;
ALTER TABLE tests ADD CONSTRAINT tests_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE;
ALTER TABLE tests ADD CONSTRAINT tests_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE test_classes ADD CONSTRAINT test_classes_test_id_fkey FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE CASCADE;
ALTER TABLE test_classes ADD CONSTRAINT test_classes_class_id_fkey FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE;
ALTER TABLE test_attempts ADD CONSTRAINT test_attempts_test_id_fkey FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE CASCADE;
ALTER TABLE test_attempts ADD CONSTRAINT test_attempts_student_id_fkey FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE;

-- Create Indexes for better performance
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_subject ON users(subject_id);
CREATE INDEX idx_classes_class_teacher ON classes(class_teacher_id);
CREATE INDEX idx_assessments_subject ON assessments(subject_id);
CREATE INDEX idx_assessments_created_by ON assessments(created_by);
CREATE INDEX idx_assessment_classes_assessment ON assessment_classes(assessment_id);
CREATE INDEX idx_assessment_classes_class ON assessment_classes(class_id);
CREATE INDEX idx_questions_assessment ON questions(assessment_id);
CREATE INDEX idx_student_assessment_attempts_student ON student_assessment_attempts(student_id);
CREATE INDEX idx_student_assessment_attempts_assessment ON student_assessment_attempts(assessment_id);
CREATE INDEX idx_student_answers_attempt ON student_answers(attempt_id);
CREATE INDEX idx_teacher_assignments_teacher ON teacher_assignments(teacher_id);
CREATE INDEX idx_teacher_assignments_class ON teacher_assignments(class_id);
CREATE INDEX idx_tests_subject ON tests(subject_id);
CREATE INDEX idx_test_attempts_student ON test_attempts(student_id);
CREATE INDEX idx_student_subjects_student ON student_subjects(student_id);
CREATE INDEX idx_exam_marksheets_class ON exam_marksheets(class_id);
CREATE INDEX idx_exam_marksheets_subject ON exam_marksheets(subject_id);
CREATE INDEX idx_exam_marksheets_exam_type ON exam_marksheets(exam_type);
CREATE INDEX idx_exam_mark_entries_marksheet ON exam_mark_entries(marksheet_id);
CREATE INDEX idx_exam_mark_entries_student ON exam_mark_entries(student_id);

-- Display success message
DO $$
BEGIN
    RAISE NOTICE '✅ Database schema created successfully!';
    RAISE NOTICE '📋 Tables: users, classes, student_classes, subjects, teacher_assignments, tests, test_classes, test_attempts, exam_marksheets, exam_mark_entries';
    RAISE NOTICE '🔐 Use create-admin.js script to create admin user';
END $$;
