# 🏫 School Management System - Backend API

A comprehensive RESTful API for managing a school system with support for students, teachers, classes, subjects, attendance tracking, and MCQ-based assessments.

## 📋 Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Setup Instructions](#setup-instructions)
- [Database Schema](#database-schema)
- [API Endpoints](#api-endpoints)
- [Testing with Postman](#testing-with-postman)

## ✨ Features

- **Role-Based Authentication**: Admin, Teacher, and Student roles
- **User Management**: CRUD operations for all users
- **Class Management**: Create and manage classes
- **Subject Management**: Assign teachers to subjects
- **Attendance Tracking**: Mark and view attendance records
- **Assessment System**: Create MCQ tests with automatic grading
- **Student Portal**: View assessments, submit answers, and check scores
- **Teacher Portal**: Create tests, mark attendance, view student performance

## 🛠 Tech Stack

- **Node.js** & **Express.js** - Backend framework
- **PostgreSQL** - Database (Neon PostgreSQL)
- **JWT** - Authentication
- **bcrypt** - Password hashing

## 🚀 Setup Instructions

### 1. Clone and Install

```bash
cd backend
npm install
```

### 2. Environment Configuration

Create a `.env` file in the backend directory:

```env
PORT=5000
DATABASE_URL=your_neon_postgresql_connection_string
JWT_SECRET=your_secret_key_minimum_32_characters
NODE_ENV=development
```

### 3. Database Setup

Run the SQL schema file to create all tables:

```bash
# Connect to your PostgreSQL database and run:
psql -U your_username -d your_database -f database/schema.sql

# Or copy the contents of database/schema.sql and execute in your database console
```

### 4. Start the Server

```bash
# Development mode
npm run dev

# Production mode
npm start
```

Server will run on `http://localhost:5000`

## 📊 Database Schema

### Tables

1. **users** - All system users (admin, teacher, student)
2. **students** - Student-specific information
3. **teachers** - Teacher-specific information
4. **classes** - Class sections (e.g., 10-A, 11-B)
5. **subjects** - Subjects taught in classes
6. **attendance** - Daily attendance records
7. **assessments** - MCQ tests created by teachers
8. **questions** - Questions for each assessment
9. **student_assessment_attempts** - Student test submissions
10. **student_answers** - Individual answers for each attempt

## 🔌 API Endpoints

### Base URL: `http://localhost:5000/api`

---

## 🔐 Authentication Routes (`/api/auth`)

### Register User
- **POST** `/api/auth/register`
- **Body**:
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "password123",
  "phone": "1234567890",
  "dob": "2005-01-15",
  "role": "student"
}
```

### Login
- **POST** `/api/auth/login`
- **Body**:
```json
{
  "email": "john@example.com",
  "password": "password123"
}
```
- **Response**: Returns JWT token

### Get Profile
- **GET** `/api/auth/profile`
- **Headers**: `Authorization: Bearer <token>`

### Update Profile
- **PUT** `/api/auth/profile`
- **Headers**: `Authorization: Bearer <token>`
- **Body**:
```json
{
  "name": "John Updated",
  "phone": "9876543210",
  "dob": "2005-01-15"
}
```

### Change Password
- **POST** `/api/auth/change-password`
- **Headers**: `Authorization: Bearer <token>`
- **Body**:
```json
{
  "currentPassword": "oldpassword",
  "newPassword": "newpassword123"
}
```

---

## 👥 Users Routes (`/api/users`) - Admin Only

### Get All Users
- **GET** `/api/users?role=student&is_active=true`
- **Headers**: `Authorization: Bearer <admin_token>`

### Get User by ID
- **GET** `/api/users/:id`
- **Headers**: `Authorization: Bearer <admin_token>`

### Create User
- **POST** `/api/users`
- **Headers**: `Authorization: Bearer <admin_token>`
- **Body**: Same as register

### Update User
- **PUT** `/api/users/:id`
- **Headers**: `Authorization: Bearer <admin_token>`
- **Body**:
```json
{
  "name": "Updated Name",
  "email": "newemail@example.com",
  "is_active": true
}
```

### Delete User
- **DELETE** `/api/users/:id`
- **Headers**: `Authorization: Bearer <admin_token>`

### Toggle User Status
- **PATCH** `/api/users/:id/toggle-status`
- **Headers**: `Authorization: Bearer <admin_token>`

---

## 🎓 Students Routes (`/api/students`)

### Get All Students
- **GET** `/api/students?class_id=uuid`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher

### Get Student by ID
- **GET** `/api/students/:id`
- **Headers**: `Authorization: Bearer <token>`

### Update Student
- **PUT** `/api/students/:id`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher
- **Body**:
```json
{
  "class_id": "uuid",
  "roll_number": "101"
}
```

### Get Student Attendance
- **GET** `/api/students/:id/attendance?subject_id=uuid&start_date=2025-01-01&end_date=2025-12-31`
- **Headers**: `Authorization: Bearer <token>`

### Get Student Assessments
- **GET** `/api/students/:id/assessments`
- **Headers**: `Authorization: Bearer <token>`

### Get Students by Class
- **GET** `/api/students/class/:class_id`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher

---

## 👨‍🏫 Teachers Routes (`/api/teachers`)

### Get All Teachers
- **GET** `/api/teachers`
- **Headers**: `Authorization: Bearer <token>`

### Get Teacher by ID
- **GET** `/api/teachers/:id`
- **Headers**: `Authorization: Bearer <token>`

### Update Teacher
- **PUT** `/api/teachers/:id`
- **Headers**: `Authorization: Bearer <admin_token>`
- **Body**:
```json
{
  "qualification": "M.Sc. Mathematics"
}
```

### Get Teacher Subjects
- **GET** `/api/teachers/:id/subjects`
- **Headers**: `Authorization: Bearer <token>`

### Get Teacher Students
- **GET** `/api/teachers/:id/students?subject_id=uuid`
- **Headers**: `Authorization: Bearer <token>`

### Get Teacher Assessments
- **GET** `/api/teachers/:id/assessments`
- **Headers**: `Authorization: Bearer <token>`

---

## 🏫 Classes Routes (`/api/classes`)

### Get All Classes
- **GET** `/api/classes?academic_year=2025-2026`
- **Headers**: `Authorization: Bearer <token>`

### Get Class by ID
- **GET** `/api/classes/:id`
- **Headers**: `Authorization: Bearer <token>`

### Create Class
- **POST** `/api/classes`
- **Headers**: `Authorization: Bearer <admin_token>`
- **Body**:
```json
{
  "name": "10-A",
  "academic_year": "2025-2026"
}
```

### Update Class
- **PUT** `/api/classes/:id`
- **Headers**: `Authorization: Bearer <admin_token>`
- **Body**:
```json
{
  "name": "10-B",
  "academic_year": "2025-2026"
}
```

### Delete Class
- **DELETE** `/api/classes/:id`
- **Headers**: `Authorization: Bearer <admin_token>`

---

## 📚 Subjects Routes (`/api/subjects`)

### Get All Subjects
- **GET** `/api/subjects?class_id=uuid&teacher_id=uuid`
- **Headers**: `Authorization: Bearer <token>`

### Get Subject by ID
- **GET** `/api/subjects/:id`
- **Headers**: `Authorization: Bearer <token>`

### Create Subject
- **POST** `/api/subjects`
- **Headers**: `Authorization: Bearer <admin_token>`
- **Body**:
```json
{
  "name": "Mathematics",
  "class_id": "uuid",
  "teacher_id": "uuid"
}
```

### Update Subject
- **PUT** `/api/subjects/:id`
- **Headers**: `Authorization: Bearer <admin_token>`
- **Body**:
```json
{
  "name": "Advanced Mathematics",
  "teacher_id": "new_uuid"
}
```

### Delete Subject
- **DELETE** `/api/subjects/:id`
- **Headers**: `Authorization: Bearer <admin_token>`

### Assign Teacher
- **PATCH** `/api/subjects/:id/assign-teacher`
- **Headers**: `Authorization: Bearer <admin_token>`
- **Body**:
```json
{
  "teacher_id": "uuid"
}
```

---

## 📅 Attendance Routes (`/api/attendance`)

### Get All Attendance
- **GET** `/api/attendance?student_id=uuid&subject_id=uuid&date=2025-02-16&status=present`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher

### Get Attendance Statistics
- **GET** `/api/attendance/statistics?subject_id=uuid&class_id=uuid&start_date=2025-01-01&end_date=2025-12-31`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher

### Get Attendance by ID
- **GET** `/api/attendance/:id`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher

### Mark Attendance
- **POST** `/api/attendance`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher
- **Body**:
```json
{
  "student_id": "uuid",
  "subject_id": "uuid",
  "date": "2025-02-16",
  "status": "present"
}
```

### Mark Bulk Attendance
- **POST** `/api/attendance/bulk`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher
- **Body**:
```json
{
  "subject_id": "uuid",
  "date": "2025-02-16",
  "attendance_records": [
    {
      "student_id": "uuid1",
      "status": "present"
    },
    {
      "student_id": "uuid2",
      "status": "absent"
    }
  ]
}
```

### Update Attendance
- **PUT** `/api/attendance/:id`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher
- **Body**:
```json
{
  "status": "absent"
}
```

### Delete Attendance
- **DELETE** `/api/attendance/:id`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher

---

## 📝 Assessments Routes (`/api/assessments`)

### Get My Assessments (Student)
- **GET** `/api/assessments/my-assessments`
- **Headers**: `Authorization: Bearer <student_token>`
- **Access**: Student only

### Get All Assessments
- **GET** `/api/assessments?subject_id=uuid&created_by=teacher_uuid`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher

### Get Assessment by ID
- **GET** `/api/assessments/:id?include_questions=true&include_attempts=true`
- **Headers**: `Authorization: Bearer <token>`

### Get Assessment Results
- **GET** `/api/assessments/:id/results`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher

### Create Assessment
- **POST** `/api/assessments`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher
- **Body**:
```json
{
  "subject_id": "uuid",
  "title": "Mid-Term Exam",
  "total_marks": 100,
  "questions": [
    {
      "question_text": "What is 2 + 2?",
      "option_a": "3",
      "option_b": "4",
      "option_c": "5",
      "option_d": "6",
      "correct_option": "B"
    }
  ]
}
```

### Update Assessment
- **PUT** `/api/assessments/:id`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher
- **Body**:
```json
{
  "title": "Updated Title",
  "total_marks": 120
}
```

### Delete Assessment
- **DELETE** `/api/assessments/:id`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher

---

## ❓ Questions Routes (`/api/questions`)

### Get Questions by Assessment
- **GET** `/api/questions/assessment/:assessment_id?include_answers=true`
- **Headers**: `Authorization: Bearer <token>`

### Get Question by ID
- **GET** `/api/questions/:id`
- **Headers**: `Authorization: Bearer <token>`

### Create Question
- **POST** `/api/questions`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher
- **Body**:
```json
{
  "assessment_id": "uuid",
  "question_text": "What is the capital of France?",
  "option_a": "London",
  "option_b": "Berlin",
  "option_c": "Paris",
  "option_d": "Madrid",
  "correct_option": "C"
}
```

### Bulk Create Questions
- **POST** `/api/questions/bulk`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher
- **Body**:
```json
{
  "assessment_id": "uuid",
  "questions": [
    {
      "question_text": "Question 1?",
      "option_a": "A1",
      "option_b": "B1",
      "option_c": "C1",
      "option_d": "D1",
      "correct_option": "A"
    },
    {
      "question_text": "Question 2?",
      "option_a": "A2",
      "option_b": "B2",
      "option_c": "C2",
      "option_d": "D2",
      "correct_option": "B"
    }
  ]
}
```

### Update Question
- **PUT** `/api/questions/:id`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher
- **Body**:
```json
{
  "question_text": "Updated question?",
  "correct_option": "D"
}
```

### Delete Question
- **DELETE** `/api/questions/:id`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher

---

## 📊 Attempts Routes (`/api/attempts`)

### Submit Assessment (Student)
- **POST** `/api/attempts/submit`
- **Headers**: `Authorization: Bearer <student_token>`
- **Access**: Student only
- **Body**:
```json
{
  "assessment_id": "uuid",
  "answers": [
    {
      "question_id": "uuid1",
      "selected_option": "A"
    },
    {
      "question_id": "uuid2",
      "selected_option": "C"
    }
  ]
}
```

### Get My Attempts (Student)
- **GET** `/api/attempts/my-attempts`
- **Headers**: `Authorization: Bearer <student_token>`
- **Access**: Student only

### Get Attempt Review
- **GET** `/api/attempts/:id/review`
- **Headers**: `Authorization: Bearer <token>`
- **Note**: Students can only view their own attempts

### Get All Attempts
- **GET** `/api/attempts?assessment_id=uuid&student_id=uuid`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher

### Get Attempt by ID
- **GET** `/api/attempts/:id?include_answers=true`
- **Headers**: `Authorization: Bearer <token>`
- **Access**: Admin, Teacher

### Delete Attempt
- **DELETE** `/api/attempts/:id`
- **Headers**: `Authorization: Bearer <admin_token>`
- **Access**: Admin only

---

## 🧪 Testing with Postman

### 1. Setup Collection

1. Create a new Postman collection named "School Management API"
2. Add environment variables:
   - `base_url`: `http://localhost:5000/api`
   - `token`: (will be set after login)

### 2. Test Flow

#### Step 1: Register/Login as Admin
```
POST {{base_url}}/auth/login
Body: { "email": "admin@school.com", "password": "admin123" }
```
Save the returned token to the `token` environment variable.

#### Step 2: Create a Class
```
POST {{base_url}}/classes
Headers: Authorization: Bearer {{token}}
Body: { "name": "10-A", "academic_year": "2025-2026" }
```

#### Step 3: Create Teacher
```
POST {{base_url}}/auth/register
Body: {
  "name": "Teacher Name",
  "email": "teacher@school.com",
  "password": "teacher123",
  "role": "teacher"
}
```

#### Step 4: Create Subject and Assign Teacher
```
POST {{base_url}}/subjects
Headers: Authorization: Bearer {{token}}
Body: {
  "name": "Mathematics",
  "class_id": "class_uuid",
  "teacher_id": "teacher_uuid"
}
```

#### Step 5: Create Students
```
POST {{base_url}}/auth/register
Body: {
  "name": "Student Name",
  "email": "student@school.com",
  "password": "student123",
  "role": "student"
}
```

#### Step 6: Login as Teacher and Create Assessment
```
POST {{base_url}}/auth/login
Body: { "email": "teacher@school.com", "password": "teacher123" }

POST {{base_url}}/assessments
Headers: Authorization: Bearer {{teacher_token}}
Body: { ... assessment with questions ... }
```

#### Step 7: Login as Student and Submit Assessment
```
POST {{base_url}}/auth/login
Body: { "email": "student@school.com", "password": "student123" }

POST {{base_url}}/attempts/submit
Headers: Authorization: Bearer {{student_token}}
Body: { ... answers ... }
```

### 3. Response Format

All responses follow this format:

**Success:**
```json
{
  "success": true,
  "message": "Operation successful",
  "data": { ... }
}
```

**Error:**
```json
{
  "success": false,
  "error": "Error message"
}
```

## 📝 Notes

- All protected routes require JWT token in Authorization header
- Tokens are valid for 7 days
- Passwords are hashed using bcrypt with 10 salt rounds
- UUIDs are used for all primary keys
- Database constraints ensure data integrity
- Cascade deletes are configured for proper cleanup

## 🔒 Security

- Passwords are hashed using bcrypt
- JWT tokens for authentication
- Role-based access control (RBAC)
- SQL injection prevention via parameterized queries
- CORS enabled for cross-origin requests

## 🤝 Contributing

Feel free to fork and improve this project!

## 📄 License

MIT License
