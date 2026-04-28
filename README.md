# 🏫 School Management System - Backend

A comprehensive RESTful API backend for managing a complete school system with role-based authentication, attendance tracking, and MCQ-based assessments.

## ✨ Features

### 👥 User Management
- **Three User Roles**: Admin, Teacher, Student
- **Complete CRUD Operations** for users
- **Role-Based Access Control** (RBAC)
- **JWT Authentication** with token-based security
- **Password Management** with bcrypt hashing

### 🎓 Academic Management
- **Class Management**: Create and manage classes for different academic years
- **Subject Management**: Assign subjects to classes and teachers
- **Student Enrollment**: Manage student records with roll numbers
- **Teacher Assignments**: Assign teachers to subjects

### 📅 Attendance System
- **Daily Attendance**: Mark present/absent for each subject
- **Bulk Attendance**: Mark attendance for entire class at once
- **Attendance Statistics**: View attendance percentages and summaries
- **Date-Based Filtering**: Query attendance by date ranges

### 📝 Assessment System
- **MCQ-Based Tests**: Create multiple-choice question assessments
- **Automatic Grading**: Instant score calculation upon submission
- **Question Bank**: Store and manage questions per assessment
- **Student Attempts**: Track student submissions with detailed reviews
- **Performance Analytics**: View scores, statistics, and results

## 🛠 Tech Stack

- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: PostgreSQL (Neon)
- **Authentication**: JWT (JSON Web Tokens)
- **Password Hashing**: bcrypt
- **API Style**: RESTful

## 📁 Project Structure

```
backend/
├── src/
│   ├── config/
│   │   └── db.js                 # Database configuration
│   ├── controllers/
│   │   ├── authController.js     # Authentication logic
│   │   ├── usersController.js    # User management
│   │   ├── studentsController.js # Student operations
│   │   ├── teachersController.js # Teacher operations
│   │   ├── classesController.js  # Class management
│   │   ├── subjectsController.js # Subject management
│   │   ├── attendanceController.js # Attendance tracking
│   │   ├── assessmentsController.js # Assessment creation
│   │   ├── questionsController.js # Question management
│   │   └── attemptsController.js # Student submissions
│   ├── middleware/
│   │   └── auth.js               # Authentication & authorization
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── usersRoutes.js
│   │   ├── studentsRoutes.js
│   │   ├── teachersRoutes.js
│   │   ├── classesRoutes.js
│   │   ├── subjectsRoutes.js
│   │   ├── attendanceRoutes.js
│   │   ├── assessmentsRoutes.js
│   │   ├── questionsRoutes.js
│   │   └── attemptsRoutes.js
│   ├── utils/
│   │   └── response.js           # Response formatting
│   └── app.js                    # Express app setup
├── database/
│   └── schema.sql                # Database schema
├── server.js                     # Server entry point
├── package.json
├── .env.example
├── API_DOCUMENTATION.md          # Complete API documentation
└── postman_collection.json       # Postman collection
```

## 🚀 Quick Start

### 1. Installation

```bash
# Install dependencies
npm install
```

### 2. Environment Setup

Create a `.env` file in the backend directory:

```env
PORT=5000
DATABASE_URL=your_postgresql_connection_string
JWT_SECRET=your_secret_key_at_least_32_characters_long
NODE_ENV=development
```

### 3. Database Setup

Execute the SQL schema to create all tables:

```bash
# Connect to your PostgreSQL database
psql -U your_username -d your_database -f database/schema.sql
```

Or copy the contents of `database/schema.sql` and execute in your database console (Neon, pgAdmin, etc.)

### 4. Start the Server

```bash
# Development mode with auto-restart
npm run dev

# Production mode
npm start
```

Server will be running at: **http://localhost:5000**

## 📚 API Documentation

Complete API documentation is available in [API_DOCUMENTATION.md](./API_DOCUMENTATION.md)

### Quick API Overview

| Module | Endpoint | Description |
|--------|----------|-------------|
| **Auth** | `/api/auth` | Register, login, profile management |
| **Users** | `/api/users` | User CRUD (Admin only) |
| **Students** | `/api/students` | Student management & records |
| **Teachers** | `/api/teachers` | Teacher management & assignments |
| **Classes** | `/api/classes` | Class creation & management |
| **Subjects** | `/api/subjects` | Subject assignments |
| **Attendance** | `/api/attendance` | Attendance marking & statistics |
| **Assessments** | `/api/assessments` | Test creation & results |
| **Questions** | `/api/questions` | Question bank management |
| **Attempts** | `/api/attempts` | Student submissions & reviews |

## 🧪 Testing with Postman

### Import Collection

1. Open Postman
2. Click **Import** → **File**
3. Select `postman_collection.json`
4. Collection will be imported with all endpoints

### Setup Environment

Create a Postman environment with:
- `base_url`: `http://localhost:5000/api`
- `token`: (auto-populated after login)

### Test Flow

1. **Login as Admin**: `POST /api/auth/login`
2. **Create Class**: `POST /api/classes`
3. **Create Teacher**: `POST /api/auth/register` (role: teacher)
4. **Create Subject**: `POST /api/subjects`
5. **Create Student**: `POST /api/auth/register` (role: student)
6. **Mark Attendance**: `POST /api/attendance`
7. **Create Assessment**: `POST /api/assessments`
8. **Submit Assessment**: `POST /api/attempts/submit`

## 📊 Database Schema

### Core Tables

1. **users** - All system users with authentication
2. **students** - Student-specific data
3. **teachers** - Teacher-specific data
4. **classes** - Class sections (e.g., 10-A)
5. **subjects** - Subjects per class with teacher assignment
6. **attendance** - Daily attendance records
7. **assessments** - MCQ tests
8. **questions** - Test questions with options
9. **student_assessment_attempts** - Student submissions
10. **student_answers** - Individual question answers

### Relationships

```
users (1) → (1) students → (N) attendance
users (1) → (1) teachers → (N) subjects → (N) assessments
classes (1) → (N) students
classes (1) → (N) subjects
assessments (1) → (N) questions
assessments (1) → (N) student_assessment_attempts → (N) student_answers
```

## 🔒 Security Features

- ✅ Password hashing with bcrypt (10 salt rounds)
- ✅ JWT token-based authentication
- ✅ Role-based access control (RBAC)
- ✅ Protected routes with middleware
- ✅ SQL injection prevention via parameterized queries
- ✅ CORS enabled for cross-origin requests
- ✅ Token expiration (7 days)

## 📝 Available Scripts

```bash
# Start server in development mode
npm run dev

# Start server in production mode
npm start
```

## 🔑 Default Credentials

After running the schema, a default admin user is created:

- **Email**: `admin@school.com`
- **Password**: `admin123` (Change this immediately!)

> ⚠️ **Important**: The password in the SQL file is a placeholder hash. You should either:
> 1. Change it after first login, OR
> 2. Generate a proper bcrypt hash and update the schema

## 🌐 API Response Format

### Success Response
```json
{
  "success": true,
  "message": "Operation successful",
  "data": { ... }
}
```

### Error Response
```json
{
  "success": false,
  "error": "Error message"
}
```

## 📖 Usage Examples

### Example 1: Register a Student

```bash
POST http://localhost:5000/api/auth/register
Content-Type: application/json

{
  "name": "Alice Smith",
  "email": "alice@student.com",
  "password": "alice123",
  "phone": "1234567890",
  "dob": "2008-05-15",
  "role": "student"
}
```

### Example 2: Create an Assessment

```bash
POST http://localhost:5000/api/assessments
Authorization: Bearer <teacher_token>
Content-Type: application/json

{
  "subject_id": "uuid-here",
  "title": "Mathematics Quiz",
  "total_marks": 20,
  "questions": [
    {
      "question_text": "What is 5 + 7?",
      "option_a": "10",
      "option_b": "12",
      "option_c": "13",
      "option_d": "15",
      "correct_option": "B"
    }
  ]
}
```

### Example 3: Submit Assessment (Student)

```bash
POST http://localhost:5000/api/attempts/submit
Authorization: Bearer <student_token>
Content-Type: application/json

{
  "assessment_id": "uuid-here",
  "answers": [
    {
      "question_id": "uuid-here",
      "selected_option": "B"
    }
  ]
}
```

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 📄 License

MIT License

## 👨‍💻 Author

Built with ❤️ for educational institutions

## 📞 Support

For issues or questions, please open an issue on GitHub.

---

**Happy Coding! 🚀**
