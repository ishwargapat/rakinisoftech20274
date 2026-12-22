import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  ChevronRight,
  Download,
  Edit3,
  ExternalLink,
  FileCode2,
  Folder,
  History,
  Maximize2,
  Moon,
  Play,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  Video,
} from "lucide-react";

const PROJECTS_KEY = "rakini.compiler.projects.v1";
const LECTURES_KEY = "rakini.video.lectures.v1";
const HISTORY_KEY = "rakini.video.history.v1";
const SETTINGS_KEY = "rakini.video.settings.v1";

const LANGUAGES = [
  ["javascript", "JavaScript", "js"], ["typescript", "TypeScript", "ts"], ["python", "Python", "py"],
  ["cpp", "C++", "cpp"], ["c", "C", "c"], ["java", "Java", "java"], ["php", "PHP", "php"],
  ["go", "Go", "go"], ["rust", "Rust", "rs"], ["ruby", "Ruby", "rb"], ["kotlin", "Kotlin", "kt"],
  ["swift", "Swift", "swift"], ["csharp", "C#", "cs"], ["r", "R", "r"], ["dart", "Dart", "dart"],
  ["sql", "SQL", "sql"], ["html", "HTML", "html"], ["css", "CSS", "css"], ["bash", "Bash", "sh"],
  ["assembly", "Assembly", "asm"],
];

function readKey(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(fallback) ? (Array.isArray(value) ? value : fallback) : (value || fallback);
  } catch {
    return fallback;
  }
}

function downloadText(name, content) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function OnlineCompiler({ role, student, teacher, classes = [], subjects = [], auth }) {
  const ownerId = role === "student" ? student?.id : teacher?.id;
  const ownerKey = ownerId || (role === "teacher" ? "teacher-demo" : "student-demo");
  const availableClasses = role === "student"
    ? (student?.className ? [student.className] : classes)
    : (teacher?.classNames?.length ? teacher.classNames : classes);
  const [projects, setProjects] = useState(() => readKey(PROJECTS_KEY, []));
  const [selectedId, setSelectedId] = useState("");
  const [projectName, setProjectName] = useState("Untitled project");
  const [language, setLanguage] = useState("javascript");
  const [className, setClassName] = useState(availableClasses[0] || "");
  const [subject, setSubject] = useState(subjects[0]?.subjects?.[0] || "Computer Science");
  const [files, setFiles] = useState([{ id: "main", name: "main.js", content: "// Start coding here\nconsole.log('Hello, world!');", folder: "" }]);
  const [activeFileId, setActiveFileId] = useState("main");
  const [stdin, setStdin] = useState("");
  const [output, setOutput] = useState("");
  const [theme, setTheme] = useState("dark");
  const [notice, setNotice] = useState("");
  const [fullScreen, setFullScreen] = useState(false);
  const workerRef = useRef(null);

  const ownedProjects = projects.filter((project) => project.ownerId === ownerKey);
  const activeFile = files.find((file) => file.id === activeFileId) || files[0];

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!activeFileId) return;
      setProjects((current) => current.some((item) => item.id === selectedId)
        ? current.map((item) => item.id === selectedId ? { ...item, name: projectName, language, className, subject, files, updatedAt: new Date().toISOString(), revisions: [...(item.revisions || []).slice(-9), { at: new Date().toISOString(), files }] } : item)
        : selectedId ? current : current);
    }, 900);
    return () => clearTimeout(timer);
  }, [projectName, language, className, subject, files, selectedId, activeFileId]);

  useEffect(() => {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  }, [projects]);

  useEffect(() => () => workerRef.current?.terminate(), []);

  function createProject() {
    const id = `project-${Date.now()}`;
    const lang = LANGUAGES.find((item) => item[0] === language);
    const nextFiles = [{ id: `file-${Date.now()}`, name: `main.${lang?.[2] || "txt"}`, content: "", folder: "" }];
    const project = { id, ownerId: ownerKey, ownerName: role === "student" ? student?.name : teacher?.name, role, name: "Untitled project", language, className, subject, files: nextFiles, revisions: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    setProjects((current) => [project, ...current]);
    setSelectedId(id);
    setProjectName(project.name);
    setFiles(nextFiles);
    setActiveFileId(nextFiles[0].id);
  }

  function openProject(project) {
    setSelectedId(project.id);
    setProjectName(project.name);
    setLanguage(project.language);
    setClassName(project.className || availableClasses[0] || "");
    setSubject(project.subject || subject);
    setFiles(project.files?.length ? project.files : [{ id: "main", name: "main.txt", content: "", folder: "" }]);
    setActiveFileId(project.files?.[0]?.id || "main");
  }

  function saveProject(showNotice = true) {
    const now = new Date().toISOString();
    const existing = projects.find((item) => item.id === selectedId);
    const project = existing
      ? { ...existing, name: projectName, language, className, subject, files, updatedAt: now, revisions: [...(existing.revisions || []).slice(-19), { at: now, files }] }
      : { id: selectedId || `project-${Date.now()}`, ownerId: ownerKey, ownerName: role === "student" ? student?.name : teacher?.name, role, name: projectName, language, className, subject, files, revisions: [], createdAt: now, updatedAt: now };
    setProjects((current) => [project, ...current.filter((item) => item.id !== project.id)]);
    setSelectedId(project.id);
    if (showNotice) setNotice("Project saved to your profile.");
  }

  function addFile() {
    const name = window.prompt("File name", `file-${files.length + 1}.txt`);
    if (!name) return;
    const next = { id: `file-${Date.now()}`, name: name.trim(), content: "", folder: "" };
    setFiles((current) => [...current, next]);
    setActiveFileId(next.id);
  }

  function runCode() {
    setOutput("");
    const content = activeFile?.content || "";
    if (language === "html") {
      setOutput(content);
      return;
    }
    if (language === "javascript" || language === "typescript") {
      if (workerRef.current) workerRef.current.terminate();
      const source = language === "typescript"
        ? content.replace(/:\s*([A-Za-z][A-Za-z0-9[\]|? ]*)/g, "")
        : content;
      const worker = new Worker(URL.createObjectURL(new Blob([`
        const send=(type,text)=>postMessage({type,text:String(text)});
        console.log=(...args)=>send("log",args.join(" "));
        console.error=(...args)=>send("error",args.join(" "));
        console.warn=(...args)=>send("warn",args.join(" "));
        onmessage=(event)=>{
          try { (new Function(event.data.code))(); send("done","Execution completed."); }
          catch(error){ send("error",error.name+": "+error.message); }
        };
      `], { type: "text/javascript" })));
      workerRef.current = worker;
      const timer = setTimeout(() => {
        worker.terminate();
        setOutput((value) => `${value}\nExecution stopped: 5-second limit reached.`);
      }, 5000);
      worker.onmessage = (event) => {
        if (event.data.type === "done") clearTimeout(timer);
        setOutput((value) => `${value}${value ? "\n" : ""}${event.data.text}`);
      };
      worker.postMessage({ code: source });
      return;
    }
    setOutput(`${LANGUAGES.find((item) => item[0] === language)?.[1]} execution requires a server-side Judge0-compatible engine. Configure code execution before production use.`);
  }

  function exportProject() {
    files.forEach((file) => downloadText(file.name, file.content));
  }

  return (
    <div className={`compiler-page ${fullScreen ? "compiler-fullscreen" : ""}`}>
      <div className="page-heading"><div><span className="eyebrow">{role === "teacher" ? "TEACHER APP · CODING" : "STUDENT APP · CODING"}</span><h1>Online Compiler</h1><p>Classwise projects, autosave, revisions, and coding assignments.</p></div><span className="demo-label">LOCAL WORKSPACE</span></div>
      {notice && <p className="learning-notice">{notice}</p>}
      <div className="compiler-layout">
        <aside className="compiler-sidebar">
          <div className="compiler-sidebar-heading"><strong>My Projects</strong><button aria-label="Create project" onClick={createProject}><Plus size={15} /></button></div>
          {ownedProjects.map((project) => <button key={project.id} className={`compiler-project${project.id === selectedId ? " active" : ""}`} onClick={() => openProject(project)}><span><strong>{project.name}</strong><small>{project.language} · {project.updatedAt ? new Date(project.updatedAt).toLocaleDateString() : "New"}</small></span><ChevronRight size={14} /></button>)}
          {!ownedProjects.length && <p className="learning-empty">Create a project to start coding.</p>}
        </aside>
        <section className="compiler-workspace">
          <div className="compiler-toolbar">
            <input value={projectName} onChange={(event) => setProjectName(event.target.value)} aria-label="Project name" />
            <select value={language} onChange={(event) => setLanguage(event.target.value)}>{LANGUAGES.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
            <select value={className} onChange={(event) => setClassName(event.target.value)}>{availableClasses.map((name) => <option key={name}>{name}</option>)}</select>
            <select value={subject} onChange={(event) => setSubject(event.target.value)}>{[...new Set(subjects.flatMap((item) => item.subjects || [])).add(subject)].map((name) => <option key={name}>{name}</option>)}</select>
            <button onClick={() => saveProject(true)} title="Save project"><Save size={15} /></button>
            <button onClick={() => setTheme((value) => value === "dark" ? "light" : "dark")} title="Toggle theme"><Moon size={15} /></button>
            <button onClick={() => setFullScreen((value) => !value)} title="Full screen"><Maximize2 size={15} /></button>
          </div>
          <div className="compiler-editor-grid">
            <aside className="compiler-files"><div><strong>Files</strong><button aria-label="Add file" onClick={addFile}><Plus size={13} /></button></div>{files.map((file) => <button key={file.id} className={file.id === activeFileId ? "active" : ""} onClick={() => setActiveFileId(file.id)}><FileCode2 size={13} /><span>{file.name}</span></button>)}</aside>
            <textarea className={`compiler-editor compiler-editor-${theme}`} value={activeFile?.content || ""} onChange={(event) => setFiles((current) => current.map((file) => file.id === activeFileId ? { ...file, content: event.target.value } : file))} spellCheck="false" aria-label="Code editor" />
          </div>
          <div className="compiler-console">
            <label>Custom input<textarea value={stdin} onChange={(event) => setStdin(event.target.value)} rows={3} /></label>
            <div className="compiler-output"><div><strong>Output</strong><button onClick={runCode}><Play size={14} />Run</button></div>{language === "html" ? <iframe className="compiler-html-preview" sandbox="" srcDoc={output} title="HTML preview" /> : <pre>{output || "No output yet."}</pre>}</div>
          </div>
          <div className="compiler-actions"><button onClick={exportProject}><Download size={14} />Export files</button>{role === "teacher" && <button onClick={() => setNotice("Assignment sharing will publish this project to the selected class and subject.")}><Upload size={14} />Share with class</button>}<span><History size={13} />Autosave active · latest revision retained locally</span></div>
        </section>
      </div>
    </div>
  );
}

function YouTubeStatsFormat(value) {
  const number = Number(value || 0);
  if (number >= 1000000) return `${(number / 1000000).toFixed(1)}M`;
  if (number >= 1000) return `${(number / 1000).toFixed(1)}K`;
  return String(number);
}

function scoreYouTubeVideo(video, subject) {
  const text = `${video.snippet?.title || ""} ${video.snippet?.description || ""}`.toLowerCase();
  const terms = subject.toLowerCase().split(/[^a-z0-9]+/).filter((term) => term.length > 2);
  const relevance = terms.filter((term) => text.includes(term)).length / Math.max(1, terms.length);
  if (relevance < 0.35) return null;
  const views = Number(video.statistics?.viewCount || 0);
  const likes = Number(video.statistics?.likeCount || 0);
  const comments = Number(video.statistics?.commentCount || 0);
  const subscribers = Number(video.channelStatistics?.subscriberCount || 0);
  const score = relevance * 100 + Math.log10(views + 1) * 4 + Math.log10(likes + 1) * 3 + Math.log10(comments + 1) * 2 + Math.log10(subscribers + 1);
  return score;
}

export function VideoLectures({ role, student, teacher, classes = [], subjects = [], auth }) {
  const availableClasses = role === "student" ? (student?.className ? [student.className] : classes) : (teacher?.classNames?.length ? teacher.classNames : classes);
  const availableSubjects = useMemo(() => {
    const names = subjects.flatMap((item) => item.subjects || []);
    return [...new Set(names)].filter(Boolean);
  }, [subjects]);
  const [lectures, setLectures] = useState(() => readKey(LECTURES_KEY, []));
  const [history, setHistory] = useState(() => readKey(HISTORY_KEY, []));
  const [settings, setSettings] = useState(() => readKey(SETTINGS_KEY, { youtubeEnabled: true, approvalRequired: true }));
  const [className, setClassName] = useState(availableClasses[0] || "");
  const [subject, setSubject] = useState(availableSubjects[0] || "Mathematics");
  const [searchTerm, setSearchTerm] = useState("");
  const [recommended, setRecommended] = useState([]);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [topic, setTopic] = useState("");
  const [videoUrl, setVideoUrl] = useState("");

  useEffect(() => localStorage.setItem(LECTURES_KEY, JSON.stringify(lectures)), [lectures]);
  useEffect(() => localStorage.setItem(HISTORY_KEY, JSON.stringify(history)), [history]);
  useEffect(() => localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)), [settings]);

  const visibleLectures = lectures.filter((lecture) =>
    (role === "student" ? lecture.status === "Approved" && lecture.className === student?.className : true)
    && (!subject || lecture.subject === subject)
  );

  function addLecture(event) {
    event.preventDefault();
    if (!title.trim() || !videoUrl.trim()) return;
    const lecture = { id: `lecture-${Date.now()}`, title: title.trim(), description: description.trim(), topic: topic.trim(), subject, className, videoUrl: videoUrl.trim(), status: role === "teacher" && settings.approvalRequired ? "Pending" : "Approved", teacherId: teacher?.id, teacherName: teacher?.name, createdAt: new Date().toISOString() };
    setLectures((current) => [lecture, ...current]);
    setTitle("");
    setDescription("");
    setTopic("");
    setVideoUrl("");
    setNotice(role === "teacher" && settings.approvalRequired ? "Lecture submitted for administrator approval." : "Lecture published.");
  }

  function watchLecture(id) {
    setHistory((current) => [{ id, watchedAt: new Date().toISOString() }, ...current.filter((item) => item.id !== id)].slice(0, 50));
  }

  async function searchYouTube(event) {
    event.preventDefault();
    setNotice("");
    setRecommended([]);
    if (!settings.youtubeEnabled) {
      setNotice("YouTube recommendations are disabled.");
      return;
    }
    const key = import.meta.env.VITE_YOUTUBE_API_KEY;
    if (!key) {
      setNotice("YouTube Data API is not configured. Set VITE_YOUTUBE_API_KEY to enable approved recommendations.");
      return;
    }
    if (!searchTerm.trim()) return;
    setSearching(true);
    try {
      const query = `${subject} ${searchTerm.trim()} educational lesson`;
      const searchResponse = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&safeSearch=strict&maxResults=10&q=${encodeURIComponent(query)}&key=${encodeURIComponent(key)}`);
      if (!searchResponse.ok) throw new Error(`YouTube search failed (${searchResponse.status}).`);
      const searchData = await searchResponse.json();
      const ids = (searchData.items || []).map((item) => item.id.videoId).filter(Boolean).join(",");
      if (!ids) return;
      const detailsResponse = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${ids}&key=${encodeURIComponent(key)}`);
      if (!detailsResponse.ok) throw new Error(`YouTube video details failed (${detailsResponse.status}).`);
      const detailsData = await detailsResponse.json();
      const channelIds = [...new Set((detailsData.items || []).map((item) => item.snippet.channelId).filter(Boolean))].join(",");
      let channelStats = {};
      if (channelIds) {
        const channelsResponse = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=statistics&id=${channelIds}&key=${encodeURIComponent(key)}`);
        if (channelsResponse.ok) {
          const channelsData = await channelsResponse.json();
          channelStats = Object.fromEntries((channelsData.items || []).map((item) => [item.id, item.statistics || {}]));
        }
      }
      const ranked = (detailsData.items || []).map((video) => {
        const channelStatistics = channelStats[video.snippet.channelId] || {};
        const score = scoreYouTubeVideo({ ...video, channelStatistics }, `${subject} ${searchTerm}`);
        return score ? { ...video, channelStatistics, score } : null;
      }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 3);
      setRecommended(ranked);
      if (!ranked.length) setNotice("No sufficiently relevant educational videos met the quality criteria.");
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="video-page">
      <div className="page-heading"><div><span className="eyebrow">{role === "teacher" ? "TEACHER APP · MEDIA" : "STUDENT APP · MEDIA"}</span><h1>Video Lectures</h1><p>Class-wise and subject-wise educational video library.</p></div>{role === "student" && <span className="demo-label">AUTHORIZED CONTENT</span>}</div>
      <div className="learning-filters"><label>Class<select value={className} onChange={(event) => setClassName(event.target.value)}>{availableClasses.map((name) => <option key={name}>{name}</option>)}</select></label><label>Subject<select value={subject} onChange={(event) => setSubject(event.target.value)}>{availableSubjects.map((name) => <option key={name}>{name}</option>)}</select></label></div>
      {role === "teacher" && <form className="lecture-upload panel" onSubmit={addLecture}><div className="panel-heading"><div><h2>Publish a lecture</h2><p>Attach a hosted MP4 or lecture URL.</p></div><Upload size={18} /></div><div className="learning-form-grid"><label>Title<input value={title} onChange={(event) => setTitle(event.target.value)} required /></label><label>Chapter / topic<input value={topic} onChange={(event) => setTopic(event.target.value)} /></label><label className="learning-wide">Video URL<input type="url" value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} required placeholder="https://..." /></label><label className="learning-wide">Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={3} /></label></div><button className="primary-button" type="submit">Publish to assigned students</button></form>}
      {role === "admin" && <section className="panel learning-admin-settings"><div className="panel-heading"><div><h2>Video approval controls</h2><p>Manage YouTube recommendations and teacher-provided content.</p></div></div><label><input type="checkbox" checked={settings.youtubeEnabled} onChange={(event) => setSettings((current) => ({ ...current, youtubeEnabled: event.target.checked }))} />Enable YouTube recommendations</label><label><input type="checkbox" checked={settings.approvalRequired} onChange={(event) => setSettings((current) => ({ ...current, approvalRequired: event.target.checked }))} />Require approval before teacher lectures are published</label></section>}
      {notice && <p className="learning-notice">{notice}</p>}
      <section className="panel learning-library"><div className="panel-heading"><div><h2>Teacher-provided videos</h2><p>{className} · {subject}</p></div></div><div className="video-card-grid">{visibleLectures.map((lecture) => <article className="video-card" key={lecture.id}><div className="video-placeholder"><Video size={28} /><span>{lecture.topic || lecture.subject}</span></div><div><span className={`exam-badge`}>{lecture.status}</span><h3>{lecture.title}</h3><p>{lecture.description || "No description provided."}</p><small>{lecture.teacherName || "Assigned teacher"} · {lecture.className} · {lecture.subject}</small><a href={lecture.videoUrl} target="_blank" rel="noreferrer" onClick={() => watchLecture(lecture.id)}>Watch video <ExternalLink size={13} /></a>{role === "teacher" && <button onClick={() => setLectures((current) => current.filter((item) => item.id !== lecture.id))}><Trash2 size={13} />Remove</button>}{role === "admin" && lecture.status === "Pending" && <button onClick={() => setLectures((current) => current.map((item) => item.id === lecture.id ? { ...item, status: "Approved" } : item))}>Approve</button>}</div></article>)}</div>{!visibleLectures.length && <p className="learning-empty">No teacher-provided lectures are available for this subject.</p>}</section>
      {role === "student" && <><section className="panel youtube-search"><div className="panel-heading"><div><h2>Recommended YouTube videos</h2><p>The module returns only the top three relevant approved results.</p></div></div><form onSubmit={searchYouTube}><Search size={15} /><input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder={`Search ${subject} topics`} /><button type="submit" disabled={searching}>{searching ? "Searching…" : "Search"}</button></form><div className="video-card-grid youtube-results">{recommended.map((video) => <article className="video-card" key={video.id}><img src={video.snippet?.thumbnails?.medium?.url || video.snippet?.thumbnails?.default?.url} alt="" /><div><h3>{video.snippet?.title}</h3><p>{video.snippet?.channelTitle}</p><small>{YouTubeStatsFormat(video.statistics?.viewCount)} views · {YouTubeStatsFormat(video.statistics?.likeCount)} likes · {YouTubeStatsFormat(video.statistics?.commentCount)} comments · {YouTubeStatsFormat(video.channelStatistics?.subscriberCount)} subscribers</small><p>{video.snippet?.description?.slice(0, 180)}</p><a href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noreferrer" onClick={() => watchLecture(video.id)}>Watch video <ExternalLink size={13} /></a></div></article>)}</div></section></>}
      {role === "student" && history.length > 0 && <section className="panel learning-history"><div className="panel-heading"><div><h2>Recently watched</h2><p>Continue learning from your history.</p></div><Bookmark size={17} /></div><div>{history.slice(0, 8).map((item) => <span key={item.id}>{item.id}<small>{new Date(item.watchedAt).toLocaleString()}</small></span>)}</div></section>}
    </div>
  );
}
