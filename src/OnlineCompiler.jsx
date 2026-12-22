import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  Edit3,
  FileCode2,
  Folder,
  History,
  Maximize2,
  Moon,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";

const PROJECTS_KEY = "rakini.compiler.projects.v1";
const DRAFT_DB = "rakini.compiler.drafts.v1";
const LANGUAGES = [
  ["javascript", "JavaScript", "js"], ["typescript", "TypeScript", "ts"], ["python", "Python", "py"],
  ["cpp", "C++", "cpp"], ["c", "C", "c"], ["java", "Java", "java"], ["php", "PHP", "php"],
  ["go", "Go", "go"], ["rust", "Rust", "rs"], ["ruby", "Ruby", "rb"], ["kotlin", "Kotlin", "kt"],
  ["swift", "Swift", "swift"], ["csharp", "C#", "cs"], ["r", "R", "r"], ["dart", "Dart", "dart"],
  ["sql", "SQL", "sql"], ["html", "HTML", "html"], ["css", "CSS", "css"], ["bash", "Bash", "sh"],
  ["assembly", "Assembly", "asm"],
];

function readProjects() {
  try {
    const projects = JSON.parse(localStorage.getItem(PROJECTS_KEY) || "[]");
    return Array.isArray(projects) ? projects : [];
  } catch {
    return [];
  }
}

function openDraftDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DRAFT_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts", { keyPath: "key" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function draftOperation(key, action, draft) {
  const db = await openDraftDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("drafts", action === "get" ? "readonly" : "readwrite");
    const store = transaction.objectStore("drafts");
    const request = action === "get" ? store.get(key) : action === "delete" ? store.delete(key) : store.put({ key, ...draft });
    request.onsuccess = () => { if (action === "get") resolve(request.result || null); };
    transaction.oncomplete = () => { if (action !== "get") resolve(); };
    transaction.onerror = () => reject(transaction.error);
  });
}

async function listDrafts(ownerId) {
  const db = await openDraftDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction("drafts", "readonly").objectStore("drafts").getAll();
    request.onsuccess = () => resolve((request.result || []).filter((draft) => draft.ownerId === ownerId));
    request.onerror = () => reject(request.error);
  });
}

async function request(path, token, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || `Project request failed (${response.status}).`);
    error.status = response.status;
    error.data = result;
    throw error;
  }
  return result;
}

function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (letter) => {
    const value = Math.floor(Math.random() * 16);
    return (letter === "x" ? value : (value & 3) | 8).toString(16);
  });
}

function fileSize(files = []) {
  return new Blob([JSON.stringify(files)]).size;
}

function formatSize(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const HIGHLIGHT_KEYWORDS = {
  javascript: "const let var function return if else for while class new async await import export from try catch throw",
  typescript: "const let var function return if else for while class new async await import export from try catch throw interface type",
  python: "def return if elif else for while class import from as try except raise with lambda async await pass break continue",
  java: "class public private protected static final void int long double float boolean String new return if else for while import package",
  c: "int char float double void return if else for while struct typedef const static",
  cpp: "int char float double void return if else for while struct class const static namespace using template",
  go: "package import func return if else for range type struct interface var const",
  rust: "fn let mut return if else for while loop match struct enum impl use pub mod",
};

function highlightCode(source, language) {
  const keywords = HIGHLIGHT_KEYWORDS[language] || "const let var function return if else for while class new async await import export from try catch throw";
  const keywordPattern = `\\b(?:${keywords.split(/\s+/).join("|")})\\b`;
  const tokenPattern = new RegExp(`(\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\n]*|#[^\\n]*|"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\`(?:\\\\.|[^\`\\\\])*\`|${keywordPattern}|\\b\\d+(?:\\.\\d+)?\\b)`, "g");
  const escaped = source.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return escaped.replace(tokenPattern, (token) => {
    const className = token.startsWith("//") || token.startsWith("#") || token.startsWith("/*")
      ? "compiler-token-comment"
      : /^["'`]/.test(token) ? "compiler-token-string"
        : /^\d/.test(token) ? "compiler-token-number"
          : "compiler-token-keyword";
    return `<span class="${className}">${token}</span>`;
  });
}

function saveDownload(project) {
  const fileName = `${(project.name || "project").replace(/[^a-zA-Z0-9_-]+/g, "-")}.json`;
  const url = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function OnlineCompiler({
  role,
  student,
  teacher,
  classes = [],
  subjects = [],
  auth,
  onExit,
  liveMode = false,
  sharedLiveProject = null,
  onLiveProjectChange,
}) {
  const token = auth?.session?.access_token || "";
  const cloudMode = Boolean(auth?.configured && token && auth?.user?.id);
  const ownerId = cloudMode ? auth.user.id : role === "student" ? student?.id : teacher?.id;
  const ownerKey = ownerId || (role === "teacher" ? "teacher-demo" : "student-demo");
  const availableClasses = role === "student"
    ? (student?.className ? [student.className] : classes)
    : (teacher?.classNames?.length ? teacher.classNames : classes);
  const [localProjects, setLocalProjects] = useState(readProjects);
  const [cloudProjects, setCloudProjects] = useState([]);
  const [draftProjects, setDraftProjects] = useState([]);
  const [cloudLoading, setCloudLoading] = useState(cloudMode);
  const [cloudError, setCloudError] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [source, setSource] = useState("local");
  const [revision, setRevision] = useState(0);
  const [name, setName] = useState("Untitled project");
  const [language, setLanguage] = useState("javascript");
  const [className, setClassName] = useState(availableClasses[0] || "");
  const [subject, setSubject] = useState(subjects[0]?.subjects?.[0] || "Computer Science");
  const [projectStatus, setProjectStatus] = useState("in_progress");
  const [files, setFiles] = useState([{ id: "main", name: "main.js", content: "// Start coding here\nconsole.log('Hello, world!');", folder: "" }]);
  const [activeFileId, setActiveFileId] = useState("main");
  const [output, setOutput] = useState("");
  const [splitRatio, setSplitRatio] = useState(62);
  const [theme, setTheme] = useState("dark");
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState("saved");
  const [versions, setVersions] = useState([]);
  const [conflict, setConflict] = useState(null);
  const [recovery, setRecovery] = useState(null);
  const [fullScreen, setFullScreen] = useState(false);
  const editorRef = useRef(null);
  const highlightedCodeRef = useRef(null);
  const onLiveProjectChangeRef = useRef(onLiveProjectChange);
  onLiveProjectChangeRef.current = onLiveProjectChange;
  const activeFile = files.find((file) => file.id === activeFileId) || files[0];
  const highlightedCode = useMemo(() => highlightCode(activeFile?.content || "", language), [activeFile?.content, language]);
  const visibleLocalProjects = useMemo(() => localProjects.filter((project) => project.ownerId === ownerKey), [localProjects, ownerKey]);

  useEffect(() => {
    if (!cloudMode) {
      setCloudLoading(false);
      setCloudProjects([]);
      return undefined;
    }
    let active = true;
    setCloudLoading(true);
    setCloudError("");
    request("/api/compiler/projects", token)
      .then(({ projects }) => { if (active) setCloudProjects(projects); })
      .catch((error) => { if (active) setCloudError(error.message); })
      .finally(() => { if (active) setCloudLoading(false); });
    return () => { active = false; };
  }, [cloudMode, token]);

  useEffect(() => {
    try {
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(localProjects));
    } catch (error) {
      console.error("Could not save local compiler projects.", error);
      setNotice("This browser could not store the local project list. Cloud projects remain available when signed in.");
    }
  }, [localProjects]);

  function flagUnsaved() {
    setStatus("unsaved");
    setNotice("");
  }

  function updateList(project, projectSource = source) {
    if (projectSource === "cloud") {
      setCloudProjects((current) => [project, ...current.filter((item) => item.id !== project.id)]
        .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)));
    } else {
      setLocalProjects((current) => [project, ...current.filter((item) => item.id !== project.id)]);
    }
  }

  function applyProject(project) {
    setSelectedId(project.id);
    setName(project.name);
    setLanguage(project.language);
    setClassName(project.className || availableClasses[0] || "");
    setSubject(project.subject || "Computer Science");
    setProjectStatus(project.status || "in_progress");
    setFiles(project.files?.length ? project.files : [{ id: "main", name: "main.txt", content: "", folder: "" }]);
    setActiveFileId(project.files?.[0]?.id || "main");
    setRevision(project.revision || 0);
    setStatus("saved");
    setConflict(null);
  }

  async function saveProject(showNotice = true) {
    if (!selectedId) {
      setNotice("Create or open a project before saving.");
      return;
    }
    if (status === "saving") return;
    setStatus("saving");
    const body = { name, language, className, subject, files, status: projectStatus };
    if (source === "cloud" && cloudMode) {
      try {
        await draftOperation(`${ownerKey}:${selectedId}`, "put", {
          ownerId: ownerKey, projectId: selectedId, project: body, expectedRevision: revision, updatedAt: new Date().toISOString(),
        });
        setDraftProjects((current) => [{
          id: selectedId, name, language, status: projectStatus, revision,
          updatedAt: new Date().toISOString(), draftOnly: true,
        }, ...current.filter((item) => item.id !== selectedId)]);
      } catch (error) {
        console.error("Could not cache compiler recovery draft.", error);
      }
      try {
        const exists = cloudProjects.some((project) => project.id === selectedId);
        const { project: saved } = await request(
          exists ? `/api/compiler/projects/${selectedId}` : "/api/compiler/projects",
          token,
          { method: exists ? "PUT" : "POST", body: JSON.stringify(exists ? { ...body, expectedRevision: revision } : { ...body, projectId: selectedId }) },
        );
        updateList(saved, "cloud");
        setSelectedId(saved.id);
        setRevision(saved.revision);
        setStatus("saved");
        setCloudError("");
        setConflict(null);
        await draftOperation(`${ownerKey}:${selectedId}`, "delete").catch((error) => console.error("Could not clear recovered compiler draft.", error));
        setDraftProjects((current) => current.filter((item) => item.id !== saved.id));
        if (showNotice) setNotice("Project saved to your account.");
      } catch (error) {
        if (error.status === 409) {
          setConflict(error.data.project || null);
          setStatus("conflict");
          setNotice("This project changed on another device. Your edits are preserved in this browser; load the cloud version or save your edits as a copy.");
        } else {
          setCloudError(error.message);
          setStatus("error");
          setNotice(`Cloud save failed: ${error.message}. The latest draft is cached on this device.`);
        }
      }
      return;
    }
    const now = new Date().toISOString();
    const previous = localProjects.find((project) => project.id === selectedId);
    const saved = previous
      ? { ...previous, ...body, updatedAt: now, revisions: [...(previous.revisions || []).slice(-19), { at: now, files }] }
      : { id: selectedId, ownerId: ownerKey, role, ownerName: role === "student" ? student?.name : teacher?.name, ...body, createdAt: now, updatedAt: now, revisions: [] };
    updateList(saved, "local");
    setStatus("saved");
    if (showNotice) setNotice("Project saved in this browser.");
  }

  useEffect(() => {
    if (!selectedId || status !== "unsaved") return undefined;
    const timer = setTimeout(() => saveProject(false), 1000);
    return () => clearTimeout(timer);
  }, [selectedId, name, language, className, subject, files, source, status, revision]);

  useEffect(() => {
    if (!selectedId || source !== "cloud" || status !== "unsaved") return undefined;
    const timer = setTimeout(() => {
      draftOperation(`${ownerKey}:${selectedId}`, "put", {
        ownerId: ownerKey, projectId: selectedId,
        project: { name, language, className, subject, files, status: projectStatus },
        expectedRevision: revision, updatedAt: new Date().toISOString(),
      }).then(() => setDraftProjects((current) => [{
        id: selectedId, name, language, className, subject, files, status: projectStatus, revision,
        updatedAt: new Date().toISOString(), draftOnly: true,
      }, ...current.filter((item) => item.id !== selectedId)]))
        .catch((error) => {
          console.error("Could not preserve local compiler changes.", error);
          setNotice("Local recovery storage is unavailable. Keep this tab open and retry saving.");
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [ownerKey, selectedId, source, status, name, language, className, subject, files, projectStatus, revision]);

  useEffect(() => {
    if (!cloudMode) return undefined;
    let active = true;
    listDrafts(ownerKey)
      .then((drafts) => {
        if (active) setDraftProjects(drafts.map((draft) => ({
          ...draft.project,
          id: draft.projectId,
          revision: draft.expectedRevision,
          updatedAt: draft.updatedAt,
          draftOnly: true,
        })));
      })
      .catch((error) => console.error("Could not load local compiler recovery drafts.", error));
    return () => { active = false; };
  }, [cloudMode, ownerKey]);

  useEffect(() => {
    if (!liveMode || selectedId || cloudLoading) return;
    if (cloudMode && cloudProjects.length) void openProject(cloudProjects[0], "cloud");
    else createProject();
  }, [liveMode, selectedId, cloudLoading, cloudMode, cloudProjects]);

  useEffect(() => {
    if (!liveMode || role !== "teacher" || !selectedId || status === "loading" || status === "saving") return;
    onLiveProjectChangeRef.current?.({
      projectId: selectedId,
      name,
      language,
      files,
      output,
      revision,
    });
  }, [liveMode, role, selectedId, name, language, files, output, revision, status]);

  useEffect(() => {
    function preserveOnExit() {
      if (!selectedId || source !== "cloud" || status !== "unsaved") return;
      draftOperation(`${ownerKey}:${selectedId}`, "put", {
        ownerId: ownerKey,
        projectId: selectedId,
        project: { name, language, className, subject, files, status: projectStatus },
        expectedRevision: revision,
        updatedAt: new Date().toISOString(),
      }).catch((error) => console.error("Could not preserve compiler edits on exit.", error));
    }
    window.addEventListener("pagehide", preserveOnExit);
    return () => window.removeEventListener("pagehide", preserveOnExit);
  }, [ownerKey, selectedId, source, status, name, language, className, subject, files, projectStatus, revision]);

  async function openProject(project, projectSource) {
    if (status === "saving" || status === "loading") return null;
    if (selectedId && status === "unsaved") await saveProject(false);
    setSource(projectSource === "draft" ? "cloud" : projectSource);
    setRecovery(null);
    if (projectSource === "local") {
      applyProject(project);
      return project;
    }
    if (projectSource === "draft") {
      applyProject(project);
      setStatus("unsaved");
      return project;
    }
    setStatus("loading");
    try {
      const { project: latest } = await request(`/api/compiler/projects/${project.id}`, token);
      updateList(latest, "cloud");
      applyProject(latest);
      const draft = await draftOperation(`${ownerKey}:${project.id}`, "get");
      if (draft?.project && new Date(draft.updatedAt) > new Date(latest.updatedAt)) setRecovery(draft);
      return latest;
    } catch (error) {
      setStatus("error");
      setCloudError(error.message);
      setNotice(`Could not open cloud project: ${error.message}`);
    }
  }

  function createProject() {
    if (status === "saving" || status === "loading") return;
    const extension = LANGUAGES.find(([key]) => key === language)?.[2] || "txt";
    const firstFile = { id: `file-${Date.now()}`, name: `main.${extension}`, content: "", folder: "" };
    const id = newId();
    setSource(cloudMode ? "cloud" : "local");
    setSelectedId(id);
    setRevision(0);
    setName("Untitled project");
    setProjectStatus("in_progress");
    setFiles([firstFile]);
    setActiveFileId(firstFile.id);
    setVersions([]);
    setConflict(null);
    setStatus("unsaved");
  }

  async function addFile() {
    const path = window.prompt("File path (folders are supported)", `file-${files.length + 1}.txt`);
    if (!path?.trim()) return;
    const parts = path.trim().split("/");
    const fileName = parts.pop();
    const file = { id: `file-${Date.now()}`, name: fileName, folder: parts.join("/"), content: "" };
    setFiles((current) => [...current, file]);
    setActiveFileId(file.id);
    flagUnsaved();
  }

  function newCopy(project) {
    const copy = { ...project, id: newId(), name: `${project.name} (copy)`, revision: 0 };
    setSource(cloudMode ? "cloud" : "local");
    applyProject(copy);
    setRevision(0);
    setStatus("unsaved");
  }

  async function duplicateProject(project, projectSource) {
    if (projectSource !== "cloud") {
      newCopy(project);
      return;
    }
    try {
      const { project: fullProject } = await request(`/api/compiler/projects/${project.id}`, token);
      newCopy(fullProject);
    } catch (error) {
      setNotice(`Could not duplicate the project: ${error.message}`);
    }
  }

  async function renameProject(project, projectSource) {
    if (status === "saving" || status === "loading") return;
    const nextName = window.prompt("Project name", project.name);
    if (!nextName?.trim() || nextName.trim() === project.name) return;
    if (projectSource === "local") {
      updateList({ ...project, name: nextName.trim(), updatedAt: new Date().toISOString() }, "local");
      return;
    }
    if (projectSource === "draft") {
      const next = { ...project, name: nextName.trim(), updatedAt: new Date().toISOString() };
      await draftOperation(`${ownerKey}:${project.id}`, "put", {
        ownerId: ownerKey, projectId: project.id,
        project: { name: next.name, language: project.language, className: project.className || "", subject: project.subject || "", status: project.status || "in_progress", files: project.files },
        expectedRevision: project.revision || 0, updatedAt: next.updatedAt,
      });
      setDraftProjects((current) => [next, ...current.filter((item) => item.id !== project.id)]);
      return;
    }
    try {
      const { project: fullProject } = await request(`/api/compiler/projects/${project.id}`, token);
      const { project: saved } = await request(`/api/compiler/projects/${project.id}`, token, {
        method: "PUT", body: JSON.stringify({ ...fullProject, name: nextName.trim(), expectedRevision: fullProject.revision }),
      });
      updateList(saved, "cloud");
      if (selectedId === project.id) applyProject(saved);
    } catch (error) {
      setNotice(`Could not rename the project: ${error.message}`);
    }
  }

  async function deleteProject(project, projectSource) {
    if (status === "saving" || status === "loading") return;
    if (!window.confirm(`Delete "${project.name}" and its version history? This cannot be undone.`)) return;
    try {
      if (projectSource === "cloud") {
        await request(`/api/compiler/projects/${project.id}`, token, { method: "DELETE" });
        setCloudProjects((current) => current.filter((item) => item.id !== project.id));
        await draftOperation(`${ownerKey}:${project.id}`, "delete").catch((error) => console.error("Could not remove local recovery draft.", error));
        setDraftProjects((current) => current.filter((item) => item.id !== project.id));
      } else if (projectSource === "draft") {
        await draftOperation(`${ownerKey}:${project.id}`, "delete");
        setDraftProjects((current) => current.filter((item) => item.id !== project.id));
      } else {
        setLocalProjects((current) => current.filter((item) => item.id !== project.id));
      }
      if (selectedId === project.id) {
        setSelectedId("");
        setStatus("saved");
      }
    } catch (error) {
      setNotice(`Could not delete the project: ${error.message}`);
    }
  }

  async function showVersions() {
    if (!selectedId) return;
    try {
      if (source === "cloud" && cloudMode) {
        const { versions: history } = await request(`/api/compiler/projects/${selectedId}/versions`, token);
        setVersions(history);
      } else {
        const project = localProjects.find((item) => item.id === selectedId);
        setVersions((project?.revisions || []).map((item, index) => ({
          revision: project.revisions.length - index, createdAt: item.at, size: fileSize(item.files), snapshot: { name: project.name, language: project.language, className: project.className, subject: project.subject, status: project.status, files: item.files },
        })));
      }
    } catch (error) {
      setNotice(`Could not load project history: ${error.message}`);
    }
  }

  async function restoreVersion(version) {
    if (source !== "cloud" || !cloudMode) {
      const snapshot = version.snapshot;
      setName(snapshot.name);
      setLanguage(snapshot.language);
      setClassName(snapshot.className);
      setSubject(snapshot.subject);
      setProjectStatus(snapshot.status || "in_progress");
      setFiles(snapshot.files);
      setActiveFileId(snapshot.files[0]?.id || "");
      flagUnsaved();
      return;
    }
    setStatus("saving");
    try {
      const { project } = await request(`/api/compiler/projects/${selectedId}/restore`, token, {
        method: "POST", body: JSON.stringify({ revision: version.revision, expectedRevision: revision }),
      });
      updateList(project, "cloud");
      applyProject(project);
      await showVersions();
      setNotice(`Restored version ${version.revision} as a new version.`);
    } catch (error) {
      setStatus(error.status === 409 ? "conflict" : "error");
      setNotice(`Could not restore this version: ${error.message}`);
    }
  }

  function downloadProject(project = { id: selectedId, name, language, className, subject, status: projectStatus, files }) {
    saveDownload(project);
  }

  function runCode() {
    if (language === "html") {
      setOutput(activeFile?.content || "");
      setNotice("");
    } else {
      setNotice("No program was run. Configure a secure execution service to run non-HTML code.");
    }
  }

  async function recoverDraft() {
    if (!recovery) return;
    const draft = recovery.project;
    setName(draft.name);
    setLanguage(draft.language);
    setClassName(draft.className);
    setSubject(draft.subject);
    setProjectStatus(draft.status || "in_progress");
    setFiles(draft.files);
    setActiveFileId(draft.files[0]?.id || "");
    setRecovery(null);
    setStatus("unsaved");
    setNotice("Recovered local edits. Syncing them to cloud storage.");
  }

  function resolveConflict(choice) {
    if (choice === "reload" && conflict) {
      applyProject(conflict);
      return;
    }
    if (choice === "copy") {
      setSelectedId(newId());
      setRevision(0);
      setName(`${name} (copy)`);
      setConflict(null);
      setStatus("unsaved");
    }
  }

  const listedProjects = cloudMode
    ? [...cloudProjects.map((project) => ({ project, projectSource: "cloud" })), ...draftProjects.map((project) => ({ project, projectSource: "draft" })), ...visibleLocalProjects.map((project) => ({ project, projectSource: "local" }))]
    : visibleLocalProjects.map((project) => ({ project, projectSource: "local" }));

  return (
    <div className={`compiler-page ${fullScreen ? "compiler-fullscreen" : ""}`}>
      <div className="page-heading">
        <div><span className="eyebrow">{role === "teacher" ? "TEACHER APP · CODING" : "STUDENT APP · CODING"}</span><h1>Online Compiler</h1><p>My Projects · autosave, cloud sync, and recoverable versions.</p></div>
        <div className="compiler-heading-actions">{onExit && <button className="secondary-button" onClick={onExit}>Back to dashboard</button>}<span className="demo-label">{cloudMode ? "CLOUD WORKSPACE" : "LOCAL WORKSPACE"}</span></div>
      </div>
      {notice && <p className="learning-notice">{notice}</p>}
      {cloudMode && cloudError && <p className="compiler-warning"><AlertCircle size={14} />Cloud storage unavailable: {cloudError}. Local recovery drafts remain on this device.</p>}
      {!cloudMode && <p className="compiler-warning"><AlertCircle size={14} />Sign in with a configured account to sync projects across devices. Local projects stay in this browser.</p>}
      {recovery && <div className="compiler-recovery"><span>A newer unsaved browser draft is available.</span><button onClick={recoverDraft}><RotateCcw size={13} />Recover edits</button><button onClick={() => setRecovery(null)}>Keep cloud copy</button></div>}
      {conflict && <div className="compiler-recovery"><span>Your project changed on another device. Local edits are preserved.</span><button onClick={() => resolveConflict("reload")}>Load cloud version</button><button onClick={() => resolveConflict("copy")}>Save edits as a copy</button></div>}
      {liveMode && role === "student" && sharedLiveProject && <details className="live-teacher-code" open>
        <summary>Teacher live code · {sharedLiveProject.language || "Code"} · {formatSize(fileSize(sharedLiveProject.files))}</summary>
        {(sharedLiveProject.files || []).map((file) => <section key={file.id}><strong>{file.folder ? `${file.folder}/${file.name}` : file.name}</strong><pre>{file.content}</pre></section>)}
        {sharedLiveProject.output && <section><strong>Teacher output</strong><pre>{sharedLiveProject.output}</pre></section>}
      </details>}
      <div className={`compiler-layout${liveMode ? " compiler-layout-live" : ""}`}>
        {!liveMode && <aside className="compiler-sidebar">
          <div className="compiler-sidebar-heading"><strong>My Projects</strong><button aria-label="Create project" onClick={createProject}><Plus size={15} /></button></div>
          {cloudMode && <div className="compiler-project-section"><Cloud size={12} /> Cloud projects</div>}
          {cloudMode && cloudLoading && <p className="learning-empty">Loading projects…</p>}
          {cloudMode && cloudProjects.map((project) => <ProjectCard key={project.id} project={project} source="cloud" selected={project.id === selectedId} onOpen={openProject} onRename={renameProject} onDuplicate={duplicateProject} onDownload={downloadProject} onDelete={deleteProject} />)}
          {cloudMode && draftProjects.length > 0 && <div className="compiler-project-section"><RotateCcw size={12} /> Recovery drafts</div>}
          {cloudMode && draftProjects.map((project) => <ProjectCard key={`draft-${project.id}`} project={project} source="draft" selected={project.id === selectedId} onOpen={openProject} onRename={renameProject} onDuplicate={duplicateProject} onDownload={downloadProject} onDelete={deleteProject} />)}
          {cloudMode && <div className="compiler-project-section"><Folder size={12} /> This browser</div>}
          {visibleLocalProjects.map((project) => <ProjectCard key={project.id} project={project} source="local" selected={project.id === selectedId} onOpen={openProject} onRename={renameProject} onDuplicate={duplicateProject} onDownload={downloadProject} onDelete={deleteProject} />)}
          {!listedProjects.length && !cloudLoading && <p className="learning-empty">Create a project to start coding.</p>}
        </aside>}
        <section className="compiler-workspace">
          <div className="compiler-toolbar">
            <input value={name} onChange={(event) => { setName(event.target.value); flagUnsaved(); }} aria-label="Project name" />
            <select value={language} onChange={(event) => { setLanguage(event.target.value); flagUnsaved(); }}>{LANGUAGES.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
            <select value={className} onChange={(event) => { setClassName(event.target.value); flagUnsaved(); }}>{availableClasses.map((item) => <option key={item}>{item}</option>)}</select>
            <select value={subject} onChange={(event) => { setSubject(event.target.value); flagUnsaved(); }}>{[...new Set(subjects.flatMap((item) => item.subjects || [])).add(subject)].map((item) => <option key={item}>{item}</option>)}</select>
            <select aria-label="Project status" value={projectStatus} onChange={(event) => { setProjectStatus(event.target.value); flagUnsaved(); }}><option value="in_progress">In progress</option><option value="completed">Completed</option></select>
            <button onClick={() => saveProject(true)} title="Save project" disabled={status === "saving"}><Save size={15} /></button>
            <button onClick={() => setTheme((value) => value === "dark" ? "light" : "dark")} title="Toggle theme"><Moon size={15} /></button>
            <button onClick={() => setFullScreen((value) => !value)} title="Full screen"><Maximize2 size={15} /></button>
          </div>
          <label className="compiler-split-control">Editor / output split <input type="range" min="35" max="75" value={splitRatio} onChange={(event) => setSplitRatio(Number(event.target.value))} aria-label="Resize editor and output panels" /></label>
          <div className="compiler-panels" style={{ gridTemplateColumns: `minmax(0, ${splitRatio}fr) minmax(260px, ${100 - splitRatio}fr)` }}>
            <div className="compiler-editor-grid">
              <aside className="compiler-files">
                <div><strong>Files</strong><button aria-label="Add file" onClick={addFile}><Plus size={13} /></button></div>
                {files.map((file) => <button key={file.id} className={file.id === activeFileId ? "active" : ""} onClick={() => setActiveFileId(file.id)}><FileCode2 size={13} /><span>{file.folder ? `${file.folder}/${file.name}` : file.name}</span></button>)}
              </aside>
              <div className={`compiler-code-editor compiler-editor-${theme}`}>
                <pre ref={highlightedCodeRef} aria-hidden="true"><code dangerouslySetInnerHTML={{ __html: highlightedCode }} /></pre>
                <textarea
                  ref={editorRef}
                  className="compiler-editor"
                  value={activeFile?.content || ""}
                  onChange={(event) => { setFiles((current) => current.map((file) => file.id === activeFileId ? { ...file, content: event.target.value } : file)); flagUnsaved(); }}
                  onScroll={(event) => {
                    if (highlightedCodeRef.current) {
                      highlightedCodeRef.current.scrollTop = event.currentTarget.scrollTop;
                      highlightedCodeRef.current.scrollLeft = event.currentTarget.scrollLeft;
                    }
                  }}
                  spellCheck="false"
                  autoCapitalize="off"
                  autoComplete="off"
                  autoCorrect="off"
                  inputMode="text"
                  aria-label="Code editor"
                />
              </div>
            </div>
            <div className="compiler-console">
              <label>Custom input<textarea rows={3} disabled /><span className="compiler-runner-notice" role="status">Execution is not configured here. Code is saved, but it will not run; stdin and Stop need a secure runner.</span></label>
              <div className="compiler-output"><div><strong>Program output</strong><span><button onClick={runCode} title={language === "html" ? "Preview HTML" : "Execution is unavailable without a sandboxed runner"} disabled={language !== "html"}><Play size={14} />{language === "html" ? "Preview" : "Run"}</button><button disabled title="Execution is unavailable without a sandboxed runner" aria-label="Stop execution">Stop</button><button onClick={() => setOutput("")} aria-label="Clear output">Clear</button></span></div>{language === "html" && output ? <iframe className="compiler-html-preview" sandbox="" srcDoc={output} title="HTML preview" /> : <pre>{output || "Output will appear here after a successful run."}</pre>}</div>
            </div>
          </div>
          <div className="compiler-actions">
            <button onClick={() => downloadProject()}><Download size={14} />Download project</button>
            <button onClick={showVersions} disabled={!selectedId}><History size={13} />Previous versions</button>
            <span className="compiler-status">{status === "saving" ? <><Cloud size={13} />Saving…</> : status === "saved" ? <><Check size={13} />{source === "cloud" && cloudMode ? "Saved to cloud" : "Saved locally"}</> : status === "error" || status === "conflict" ? <><AlertCircle size={13} />{status === "conflict" ? "Sync conflict" : "Sync error"}</> : <><Cloud size={13} />Unsaved changes</>}</span>
          </div>
          {versions.length > 0 && <div className="compiler-version-list"><strong>Version history</strong>{versions.map((version) => <div key={version.revision}><span>v{version.revision} · {new Date(version.createdAt || version.at).toLocaleString()} · {formatSize(version.size)}</span><button onClick={() => restoreVersion(version)}>Restore</button></div>)}</div>}
        </section>
      </div>
    </div>
  );
}

function ProjectCard({ project, source, selected, onOpen, onRename, onDuplicate, onDownload, onDelete }) {
  const date = (value) => value ? new Date(value).toLocaleString() : "Not saved";
  const savedState = source === "cloud" ? "Cloud saved" : source === "draft" ? "Recovery draft" : "Local only";
  return (
    <div className={`compiler-project-card${selected ? " active" : ""}`}>
      <button className="compiler-project" onClick={() => onOpen(project, source)}><span><strong>{project.name}</strong><small>{project.language} · {project.status === "completed" ? "Completed" : "In progress"}</small></span><ChevronRight size={14} /></button>
      <small className="compiler-project-meta">Created {date(project.createdAt)}</small>
      <small className="compiler-project-meta">Modified {date(project.updatedAt)}</small>
      <small className="compiler-project-meta">{savedState} · {formatSize(project.size ?? fileSize(project.files))}{source === "cloud" ? ` · v${project.revision}` : ""}</small>
      <div className="compiler-project-tools">
        <button title="Rename project" aria-label={`Rename ${project.name}`} onClick={() => onRename(project, source)}><Edit3 size={12} /></button>
        <button title="Duplicate project" aria-label={`Duplicate ${project.name}`} onClick={() => onDuplicate(project, source)}><Copy size={12} /></button>
        <button title="Download project" aria-label={`Download ${project.name}`} onClick={() => source === "cloud" ? onOpen(project, source).then((fullProject) => fullProject && onDownload(fullProject)) : onDownload(project)}><Download size={12} /></button>
        <button title="Delete project" aria-label={`Delete ${project.name}`} onClick={() => onDelete(project, source)}><Trash2 size={12} /></button>
      </div>
    </div>
  );
}
