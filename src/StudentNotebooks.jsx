import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Cloud,
  Download,
  FileText,
  Search,
  Wifi,
  WifiOff,
} from "lucide-react";
import InteractiveWhiteboard, { getWhiteboardStorageKey } from "./InteractiveWhiteboard.jsx";
import { getNotebookForSubject, getStudentNotebookSessionId, notebookSubjects } from "./notebookData.js";
import { readWhiteboardDocument, writeWhiteboardDocument } from "./whiteboardStorage.js";

async function readNotebookDetails(notebook) {
  const sessionId = getStudentNotebookSessionId(notebook.id);
  try {
    const document = await readWhiteboardDocument(getWhiteboardStorageKey(sessionId));
    if (!document) return { pageCount: 0, updatedAt: null };
    return { pageCount: document.pageCount || 1, updatedAt: document.updatedAt || null };
  } catch (error) {
    console.error(`Could not read the ${notebook.subject} notebook.`, error);
    return { pageCount: 0, updatedAt: null, error: true };
  }
}

function formatUpdatedAt(value) {
  if (!value) return "Not started yet";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Recently updated" : `Updated ${date.toLocaleDateString()}`;
}

function NotebookEditor({ notebook, onBack, onDocumentChange }) {
  return (
    <div className="notebook-editor-page">
      <div className="page-heading">
        <div><span className="eyebrow">MY DIGITAL NOTEBOOKS · {notebook.className.toUpperCase()}</span><h1>{notebook.subject}</h1><p>{notebook.course} · Notes are saved automatically on this device.</p></div>
        <button className="secondary-button" onClick={onBack}><ArrowLeft size={15} />All notebooks</button>
      </div>
      <InteractiveWhiteboard
        sessionId={getStudentNotebookSessionId(notebook.id)}
        title={notebook.subject}
        onDocumentChange={onDocumentChange}
      />
      <div className="notebook-storage-note"><WifiOff size={14} /><span>Offline-ready local notebook · Cloud sync is not connected in this demo.</span></div>
    </div>
  );
}

export default function StudentNotebooks({ sharedNotes, onOpenSharedNotes, initialSubject }) {
  const [selectedNotebook, setSelectedNotebook] = useState(() => initialSubject ? getNotebookForSubject(initialSubject) : null);
  const [search, setSearch] = useState("");
  const [online, setOnline] = useState(true);
  const [message, setMessage] = useState("");
  const [sharedNotebookId, setSharedNotebookId] = useState(() => getNotebookForSubject(sharedNotes?.subject || "Mathematics").id);
  const [metadata, setMetadata] = useState(() => Object.fromEntries(
    notebookSubjects.map((notebook) => [notebook.id, { pageCount: 0, updatedAt: null }]),
  ));

  const refreshMetadata = useCallback(() => {
    Promise.all(notebookSubjects.map(async (notebook) => [notebook.id, await readNotebookDetails(notebook)]))
      .then((entries) => setMetadata(Object.fromEntries(entries)));
  }, []);

  useEffect(() => {
    function updateNetworkStatus() {
      setOnline(navigator.onLine);
    }
    function handleNotebookUpdate(event) {
      const { sessionId, pageCount, updatedAt } = event.detail || {};
      const notebook = notebookSubjects.find((item) => getStudentNotebookSessionId(item.id) === sessionId);
      if (!notebook) return;
      setMetadata((current) => ({ ...current, [notebook.id]: { pageCount, updatedAt } }));
    }
    refreshMetadata();
    updateNetworkStatus();
    window.addEventListener("online", updateNetworkStatus);
    window.addEventListener("offline", updateNetworkStatus);
    window.addEventListener("rakini-notebook-updated", handleNotebookUpdate);
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("rakini-whiteboard");
    if (channel) {
      channel.onmessage = (event) => {
        const notebook = notebookSubjects.find((item) => getWhiteboardStorageKey(getStudentNotebookSessionId(item.id)) === event.data?.key);
        if (!notebook || !event.data.document) return;
        setMetadata((current) => ({
          ...current,
          [notebook.id]: { pageCount: event.data.document.pageCount || 1, updatedAt: event.data.document.updatedAt || null },
        }));
      };
    }
    return () => {
      window.removeEventListener("online", updateNetworkStatus);
      window.removeEventListener("offline", updateNetworkStatus);
      window.removeEventListener("rakini-notebook-updated", handleNotebookUpdate);
      channel?.close();
    };
  }, [refreshMetadata]);

  const filteredNotebooks = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return notebookSubjects;
    return notebookSubjects.filter((notebook) => `${notebook.subject} ${notebook.course} ${notebook.className}`.toLowerCase().includes(term));
  }, [search]);

  const updatedNotebooks = useMemo(() => notebookSubjects
    .filter((notebook) => metadata[notebook.id]?.updatedAt)
    .sort((left, right) => new Date(metadata[right.id].updatedAt) - new Date(metadata[left.id].updatedAt))
    .slice(0, 3), [metadata]);

  function updateNotebookDetails(notebook, details) {
    setMetadata((current) => ({ ...current, [notebook.id]: details }));
  }

  async function saveTeacherNotes() {
    if (!sharedNotes) return;
    const notebook = notebookSubjects.find((item) => item.id === sharedNotebookId);
    const sourceSessionId = sharedNotes.meetingId;
    try {
      const source = await readWhiteboardDocument(getWhiteboardStorageKey(sourceSessionId));
      if (!source) throw new Error("The shared whiteboard is not available in this browser.");
      const document = source;
      const updatedAt = new Date().toISOString();
      const targetSessionId = getStudentNotebookSessionId(notebook.id);
      await writeWhiteboardDocument(getWhiteboardStorageKey(targetSessionId), { ...document, updatedAt });
      setMetadata((current) => ({
        ...current,
        [notebook.id]: { pageCount: document.pageCount || 1, updatedAt },
      }));
      setMessage(`Teacher notes saved to ${notebook.subject}.`);
    } catch (error) {
      console.error("Could not save teacher notes to the student notebook.", error);
      setMessage(error instanceof Error ? error.message : "Could not save the teacher notes.");
    }
  }

  if (selectedNotebook) {
    return (
      <NotebookEditor
        notebook={selectedNotebook}
        onBack={() => { setSelectedNotebook(null); refreshMetadata(); }}
        onDocumentChange={(details) => updateNotebookDetails(selectedNotebook, details)}
      />
    );
  }

  const savedPages = Object.values(metadata).reduce((sum, item) => sum + item.pageCount, 0);

  return (
    <div className="notebook-page">
      <div className="page-heading">
        <div><span className="eyebrow">RAKINI STUDENT APP · PERSONAL STUDY SPACE</span><h1>My Digital Notebooks</h1><p>One notebook for each subject. Your notes stay available on this device.</p></div>
        <span className={`notebook-connectivity${online ? " notebook-online" : " notebook-offline"}`}>{online ? <Wifi size={14} /> : <WifiOff size={14} />}{online ? "Online · local copy only" : "Offline · saved on device"}</span>
      </div>

      <section className="notebook-summary">
        <article><span className="notebook-summary-icon notebook-summary-purple"><BookOpen size={17} /></span><span><strong>{notebookSubjects.length}</strong><small>Subject notebooks</small></span></article>
        <article><span className="notebook-summary-icon notebook-summary-blue"><FileText size={17} /></span><span><strong>{savedPages}</strong><small>Pages saved on this device</small></span></article>
        <article><span className="notebook-summary-icon notebook-summary-green"><Cloud size={17} /></span><span><strong>Local</strong><small>Cloud sync not connected</small></span></article>
      </section>

      {sharedNotes && <section className="panel notebook-shared-notes">
        <div className="panel-heading"><div><h2>Teacher-shared lecture notes</h2><p>New notes from your classes are ready to save.</p></div><span className="notes-new-badge"><i />NEW</span></div>
        <div className="shared-note-details">
          <span className="published-note-icon"><FileText size={17} /></span>
          <span className="shared-note-copy"><strong>{sharedNotes.title}</strong><small>{sharedNotes.className} · {sharedNotes.subject} · Shared {new Date(sharedNotes.publishedAt).toLocaleDateString()}</small></span>
          <select aria-label="Choose a subject notebook" value={sharedNotebookId} onChange={(event) => setSharedNotebookId(event.target.value)}>
            {notebookSubjects.map((notebook) => <option value={notebook.id} key={notebook.id}>{notebook.subject}</option>)}
          </select>
          <button className="secondary-button" onClick={saveTeacherNotes}><Download size={14} />Save to notebook</button>
          <button className="text-button" onClick={onOpenSharedNotes}>View board <ArrowRight size={14} /></button>
        </div>
        {message && <p className="notebook-message" role="status">{message}</p>}
      </section>}

      <div className="notebook-section-heading">
        <div><h2>Subject notebooks</h2><p>Organized by course and semester</p></div>
        <label className="notebook-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search subjects..." aria-label="Search notebooks" /></label>
      </div>
      <div className="notebook-grid">
        {filteredNotebooks.map((notebook, index) => {
          const details = metadata[notebook.id];
          return (
            <button className="notebook-card" key={notebook.id} onClick={() => setSelectedNotebook(notebook)}>
              <span className={`notebook-card-icon notebook-color-${index % 5}`}><BookOpen size={18} /></span>
              <span className="notebook-card-copy"><strong>{notebook.subject}</strong><small>{notebook.course} · {notebook.className}</small></span>
              <span className="notebook-card-meta"><span>{details?.pageCount || 0} pages</span><small>{formatUpdatedAt(details?.updatedAt)}</small></span>
              <ArrowRight className="notebook-card-arrow" size={15} />
            </button>
          );
        })}
        {filteredNotebooks.length === 0 && <div className="notebook-empty">No subject notebooks match “{search}”.</div>}
      </div>

      <section className="panel notebook-recent">
        <div className="panel-heading"><div><h2>Recently updated</h2><p>Your most recently edited notebooks</p></div></div>
        {updatedNotebooks.length ? (
          <div className="recent-notebook-list">{updatedNotebooks.map((notebook) => <button key={notebook.id} onClick={() => setSelectedNotebook(notebook)}><span className="recent-book-icon"><BookOpen size={15} /></span><span><strong>{notebook.subject}</strong><small>{formatUpdatedAt(metadata[notebook.id].updatedAt)}</small></span><span className="recent-page-count">{metadata[notebook.id].pageCount} pages</span><ArrowRight size={14} /></button>)}</div>
        ) : <p className="notebook-recent-empty">Open a subject notebook to start writing. It will appear here after your first edit.</p>}
      </section>
      <p className="notebook-storage-note"><WifiOff size={14} /><span>Offline edits are saved in this browser. Automatic cloud synchronization and multi-device access are not connected in this demo.</span></p>
      {message && !sharedNotes && <p className="notebook-message" role="status">{message}</p>}
    </div>
  );
}
