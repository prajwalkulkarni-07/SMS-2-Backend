import { Client } from "pg";
import bcrypt from "bcrypt";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

// Resolve project root .env even when running from nested folder
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "..", "..", ".env") });

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Please create a .env with DATABASE_URL=<connection string>.");
  process.exit(1);
}

const SUBJECTS = [
  "Physics",
  "Chemistry",
  "Mathematics",
  "Biology",
  "English",
  "Kannada",
  "Hindi",
  "Sanskrit",
  "Computer Science",
  "Statistics",
];

const CLASSES = [
  { standard: 11, section: "A" },
  { standard: 11, section: "B" },
  { standard: 12, section: "A" },
  { standard: 12, section: "B" },
];

const ACADEMIC_YEAR = "2025-2026";
const DEFAULT_PASSWORD = "Password123!";
const HASH_ROUNDS = 10;
const RNG_SEED = 987654321; // deterministic seed

// deterministic PRNG (mulberry32)
function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(RNG_SEED);

const client = new Client({ connectionString: process.env.DATABASE_URL });

const randInt = (min, max) => Math.floor(rand() * (max - min + 1)) + min;

const pickRandomOption = () => {
  const options = ["A", "B", "C", "D"];
  return options[randInt(0, options.length - 1)];
};

const pickSubjectsForStudent = () => {
  // Mandatory core subjects
  const mandatory = ["Physics", "Chemistry", "Mathematics", "English"];
  const languages = ["Kannada", "Hindi", "Sanskrit"];
  const cores = ["Biology", "Statistics", "Computer Science"];

  const pickOne = (arr) => arr[randInt(0, arr.length - 1)];

  const language = pickOne(languages);
  const extraCore = pickOne(cores);

  return [...mandatory, language, extraCore];
};

async function createSubject(name) {
  const res = await client.query(
    "INSERT INTO subjects(name) VALUES($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id",
    [name]
  );
  return res.rows[0].id;
}

async function createClass(standard, section) {
  const existing = await client.query(
    "SELECT id FROM classes WHERE standard = $1 AND section = $2 LIMIT 1",
    [standard, section]
  );
  if (existing.rows.length) return existing.rows[0].id;
  const res = await client.query(
    "INSERT INTO classes(standard, section) VALUES($1, $2) RETURNING id",
    [standard, section]
  );
  return res.rows[0].id;
}

async function createUser({ name, email, password, role, phone, subject_id = null }) {
  const hashed = await bcrypt.hash(password, HASH_ROUNDS);
  const res = await client.query(
    "INSERT INTO users(name, email, password, role, phone, subject_id, created_at) VALUES($1,$2,$3,$4,$5,$6, CURRENT_TIMESTAMP) ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, password = EXCLUDED.password, role = EXCLUDED.role, phone = EXCLUDED.phone, subject_id = EXCLUDED.subject_id RETURNING id",
    [name, email, hashed, role, phone, subject_id]
  );
  return res.rows[0].id;
}

async function assignTeacherToClass(teacher_id, class_id, subject_id) {
  const existing = await client.query(
    "SELECT id FROM teacher_assignments WHERE teacher_id = $1 AND class_id = $2 AND subject_id = $3 LIMIT 1",
    [teacher_id, class_id, subject_id]
  );
  if (existing.rows.length) return existing.rows[0].id;
  const res = await client.query(
    "INSERT INTO teacher_assignments(teacher_id, class_id, subject_id) VALUES($1,$2,$3) RETURNING id",
    [teacher_id, class_id, subject_id]
  );
  return res.rows[0].id;
}

async function addStudentToClass(student_id, class_id) {
  const existing = await client.query(
    "SELECT id FROM student_classes WHERE student_id = $1 AND class_id = $2 AND academic_year = $3 LIMIT 1",
    [student_id, class_id, ACADEMIC_YEAR]
  );
  if (existing.rows.length) return existing.rows[0].id;
  const res = await client.query(
    "INSERT INTO student_classes(student_id, class_id, academic_year) VALUES($1,$2,$3) RETURNING id",
    [student_id, class_id, ACADEMIC_YEAR]
  );
  return res.rows[0].id;
}

async function addStudentSubject(student_id, class_id, subject_id) {
  const existing = await client.query(
    "SELECT id FROM student_subjects WHERE student_id = $1 AND class_id = $2 AND academic_year = $3 AND subject_id = $4 LIMIT 1",
    [student_id, class_id, ACADEMIC_YEAR, subject_id]
  );
  if (existing.rows.length) return existing.rows[0].id;
  const res = await client.query(
    "INSERT INTO student_subjects(student_id, class_id, academic_year, subject_id) VALUES($1,$2,$3,$4) RETURNING id",
    [student_id, class_id, ACADEMIC_YEAR, subject_id]
  );
  return res.rows[0].id;
}

async function createAssessment({ title, subject_id, created_by, scheduled_date, start_time, end_time }) {
  const existing = await client.query(
    "SELECT id FROM assessments WHERE title = $1 AND subject_id = $2 LIMIT 1",
    [title, subject_id]
  );
  if (existing.rows.length) return existing.rows[0].id;
  const res = await client.query(
    "INSERT INTO assessments(title, subject_id, created_by, scheduled_date, start_time, end_time) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",
    [title, subject_id, created_by, scheduled_date, start_time, end_time]
  );
  return res.rows[0].id;
}

async function assignAssessmentToClass(assessment_id, class_id) {
  const existing = await client.query(
    "SELECT id FROM assessment_classes WHERE assessment_id = $1 AND class_id = $2 LIMIT 1",
    [assessment_id, class_id]
  );
  if (existing.rows.length) return existing.rows[0].id;
  const res = await client.query(
    "INSERT INTO assessment_classes(assessment_id, class_id) VALUES($1,$2) RETURNING id",
    [assessment_id, class_id]
  );
  return res.rows[0].id;
}

async function createQuestion({ assessment_id, question_text, option_a, option_b, option_c, option_d, correct_option, marks }) {
  const res = await client.query(
    "INSERT INTO questions(assessment_id, question_text, option_a, option_b, option_c, option_d, correct_option, marks) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id",
    [assessment_id, question_text, option_a, option_b, option_c, option_d, correct_option, marks]
  );
  return res.rows[0].id;
}

async function createAttempt({ student_id, assessment_id, score }) {
  const res = await client.query(
    "INSERT INTO student_assessment_attempts(student_id, assessment_id, score, submitted_at) VALUES($1,$2,$3, CURRENT_TIMESTAMP) RETURNING id",
    [student_id, assessment_id, score]
  );
  return res.rows[0].id;
}

async function createStudentAnswer({ attempt_id, question_id, selected_option }) {
  await client.query(
    "INSERT INTO student_answers(attempt_id, question_id, selected_option) VALUES($1,$2,$3)",
    [attempt_id, question_id, selected_option]
  );
}

async function main() {
  console.log("Starting dummy data generation...");
  await client.connect();
  console.log("Connected to database");

  try {
    await client.query("BEGIN");

    // 1) Subjects
    const subjectIdByName = new Map();
    for (const subj of SUBJECTS) {
      const id = await createSubject(subj);
      subjectIdByName.set(subj, id);
    }

    // 2) Classes
    const classIds = [];
    for (const cls of CLASSES) {
      const id = await createClass(cls.standard, cls.section);
      classIds.push({ ...cls, id });
    }

    // 3) Teachers
    const teacherIdsBySubject = new Map();
    let teacherPhoneBase = 9800000000;
    for (const subj of SUBJECTS) {
      teacherPhoneBase += 1;
      const teacherId = await createUser({
        name: `${subj} Teacher`,
        email: `${subj.toLowerCase().replace(/\s+/g, "")}.teacher@example.com`,
        password: DEFAULT_PASSWORD,
        role: "teacher",
        phone: String(teacherPhoneBase),
        subject_id: subjectIdByName.get(subj),
      });
      teacherIdsBySubject.set(subj, teacherId);

      for (const cls of classIds) {
        await assignTeacherToClass(teacherId, cls.id, subjectIdByName.get(subj));
      }
    }

    // 4) Students
    const STUDENT_COUNT = 100;
    const studentIds = [];
    const studentPhoneBase = 9000000000;
    for (let i = 1; i <= STUDENT_COUNT; i++) {
      const idx = String(i).padStart(3, "0");
      const studentId = await createUser({
        name: `Student ${idx}`,
        email: `student${idx}@example.com`,
        password: DEFAULT_PASSWORD,
        role: "student",
        phone: String(studentPhoneBase + i),
        subject_id: null,
      });
      studentIds.push(studentId);

      const cls = classIds[(i - 1) % classIds.length];
      await addStudentToClass(studentId, cls.id);

      const chosenSubjects = pickSubjectsForStudent();
      for (const subj of chosenSubjects) {
        await addStudentSubject(studentId, cls.id, subjectIdByName.get(subj));
      }
    }

    // 5) Assessments (one per subject)
    const assessmentIdsBySubject = new Map();
    for (const subj of SUBJECTS) {
      const assessmentId = await createAssessment({
        title: `${subj} Assessment 1`,
        subject_id: subjectIdByName.get(subj),
        created_by: teacherIdsBySubject.get(subj),
        scheduled_date: "2026-03-15",
        start_time: "10:00",
        end_time: "10:30",
      });
      assessmentIdsBySubject.set(subj, assessmentId);

      for (const cls of classIds) {
        await assignAssessmentToClass(assessmentId, cls.id);
      }
    }

    // 6) Questions per assessment (10 each)
    const questionsByAssessment = new Map();
    for (const subj of SUBJECTS) {
      const assessmentId = assessmentIdsBySubject.get(subj);
      const questions = [];
      for (let q = 1; q <= 10; q++) {
        const correctOption = pickRandomOption();
        const marks = randInt(1, 5);
        const qid = await createQuestion({
          assessment_id: assessmentId,
          question_text: `${subj} Question ${q}?`,
          option_a: "Option A",
          option_b: "Option B",
          option_c: "Option C",
          option_d: "Option D",
          correct_option: correctOption,
          marks: marks,
        });
        questions.push({ id: qid, correct_option: correctOption, marks: marks });
      }
      questionsByAssessment.set(assessmentId, questions);
    }

    // 7) Attempts for first 20 students
    const attemptStudents = studentIds.slice(0, 20);
    let totalAttempts = 0;
    let totalAnswers = 0;
    for (const sid of attemptStudents) {
      for (const subj of SUBJECTS) {
        const assessmentId = assessmentIdsBySubject.get(subj);
        const questions = questionsByAssessment.get(assessmentId) || [];
        
        // Generate answers and calculate score
        const answers = [];
        let calculatedScore = 0;
        for (const question of questions) {
          const selectedOption = pickRandomOption();
          answers.push({ question_id: question.id, selected_option: selectedOption });
          // Add marks if answer is correct
          if (selectedOption === question.correct_option) {
            calculatedScore += question.marks;
          }
        }

        // Create attempt with calculated score
        const attemptId = await createAttempt({
          student_id: sid,
          assessment_id: assessmentId,
          score: calculatedScore,
        });
        totalAttempts += 1;

        // Insert the answers
        for (const answer of answers) {
          await createStudentAnswer({
            attempt_id: attemptId,
            question_id: answer.question_id,
            selected_option: answer.selected_option,
          });
          totalAnswers += 1;
        }
      }
    }

    await client.query("COMMIT");

    console.log("Dummy data inserted successfully.");
    console.log({
      subjects: SUBJECTS.length,
      classes: classIds.length,
      teachers: SUBJECTS.length,
      students: studentIds.length,
      assessments: SUBJECTS.length,
      attempts: totalAttempts,
      answers: totalAnswers,
    });
  } catch (err) {
    console.error("Error during dummy data insertion:", err);
    try {
      await client.query("ROLLBACK");
      console.log("Transaction rolled back.");
    } catch (rbErr) {
      console.error("Rollback failed:", rbErr);
    }
  } finally {
    await client.end();
    console.log("Disconnected from database");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
