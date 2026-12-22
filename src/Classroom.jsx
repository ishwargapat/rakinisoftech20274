import { lazy, Suspense, useState } from "react";
import {
  ArrowRight,
  BellRing,
  BookOpen,
  CalendarDays,
  Check,
  ClipboardList,
  Copy,
  Link2,
  Mic,
  MicOff,
  MonitorUp,
  Play,
  Radio,
  UsersRound,
  Video,
  VideoOff,
} from "lucide-react";
import InteractiveWhiteboard from "./InteractiveWhiteboard.jsx";
import ClassroomAuth from "./ClassroomAuth.jsx";
import { getNotebookForSubject, getStudentNotebookSessionId } from "./notebookData.js";

const LiveKitClassroom = lazy(() => import("./LiveKitClassroom.jsx"));

const classOptions = [
  { classId: "grade10-a", className: "Grade 10 · A", subject: "Mathematics" },
  { classId: "grade9-b", className: "Grade 9 · B", subject: "Biology" },
  { classId: "grade8-c", className: "Grade 8 · C", subject: "English Literature" },
];

export function TeacherClassroomPage({ meeting, onCreate, onStart, onReview, onCopyLink, auth }) {
  const [selectedClass, setSelectedClass] = useState(classOptions[0].className);
  const [scheduledAt, setScheduledAt] = useState("");
  const selected = classOptions.find((item) => item.className === selectedClass) ?? classOptions[0];
  const canManage = !auth.liveKitReady || (auth.user && auth.role === "teacher" && !auth.loading);

  function scheduleClass(event) {
    event.preventDefault();
    if (!scheduledAt) return;
    onCreate({ ...selected, scheduledAt, startNow: false });
    setScheduledAt("");
  }

  return (
    <div className="classroom-page">
      <div className="page-heading">
        <div><span className="eyebrow">RAKINI TEACHER APP · LIVE LEARNING</span><h1>Smart Classroom</h1><p>Create a virtual class and open your teaching board in one step.</p></div>
        <span className="classroom-demo-tag"><Radio size={13} /> {auth.liveKitReady ? "LIVEKIT ENABLED" : "CLASSROOM PREVIEW"}</span>
      </div>
      {auth.liveKitReady && <ClassroomAuth auth={auth} expectedRole="teacher" />}
      <div className="classroom-layout">
        <section className="panel classroom-create-panel">
          <div className="classroom-section-title"><span className="classroom-icon classroom-icon-purple"><Video size={18} /></span><div><h2>Start or schedule a class</h2><p>Your board opens automatically when you start.</p></div></div>
          <label className="classroom-label" htmlFor="meeting-class">Class</label>
          <select id="meeting-class" className="classroom-select" value={selectedClass} onChange={(event) => setSelectedClass(event.target.value)}>
            {classOptions.map((item) => <option key={item.className} value={item.className}>{item.className} · {item.subject}</option>)}
          </select>
          <div className="classroom-choice-details"><ClipboardList size={15} /><span><strong>{selected.subject}</strong><small>Students in {selected.className}</small></span><span className="classroom-enrolment">28 learners</span></div>
          <button className="primary-button classroom-start-button" disabled={!canManage} onClick={() => onCreate({ ...selected, scheduledAt: null, startNow: true })}><Play size={15} fill="currentColor" />Start class now</button>
          <div className="classroom-separator"><span />or schedule for later<span /></div>
          <form className="schedule-form" onSubmit={scheduleClass}>
            <label className="classroom-label" htmlFor="meeting-time">Date and time</label>
            <div className="schedule-form-row"><input id="meeting-time" type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} required /><button className="secondary-button" type="submit" disabled={!canManage}><CalendarDays size={15} />Schedule</button></div>
          </form>
          <p className="classroom-footnote">{auth.liveKitReady ? "Live classes use authenticated LiveKit rooms; enrolled students can find the link in their Student App." : "Creating a class generates a demo join link. Configure LiveKit and Supabase to enable real-time audio/video."}</p>
        </section>
        <section className="panel classroom-meeting-panel">
          <div className="panel-heading"><div><h2>Classroom link</h2><p>Share with the selected class</p></div><span className={`meeting-status${meeting?.status === "live" ? " meeting-status-live" : ""}`}><i />{meeting?.status === "live" ? "LIVE NOW" : meeting?.status === "scheduled" ? "SCHEDULED" : "READY"}</span></div>
          {meeting ? (
            <div className="meeting-summary">
              <span className="meeting-subject-icon"><Video size={19} /></span>
              <strong>{meeting.subject}</strong><span>{meeting.className} · {meeting.status === "scheduled" ? new Date(meeting.scheduledAt).toLocaleString() : meeting.status === "live" ? "Class in progress" : "Class ended"}</span>
              <div className="meeting-link-box"><Link2 size={14} /><code>{meeting.link}</code><button className="icon-button" aria-label="Copy student join link" onClick={() => onCopyLink(meeting.link)}><Copy size={15} /></button></div>
              {meeting.status === "scheduled" && <button className="primary-button" onClick={onStart} disabled={!canManage}><Play size={14} />Start scheduled class</button>}
              {meeting.status === "live" && <button className="primary-button" onClick={onStart}><Radio size={14} />Return to live class</button>}
              {meeting.status === "ended" && <><span className="meeting-ended-note">This class has ended. Its board remains saved in this browser.</span><button className="secondary-button" onClick={onReview}><ClipboardList size={14} />Review saved notes</button></>}
            </div>
          ) : (
            <div className="classroom-empty"><span className="empty-classroom-icon"><UsersRound size={20} /></span><strong>No class link yet</strong><p>{auth.liveKitReady ? "Start or schedule a class to create an authenticated student join link." : "Start a class or schedule one to create a demo student join link."}</p></div>
          )}
          <div className="classroom-notification-note"><BellRing size={15} /><span>Students see the meeting in their Student App after you create it.</span></div>
        </section>
      </div>
      <div className="classroom-safety-note"><span><Check size={14} /></span><p><strong>Teacher-led access</strong> · Only the teacher workspace can create and manage class sessions. Student access is view-only until a teacher starts the class.</p></div>
    </div>
  );
}

export function StudentClassroomPage({ meeting, sharedNotes, onJoin, onCopyLink, auth }) {
  const hasPublishedNotes = sharedNotes && (!meeting || sharedNotes.meetingId === meeting.id);
  const canJoin = !auth.liveKitReady || (auth.user && auth.role === "student" && !auth.loading);
  return (
    <div className="classroom-page">
      <div className="page-heading">
        <div><span className="eyebrow">RAKINI STUDENT APP · LEARNING</span><h1>Smart Classroom</h1><p>Join your online class and revisit shared lecture notes.</p></div>
      </div>
      {auth.liveKitReady && <ClassroomAuth auth={auth} expectedRole="student" />}
      {meeting ? (
        <section className={`student-meeting-card${meeting.status === "live" ? " student-meeting-live" : ""}`}>
          <div className="student-meeting-main">
            <span className="student-meeting-icon"><Video size={20} /></span>
            <div><span className="eyebrow">{meeting.status === "live" ? "CLASS IN PROGRESS" : meeting.status === "scheduled" ? "UPCOMING ONLINE CLASS" : "CLASS ENDED"}</span><h2>{meeting.subject}</h2><p>{meeting.className} · {meeting.status === "scheduled" ? new Date(meeting.scheduledAt).toLocaleString() : meeting.status === "live" ? "Your teacher is online now" : "Lecture notes remain available below"}</p></div>
            {meeting.status === "live" && <span className="live-indicator"><i />LIVE</span>}
          </div>
          <div className="student-meeting-actions">
            {meeting.status === "live" ? <button className="primary-button" onClick={onJoin} disabled={!canJoin}><Play size={15} fill="currentColor" />Join class</button> : <button className="secondary-button" disabled><CalendarDays size={15} />{meeting.status === "scheduled" ? "Join when class starts" : "Class has ended"}</button>}
            <button className="copy-link-button" onClick={() => onCopyLink(meeting.link)}><Copy size={14} />Copy class link</button>
          </div>
        </section>
      ) : (
        <section className="panel student-empty-class"><span className="empty-classroom-icon"><CalendarDays size={20} /></span><div><h2>No online classes shared yet</h2><p>When your teacher creates a class, the meeting and join link will appear here.</p></div></section>
      )}
      <section className="panel published-notes-panel">
        <div className="panel-heading"><div><h2>Lecture notes</h2><p>Notes your teacher has shared with your class</p></div>{hasPublishedNotes && <span className="notes-new-badge"><i />NEW</span>}</div>
        {hasPublishedNotes ? (
          <div className="published-note-row"><span className="published-note-icon"><ClipboardList size={17} /></span><span><strong>{sharedNotes.title}</strong><small>{sharedNotes.className} · Shared {new Date(sharedNotes.publishedAt).toLocaleString()}</small></span><button className="text-button" onClick={() => onJoin(sharedNotes.meetingId)}>Open notes <ArrowRight size={14} /></button></div>
        ) : <p className="notes-empty">Published lecture notes will be available here to view and download as a PDF.</p>}
      </section>
      <p className="classroom-footnote">{auth.liveKitReady ? "LiveKit calls are authenticated. Dashboard meeting updates refresh periodically; email/push alerts and cloud lecture-note storage require additional services." : "This preview stores class links and notes in this browser. Real-time calls, notifications, and cross-device sharing need the connected Rakini services."}</p>
    </div>
  );
}

export function LiveClassroomPage({ meeting, role, sharedNotes, onEnd, onCopyLink, onPublishNotes, onLeave, onToast, auth }) {
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const isTeacher = role === "Teacher";
  const isLiveHost = meeting?.provider === "livekit" ? meeting.isHost && auth.role === "teacher" : isTeacher;
  if (!meeting) return <div className="panel missing-meeting"><h2>Classroom unavailable</h2><p>Return to Smart Classroom to open a class.</p></div>;
  if (meeting.provider === "livekit" && auth.liveKitReady && meeting.status !== "live") {
    return <div className="panel missing-meeting"><h2>Classroom {meeting.status}</h2><p>{meeting.status === "scheduled" ? "The teacher has not started this class yet." : "This live room has ended. Return to Smart Classroom for other classes."}</p><button className="secondary-button" onClick={onLeave}>Return to classes</button></div>;
  }
  if (meeting.provider === "livekit" && auth.liveKitReady) {
    return (
      <div className="live-classroom-page">
        <div className="live-classroom-header">
          <div><span className="eyebrow">{isLiveHost ? "TEACHER VIEW" : "STUDENT VIEW"} · {meeting.className}</span><h1>{meeting.subject}</h1><p>Meeting ID {meeting.id.slice(0, 8)}</p></div>
          <div className="live-classroom-header-actions"><span className="meeting-status meeting-status-live"><i />LIVE</span><button className="copy-link-button" onClick={() => onCopyLink(meeting.link)}><Copy size={14} />Copy join link</button></div>
        </div>
        {!auth.session && <ClassroomAuth auth={auth} expectedRole={isLiveHost ? "teacher" : "student"} />}
        <Suspense fallback={<div className="panel livekit-loading">Preparing secure classroom…</div>}>
          <LiveKitClassroom meeting={meeting} auth={auth} role={isLiveHost ? "teacher" : "student"} onLeave={onLeave} onEnd={onEnd}>
            <div className={`livekit-board-grid${isLiveHost ? " livekit-board-teacher" : ""}`}>
              <section><div className="livekit-board-heading"><BookOpen size={15} /><strong>Teacher whiteboard</strong></div><InteractiveWhiteboard sessionId={meeting.id} title={`${meeting.subject} · Teacher board`} readOnly={!isLiveHost} allowDownload={!isLiveHost && sharedNotes?.meetingId === meeting.id} onPublishNotes={isLiveHost ? onPublishNotes : undefined} /></section>
              {!isLiveHost && <section><div className="livekit-board-heading"><BookOpen size={15} /><strong>My {meeting.subject} notebook</strong></div><InteractiveWhiteboard sessionId={getStudentNotebookSessionId(getNotebookForSubject(meeting.subject).id)} title={`${meeting.subject} · My Notebook`} /></section>}
            </div>
          </LiveKitClassroom>
        </Suspense>
      </div>
    );
  }
  return (
    <div className="live-classroom-page">
      <div className="live-classroom-header">
        <div><span className="eyebrow">{isTeacher ? "TEACHER VIEW" : "STUDENT VIEW"} · {meeting.className}</span><h1>{meeting.subject}</h1><p>{meeting.status === "live" ? "Class is in progress" : "This class is not live."} · Meeting ID {meeting.id.slice(0, 8)}</p></div>
        <div className="live-classroom-header-actions"><span className={`meeting-status${meeting.status === "live" ? " meeting-status-live" : ""}`}><i />{meeting.status === "live" ? "LIVE" : meeting.status.toUpperCase()}</span><button className="copy-link-button" onClick={() => onCopyLink(meeting.link)}><Copy size={14} />Copy join link</button>{isTeacher ? <button className="end-class-button" onClick={onEnd}>End class</button> : <button className="secondary-button" onClick={onLeave}>Leave class</button>}</div>
      </div>
      <div className="meeting-demo-banner"><Radio size={15} /><span><strong>Meeting preview</strong> · Audio/video and participant calls are not connected in this frontend demo.</span></div>
      <div className={`live-classroom-layout${isTeacher ? "" : " student-live-layout"}`}>
        <div className="live-classroom-main">
          <InteractiveWhiteboard
            sessionId={meeting.id}
            title={`${meeting.subject} · Teacher board`}
            readOnly={!isTeacher}
            allowDownload={!isTeacher && sharedNotes?.meetingId === meeting.id}
            onPublishNotes={isTeacher ? onPublishNotes : undefined}
          />
          {isTeacher && <div className="meeting-controls">
            <button className={`meeting-control${!micEnabled ? " meeting-control-muted" : ""}`} onClick={() => setMicEnabled(!micEnabled)}>{micEnabled ? <Mic size={16} /> : <MicOff size={16} />}<span>{micEnabled ? "Mic on" : "Mic off"}</span></button>
            <button className={`meeting-control${!cameraEnabled ? " meeting-control-muted" : ""}`} onClick={() => setCameraEnabled(!cameraEnabled)}>{cameraEnabled ? <Video size={16} /> : <VideoOff size={16} />}<span>{cameraEnabled ? "Camera on" : "Camera off"}</span></button>
            {isTeacher && <button className="meeting-control" onClick={() => onToast("Screen sharing requires a connected meeting service in this demo.")}><MonitorUp size={16} /><span>Share screen</span></button>}
            <span className="meeting-device-note">Local controls preview</span>
          </div>}
        </div>
        {!isTeacher && <div className="live-classroom-main student-live-notebook">
          <div className="live-notebook-intro"><span className="published-note-icon"><BookOpen size={16} /></span><span><strong>My {meeting.subject} notebook</strong><small>Personal notes · saved automatically on this device</small></span></div>
          <InteractiveWhiteboard
            sessionId={getStudentNotebookSessionId(getNotebookForSubject(meeting.subject).id)}
            title={`${meeting.subject} · My Notebook`}
          />
        </div>}
        <aside className="panel meeting-roster">
          <div className="panel-heading"><div><h2>{isTeacher ? "Class participants" : "Teacher"}</h2><p>{isTeacher ? "Teacher and learners" : "3 students attending"}</p></div><span className="participant-count"><UsersRound size={13} /> {isTeacher ? 4 : 3}</span></div>
          <div className="roster-person"><span className="roster-avatar roster-teacher">MS</span><span><strong>Meera Shah</strong><small>Teacher · Host</small></span><span className="host-pill">HOST</span></div>
          {isTeacher && ["Aarav Sharma", "Ananya Patel", "Vivaan Mehta"].map((name, index) => <div className="roster-person" key={name}><span className={`roster-avatar roster-student roster-${index}`}>{name.split(" ").map((part) => part[0]).join("")}</span><span><strong>{name}</strong><small>Student</small></span><span className="connection-dot" /> </div>)}
          <div className="roster-permission"><Check size={14} /><span>{isTeacher ? "Students can view the board. Editing is disabled." : "Only your teacher can edit the board."}</span></div>
        </aside>
      </div>
    </div>
  );
}
