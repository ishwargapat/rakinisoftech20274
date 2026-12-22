import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Check,
  CircleAlert,
  ClipboardList,
  Clock3,
  Download,
  FileCheck2,
  MessageSquareText,
  Plus,
  Send,
  UserRound,
  X,
} from "lucide-react";
import InteractiveWhiteboard from "./InteractiveWhiteboard.jsx";
import ClassroomAuth from "./ClassroomAuth.jsx";
import { liveKitRequest } from "./livekitApi.js";

const DEMO_STORAGE_KEY = "rakini.assignments.demo";
const DEMO_STUDENT_ID = "RK20240081";
const CLASS_LABELS = {
  "grade10-a": "Grade 10 · Section A",
  "grade9-b": "Grade 9 · Section B",
  "grade8-c": "Grade 8 · Section C",
};
const MATH_SYMBOLS = ["±", "×", "÷", "≤", "≥", "≠", "√", "∫", "∑", "π", "∞", "θ", "α", "β", "²", "³"];

function makeId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createQuestion() {
  return { id: makeId(), text: "", recognizedText: "", recognizedPages: {}, maxPoints: 5, promptDocument: null };
}

function demoAssignment() {
  const dueAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  return {
    id: "demo-algebra-practice",
    teacher_user_id: "demo-teacher",
    class_id: "grade10-a",
    class_name: CLASS_LABELS["grade10-a"],
    subject: "Mathematics",
    title: "Algebra practice",
    instructions: "Show your working. You may type an answer or write it in the notebook area.",
    due_at: dueAt,
    status: "published",
    question_count: 3,
    questions: [
      { id: "q-one", text: "Solve 2x + 5 = 17. Show each step.", maxPoints: 5, promptDocument: null },
      { id: "q-two", text: "Find the x-intercept of y = 2x + 1 and explain your method.", maxPoints: 5, promptDocument: null },
      { id: "q-three", text: "Explain the distributive property and give one example.", maxPoints: 5, promptDocument: null },
    ],
    created_at: new Date().toISOString(),
  };
}

function readDemoData() {
  try {
    const saved = localStorage.getItem(DEMO_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed.assignments) && parsed.submissions) return parsed;
    }
  } catch (error) {
    console.error("Could not restore demo assignments.", error);
  }
  const sample = demoAssignment();
  return {
    assignments: [sample],
    submissions: {
      [sample.id]: {
        [DEMO_STUDENT_ID]: {
          id: `${sample.id}-${DEMO_STUDENT_ID}`,
          status: "draft",
          answers: {},
          grades: {},
          resultsPublished: false,
          student_display_name: "Aarav Sharma",
        },
      },
    },
  };
}

function SymbolPicker({ onInsert }) {
  return <div className="assignment-symbols" aria-label="Mathematical symbols">
    <span>Insert symbol</span>
    {MATH_SYMBOLS.map((symbol) => <button key={symbol} type="button" onClick={() => onInsert(symbol)} aria-label={`Insert ${symbol}`}>{symbol}</button>)}
  </div>;
}

function recognizedTextFromPages(pages) {
  return [pages?._manual, ...Object.keys(pages || {})
    .filter((page) => page !== "_manual")
    .sort((left, right) => Number(left) - Number(right))
    .map((page) => pages[page])]
    .filter((text) => typeof text === "string" && text.trim())
    .join("\n");
}

async function recognizeHandwriting(image, auth) {
  let cloudError;
  if (auth.configured && auth.session && navigator.onLine) {
    try {
      const result = await liveKitRequest("/assignments/ocr", auth.session, {
        method: "POST",
        body: { image },
      });
      if (result.recognizedText?.trim()) return result.recognizedText.trim();
    } catch (error) {
      cloudError = error;
    }
  }

  if (typeof window.TextDetector === "function" && typeof window.createImageBitmap === "function") {
    const response = await fetch(image);
    const bitmap = await window.createImageBitmap(await response.blob());
    try {
      const detector = new window.TextDetector();
      const blocks = await detector.detect(bitmap);
      const text = blocks.map((block) => block.rawValue).filter(Boolean).join("\n").trim();
      if (text) return text;
    } finally {
      bitmap.close();
    }
  }

  if (cloudError) throw cloudError;
  throw new Error("No text was recognized. The handwritten image is saved; type or correct its transcription below.");
}

function AssignmentQuestionAuthoring({ question, index, auth, totalQuestions, onUpdateQuestion, onRemoveQuestion }) {
  const timers = useRef(new Map());
  const requestIds = useRef(new Map());
  const recognizedPages = useRef(question.recognizedPages || (question.recognizedText ? { _manual: question.recognizedText } : {}));
  const [ocrStatus, setOcrStatus] = useState("");

  useEffect(() => {
    recognizedPages.current = question.recognizedPages || (question.recognizedText ? { _manual: question.recognizedText } : {});
  }, [question.recognizedPages, question.recognizedText]);

  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);

  function handleDocumentChange(details, document) {
    onUpdateQuestion(question.id, { promptDocument: document });
    const pageNumber = details.pageNumber || 1;
    const image = document.pages?.[pageNumber];
    if (!image) return;
    const pageKey = String(pageNumber);
    const requestId = (requestIds.current.get(pageKey) || 0) + 1;
    requestIds.current.set(pageKey, requestId);
    if (timers.current.has(pageKey)) window.clearTimeout(timers.current.get(pageKey));
    setOcrStatus("Handwriting saved. Converting it to typed text…");
    timers.current.set(pageKey, window.setTimeout(async () => {
      try {
        const text = await recognizeHandwriting(image, auth);
        if (requestIds.current.get(pageKey) !== requestId) return;
        const pages = { ...recognizedPages.current, [pageKey]: text };
        const recognized = recognizedTextFromPages(pages);
        recognizedPages.current = pages;
        onUpdateQuestion(question.id, { recognizedPages: pages, recognizedText: recognized });
        setOcrStatus("Handwriting converted. Review or edit the transcription below.");
      } catch (recognitionError) {
        if (requestIds.current.get(pageKey) !== requestId) return;
        setOcrStatus(recognitionError.message || "Handwriting could not be converted. Type the transcription below.");
      } finally {
        if (requestIds.current.get(pageKey) === requestId) timers.current.delete(pageKey);
      }
    }, 1200));
  }

  function editRecognizedText(value) {
    const pages = { ...recognizedPages.current, _manual: value };
    recognizedPages.current = pages;
    onUpdateQuestion(question.id, { recognizedPages: pages, recognizedText: recognizedTextFromPages(pages) });
  }

  return <section className="panel assignment-question-card assignment-author-question" key={question.id}>
    <div className="assignment-question-heading"><span className="assignment-question-number">Q{index + 1}</span><span><strong>Question {index + 1}</strong><small>Add text, equations, or handwritten diagrams</small></span>{totalQuestions > 1 && <button className="text-button assignment-remove-question" type="button" onClick={() => onRemoveQuestion(question.id)}><X size={14} />Remove</button>}</div>
    <label className="assignment-field-label">Question prompt<textarea value={question.text} onChange={(event) => onUpdateQuestion(question.id, { text: event.target.value })} placeholder="Type the question, add formulas, symbols, or instructions…" maxLength={12000} /></label>
    <SymbolPicker onInsert={(symbol) => onUpdateQuestion(question.id, { text: `${question.text}${symbol}` })} />
    <InteractiveWhiteboard
      sessionId={`assignment-draft-${question.id}`}
      title={`Question ${index + 1}`}
      documentLabel="Handwriting, diagram, or image"
      initialDocument={question.promptDocument}
      onDocumentChange={handleDocumentChange}
    />
    <label className="assignment-field-label">Handwriting transcription<textarea value={question.recognizedText || ""} onChange={(event) => editRecognizedText(event.target.value)} placeholder="Recognized text appears here; review and correct it before publishing…" maxLength={12000} /></label>
    <small className="assignment-ocr-status" role="status">{ocrStatus || "Finish a handwriting stroke to start automatic recognition. Review the transcription before publishing."}</small>
    <label className="assignment-points-field">Points<input type="number" min="0" max="10000" step="0.5" value={question.maxPoints} onChange={(event) => onUpdateQuestion(question.id, { maxPoints: Number(event.target.value) })} /></label>
  </section>;
}

function AssignmentQuestionPrompt({ question }) {
  return <>
    {question.text && <p className="assignment-question-prompt">{question.text}</p>}
    {question.recognizedText && <p className="assignment-question-prompt assignment-recognized-prompt">{question.recognizedText}</p>}
  </>;
}

function formatDueDate(value) {
  if (!value) return "No due date";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "No due date" : date.toLocaleString();
}

function AssignmentPdfButton({ assignment, submission, grades, teacherFeedback }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function exportPdf() {
    setBusy(true);
    setError("");
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ unit: "pt", format: "a4" });
      const margin = 42;
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const contentWidth = pageWidth - margin * 2;
      let y = margin;

      function addText(value, fontSize = 11, bold = false) {
        pdf.setFont("helvetica", bold ? "bold" : "normal");
        pdf.setFontSize(fontSize);
        const lines = pdf.splitTextToSize(String(value || ""), contentWidth);
        const lineHeight = fontSize * 1.4;
        if (y + lines.length * lineHeight > pageHeight - margin) {
          pdf.addPage();
          y = margin;
        }
        pdf.text(lines, margin, y);
        y += lines.length * lineHeight + 8;
      }

      function addDocument(document) {
        if (!document?.pages) return;
        for (const page of Object.keys(document.pages).sort((a, b) => Number(a) - Number(b))) {
          const image = document.pages[page];
          if (!image) continue;
          const width = contentWidth;
          const height = width * 9 / 16;
          if (y + height > pageHeight - margin) {
            pdf.addPage();
            y = margin;
          }
          pdf.addImage(image, "PNG", margin, y, width, height);
          y += height + 12;
        }
      }

      addText(assignment.title, 20, true);
      addText(`${assignment.subject} · ${assignment.class_name} · Due ${formatDueDate(assignment.due_at)}`);
      if (assignment.instructions) addText(assignment.instructions);
      assignment.questions.forEach((question, index) => {
        addText(`Question ${index + 1} · ${question.maxPoints} marks`, 13, true);
        addText(question.text);
        if (question.recognizedText) addText(`Handwriting transcription: ${question.recognizedText}`);
        addDocument(question.promptDocument);
        const answer = submission?.answers?.[question.id];
        if (answer) {
          addText("Student answer", 11, true);
          if (answer.text) addText(answer.text);
          addDocument(answer.document);
          const grade = grades?.[question.id];
          if (grade) {
            addText(`Marks: ${grade.score} / ${question.maxPoints}`, 11, true);
            if (grade.feedback) addText(`Teacher feedback: ${grade.feedback}`);
            addDocument(grade.correctionDocument);
          }
        }
      });
      if (teacherFeedback) addText(`Overall teacher feedback: ${teacherFeedback}`);
      pdf.save(`${assignment.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "assignment"}.pdf`);
    } catch (exportError) {
      console.error("Could not export the assignment PDF.", exportError);
      setError("PDF export failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <span className="assignment-export-wrap">
    <button className="secondary-button" type="button" disabled={busy} onClick={exportPdf}><Download size={14} />{busy ? "Preparing PDF…" : "Download PDF"}</button>
    {error && <small className="assignment-inline-error">{error}</small>}
  </span>;
}

function StudentAssignmentWorkspace({ assignment, submission, onSaveAnswer, onSubmit, onBack }) {
  const [answers, setAnswers] = useState(submission?.answers || {});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const timers = useRef(new Map());
  const answersRef = useRef(answers);
  const saveRef = useRef(onSaveAnswer);
  const saveQueue = useRef(Promise.resolve());
  const editable = submission?.status === "draft";
  const published = submission?.resultsPublished;

  useEffect(() => {
    saveRef.current = onSaveAnswer;
  }, [onSaveAnswer]);

  function queueSave(questionId, answer) {
    const saveNext = () => saveRef.current(questionId, answer);
    const save = saveQueue.current.then(saveNext, saveNext);
    saveQueue.current = save;
    return save;
  }

  useEffect(() => {
    answersRef.current = submission?.answers || {};
    setAnswers(answersRef.current);
  }, [submission?.id]);

  useEffect(() => () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const updateAnswer = useCallback((questionId, patch) => {
    const current = answersRef.current[questionId] || { text: "", document: null };
    const nextAnswer = { ...current, ...patch };
    const nextAnswers = { ...answersRef.current, [questionId]: nextAnswer };
    answersRef.current = nextAnswers;
    setAnswers(nextAnswers);
    setMessage("Saving your work…");
    setSaving(true);
    if (timers.current.has(questionId)) window.clearTimeout(timers.current.get(questionId));
    timers.current.set(questionId, window.setTimeout(async () => {
      try {
        await queueSave(questionId, nextAnswer);
        setMessage("All answers saved");
      } catch (saveError) {
        console.error("Could not autosave the assignment answer.", saveError);
        setMessage(saveError.message || "Autosave failed. Keep this page open and retry.");
      } finally {
        setSaving(false);
        timers.current.delete(questionId);
      }
    }, 650));
  }, []);

  async function submitWork() {
    setSaving(true);
    try {
      timers.current.forEach((timer) => window.clearTimeout(timer));
      timers.current.clear();
      await Promise.all(Object.entries(answersRef.current).map(([questionId, answer]) => queueSave(questionId, answer)));
      await onSubmit();
      setMessage("Assignment submitted successfully.");
    } catch (submitError) {
      console.error("Could not submit the assignment.", submitError);
      setMessage(submitError.message || "The assignment could not be submitted.");
    } finally {
      setSaving(false);
    }
  }

  return <div className="assignment-detail-page">
    <div className="page-heading assignment-page-heading">
      <div><span className="eyebrow">ASSIGNMENTS · {assignment.class_name}</span><h1>{assignment.title}</h1><p>{assignment.subject} · Due {formatDueDate(assignment.due_at)}</p></div>
      <div className="assignment-heading-actions"><AssignmentPdfButton assignment={assignment} submission={submission} grades={submission?.grades} teacherFeedback={submission?.teacherFeedback} /><button className="secondary-button" onClick={onBack}><ArrowLeft size={14} />Assignments</button></div>
    </div>
    {assignment.instructions && <section className="panel assignment-instructions"><strong>Instructions</strong><p>{assignment.instructions}</p></section>}
    {submission?.status !== "draft" && <div className="assignment-submitted-banner"><BadgeCheck size={16} /><span><strong>Submitted</strong><small>{submission?.submittedAt ? new Date(submission.submittedAt).toLocaleString() : "Your work has been received."}</small></span><span>{published ? `${submission.score} marks` : "Waiting for teacher review"}</span></div>}
    {assignment.questions.map((question, index) => {
      const answer = answers[question.id] || { text: "", document: null };
      const grade = submission?.grades?.[question.id];
      return <section className="panel assignment-question-card" key={question.id}>
        <div className="assignment-question-heading"><span className="assignment-question-number">Q{index + 1}</span><span><strong>Question {index + 1}</strong><small>{question.maxPoints} marks</small></span></div>
        <AssignmentQuestionPrompt question={question} />
        {question.promptDocument && <InteractiveWhiteboard sessionId={`assignment-${assignment.id}-prompt-${question.id}`} title={`Question ${index + 1}`} documentLabel="Question diagram" initialDocument={question.promptDocument} readOnly />}
        <div className="assignment-answer-heading"><BookOpen size={15} /><strong>Your answer</strong><small>Saved separately for this question</small></div>
        <SymbolPicker onInsert={(symbol) => updateAnswer(question.id, { text: `${answer.text || ""}${symbol}` })} />
        <textarea
          className="assignment-answer-text"
          value={answer.text || ""}
          onChange={(event) => updateAnswer(question.id, { text: event.target.value })}
          placeholder="Type your answer, equations, or working…"
          aria-label={`Typed answer for question ${index + 1}`}
          disabled={!editable}
          maxLength={50000}
        />
        <InteractiveWhiteboard
          sessionId={`assignment-${assignment.id}-student-${submission?.id || DEMO_STUDENT_ID}-${question.id}`}
          title={`Question ${index + 1} answer`}
          documentLabel="Notebook answer"
          initialDocument={answer.document}
          notifyOnRestore={editable}
          readOnly={!editable}
          onDocumentChange={(_details, document) => updateAnswer(question.id, { document })}
        />
        {published && grade && <div className="assignment-feedback">
          <strong>{grade.score} / {question.maxPoints} marks</strong>
          {grade.feedback && <p>{grade.feedback}</p>}
          {grade.correctionDocument && <InteractiveWhiteboard sessionId={`assignment-${assignment.id}-feedback-${submission.id}-${question.id}`} title={`Question ${index + 1}`} documentLabel="Teacher corrections" initialDocument={grade.correctionDocument} readOnly />}
        </div>}
      </section>;
    })}
    {published && submission.teacherFeedback && <section className="panel assignment-feedback"><strong>Overall teacher feedback</strong><p>{submission.teacherFeedback}</p></section>}
    <div className="assignment-submit-row">
      <span role="status">{saving ? "Saving…" : message || (editable ? "Answers save automatically as you write." : "This submission is read-only.")}</span>
      {editable && <button className="primary-button" disabled={saving} onClick={submitWork}><Send size={14} />Submit assignment</button>}
    </div>
  </div>;
}

function AssignmentReview({ assignment, submission, onSaveGrade, onBack }) {
  const initialGrades = Object.fromEntries(assignment.questions.map((question) => {
    const current = submission.grades?.[question.id];
    return [question.id, current || { score: 0, feedback: "", correctionDocument: null }];
  }));
  const [grades, setGrades] = useState(initialGrades);
  const gradesRef = useRef(initialGrades);
  const [teacherFeedback, setTeacherFeedback] = useState(submission.teacher_feedback || "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function updateGrade(questionId, patch) {
    const next = { ...gradesRef.current, [questionId]: { ...gradesRef.current[questionId], ...patch } };
    gradesRef.current = next;
    setGrades(next);
  }

  async function save(publishResults) {
    setBusy(true);
    setMessage("");
    try {
      const result = await onSaveGrade(submission.id, {
        grades: gradesRef.current,
        teacherFeedback,
        publishResults,
      });
      setMessage(publishResults ? "Results published to the student." : "Grading draft saved.");
      return result;
    } catch (gradeError) {
      console.error("Could not save assignment grading.", gradeError);
      setMessage(gradeError.message || "Could not save the grading.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="assignment-detail-page">
    <div className="page-heading assignment-page-heading">
      <div><span className="eyebrow">REVIEW SUBMISSION · {assignment.class_name}</span><h1>{submission.student_display_name}</h1><p>{assignment.title} · {submission.status === "graded" ? "Results published" : "Submitted"}{submission.submitted_at ? ` · ${new Date(submission.submitted_at).toLocaleString()}` : ""}</p></div>
      <button className="secondary-button" onClick={onBack}><ArrowLeft size={14} />All submissions</button>
    </div>
    <AssignmentPdfButton assignment={assignment} submission={submission} grades={grades} teacherFeedback={teacherFeedback} />
    {assignment.questions.map((question, index) => {
      const answer = submission.answers?.[question.id] || {};
      const grade = grades[question.id];
      return <section className="panel assignment-question-card" key={question.id}>
        <div className="assignment-question-heading"><span className="assignment-question-number">Q{index + 1}</span><span><strong>Question {index + 1}</strong><small>{question.maxPoints} marks</small></span></div>
        <AssignmentQuestionPrompt question={question} />
        {question.promptDocument && <InteractiveWhiteboard sessionId={`assignment-${assignment.id}-review-prompt-${question.id}`} title={`Question ${index + 1}`} documentLabel="Question diagram" initialDocument={question.promptDocument} readOnly />}
        <div className="assignment-answer-heading"><BookOpen size={15} /><strong>Student answer</strong></div>
        {answer.text && <p className="assignment-answer-readonly">{answer.text}</p>}
        {answer.document && <InteractiveWhiteboard sessionId={`assignment-${assignment.id}-review-answer-${submission.id}-${question.id}`} title={`Question ${index + 1}`} documentLabel="Student notebook answer" initialDocument={answer.document} readOnly />}
        <div className="assignment-grade-fields">
          <label>Marks awarded<input type="number" min="0" max={question.maxPoints} step="0.5" value={grade.score} onChange={(event) => updateGrade(question.id, { score: event.target.value })} /></label>
          <span>out of {question.maxPoints}</span>
        </div>
        <label className="assignment-field-label">Feedback and corrections<textarea value={grade.feedback} onChange={(event) => updateGrade(question.id, { feedback: event.target.value })} placeholder="Explain the mark, correction, or next step…" maxLength={5000} /></label>
        <div className="assignment-correction-area"><strong>Annotate the answer</strong><p>Use the notebook tools to circle mistakes, add corrections, or draw a diagram. The student's original work stays unchanged.</p>
          <InteractiveWhiteboard
            sessionId={`assignment-${assignment.id}-teacher-correction-${submission.id}-${question.id}`}
            title={`Question ${index + 1}`}
            documentLabel="Teacher correction"
            initialDocument={grade.correctionDocument || answer.document}
            onDocumentChange={(_details, document) => updateGrade(question.id, { correctionDocument: document })}
          />
        </div>
      </section>;
    })}
    <section className="panel assignment-overall-feedback">
      <label className="assignment-field-label">Overall feedback<textarea value={teacherFeedback} onChange={(event) => setTeacherFeedback(event.target.value)} placeholder="Summarize the student's progress and next steps…" maxLength={10000} /></label>
      <p className="assignment-total-score">Total: {Object.values(grades).reduce((sum, grade) => sum + (Number(grade.score) || 0), 0)} / {assignment.questions.reduce((sum, question) => sum + question.maxPoints, 0)}</p>
    </section>
    <div className="assignment-submit-row"><span role="status">{message}</span><div><button className="secondary-button" disabled={busy} onClick={() => save(false)}>Save grading draft</button><button className="primary-button" disabled={busy} onClick={() => save(true)}><Check size={14} />Publish results</button></div></div>
  </div>;
}

export default function Assignments({ role, auth }) {
  const isTeacher = role === "Teacher";
  const [assignments, setAssignments] = useState([]);
  const [demoData, setDemoData] = useState(null);
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [submission, setSubmission] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [view, setView] = useState("list");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const teacherClassIds = auth.user?.app_metadata?.class_ids?.filter((id) => typeof id === "string") || [];
  const apiReady = auth.configured;
  const classes = apiReady
    ? teacherClassIds.map((id) => ({ id, label: CLASS_LABELS[id] || id }))
    : Object.entries(CLASS_LABELS).map(([id, label]) => ({ id, label }));

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (apiReady) {
        if (auth.loading) return;
        if (!auth.session) {
          setAssignments([]);
          return;
        }
        if (auth.role !== (isTeacher ? "teacher" : "student")) {
          throw new Error(`Sign in with a ${isTeacher ? "teacher" : "student"} account to view these assignments.`);
        }
        const result = await liveKitRequest("/assignments", auth.session);
        setAssignments(result.assignments || []);
      } else {
        const nextDemoData = readDemoData();
        setDemoData(nextDemoData);
        setAssignments(isTeacher
          ? nextDemoData.assignments
          : nextDemoData.assignments.filter((assignment) => assignment.status === "published").map((assignment) => {
            const studentSubmission = nextDemoData.submissions[assignment.id]?.[DEMO_STUDENT_ID] || { status: "draft", resultsPublished: false };
            return { ...assignment, submission: { status: studentSubmission.status, score: studentSubmission.score ?? null, resultsPublished: Boolean(studentSubmission.resultsPublished) } };
          }));
      }
    } catch (loadError) {
      console.error("Could not load assignments.", loadError);
      setError(loadError.message || "Assignments could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [apiReady, auth.loading, auth.session, auth.role, isTeacher]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  function saveDemoData(next) {
    setDemoData(next);
    setAssignments(isTeacher
      ? next.assignments
      : next.assignments.filter((assignment) => assignment.status === "published").map((assignment) => {
        const studentSubmission = next.submissions[assignment.id]?.[DEMO_STUDENT_ID] || { status: "draft", resultsPublished: false };
        return { ...assignment, submission: { status: studentSubmission.status, score: studentSubmission.score ?? null, resultsPublished: Boolean(studentSubmission.resultsPublished) } };
      }));
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
    } catch (storageError) {
      console.error("Could not save demo assignment data.", storageError);
      setError("This browser could not save the assignment data.");
    }
  }

  async function openAssignment(assignmentId) {
    setBusy(true);
    setError("");
    try {
      if (apiReady) {
        const result = await liveKitRequest(`/assignments/${encodeURIComponent(assignmentId)}`, auth.session);
        setSelectedAssignment(result.assignment);
        setSubmission(result.submission || null);
        if (isTeacher) {
          const work = await liveKitRequest(`/assignments/${encodeURIComponent(assignmentId)}/submissions`, auth.session);
          setSubmissions(work.submissions || []);
        }
      } else {
        const assignment = demoData.assignments.find((item) => item.id === assignmentId);
        if (!assignment) throw new Error("This demo assignment is no longer available.");
        setSelectedAssignment(assignment);
        setSubmission(demoData.submissions[assignmentId]?.[DEMO_STUDENT_ID] || {
          id: `${assignmentId}-${DEMO_STUDENT_ID}`,
          status: "draft",
          answers: {},
          grades: {},
          resultsPublished: false,
        });
        if (isTeacher) {
          const classSubmissions = demoData.submissions[assignmentId] || {};
          setSubmissions(Object.entries(classSubmissions).map(([studentId, item]) => ({
            ...item,
            id: item.id || `${assignmentId}-${studentId}`,
            student_user_id: studentId,
            student_display_name: item.student_display_name || (studentId === DEMO_STUDENT_ID ? "Aarav Sharma" : "Student"),
          })));
        }
      }
      setView("detail");
    } catch (openError) {
      console.error("Could not open this assignment.", openError);
      setError(openError.message || "The assignment could not be opened.");
    } finally {
      setBusy(false);
    }
  }

  async function saveAnswer(questionId, answer) {
    if (apiReady) {
      await liveKitRequest(`/assignments/${encodeURIComponent(selectedAssignment.id)}/submission/answer`, auth.session, {
        method: "POST",
        body: { questionId, answerText: answer.text || "", document: answer.document || null },
      });
      return;
    }
    const next = structuredClone(demoData);
    const current = next.submissions[selectedAssignment.id]?.[DEMO_STUDENT_ID] || {
      id: `${selectedAssignment.id}-${DEMO_STUDENT_ID}`,
      status: "draft",
      answers: {},
      grades: {},
      resultsPublished: false,
    };
    current.answers = { ...current.answers, [questionId]: answer };
    next.submissions[selectedAssignment.id] = { ...(next.submissions[selectedAssignment.id] || {}), [DEMO_STUDENT_ID]: current };
    saveDemoData(next);
  }

  async function submitAssignment() {
    if (apiReady) {
      const result = await liveKitRequest(`/assignments/${encodeURIComponent(selectedAssignment.id)}/submit`, auth.session, { method: "POST" });
      setSubmission(result.submission);
      await loadAssignments();
      return;
    }
    const next = structuredClone(demoData);
    const current = next.submissions[selectedAssignment.id]?.[DEMO_STUDENT_ID];
    if (!current) throw new Error("Write and save your answers before submitting.");
    for (const question of selectedAssignment.questions) {
      const answer = current.answers?.[question.id];
      if (!answer || (!answer.text?.trim() && !Object.values(answer.document?.pages || {}).some((page) => page.length > 100))) {
        throw new Error("Answer every question before submitting.");
      }
    }
    current.status = "submitted";
    current.submitted_at = new Date().toISOString();
    next.submissions[selectedAssignment.id][DEMO_STUDENT_ID] = current;
    saveDemoData(next);
    setSubmission(current);
    await loadAssignments();
  }

  async function createAssignment(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const payload = {
      title: form.get("title"),
      subject: form.get("subject"),
      classId: form.get("classId"),
      className: classes.find((item) => item.id === form.get("classId"))?.label || form.get("classId"),
      instructions: form.get("instructions"),
      dueAt: form.get("dueAt") ? new Date(form.get("dueAt")).toISOString() : null,
      status: event.nativeEvent.submitter?.value === "publish" ? "published" : "draft",
      questions: draftQuestions,
    };
    try {
      if (apiReady) {
        await liveKitRequest("/assignments", auth.session, { method: "POST", body: payload });
      } else {
        const assignment = {
          ...payload,
          id: makeId(),
          teacher_user_id: "demo-teacher",
          class_name: payload.className,
          due_at: payload.dueAt,
          created_at: new Date().toISOString(),
          question_count: payload.questions.length,
        };
        const next = structuredClone(demoData);
        next.assignments = [assignment, ...next.assignments];
        next.submissions[assignment.id] = {};
        if (assignment.status === "published") {
          next.submissions[assignment.id][DEMO_STUDENT_ID] = {
            id: `${assignment.id}-${DEMO_STUDENT_ID}`,
            status: "draft",
            answers: {},
            grades: {},
            resultsPublished: false,
            student_display_name: "Aarav Sharma",
          };
        }
        saveDemoData(next);
      }
      setNotice(payload.status === "published" ? "Assignment published to its students." : "Assignment draft saved.");
      setView("list");
      await loadAssignments();
    } catch (createError) {
      console.error("Could not create the assignment.", createError);
      setError(createError.message || "The assignment could not be created.");
    } finally {
      setBusy(false);
    }
  }

  const [draftQuestions, setDraftQuestions] = useState([createQuestion()]);

  async function publishAssignment(assignment) {
    setBusy(true);
    setError("");
    try {
      if (apiReady) {
        await liveKitRequest(`/assignments/${encodeURIComponent(assignment.id)}/publish`, auth.session, { method: "POST" });
      } else {
        const next = structuredClone(demoData);
        const target = next.assignments.find((item) => item.id === assignment.id);
        target.status = "published";
        next.submissions[assignment.id] ||= {};
        next.submissions[assignment.id][DEMO_STUDENT_ID] ||= {
          id: `${assignment.id}-${DEMO_STUDENT_ID}`,
          status: "draft",
          answers: {},
          grades: {},
          resultsPublished: false,
          student_display_name: "Aarav Sharma",
        };
        saveDemoData(next);
      }
      setNotice("Assignment published to its students.");
      setView("list");
      await loadAssignments();
    } catch (publishError) {
      console.error("Could not publish the assignment.", publishError);
      setError(publishError.message || "The assignment could not be published.");
    } finally {
      setBusy(false);
    }
  }

  async function saveGrade(submissionId, gradePayload) {
    if (apiReady) {
      const result = await liveKitRequest(`/assignments/${encodeURIComponent(selectedAssignment.id)}/submissions/${encodeURIComponent(submissionId)}/grade`, auth.session, {
        method: "POST",
        body: gradePayload,
      });
      setSubmissions((current) => current.map((item) => item.id === submissionId ? result.submission : item));
      setSelectedSubmission(result.submission);
      if (gradePayload.publishResults) {
        setNotice("Results published to the student.");
        setView("detail");
      }
      return result.submission;
    }
    const next = structuredClone(demoData);
    const entry = Object.values(next.submissions[selectedAssignment.id] || {}).find((item) => item.id === submissionId);
    if (!entry || entry.status === "draft") throw new Error("This student has not submitted the assignment yet.");
    entry.grades = gradePayload.grades;
    entry.teacher_feedback = gradePayload.teacherFeedback;
    entry.score = Object.values(gradePayload.grades).reduce((total, grade) => total + Number(grade.score || 0), 0);
    entry.resultsPublished = gradePayload.publishResults;
    entry.status = gradePayload.publishResults ? "graded" : "submitted";
    entry.graded_at = gradePayload.publishResults ? new Date().toISOString() : null;
    saveDemoData(next);
    setSubmissions(Object.values(next.submissions[selectedAssignment.id]));
    setSelectedSubmission(entry);
    if (gradePayload.publishResults) {
      setNotice("Results published to the student.");
      setView("detail");
    }
    return entry;
  }

  function startCreate() {
    setDraftQuestions([createQuestion()]);
    setError("");
    setView("create");
  }

  function updateDraftQuestion(questionId, patch) {
    setDraftQuestions((current) => current.map((question) => question.id === questionId ? { ...question, ...patch } : question));
  }

  if (apiReady && auth.loading) return <div className="panel assignments-loading">Loading your secure assignment workspace…</div>;
  if (apiReady && !auth.session) return <div className="assignment-auth-panel"><span className="eyebrow">SECURE ASSIGNMENTS</span><h1>Sign in to continue</h1><p>Assignments and submissions are private to your class account.</p><ClassroomAuth auth={auth} expectedRole={isTeacher ? "teacher" : "student"} requireLiveKit={false} /></div>;

  if (view === "create") {
    return <AssignmentCreatePage
      classes={classes}
      auth={auth}
      questions={draftQuestions}
      onUpdateQuestion={updateDraftQuestion}
      onAddQuestion={() => setDraftQuestions((current) => [...current, createQuestion()])}
      onRemoveQuestion={(id) => setDraftQuestions((current) => current.length > 1 ? current.filter((question) => question.id !== id) : current)}
      onSubmit={createAssignment}
      onBack={() => setView("list")}
      busy={busy}
      error={error}
    />;
  }

  if (view === "review" && selectedAssignment && selectedSubmission) {
    return <AssignmentReview assignment={selectedAssignment} submission={selectedSubmission} onSaveGrade={saveGrade} onBack={() => setView("detail")} />;
  }

  if (view === "detail" && selectedAssignment) {
    if (!isTeacher) {
      return <StudentAssignmentWorkspace
        assignment={selectedAssignment}
        submission={submission}
        onSaveAnswer={saveAnswer}
        onSubmit={submitAssignment}
        onBack={() => { setView("list"); loadAssignments(); }}
      />;
    }
    return <TeacherAssignmentDetail
      assignment={selectedAssignment}
      submissions={submissions}
      busy={busy}
      onBack={() => setView("list")}
      onPublish={() => publishAssignment(selectedAssignment)}
      onReview={(item) => { setSelectedSubmission(item); setView("review"); }}
    />;
  }

  return <div className="assignments-page">
    <div className="page-heading assignment-page-heading">
      <div><span className="eyebrow">RAKINI {isTeacher ? "TEACHER" : "STUDENT"} APP · DIGITAL WORKSPACE</span><h1>Assignments</h1><p>{isTeacher ? "Create work for your classes and evaluate each submission." : "Complete each question in your notebook and track teacher feedback."}</p></div>
      {isTeacher && <button className="primary-button" onClick={startCreate}><Plus size={15} />Create assignment</button>}
    </div>
    {!apiReady && <div className="assignment-demo-note"><CircleAlert size={15} /><span>Demo mode · assignment data is stored in this browser. Configure Supabase to use secure class accounts and shared submissions.</span></div>}
    {notice && <p className="assignment-notice" role="status"><Check size={14} />{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notice"><X size={14} /></button></p>}
    {error && <p className="assignment-error" role="alert"><CircleAlert size={15} />{error}</p>}
    {loading ? <div className="panel assignments-loading">Loading assignments…</div> : assignments.length ? (
      <div className="assignment-list">
        {assignments.map((assignment) => {
          const status = isTeacher ? assignment.status : assignment.submission?.status || "draft";
          return <article className="panel assignment-list-card" key={assignment.id}>
            <span className="assignment-list-icon"><ClipboardList size={18} /></span>
            <div className="assignment-list-copy"><strong>{assignment.title}</strong><p>{assignment.subject} · {assignment.class_name}</p><small><Clock3 size={12} />Due {formatDueDate(assignment.due_at)} · {assignment.questionCount || assignment.question_count || assignment.questions?.length} questions</small></div>
            <div className="assignment-list-status"><span className={`assignment-status-chip assignment-status-${status}`}>{status}</span>{isTeacher ? <small>{assignment.submissions?.submitted || 0} submitted · {assignment.submissions?.reviewed || 0} reviewed</small> : assignment.submission?.resultsPublished && <small>{assignment.submission.score} marks</small>}</div>
            <button className="assignment-open-button" disabled={busy} onClick={() => openAssignment(assignment.id)}>{isTeacher ? "Open" : status === "draft" ? "Continue" : "View"}<ArrowRight size={14} /></button>
          </article>;
        })}
      </div>
    ) : <section className="panel assignment-empty"><span><FileCheck2 size={22} /></span><h2>{isTeacher ? "No assignments yet" : "You're all caught up"}</h2><p>{isTeacher ? "Create an assignment, add questions, and publish it to one of your classes." : "Published assignments from your enrolled classes will appear here."}</p>{isTeacher && <button className="primary-button" onClick={startCreate}><Plus size={14} />Create assignment</button>}</section>}
  </div>;
}

function AssignmentCreatePage({ classes, auth, questions, onUpdateQuestion, onAddQuestion, onRemoveQuestion, onSubmit, onBack, busy, error }) {
  return <div className="assignment-create-page">
    <div className="page-heading assignment-page-heading"><div><span className="eyebrow">TEACHER WORKSPACE · NEW ASSIGNMENT</span><h1>Create assignment</h1><p>Questions support typing, mathematical symbols, diagrams, and handwriting with editable OCR transcription.</p></div><button className="secondary-button" onClick={onBack}><ArrowLeft size={14} />Assignments</button></div>
    {error && <p className="assignment-error" role="alert"><CircleAlert size={15} />{error}</p>}
    <form className="assignment-create-form" onSubmit={onSubmit}>
      <section className="panel assignment-meta-form">
        <label>Assignment title<input name="title" placeholder="e.g. Algebra practice" maxLength={180} required /></label>
        <div className="assignment-form-row"><label>Class<select name="classId" required defaultValue={classes[0]?.id || ""}>{classes.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select></label><label>Subject<input name="subject" placeholder="Mathematics" maxLength={120} required /></label></div>
        <div className="assignment-form-row"><label>Due date<input name="dueAt" type="datetime-local" /></label><label>Maximum questions<small>Up to 30 questions · points are set per question</small></label></div>
        <label>Instructions<textarea name="instructions" placeholder="Tell students how to show their work or submit…" maxLength={5000} /></label>
      </section>
      {questions.map((question, index) => <AssignmentQuestionAuthoring
        key={question.id}
        question={question}
        index={index}
        auth={auth}
        totalQuestions={questions.length}
        onUpdateQuestion={onUpdateQuestion}
        onRemoveQuestion={onRemoveQuestion}
      />)}
      <button className="secondary-button assignment-add-question" type="button" disabled={questions.length >= 30} onClick={onAddQuestion}><Plus size={14} />Add question</button>
      <div className="assignment-submit-row"><span>Save as a draft or publish to the selected class immediately.</span><div><button className="secondary-button" name="intent" value="draft" disabled={busy}>Save draft</button><button className="primary-button" name="intent" value="publish" disabled={busy}><Send size={14} />Publish assignment</button></div></div>
    </form>
  </div>;
}

function TeacherAssignmentDetail({ assignment, submissions, busy, onBack, onPublish, onReview }) {
  const submittedCount = submissions.filter((submission) => submission.status !== "draft").length;
  return <div className="assignment-detail-page">
    <div className="page-heading assignment-page-heading">
      <div><span className="eyebrow">TEACHER ASSIGNMENT · {assignment.class_name}</span><h1>{assignment.title}</h1><p>{assignment.subject} · Due {formatDueDate(assignment.due_at)}</p></div>
      <div className="assignment-heading-actions"><AssignmentPdfButton assignment={assignment} /><button className="secondary-button" onClick={onBack}><ArrowLeft size={14} />Assignments</button></div>
    </div>
    {assignment.instructions && <section className="panel assignment-instructions"><strong>Instructions</strong><p>{assignment.instructions}</p></section>}
    <div className="assignment-detail-metrics"><span><strong>{assignment.questions.length}</strong> questions</span><span><strong>{submissions.length}</strong> students assigned</span><span><strong>{submittedCount}</strong> submitted</span></div>
    {assignment.status === "draft" && <div className="assignment-publish-callout"><span><strong>This assignment is a draft.</strong><small>Students cannot see it until it is published.</small></span><button className="primary-button" disabled={busy} onClick={onPublish}><Send size={14} />Publish to students</button></div>}
    {assignment.questions.map((question, index) => <section className="panel assignment-question-preview" key={question.id}>
      <span className="assignment-question-number">Q{index + 1}</span><span><strong>{question.text || "Handwritten question"}</strong><small>{question.maxPoints} marks</small></span>
      {question.recognizedText && <p className="assignment-recognized-prompt">{question.recognizedText}</p>}
      {question.promptDocument && <InteractiveWhiteboard sessionId={`assignment-${assignment.id}-teacher-preview-${question.id}`} title={`Question ${index + 1}`} documentLabel="Question diagram" initialDocument={question.promptDocument} readOnly />}
    </section>)}
    <section className="panel assignment-submissions-panel">
      <div className="panel-heading"><div><h2>Student submissions</h2><p>Each student's answers and marks are private to that student and the teaching team.</p></div><span className="participant-count">{submittedCount} submitted</span></div>
      {submissions.length ? <div className="assignment-submission-list">{submissions.map((item) => <div className="assignment-submission-row" key={item.id}>
        <span className="assignment-submission-avatar"><UserRound size={15} /></span><span><strong>{item.student_display_name}</strong><small>{item.submitted_at ? `Submitted ${new Date(item.submitted_at).toLocaleString()}` : "Not submitted yet"}</small></span>
        <span className={`assignment-status-chip assignment-status-${item.status}`}>{item.status}</span>
        {item.results_published && <strong className="assignment-score">{item.score} marks</strong>}
        {item.status !== "draft" && <button className="secondary-button" onClick={() => onReview(item)}>Review <ArrowRight size={13} /></button>}
      </div>)}</div> : <div className="assignment-empty-inline"><UserRound size={18} /><span>No student copies have been created yet. Copies are created when the assignment is published.</span></div>}
    </section>
  </div>;
}
