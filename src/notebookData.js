export const studentId = "RK20240081";

export const notebookSubjects = [
  { id: "programming-c", subject: "Programming in C", course: "Computer Science", className: "BCA · Semester 1" },
  { id: "java-programming", subject: "Java Programming", course: "Computer Science", className: "BCA · Semester 2" },
  { id: "python-programming", subject: "Python Programming", course: "Computer Science", className: "BCA · Semester 2" },
  { id: "database-management", subject: "Database Management System", course: "Computer Science", className: "BCA · Semester 3" },
  { id: "operating-system", subject: "Operating System", course: "Computer Science", className: "BCA · Semester 3" },
  { id: "web-technology", subject: "Web Technology", course: "Computer Science", className: "BCA · Semester 4" },
  { id: "mathematics", subject: "Mathematics", course: "Foundation Studies", className: "BCA · Semester 1" },
  { id: "english", subject: "English", course: "Foundation Studies", className: "BCA · Semester 1" },
  { id: "environmental-studies", subject: "Environmental Studies", course: "Foundation Studies", className: "BCA · Semester 2" },
  { id: "biology", subject: "Biology", course: "Foundation Studies", className: "BCA · Semester 1" },
];

export function getNotebookForSubject(subjectName) {
  const normalized = subjectName.trim().toLowerCase();
  return notebookSubjects.find((item) => normalized === item.subject.toLowerCase())
    ?? notebookSubjects.find((item) => normalized.startsWith(item.subject.toLowerCase()))
    ?? {
      id: `subject-${normalized.replace(/[^a-z0-9]+/g, "-")}`,
      subject: subjectName,
      course: "My subjects",
      className: "Student workspace",
    };
}

export function getStudentNotebookSessionId(notebookId) {
  return `student-${studentId}-${notebookId}`;
}
