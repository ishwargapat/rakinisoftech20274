import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, ClipboardList, Plus, Printer, Trash2 } from "lucide-react";

const EXAMS_KEY = "rakini.admin.examinations.v1";
const HOLIDAYS_KEY = "rakini.admin.exam-holidays.v1";
const HALL_TICKET_REGISTRY_KEY = "rakini.admin.hall-ticket-registry.v1";
const SESSION_OPTIONS = ["Mid-term", "Final", "Supplementary", "Backlog"];

function readRecords(key) {
  try {
    const saved = localStorage.getItem(key);
    if (saved === null) return [];
    const records = JSON.parse(saved);
    if (!Array.isArray(records)) throw new Error("Saved examination data must be a list.");
    return records;
  } catch (error) {
    console.error(`Could not restore ${key}.`, error);
    return [];
  }
}
function examSubjects(className, classSubjects) {
  return (classSubjects.find((item) => item.className === className)?.subjects || []).map((name, index) => ({
    id: `${className}-${index}-${name}`.replace(/[^a-z0-9-]/gi, "-"),
    name,
    code: `${className.replace(/\D/g, "") || "EX"}-${String(index + 1).padStart(2, "0")}`,
    theory: true,
    practical: false,
    theoryMax: 100,
    practicalMax: 0,
    type: "Regular",
    eligible: true,
  }));
}

function createDraft(classes, classSubjects) {
  const classNames = classes.length ? [classes[0]] : [];
  return {
    id: `exam-${Date.now()}`,
    name: "",
    academicYear: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
    session: SESSION_OPTIONS[0],
    classNames,
    subjectsByClass: Object.fromEntries(classNames.map((name) => [name, examSubjects(name, classSubjects)])),
    feesByClass: Object.fromEntries(classNames.map((name) => [name, 0])),
    startDate: "",
    endDate: "",
    timeSlots: ["09:00-12:00", "13:00-16:00"],
    centre: "",
    instructions: "",
    institutionName: "Riverdale Academy",
    institutionLogo: "",
    authorizedSignatory: "Principal",
    sealLabel: "Institution Seal",
    status: "Draft",
    timetables: {},
    timetableStatus: "Not generated",
  };
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value || 0);
}

function getAcademicYearCode(academicYear) {
  const match = String(academicYear || "").match(/\b(\d{4})\b/);
  if (!match) throw new Error("Academic year must include a four-digit year.");
  return match[1];
}

function isValidHallTicketNumber(value, academicYearCode) {
  return new RegExp(`^${academicYearCode}-\\d{4}$`).test(String(value || ""));
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function makeTimetable(exam, className, holidays) {
  const tasks = (exam.subjectsByClass[className] || [])
    .filter((subject) => subject.eligible)
    .flatMap((subject) => [
      ...(subject.theory ? [{ subject, type: "Theory" }] : []),
      ...(subject.practical ? [{ subject, type: "Practical" }] : []),
    ]);
  if (!tasks.length || !exam.startDate || !exam.endDate || !exam.timeSlots.length) {
    throw new Error("Add eligible subjects, an examination date range, and at least one time slot.");
  }
  const excludedDates = new Set(holidays.filter((holiday) => !holiday.allowExam).map((holiday) => holiday.date));
  const scheduled = [];
  let date = new Date(`${exam.startDate}T00:00:00`);
  const lastDate = new Date(`${exam.endDate}T00:00:00`);
  let slotIndex = 0;
  for (const task of tasks) {
    while (date <= lastDate && (excludedDates.has(dateKey(date)) || date.getDay() === 0)) {
      date.setDate(date.getDate() + 1);
      slotIndex = 0;
    }
    if (date > lastDate) throw new Error("The date range does not have enough non-holiday examination slots.");
    const [startTime, endTime] = exam.timeSlots[slotIndex].split("-");
    scheduled.push({
      subjectId: task.subject.id,
      subject: task.subject.name,
      code: task.subject.code,
      type: task.type,
      examType: task.subject.type,
      date: dateKey(date),
      startTime,
      endTime,
      centre: exam.centre,
    });
    slotIndex += 1;
    if (slotIndex >= exam.timeSlots.length) {
      slotIndex = 0;
      date.setDate(date.getDate() + 1);
    }
  }
  return scheduled;
}

function ExaminationFormEditor({ initialExam, isNew, classes, classSubjects, onClose, onSave }) {
  const [exam, setExam] = useState(() => initialExam || createDraft(classes, classSubjects));
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(false);

  function update(patch) {
    setExam((current) => ({ ...current, ...patch }));
  }

  function toggleClass(className) {
    setExam((current) => {
      const selected = current.classNames.includes(className);
      const classNames = selected ? current.classNames.filter((name) => name !== className) : [...current.classNames, className];
      return {
        ...current,
        classNames,
        subjectsByClass: {
          ...current.subjectsByClass,
          ...(selected ? {} : { [className]: examSubjects(className, classSubjects) }),
        },
        feesByClass: { ...current.feesByClass, ...(selected ? {} : { [className]: 0 }) },
      };
    });
  }

  function updateSubject(className, subjectId, patch) {
    update({
      subjectsByClass: {
        ...exam.subjectsByClass,
        [className]: exam.subjectsByClass[className].map((subject) => subject.id === subjectId ? { ...subject, ...patch } : subject),
      },
    });
  }

  function addSubject(className) {
    const next = {
      id: `${className}-${Date.now()}`,
      name: "",
      code: "",
      theory: true,
      practical: false,
      theoryMax: 100,
      practicalMax: 0,
      type: "Regular",
      eligible: true,
    };
    update({ subjectsByClass: { ...exam.subjectsByClass, [className]: [...exam.subjectsByClass[className], next] } });
  }

  function removeSubject(className, subjectId) {
    update({
      subjectsByClass: {
        ...exam.subjectsByClass,
        [className]: exam.subjectsByClass[className].filter((subject) => subject.id !== subjectId),
      },
    });
  }

  function selectLogo(file) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 1024 * 1024) {
      setError("Choose an institution logo smaller than 1 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => update({ institutionLogo: String(reader.result || "") });
    reader.onerror = () => setError("The institution logo could not be read.");
    reader.readAsDataURL(file);
  }

  function save(status) {
    if (!exam.name.trim() || !exam.academicYear.trim() || !exam.classNames.length) {
      setError("Enter an exam name and academic year, then select at least one class.");
      return;
    }
    if (!/^\d{4}(?:-\d{4})?$/.test(exam.academicYear.trim())) {
      setError("Enter a valid academic year beginning with four digits, for example 2027-2028.");
      return;
    }
    for (const className of exam.classNames) {
      const subjects = exam.subjectsByClass[className] || [];
      if (!subjects.length || subjects.some((subject) => !subject.name.trim() || !subject.code.trim() || (!subject.theory && !subject.practical))) {
        setError(`Complete subject names, codes, and examination types for ${className}.`);
        return;
      }
      if (subjects.some((subject) => (subject.theory && Number(subject.theoryMax) < 1) || (subject.practical && Number(subject.practicalMax) < 1))) {
        setError(`Enter maximum marks for each configured examination type in ${className}.`);
        return;
      }
    }
    if (status === "Published" && (!exam.startDate || !exam.endDate || exam.startDate > exam.endDate
      || exam.classNames.some((className) => Number(exam.feesByClass[className]) <= 0)
      || exam.classNames.some((className) => !(exam.subjectsByClass[className] || []).some((subject) => subject.eligible)))) {
      setError("Publishing requires a valid date range, a positive fee, and eligible subjects for every class.");
      return;
    }
    if (exam.timeSlots.some((slot) => !/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(slot)
      || slot.slice(0, 5) >= slot.slice(6))) {
      setError("Enter valid time slots with an end time later than the start time.");
      return;
    }
    onSave({ ...exam, name: exam.name.trim(), status });
  }

  return (
    <div className="exam-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="exam-editor" role="dialog" aria-modal="true" aria-labelledby="exam-editor-title">
        <div className="exam-editor-heading">
          <div><span className="eyebrow">EXAMINATION FORM</span><h2 id="exam-editor-title">{isNew ? "Create examination" : "Edit examination"}</h2></div>
          <button type="button" className="exam-close" onClick={onClose}>Close</button>
        </div>
        <div className="exam-editor-body">
          <div className="exam-fields-grid">
            <label>Examination name<input value={exam.name} onChange={(event) => update({ name: event.target.value })} placeholder="e.g. Annual Examination" /></label>
            <label>Academic year<input value={exam.academicYear} onChange={(event) => update({ academicYear: event.target.value })} placeholder="2026-2027" /></label>
            <label>Session<select value={exam.session} onChange={(event) => update({ session: event.target.value })}>{SESSION_OPTIONS.map((session) => <option key={session}>{session}</option>)}</select></label>
            <label>Examination centre<input value={exam.centre} onChange={(event) => update({ centre: event.target.value })} placeholder="Main campus" /></label>
            <label>Institution name<input value={exam.institutionName || ""} onChange={(event) => update({ institutionName: event.target.value })} /></label>
            <label>Authorized signatory<input value={exam.authorizedSignatory || ""} onChange={(event) => update({ authorizedSignatory: event.target.value })} /></label>
            <label>Hall-ticket logo<input type="file" accept="image/*" onChange={(event) => selectLogo(event.target.files?.[0])} />{exam.institutionLogo && <img className="exam-logo-preview" src={exam.institutionLogo} alt="Institution logo preview" />}</label>
            <label>Seal label<input value={exam.sealLabel || ""} onChange={(event) => update({ sealLabel: event.target.value })} /></label>
            <label>Start date<input type="date" value={exam.startDate} onChange={(event) => update({ startDate: event.target.value })} /></label>
            <label>End date<input type="date" value={exam.endDate} onChange={(event) => update({ endDate: event.target.value })} /></label>
            <label className="exam-wide-field">Time slots (comma-separated, 24-hour HH:MM-HH:MM)<input value={exam.timeSlots.join(", ")} onChange={(event) => update({ timeSlots: event.target.value.split(",").map((slot) => slot.trim()).filter(Boolean) })} placeholder="09:00-12:00, 13:00-16:00" /></label>
            <label className="exam-wide-field">Instructions<textarea value={exam.instructions} onChange={(event) => update({ instructions: event.target.value })} rows={3} maxLength={3000} /></label>
          </div>
          <section className="exam-editor-section">
            <h3>Classes and examination fees</h3>
            <div className="exam-class-options">{classes.map((className) => <label key={className}><input type="checkbox" checked={exam.classNames.includes(className)} onChange={() => toggleClass(className)} />{className}</label>)}</div>
            {exam.classNames.map((className) => <label className="exam-fee-field" key={className}>{className} fee (₹)
              <input type="number" min="0" step="1" value={exam.feesByClass[className] || 0} onChange={(event) => update({ feesByClass: { ...exam.feesByClass, [className]: Number(event.target.value) } })} />
            </label>)}
          </section>
          {exam.classNames.map((className) => <section className="exam-editor-section" key={className}>
            <div className="exam-subject-section-heading"><h3>{className} subjects</h3><button type="button" className="secondary-button" onClick={() => addSubject(className)}><Plus size={14} />Add subject</button></div>
            <div className="exam-subject-editor-list">
              {(exam.subjectsByClass[className] || []).map((subject) => <div className="exam-subject-editor" key={subject.id}>
                <label>Subject<input value={subject.name} onChange={(event) => updateSubject(className, subject.id, { name: event.target.value })} /></label>
                <label>Code<input value={subject.code} onChange={(event) => updateSubject(className, subject.id, { code: event.target.value })} /></label>
                <label>Type<select value={subject.type} onChange={(event) => updateSubject(className, subject.id, { type: event.target.value })}><option>Regular</option><option>Backlog</option></select></label>
                <label className="exam-check-field"><input type="checkbox" checked={subject.eligible} onChange={(event) => updateSubject(className, subject.id, { eligible: event.target.checked })} />Eligible</label>
                <label className="exam-check-field"><input type="checkbox" checked={subject.theory} onChange={(event) => updateSubject(className, subject.id, { theory: event.target.checked, theoryMax: event.target.checked ? Math.max(1, Number(subject.theoryMax) || 100) : 0 })} />Theory</label>
                {subject.theory && <label>Theory max<input type="number" min="1" value={subject.theoryMax} onChange={(event) => updateSubject(className, subject.id, { theoryMax: Number(event.target.value) })} /></label>}
                <label className="exam-check-field"><input type="checkbox" checked={subject.practical} onChange={(event) => updateSubject(className, subject.id, { practical: event.target.checked, practicalMax: event.target.checked ? Math.max(1, Number(subject.practicalMax) || 30) : 0 })} />Practical</label>
                {subject.practical && <label>Practical max<input type="number" min="1" value={subject.practicalMax} onChange={(event) => updateSubject(className, subject.id, { practicalMax: Number(event.target.value) })} /></label>}
                <button type="button" className="exam-remove-subject" aria-label={`Remove ${subject.name || "subject"}`} onClick={() => removeSubject(className, subject.id)}><Trash2 size={14} /></button>
              </div>)}
            </div>
          </section>)}
          <section className="exam-editor-section">
            <button type="button" className="secondary-button" onClick={() => setPreview((current) => !current)}>{preview ? "Hide form preview" : "Preview examination form"}</button>
            {preview && <div className="exam-form-preview"><strong>{exam.name || "Examination name"} · {exam.academicYear} · {exam.session}</strong>{exam.classNames.map((className) => <div key={className}><b>{className} · Fee {formatCurrency(exam.feesByClass[className])}</b><span>{(exam.subjectsByClass[className] || []).filter((subject) => subject.eligible).map((subject) => `${subject.name || "Subject"} (${subject.code || "Code"})`).join(" · ") || "No eligible subjects selected"}</span></div>)}</div>}
          </section>
          {error && <p className="exam-error" role="alert">{error}</p>}
        </div>
        <div className="exam-editor-actions"><button className="secondary-button" onClick={() => save("Draft")}>Save draft</button><button className="primary-button" onClick={() => save("Published")}><Check size={15} />Publish to selected classes</button></div>
      </section>
    </div>
  );
}

function StudentExamForm({ exam, student, submission, onSubmit }) {
  const [dateOfBirth, setDateOfBirth] = useState(submission?.dateOfBirth || "");
  const [contact, setContact] = useState(submission?.contact || student.contact || "");
  const [admissionNumber, setAdmissionNumber] = useState(submission?.admissionNumber || student.admissionNumber || student.id);
  const [previousExamination, setPreviousExamination] = useState(submission?.previousExamination || "");
  const [photo, setPhoto] = useState(submission?.photo || "");
  const [selectedSubjects, setSelectedSubjects] = useState(submission?.selectedSubjects || []);
  const [declaration, setDeclaration] = useState(false);
  const [error, setError] = useState("");
  const subjects = exam.subjectsByClass[student.className] || [];
  const eligibleSubjects = subjects.filter((subject) => subject.eligible);
  const locked = Boolean(submission?.submittedAt);
  const regular = eligibleSubjects.filter((subject) => subject.type === "Regular");
  const backlog = eligibleSubjects.filter((subject) => subject.type === "Backlog");

  function toggleSubject(id) {
    setSelectedSubjects((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function selectPhoto(file) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 1024 * 1024) {
      setError("Choose an image smaller than 1 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPhoto(String(reader.result || ""));
    reader.onerror = () => setError("The photograph could not be read.");
    reader.readAsDataURL(file);
  }

  function submit(event) {
    event.preventDefault();
    if (!dateOfBirth || !contact.trim() || !admissionNumber.trim() || !photo || !declaration) {
      setError("Complete the required details, upload a photograph, and confirm the declaration.");
      return;
    }
    if (!selectedSubjects.length) {
      setError("Select at least one eligible examination subject.");
      return;
    }
    onSubmit({
      examId: exam.id,
      studentId: student.id,
      studentName: student.name,
      className: student.className,
      dateOfBirth,
      contact: contact.trim(),
      admissionNumber: admissionNumber.trim(),
      previousExamination: previousExamination.trim(),
      photo,
      academicYear: exam.academicYear,
      session: exam.session,
      selectedSubjects,
      subjects: eligibleSubjects.filter((subject) => selectedSubjects.includes(subject.id)),
      id: `exam-submission-${Date.now()}-${student.id}`,
      declaration: true,
      submittedAt: new Date().toISOString(),
      status: "Submitted",
      paymentStatus: "Pending",
      hallTicketNumber: null,
      audit: [{ at: new Date().toISOString(), action: "Student submitted the examination form." }],
    });
  }

  return (
    <form className="exam-student-form" onSubmit={submit}>
      {locked ? <div className="exam-locked-banner"><Check size={16} />Submitted forms are locked. Contact the administrator for an authorized correction.</div> : null}
      <h3>Student information</h3>
      <div className="exam-fields-grid">
        <label>Full name<input value={student.name} readOnly /></label>
        <label>Student / registration number<input value={student.id} readOnly /></label>
        <label>Admission number<input value={admissionNumber} readOnly={locked} onChange={(event) => setAdmissionNumber(event.target.value)} required /></label>
        <label>Date of birth<input type="date" value={dateOfBirth} readOnly={locked} onChange={(event) => setDateOfBirth(event.target.value)} required /></label>
        <label>Class<input value={student.className} readOnly /></label>
        <label>Contact details<input value={contact} readOnly={locked} onChange={(event) => setContact(event.target.value)} required /></label>
        <label className="exam-photo-field">Photograph<input type="file" accept="image/*" disabled={locked} required={!locked && !photo} onChange={(event) => selectPhoto(event.target.files?.[0])} />{photo && <img src={photo} alt="Student" />}</label>
      </div>
      <h3>Examination information</h3>
      <p className="exam-form-session">{exam.name} · {exam.academicYear} · {exam.session}</p>
      <SubjectSelection title="Theory and practical subjects" subjects={regular} selectedSubjects={selectedSubjects} onToggle={toggleSubject} disabled={locked} />
      {backlog.length > 0 && <SubjectSelection title="Backlog subjects" subjects={backlog} selectedSubjects={selectedSubjects} onToggle={toggleSubject} disabled={locked} />}
      <label className="exam-previous-details">Previous examination / backlog details<textarea value={previousExamination} readOnly={locked} onChange={(event) => setPreviousExamination(event.target.value)} rows={2} maxLength={1000} placeholder="Optional" /></label>
      <label className="exam-declaration"><input type="checkbox" checked={declaration || locked} disabled={locked} onChange={(event) => setDeclaration(event.target.checked)} />I confirm that the information and subject selections are correct.</label>
      {error && <p className="exam-error" role="alert">{error}</p>}
      {!locked && <button className="primary-button" type="submit">Final submit · lock examination form</button>}
      {locked && <p className="exam-locked-note">Submitted on {new Date(submission.submittedAt).toLocaleString()} · Status: {submission.status}</p>}
    </form>
  );
}

export function StudentExamNotices({ student, onNavigate }) {
  if (!student) return null;
  const exams = readRecords(EXAMS_KEY).filter((exam) => exam.status === "Published" && exam.classNames.includes(student.className));
  const submissions = readRecords(`${EXAMS_KEY}.submissions`);
  const openExams = exams.filter((exam) => !submissions.some((item) => item.examId === exam.id && item.studentId === student.id));
  if (!openExams.length) return null;
  return <section className="exam-student-notices" aria-label="Available examination forms">
    {openExams.map((exam) => <button key={exam.id} onClick={() => onNavigate("Exams")}><span><strong>{exam.name}</strong><small>{exam.academicYear} · {exam.session} · Form due for submission</small></span><span>Open form <ClipboardList size={14} /></span></button>)}
  </section>;
}

function SubmissionCorrectionModal({ submission, subjects, onClose, onSave }) {
  const [dateOfBirth, setDateOfBirth] = useState(submission.dateOfBirth);
  const [contact, setContact] = useState(submission.contact);
  const [admissionNumber, setAdmissionNumber] = useState(submission.admissionNumber);
  const [previousExamination, setPreviousExamination] = useState(submission.previousExamination || "");
  const [selectedSubjects, setSelectedSubjects] = useState(submission.selectedSubjects || []);
  const [error, setError] = useState("");

  function save(event) {
    event.preventDefault();
    if (!dateOfBirth || !contact.trim() || !admissionNumber.trim() || !selectedSubjects.length) {
      setError("Enter the required details and select at least one subject.");
      return;
    }
    const changed = [];
    if (dateOfBirth !== submission.dateOfBirth) changed.push("date of birth");
    if (contact.trim() !== submission.contact) changed.push("contact details");
    if (admissionNumber.trim() !== submission.admissionNumber) changed.push("admission number");
    if (previousExamination.trim() !== (submission.previousExamination || "")) changed.push("previous examination details");
    if (JSON.stringify([...selectedSubjects].sort()) !== JSON.stringify([...(submission.selectedSubjects || [])].sort())) changed.push("subject selection");
    if (!changed.length) {
      setError("No changes were made.");
      return;
    }
    onSave({
      dateOfBirth,
      contact: contact.trim(),
      admissionNumber: admissionNumber.trim(),
      previousExamination: previousExamination.trim(),
      selectedSubjects,
      subjects: subjects.filter((subject) => selectedSubjects.includes(subject.id)),
      status: submission.status || "Submitted",
    }, changed.join(", "));
  }

  return <div className="exam-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="exam-editor exam-correction-editor" onSubmit={save} aria-labelledby="exam-correction-title">
      <div className="exam-editor-heading"><div><span className="eyebrow">ADMIN AUTHORIZATION</span><h2 id="exam-correction-title">Correct submitted form</h2></div><button type="button" className="exam-close" onClick={onClose}>Cancel</button></div>
      <div className="exam-editor-body">
        <p>Saving will preserve the original submission and record this correction in the audit history.</p>
        <div className="exam-fields-grid">
          <label>Date of birth<input type="date" value={dateOfBirth} onChange={(event) => setDateOfBirth(event.target.value)} required /></label>
          <label>Admission number<input value={admissionNumber} onChange={(event) => setAdmissionNumber(event.target.value)} required /></label>
          <label>Contact details<input value={contact} onChange={(event) => setContact(event.target.value)} required /></label>
          <label>Previous examination / backlog details<textarea value={previousExamination} onChange={(event) => setPreviousExamination(event.target.value)} rows={2} /></label>
        </div>
        <SubjectSelection title="Authorized subject selection" subjects={subjects.filter((subject) => subject.eligible)} selectedSubjects={selectedSubjects} onToggle={(id) => setSelectedSubjects((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id])} />
        {error && <p className="exam-error" role="alert">{error}</p>}
      </div>
      <div className="exam-editor-actions"><button type="submit" className="primary-button">Authorize and record correction</button></div>
    </form>
  </div>;
}

function SubjectSelection({ title, subjects, selectedSubjects, onToggle, disabled }) {
  return (
    <section className="exam-subject-selection">
      <h4>{title}</h4>
      {subjects.length ? subjects.map((subject) => <label key={subject.id}>
        <input type="checkbox" checked={selectedSubjects.includes(subject.id)} disabled={disabled || !subject.eligible} onChange={() => onToggle(subject.id)} />
        <span><strong>{subject.name}</strong><small>{subject.code} · {subject.theory ? `Theory ${subject.theoryMax}` : ""}{subject.theory && subject.practical ? " · " : ""}{subject.practical ? `Practical ${subject.practicalMax}` : ""}</small></span>
      </label>) : <p className="exam-empty-inline">No subjects are configured for this section.</p>}
    </section>
  );
}

function HallTicket({ exam, submission }) {
  const timetable = exam.timetables[submission.className] || [];
  const subjects = timetable.filter((entry) => submission.selectedSubjects.includes(entry.subjectId));
  return (
    <article className="exam-hall-ticket">
      <div className="exam-ticket-heading">{exam.institutionLogo && <img className="exam-ticket-logo" src={exam.institutionLogo} alt="" />}<strong>{exam.institutionName || "Riverdale Academy"}</strong><span>EXAMINATION HALL TICKET</span></div>
      {submission.photo && <img src={submission.photo} alt="" />}
      <dl>
        <div><dt>Student</dt><dd>{submission.studentName}</dd></div>
        <div><dt>Hall ticket</dt><dd>{submission.hallTicketNumber}</dd></div>
        <div><dt>Registration</dt><dd>{submission.studentId}</dd></div>
        <div><dt>Academic year</dt><dd>{exam.academicYear}</dd></div>
        <div><dt>Class / session</dt><dd>{submission.className} · {exam.session}</dd></div>
        <div><dt>Centre</dt><dd>{exam.centre || "Main campus"}</dd></div>
      </dl>
      <div className="exam-ticket-subjects">{subjects.map((entry) => <span key={`${entry.subjectId}-${entry.type}-${entry.date}`}>{entry.subject} · {entry.type} · {entry.date} · {entry.startTime}-{entry.endTime}</span>)}</div>
      <p>{exam.instructions || "Bring this hall ticket and a valid student identity card to each examination."}</p>
      <div className="exam-ticket-authorizations"><span>{exam.sealLabel || "Institution Seal"}</span><span>{exam.authorizedSignatory || "Authorized Signatory"}<small>Authorized signature</small></span></div>
    </article>
  );
}

export default function Examinations({ role, students, student, classSubjects = [], auth }) {
  const [exams, setExams] = useState(() => readRecords(EXAMS_KEY));
  const [holidays, setHolidays] = useState(() => readRecords(HOLIDAYS_KEY));
  const [submissions, setSubmissions] = useState(() => {
    try {
      const data = localStorage.getItem(`${EXAMS_KEY}.submissions`);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error("Could not restore examination submissions.", error);
      return [];
    }
  });
  const [hallTicketRegistry, setHallTicketRegistry] = useState(() => readRecords(HALL_TICKET_REGISTRY_KEY));
  const [editingExam, setEditingExam] = useState(null);
  const [correctingSubmission, setCorrectingSubmission] = useState(null);
  const [isNewExam, setIsNewExam] = useState(false);
  const [selectedExamId, setSelectedExamId] = useState(null);
  const [holidayName, setHolidayName] = useState("");
  const [holidayDate, setHolidayDate] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(EXAMS_KEY, JSON.stringify(exams));
      localStorage.setItem(HOLIDAYS_KEY, JSON.stringify(holidays));
      localStorage.setItem(`${EXAMS_KEY}.submissions`, JSON.stringify(submissions));
      localStorage.setItem(HALL_TICKET_REGISTRY_KEY, JSON.stringify(hallTicketRegistry));
    } catch (storageError) {
      console.error("Could not save examination workspace data.", storageError);
      setError("Examination data could not be saved in this browser.");
    }
  }, [exams, holidays, submissions, hallTicketRegistry]);

  const availableClasses = useMemo(() => [...new Set([
    ...students.map((item) => item.className),
    ...classSubjects.map((item) => item.className),
  ])].filter(Boolean).sort(), [students, classSubjects]);
  const studentSubmissions = submissions.filter((item) => item.studentId === student?.id);

  function saveExam(exam) {
    setExams((current) => current.some((item) => item.id === exam.id)
      ? current.map((item) => item.id === exam.id ? exam : item)
      : [exam, ...current]);
    setEditingExam(null);
    setSelectedExamId(exam.id);
    setError("");
    setNotice(`${exam.name} was saved as ${exam.status.toLowerCase()}.`);
  }

  function addHoliday(event) {
    event.preventDefault();
    if (!holidayName.trim() || !holidayDate) return;
    setHolidays((current) => [...current, { id: `holiday-${Date.now()}`, name: holidayName.trim(), date: holidayDate, allowExam: false }]);
    setHolidayName("");
    setHolidayDate("");
    setNotice("Holiday added. Generated timetables will exclude this date.");
  }

  function submitForm(form) {
    if (submissions.some((item) => item.examId === form.examId && item.studentId === form.studentId)) {
      setError("An examination form has already been submitted and is locked.");
      return;
    }
    setSubmissions((current) => [form, ...current]);
    setError("");
    setNotice("Examination form submitted and locked.");
  }

  function updateSubmission(submissionId, patch, action) {
    setSubmissions((current) => current.map((item) => item.id === submissionId ? {
      ...item,
      ...patch,
      audit: [...(item.audit || []), { at: new Date().toISOString(), action }],
    } : item));
  }

  function verifyForm(submission) {
    if (submission.paymentStatus !== "Paid") {
      setError("A hall ticket can only be issued after the examination fee is confirmed as paid.");
      return;
    }
    const exam = exams.find((item) => item.id === submission.examId);
    if (!exam || exam.timetableStatus !== "Approved") {
      setError("Approve the class timetable before issuing hall tickets.");
      return;
    }
    const eligibleStudent = students.find((item) => item.id === submission.studentId && exam.classNames.includes(item.className));
    if (!eligibleStudent) {
      setError("This student is not approved as eligible for the selected examination class.");
      return;
    }
    const eligibleSubjectIds = new Set(
      (exam.subjectsByClass[submission.className] || [])
        .filter((subject) => subject.eligible)
        .map((subject) => subject.id)
    );
    if (!submission.selectedSubjects?.length || submission.selectedSubjects.every((subjectId) => !eligibleSubjectIds.has(subjectId))) {
      setError("Approve at least one eligible subject before issuing a Hall Ticket.");
      return;
    }

    let hallTicketNumber = submission.hallTicketNumber;
    let academicYearCode;
    try {
      academicYearCode = getAcademicYearCode(exam.academicYear);
    } catch (yearError) {
      setError(yearError.message);
      return;
    }

    if (hallTicketNumber) {
      if (!isValidHallTicketNumber(hallTicketNumber, academicYearCode)) {
        setError("The existing Hall Ticket Number is invalid for this academic year.");
        return;
      }
    } else {
      const existingSessionRecord = submissions.find((item) =>
        item.id !== submission.id
        && item.studentId === submission.studentId
        && item.hallTicketNumber
        && item.academicYear === submission.academicYear
        && item.session === submission.session
      );

      if (existingSessionRecord) {
        hallTicketNumber = existingSessionRecord.hallTicketNumber;
      } else {
        const usedNumbers = new Set([
          ...hallTicketRegistry
            .filter((item) => item.academicYearCode === academicYearCode)
            .map((item) => item.hallTicketNumber),
          ...submissions
            .filter((item) => item.hallTicketNumber)
            .map((item) => item.hallTicketNumber),
        ]);

        let sequence = 1;
        while (usedNumbers.has(`${academicYearCode}-${String(sequence).padStart(4, "0")}`)) {
          sequence += 1;
        }
        if (sequence > 9999) {
          setError(`The Hall Ticket serial sequence for ${academicYearCode} is exhausted.`);
          return;
        }
        hallTicketNumber = `${academicYearCode}-${String(sequence).padStart(4, "0")}`;
      }
    }

    setHallTicketRegistry((current) => {
      if (current.some((item) =>
        item.hallTicketNumber === hallTicketNumber
        || (item.academicYearCode === academicYearCode && item.studentId === submission.studentId && item.session === submission.session)
      )) return current;
      return [...current, {
        hallTicketNumber,
        academicYearCode,
        academicYear: exam.academicYear,
        session: submission.session,
        studentId: submission.studentId,
        studentName: submission.studentName,
        examId: exam.id,
        generatedAt: new Date().toISOString(),
        fixed: true,
      }];
    });

    updateSubmission(
      submission.id,
      { status: "Approved", hallTicketNumber },
      `Administrator approved the form and assigned fixed hall ticket ${hallTicketNumber}.`
    );
    setError("");
    setNotice(`Hall ticket ${hallTicketNumber} was generated.`);
  }

  function generateTimetable(exam) {
    try {
      const timetables = Object.fromEntries(exam.classNames.map((className) => [className, makeTimetable(exam, className, holidays)]));
      setExams((current) => current.map((item) => item.id === exam.id ? { ...item, timetables, timetableStatus: "Generated" } : item));
      setNotice("Class-wise timetable generated. Review it before publishing.");
      setError("");
    } catch (generationError) {
      setError(generationError.message);
    }
  }

  function approveTimetable(exam) {
    if (!Object.keys(exam.timetables || {}).length) {
      setError("Generate the timetable before approving it.");
      return;
    }
    setExams((current) => current.map((item) => item.id === exam.id ? { ...item, timetableStatus: "Approved" } : item));
    setNotice("The timetable is approved and will be used on hall tickets.");
  }

  if (role === "student") {
    if (!student) return <div className="students-page"><section className="panel teacher-empty-panel">Sign in with a linked student profile to view examinations.</section></div>;
    const published = exams.filter((exam) => exam.status === "Published" && exam.classNames.includes(student.className));
    return (
      <div className="students-page">
        <div className="page-heading"><div><span className="eyebrow">STUDENT APP · EXAMINATIONS</span><h1>Examinations</h1><p>Complete published examination forms and review approved hall tickets.</p></div></div>
        {error && <p className="exam-error" role="alert">{error}</p>}
        {notice && <p className="exam-notice" role="status">{notice}</p>}
        {published.map((exam) => {
          const submission = studentSubmissions.find((item) => item.examId === exam.id);
          return <section className="panel exam-student-card" key={exam.id}>
            <div className="panel-heading"><div><h2>{exam.name}</h2><p>{exam.academicYear} · {exam.session} · {student.className}</p></div><span className={`exam-badge exam-badge-${submission?.status?.toLowerCase() || "open"}`}>{submission?.status || "Open"}</span></div>
            {submission?.hallTicketNumber
              ? <><HallTicket exam={exam} submission={submission} /><button className="primary-button no-print" onClick={() => window.print()}><Printer size={15} />Print hall ticket</button></>
              : submission
                ? <div className="exam-submitted-summary"><p>Your form is locked and awaiting administrator review.</p><p>Exam fee: {formatCurrency(exam.feesByClass[student.className])} · Payment: {submission.paymentStatus}</p><p className="exam-payment-unavailable">Online payment will be available when a payment gateway is configured for this workspace.</p></div>
                : <StudentExamForm exam={exam} student={student} onSubmit={submitForm} />}
          </section>;
        })}
        {!published.length && <section className="panel teacher-empty-panel">There are no published examination forms for {student.className}.</section>}
      </div>
    );
  }

  const selectedExam = exams.find((item) => item.id === selectedExamId);
  if (selectedExam) {
    const examSubmissions = submissions.filter((item) => item.examId === selectedExam.id);
    const eligibleStudents = students.filter((item) => selectedExam.classNames.includes(item.className));
    return (
      <div className="students-page">
        <div className="page-heading">
          <div><span className="eyebrow">ADMIN · EXAMINATIONS</span><h1>{selectedExam.name}</h1><p>{selectedExam.academicYear} · {selectedExam.session} · {selectedExam.status}</p></div>
          <div className="exam-heading-actions"><button className="secondary-button" onClick={() => setSelectedExamId(null)}><ArrowLeft size={14} />All examinations</button><button className="secondary-button" onClick={() => { setIsNewExam(false); setEditingExam(selectedExam); }}>Edit form</button></div>
        </div>
        <section className="exam-dashboard-metrics">
          <article><span>Eligible students</span><strong>{eligibleStudents.length}</strong></article>
          <article><span>Submitted</span><strong>{examSubmissions.length}</strong></article>
          <article><span>Pending forms</span><strong>{Math.max(0, eligibleStudents.length - examSubmissions.length)}</strong></article>
          <article><span>Fees pending</span><strong>{examSubmissions.filter((item) => item.paymentStatus !== "Paid").length}</strong></article>
        </section>
        <section className="panel exam-review-panel">
          <div className="panel-heading"><div><h2>Class-wise submissions</h2><p>Submitted forms are locked and retained with their original details.</p></div></div>
          <div className="table-scroll"><table><thead><tr><th>Student</th><th>Class</th><th>Admission no.</th><th>Form</th><th>Fee</th><th>Hall ticket</th><th>Action</th></tr></thead>
            <tbody>
              {eligibleStudents.map((item) => {
                const submission = examSubmissions.find((record) => record.studentId === item.id);
                return <tr key={item.id}><td>{item.name}<small className="exam-table-subtext">{item.id}</small></td><td>{item.className}</td><td>{submission?.admissionNumber || "—"}</td><td>{submission?.status || "Pending"}</td><td>{submission?.paymentStatus || "Pending"}</td><td>{submission?.hallTicketNumber || "—"}</td><td>{submission && <button className="secondary-button" disabled={submission.status === "Approved" || submission.paymentStatus !== "Paid" || selectedExam.timetableStatus !== "Approved"} onClick={() => verifyForm(submission)}>Verify &amp; issue ticket</button>}</td></tr>;
              })}
              {!eligibleStudents.length && <tr><td className="empty-row" colSpan="7">No students are enrolled in the selected classes.</td></tr>}
            </tbody>
          </table></div>
          {examSubmissions.map((submission) => <details className="exam-audit-details" key={submission.id}><summary>{submission.studentName} · submitted form and audit history</summary><button className="secondary-button" onClick={() => setCorrectingSubmission(submission)}>Authorize form correction</button><dl className="student-record-grid"><div><dt>Date of birth</dt><dd>{submission.dateOfBirth}</dd></div><div><dt>Contact</dt><dd>{submission.contact}</dd></div><div><dt>Academic year / session</dt><dd>{submission.academicYear} · {submission.session}</dd></div><div><dt>Selected subjects</dt><dd>{submission.subjects.map((subject) => subject.name).join(", ")}</dd></div><div><dt>Previous examination</dt><dd>{submission.previousExamination || "—"}</dd></div></dl>{submission.photo && <img className="exam-submitted-photo" src={submission.photo} alt={`${submission.studentName} submitted photograph`} />}<ul>{submission.audit.map((entry, index) => <li key={`${entry.at}-${index}`}>{new Date(entry.at).toLocaleString()} · {entry.action}</li>)}</ul></details>)}
          {correctingSubmission && <SubmissionCorrectionModal submission={correctingSubmission} subjects={selectedExam.subjectsByClass[correctingSubmission.className] || []} onClose={() => setCorrectingSubmission(null)} onSave={(patch, changes) => { updateSubmission(correctingSubmission.id, patch, `Administrator authorized correction: ${changes}.`); setCorrectingSubmission(null); setNotice("Authorized form correction saved and added to the audit history."); }} />}
        </section>
        <section className="panel exam-review-panel">
          <div className="panel-heading"><div><h2>Permanent Hall Ticket registry</h2><p>{getAcademicYearCode(selectedExam.academicYear)} serial numbers remain fixed for approved examination records.</p></div></div>
          <div className="table-scroll"><table><thead><tr><th>Hall Ticket</th><th>Student</th><th>Academic year</th><th>Session</th><th>Generated</th></tr></thead><tbody>
            {hallTicketRegistry.filter((item) => item.academicYearCode === getAcademicYearCode(selectedExam.academicYear)).map((item) => <tr key={item.hallTicketNumber}><td>{item.hallTicketNumber}</td><td>{item.studentName}</td><td>{item.academicYear}</td><td>{item.session}</td><td>{new Date(item.generatedAt).toLocaleString()}</td></tr>)}
            {!hallTicketRegistry.some((item) => item.academicYearCode === getAcademicYearCode(selectedExam.academicYear)) && <tr><td className="empty-row" colSpan="5">No Hall Ticket Numbers have been permanently recorded for this academic year.</td></tr>}
          </tbody></table></div>
        </section>
        <section className="panel exam-review-panel">
          <div className="panel-heading"><div><h2>Class-wise timetable</h2><p>Generate schedules around the configured dates and holidays, then approve them for hall tickets.</p></div><span className="exam-badge">{selectedExam.timetableStatus}</span></div>
          <div className="exam-schedule-controls"><span>{selectedExam.startDate || "Start date not set"} – {selectedExam.endDate || "End date not set"} · {selectedExam.centre || "Centre not set"}</span><button className="secondary-button" onClick={() => generateTimetable(selectedExam)}>Generate timetable</button>{selectedExam.timetableStatus === "Generated" && <button className="primary-button" onClick={() => approveTimetable(selectedExam)}>Approve timetable</button>}</div>
          {selectedExam.classNames.map((className) => <div className="exam-class-timetable" key={className}><h3>{className}</h3><div className="table-scroll"><table><thead><tr><th>Subject</th><th>Type</th><th>Exam kind</th><th>Date</th><th>Time</th><th>Centre</th></tr></thead><tbody>{(selectedExam.timetables[className] || []).map((item) => <tr key={`${item.subjectId}-${item.type}`}><td>{item.subject} · {item.code}</td><td>{item.type}</td><td>{item.examType}</td><td>{item.date}</td><td>{item.startTime}–{item.endTime}</td><td>{item.centre}</td></tr>)}{!(selectedExam.timetables[className] || []).length && <tr><td className="empty-row" colSpan="6">Generate a timetable to preview this class schedule.</td></tr>}</tbody></table></div></div>)}
        </section>
        <section className="panel exam-review-panel">
          <div className="panel-heading"><div><h2>Holiday management</h2><p>Timetable generation excludes these dates unless an examination exception is authorized.</p></div></div>
          <form className="exam-holiday-form" onSubmit={addHoliday}><label>Holiday name<input value={holidayName} onChange={(event) => setHolidayName(event.target.value)} required /></label><label>Date<input type="date" value={holidayDate} onChange={(event) => setHolidayDate(event.target.value)} required /></label><button className="secondary-button" type="submit"><Plus size={14} />Add holiday</button></form>
          <div className="exam-holiday-list">{holidays.map((holiday) => <div key={holiday.id}><strong>{holiday.name}</strong><span>{holiday.date}</span><label><input type="checkbox" checked={holiday.allowExam} onChange={(event) => setHolidays((current) => current.map((item) => item.id === holiday.id ? { ...item, allowExam: event.target.checked } : item))} />Allow exam exception</label><button className="exam-remove-subject" aria-label={`Remove ${holiday.name}`} onClick={() => setHolidays((current) => current.filter((item) => item.id !== holiday.id))}><Trash2 size={14} /></button></div>)}</div>
        </section>
        {error && <p className="exam-error" role="alert">{error}</p>}
        {notice && <p className="exam-notice" role="status">{notice}</p>}
        {editingExam && <ExaminationFormEditor initialExam={editingExam} isNew={isNewExam} classes={availableClasses} classSubjects={classSubjects} onClose={() => setEditingExam(null)} onSave={saveExam} />}
      </div>
    );
  }

  return (
    <div className="students-page">
      <div className="page-heading"><div><span className="eyebrow">ADMIN · ASSESSMENTS</span><h1>Examination Management</h1><p>Create class-wise examination forms, manage fees, verify submissions, and publish timetables.</p></div><button className="primary-button" onClick={() => { setIsNewExam(true); setEditingExam(createDraft(availableClasses, classSubjects)); }}><Plus size={16} />Create examination</button></div>
      <section className="exam-dashboard-metrics">
        <article><span>Examination forms</span><strong>{exams.length}</strong></article>
        <article><span>Eligible students</span><strong>{exams.reduce((sum, exam) => sum + students.filter((item) => exam.classNames.includes(item.className)).length, 0)}</strong></article>
        <article><span>Forms submitted</span><strong>{submissions.length}</strong></article>
        <article><span>Hall tickets</span><strong>{submissions.filter((item) => item.hallTicketNumber).length}</strong></article>
      </section>
      {error && <p className="exam-error" role="alert">{error}</p>}
      {notice && <p className="exam-notice" role="status">{notice}</p>}
      <section className="exam-exam-list">
        {exams.map((exam) => <article className="panel exam-list-card" key={exam.id}>
          <div><span className={`exam-badge exam-badge-${exam.status.toLowerCase()}`}>{exam.status}</span><h2>{exam.name || "Untitled examination"}</h2><p>{exam.academicYear} · {exam.session} · {exam.classNames.join(", ") || "No classes"}</p><small>{Object.values(exam.feesByClass).map(formatCurrency).join(" · ") || "No class fees set"}</small></div>
          <div className="exam-card-actions"><button className="secondary-button" onClick={() => setSelectedExamId(exam.id)}>Manage</button><button className="secondary-button" onClick={() => { setIsNewExam(false); setEditingExam(exam); }}>Edit</button><button className="exam-remove-subject" aria-label={`Delete ${exam.name}`} disabled={exam.status !== "Draft" || submissions.some((item) => item.examId === exam.id)} onClick={() => setExams((current) => current.filter((item) => item.id !== exam.id))}><Trash2 size={14} /></button></div>
        </article>)}
        {!exams.length && <section className="panel teacher-empty-panel"><ClipboardList size={22} />Create an examination form to configure class-wise subjects, fees, and schedules.</section>}
      </section>
      <section className="panel exam-review-panel">
        <div className="panel-heading"><div><h2>Payment configuration</h2><p>Online payment is only enabled after a supported gateway is configured and can securely verify transactions.</p></div></div>
        <p className="exam-payment-unavailable">No gateway credentials are present in this workspace. Razorpay, Stripe, and PayU checkout remain unavailable; payment status cannot be marked paid from the browser.</p>
      </section>
      {editingExam && <ExaminationFormEditor initialExam={editingExam} isNew={isNewExam} classes={availableClasses} classSubjects={classSubjects} onClose={() => setEditingExam(null)} onSave={saveExam} />}
    </div>
  );
}
