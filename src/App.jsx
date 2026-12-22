import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock3,
  FileCheck2,
  GraduationCap,
  LayoutDashboard,
  MapPin,
  Menu,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserRoundPlus,
  UsersRound,
  WalletCards,
  X,
} from "lucide-react";
import {
  LiveClassroomPage,
  StudentClassroomPage,
  TeacherClassroomPage,
} from "./Classroom.jsx";
import StudentNotebooks from "./StudentNotebooks.jsx";
import Assignments from "./Assignments.jsx";
import Examinations, { StudentExamNotices } from "./Examinations.jsx";
import OnlineCompiler from "./OnlineCompiler.jsx";
import { VideoLectures } from "./OnlineLearning.jsx";
import { StudentDigitalLibrary, TeacherDigitalLibrary } from "./DigitalLibrary.jsx";
import { sampleTeacherResources } from "./digitalLibraryData.js";
import { liveKitClientConfigured, useAuth } from "./auth.jsx";
import { liveKitRequest } from "./livekitApi.js";

const navigation = [
  { label: "Workspace", items: [{ name: "Overview", icon: LayoutDashboard }] },
  {
    label: "Institution",
    items: [
      { name: "Admissions", icon: ClipboardList },
      { name: "Students", icon: GraduationCap },
      { name: "Staff", icon: UsersRound },
      { name: "Attendance", icon: CalendarCheck },
      { name: "Timetable", icon: CalendarDays },
    ],
  },
  {
    label: "Learning",
    items: [
      { name: "Courses", icon: BookOpen },
      { name: "Examinations", icon: FileCheck2 },
      { name: "AI Tutor", icon: Sparkles, badge: "AI" },
    ],
  },
  {
    label: "Operations",
    items: [
      { name: "Fees", icon: WalletCards },
      { name: "Video Lectures", icon: CalendarDays },
      { name: "Analytics", icon: ChartNoAxesCombined },
    ],
  },
];

const roleNavigation = {
  Teacher: [{
    label: "Teacher app",
    items: [
      { name: "Dashboard", icon: LayoutDashboard },
      { name: "My Classes", icon: BookOpen },
      { name: "Digital Books", icon: BookOpen },
      { name: "Attendance", icon: CalendarCheck },
      { name: "Lesson Planner", icon: CalendarDays },
      { name: "AI Teacher", icon: Sparkles, badge: "AI" },
      { name: "Assignments", icon: ClipboardList },
      { name: "Question Papers", icon: FileCheck2 },
      { name: "Online Compiler", icon: FileCheck2 },
      { name: "Video Lectures", icon: CalendarDays },
      { name: "Smart Classroom", icon: CalendarDays },
      { name: "Student Analytics", icon: ChartNoAxesCombined },
    ],
  }],
  Student: [{
    label: "Student app",
    items: [
      { name: "Home", icon: LayoutDashboard },
      { name: "Admission Form", icon: ClipboardList },
      { name: "My Courses", icon: BookOpen },
      { name: "My Digital Notebooks", icon: BookOpen },
      { name: "AI Tutor", icon: Sparkles, badge: "AI" },
      { name: "Digital Books", icon: BookOpen },
      { name: "Smart Classroom", icon: CalendarDays },
      { name: "Assignments", icon: ClipboardList },
      { name: "Exams", icon: FileCheck2 },
      { name: "Online Compiler", icon: FileCheck2 },
      { name: "Video Lectures", icon: CalendarDays },
      { name: "Results", icon: ChartNoAxesCombined },
      { name: "Attendance", icon: CalendarCheck },
      { name: "Fees", icon: WalletCards },
      { name: "Profile", icon: UsersRound },
    ],
  }],
};

const roleMeta = {
  Admin: { appName: "Rakini Admin Web", workspace: "Admin web", name: "Priya Sharma", shortName: "Priya S.", initials: "PS", title: "Administrator" },
  Teacher: { appName: "Rakini Teacher App", workspace: "Teacher app", name: "Meera Shah", shortName: "Meera S.", initials: "MS", title: "Teacher" },
  Student: { appName: "Rakini Student App", workspace: "Student app", name: "Aarav Sharma", shortName: "Aarav S.", initials: "AS", title: "Student" },
};

function getInitialRole() {
  if (typeof window === "undefined") return "Admin";
  const app = new URLSearchParams(window.location.search).get("app");
  if (app === "teacher") return "Teacher";
  if (app === "student") return "Student";
  return "Admin";
}

const rolePageInfo = {
  Teacher: {
    "My Classes": { description: "Your classes, learners, and today's teaching schedule.", stats: [["Classes today", "4"], ["Students", "126"], ["Next class", "09:00"]], features: ["Grade 10 · Section A", "Grade 9 · Section B", "Grade 8 · Section C"], activity: ["Mathematics · Room 204 · 09:00", "Biology · Lab 02 · 10:00", "English Literature · Room 108 · 11:15"] },
    Attendance: { description: "Take attendance and follow up on absences in your classes.", stats: [["Classes to mark", "2"], ["Marked today", "2"], ["Class average", "94%"]], features: ["Grade 10A · Attendance complete", "Grade 9B · Attendance complete", "Grade 8C · Register needs review"], activity: ["2 registers are waiting for attendance", "Last updated · 10:12 AM", "Attendance summary · This week"] },
    "Lesson Planner": { description: "Prepare lessons and keep classroom plans in one place.", stats: [["Lessons this week", "18"], ["Plans ready", "15"], ["Drafts", "3"]], features: ["Create a lesson outline", "Attach course resources", "Review upcoming lessons"], activity: ["Algebra · Grade 10 · Tomorrow", "Cell Biology · Grade 9 · Wednesday", "Writing Workshop · Grade 8 · Thursday"] },
    "AI Teacher": { description: "A teaching assistant for planning and preparing learning materials.", stats: [["Lesson drafts", "—"], ["Resources", "—"], ["Availability", "Preview"]], features: ["Draft lesson outlines for teacher review", "Create practice-question ideas", "Use institution-approved resources"], activity: ["AI actions are not enabled in this demo", "Review all materials before sharing", "Connect approved learning sources to get started"] },
    Assignments: { description: "Create class assignments and review submitted work.", stats: [["Open assignments", "8"], ["To review", "18"], ["Reviewed this week", "42"]], features: ["Create and share an assignment", "Review learner submissions", "Track due dates and completion"], activity: ["Algebra practice · 12 submissions", "Reading response · 6 submissions", "Science journal · Due Friday"] },
    "Question Papers": { description: "Organize question papers and assessment resources.", stats: [["Draft papers", "3"], ["Ready to review", "2"], ["Published", "6"]], features: ["Build a question paper", "Review question sets", "Organize by class and subject"], activity: ["Mathematics · Grade 10 · Draft", "Biology · Grade 9 · Awaiting review", "English · Grade 8 · Published"] },
    "Smart Classroom": { description: "Bring lesson materials and classroom sessions together.", stats: [["Sessions today", "4"], ["Resources shared", "12"], ["Classes connected", "3"]], features: ["Share resources with a class", "Start a classroom session", "Keep lesson materials together"], activity: ["Mathematics · Grade 10A · 09:00", "Biology · Grade 9B · 10:00", "English · Grade 8C · 11:15"] },
    "Student Analytics": { description: "Review learning progress and attendance for your students.", stats: [["Students on track", "112"], ["Needs attention", "14"], ["Average attendance", "94%"]], features: ["See class progress at a glance", "Review attendance patterns", "Identify learners who may need support"], activity: ["Grade 10A · 96% course progress", "14 learners have a follow-up flag", "Attendance is up 2.4% this term"] },
  },
  Student: {
    "My Courses": { description: "Your current courses and learning progress.", stats: [["Enrolled courses", "6"], ["Lessons complete", "24"], ["Overall progress", "78%"]], features: ["Mathematics · Grade 10", "Foundations of Biology · Grade 10", "English Literature · Grade 10"], activity: ["Algebra · 8 of 10 lessons complete", "Cell Biology · 5 of 8 lessons complete", "Poetry & Prose · 6 of 8 lessons complete"] },
    "AI Tutor": { description: "A guided study companion for questions about your lessons.", stats: [["Study prompts", "—"], ["Learning sources", "—"], ["Availability", "Preview"]], features: ["Ask questions about approved course materials", "Get hints that support your own learning", "Check important answers with your teacher"], activity: ["AI responses are not enabled in this demo", "Use your course notes as a study guide", "Ask a teacher if you need extra support"] },
    "Digital Books": { description: "Your digital reading list and course resources.", stats: [["Books available", "12"], ["Recently opened", "3"], ["Saved notes", "8"]], features: ["Browse assigned course books", "Return to recently opened resources", "Keep notes alongside your reading"], activity: ["Mathematics · Algebra Foundations", "Biology · Living Systems", "English · Stories and Poems"] },
    "Smart Classroom": { description: "Join your classes and find the resources shared by teachers.", stats: [["Classes today", "3"], ["Next class", "09:00"], ["Shared resources", "12"]], features: ["See your class schedule", "Open teacher-shared resources", "Keep classroom learning in one place"], activity: ["Mathematics · Room 204 · 09:00", "Biology · Lab 02 · 10:00", "English Literature · Room 108 · 11:15"] },
    Assignments: { description: "Keep track of work to complete and submit.", stats: [["Due soon", "2"], ["Submitted", "8"], ["Reviewed", "6"]], features: ["Check assignment instructions", "Keep an eye on due dates", "Review teacher feedback"], activity: ["Algebra practice · Due tomorrow", "Reading response · Due Friday", "Science journal · Submitted"] },
    Exams: { description: "Review upcoming assessments and your exam schedule.", stats: [["Upcoming exams", "3"], ["Next exam", "24 Jun"], ["Results ready", "2"]], features: ["See your exam schedule", "Review subjects and dates", "Get ready with course materials"], activity: ["Mathematics · 24 June · 09:00", "Biology · 26 June · 09:00", "English · 28 June · 10:00"] },
    Results: { description: "Review published results and learning feedback.", stats: [["Results published", "4"], ["Subjects on track", "5"], ["Latest result", "A−"]], features: ["See your recent results", "Review feedback by subject", "Talk with a teacher about next steps"], activity: ["Mathematics · A− · Unit assessment", "Biology · B+ · Lab report", "English · A · Reading response"] },
    Attendance: { description: "Keep up with your attendance across classes.", stats: [["Attendance rate", "96%"], ["Present this term", "82 days"], ["Classes missed", "3"]], features: ["Review attendance by class", "See this term's summary", "Ask your school about any corrections"], activity: ["Mathematics · 97% attendance", "Biology · 95% attendance", "English · 96% attendance"] },
    Fees: { description: "View fee statements and payment status.", stats: [["Term balance", "₹0"], ["Next due date", "15 Jul"], ["Last payment", "Received"]], features: ["Review your fee statement", "See upcoming due dates", "Contact the school with questions"], activity: ["Term 1 · Paid", "Term 2 · Due 15 July", "No overdue payments"] },
    Profile: { description: "Your student profile and academic information.", stats: [["Student ID", "RK20240081"], ["Class", "Grade 10 · A"], ["Status", "Active"]], features: ["Review your student information", "Check your class details", "Ask the school to update a record"], activity: ["Riverdale Academy · Student", "Class teacher · Meera Shah", "Academic year · 2025–26"] },
  },
};

const initialStudents = [
  { name: "Aarav Sharma", initials: "AS", color: "lavender", id: "RK20240081", className: "Grade 10 · A", courseId: null, attendance: "96%", status: "Active" },
  { name: "Ananya Patel", initials: "AP", color: "peach", id: "RK20240076", className: "Grade 9 · B", courseId: "course-biology", attendance: "92%", status: "Active" },
  { name: "Vivaan Mehta", initials: "VM", color: "mint", id: "RK20240069", className: "Grade 10 · A", courseId: "course-mathematics", attendance: "88%", status: "Review" },
  { name: "Diya Kapoor", initials: "DK", color: "blue", id: "RK20240054", className: "Grade 8 · C", courseId: "course-english", attendance: "98%", status: "Active" },
  { name: "Ishaan Rao", initials: "IR", color: "rose", id: "RK20240041", className: "Grade 9 · A", courseId: "course-biology", attendance: "85%", status: "Review" },
];

const classOptions = [
  "Grade 8 · A",
  "Grade 8 · B",
  "Grade 8 · C",
  "Grade 9 · A",
  "Grade 9 · B",
  "Grade 10 · A",
  "Grade 10 · B",
];

const initialClassSubjects = classOptions.map((className) => ({
  className,
  subjects: ["English", "Mathematics", "Science", "Social Studies", "Hindi", "Computer Science"],
}));
const initialFeeStructures = classOptions.map((className) => ({
  className,
  totalFee: 0,
  allowCustom: false,
}));

const initialTeachers = [
  { id: "teacher-meera", name: "Meera Shah", title: "Mathematics Teacher", email: "meera.shah@riverdale.edu", initials: "MS", color: "lavender", classNames: ["Grade 10 · A"] },
  { id: "teacher-rohan", name: "Rohan Desai", title: "Science Teacher", email: "rohan.desai@riverdale.edu", initials: "RD", color: "mint", classNames: ["Grade 9 · B"] },
  { id: "teacher-nisha", name: "Nisha Verma", title: "English Teacher", email: "nisha.verma@riverdale.edu", initials: "NV", color: "peach", classNames: ["Grade 8 · C"] },
];

const initialCourses = [
  { id: "course-mathematics", title: "Mathematics", description: "Core mathematics for secondary students.", status: "active" },
  { id: "course-biology", title: "Biology", description: "Foundations of biology and living systems.", status: "active" },
  { id: "course-english", title: "English Literature", description: "Reading, writing, and literary studies.", status: "active" },
];

const timetableDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const initialTimetableEntries = [
  { id: "timetable-math-algebra", courseId: "course-mathematics", subject: "Algebra", teacherId: "teacher-meera", day: "Monday", startTime: "09:00", endTime: "10:00", room: "Room 204" },
  { id: "timetable-math-geometry", courseId: "course-mathematics", subject: "Geometry", teacherId: "teacher-meera", day: "Wednesday", startTime: "11:00", endTime: "12:00", room: "Room 204" },
  { id: "timetable-biology-cell", courseId: "course-biology", subject: "Cell Biology", teacherId: "teacher-rohan", day: "Tuesday", startTime: "10:00", endTime: "11:00", room: "Lab 02" },
  { id: "timetable-biology-ecology", courseId: "course-biology", subject: "Ecology", teacherId: "teacher-rohan", day: "Thursday", startTime: "11:00", endTime: "12:00", room: "Lab 02" },
  { id: "timetable-english-literature", courseId: "course-english", subject: "Literature", teacherId: "teacher-nisha", day: "Monday", startTime: "11:00", endTime: "12:00", room: "Room 108" },
  { id: "timetable-english-writing", courseId: "course-english", subject: "Writing Workshop", teacherId: "teacher-nisha", day: "Saturday", startTime: "09:00", endTime: "10:00", room: "Room 108" },
];

const adminWorkspaceStorage = {
  students: "rakini.admin.students.v1",
  courses: "rakini.admin.courses.v1",
  admissions: "rakini.admin.admissions.v1",
  timetableEntries: "rakini.admin.timetable.v1",
  classSubjects: "rakini.admin.class-subjects.v1",
  feeStructures: "rakini.admin.fee-structures.v1",
  studentFees: "rakini.admin.student-fees.v1",
};

function readAdminRecords(key, initialRecords, isValidRecord) {
  try {
    const saved = localStorage.getItem(key);
    if (saved === null) return initialRecords;
    const records = JSON.parse(saved);
    if (!Array.isArray(records) || !records.every(isValidRecord)) {
      throw new Error("Saved admin workspace data has an invalid shape.");
    }
    return records;
  } catch (error) {
    console.error(`Could not restore admin workspace data from ${key}.`, error);
    return initialRecords;
  }
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function calculateStudentFee(student, feeStructure, approval) {
  if (!feeStructure || !approval || feeStructure.totalFee <= 0) return null;
  const payable = approval.option === "custom"
    ? Math.min(feeStructure.totalFee, Math.max(0, Number(approval.customAmount) || 0))
    : Math.round(feeStructure.totalFee * Number(approval.option) / 100);
  const paid = Math.max(0, Number(approval.amountPaid) || 0);
  return {
    totalFee: feeStructure.totalFee,
    percentage: approval.option === "custom" ? null : Number(approval.option),
    payable,
    paid,
    balance: Math.max(0, payable - paid),
    status: paid >= payable ? "Paid" : paid > 0 ? "Partial" : "Unpaid",
    studentId: student.id,
  };
}

const moduleInfo = {
  Staff: {
    title: "Staff directory",
    description: "Keep faculty and team information organized in one place.",
    icon: UsersRound,
    stats: [["Teaching staff", "128"], ["Departments", "12"], ["On leave today", "4"]],
    features: ["Faculty profiles & records", "Department organization", "Leave and availability"],
    activity: ["Faculty records are up to date", "4 leave requests need review", "Science department · 18 members"],
  },
  Admissions: {
    title: "Admissions",
    description: "Follow each applicant from first enquiry through enrolment.",
    icon: ClipboardList,
    stats: [["New enquiries", "46"], ["Applications", "128"], ["Offers accepted", "34"]],
    features: ["Enquiry and application tracking", "Document review checklist", "Offer and enrolment status"],
    activity: ["12 applications awaiting document review", "8 campus visits scheduled this week", "Admissions cycle · 2025–26"],
  },
  Attendance: {
    title: "Attendance",
    description: "A clear view of today's attendance across every grade.",
    icon: CalendarCheck,
    stats: [["Present today", "94.2%"], ["Students absent", "165"], ["Classes recorded", "38 / 42"]],
    features: ["Daily class registers", "Attendance trends by grade", "Follow-up list for absences"],
    activity: ["Grade 10 · 97% present", "Grade 8 · 91% present", "4 class registers are still open"],
  },
  Timetable: {
    title: "Timetable",
    description: "Coordinate classes, rooms, and teacher schedules.",
    icon: CalendarDays,
    stats: [["Classes today", "42"], ["Rooms in use", "28"], ["Schedule conflicts", "0"]],
    features: ["Class and room schedules", "Teacher availability", "Conflict overview"],
    activity: ["09:00 · Mathematics · Grade 10A", "10:00 · Biology · Grade 9B", "11:15 · English · Grade 8C"],
  },
  Courses: {
    title: "Courses",
    description: "Bring course materials, lessons, and learners together.",
    icon: BookOpen,
    stats: [["Active courses", "36"], ["Enrolled learners", "2,840"], ["Course completion", "78%"]],
    features: ["Course and lesson organization", "Learner enrolment", "Learning progress"],
    activity: ["Mathematics · Grade 10 · 12 lessons", "Foundations of Biology · Grade 9 · 8 lessons", "English Literature · Grade 8 · 10 lessons"],
  },
  Examinations: {
    title: "Examinations",
    description: "Plan assessments and keep results within reach.",
    icon: FileCheck2,
    stats: [["Upcoming exams", "6"], ["Results published", "3"], ["Papers to review", "24"]],
    features: ["Exam schedules", "Assessment review", "Results and grade summaries"],
    activity: ["Mathematics · 18 June · Grade 10", "Science · 20 June · Grade 9", "English · 23 June · Grade 8"],
  },
  "AI Tutor": {
    title: "AI learning assistant",
    description: "A guided learning space designed to support students and teachers.",
    icon: Sparkles,
    stats: [["Learning prompts", "—"], ["Knowledge sources", "—"], ["Availability", "Preview"]],
    features: ["Institution-approved learning resources", "Guided explanations for students", "Teacher review and oversight"],
    activity: ["Connect an approved knowledge source to get started", "Set age-appropriate learning guidance", "AI responses are not enabled in this demo"],
  },
  Fees: {
    title: "Fees & finance",
    description: "Track fee collections and outstanding payments.",
    icon: WalletCards,
    stats: [["Collected this month", "₹18.4L"], ["Pending payments", "₹3.2L"], ["Collection rate", "85%"]],
    features: ["Fee plans and invoices", "Payment status overview", "Outstanding balances"],
    activity: ["Term 1 collection · 85% complete", "32 payments received this week", "18 families have pending balances"],
  },
  Analytics: {
    title: "Institution analytics",
    description: "Understand academic and operational patterns across your institution.",
    icon: ChartNoAxesCombined,
    stats: [["Active learners", "2,840"], ["Attendance", "94.2%"], ["Courses on track", "32 / 36"]],
    features: ["Attendance and engagement trends", "Course progress indicators", "Institution-wide snapshots"],
    activity: ["Attendance has improved 2.4% this term", "32 courses are on track", "Review trends with your institution team"],
  },
};

const schedule = [
  { time: "09:00", end: "09:45", subject: "Mathematics", grade: "Grade 10 · A · Room 204", className: "Grade 10 · A", teacher: "Meera Shah", initials: "MS", color: "lavender" },
  { time: "10:00", end: "10:45", subject: "Biology", grade: "Grade 9 · B · Lab 02", className: "Grade 9 · B", teacher: "Rohan Desai", initials: "RD", color: "mint" },
  { time: "11:15", end: "12:00", subject: "English Literature", grade: "Grade 8 · C · Room 108", className: "Grade 8 · C", teacher: "Nisha Verma", initials: "NV", color: "peach" },
];

function Avatar({ initials, color = "lavender", small = false }) {
  return <span className={`avatar avatar-${color}${small ? " avatar-small" : ""}`}>{initials}</span>;
}

function StatCard({ icon: Icon, label, value, change, tone, trend = "up" }) {
  const TrendIcon = trend === "up" ? ArrowUpRight : ArrowDownRight;
  return (
    <article className="stat-card">
      <div className={`stat-icon ${tone}`}><Icon size={18} strokeWidth={1.8} /></div>
      <p className="stat-label">{label}</p>
      <div className="stat-bottom">
        <strong>{value}</strong>
        <span className={`stat-change ${trend}`}><TrendIcon size={14} />{change}</span>
      </div>
      <span className="stat-caption">vs. last month</span>
    </article>
  );
}

function StudentTable({ students, teachers = [], courses = [], onViewAll, onOpenProfile, limit = 5, showHeading = true }) {
  return (
    <section className="panel students-panel">
      {showHeading && <div className="panel-heading">
        <div><h2>Recently added students</h2><p>Your latest student records</p></div>
        {onViewAll && <button className="text-button" onClick={onViewAll}>View all <ArrowRight size={15} /></button>}
      </div>}
      <div className="table-scroll">
        <table>
          <thead><tr><th>Student</th><th>Student ID</th><th>Class</th><th>Course</th><th>Assigned teachers</th><th>Attendance</th><th>Status</th><th /></tr></thead>
          <tbody>
            {students.slice(0, limit ?? students.length).map((student) => (
              <tr key={student.id}>
                <td><div className="student-name"><Avatar initials={student.initials} color={student.color} small /><span><strong>{student.name}</strong>{(student.guardianName || student.contact) && <small>{[student.guardianName, student.contact].filter(Boolean).join(" · ")}</small>}</span></div></td>
                <td className="muted-cell">{student.id}</td>
                <td>{student.className}</td>
                <td>{courses.find((course) => course.id === student.courseId)?.title || "Not enrolled"}</td>
                <td>{teachers.filter((teacher) => teacher.classNames.includes(student.className)).map((teacher) => teacher.name).join(", ") || "Unassigned"}</td>
                <td><span className="attendance-value">{student.attendance}</span></td>
                <td><span className={`status-pill ${student.status === "Active" ? "status-active" : "status-review"}`}><i />{student.status}</span></td>
                <td>{onOpenProfile && <button className="secondary-button" onClick={() => onOpenProfile(student.id)}>Profile</button>}</td>
              </tr>
            ))}
            {students.length === 0 && <tr><td className="empty-row" colSpan="8">No students match your search.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function StudentDirectory({ students, teachers, courses, search, onAddStudent, onOpenProfile }) {
  const [selectedClass, setSelectedClass] = useState("All classes");
  const [selectedTeacher, setSelectedTeacher] = useState("all");
  const classes = ["All classes", ...new Set([...classOptions, ...students.map((student) => student.className)])];
  const selectedClassStudents = selectedClass === "All classes"
    ? students
    : students.filter((student) => student.className === selectedClass);
  const teacherClassNames = teachers.find((teacher) => teacher.id === selectedTeacher)?.classNames;
  const classStudents = teacherClassNames
    ? selectedClassStudents.filter((student) => teacherClassNames.includes(student.className))
    : selectedClassStudents;
  const term = search.trim().toLowerCase();
  const visibleStudents = term
    ? classStudents.filter((student) => `${student.name} ${student.id} ${student.className} ${student.guardianName || ""} ${student.contact || ""}`.toLowerCase().includes(term))
    : classStudents;
  const countForClass = (className) => className === "All classes"
    ? students.length
    : students.filter((student) => student.className === className).length;

  return (
    <div className="students-page">
      <div className="page-heading">
        <div><span className="eyebrow">INSTITUTION</span><h1>Students</h1><p>Browse student records by class and add students to the right class.</p></div>
        <button className="primary-button" onClick={() => onAddStudent(selectedClass === "All classes" ? classOptions[0] : selectedClass)}><Plus size={17} />Add student</button>
      </div>
      <section className="panel full-students-panel">
        <div className="panel-heading"><div><h2>Student directory</h2><p>{visibleStudents.length} student {visibleStudents.length === 1 ? "record" : "records"} · {selectedClass}{selectedTeacher !== "all" ? ` · ${teachers.find((teacher) => teacher.id === selectedTeacher)?.name || ""}` : ""}</p></div></div>
        <div className="class-filter-list" aria-label="Filter students by class">
          {classes.map((className) => (
            <button key={className} className={`class-filter${selectedClass === className ? " class-filter-active" : ""}`} aria-pressed={selectedClass === className} onClick={() => setSelectedClass(className)}>
              <span>{className}</span><small>{countForClass(className)}</small>
            </button>
          ))}
        </div>
        <label className="teacher-filter">Filter by teacher
          <select value={selectedTeacher} onChange={(event) => setSelectedTeacher(event.target.value)}>
            <option value="all">All teachers</option>
            {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
          </select>
        </label>
        <StudentTable students={visibleStudents} teachers={teachers} courses={courses} onOpenProfile={onOpenProfile} limit={null} showHeading={false} />
      </section>
    </div>
  );
}

function AdmissionsPage({ admissions, courses, classSubjects, onNewApplication, onCompleteAdmission, onCancelAdmission, onSaveClassSubjects }) {
  const admittedCount = admissions.filter((admission) => admission.status === "Admitted").length;
  return (
    <div className="students-page">
      <div className="page-heading">
        <div><span className="eyebrow">INSTITUTION</span><h1>Admissions</h1><p>Review applications and enroll admitted students into their assigned classes.</p></div>
        <button className="primary-button" disabled={courses.length === 0} title={courses.length === 0 ? "Add an active course before accepting applications." : undefined} onClick={onNewApplication}><Plus size={17} />New application</button>
      </div>
      <section className="panel full-students-panel">
        <div className="panel-heading"><div><h2>Applications</h2><p>{admissions.length} applications · {admittedCount} enrolled</p></div></div>
        {admissions.length ? (
          <div className="admission-list">
            {admissions.map((admission) => {
              const courseAvailable = courses.some((course) => course.id === admission.courseId && course.status === "active");
              const isAdmitted = admission.status === "Admitted";
              const isCancelled = admission.status === "Cancelled";
              return (
              <article className="admission-row" key={admission.id}>
                <span className="admission-avatar"><GraduationCap size={17} /></span>
                <div className="admission-copy">
                  <strong>{admission.name}</strong>
                  <small>{admission.className} · {courses.find((course) => course.id === admission.courseId)?.title || "Course unavailable"} · Guardian: {admission.guardianName} · {admission.contact}</small>
                  {admission.subjects?.length > 0 && <small>Subjects: {admission.subjects.join(", ")}</small>}
                </div>
                <span className={`admission-status${admission.status === "Admitted" ? " admission-status-done" : ""}`}>{admission.status}</span>
                <button className={isAdmitted || isCancelled || !courseAvailable ? "secondary-button" : "primary-button"} disabled={isAdmitted || isCancelled || !courseAvailable} onClick={() => onCompleteAdmission(admission.id)}>
                  {isAdmitted ? <><Check size={14} />Added to Students</> : isCancelled ? "Cancelled" : !courseAvailable ? "Course unavailable" : <><Check size={14} />Complete admission</>}
                </button>
                {!isCancelled && <button className="danger-button" onClick={() => onCancelAdmission(admission.id)}>{isAdmitted ? "Cancel admission" : "Cancel application"}</button>}
              </article>
              );
            })}
          </div>
        ) : (
          <div className="admissions-empty"><ClipboardList size={22} /><strong>No applications yet</strong><span>Add an application to start tracking admissions.</span></div>
        )}
      </section>
      <ClassSubjectManagement classSubjects={classSubjects} onSave={onSaveClassSubjects} />
    </div>
  );
}

function ClassSubjectManagement({ classSubjects, onSave }) {
  const [className, setClassName] = useState(classOptions[0]);
  const currentSubjects = classSubjects.find((item) => item.className === className)?.subjects || [];
  const [draft, setDraft] = useState(currentSubjects.join("\n"));

  useEffect(() => setDraft(currentSubjects.join("\n")), [className, classSubjects]);

  return (
    <section className="panel full-students-panel class-subject-management">
      <div className="panel-heading"><div><h2>Class-wise subjects</h2><p>Manage the subjects shown on admission forms for each class.</p></div></div>
      <div className="class-subject-editor">
        <label>Class
          <select value={className} onChange={(event) => setClassName(event.target.value)}>
            {classOptions.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <label>Subjects (one per line)
          <textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Mathematics&#10;Science" rows={5} />
        </label>
        <button className="primary-button" onClick={() => onSave(className, draft.split("\n").map((subject) => subject.trim()).filter(Boolean))}>
          <Check size={15} />Save class subjects
        </button>
      </div>
    </section>
  );
}

function StudentProfilePage({ student, admissions, courses, classSubjects, feeStructure, feeApproval, onBack, onOpenFees, backLabel = "Back to students" }) {
  const admission = admissions.find((item) => item.id === student.admissionId)
    || admissions.find((item) => item.studentId === student.id);
  const subjects = classSubjects.find((item) => item.className === student.className)?.subjects || admission?.subjects || [];
  const fee = calculateStudentFee(student, feeStructure, feeApproval);

  return (
    <div className="students-page">
      <div className="page-heading">
        <div><span className="eyebrow">STUDENT RECORD</span><h1>{student.name}</h1><p>{student.id} · {student.className}</p></div>
        <button className="secondary-button" onClick={onBack}><ChevronRight className="back-icon" size={16} />{backLabel}</button>
      </div>
      <section className="panel student-record-panel">
        <div className="panel-heading"><div><h2>Student profile</h2><p>Admission details and approved class information.</p></div></div>
        <dl className="student-record-grid">
          <div><dt>Student ID</dt><dd>{student.id}</dd></div>
          <div><dt>Class</dt><dd>{student.className}</dd></div>
          <div><dt>Course</dt><dd>{courses.find((course) => course.id === student.courseId)?.title || "Not enrolled"}</dd></div>
          <div><dt>Guardian</dt><dd>{student.guardianName || admission?.guardianName || "—"}</dd></div>
          <div><dt>Contact</dt><dd>{student.contact || admission?.contact || "—"}</dd></div>
        </dl>
      </section>
      <section className="panel student-record-panel">
        <div className="panel-heading"><div><h2>Admission form</h2><p>{admission ? `Application ${admission.id} · ${admission.status}` : "No submitted admission form is linked to this student."}</p></div></div>
        {admission ? (
          <dl className="student-record-grid">
            <div><dt>Applicant</dt><dd>{admission.name}</dd></div>
            <div><dt>Requested class</dt><dd>{admission.className}</dd></div>
            <div><dt>Course</dt><dd>{courses.find((course) => course.id === admission.courseId)?.title || "Course unavailable"}</dd></div>
            <div><dt>Guardian</dt><dd>{admission.guardianName || "—"}</dd></div>
            <div><dt>Contact</dt><dd>{admission.contact || "—"}</dd></div>
          </dl>
        ) : <p className="student-record-empty">This sample student was created outside the admission workflow.</p>}
        <div className="student-subjects"><strong>Subjects for {student.className}</strong><div>{subjects.length ? subjects.map((subject) => <span key={subject}>{subject}</span>) : <small>No subjects have been configured for this class.</small>}</div></div>
      </section>
      <section className="panel student-record-panel">
        <div className="panel-heading"><div><h2>Approved fees</h2><p>Only fee details approved by the administrator are shown.</p></div><button className="text-button" onClick={onOpenFees}>View fee details <ArrowRight size={14} /></button></div>
        {fee ? <FeeSummary fee={fee} approval={feeApproval} /> : <p className="student-record-empty">No fee option has been approved for this student yet.</p>}
      </section>
    </div>
  );
}

function FeeSummary({ fee, approval }) {
  return (
    <dl className="student-record-grid fee-summary-grid">
      <div><dt>Total class fees</dt><dd>{formatCurrency(fee.totalFee)}</dd></div>
      <div><dt>Approved payment option</dt><dd>{fee.percentage === null ? `Custom · ${formatCurrency(fee.payable)}` : `${fee.percentage}%`}</dd></div>
      <div><dt>Amount payable</dt><dd>{formatCurrency(fee.payable)}</dd></div>
      <div><dt>Amount paid</dt><dd>{formatCurrency(fee.paid)}</dd></div>
      <div><dt>Remaining balance</dt><dd>{formatCurrency(fee.balance)}</dd></div>
      <div><dt>Payment status</dt><dd><span className={`fee-status fee-status-${fee.status.toLowerCase()}`}>{fee.status}</span></dd></div>
      {approval?.option === "custom" && <div><dt>Approved by</dt><dd>Administrator</dd></div>}
    </dl>
  );
}

function FeeManagement({ students, feeStructures, studentFees, onSaveFeeStructure, onApproveStudentFee }) {
  return (
    <div className="students-page">
      <div className="page-heading">
        <div><span className="eyebrow">INSTITUTION · FINANCE</span><h1>Fee Structure Management</h1><p>Set class fees and approve each student's payment option.</p></div>
      </div>
      <section className="panel full-students-panel fee-structure-panel">
        <div className="panel-heading"><div><h2>Class fee structures</h2><p>Custom amounts can be approved per student only when enabled for that class.</p></div></div>
        <div className="fee-structure-list">
          {feeStructures.map((structure) => (
            <ClassFeeEditor key={structure.className} structure={structure} onSave={onSaveFeeStructure} />
          ))}
        </div>
      </section>
      <section className="panel full-students-panel">
        <div className="panel-heading"><div><h2>Student fee approvals</h2><p>Select an approved payment option and record payments. Students can only view these details.</p></div></div>
        <div className="fee-approval-list">
          {students.map((student) => {
            const structure = feeStructures.find((item) => item.className === student.className);
            return <StudentFeeApprovalRow
              key={student.id}
              student={student}
              structure={structure}
              approval={studentFees.find((item) => item.studentId === student.id)}
              onApprove={onApproveStudentFee}
            />;
          })}
          {students.length === 0 && <p className="student-record-empty">No student records are available.</p>}
        </div>
      </section>
    </div>
  );
}

function ClassFeeEditor({ structure, onSave }) {
  const [totalFee, setTotalFee] = useState(String(structure.totalFee));
  const [allowCustom, setAllowCustom] = useState(structure.allowCustom);

  useEffect(() => {
    setTotalFee(String(structure.totalFee));
    setAllowCustom(structure.allowCustom);
  }, [structure.totalFee, structure.allowCustom]);

  return (
    <form className="class-fee-row" onSubmit={(event) => {
      event.preventDefault();
      onSave(structure.className, Number(totalFee), allowCustom);
    }}>
      <strong>{structure.className}</strong>
      <label>Total fees (₹)<input type="number" min="0" step="1" required value={totalFee} onChange={(event) => setTotalFee(event.target.value)} /></label>
      <label className="fee-custom-toggle"><input type="checkbox" checked={allowCustom} onChange={(event) => setAllowCustom(event.target.checked)} />Allow custom amount</label>
      <button className="secondary-button" type="submit">Save structure</button>
    </form>
  );
}

function StudentFeeApprovalRow({ student, structure, approval, onApprove }) {
  const [option, setOption] = useState(approval?.option || "25");
  const [customAmount, setCustomAmount] = useState(String(approval?.customAmount || ""));
  const [amountPaid, setAmountPaid] = useState(String(approval?.amountPaid || 0));
  const fee = calculateStudentFee(student, structure, approval);

  useEffect(() => {
    setOption(approval?.option || "25");
    setCustomAmount(String(approval?.customAmount || ""));
    setAmountPaid(String(approval?.amountPaid || 0));
  }, [approval?.option, approval?.customAmount, approval?.amountPaid]);

  const canApprove = structure?.totalFee > 0;
  return (
    <form className="student-fee-row" onSubmit={(event) => {
      event.preventDefault();
      onApprove(student.id, option, Number(customAmount), Number(amountPaid));
    }}>
      <div className="student-fee-identity"><strong>{student.name}</strong><small>{student.id} · {student.className}</small></div>
      <label>Payment option
        <select value={option} disabled={!canApprove} onChange={(event) => setOption(event.target.value)}>
          <option value="25">25%</option><option value="50">50%</option><option value="100">100%</option>
          {structure?.allowCustom && <option value="custom">Custom amount</option>}
        </select>
      </label>
      {option === "custom" && <label>Approved amount (₹)<input type="number" min="0" max={structure?.totalFee || undefined} step="1" value={customAmount} onChange={(event) => setCustomAmount(event.target.value)} required /></label>}
      <label>Amount paid (₹)<input type="number" min="0" max={structure?.totalFee || undefined} step="1" value={amountPaid} onChange={(event) => setAmountPaid(event.target.value)} required /></label>
      <div className="student-fee-calculated">
        <span>Payable <strong>{fee ? formatCurrency(fee.payable) : "Not approved"}</strong></span>
        <span>Balance <strong>{fee ? formatCurrency(fee.balance) : "—"}</strong></span>
      </div>
      <button className="primary-button" type="submit" disabled={!canApprove}>Approve & save</button>
    </form>
  );
}

function StudentFeesPage({ student, feeStructure, approval }) {
  const fee = student && calculateStudentFee(student, feeStructure, approval);
  return (
    <div className="students-page">
      <div className="page-heading"><div><span className="eyebrow">STUDENT APP · FINANCE</span><h1>My Fees</h1><p>Your approved fee structure and payment status.</p></div></div>
      {!student ? <section className="panel teacher-empty-panel">No student profile is linked to this account.</section>
        : fee ? <section className="panel student-record-panel"><div className="panel-heading"><div><h2>{student.className} fee statement</h2><p>Approved by the administrator · Read only</p></div></div><FeeSummary fee={fee} approval={approval} /></section>
          : <section className="panel teacher-empty-panel">Your class fee structure has not been approved yet.</section>}
    </div>
  );
}

function TeacherManagement({ teachers, students, onAddTeacher, onEditTeacher, onManageClass }) {
  return (
    <div className="students-page">
      <div className="page-heading">
        <div><span className="eyebrow">INSTITUTION · STAFF</span><h1>Teacher Management</h1><p>Manage teacher profiles, class assignments, and class rosters.</p></div>
        <button className="primary-button" onClick={onAddTeacher}><Plus size={17} />Add teacher</button>
      </div>
      <section className="teacher-total-card">
        <span className="teacher-total-icon"><UsersRound size={18} /></span>
        <span><small>Number of teachers</small><strong>{teachers.length}</strong></span>
      </section>
      <section className="panel full-students-panel teacher-directory-panel">
        <div className="panel-heading"><div><h2>Teacher directory</h2><p>All teacher profiles and their current class assignments.</p></div></div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Teacher</th><th>Contact</th><th>Assigned classes</th><th>Students</th><th /></tr></thead>
            <tbody>
              {teachers.map((teacher) => {
                const assignedStudents = students.filter((student) => teacher.classNames.includes(student.className));
                return (
                  <tr key={teacher.id}>
                    <td><div className="teacher-directory-name"><Avatar initials={teacher.initials} color={teacher.color} small /><span><strong>{teacher.name}</strong><small>{teacher.title}</small></span></div></td>
                    <td className="muted-cell">{teacher.email}</td>
                    <td>{teacher.classNames.length ? teacher.classNames.join(", ") : "No classes assigned"}</td>
                    <td>{assignedStudents.length}</td>
                    <td><button className="secondary-button teacher-edit-button" onClick={() => onEditTeacher(teacher)}>Edit</button></td>
                  </tr>
                );
              })}
              {teachers.length === 0 && <tr><td className="empty-row" colSpan="5">No teacher profiles yet. Add a teacher to get started.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <div className="teacher-class-grid teacher-admin-class-grid">
        {classOptions.map((className) => {
          const assignedTeachers = teachers.filter((teacher) => teacher.classNames.includes(className));
          const classStudents = students.filter((student) => student.className === className);
          return (
            <section className="panel teacher-assignment-card" key={className}>
              <div className="panel-heading"><div><h2>{className}</h2><p>{assignedTeachers.length} assigned {assignedTeachers.length === 1 ? "teacher" : "teachers"}</p></div><span className="participant-count">{classStudents.length} {classStudents.length === 1 ? "student" : "students"}</span></div>
              <div className="assigned-teacher-list">
                {assignedTeachers.length
                  ? assignedTeachers.map((teacher) => <div className="assigned-teacher" key={teacher.id}><Avatar initials={teacher.initials} color={teacher.color} small /><span><strong>{teacher.name}</strong><small>{teacher.title}</small></span></div>)
                  : <p className="teacher-empty-inline">No teachers assigned to this class.</p>}
              </div>
              <div className="teacher-student-mapping"><strong>Students in this class</strong><small>{classStudents.length ? classStudents.map((student) => student.name).join(", ") : "No students enrolled yet."}</small></div>
              <button className="secondary-button teacher-manage-button" onClick={() => onManageClass(className)}>Manage class assignments</button>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function TeacherEditorModal({ teacher, onClose, onSave }) {
  const [name, setName] = useState(teacher?.name || "");
  const [title, setTitle] = useState(teacher?.title || "");
  const [email, setEmail] = useState(teacher?.email || "");
  const [classNames, setClassNames] = useState(teacher?.classNames || []);
  function toggleClass(className) {
    setClassNames((current) => current.includes(className)
      ? current.filter((item) => item !== className)
      : [...current, className]);
  }
  function submit(event) {
    event.preventDefault();
    const saved = onSave({ ...teacher, name: name.trim(), title: title.trim(), email: email.trim(), classNames });
    if (saved) onClose();
  }
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal teacher-modal" role="dialog" aria-modal="true" aria-labelledby="teacher-modal-title">
        <button className="icon-button modal-close" onClick={onClose} aria-label="Close dialog"><X size={18} /></button>
        <div className="modal-icon"><UsersRound size={20} /></div>
        <span className="eyebrow">TEACHER DIRECTORY</span>
        <h2 id="teacher-modal-title">{teacher ? "Edit teacher" : "Add teacher"}</h2>
        <p>Update teacher details and select their assigned classes.</p>
        <form onSubmit={submit}>
          <label htmlFor="teacher-name">Full name</label>
          <input id="teacher-name" autoFocus required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Meera Shah" />
          <label htmlFor="teacher-title">Role or subject</label>
          <input id="teacher-title" required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Mathematics Teacher" />
          <label htmlFor="teacher-email">Email</label>
          <input id="teacher-email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="teacher@school.edu" />
          <fieldset className="teacher-class-picker">
            <legend>Assigned classes</legend>
            <div>{classOptions.map((className) => <label className="teacher-class-checkbox" key={className}><input type="checkbox" checked={classNames.includes(className)} onChange={() => toggleClass(className)} />{className}</label>)}</div>
          </fieldset>
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Check size={15} />Save teacher</button></div>
        </form>
      </section>
    </div>
  );
}

function ClassAssignmentModal({ className, teachers, onClose, onSave }) {
  const [teacherIds, setTeacherIds] = useState(() => teachers.filter((teacher) => teacher.classNames.includes(className)).map((teacher) => teacher.id));
  function toggleTeacher(teacherId) {
    setTeacherIds((current) => current.includes(teacherId)
      ? current.filter((id) => id !== teacherId)
      : [...current, teacherId]);
  }
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal teacher-modal" role="dialog" aria-modal="true" aria-labelledby="class-assignment-title">
        <button className="icon-button modal-close" onClick={onClose} aria-label="Close dialog"><X size={18} /></button>
        <div className="modal-icon"><BookOpen size={20} /></div>
        <span className="eyebrow">CLASS ASSIGNMENTS</span>
        <h2 id="class-assignment-title">{className}</h2>
        <p>Select every teacher assigned to this class. Students in this class are automatically included in their rosters.</p>
        <div className="teacher-assignment-options">
          {teachers.map((teacher) => <label className="teacher-assignment-option" key={teacher.id}>
            <input type="checkbox" checked={teacherIds.includes(teacher.id)} onChange={() => toggleTeacher(teacher.id)} />
            <Avatar initials={teacher.initials} color={teacher.color} small />
            <span><strong>{teacher.name}</strong><small>{teacher.title} · {teacher.email}</small></span>
          </label>)}
          {teachers.length === 0 && <p className="teacher-empty-inline">Add teacher profiles before assigning this class.</p>}
        </div>
        <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="button" className="primary-button" onClick={() => { onSave(className, teacherIds); onClose(); }}><Check size={15} />Save assignments</button></div>
      </section>
    </div>
  );
}

function CourseManagement({ courses, students, teachers, admissions, timetableEntries, onAddCourse, onEditCourse, onArchiveCourse, onRestoreCourse, onDeleteCourse, onMoveStudent, onRemoveStudent }) {
  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const selectedCourse = courses.find((course) => course.id === selectedCourseId);
  const activeCourses = courses.filter((course) => course.status === "active");
  const totalEnrollments = courses.reduce((total, course) => total + students.filter((student) => student.courseId === course.id).length, 0);

  if (selectedCourse) {
    const enrolledStudents = students.filter((student) => student.courseId === selectedCourse.id);
    const courseAdmissions = admissions.filter((admission) => admission.courseId === selectedCourse.id);
    return (
      <div className="students-page">
        <div className="page-heading">
          <div><span className="eyebrow">COURSE MANAGEMENT</span><h1>{selectedCourse.title}</h1><p>{selectedCourse.description || "No course description added."}</p></div>
          <button className="secondary-button" onClick={() => setSelectedCourseId(null)}><ChevronRight className="back-icon" size={16} />All courses</button>
        </div>
        <section className="course-detail-summary">
          <div><span>Status</span><strong className={`course-status course-status-${selectedCourse.status}`}>{selectedCourse.status === "active" ? "Available for enrollment" : "Archived"}</strong></div>
          <div><span>Enrolled students</span><strong>{enrolledStudents.length}</strong></div>
          <button className="secondary-button" onClick={() => onEditCourse(selectedCourse)}>Edit course</button>
        </section>
        <section className="panel full-students-panel course-enrollment-panel">
          <div className="panel-heading"><div><h2>Course enrollment records</h2><p>Move a student to another active course or remove their enrollment.</p></div></div>
          <CourseEnrollmentTable students={enrolledStudents} courses={courses} teachers={teachers} onMoveStudent={onMoveStudent} onRemoveStudent={onRemoveStudent} />
        </section>
        <section className="panel full-students-panel course-enrollment-panel">
          <div className="panel-heading"><div><h2>Admission records</h2><p>{courseAdmissions.length} applications linked to this course, including completed and cancelled admissions.</p></div></div>
          <CourseAdmissionTable admissions={courseAdmissions} />
        </section>
      </div>
    );
  }

  return (
    <div className="students-page">
      <div className="page-heading">
        <div><span className="eyebrow">INSTITUTION · LEARNING</span><h1>Course Management</h1><p>Create courses, manage enrollment, and review course-wise student counts.</p></div>
        <button className="primary-button" onClick={onAddCourse}><Plus size={17} />Add course</button>
      </div>
      <section className="course-overview-metrics">
        <article className="panel"><span>Available courses</span><strong>{activeCourses.length}</strong></article>
        <article className="panel"><span>Total course enrollments</span><strong>{totalEnrollments}</strong></article>
      </section>
      <section className="panel full-students-panel course-catalog-panel">
        <div className="panel-heading"><div><h2>Course catalog</h2><p>Only active courses are available for student enrollment. Archived courses retain their records.</p></div></div>
        <div className="course-card-grid">
          {courses.map((course) => {
            const count = students.filter((student) => student.courseId === course.id).length;
            const admissionCount = admissions.filter((admission) => admission.courseId === course.id).length;
            const timetableCount = timetableEntries.filter((entry) => entry.courseId === course.id).length;
            const hasRecords = count > 0 || admissionCount > 0 || timetableCount > 0;
            return (
              <article className="course-card" key={course.id}>
                <div className="course-card-heading"><span className="course-icon"><BookOpen size={17} /></span><span className={`course-status course-status-${course.status}`}>{course.status === "active" ? "Available" : "Archived"}</span></div>
                <h3>{course.title}</h3>
                <p>{course.description || "No course description added."}</p>
                <div className="course-card-count"><strong>{count}</strong><span>enrolled {count === 1 ? "student" : "students"}</span></div>
                <button className="text-button course-view-button" onClick={() => setSelectedCourseId(course.id)}>View student list <ArrowRight size={14} /></button>
                <div className="course-card-actions">
                  <button className="secondary-button" onClick={() => onEditCourse(course)}>Edit</button>
                  {course.status === "active"
                    ? <button className="secondary-button" onClick={() => onArchiveCourse(course.id)}>Archive</button>
                    : <button className="secondary-button" onClick={() => onRestoreCourse(course.id)}>Restore</button>}
                  <button className="danger-button" disabled={hasRecords} title={hasRecords ? "Archive this course to preserve its records." : "Delete this empty course."} onClick={() => onDeleteCourse(course.id)}>Delete</button>
                </div>
                {hasRecords && <small className="course-retention-note">Delete is disabled while enrollment, admission, or timetable records exist. Archive to preserve them.</small>}
              </article>
            );
          })}
          {courses.length === 0 && <div className="course-empty-state"><BookOpen size={22} /><strong>No courses yet</strong><span>Add a course to make it available for student enrollment.</span></div>}
        </div>
      </section>
    </div>
  );
}

function CourseEnrollmentTable({ students, courses, teachers, onMoveStudent, onRemoveStudent }) {
  return (
    <div className="table-scroll">
      <table>
        <thead><tr><th>Student</th><th>Student ID</th><th>Class</th><th>Assigned teachers</th><th>Course enrollment</th><th /></tr></thead>
        <tbody>
          {students.map((student) => (
            <tr key={student.id}>
              <td><div className="student-name"><Avatar initials={student.initials} color={student.color} small /><span><strong>{student.name}</strong>{(student.guardianName || student.contact) && <small>{[student.guardianName, student.contact].filter(Boolean).join(" · ")}</small>}</span></div></td>
              <td className="muted-cell">{student.id}</td>
              <td>{student.className}</td>
              <td>{teachers.filter((teacher) => teacher.classNames.includes(student.className)).map((teacher) => teacher.name).join(", ") || "Unassigned"}</td>
              <td><select className="course-enrollment-select" aria-label={`Change course for ${student.name}`} value={student.courseId || ""} onChange={(event) => onMoveStudent(student.id, event.target.value || null)}>
                <option value="">Not enrolled</option>
                {courses.filter((course) => course.status === "active" || course.id === student.courseId).map((course) => <option key={course.id} value={course.id}>{course.title}{course.status === "archived" ? " (archived)" : ""}</option>)}
              </select></td>
              <td><button className="danger-button" onClick={() => onRemoveStudent(student.id)}>Remove enrollment</button></td>
            </tr>
          ))}
          {students.length === 0 && <tr><td className="empty-row" colSpan="6">No students are enrolled in this course.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function CourseAdmissionTable({ admissions }) {
  return (
    <div className="table-scroll">
      <table>
        <thead><tr><th>Applicant or student</th><th>Class</th><th>Guardian</th><th>Status</th><th>Student ID</th></tr></thead>
        <tbody>
          {admissions.map((admission) => <tr key={admission.id}>
            <td>{admission.name}</td>
            <td>{admission.className}</td>
            <td>{admission.guardianName} · {admission.contact}</td>
            <td>{admission.status}</td>
            <td>{admission.studentId || "—"}</td>
          </tr>)}
          {admissions.length === 0 && <tr><td className="empty-row" colSpan="5">No admission records for this course.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function StudentCoursesPage({ student, courses, students, onEnroll }) {
  const activeCourses = courses.filter((course) => course.status === "active");
  const enrolledCourse = courses.find((course) => course.id === student?.courseId);
  return (
    <div className="students-page">
      <div className="page-heading">
        <div><span className="eyebrow">RAKINI STUDENT APP · COURSE ENROLLMENT</span><h1>My Courses</h1><p>Choose an available course for your student account.</p></div>
      </div>
      {!student ? <section className="panel teacher-empty-panel">No student profile is linked to this account.</section> : <>
        {enrolledCourse && <section className="student-current-course"><span className="course-icon"><BookOpen size={17} /></span><span><small>Your current course</small><strong>{enrolledCourse.title}</strong></span><span className={`course-status course-status-${enrolledCourse.status}`}>{enrolledCourse.status === "active" ? "Enrolled" : "Archived course"}</span></section>}
        <section className="panel full-students-panel course-catalog-panel">
          <div className="panel-heading"><div><h2>Available courses</h2><p>Only courses published by the school can be selected.</p></div></div>
          <div className="course-card-grid">
            {activeCourses.map((course) => {
              const isEnrolled = student.courseId === course.id;
              const count = students.filter((item) => item.courseId === course.id).length;
              return (
                <article className="course-card course-card-student" key={course.id}>
                  <div className="course-card-heading"><span className="course-icon"><BookOpen size={17} /></span><span className="course-card-count"><strong>{count}</strong><small>enrolled</small></span></div>
                  <h3>{course.title}</h3>
                  <p>{course.description || "Course details will be shared by your school."}</p>
                  <button className={isEnrolled ? "secondary-button" : "primary-button"} disabled={Boolean(student.courseId) && !isEnrolled} onClick={() => onEnroll(course.id)}>
                    {isEnrolled ? "Enrolled" : student.courseId ? "One course per student" : "Enroll in course"}
                  </button>
                </article>
              );
            })}
            {activeCourses.length === 0 && <div className="course-empty-state"><BookOpen size={22} /><strong>No courses are open</strong><span>Check back when the school publishes a course.</span></div>}
          </div>
          {student.courseId && <p className="course-enrollment-limit">Students can enroll in one course. Contact the administrator to change your course.</p>}
        </section>
      </>}
    </div>
  );
}

function CourseEditorModal({ course, onClose, onSave }) {
  const [title, setTitle] = useState(course?.title || "");
  const [description, setDescription] = useState(course?.description || "");
  function submit(event) {
    event.preventDefault();
    if (onSave({ ...course, title: title.trim(), description: description.trim() })) onClose();
  }
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="course-modal-title">
        <button className="icon-button modal-close" onClick={onClose} aria-label="Close dialog"><X size={18} /></button>
        <div className="modal-icon"><BookOpen size={20} /></div>
        <span className="eyebrow">COURSE CATALOG</span>
        <h2 id="course-modal-title">{course ? "Edit course" : "Add course"}</h2>
        <p>Active courses are listed for student enrollment.</p>
        <form onSubmit={submit}>
          <label htmlFor="course-title">Course name</label>
          <input id="course-title" autoFocus required maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Mathematics" />
          <label htmlFor="course-description">Course details</label>
          <textarea id="course-description" rows="4" maxLength="500" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe this course for students and administrators." />
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Check size={15} />Save course</button></div>
        </form>
      </section>
    </div>
  );
}

function TimetableManagement({ courses, teachers, entries, onSaveEntry, onDeleteEntry }) {
  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const [editingEntry, setEditingEntry] = useState(null);
  const selectedCourse = courses.find((course) => course.id === selectedCourseId);
  const courseEntries = entries.filter((entry) => entry.courseId === selectedCourse?.id);

  function openEntryEditor(entry = null) {
    setEditingEntry(entry || {});
  }

  return (
    <div className="students-page timetable-page">
      {!selectedCourse ? <>
        <div className="page-heading">
          <div><span className="eyebrow">INSTITUTION · SCHEDULING</span><h1>Course Timetables</h1><p>Select a course to view and manage its weekly timetable.</p></div>
        </div>
        <section className="timetable-course-grid" aria-label="Courses and their timetables">
          {courses.map((course) => {
            const count = entries.filter((entry) => entry.courseId === course.id).length;
            return (
              <button type="button" className="panel timetable-course-card" key={course.id} onClick={() => setSelectedCourseId(course.id)}>
                <span className="course-icon"><CalendarDays size={17} /></span>
                <span className="timetable-course-copy"><strong>{course.title}</strong><small>{count} scheduled {count === 1 ? "session" : "sessions"} · Monday to Saturday</small></span>
                <span className={`course-status course-status-${course.status}`}>{course.status === "active" ? "Active" : "Archived"}</span>
                <ChevronRight size={16} />
              </button>
            );
          })}
          {courses.length === 0 && <div className="panel course-empty-state"><BookOpen size={22} /><strong>No courses available</strong><span>Add courses before creating timetables.</span></div>}
        </section>
      </> : <>
        <div className="page-heading timetable-heading">
          <div><span className="eyebrow">COURSE TIMETABLE</span><h1>{selectedCourse.title}</h1><p>Weekly schedule · Monday to Saturday</p></div>
          <div className="timetable-heading-actions">
            <button type="button" className="secondary-button" onClick={() => setSelectedCourseId(null)}><ChevronRight className="back-icon" size={16} />All courses</button>
            <button type="button" className="primary-button" disabled={selectedCourse.status !== "active" || teachers.length === 0} title={teachers.length === 0 ? "Add a teacher before scheduling sessions." : selectedCourse.status !== "active" ? "Restore this course to add sessions." : undefined} onClick={() => openEntryEditor()}><Plus size={16} />Add timetable entry</button>
          </div>
        </div>
        {selectedCourse.status === "archived" && <div className="timetable-archived-note">This course is archived. Existing timetable entries are available to view and edit, but new sessions cannot be added.</div>}
        {teachers.length === 0 && selectedCourse.status === "active" && <div className="timetable-archived-note">Add a teacher profile before creating timetable entries.</div>}
        <div className="timetable-week-scroll">
          <div className="timetable-week" aria-label={`${selectedCourse.title} weekly timetable`}>
            {timetableDays.map((day) => {
              const dayEntries = courseEntries.filter((entry) => entry.day === day).sort((a, b) => a.startTime.localeCompare(b.startTime));
              return (
                <section className="timetable-day" key={day}>
                  <h2>{day}</h2>
                  <div className="timetable-day-entries">
                    {dayEntries.map((entry) => {
                      const teacher = teachers.find((item) => item.id === entry.teacherId);
                      return (
                        <article className="timetable-entry-card" key={entry.id}>
                          <span className="timetable-entry-time"><Clock3 size={12} />{entry.startTime}–{entry.endTime}</span>
                          <strong>{entry.subject}</strong>
                          <span className="timetable-entry-teacher">{teacher ? <Avatar initials={teacher.initials} color={teacher.color} small /> : null}{teacher?.name || "Teacher unavailable"}</span>
                          {entry.room && <span className="timetable-entry-room"><MapPin size={11} />{entry.room}</span>}
                          <div className="timetable-entry-actions">
                            <button type="button" aria-label={`Edit ${entry.subject}`} onClick={() => openEntryEditor(entry)}><Pencil size={12} />Edit</button>
                            <button type="button" aria-label={`Delete ${entry.subject}`} onClick={() => onDeleteEntry(entry.id)}><Trash2 size={12} />Delete</button>
                          </div>
                        </article>
                      );
                    })}
                    {dayEntries.length === 0 && <span className="timetable-day-empty">No sessions</span>}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </>}
      {editingEntry && selectedCourse && <TimetableEntryModal course={selectedCourse} teachers={teachers} entry={editingEntry.id ? editingEntry : null} onClose={() => setEditingEntry(null)} onSave={(entry) => onSaveEntry(entry)} />}
    </div>
  );
}

function TimetableEntryModal({ course, teachers, entry, onClose, onSave }) {
  const [subject, setSubject] = useState(entry?.subject || "");
  const [teacherId, setTeacherId] = useState(entry?.teacherId || teachers[0]?.id || "");
  const [day, setDay] = useState(entry?.day || timetableDays[0]);
  const [startTime, setStartTime] = useState(entry?.startTime || "");
  const [endTime, setEndTime] = useState(entry?.endTime || "");
  const [room, setRoom] = useState(entry?.room || "");

  function submit(event) {
    event.preventDefault();
    if (onSave({
      ...entry,
      courseId: course.id,
      subject: subject.trim(),
      teacherId,
      day,
      startTime,
      endTime,
      room: room.trim(),
    })) onClose();
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal timetable-entry-modal" role="dialog" aria-modal="true" aria-labelledby="timetable-entry-title">
        <button type="button" className="icon-button modal-close" onClick={onClose} aria-label="Close dialog"><X size={18} /></button>
        <div className="modal-icon"><CalendarDays size={20} /></div>
        <span className="eyebrow">{course.title}</span>
        <h2 id="timetable-entry-title">{entry ? "Edit timetable entry" : "Add timetable entry"}</h2>
        <p>Set the subject, teacher, day, time, and room for this course.</p>
        <form onSubmit={submit}>
          <label htmlFor="timetable-subject">Subject name</label>
          <input id="timetable-subject" autoFocus required maxLength={100} value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="e.g. Algebra" />
          <label htmlFor="timetable-teacher">Assigned teacher</label>
          <select id="timetable-teacher" required value={teacherId} onChange={(event) => setTeacherId(event.target.value)}>
            {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name} · {teacher.title}</option>)}
          </select>
          <label htmlFor="timetable-day">Day</label>
          <select id="timetable-day" value={day} onChange={(event) => setDay(event.target.value)}>
            {timetableDays.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <div className="timetable-time-fields">
            <div><label htmlFor="timetable-start">Start time</label><input id="timetable-start" type="time" required value={startTime} onChange={(event) => setStartTime(event.target.value)} /></div>
            <div><label htmlFor="timetable-end">End time</label><input id="timetable-end" type="time" required value={endTime} onChange={(event) => setEndTime(event.target.value)} /></div>
          </div>
          <label htmlFor="timetable-room">Classroom or lecture room <span>(optional)</span></label>
          <input id="timetable-room" maxLength={80} value={room} onChange={(event) => setRoom(event.target.value)} placeholder="e.g. Room 204" />
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Check size={15} />Save entry</button></div>
        </form>
      </section>
    </div>
  );
}

function AttendanceCard({ date }) {
  return (
    <section className="panel attendance-panel">
      <div className="panel-heading">
        <div><h2>Today's attendance</h2><p>{date}</p></div>
        <button className="icon-button" aria-label="Attendance options"><MoreHorizontal size={18} /></button>
      </div>
      <div className="attendance-content">
        <div className="donut-wrap"><div className="donut"><div className="donut-center"><strong>94.2%</strong><span>Present</span></div></div></div>
        <div className="attendance-legend">
          <div><span className="legend-dot present" />Present <strong>2,675</strong></div>
          <div><span className="legend-dot absent" />Absent <strong>124</strong></div>
          <div><span className="legend-dot late" />Late <strong>41</strong></div>
        </div>
      </div>
      <button className="panel-link">View attendance report <ArrowRight size={14} /></button>
    </section>
  );
}

function OverviewChart({ range, setRange }) {
  const points = range === "This year"
    ? "0,105 43,91 86,98 129,66 172,74 215,50 258,61 301,29 344,37 387,15"
    : "0,93 43,83 86,71 129,87 172,58 215,66 258,42 301,49 344,24 387,13";
  return (
    <section className="panel chart-panel">
      <div className="panel-heading chart-heading">
        <div><h2>Student overview</h2><p>Student enrollment over time</p></div>
        <button className="select-button" onClick={() => setRange(range === "This year" ? "Last 6 months" : "This year")}>{range}<ChevronDown size={14} /></button>
      </div>
      <div className="chart-legend"><span /><strong>Enrolled students</strong><small>+12.8%</small><span className="legend-note">compared to last year</span></div>
      <div className="chart-area">
        <div className="y-labels"><span>3,000</span><span>2,500</span><span>2,000</span><span>1,500</span></div>
        <div className="chart-plot">
          <svg viewBox="0 0 390 130" preserveAspectRatio="none" role="img" aria-label="Student enrollment chart trending upward">
            <defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#6486e8" stopOpacity=".19" /><stop offset="100%" stopColor="#6486e8" stopOpacity="0" /></linearGradient></defs>
            {[10, 40, 70, 100].map((y) => <line key={y} x1="0" x2="390" y1={y} y2={y} className="chart-grid" />)}
            <polygon points={`0,130 ${points} 390,130`} fill="url(#chartFill)" />
            <polyline points={points} fill="none" className="chart-line" />
            <circle cx="387" cy={range === "This year" ? "15" : "13"} r="4" className="chart-point" />
          </svg>
          <div className="x-labels">{["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"].map((label, index) => <span key={label}>{index % 2 === 0 ? label : ""}</span>)}</div>
        </div>
      </div>
    </section>
  );
}

function ScheduleCard({ date, onOpenTimetable }) {
  return (
    <section className="panel schedule-panel">
      <div className="panel-heading">
        <div><h2>Today's schedule</h2><p>{date}</p></div>
        <button className="icon-button" aria-label="Schedule options"><MoreHorizontal size={18} /></button>
      </div>
      <div className="schedule-list">
        {schedule.map((item, index) => (
          <div className="schedule-item" key={item.subject}>
            <div className="schedule-time"><strong>{item.time}</strong><span>{item.end}</span></div>
            <div className={`schedule-marker ${index === 0 ? "marker-current" : ""}`}><span /></div>
            <div className="schedule-details">
              <strong>{item.subject}</strong><span>{item.grade}</span>
              <div className="teacher-line"><Avatar initials={item.initials} color={item.color} small />{item.teacher}</div>
            </div>
          </div>
        ))}
      </div>
      <button className="panel-link" onClick={onOpenTimetable}>Open full timetable <ArrowRight size={14} /></button>
    </section>
  );
}

function ModulePage({ name, onBack }) {
  const info = moduleInfo[name];
  const Icon = info.icon;
  return (
    <div className="module-page">
      <div className="page-heading">
        <div><span className="eyebrow">RAKINI WORKSPACE</span><h1>{info.title}</h1><p>{info.description}</p></div>
        <button className="secondary-button" onClick={onBack}><ChevronRight className="back-icon" size={16} />Back to overview</button>
      </div>
      <div className="module-stats">
        {info.stats.map(([label, value]) => <article className="module-stat" key={label}><span>{label}</span><strong>{value}</strong></article>)}
      </div>
      <div className="module-content-grid">
        <section className="panel module-main-panel">
          <div className="module-icon"><Icon size={21} /></div>
          <span className="eyebrow">MODULE PREVIEW</span>
          <h2>{name} workspace</h2>
          <p>This starter workspace gives your team a single place to manage {name.toLowerCase()} as part of the Rakini education ecosystem.</p>
          <div className="feature-list">{info.features.map((feature) => <div key={feature}><span><Check size={14} /></span>{feature}</div>)}</div>
          <div className="preview-note"><Sparkles size={16} /><span>Connected workflows and institution data can be added as the platform grows.</span></div>
        </section>
        <section className="panel activity-panel">
          <div className="panel-heading"><div><h2>At a glance</h2><p>Sample workspace activity</p></div><span className="demo-label">DEMO</span></div>
          <div className="activity-list">{info.activity.map((item, index) => <div key={item}><span className={`activity-index index-${index}`}>{index + 1}</span><p>{item}</p><ChevronRight size={15} /></div>)}</div>
        </section>
      </div>
    </div>
  );
}

function PortalMetric({ icon: Icon, label, value, detail, tone }) {
  return (
    <article className="portal-metric">
      <span className={`portal-metric-icon ${tone}`}><Icon size={17} /></span>
      <span className="portal-metric-label">{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function TeacherDashboard({ date, teacher, students, onNavigate }) {
  const classNames = teacher?.classNames || [];
  const todaysClasses = schedule.filter((item) => classNames.includes(item.className));
  const assignedStudents = students.filter((student) => classNames.includes(student.className));
  return (
    <div className="portal-page">
      <div className="page-heading">
        <div><span className="eyebrow">RAKINI TEACHER APP · {date.toLocaleUpperCase("en-US")}</span><h1>Your teaching day</h1><p>{teacher ? `Welcome back, ${teacher.name}. Here's your assigned classes and students.` : "Your account is not linked to a teacher profile."}</p></div>
        <button className="primary-button" onClick={() => onNavigate("Attendance")}><CalendarCheck size={16} />Take attendance</button>
      </div>
      <section className="portal-metrics">
        <PortalMetric icon={BookOpen} label="Classes today" value={todaysClasses.length} detail={`Across ${classNames.length} assigned classes`} tone="stat-violet" />
        <PortalMetric icon={UsersRound} label="My students" value={assignedStudents.length} detail="In your assigned classes" tone="stat-blue" />
        <PortalMetric icon={ClipboardList} label="To review" value="18" detail="Assignment submissions" tone="stat-orange" />
        <PortalMetric icon={CalendarCheck} label="Attendance" value="2 left" detail="Registers to complete" tone="stat-green" />
      </section>
      <div className="portal-content-grid">
        <section className="panel portal-panel">
          <div className="panel-heading"><div><h2>Today's classes</h2><p>Your assigned schedule · {date}</p></div><button className="text-button" onClick={() => onNavigate("My Classes")}>My classes <ArrowRight size={14} /></button></div>
          <div className="portal-class-list">
            {todaysClasses.map((item, index) => (
              <button className="portal-class-row" key={item.subject} onClick={() => onNavigate("My Classes")}>
                <span className="portal-class-time">{item.time}<small>{item.end}</small></span>
                <Avatar initials={teacher?.initials || item.initials} color={teacher?.color || item.color} />
                <span className="portal-class-copy"><strong>{item.subject}</strong><small>{item.grade}</small></span>
                <span className={`class-state${index === 0 ? " class-state-now" : ""}`}>{index === 0 ? "Up next" : "Upcoming"}</span>
                <ChevronRight size={15} />
              </button>
            ))}
            {todaysClasses.length === 0 && <p className="teacher-empty-inline">{teacher ? "No classes are assigned to your schedule yet." : "Contact your administrator to link your teacher profile."}</p>}
          </div>
        </section>
        <section className="panel portal-panel">
          <div className="panel-heading"><div><h2>Teaching focus</h2><p>Things to take care of today</p></div><span className="demo-label">DEMO</span></div>
          <button className="portal-task" onClick={() => onNavigate("Attendance")}><span className="portal-task-icon task-green"><CalendarCheck size={16} /></span><span><strong>Complete attendance</strong><small>2 class registers remaining</small></span><ChevronRight size={15} /></button>
          <button className="portal-task" onClick={() => onNavigate("Assignments")}><span className="portal-task-icon task-purple"><ClipboardList size={16} /></span><span><strong>Review assignments</strong><small>18 submissions waiting</small></span><ChevronRight size={15} /></button>
          <button className="portal-task" onClick={() => onNavigate("Lesson Planner")}><span className="portal-task-icon task-orange"><CalendarDays size={16} /></span><span><strong>Prepare next lesson</strong><small>Algebra · Grade 10 · Tomorrow</small></span><ChevronRight size={15} /></button>
        </section>
      </div>
      <button className="portal-ai-banner" onClick={() => onNavigate("AI Teacher")}><span className="portal-ai-icon"><Sparkles size={18} /></span><span><strong>Meet your AI Teacher assistant</strong><small>Explore lesson planning and classroom ideas. AI features are a preview in this demo.</small></span><ArrowRight size={17} /></button>
    </div>
  );
}

function TeacherClassesPage({ teacher, students, teachers, onBack }) {
  const classNames = teacher?.classNames || [];
  return (
    <div className="students-page">
      <div className="page-heading">
        <div><span className="eyebrow">TEACHER WORKSPACE</span><h1>My Classes</h1><p>{teacher ? `Students are shown only for classes assigned to ${teacher.name}.` : "No teacher profile is linked to this account."}</p></div>
        <button className="secondary-button" onClick={onBack}><ChevronRight className="back-icon" size={16} />Back to dashboard</button>
      </div>
      {teacher && classNames.length > 0 ? (
        <div className="teacher-class-grid">
          {classNames.map((className) => {
            const classStudents = students.filter((student) => student.className === className);
            const classTeachers = teachers.filter((item) => item.classNames.includes(className));
            return (
              <section className="panel teacher-roster-panel" key={className}>
                <div className="panel-heading"><div><h2>{className}</h2><p>Assigned teachers: {classTeachers.map((item) => item.name).join(", ") || "None"}</p></div><span className="participant-count">{classStudents.length} {classStudents.length === 1 ? "student" : "students"}</span></div>
                {classStudents.length ? (
                  <div className="teacher-roster-list">
                    {classStudents.map((student) => <div className="teacher-roster-row" key={student.id}><Avatar initials={student.initials} color={student.color} small /><span><strong>{student.name}</strong><small>{student.id}</small></span><span className="status-pill status-active"><i />{student.status}</span></div>)}
                  </div>
                ) : <p className="teacher-empty-inline">No students are enrolled in this class yet.</p>}
              </section>
            );
          })}
        </div>
      ) : (
        <section className="panel teacher-empty-panel">{teacher ? "No classes are assigned to your teacher profile yet." : "Ask the administrator to link your account to a teacher profile."}</section>
      )}
    </div>
  );
}

function StudentDashboard({ date, student, onNavigate, meeting, sharedNotes, onJoinMeeting }) {
  return (
    <div className="portal-page">
      <div className="page-heading">
        <div><span className="eyebrow">RAKINI STUDENT APP · {date.toLocaleUpperCase("en-US")}</span><h1>Your learning space</h1><p>Welcome back, Aarav. Ready for a great day of learning?</p></div>
        <button className="secondary-button" onClick={() => onNavigate("Profile")}><Avatar initials="AS" color="blue" small />My profile</button>
      </div>
      {meeting?.status === "live" && <button className="student-live-banner" onClick={onJoinMeeting}><span className="live-indicator"><i />LIVE</span><span><strong>{meeting.subject} is live</strong><small>{meeting.className} · Your teacher is waiting</small></span><span className="live-join-text">Join class <ArrowRight size={14} /></span></button>}
      {meeting?.status === "scheduled" && <button className="student-scheduled-banner" onClick={() => onNavigate("Smart Classroom")}><span className="upcoming-date"><CalendarDays size={15} /></span><span><strong>{meeting.subject} · {meeting.className}</strong><small>Online class scheduled for {new Date(meeting.scheduledAt).toLocaleString()}</small></span><span className="live-join-text">View details <ArrowRight size={14} /></span></button>}
      {sharedNotes && <button className="student-notes-banner" onClick={() => onNavigate("Smart Classroom")}><span className="published-note-icon"><ClipboardList size={16} /></span><span><strong>New lecture notes are ready</strong><small>{sharedNotes.title} · View or download your PDF notes</small></span><ArrowRight size={15} /></button>}
      <StudentExamNotices student={student} onNavigate={onNavigate} />
      <section className="portal-metrics student-metrics">
        <PortalMetric icon={BookOpen} label="My courses" value={student?.courseId ? "1" : "0"} detail={student?.courseId ? "Course enrollment active" : "Choose a course to get started"} tone="stat-violet" />
        <PortalMetric icon={ClipboardList} label="Assignments due" value="2" detail="Next one due tomorrow" tone="stat-orange" />
        <PortalMetric icon={CalendarCheck} label="Attendance" value="96%" detail="You're doing great" tone="stat-green" />
        <PortalMetric icon={FileCheck2} label="Next exam" value="24 Jun" detail="Mathematics · 09:00" tone="stat-blue" />
      </section>
      <div className="portal-content-grid student-content-grid">
        <section className="panel portal-panel">
          <div className="panel-heading"><div><h2>Continue learning</h2><p>Pick up where you left off</p></div><button className="text-button" onClick={() => onNavigate("My Courses")}>All courses <ArrowRight size={14} /></button></div>
          <div className="student-course-list">
            <button className="student-course-card" onClick={() => onNavigate("My Courses")}><span className="course-mark course-lavender"><BookOpen size={17} /></span><span className="student-course-copy"><strong>Algebra Foundations</strong><small>Mathematics · 8 of 10 lessons</small><span className="progress-track"><i style={{ width: "80%" }} /></span></span><span className="course-percent">80%</span></button>
            <button className="student-course-card" onClick={() => onNavigate("My Courses")}><span className="course-mark course-mint"><Sparkles size={17} /></span><span className="student-course-copy"><strong>Cell Biology</strong><small>Biology · 5 of 8 lessons</small><span className="progress-track"><i style={{ width: "62%" }} /></span></span><span className="course-percent">62%</span></button>
            <button className="student-course-card" onClick={() => onNavigate("Digital Books")}><span className="course-mark course-peach"><BookOpen size={17} /></span><span className="student-course-copy"><strong>Stories &amp; Poems</strong><small>English Literature · 6 of 8 lessons</small><span className="progress-track"><i style={{ width: "75%" }} /></span></span><span className="course-percent">75%</span></button>
          </div>
        </section>
        <section className="panel portal-panel">
          <div className="panel-heading"><div><h2>Coming up</h2><p>Stay ready for what's next</p></div><span className="demo-label">DEMO</span></div>
          <button className="student-upcoming" onClick={() => onNavigate("Assignments")}><span className="upcoming-date"><strong>17</strong><small>JUN</small></span><span><strong>Algebra practice</strong><small>Assignment · Due tomorrow</small></span><ChevronRight size={15} /></button>
          <button className="student-upcoming" onClick={() => onNavigate("Smart Classroom")}><span className="upcoming-date upcoming-today"><strong>09</strong><small>AM</small></span><span><strong>Mathematics</strong><small>Class · Room 204</small></span><ChevronRight size={15} /></button>
          <button className="student-upcoming" onClick={() => onNavigate("Exams")}><span className="upcoming-date upcoming-exam"><strong>24</strong><small>JUN</small></span><span><strong>Mathematics exam</strong><small>Assessment · Exam hall</small></span><ChevronRight size={15} /></button>
        </section>
      </div>
      <button className="portal-ai-banner student-ai-banner" onClick={() => onNavigate("AI Tutor")}><span className="portal-ai-icon"><Sparkles size={18} /></span><span><strong>Need a little help? Ask AI Tutor</strong><small>Explore guided study support with institution-approved learning materials.</small></span><ArrowRight size={17} /></button>
      <button className="student-notebook-cta" onClick={() => onNavigate("My Digital Notebooks")}><BookOpen size={16} /><span><strong>Open My Digital Notebooks</strong><small>Continue your subject-wise notes, online or offline.</small></span><ArrowRight size={14} /></button>
    </div>
  );
}

function RoleModulePage({ role, name, onBack, onNavigate }) {
  const info = rolePageInfo[role][name];
  return (
    <div className="module-page">
      <div className="page-heading">
        <div><span className="eyebrow">{roleMeta[role].appName.toUpperCase()}</span><h1>{name}</h1><p>{info.description}</p></div>
        <button className="secondary-button" onClick={onBack}><ChevronRight className="back-icon" size={16} />Back to {role === "Teacher" ? "dashboard" : "home"}</button>
      </div>
      <div className="module-stats">
        {info.stats.map(([label, value]) => <article className="module-stat" key={label}><span>{label}</span><strong>{value}</strong></article>)}
      </div>
      <div className="module-content-grid">
        <section className="panel module-main-panel">
          <div className="module-icon"><Sparkles size={21} /></div>
          <span className="eyebrow">YOUR {role === "Teacher" ? "TEACHING" : "LEARNING"} SPACE</span>
          <h2>{name}</h2>
          <div className="feature-list">{info.features.map((feature) => <div key={feature}><span><Check size={14} /></span>{feature}</div>)}</div>
          <div className="preview-note"><Sparkles size={16} /><span>This role-specific workspace is a connected-app preview using sample information.</span></div>
        </section>
        <section className="panel activity-panel">
          <div className="panel-heading"><div><h2>{role === "Teacher" ? "Teaching updates" : "Your updates"}</h2><p>Sample workspace activity</p></div><span className="demo-label">DEMO</span></div>
          <div className="activity-list">{info.activity.map((item, index) => <div key={item}><span className={`activity-index index-${index}`}>{index + 1}</span><p>{item}</p><ChevronRight size={15} /></div>)}</div>
        </section>
      </div>
      {role === "Student" && name === "Profile" && <div className="student-profile-links">
        <button className="student-profile-notebooks" onClick={() => onNavigate("Digital Books")}><span className="published-note-icon"><BookOpen size={17} /></span><span><strong>Digital Books</strong><small>Open board-matched textbooks and teacher-assigned resources.</small></span><ArrowRight size={15} /></button>
        <button className="student-profile-notebooks" onClick={() => onNavigate("My Digital Notebooks")}><span className="published-note-icon"><BookOpen size={17} /></span><span><strong>My Digital Notebooks</strong><small>Open subject notebooks, recent pages, and shared lecture notes.</small></span><ArrowRight size={15} /></button>
      </div>}
    </div>
  );
}

function AddStudentModal({ initialClass = classOptions[0], courses, onClose, onAdd }) {
  const [name, setName] = useState("");
  const [className, setClassName] = useState(initialClass);
  const [courseId, setCourseId] = useState(courses[0]?.id || "");
  const [guardianName, setGuardianName] = useState("");
  const [contact, setContact] = useState("");
  function submit(event) {
    event.preventDefault();
    const cleanName = name.trim();
    if (cleanName && courseId) onAdd({ name: cleanName, className, courseId, guardianName: guardianName.trim(), contact: contact.trim() });
  }
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <button className="icon-button modal-close" onClick={onClose} aria-label="Close dialog"><X size={18} /></button>
        <div className="modal-icon"><UserRoundPlus size={20} /></div>
        <span className="eyebrow">STUDENT RECORDS</span>
        <h2 id="modal-title">Add a student</h2>
        <p>Enter the student's details to create a sample record.</p>
        <form onSubmit={submit}>
          <label htmlFor="student-name">Full name</label>
          <input id="student-name" autoFocus required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Riya Sharma" />
          <label htmlFor="student-class">Class</label>
          <select id="student-class" value={className} onChange={(event) => setClassName(event.target.value)}>
            {classOptions.map((option) => <option key={option}>{option}</option>)}
          </select>
          <label htmlFor="student-course">Course</label>
          <select id="student-course" required value={courseId} disabled={courses.length === 0} onChange={(event) => setCourseId(event.target.value)}>
            {courses.length
              ? courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)
              : <option value="">No active courses</option>}
          </select>
          <label htmlFor="student-guardian">Parent or guardian</label>
          <input id="student-guardian" value={guardianName} onChange={(event) => setGuardianName(event.target.value)} placeholder="e.g. Neha Sharma" />
          <label htmlFor="student-contact">Contact number</label>
          <input id="student-contact" type="tel" value={contact} onChange={(event) => setContact(event.target.value)} placeholder="e.g. 98765 43210" />
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button" disabled={!courseId}><Plus size={16} />Add student</button></div>
        </form>
      </section>
    </div>
  );
}

function AddAdmissionModal({ courses, classSubjects, onClose, onAdd }) {
  const [name, setName] = useState("");
  const [className, setClassName] = useState(classOptions[0]);
  const [courseId, setCourseId] = useState(courses[0]?.id || "");
  const [guardianName, setGuardianName] = useState("");
  const [contact, setContact] = useState("");
  const subjects = classSubjects.find((item) => item.className === className)?.subjects || [];
  function submit(event) {
    event.preventDefault();
    onAdd({ name: name.trim(), className, courseId, guardianName: guardianName.trim(), contact: contact.trim() });
  }
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="admission-modal-title">
        <button className="icon-button modal-close" onClick={onClose} aria-label="Close dialog"><X size={18} /></button>
        <div className="modal-icon"><ClipboardList size={20} /></div>
        <span className="eyebrow">ADMISSIONS</span>
        <h2 id="admission-modal-title">New application</h2>
        <p>Enter the applicant and guardian details for the class requested.</p>
        <form onSubmit={submit}>
          <label htmlFor="applicant-name">Student full name</label>
          <input id="applicant-name" autoFocus required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Riya Sharma" />
          <label htmlFor="applicant-class">Requested class</label>
          <select id="applicant-class" value={className} onChange={(event) => setClassName(event.target.value)}>
            {classOptions.map((option) => <option key={option}>{option}</option>)}
          </select>
          <div className="admission-subject-preview">
            <strong>Subjects for {className}</strong>
            <div>{subjects.length ? subjects.map((subject) => <span key={subject}>{subject}</span>) : <small>No subjects configured for this class.</small>}</div>
          </div>
          <label htmlFor="applicant-course">Course</label>
          <select id="applicant-course" required value={courseId} disabled={courses.length === 0} onChange={(event) => setCourseId(event.target.value)}>
            {courses.length
              ? courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)
              : <option value="">No active courses</option>}
          </select>
          <label htmlFor="applicant-guardian">Parent or guardian</label>
          <input id="applicant-guardian" required value={guardianName} onChange={(event) => setGuardianName(event.target.value)} placeholder="e.g. Neha Sharma" />
          <label htmlFor="applicant-contact">Contact number</label>
          <input id="applicant-contact" type="tel" required value={contact} onChange={(event) => setContact(event.target.value)} placeholder="e.g. 98765 43210" />
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button" disabled={!courseId}><Plus size={16} />Save application</button></div>
        </form>
      </section>
    </div>
  );
}

function StudentAdmissionFormPage({ student, admissions, courses, classSubjects, onSubmit }) {
  const existingAdmission = admissions.find((item) => item.studentId === student?.id
    && ["Under review", "Admitted"].includes(item.status));
  const [className, setClassName] = useState(student?.className || classOptions[0]);
  const [courseId, setCourseId] = useState(student?.courseId || courses[0]?.id || "");
  const [guardianName, setGuardianName] = useState(student?.guardianName || "");
  const [contact, setContact] = useState(student?.contact || "");
  const subjects = classSubjects.find((item) => item.className === className)?.subjects || [];

  if (!student) return <section className="panel teacher-empty-panel">Sign in with a linked student profile to submit an admission form.</section>;

  return (
    <div className="students-page">
      <div className="page-heading"><div><span className="eyebrow">STUDENT APP · ADMISSIONS</span><h1>Admission Form</h1><p>Review your class subjects and submit your admission details for administrator approval.</p></div></div>
      {existingAdmission ? (
        <section className="panel student-record-panel">
          <div className="panel-heading"><div><h2>Your application</h2><p>{existingAdmission.id} · {existingAdmission.status}</p></div></div>
          <dl className="student-record-grid">
            <div><dt>Student</dt><dd>{existingAdmission.name}</dd></div>
            <div><dt>Requested class</dt><dd>{existingAdmission.className}</dd></div>
            <div><dt>Requested course</dt><dd>{courses.find((course) => course.id === existingAdmission.courseId)?.title || "Course unavailable"}</dd></div>
            <div><dt>Guardian</dt><dd>{existingAdmission.guardianName || "—"}</dd></div>
            <div><dt>Contact</dt><dd>{existingAdmission.contact || "—"}</dd></div>
          </dl>
          <div className="student-subjects"><strong>Subjects for {existingAdmission.className}</strong><div>{(classSubjects.find((item) => item.className === existingAdmission.className)?.subjects || existingAdmission.subjects || []).map((subject) => <span key={subject}>{subject}</span>)}</div></div>
        </section>
      ) : (
        <section className="panel student-record-panel student-admission-form">
          <div className="panel-heading"><div><h2>Application details</h2><p>Your name and student ID are linked to your existing profile.</p></div></div>
          <form onSubmit={(event) => {
            event.preventDefault();
            onSubmit({ studentId: student.id, name: student.name, className, courseId, guardianName: guardianName.trim(), contact: contact.trim() });
          }}>
            <label>Student name<input value={student.name} readOnly /></label>
            <label>Class<select value={className} onChange={(event) => setClassName(event.target.value)}>{classOptions.map((option) => <option key={option}>{option}</option>)}</select></label>
            <div className="admission-subject-preview"><strong>Subjects for {className}</strong><div>{subjects.length ? subjects.map((subject) => <span key={subject}>{subject}</span>) : <small>No subjects configured for this class.</small>}</div></div>
            <label>Course<select value={courseId} disabled={!courses.length} onChange={(event) => setCourseId(event.target.value)}>{courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
            <label>Parent or guardian<input required value={guardianName} onChange={(event) => setGuardianName(event.target.value)} /></label>
            <label>Contact number<input type="tel" required value={contact} onChange={(event) => setContact(event.target.value)} /></label>
            <button type="submit" className="primary-button" disabled={!courseId}>Submit for administrator review</button>
          </form>
        </section>
      )}
    </div>
  );
}

export default function App() {
  const signedInAuth = useAuth();
  const auth = { ...signedInAuth, liveKitReady: liveKitClientConfigured };
  const today = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
  const [activeRole, setActiveRole] = useState(getInitialRole);
  const [activePage, setActivePage] = useState(() => {
    const role = getInitialRole();
    return role === "Teacher" ? "Dashboard" : role === "Student" ? "Home" : "Overview";
  });
  const [students, setStudents] = useState(() => readAdminRecords(
    adminWorkspaceStorage.students,
    initialStudents,
    (student) => student && typeof student.id === "string" && typeof student.name === "string"
      && (student.courseId === null || typeof student.courseId === "string"),
  ));
  const [courses, setCourses] = useState(() => readAdminRecords(
    adminWorkspaceStorage.courses,
    initialCourses,
    (course) => course && typeof course.id === "string" && typeof course.title === "string"
      && ["active", "archived"].includes(course.status),
  ));
  const [teachers, setTeachers] = useState(initialTeachers);
  const [timetableEntries, setTimetableEntries] = useState(() => readAdminRecords(
    adminWorkspaceStorage.timetableEntries,
    initialTimetableEntries,
    (entry) => entry && typeof entry.id === "string" && typeof entry.courseId === "string",
  ));
  const [admissions, setAdmissions] = useState(() => readAdminRecords(
    adminWorkspaceStorage.admissions,
    [],
    (admission) => admission && typeof admission.id === "string" && typeof admission.name === "string"
      && typeof admission.courseId === "string" && typeof admission.status === "string",
  ));
  const [classSubjects, setClassSubjects] = useState(() => readAdminRecords(
    adminWorkspaceStorage.classSubjects,
    initialClassSubjects,
    (item) => item && typeof item.className === "string" && Array.isArray(item.subjects)
      && item.subjects.every((subject) => typeof subject === "string"),
  ));
  const [feeStructures, setFeeStructures] = useState(() => readAdminRecords(
    adminWorkspaceStorage.feeStructures,
    initialFeeStructures,
    (item) => item && typeof item.className === "string" && Number.isFinite(item.totalFee)
      && typeof item.allowCustom === "boolean",
  ));
  const [studentFees, setStudentFees] = useState(() => readAdminRecords(
    adminWorkspaceStorage.studentFees,
    [],
    (item) => item && typeof item.studentId === "string" && ["25", "50", "100", "custom"].includes(item.option)
      && Number.isFinite(item.amountPaid),
  ));
  const [search, setSearch] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [studentModalClass, setStudentModalClass] = useState(classOptions[0]);
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [showAdmissionModal, setShowAdmissionModal] = useState(false);
  const [showTeacherModal, setShowTeacherModal] = useState(false);
  const [showCourseModal, setShowCourseModal] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState(null);
  const [editingCourse, setEditingCourse] = useState(null);
  const [managingClass, setManagingClass] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showAppSwitcher, setShowAppSwitcher] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [range, setRange] = useState("This year");
  const [meetingSession, setMeetingSession] = useState(null);
  const [sharedNotes, setSharedNotes] = useState(null);
  const [teacherResources, setTeacherResources] = useState(sampleTeacherResources);
  const [notebookTarget, setNotebookTarget] = useState(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    for (const [key, records, label] of [
      [adminWorkspaceStorage.students, students, "student records"],
      [adminWorkspaceStorage.courses, courses, "courses"],
      [adminWorkspaceStorage.admissions, admissions, "admissions"],
      [adminWorkspaceStorage.timetableEntries, timetableEntries, "timetable entries"],
      [adminWorkspaceStorage.classSubjects, classSubjects, "class subjects"],
      [adminWorkspaceStorage.feeStructures, feeStructures, "fee structures"],
      [adminWorkspaceStorage.studentFees, studentFees, "student fee approvals"],
    ]) {
      try {
        localStorage.setItem(key, JSON.stringify(records));
      } catch (error) {
        console.error(`Could not save admin ${label}.`, error);
        setToast(`Changes were made, but ${label} could not be saved in this browser.`);
      }
    }
  }, [students, courses, admissions, timetableEntries, classSubjects, feeStructures, studentFees]);

  useEffect(() => {
    const requestedMeeting = new URLSearchParams(window.location.search).get("meeting");
    function restoreBrowserResources() {
      try {
        const savedResources = localStorage.getItem("rakini.digital-library.teacher-resources");
        const parsedResources = savedResources ? JSON.parse(savedResources) : [];
        if (Array.isArray(parsedResources)) {
          setTeacherResources([...sampleTeacherResources, ...parsedResources.filter((resource) => !sampleTeacherResources.some((sample) => sample.id === resource.id))]);
        }
      } catch (error) {
        console.error("Could not restore teacher-assigned digital resources.", error);
        setToast("Saved teacher resources could not be restored.");
      }
      try {
        const savedNotes = localStorage.getItem("rakini.classroom.notes");
        const parsedNotes = savedNotes ? JSON.parse(savedNotes) : null;
        if (parsedNotes && (!requestedMeeting || parsedNotes.meetingId === requestedMeeting)) setSharedNotes(parsedNotes);
      } catch (error) {
        console.error("Could not restore shared lecture notes.", error);
        setToast("Saved lecture notes could not be restored.");
      }
    }

    function syncBrowserResources(event) {
      try {
        if (event.key === "rakini.classroom.notes") {
          const notes = event.newValue ? JSON.parse(event.newValue) : null;
          if (!requestedMeeting || !notes || notes.meetingId === requestedMeeting) setSharedNotes(notes);
        }
        if (event.key === "rakini.digital-library.teacher-resources") {
          const resources = event.newValue ? JSON.parse(event.newValue) : [];
          if (Array.isArray(resources)) {
            setTeacherResources([...sampleTeacherResources, ...resources.filter((resource) => !sampleTeacherResources.some((sample) => sample.id === resource.id))]);
          }
        }
      } catch (error) {
        console.error("Could not sync saved browser resources.", error);
        setToast("A saved resource from another tab could not be loaded.");
      }
    }

    restoreBrowserResources();
    window.addEventListener("storage", syncBrowserResources);
    return () => window.removeEventListener("storage", syncBrowserResources);
  }, []);

  useEffect(() => {
    if (auth.liveKitReady) {
      if (auth.loading || !auth.session) {
        setMeetingSession(null);
        return undefined;
      }
      let active = true;
      const requestedMeeting = new URLSearchParams(window.location.search).get("meeting");
      const withJoinLink = (meeting) => {
        const joinUrl = new URL(window.location.href);
        joinUrl.searchParams.set("app", "student");
        joinUrl.searchParams.set("meeting", meeting.id);
        return { ...meeting, link: joinUrl.toString() };
      };
      async function loadMeetings() {
        try {
          if (requestedMeeting) {
            const result = await liveKitRequest(`/classrooms/${encodeURIComponent(requestedMeeting)}`, auth.session);
            if (active) setMeetingSession(withJoinLink(result.meeting));
          } else {
            const result = await liveKitRequest("/classrooms", auth.session);
            if (active) setMeetingSession(result.meetings?.[0] ? withJoinLink(result.meetings[0]) : null);
          }
        } catch (error) {
          console.error("Could not load live classrooms.", error);
          if (active) {
            setMeetingSession(null);
            setToast(error.message || "Your live classrooms could not be loaded.");
          }
        }
      }
      loadMeetings();
      const refreshTimer = auth.role === "student" && !requestedMeeting
        ? window.setInterval(loadMeetings, 20000)
        : null;
      return () => {
        active = false;
        if (refreshTimer) window.clearInterval(refreshTimer);
      };
    }

    function restoreWorkspace() {
      const requestedMeeting = new URLSearchParams(window.location.search).get("meeting");
      try {
        const savedMeeting = localStorage.getItem("rakini.classroom.meeting");
        const parsedMeeting = savedMeeting ? JSON.parse(savedMeeting) : null;
        if (parsedMeeting && (!requestedMeeting || parsedMeeting.id === requestedMeeting)) {
          setMeetingSession(parsedMeeting);
        } else if (requestedMeeting) {
          setToast("This demo class link is not available in this browser.");
        }
      } catch (error) {
        console.error("Could not restore the classroom session.", error);
        setToast("The saved classroom session could not be restored.");
      }
    }

    function syncWorkspace(event) {
      try {
        if (event.key === "rakini.classroom.meeting") {
          setMeetingSession(event.newValue ? JSON.parse(event.newValue) : null);
        }
      } catch (error) {
        console.error("Could not sync workspace data from another tab.", error);
        setToast("A workspace update from another tab could not be loaded.");
      }
    }

    restoreWorkspace();
    window.addEventListener("storage", syncWorkspace);
    return () => window.removeEventListener("storage", syncWorkspace);
  }, [auth.liveKitReady, auth.loading, auth.session?.access_token]);

  useEffect(() => {
    if (!toast) return undefined;
    const timeout = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const filteredStudents = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return students;
    return students.filter((student) => `${student.name} ${student.id} ${student.className}`.toLowerCase().includes(term));
  }, [search, students]);
  const currentTeacher = useMemo(() => {
    if (auth.configured) {
      if (auth.role !== "teacher" || !auth.user?.email) return null;
      return teachers.find((teacher) => teacher.email.toLowerCase() === auth.user.email.toLowerCase()) || null;
    }
    return teachers.find((teacher) => teacher.id === "teacher-meera") || teachers[0] || null;
  }, [auth.configured, auth.role, auth.user?.email, teachers]);
  const currentStudent = useMemo(() => {
    if (auth.configured) {
      if (auth.role !== "student") return null;
      const studentId = auth.user?.app_metadata?.student_id;
      return students.find((student) => student.id === studentId) || null;
    }
    return students.find((student) => student.id === "RK20240081") || null;
  }, [auth.configured, auth.role, auth.user?.app_metadata?.student_id, students]);
  const selectedStudent = students.find((student) => student.id === selectedStudentId);
  const activeCourses = useMemo(() => courses.filter((course) => course.status === "active"), [courses]);
  const currentRole = activeRole === "Teacher" && currentTeacher
    ? { ...roleMeta.Teacher, name: currentTeacher.name, shortName: `${currentTeacher.name.split(/\s+/)[0]} ${currentTeacher.name.split(/\s+/).slice(-1)[0][0]}.`, initials: currentTeacher.initials }
    : roleMeta[activeRole];
  const homePage = activeRole === "Teacher" ? "Dashboard" : activeRole === "Student" ? "Home" : "Overview";
  const activeNavigation = activeRole === "Admin" ? navigation : roleNavigation[activeRole];

  function navigate(name) {
    setActivePage(name);
    setMobileNavOpen(false);
    setShowAppSwitcher(false);
    if (name !== "My Digital Notebooks") setNotebookTarget(null);
  }

  function switchRole(role) {
    if (auth.configured && (!auth.user || auth.role !== role.toLowerCase())) {
      setToast(auth.user ? "Your account cannot switch to another role's workspace." : "Sign in before opening a role-specific workspace.");
      return;
    }
    setActiveRole(role);
    setActivePage(role === "Teacher" ? "Dashboard" : role === "Student" ? "Home" : "Overview");
    const url = new URL(window.location.href);
    if (role === "Admin") url.searchParams.delete("app");
    else url.searchParams.set("app", role.toLowerCase());
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    setShowAppSwitcher(false);
    setShowProfile(false);
    setShowNotifications(false);
    setMobileNavOpen(false);
    setNotebookTarget(null);
  }

  function saveMeeting(nextMeeting) {
    setMeetingSession(nextMeeting);
    if (!auth.liveKitReady) {
      try {
        localStorage.setItem("rakini.classroom.meeting", JSON.stringify(nextMeeting));
      } catch (error) {
        console.error("Could not save the classroom session.", error);
        setToast("Class created in this tab, but could not be saved for student links.");
      }
    }
  }

  async function createMeeting({ classId, subject, className, scheduledAt, startNow }) {
    if (auth.liveKitReady) {
      if (auth.role !== "teacher") {
        setToast("Sign in with a teacher account assigned to this class to create a live meeting.");
        return;
      }
      try {
        const result = await liveKitRequest("/classrooms", auth.session, {
          method: "POST",
          body: { classId, subject, className, scheduledAt, startNow },
        });
        const joinUrl = new URL(window.location.href);
        joinUrl.searchParams.set("app", "student");
        joinUrl.searchParams.set("meeting", result.meeting.id);
        const nextMeeting = { ...result.meeting, link: joinUrl.toString() };
        setMeetingSession(nextMeeting);
        if (startNow) {
          navigate("Live Classroom");
          setToast("Live class started. Students assigned to this class can join now.");
        } else {
          setToast("Class scheduled. Enrolled students can see it in their Student App.");
        }
      } catch (error) {
        console.error("Could not create the LiveKit classroom.", error);
        setToast(error.message || "Could not create the live classroom.");
      }
      return;
    }
    const id = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const joinUrl = new URL(window.location.href);
    joinUrl.searchParams.set("app", "student");
    joinUrl.searchParams.set("meeting", id);
    const nextMeeting = {
      id,
      subject,
      className,
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
      status: startNow ? "live" : "scheduled",
      link: joinUrl.toString(),
      createdAt: new Date().toISOString(),
    };
    saveMeeting(nextMeeting);
    if (startNow) {
      navigate("Live Classroom");
      setToast("Class started. Your whiteboard is ready.");
    } else {
      setToast("Class scheduled. The student join link is ready.");
    }
  }

  async function startMeeting() {
    if (!meetingSession) return;
    if (auth.liveKitReady) {
      if (meetingSession.status === "live") {
        navigate("Live Classroom");
        return;
      }
      try {
        const result = await liveKitRequest(`/classrooms/${encodeURIComponent(meetingSession.id)}/start`, auth.session, { method: "POST" });
        const joinUrl = new URL(window.location.href);
        joinUrl.searchParams.set("app", "student");
        joinUrl.searchParams.set("meeting", result.meeting.id);
        setMeetingSession({ ...result.meeting, link: joinUrl.toString() });
        navigate("Live Classroom");
        setToast("Live class started. Students assigned to this class can join now.");
      } catch (error) {
        console.error("Could not start the LiveKit classroom.", error);
        setToast(error.message || "Could not start the live classroom.");
      }
      return;
    }
    saveMeeting({ ...meetingSession, status: "live" });
    navigate("Live Classroom");
    setToast("Class started. Your whiteboard is ready.");
  }

  async function endMeeting() {
    if (auth.liveKitReady && meetingSession) {
      try {
        const result = await liveKitRequest(`/classrooms/${encodeURIComponent(meetingSession.id)}/end`, auth.session, { method: "POST" });
        setMeetingSession({ ...result.meeting, link: meetingSession.link });
        navigate(activeRole === "Teacher" ? "Dashboard" : "Home");
        setToast("Class ended and participants were disconnected.");
      } catch (error) {
        console.error("Could not end the LiveKit classroom.", error);
        setToast(error.message || "Could not end the classroom.");
      }
      return;
    }
    if (meetingSession) saveMeeting({ ...meetingSession, status: "ended", endedAt: new Date().toISOString() });
    navigate(activeRole === "Teacher" ? "Dashboard" : "Home");
    setToast("Class ended. The board and published notes are saved in this browser.");
  }

  function joinMeeting(meetingId = meetingSession?.id) {
    if (!meetingId || meetingSession?.id !== meetingId) {
      setToast("This class is not available in the current browser.");
      return;
    }
    if (meetingSession.status === "live" || sharedNotes?.meetingId === meetingId) {
      navigate("Live Classroom");
      return;
    }
    setToast("The teacher has not started this class yet.");
  }

  async function copyMeetingLink(link) {
    try {
      await navigator.clipboard.writeText(link);
      setToast("Student join link copied.");
    } catch (error) {
      console.error("Could not copy the student join link.", error);
      setToast("Copy was blocked. Select the visible link and copy it manually.");
    }
  }

  function publishLectureNotes({ title, publishedAt }) {
    if (!meetingSession) return;
    const notes = {
      meetingId: meetingSession.id,
      title,
      subject: meetingSession.subject,
      className: meetingSession.className,
      publishedAt,
    };
    setSharedNotes(notes);
    try {
      localStorage.setItem("rakini.classroom.notes", JSON.stringify(notes));
      setToast("Lecture notes shared with students.");
    } catch (error) {
      console.error("Could not publish lecture notes.", error);
      setToast("Notes are available in this tab, but could not be saved for students.");
    }
  }

  function addTeacherResource(resource) {
    const updated = [resource, ...teacherResources.filter((item) => item.id !== resource.id)];
    setTeacherResources(updated);
    try {
      localStorage.setItem("rakini.digital-library.teacher-resources", JSON.stringify(updated.filter((item) => !sampleTeacherResources.some((sample) => sample.id === item.id))));
      setToast(`${resource.title} was assigned to ${resource.board} · ${resource.className}.`);
    } catch (error) {
      console.error("Could not save teacher resource metadata.", error);
      setToast("Resource added in this tab, but could not be saved for student views.");
    }
  }

  function openStudentNotebook(subject) {
    setNotebookTarget(subject);
    navigate("My Digital Notebooks");
  }

  function addStudent({ name, className, courseId, guardianName = "", contact = "" }) {
    const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
    const id = `RK${Date.now().toString().slice(-8)}`;
    const admissionId = `ADM${Date.now().toString().slice(-8)}`;
    setStudents((current) => [{ name, initials, color: "blue", id, className, courseId, admissionId, guardianName, contact, attendance: "—", status: "Active" }, ...current]);
    setAdmissions((current) => [{
      id: admissionId,
      studentId: id,
      name,
      className,
      courseId,
      guardianName,
      contact,
      subjects: classSubjects.find((item) => item.className === className)?.subjects || [],
      status: "Admitted",
    }, ...current]);
    setShowStudentModal(false);
    setActivePage("Students");
    setToast(`${name} was added to ${className} and enrolled in ${courses.find((course) => course.id === courseId)?.title || "the selected course"}.`);
  }

  function addAdmission(application) {
    if (!courses.some((course) => course.id === application.courseId && course.status === "active")) {
      setToast("Choose a course that is currently available for enrollment.");
      return;
    }
    if (!classOptions.includes(application.className)) {
      setToast("Choose an available class for this application.");
      return;
    }
    if (application.studentId && admissions.some((item) => item.studentId === application.studentId && ["Under review", "Admitted"].includes(item.status))) {
      setToast("A current admission form is already linked to this student.");
      return;
    }
    setAdmissions((current) => [{
      ...application,
      subjects: classSubjects.find((item) => item.className === application.className)?.subjects || [],
      id: `ADM${Date.now().toString().slice(-8)}`,
      status: "Under review",
      studentId: application.studentId || null,
    }, ...current]);
    setShowAdmissionModal(false);
    setToast(`${application.name}’s application was added.`);
  }

  function completeAdmission(admissionId) {
    const admission = admissions.find((item) => item.id === admissionId);
    if (!admission || ["Admitted", "Cancelled"].includes(admission.status)) return;
    const course = courses.find((item) => item.id === admission.courseId && item.status === "active");
    if (!course) {
      setToast("This course is no longer available. Update the application before completing admission.");
      return;
    }
    const initials = admission.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
    const existingStudent = admission.studentId && students.find((student) => student.id === admission.studentId);
    const studentId = existingStudent?.id || `RK${Date.now().toString().slice(-8)}`;
    if (existingStudent) {
      setStudents((current) => current.map((student) => student.id === studentId ? {
        ...student,
        className: admission.className,
        courseId: admission.courseId,
        admissionId: admission.id,
        guardianName: admission.guardianName,
        contact: admission.contact,
      } : student));
    } else {
      setStudents((current) => [{
        name: admission.name,
        initials,
        color: "blue",
        id: studentId,
        className: admission.className,
        courseId: admission.courseId,
        admissionId: admission.id,
        guardianName: admission.guardianName,
        contact: admission.contact,
        attendance: "—",
        status: "Active",
      }, ...current]);
    }
    setAdmissions((current) => current.map((item) => item.id === admissionId ? { ...item, status: "Admitted", studentId } : item));
    setToast(`${admission.name} was enrolled in ${course.title} and added to ${admission.className}.`);
  }

  function cancelAdmission(admissionId) {
    const admission = admissions.find((item) => item.id === admissionId);
    if (!admission || admission.status === "Cancelled") return;
    if (admission.studentId) {
      setStudents((current) => current.map((student) => student.id === admission.studentId ? { ...student, courseId: null } : student));
    }
    setAdmissions((current) => current.map((item) => item.id === admissionId ? { ...item, status: "Cancelled" } : item));
    setToast(admission.studentId
      ? `${admission.name}'s admission was cancelled and their course enrollment was removed.`
      : `${admission.name}'s application was cancelled.`);
  }

  function saveCourse(profile) {
    const existing = profile.id ? courses.find((course) => course.id === profile.id) : null;
    const duplicateTitle = courses.some((course) => course.id !== existing?.id && course.title.toLowerCase() === profile.title.toLowerCase());
    if (duplicateTitle) {
      setToast("A course with this name already exists.");
      return false;
    }
    const course = {
      ...profile,
      id: existing?.id || `course-${Date.now()}`,
      status: existing?.status || "active",
    };
    setCourses((current) => existing
      ? current.map((item) => item.id === existing.id ? course : item)
      : [...current, course]);
    setShowCourseModal(false);
    setEditingCourse(null);
    setToast(`${course.title} was ${existing ? "updated" : "added"}.`);
    return true;
  }

  function archiveCourse(courseId) {
    const course = courses.find((item) => item.id === courseId);
    if (!course || course.status === "archived") return;
    const enrollmentCount = students.filter((student) => student.courseId === courseId).length;
    const admissionCount = admissions.filter((admission) => admission.courseId === courseId).length;
    const timetableCount = timetableEntries.filter((entry) => entry.courseId === courseId).length;
    setCourses((current) => current.map((item) => item.id === courseId ? { ...item, status: "archived" } : item));
    setToast(enrollmentCount || admissionCount || timetableCount
      ? `${course.title} was archived; enrollment, admission, and timetable records were preserved.`
      : `${course.title} was archived and is no longer open for enrollment.`);
  }

  function restoreCourse(courseId) {
    const course = courses.find((item) => item.id === courseId);
    if (!course || course.status === "active") return;
    setCourses((current) => current.map((item) => item.id === courseId ? { ...item, status: "active" } : item));
    setToast(`${course.title} is available for enrollment again.`);
  }

  function deleteCourse(courseId) {
    const course = courses.find((item) => item.id === courseId);
    if (!course) return;
    if (students.some((student) => student.courseId === courseId)
      || admissions.some((admission) => admission.courseId === courseId)
      || timetableEntries.some((entry) => entry.courseId === courseId)) {
      archiveCourse(courseId);
      return;
    }
    setCourses((current) => current.filter((item) => item.id !== courseId));
    setToast(`${course.title} was deleted.`);
  }

  function moveStudentToCourse(studentId, courseId) {
    const student = students.find((item) => item.id === studentId);
    if (!student) return;
    const course = courseId ? courses.find((item) => item.id === courseId) : null;
    if (courseId && (!course || (course.status !== "active" && courseId !== student.courseId))) {
      setToast("Students can only be moved to an active course.");
      return;
    }
    setStudents((current) => current.map((item) => item.id === studentId ? { ...item, courseId } : item));
    setToast(course ? `${student.name} was moved to ${course.title}.` : `${student.name} was removed from the course.`);
  }

  function saveClassSubjects(className, subjects) {
    const cleanedSubjects = [...new Map(subjects.map((subject) => [subject.toLowerCase(), subject])).values()];
    if (!classOptions.includes(className)) {
      setToast("Choose a valid class before saving its subjects.");
      return;
    }
    setClassSubjects((current) => {
      const saved = { className, subjects: cleanedSubjects };
      return current.some((item) => item.className === className)
        ? current.map((item) => item.className === className ? saved : item)
        : [...current, saved];
    });
    setToast(`Subjects for ${className} were updated.`);
  }

  function saveFeeStructure(className, totalFee, allowCustom) {
    if (!classOptions.includes(className) || !Number.isFinite(totalFee) || totalFee < 0) {
      setToast("Enter a valid non-negative fee for this class.");
      return;
    }
    setFeeStructures((current) => {
      const saved = { className, totalFee, allowCustom };
      return current.some((item) => item.className === className)
        ? current.map((item) => item.className === className ? saved : item)
        : [...current, saved];
    });
    setToast(`Fee structure for ${className} was updated.`);
  }

  function approveStudentFee(studentId, option, customAmount, amountPaid) {
    const student = students.find((item) => item.id === studentId);
    const structure = feeStructures.find((item) => item.className === student?.className);
    if (!student || !structure || structure.totalFee <= 0) {
      setToast("Set a class fee above zero before approving a student fee.");
      return;
    }
    if (!["25", "50", "100", "custom"].includes(option)
      || (option === "custom" && !structure.allowCustom)) {
      setToast("Choose a payment option allowed for this class.");
      return;
    }
    const payable = option === "custom"
      ? customAmount
      : Math.round(structure.totalFee * Number(option) / 100);
    if (!Number.isFinite(payable) || payable <= 0 || payable > structure.totalFee
      || !Number.isFinite(amountPaid) || amountPaid < 0 || amountPaid > payable) {
      setToast("The approved amount and payment must be within the class fee and approved payable amount.");
      return;
    }
    const approval = { studentId, option, customAmount: option === "custom" ? customAmount : null, amountPaid };
    setStudentFees((current) => current.some((item) => item.studentId === studentId)
      ? current.map((item) => item.studentId === studentId ? approval : item)
      : [...current, approval]);
    setToast(`Fee approval for ${student.name} was saved.`);
  }

  function saveTimetableEntry(entry) {
    const existing = entry.id ? timetableEntries.find((item) => item.id === entry.id) : null;
    const course = courses.find((item) => item.id === entry.courseId);
    const teacher = teachers.find((item) => item.id === entry.teacherId);
    if (!course || (course.status !== "active" && !existing) || !teacher) {
      setToast("Choose an active course and an available teacher for this timetable entry.");
      return false;
    }
    if (!entry.subject.trim() || !timetableDays.includes(entry.day)
      || !/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.startTime)
      || !/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.endTime)
      || entry.startTime >= entry.endTime) {
      setToast("Enter a subject, valid day, and an end time later than the start time.");
      return false;
    }
    const conflict = timetableEntries.some((item) => item.id !== entry.id
      && item.day === entry.day
      && (item.courseId === entry.courseId || item.teacherId === entry.teacherId)
      && entry.startTime < item.endTime
      && item.startTime < entry.endTime);
    if (conflict) {
      setToast("This time overlaps another session for the selected course or teacher.");
      return false;
    }
    const savedEntry = {
      ...entry,
      id: existing?.id || `timetable-${Date.now()}`,
      subject: entry.subject.trim(),
      room: entry.room.trim(),
    };
    setTimetableEntries((current) => existing
      ? current.map((item) => item.id === existing.id ? savedEntry : item)
      : [...current, savedEntry]);
    setToast(`${savedEntry.subject} was ${existing ? "updated" : "added"} to the ${course.title} timetable.`);
    return true;
  }

  function deleteTimetableEntry(entryId) {
    const entry = timetableEntries.find((item) => item.id === entryId);
    if (!entry) return;
    setTimetableEntries((current) => current.filter((item) => item.id !== entryId));
    setToast(`${entry.subject} was removed from the timetable.`);
  }

  function enrollCurrentStudent(courseId) {
    if (!currentStudent) {
      setToast("No student profile is linked to this account.");
      return;
    }
    if (currentStudent.courseId) {
      setToast("Students can enroll in one course. Contact the administrator to change your course.");
      return;
    }
    const course = courses.find((item) => item.id === courseId && item.status === "active");
    if (!course) {
      setToast("This course is not available for enrollment.");
      return;
    }
    setStudents((current) => current.map((student) => student.id === currentStudent.id ? { ...student, courseId } : student));
    setToast(`You are enrolled in ${course.title}.`);
  }

  function saveTeacher(profile) {
    const existing = profile.id ? teachers.find((teacher) => teacher.id === profile.id) : null;
    const duplicateEmail = teachers.some((teacher) => teacher.id !== existing?.id && teacher.email.toLowerCase() === profile.email.toLowerCase());
    if (duplicateEmail) {
      setToast("A teacher with this email already exists.");
      return false;
    }
    const initials = profile.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
    const color = existing?.color || ["lavender", "peach", "mint", "blue", "rose"][teachers.length % 5];
    const teacher = {
      ...profile,
      id: existing?.id || `teacher-${Date.now()}`,
      initials,
      color,
    };
    setTeachers((current) => existing
      ? current.map((item) => item.id === existing.id ? teacher : item)
      : [...current, teacher]);
    setShowTeacherModal(false);
    setEditingTeacher(null);
    setToast(`${teacher.name}'s profile was ${existing ? "updated" : "added"}.`);
    return true;
  }

  function saveClassAssignments(className, teacherIds) {
    const assignedIds = new Set(teacherIds);
    setTeachers((current) => current.map((teacher) => ({
      ...teacher,
      classNames: assignedIds.has(teacher.id)
        ? teacher.classNames.includes(className) ? teacher.classNames : [...teacher.classNames, className]
        : teacher.classNames.filter((item) => item !== className),
    })));
    setManagingClass("");
    setToast(`Teacher assignments for ${className} were updated.`);
  }

  return (
    <div className={`app-shell${activePage === "Online Compiler" && activeRole !== "Admin" ? " app-shell-compiler" : ""}`}>
      {mobileNavOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
      <aside className={`sidebar${mobileNavOpen ? " sidebar-open" : ""}`}>
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); navigate(homePage); }}>
          <span className="brand-mark"><span /><span /><span /><span /></span>
          <span className="brand-copy"><strong>rakini</strong><small>SMART EDUCATION</small></span>
        </a>
        <div className="app-switcher">
          <button className="institution-switcher" aria-expanded={showAppSwitcher} onClick={() => setShowAppSwitcher(!showAppSwitcher)}>
            <span className="institution-avatar">R</span>
            <span className="institution-copy"><strong>Riverdale Academy</strong><small>{currentRole.workspace}</small></span>
            <ChevronDown size={15} />
          </button>
          {showAppSwitcher && <div className="app-switcher-menu">
            <span className="switcher-heading">SWITCH APPLICATION</span>
            {Object.entries(roleMeta).map(([role, meta]) => (
              <button key={role} className={`switcher-option${activeRole === role ? " switcher-option-active" : ""}`} onClick={() => switchRole(role)}>
                <span className={`switcher-mark switcher-mark-${role.toLowerCase()}`}>{role === "Admin" ? <LayoutDashboard size={15} /> : role === "Teacher" ? <UsersRound size={15} /> : <GraduationCap size={15} />}</span>
                <span><strong>{meta.appName}</strong><small>{meta.title} workspace</small></span>
                {activeRole === role && <Check size={15} />}
              </button>
            ))}
          </div>}
        </div>
        <nav className="side-nav" aria-label="Main navigation">
          {activeNavigation.map((group) => (
            <div className="nav-group" key={group.label}>
              <span className="nav-label">{group.label}</span>
              {group.items.map(({ name, icon: Icon, badge }) => (
                <button key={name} className={`nav-item${activePage === name ? " nav-active" : ""}`} onClick={() => navigate(name)}>
                  <Icon size={17} strokeWidth={1.8} /><span>{name}</span>{badge && <span className="ai-badge">{badge}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-sparkle"><Sparkles size={16} /></span><strong>Need a hand?</strong><p>Explore the Rakini help center.</p><button onClick={() => setToast("The help center will be available when your workspace is connected.")}>Visit help center <ArrowRight size={13} /></button></div>
          <button className="profile-button" onClick={() => setShowProfile(!showProfile)}>
            <Avatar initials={currentRole.initials} color="blue" /><span><strong>{currentRole.name}</strong><small>{currentRole.title}</small></span><MoreHorizontal size={18} />
          </button>
          {showProfile && <div className="profile-popover"><strong>{currentRole.name}</strong><span>{currentRole.title} account</span><button onClick={() => setToast("Profile settings are part of the connected workspace.")}>Account settings</button></div>}
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}><Menu size={20} /></button>
          <div className="breadcrumb"><span>{currentRole.appName}</span><ChevronRight size={14} /><strong>{activePage}</strong></div>
          <div className="topbar-actions">
            {activeRole === "Admin" && <label className="search-box"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search students..." aria-label="Search students" /><kbd>⌘ K</kbd></label>}
            <div className="notification-wrap">
              <button className={`icon-button notification-button${showNotifications ? " notification-open" : ""}`} aria-label="Notifications" onClick={() => { setShowNotifications(!showNotifications); setShowProfile(false); }}><Bell size={18} /><i /></button>
              {showNotifications && <div className="notification-popover"><div className="popover-heading"><strong>Notifications</strong><span>2 new</span></div><div className="notification-item"><span className="notification-dot violet" /><p><strong>New admission enquiry</strong><small>Grade 9 · 18 minutes ago</small></p></div><div className="notification-item"><span className="notification-dot amber" /><p><strong>Attendance needs review</strong><small>Grade 8B · 1 hour ago</small></p></div><button onClick={() => { setShowNotifications(false); setToast("You're all caught up."); }}>Mark all as read</button></div>}
            </div>
            <div className="topbar-divider" />
            <button className="topbar-user" onClick={() => { setShowProfile(!showProfile); setShowNotifications(false); }}><Avatar initials={currentRole.initials} color="blue" small /><span>{currentRole.shortName}</span><ChevronDown size={14} /></button>
          </div>
        </header>

        <div className="content-area">
          {activeRole !== "Admin" && activePage === "Online Compiler" ? (
            <OnlineCompiler
              role={activeRole.toLowerCase()}
              student={currentStudent}
              teacher={currentTeacher}
              classes={classOptions}
              subjects={classSubjects}
              auth={auth}
              onExit={() => navigate(homePage)}
            />
          ) : activeRole !== "Admin" && activePage === "Video Lectures" ? (
            <VideoLectures
              role={activeRole.toLowerCase()}
              student={currentStudent}
              teacher={currentTeacher}
              classes={classOptions}
              subjects={classSubjects}
              auth={auth}
            />
          ) : activeRole !== "Admin" && activePage === "Assignments" ? (
            <Assignments key={activeRole} role={activeRole} auth={auth} />
          ) : activeRole === "Student" && activePage === "My Courses" ? (
            <StudentCoursesPage student={currentStudent} courses={courses} students={students} onEnroll={enrollCurrentStudent} />
          ) : activeRole === "Student" && activePage === "Admission Form" ? (
            <StudentAdmissionFormPage student={currentStudent} admissions={admissions} courses={activeCourses} classSubjects={classSubjects} onSubmit={addAdmission} />
          ) : activeRole === "Student" && activePage === "Profile" ? (
            currentStudent
              ? <StudentProfilePage
                student={currentStudent}
                admissions={admissions}
                courses={courses}
                classSubjects={classSubjects}
                feeStructure={feeStructures.find((item) => item.className === currentStudent.className)}
                feeApproval={studentFees.find((item) => item.studentId === currentStudent.id)}
                onBack={() => navigate("Home")}
                onOpenFees={() => navigate("Fees")}
                backLabel="Back to home"
              />
              : <section className="panel teacher-empty-panel">No student profile is linked to this account.</section>
          ) : activeRole === "Student" && activePage === "Fees" ? (
            <StudentFeesPage
              student={currentStudent}
              feeStructure={feeStructures.find((item) => item.className === currentStudent?.className)}
              approval={studentFees.find((item) => item.studentId === currentStudent?.id)}
            />
          ) : activeRole === "Student" && activePage === "Exams" ? (
            <Examinations role="student" students={students} student={currentStudent} classSubjects={classSubjects} auth={auth} />
          ) : activeRole === "Teacher" && activePage === "My Classes" ? (
            <TeacherClassesPage teacher={currentTeacher} students={students} teachers={teachers} onBack={() => navigate("Dashboard")} />
          ) : activeRole === "Teacher" && activePage === "Smart Classroom" ? (
            <TeacherClassroomPage meeting={meetingSession} onCreate={createMeeting} onStart={startMeeting} onReview={() => navigate("Live Classroom")} onCopyLink={copyMeetingLink} auth={auth} />
          ) : activeRole === "Student" && activePage === "Smart Classroom" ? (
            <StudentClassroomPage meeting={meetingSession} sharedNotes={sharedNotes} onJoin={(id) => joinMeeting(id)} onCopyLink={copyMeetingLink} auth={auth} />
          ) : activeRole === "Student" && activePage === "Digital Books" ? (
            <StudentDigitalLibrary teacherResources={teacherResources} onOpenNotebook={openStudentNotebook} />
          ) : activeRole === "Teacher" && activePage === "Digital Books" ? (
            <TeacherDigitalLibrary resources={teacherResources} onAddResource={addTeacherResource} />
          ) : activePage === "Live Classroom" ? (
            <LiveClassroomPage
              meeting={meetingSession}
              role={activeRole}
              sharedNotes={sharedNotes}
              onEnd={endMeeting}
              onLeave={() => navigate("Home")}
              onCopyLink={copyMeetingLink}
              onPublishNotes={publishLectureNotes}
              onToast={setToast}
              auth={auth}
            />
          ) : activeRole !== "Admin" ? (
            activePage === homePage
              ? activeRole === "Teacher"
              ? <TeacherDashboard date={today} teacher={currentTeacher} students={students} onNavigate={navigate} />
              : <StudentDashboard date={today} student={currentStudent} meeting={meetingSession} sharedNotes={sharedNotes} onNavigate={navigate} onJoinMeeting={() => joinMeeting()} />
              : activeRole === "Student" && activePage === "My Digital Notebooks"
                ? <StudentNotebooks sharedNotes={sharedNotes} initialSubject={notebookTarget} onOpenSharedNotes={() => navigate("Smart Classroom")} />
                : <RoleModulePage role={activeRole} name={activePage} onBack={() => navigate(homePage)} onNavigate={navigate} />
          ) : activePage === "Overview" ? (
            <>
              <div className="page-heading overview-heading">
                <div><span className="eyebrow">{today.toLocaleUpperCase("en-US")}</span><h1>Good morning, Priya <span className="wave">✦</span></h1><p>Here's what's happening at Riverdale Academy today.</p></div>
                <button className="primary-button" onClick={() => setShowStudentModal(true)}><Plus size={17} />Add student</button>
              </div>
              <section className="stats-grid" aria-label="Institution summary">
                <StatCard icon={GraduationCap} label="Total students" value="2,840" change="+8.2%" tone="stat-violet" />
                <StatCard icon={UsersRound} label="Teaching staff" value={teachers.length} change="+4.6%" tone="stat-blue" />
                <StatCard icon={CalendarCheck} label="Attendance today" value="94.2%" change="+2.4%" tone="stat-green" />
                <StatCard icon={WalletCards} label="Fee collection" value="₹18.4L" change="-1.8%" tone="stat-orange" trend="down" />
              </section>
              <div className="overview-grid"><OverviewChart range={range} setRange={setRange} /><AttendanceCard date={today} /></div>
              <div className="lower-grid">
                <ScheduleCard date={today} onOpenTimetable={() => navigate("Timetable")} />
                <section className="panel insights-panel">
                  <div className="panel-heading">
                    <div className="insight-title"><span className="insight-icon"><Sparkles size={15} /></span><div><h2>AI insights</h2><p>Helpful signals for your school</p></div></div>
                    <span className="demo-label">SAMPLE</span>
                  </div>
                  <div className="insight-card insight-purple"><span className="insight-mini-icon"><ArrowUpRight size={15} /></span><div><strong>Attendance is trending up</strong><p>Grade 10 attendance has improved by 4% this month.</p><button onClick={() => navigate("Analytics")}>Explore analytics <ArrowRight size={13} /></button></div></div>
                  <div className="insight-card insight-green"><span className="insight-mini-icon"><Clock3 size={15} /></span><div><strong>3 applications need review</strong><p>Keep your admissions process moving this week.</p><button onClick={() => navigate("Admissions")}>Review applications <ArrowRight size={13} /></button></div></div>
                  <p className="ai-disclaimer">Illustrative insights based on sample data.</p>
                </section>
              </div>
              <StudentTable students={filteredStudents} teachers={teachers} courses={courses} onViewAll={() => navigate("Students")} onOpenProfile={(studentId) => { setSelectedStudentId(studentId); navigate("Student profile"); }} />
              <footer className="page-footer"><span>© 2025 Rakini Smart Education</span><span><span className="online-dot" /> All systems operational <span className="footer-separator">·</span> Demo workspace</span></footer>
            </>
          ) : activePage === "Timetable" ? (
            auth.configured && auth.role !== "admin"
              ? <section className="panel teacher-empty-panel">Administrator access is required to manage course timetables.</section>
              : <TimetableManagement courses={courses} teachers={teachers} entries={timetableEntries} onSaveEntry={saveTimetableEntry} onDeleteEntry={deleteTimetableEntry} />
          ) : activePage === "Courses" ? (
            auth.configured && auth.role !== "admin"
              ? <section className="panel teacher-empty-panel">Administrator access is required to manage courses and enrollments.</section>
              : <CourseManagement
              courses={courses}
              students={students}
              teachers={teachers}
              admissions={admissions}
              timetableEntries={timetableEntries}
              onAddCourse={() => { setEditingCourse(null); setShowCourseModal(true); }}
              onEditCourse={(course) => { setEditingCourse(course); setShowCourseModal(true); }}
              onArchiveCourse={archiveCourse}
              onRestoreCourse={restoreCourse}
              onDeleteCourse={deleteCourse}
              onMoveStudent={moveStudentToCourse}
              onRemoveStudent={(studentId) => moveStudentToCourse(studentId, null)}
              />
          ) : activePage === "Staff" ? (
            auth.configured && auth.role !== "admin"
              ? <section className="panel teacher-empty-panel">Administrator access is required to manage teacher assignments.</section>
              : <TeacherManagement
                teachers={teachers}
                students={students}
                onAddTeacher={() => { setEditingTeacher(null); setShowTeacherModal(true); }}
                onEditTeacher={(teacher) => { setEditingTeacher(teacher); setShowTeacherModal(true); }}
                onManageClass={setManagingClass}
              />
          ) : activePage === "Video Lectures" ? (
            <VideoLectures role="admin" student={currentStudent} teacher={currentTeacher} classes={classOptions} subjects={classSubjects} auth={auth} />
          ) : activePage === "Fees" ? (
            auth.configured && auth.role !== "admin"
              ? <section className="panel teacher-empty-panel">Administrator access is required to manage fee structures and approvals.</section>
              : <FeeManagement students={students} feeStructures={feeStructures} studentFees={studentFees} onSaveFeeStructure={saveFeeStructure} onApproveStudentFee={approveStudentFee} />
          ) : activePage === "Examinations" ? (
            auth.configured && auth.role !== "admin"
              ? <section className="panel teacher-empty-panel">Administrator access is required to manage examinations.</section>
              : <Examinations role="admin" students={students} student={currentStudent} classSubjects={classSubjects} auth={auth} />
          ) : activePage === "Admissions" ? (
            <AdmissionsPage admissions={admissions} courses={courses} classSubjects={classSubjects} onNewApplication={() => setShowAdmissionModal(true)} onCompleteAdmission={completeAdmission} onCancelAdmission={cancelAdmission} onSaveClassSubjects={saveClassSubjects} />
          ) : activePage === "Students" ? (
            <StudentDirectory students={students} teachers={teachers} courses={courses} search={search} onAddStudent={(className) => { setShowStudentModal(true); setStudentModalClass(className); }} onOpenProfile={(studentId) => { setSelectedStudentId(studentId); setActivePage("Student profile"); }} />
          ) : activePage === "Student profile" && selectedStudent ? (
            <StudentProfilePage
              student={selectedStudent}
              admissions={admissions}
              courses={courses}
              classSubjects={classSubjects}
              feeStructure={feeStructures.find((item) => item.className === selectedStudent.className)}
              feeApproval={studentFees.find((item) => item.studentId === selectedStudent.id)}
              onBack={() => navigate("Students")}
              onOpenFees={() => navigate("Fees")}
            />
          ) : (
            <ModulePage name={activePage} onBack={() => navigate("Overview")} />
          )}
        </div>
      </main>
      {showStudentModal && <AddStudentModal initialClass={studentModalClass} courses={activeCourses} onClose={() => setShowStudentModal(false)} onAdd={addStudent} />}
      {showAdmissionModal && <AddAdmissionModal courses={activeCourses} classSubjects={classSubjects} onClose={() => setShowAdmissionModal(false)} onAdd={addAdmission} />}
      {showTeacherModal && <TeacherEditorModal teacher={editingTeacher} onClose={() => { setShowTeacherModal(false); setEditingTeacher(null); }} onSave={saveTeacher} />}
      {managingClass && <ClassAssignmentModal className={managingClass} teachers={teachers} onClose={() => setManagingClass("")} onSave={saveClassAssignments} />}
      {showCourseModal && <CourseEditorModal course={editingCourse} onClose={() => { setShowCourseModal(false); setEditingCourse(null); }} onSave={saveCourse} />}
      {toast && <div className="toast" role="status"><span><Check size={15} /></span>{toast}<button aria-label="Dismiss notification" onClick={() => setToast("")}><X size={15} /></button></div>}
    </div>
  );
}
