import pool from "./db.js";
import dotenv from "dotenv";
import bcrypt from "bcrypt";

dotenv.config();

const schema = `
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Drop existing tables if they exist (Order matters due to foreign keys)
DROP TABLE IF EXISTS marks CASCADE;
DROP TABLE IF EXISTS assessments CASCADE;
DROP TABLE IF EXISTS student_profiles CASCADE;
DROP TABLE IF EXISTS teacher_allocations CASCADE;
DROP TABLE IF EXISTS subjects CASCADE;
DROP TABLE IF EXISTS sections CASCADE;
DROP TABLE IF EXISTS classes CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- 1. USERS (Base table for Admin, Teachers, Students)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('admin', 'teacher', 'student')),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. CLASSES (e.g., Class 10, Class 11)
CREATE TABLE classes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(50) NOT NULL UNIQUE, -- "Grade 10"
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. SECTIONS (e.g., 10-A, 10-B)
CREATE TABLE sections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(10) NOT NULL, -- "A"
    class_id UUID REFERENCES classes(id) ON DELETE CASCADE,
    class_teacher_id UUID REFERENCES users(id), -- The main teacher for this section
    UNIQUE(class_id, name)
);

-- 4. SUBJECTS (Global list, e.g., Mathematics, Physics)
CREATE TABLE subjects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(20) UNIQUE
);

-- 5. TEACHER ALLOCATIONS (Who teaches what to whom?)
CREATE TABLE teacher_allocations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    teacher_id UUID REFERENCES users(id) ON DELETE CASCADE,
    subject_id UUID REFERENCES subjects(id) ON DELETE CASCADE,
    section_id UUID REFERENCES sections(id) ON DELETE CASCADE,
    UNIQUE(subject_id, section_id) -- Only one teacher per subject per section
);

-- 6. STUDENT PROFILES (Links student user to a specific section)
CREATE TABLE student_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    section_id UUID REFERENCES sections(id),
    roll_number VARCHAR(20),
    parent_phone VARCHAR(20)
);

-- 7. ASSESSMENTS (Tests/Exams)
CREATE TABLE assessments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) CHECK (type IN ('exam', 'quiz', 'assignment')),
    subject_id UUID REFERENCES subjects(id),
    teacher_id UUID REFERENCES users(id), -- Creator
    section_ids UUID[], -- Array of Section IDs (Can assign to multiple sections)
    max_marks INTEGER NOT NULL,
    date TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 8. MARKS (Results)
CREATE TABLE marks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    assessment_id UUID REFERENCES assessments(id) ON DELETE CASCADE,
    student_id UUID REFERENCES users(id) ON DELETE CASCADE,
    score DECIMAL(5,2),
    remarks TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(assessment_id, student_id)
);
`;

async function setupDatabase() {
  try {
    console.log("🔄 Starting database restructuring...");
    
    // 1. Run Schema
    await pool.query(schema);
    console.log("✅ Tables created successfully.");

    // 2. Create Default Admin
    const hashedPassword = await bcrypt.hash("admin123", 10);
    await pool.query(
      `INSERT INTO users (name, email, password, role) 
       VALUES ($1, $2, $3, $4)`,
      ["Admin User", "admin@school.com", hashedPassword, "admin"]
    );
    console.log("✅ Admin user created: admin@school.com / admin123");

    console.log("🚀 Database setup complete!");
    process.exit(0);
  } catch (error) {
    console.error("❌ Error setting up database:", error);
    process.exit(1);
  }
}

setupDatabase();