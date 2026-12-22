import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  BookMarked,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Highlighter,
  LibraryBig,
  Search,
  Type,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { studentEducationProfile, textbookCatalog } from "./digitalLibraryData.js";

const READING_PROGRESS_KEY = "rakini.digital-library.progress";
const BOOKMARKS_KEY = "rakini.digital-library.bookmarks";
const HIGHLIGHTS_KEY = "rakini.digital-library.highlights";

function readSavedObject(key) {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : {};
  } catch (error) {
    console.error(`Could not restore ${key}.`, error);
    return {};
  }
}

async function createPdf(title, paragraphs) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF();
  let y = 18;
  pdf.setFontSize(18);
  pdf.text(title, 15, y);
  y += 14;
  pdf.setFontSize(11);
  for (const paragraph of paragraphs) {
    const lines = pdf.splitTextToSize(paragraph, 180);
    if (y + lines.length * 6 > 280) {
      pdf.addPage();
      y = 18;
    }
    pdf.text(lines, 15, y);
    y += lines.length * 6 + 8;
  }
  pdf.save(`${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`);
}

function BookReader({ book, progress, onProgress, onBack, onOpenNotebook }) {
  const savedProgress = progress[book.id] || {};
  const [chapterIndex, setChapterIndex] = useState(savedProgress.chapterIndex || 0);
  const [pageIndex, setPageIndex] = useState(savedProgress.pageIndex || 0);
  const [mode, setMode] = useState("book");
  const [zoom, setZoom] = useState(100);
  const [readerSearch, setReaderSearch] = useState("");
  const [personalNote, setPersonalNote] = useState("");
  const [noteStatus, setNoteStatus] = useState("Saved on this device");
  const [bookmarks, setBookmarks] = useState({});
  const [highlights, setHighlights] = useState({});
  const [downloadMessage, setDownloadMessage] = useState("");
  const chapter = book.chapters[chapterIndex];
  const page = chapter.pages[pageIndex];
  const pageKey = `${chapterIndex}:${pageIndex}`;
  const noteKey = `rakini.digital-book.note.${book.id}.${chapterIndex}`;
  const bookmarked = Boolean(bookmarks[book.id]?.includes(pageKey));
  const highlighted = Boolean(highlights[book.id]?.includes(pageKey));

  useEffect(() => {
    const storedBookmarks = readSavedObject(BOOKMARKS_KEY);
    const storedHighlights = readSavedObject(HIGHLIGHTS_KEY);
    setBookmarks(storedBookmarks);
    setHighlights(storedHighlights);
  }, [book.id]);

  useEffect(() => {
    try {
      setPersonalNote(localStorage.getItem(noteKey) || "");
    } catch (error) {
      console.error("Could not restore this reading note.", error);
      setNoteStatus("Could not load the saved note");
    }
  }, [noteKey]);

  function saveProgress(nextChapter, nextPage) {
    const value = { chapterIndex: nextChapter, pageIndex: nextPage, updatedAt: new Date().toISOString() };
    onProgress(book.id, value);
  }

  function selectChapter(index) {
    setChapterIndex(index);
    setPageIndex(0);
    saveProgress(index, 0);
  }

  function selectPage(index) {
    setPageIndex(index);
    saveProgress(chapterIndex, index);
  }

  function toggleSavedPage(kind, setItems, currentItems, storageKey) {
    const nextForBook = currentItems[book.id] || [];
    const nextItems = nextForBook.includes(pageKey)
      ? nextForBook.filter((item) => item !== pageKey)
      : [...nextForBook, pageKey];
    const updated = { ...currentItems, [book.id]: nextItems };
    setItems(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch (error) {
      console.error(`Could not save this ${kind}.`, error);
      setDownloadMessage(`Could not save the ${kind} on this device.`);
    }
  }

  function updatePersonalNote(value) {
    setPersonalNote(value);
    try {
      localStorage.setItem(noteKey, value);
      setNoteStatus("Saved automatically");
    } catch (error) {
      console.error("Could not save the reading note.", error);
      setNoteStatus("Save failed; copy your note before leaving");
    }
  }

  async function downloadBook() {
    if (!book.downloadAllowed) return;
    const paragraphs = book.chapters.flatMap((item) => [
      item.title,
      ...item.pages.flatMap((chapterPage) => [chapterPage.heading, ...chapterPage.content]),
    ]);
    try {
      await createPdf(book.title, paragraphs);
      setDownloadMessage("A sample PDF copy was downloaded.");
    } catch (error) {
      console.error("Could not export this book.", error);
      setDownloadMessage("The PDF could not be generated. Try again.");
    }
  }

  async function downloadPersonalNotes() {
    if (!personalNote.trim()) {
      setDownloadMessage("Add a personal note before exporting it.");
      return;
    }
    try {
      await createPdf(`${book.subject} personal notes`, [chapter.title, personalNote]);
      setDownloadMessage("Your personal notes were downloaded as a PDF.");
    } catch (error) {
      console.error("Could not export personal reading notes.", error);
      setDownloadMessage("Your notes could not be exported.");
    }
  }

  const query = readerSearch.trim().toLowerCase();
  const searchResults = query
    ? book.chapters.flatMap((item, index) => {
      const matches = [item.title, ...item.topics, ...item.pages.flatMap((chapterPage) => [chapterPage.heading, ...chapterPage.content])]
        .some((value) => value.toLowerCase().includes(query));
      return matches ? [{ title: item.title, index }] : [];
    })
    : [];

  return (
    <div className="book-reader-page">
      <div className="book-reader-heading">
        <button className="secondary-button" onClick={onBack}><ArrowLeft size={15} />Library</button>
        <div className="reader-book-title"><span className="eyebrow">{book.board} · {book.className} · {book.academicYear}</span><h1>{book.title}</h1><p>{book.subject} · {book.semester} · {book.syllabus}</p></div>
        <div className="reader-actions">
          <button className="secondary-button" onClick={() => onOpenNotebook(book.subject)}><BookOpen size={14} />My notes</button>
          {book.downloadAllowed
            ? <button className="primary-button" onClick={downloadBook}><Download size={14} />Download PDF</button>
            : <span className="download-restricted">Download restricted</span>}
        </div>
      </div>
      <div className="book-reader-layout">
        <aside className="panel book-toc">
          <div className="book-toc-header"><span><LibraryBig size={15} />Contents</span><span>{book.chapters.length} chapters</span></div>
          <div className="book-toc-list">
            {book.chapters.map((item, index) => {
              const matches = !query || [item.title, ...item.topics, ...item.pages.flatMap((chapterPage) => [chapterPage.heading, ...chapterPage.content])]
                .some((value) => value.toLowerCase().includes(query));
              if (!matches) return null;
              return <button key={item.title} className={`toc-chapter${chapterIndex === index ? " toc-active" : ""}`} onClick={() => selectChapter(index)}><span>{String(index + 1).padStart(2, "0")}</span><span>{item.title}<small>{item.topics.join(" · ")}</small></span><ChevronRight size={14} /></button>;
            })}
            {query && searchResults.length === 0 && <p className="toc-no-results">No matching chapters or topics.</p>}
          </div>
          <div className="reader-progress-saved"><Check size={13} />Reading progress saved on this device</div>
        </aside>

        <main className="book-reader-main">
          <div className="book-controls">
            <label className="book-search"><Search size={14} /><input value={readerSearch} onChange={(event) => setReaderSearch(event.target.value)} placeholder="Search chapters and text..." aria-label="Search book content" /></label>
            <div className="reader-mode-toggle">
              <button className={mode === "book" ? "reader-mode-active" : ""} onClick={() => setMode("book")}><BookOpen size={13} />Book view</button>
              <button className={mode === "pdf" ? "reader-mode-active" : ""} onClick={() => setMode("pdf")}><FileText size={13} />PDF preview</button>
            </div>
          </div>
          {query && <div className="reader-search-results"><Search size={13} />{searchResults.length} matching chapter{searchResults.length === 1 ? "" : "s"} · Select a result in the contents panel.</div>}
          <article className={`book-page book-page-${mode}${highlighted ? " book-page-highlighted" : ""}`} style={{ fontSize: `${Math.round(10 * zoom / 100)}px` }}>
            <div className="book-page-meta"><span>{book.subject.toUpperCase()}</span><span>{String(chapterIndex + 1).padStart(2, "0")} / {String(book.chapters.length).padStart(2, "0")}</span></div>
            <h2>{chapter.title}</h2>
            <h3>{page.heading}</h3>
            {page.content.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            <div className="book-page-topics"><strong>In this section</strong>{chapter.topics.map((topic) => <span key={topic}>{topic}</span>)}</div>
            <div className="book-page-number">Page {pageIndex + 1} · {book.title}</div>
          </article>
          <div className="reader-navigation">
            <button className="secondary-button" disabled={pageIndex === 0 && chapterIndex === 0} onClick={() => {
              if (pageIndex > 0) selectPage(pageIndex - 1);
              else selectChapter(chapterIndex - 1);
            }}><ChevronLeft size={14} />Previous</button>
            <span>Chapter {chapterIndex + 1}, page {pageIndex + 1} of {chapter.pages.length}</span>
            <button className="secondary-button" disabled={pageIndex >= chapter.pages.length - 1 && chapterIndex >= book.chapters.length - 1} onClick={() => {
              if (pageIndex < chapter.pages.length - 1) selectPage(pageIndex + 1);
              else selectChapter(chapterIndex + 1);
            }}>Next<ChevronRight size={14} /></button>
          </div>

          <div className="reader-tools">
            <div className="reader-tool-group">
              <button className={bookmarked ? "reader-tool-saved" : ""} onClick={() => toggleSavedPage("bookmark", setBookmarks, bookmarks, BOOKMARKS_KEY)}><Bookmark size={14} />{bookmarked ? "Bookmarked" : "Bookmark page"}</button>
              <button className={highlighted ? "reader-tool-saved" : ""} onClick={() => toggleSavedPage("highlight", setHighlights, highlights, HIGHLIGHTS_KEY)}><Highlighter size={14} />{highlighted ? "Highlighted" : "Highlight page"}</button>
              <span className="reader-zoom-controls"><button aria-label="Decrease text size" onClick={() => setZoom(Math.max(80, zoom - 10))}><ZoomOut size={14} /></button><span>{zoom}%</span><button aria-label="Increase text size" onClick={() => setZoom(Math.min(140, zoom + 10))}><ZoomIn size={14} /></button></span>
            </div>
            <div className="personal-reading-notes">
              <div><span><Type size={14} />My notes · {chapter.title}</span><small>{noteStatus}</small></div>
              <textarea value={personalNote} onChange={(event) => updatePersonalNote(event.target.value)} placeholder="Write a note about this chapter. It saves on this device as you type..." />
              <button className="text-button" onClick={downloadPersonalNotes}><Download size={13} />Download my notes as PDF</button>
            </div>
            {downloadMessage && <p className="book-download-message" role="status">{downloadMessage}</p>}
          </div>
          <p className="reader-demo-note">Sample learning content for preview · Not an official textbook or board publication.</p>
        </main>
      </div>
    </div>
  );
}

export function StudentDigitalLibrary({ teacherResources = [], onOpenNotebook }) {
  const [selectedBook, setSelectedBook] = useState(null);
  const [collection, setCollection] = useState("All books");
  const [search, setSearch] = useState("");
  const [progress, setProgress] = useState({});
  const [progressReady, setProgressReady] = useState(false);

  useEffect(() => {
    setProgress(readSavedObject(READING_PROGRESS_KEY));
    setProgressReady(true);
  }, []);

  const books = useMemo(() => [
    ...textbookCatalog,
    ...teacherResources.map((resource) => ({
      ...resource,
      chapters: resource.chapters?.length ? resource.chapters : [{
        title: "Assigned material",
        topics: [resource.subject],
        pages: [{ heading: resource.title, content: [`Your teacher assigned ${resource.fileName || "this learning resource"} for ${resource.subject}.`, "The original uploaded file is not connected in this demo. This sample page previews the student reading experience."] }],
      }],
    })),
  ], [teacherResources]);

  const assignedBooks = books.filter((book) => (
    book.board === studentEducationProfile.board
    && book.className === studentEducationProfile.className
    && book.academicYear === studentEducationProfile.academicYear
  ));
  const visibleBooks = assignedBooks.filter((book) => {
    const isTeacherResource = book.source === "Teacher-assigned";
    if (collection === "Textbooks" && isTeacherResource) return false;
    if (collection === "Teacher materials" && !isTeacherResource) return false;
    const term = search.trim().toLowerCase();
    if (!term) return true;
    const searchable = [
      book.title, book.subject, book.board, book.className, book.semester,
      ...book.chapters.flatMap((chapter) => [chapter.title, ...chapter.topics, ...chapter.pages.flatMap((page) => [page.heading, ...page.content])]),
    ].join(" ").toLowerCase();
    return searchable.includes(term);
  });

  function saveProgress(bookId, value) {
    const updated = { ...progress, [bookId]: value };
    setProgress(updated);
    try {
      localStorage.setItem(READING_PROGRESS_KEY, JSON.stringify(updated));
    } catch (error) {
      console.error("Could not save digital book reading progress.", error);
    }
  }

  if (selectedBook) {
    return (
      <BookReader
        key={selectedBook.id}
        book={selectedBook}
        progress={progressReady ? progress : {}}
        onProgress={saveProgress}
        onBack={() => setSelectedBook(null)}
        onOpenNotebook={onOpenNotebook}
      />
    );
  }

  const totalBookmarked = Object.values(readSavedObject(BOOKMARKS_KEY)).reduce((count, items) => count + items.length, 0);
  const lastReadBook = assignedBooks.find((book) => progress[book.id]);

  return (
    <div className="digital-library-page">
      <div className="page-heading">
        <div><span className="eyebrow">RAKINI STUDENT APP · YOUR LIBRARY</span><h1>Digital Books</h1><p>Board-matched textbooks and teacher-assigned study materials.</p></div>
        <div className="student-board-badge"><LibraryBig size={16} /><span><strong>{studentEducationProfile.board}</strong><small>{studentEducationProfile.className} · {studentEducationProfile.academicYear}</small></span><ChevronDown size={14} /></div>
      </div>
      <section className="digital-library-summary">
        <article><span className="library-summary-icon library-summary-purple"><BookOpen size={17} /></span><span><strong>{assignedBooks.length}</strong><small>Books for your board &amp; class</small></span></article>
        <article><span className="library-summary-icon library-summary-blue"><Bookmark size={17} /></span><span><strong>{totalBookmarked}</strong><small>Saved page bookmarks</small></span></article>
        <article><span className="library-summary-icon library-summary-green"><Check size={17} /></span><span><strong>{lastReadBook ? progress[lastReadBook.id].updatedAt ? new Date(progress[lastReadBook.id].updatedAt).toLocaleDateString() : "Continue" : "Ready"}</strong><small>{lastReadBook ? "Last reading session" : "Reading progress is saved"}</small></span></article>
      </section>
      {lastReadBook && <button className="continue-reading-banner" onClick={() => setSelectedBook(lastReadBook)}><span className="continue-book-icon"><BookOpen size={17} /></span><span><strong>Continue reading · {lastReadBook.title}</strong><small>{lastReadBook.chapters[progress[lastReadBook.id].chapterIndex]?.title} · Page {(progress[lastReadBook.id].pageIndex || 0) + 1}</small></span><span>Continue <ArrowRight size={14} /></span></button>}
      <div className="digital-library-toolbar">
        <div className="library-tabs">{["All books", "Textbooks", "Teacher materials"].map((item) => <button key={item} className={collection === item ? "library-tab-active" : ""} onClick={() => setCollection(item)}>{item}</button>)}</div>
        <label className="library-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search books, chapters, topics..." aria-label="Search digital books and chapter content" /></label>
      </div>
      <div className="digital-book-grid">
        {visibleBooks.map((book, index) => {
          const reading = progress[book.id];
          return (
            <article className="digital-book-card" key={book.id}>
              <div className={`book-cover book-cover-${index % 5}`}><span>{book.source === "Teacher-assigned" ? "TEACHER MATERIAL" : book.board.toUpperCase()}</span><BookOpen size={27} /><strong>{book.subject}</strong><small>{book.className} · {book.semester}</small></div>
              <div className="digital-book-card-body"><div className="digital-book-card-title"><h2>{book.title}</h2>{book.source === "Teacher-assigned" && <span className="assigned-tag">ASSIGNED</span>}</div><p>{book.board} · {book.academicYear}</p><div className="book-card-meta"><span><FileText size={13} />{book.chapters.length} chapters</span><span>{book.downloadAllowed ? "PDF available" : "Online reading"}</span></div><div className="book-card-footer"><span>{reading ? `Last read: ${book.chapters[reading.chapterIndex]?.title || "Chapter 1"}` : "Not started"}</span><button onClick={() => setSelectedBook(book)}>{reading ? "Continue" : "Read book"}<ArrowRight size={13} /></button></div></div>
            </article>
          );
        })}
        {!visibleBooks.length && <div className="digital-library-empty"><BookOpen size={22} /><strong>No matching books</strong><span>Try a different search, or check with your teacher for assigned resources.</span></div>}
      </div>
      <p className="library-scope-note">Books are filtered to your sample student profile. The catalog contains original preview text, not official or licensed board textbooks.</p>
    </div>
  );
}

const boardOptions = ["Maharashtra State Board", "CBSE", "ICSE", "Other"];
const classOptions = ["Class 8", "Class 9", "Class 10", "Class 11", "Class 12", "BCA · Semester 1", "BCA · Semester 2"];

export function TeacherDigitalLibrary({ resources, onAddResource }) {
  const [title, setTitle] = useState("");
  const [board, setBoard] = useState("Maharashtra State Board");
  const [className, setClassName] = useState("Class 10");
  const [subject, setSubject] = useState("Mathematics");
  const [semester, setSemester] = useState("Semester 1");
  const [fileName, setFileName] = useState("");
  const [downloadAllowed, setDownloadAllowed] = useState(false);
  const [permissionConfirmed, setPermissionConfirmed] = useState(false);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");

  function submit(event) {
    event.preventDefault();
    const resourceTitle = title.trim();
    const resourceSubject = subject.trim();
    if (!resourceTitle || !resourceSubject) {
      setStatus("Enter a resource title and subject before assigning.");
      return;
    }
    if (!fileName || !permissionConfirmed) return;
    onAddResource({
      id: `teacher-resource-${Date.now()}`,
      title: resourceTitle,
      board,
      className,
      academicYear: studentEducationProfile.academicYear,
      semester,
      subject: resourceSubject,
      syllabus: "Teacher-assigned reference",
      source: "Teacher-assigned",
      fileName,
      downloadAllowed,
    });
    setStatus(`${resourceTitle} assigned to ${board} · ${className} students.`);
    setTitle("");
    setFileName("");
    setPermissionConfirmed(false);
  }

  const filteredResources = resources.filter((resource) => `${resource.title} ${resource.board} ${resource.className} ${resource.subject}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="teacher-library-page">
      <div className="page-heading">
        <div><span className="eyebrow">RAKINI TEACHER APP · LEARNING RESOURCES</span><h1>Digital Books</h1><p>Assign board- and class-specific books and supplementary materials.</p></div>
      </div>
      <div className="teacher-library-grid">
        <section className="panel resource-upload-panel">
          <div className="panel-heading"><div><h2>Upload and assign a resource</h2><p>Choose the student board, class, subject, and file access.</p></div><span className="demo-label">DEMO</span></div>
          <form onSubmit={submit}>
            <label htmlFor="resource-title">Resource title</label>
            <input id="resource-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Algebra revision pack" required />
            <div className="resource-form-row">
              <div><label htmlFor="resource-board">Education board</label><select id="resource-board" value={board} onChange={(event) => setBoard(event.target.value)}>{boardOptions.map((option) => <option key={option}>{option}</option>)}</select></div>
              <div><label htmlFor="resource-class">Class / course</label><select id="resource-class" value={className} onChange={(event) => setClassName(event.target.value)}>{classOptions.map((option) => <option key={option}>{option}</option>)}</select></div>
            </div>
            <div className="resource-form-row">
              <div><label htmlFor="resource-subject">Subject</label><input id="resource-subject" value={subject} onChange={(event) => setSubject(event.target.value)} required /></div>
              <div><label htmlFor="resource-semester">Semester / term</label><input id="resource-semester" value={semester} onChange={(event) => setSemester(event.target.value)} /></div>
            </div>
            <label className="resource-file-label" htmlFor="resource-file"><Upload size={15} />{fileName || "Choose a PDF or e-book file"}<input id="resource-file" type="file" accept=".pdf,.epub,application/pdf,application/epub+zip" onChange={(event) => setFileName(event.target.files?.[0]?.name || "")} required /></label>
            <label className="resource-checkbox"><input type="checkbox" checked={downloadAllowed} onChange={(event) => setDownloadAllowed(event.target.checked)} /><span>Students are permitted to download this resource.</span></label>
            <label className="resource-checkbox"><input type="checkbox" checked={permissionConfirmed} onChange={(event) => setPermissionConfirmed(event.target.checked)} required /><span>I have permission to share this material with this class.</span></label>
            <button className="primary-button resource-submit" type="submit"><Upload size={14} />Upload and assign</button>
          </form>
          {status && <p className="resource-status" role="status"><Check size={14} />{status}</p>}
          <p className="resource-demo-note">This preview saves resource metadata only. Files and access permissions are not uploaded to a server.</p>
        </section>
        <section className="panel resource-assignment-panel">
          <div className="panel-heading"><div><h2>Assigned resources</h2><p>Recent materials created by teachers</p></div><label className="resource-search"><Search size={14} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search assignments..." /></label></div>
          <div className="resource-assignment-list">
            {filteredResources.map((resource) => <article key={resource.id}><span className="resource-file-icon"><FileText size={17} /></span><span><strong>{resource.title}</strong><small>{resource.subject} · {resource.board} · {resource.className}</small><small>{resource.fileName} · {resource.downloadAllowed ? "Download permitted" : "Online view only"}</small></span><span className="resource-assigned-pill">ASSIGNED</span></article>)}
            {!filteredResources.length && <p className="resource-empty">No resources match your search.</p>}
          </div>
          <div className="board-support-note"><BookMarked size={15} /><span>Students only see resources matching their assigned board and class.</span></div>
        </section>
      </div>
    </div>
  );
}
