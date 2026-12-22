import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bold,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  FileText,
  Highlighter,
  Minus,
  Pen,
  Pencil,
  Plus,
  Redo2,
  Save,
  Send,
  Square,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

const BOARD_WIDTH = 1600;
const BOARD_HEIGHT = 900;
const COLORS = ["#292b40", "#675fd2", "#db6559", "#338764", "#dc9844", "#3979bc"];
export const getWhiteboardStorageKey = (sessionId) => `rakini.whiteboard.${sessionId}`;
const TOOLS = [
  { id: "pen", label: "Pen", icon: Pen },
  { id: "pencil", label: "Pencil", icon: Pencil },
  { id: "highlighter", label: "Highlighter", icon: Highlighter },
  { id: "eraser", label: "Eraser", icon: Eraser },
  { id: "text", label: "Text", icon: Type },
  { id: "line", label: "Line", icon: Minus },
  { id: "arrow", label: "Arrow", icon: ArrowRight },
  { id: "rectangle", label: "Rectangle", icon: Square },
];

export async function downloadNotesPdf(pages, title) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "landscape", unit: "px", format: [BOARD_WIDTH, BOARD_HEIGHT] });
  pages.forEach((image, index) => {
    if (index > 0) pdf.addPage([BOARD_WIDTH, BOARD_HEIGHT], "landscape");
    if (image) pdf.addImage(image, "PNG", 0, 0, BOARD_WIDTH, BOARD_HEIGHT);
  });
  pdf.save(`${title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "lecture-notes"}.pdf`);
}

function blankBoard(context, canvas) {
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
}

export default function InteractiveWhiteboard({
  sessionId,
  readOnly = false,
  allowDownload = false,
  title,
  documentLabel = "Lecture notes",
  initialDocument,
  notifyOnRestore = false,
  onPublishNotes,
  onDocumentChange,
}) {
  const canvasRef = useRef(null);
  const uploadRef = useRef(null);
  const pointerRef = useRef(null);
  const undoRef = useRef([]);
  const redoRef = useRef([]);
  const pageImagesRef = useRef({});
  const pageNumberRef = useRef(1);
  const [tool, setTool] = useState("pen");
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(6);
  const [zoom, setZoom] = useState(100);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [textPosition, setTextPosition] = useState(null);
  const [textValue, setTextValue] = useState("");
  const [boldText, setBoldText] = useState(false);
  const [message, setMessage] = useState("");
  const documentChangeRef = useRef(onDocumentChange);
  const initialDocumentRef = useRef(initialDocument);
  const notifyOnRestoreRef = useRef(notifyOnRestore);
  const storageKey = getWhiteboardStorageKey(sessionId);

  useEffect(() => {
    documentChangeRef.current = onDocumentChange;
  }, [onDocumentChange]);

  function drawImage(data) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    blankBoard(context, canvas);
    if (!data) return;
    const image = new Image();
    image.onload = () => context.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.onerror = () => setMessage("A saved whiteboard page could not be opened.");
    image.src = data;
  }

  function persistDocument(nextPages, nextCount, nextPage = pageNumberRef.current) {
    pageImagesRef.current = nextPages;
    pageNumberRef.current = nextPage;
    setPageCount(nextCount);
    setPageNumber(nextPage);
    const updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(storageKey, JSON.stringify({ pages: nextPages, pageCount: nextCount, updatedAt }));
      documentChangeRef.current?.(
        { pageCount: nextCount, updatedAt },
        { pages: nextPages, pageCount: nextCount, updatedAt },
      );
      window.dispatchEvent(new CustomEvent("rakini-notebook-updated", {
        detail: { sessionId, pageCount: nextCount, updatedAt },
      }));
      setMessage(readOnly ? "Live board · updates sync in this browser" : "Saved automatically");
    } catch (error) {
      console.error("Could not save whiteboard to this browser.", error);
      setMessage("Autosave failed. Export your notes to keep a copy.");
    }
  }

  function commitCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return "";
    const image = canvas.toDataURL("image/png");
    const currentPage = pageNumberRef.current;
    const nextPages = { ...pageImagesRef.current, [currentPage]: image };
    persistDocument(nextPages, pageCount, currentPage);
    return image;
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let restored = null;
    try {
      const saved = localStorage.getItem(storageKey);
      restored = initialDocumentRef.current || (saved ? JSON.parse(saved) : null);
    } catch (error) {
      console.error("Could not restore the saved whiteboard.", error);
      setMessage("Saved whiteboard data could not be restored.");
    }
    if (restored && restored.pages) {
      pageImagesRef.current = restored.pages;
      pageNumberRef.current = 1;
      setPageNumber(1);
      setPageCount(Math.max(1, restored.pageCount || 1));
      documentChangeRef.current?.(
        { pageCount: restored.pageCount || 1, updatedAt: restored.updatedAt || null },
        notifyOnRestoreRef.current ? restored : undefined,
      );
      drawImage(restored.pages[1]);
    } else {
      blankBoard(canvas.getContext("2d"), canvas);
      pageImagesRef.current = {};
      pageNumberRef.current = 1;
      setMessage("Autosave is on");
    }
    const onStorage = (event) => {
      if (event.key !== storageKey || !event.newValue) return;
      try {
        const document = JSON.parse(event.newValue);
        pageImagesRef.current = document.pages || {};
        setPageCount(Math.max(1, document.pageCount || 1));
        drawImage(pageImagesRef.current[pageNumberRef.current]);
        setMessage("Board updated in another tab");
      } catch (error) {
        console.error("Could not sync the whiteboard update.", error);
        setMessage("A whiteboard update could not be synced.");
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [storageKey]);

  function getPoint(event) {
    const canvas = canvasRef.current;
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * (canvas.width / bounds.width),
      y: (event.clientY - bounds.top) * (canvas.height / bounds.height),
    };
  }

  function beginDrawing(event) {
    if (readOnly || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const point = getPoint(event);
    if (tool === "text") {
      setTextPosition(point);
      setTextValue("");
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const context = canvas.getContext("2d");
    const before = context.getImageData(0, 0, canvas.width, canvas.height);
    undoRef.current.push(before);
    if (undoRef.current.length > 30) undoRef.current.shift();
    redoRef.current = [];
    setCanUndo(true);
    setCanRedo(false);
    pointerRef.current = { start: point, last: point, before, pointerId: event.pointerId };
    context.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
    context.globalAlpha = tool === "highlighter" ? 0.26 : tool === "pencil" ? 0.72 : 1;
    context.strokeStyle = color;
    context.fillStyle = color;
    context.lineWidth = tool === "highlighter" ? size * 4 : tool === "eraser" ? size * 4 : size;
    context.lineCap = "round";
    context.lineJoin = "round";
    if (tool !== "line" && tool !== "arrow" && tool !== "rectangle") {
      context.beginPath();
      context.moveTo(point.x, point.y);
    }
    canvas.setPointerCapture(event.pointerId);
  }

  function drawShape(context, start, end) {
    context.beginPath();
    if (tool === "rectangle") {
      context.rect(start.x, start.y, end.x - start.x, end.y - start.y);
      context.stroke();
      return;
    }
    context.moveTo(start.x, start.y);
    context.lineTo(end.x, end.y);
    context.stroke();
    if (tool === "arrow") {
      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      const headLength = Math.max(16, size * 3);
      context.beginPath();
      context.moveTo(end.x, end.y);
      context.lineTo(end.x - headLength * Math.cos(angle - Math.PI / 6), end.y - headLength * Math.sin(angle - Math.PI / 6));
      context.moveTo(end.x, end.y);
      context.lineTo(end.x - headLength * Math.cos(angle + Math.PI / 6), end.y - headLength * Math.sin(angle + Math.PI / 6));
      context.stroke();
    }
  }

  function continueDrawing(event) {
    const action = pointerRef.current;
    const canvas = canvasRef.current;
    if (!action || !canvas || action.pointerId !== event.pointerId) return;
    const context = canvas.getContext("2d");
    const point = getPoint(event);
    if (tool === "line" || tool === "arrow" || tool === "rectangle") {
      context.putImageData(action.before, 0, 0);
      context.globalCompositeOperation = "source-over";
      context.globalAlpha = 1;
      context.strokeStyle = color;
      context.lineWidth = size;
      context.lineCap = "round";
      drawShape(context, action.start, point);
    } else {
      context.lineTo(point.x, point.y);
      context.stroke();
    }
    action.last = point;
  }

  function finishDrawing(event) {
    if (!pointerRef.current || pointerRef.current.pointerId !== event.pointerId) return;
    const context = canvasRef.current?.getContext("2d");
    if (context) {
      context.globalCompositeOperation = "source-over";
      context.globalAlpha = 1;
    }
    pointerRef.current = null;
    commitCanvas();
  }

  function changePage(nextPage) {
    if (nextPage < 1 || nextPage > pageCount) return;
    commitCanvas();
    undoRef.current = [];
    redoRef.current = [];
    setCanUndo(false);
    setCanRedo(false);
    pageNumberRef.current = nextPage;
    setPageNumber(nextPage);
    drawImage(pageImagesRef.current[nextPage]);
  }

  function addPage() {
    commitCanvas();
    const nextPage = pageCount + 1;
    const nextPages = { ...pageImagesRef.current, [pageNumberRef.current]: canvasRef.current.toDataURL("image/png") };
    pageImagesRef.current = nextPages;
    pageNumberRef.current = nextPage;
    setPageNumber(nextPage);
    setPageCount(nextPage);
    undoRef.current = [];
    redoRef.current = [];
    setCanUndo(false);
    setCanRedo(false);
    blankBoard(canvasRef.current.getContext("2d"), canvasRef.current);
    persistDocument(nextPages, nextPage, nextPage);
  }

  function restoreSnapshot(imageData) {
    canvasRef.current.getContext("2d").putImageData(imageData, 0, 0);
    commitCanvas();
  }

  function undo() {
    if (!undoRef.current.length) return;
    const context = canvasRef.current.getContext("2d");
    redoRef.current.push(context.getImageData(0, 0, BOARD_WIDTH, BOARD_HEIGHT));
    const previous = undoRef.current.pop();
    restoreSnapshot(previous);
    setCanUndo(undoRef.current.length > 0);
    setCanRedo(true);
  }

  function redo() {
    if (!redoRef.current.length) return;
    const context = canvasRef.current.getContext("2d");
    undoRef.current.push(context.getImageData(0, 0, BOARD_WIDTH, BOARD_HEIGHT));
    const next = redoRef.current.pop();
    restoreSnapshot(next);
    setCanUndo(true);
    setCanRedo(redoRef.current.length > 0);
  }

  function addText(event) {
    event.preventDefault();
    if (!textPosition || !textValue.trim()) {
      setTextPosition(null);
      return;
    }
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    undoRef.current.push(context.getImageData(0, 0, canvas.width, canvas.height));
    redoRef.current = [];
    context.globalCompositeOperation = "source-over";
    context.globalAlpha = 1;
    context.fillStyle = color;
    context.font = `${boldText ? "700" : "500"} ${Math.max(24, size * 5)}px "DM Sans", sans-serif`;
    context.fillText(textValue.trim(), textPosition.x, textPosition.y);
    setCanUndo(true);
    setCanRedo(false);
    setTextPosition(null);
    commitCanvas();
  }

  function insertImage(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage("For this demo, upload an image file to place it on the board.");
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const canvas = canvasRef.current;
      const context = canvas.getContext("2d");
      undoRef.current.push(context.getImageData(0, 0, canvas.width, canvas.height));
      const scale = Math.min(1, 900 / image.width, 600 / image.height);
      context.drawImage(image, 100, 100, image.width * scale, image.height * scale);
      URL.revokeObjectURL(objectUrl);
      setCanUndo(true);
      redoRef.current = [];
      setCanRedo(false);
      commitCanvas();
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setMessage("That image could not be opened.");
    };
    image.src = objectUrl;
  }

  async function exportPdf() {
    try {
      const current = canvasRef.current.toDataURL("image/png");
      const pages = Array.from({ length: pageCount }, (_, index) => pageImagesRef.current[index + 1] || "");
      pages[pageNumber - 1] = current;
      await downloadNotesPdf(pages, `${title} ${documentLabel}`);
      setMessage("Lecture notes downloaded as a PDF.");
    } catch (error) {
      console.error("Could not export lecture notes.", error);
      setMessage("PDF export failed. Try saving the board as an image instead.");
    }
  }

  function publishNotes() {
    const current = canvasRef.current.toDataURL("image/png");
    const pages = Array.from({ length: pageCount }, (_, index) => pageImagesRef.current[index + 1] || "");
    pages[pageNumber - 1] = current;
    onPublishNotes?.({ title, pages, publishedAt: new Date().toISOString() });
    commitCanvas();
  }

  function exportImage() {
    const anchor = document.createElement("a");
    anchor.href = canvasRef.current.toDataURL("image/png");
    anchor.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "whiteboard"}-page-${pageNumber}.png`;
    anchor.click();
  }

  function insertLineBreak(event) {
    if (event.key === "Escape") setTextPosition(null);
  }

  return (
    <section className={`whiteboard ${readOnly ? "whiteboard-readonly" : ""}`}>
      <div className="whiteboard-header">
        <div className="whiteboard-heading">
          <span className="whiteboard-file-icon"><FileText size={17} /></span>
          <span><strong>{title} · {documentLabel}</strong><small>{message || (readOnly ? "Shared class board" : "Autosave is on")}</small></span>
        </div>
        <div className="whiteboard-header-actions">
          <button className="whiteboard-icon-button" onClick={() => setZoom(Math.max(50, zoom - 10))} aria-label="Zoom out" disabled={zoom <= 50}><ZoomOut size={16} /></button>
          <span className="zoom-label">{zoom}%</span>
          <button className="whiteboard-icon-button" onClick={() => setZoom(Math.min(150, zoom + 10))} aria-label="Zoom in" disabled={zoom >= 150}><ZoomIn size={16} /></button>
          {(!readOnly || allowDownload) && <button className="whiteboard-export" onClick={exportPdf}><Download size={15} />Export PDF</button>}
        </div>
      </div>
      {!readOnly && (
        <div className="whiteboard-toolbar">
          <div className="whiteboard-tool-group">
            {TOOLS.map(({ id, label, icon: Icon }) => (
              <button key={id} className={`whiteboard-tool${tool === id ? " whiteboard-tool-active" : ""}`} title={label} aria-label={label} onClick={() => setTool(id)}><Icon size={16} /></button>
            ))}
            <button className="whiteboard-tool" title="Insert image" aria-label="Insert image" onClick={() => uploadRef.current?.click()}><Upload size={16} /></button>
            <input ref={uploadRef} className="file-input-hidden" type="file" accept="image/*" onChange={insertImage} />
          </div>
          <span className="toolbar-divider" />
          <div className="whiteboard-colors" aria-label="Pen color">
            {COLORS.map((value) => <button key={value} className={`color-swatch${color === value ? " color-swatch-active" : ""}`} style={{ "--swatch-color": value }} aria-label={`Set color ${value}`} onClick={() => setColor(value)} />)}
          </div>
          <label className="stroke-size"><span>Size</span><input aria-label="Stroke size" type="range" min="2" max="18" value={size} onChange={(event) => setSize(Number(event.target.value))} /><b>{size}</b></label>
          <button className={`whiteboard-tool bold-tool${boldText ? " whiteboard-tool-active" : ""}`} title="Bold text" aria-label="Bold text" onClick={() => setBoldText(!boldText)}><Bold size={16} /></button>
          <span className="toolbar-divider" />
          <div className="whiteboard-tool-group">
            <button className="whiteboard-tool" title="Undo" aria-label="Undo" onClick={undo} disabled={!canUndo}><Undo2 size={16} /></button>
            <button className="whiteboard-tool" title="Redo" aria-label="Redo" onClick={redo} disabled={!canRedo}><Redo2 size={16} /></button>
            <button className="whiteboard-tool" title="Download page as image" aria-label="Download page as image" onClick={exportImage}><Save size={16} /></button>
          </div>
          {onPublishNotes && <button className="whiteboard-share" onClick={publishNotes}><Send size={14} />Share notes</button>}
        </div>
      )}
      <div className="whiteboard-viewport">
        <div className="whiteboard-page" style={{ width: `${zoom}%` }}>
          <canvas
            ref={canvasRef}
            className="whiteboard-canvas"
            width={BOARD_WIDTH}
            height={BOARD_HEIGHT}
            onPointerDown={beginDrawing}
            onPointerMove={continueDrawing}
            onPointerUp={finishDrawing}
            onPointerCancel={finishDrawing}
            aria-label={readOnly ? "Shared classroom whiteboard" : "Interactive classroom whiteboard"}
          />
          {textPosition && !readOnly && <form className="whiteboard-text-form" onSubmit={addText} onKeyDown={insertLineBreak}>
            <label htmlFor="whiteboard-text">Add board text</label>
            <input id="whiteboard-text" autoFocus value={textValue} onChange={(event) => setTextValue(event.target.value)} placeholder="Type a note..." />
            <button type="submit" className="primary-button">Add text</button>
            <button type="button" className="icon-button" aria-label="Cancel text" onClick={() => setTextPosition(null)}><X size={15} /></button>
          </form>}
        </div>
      </div>
      <div className="whiteboard-footer">
        <span>{readOnly ? "View only · Teacher controls the board" : "Draw, annotate, and save as you teach"}</span>
        <div className="whiteboard-pages">
          {!readOnly && <button className="whiteboard-icon-button" aria-label="Previous page" disabled={pageNumber <= 1} onClick={() => changePage(pageNumber - 1)}><ChevronLeft size={15} /></button>}
          <span>Page {pageNumber} of {pageCount}</span>
          {!readOnly && <><button className="whiteboard-icon-button" aria-label="Next page" disabled={pageNumber >= pageCount} onClick={() => changePage(pageNumber + 1)}><ChevronRight size={15} /></button><button className="whiteboard-add-page" onClick={addPage}><Plus size={14} />Add page</button></>}
        </div>
      </div>
    </section>
  );
}
